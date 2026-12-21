import assert from 'node:assert/strict';
import {test} from 'node:test';
import {A,setup} from './angel-test-db.mjs';

const M=60000,H=60*M,DAY=24*H;
const tuning={sleepBelow:20,stepMin:30,actions:Object.fromEntries(['watch_show','create','study','reflect','browse'].map(id=>[id,{cost:8}]))};
function fixture(t,n=2,initial={world:true,worldActors:true}){
  const {D,env,db}=setup(t,n);
  const T=env.now;
  let decisions=0;
  D.decideEvent=()=>{decisions++;return 'yes';};
  const set=p=>A.setCfg(db,p,env.now);
  set({ai:false,quiet:{on:false},freq:'normal',...initial});
  const step=()=>db.tx(()=>A.advanceWorld(D));
  const list=()=>A.events(D).filter(e=>e.src==='city');
  const top=()=>list()[0];
  const count=(table,tail='')=>+db.get('SELECT COUNT(*) n FROM '+table+' '+tail).n;
  const vote=(id,choice,ver=1)=>db.tx(()=>A.chooseWorld(D,id,{choice,ver}));
  const pick=(who='r0',at=T+30*M)=>A.plansFor(D,who,T,env.now)?.(at,{energy:85,fatigue:.1},tuning);
  const save=(who,v)=>db.tx(()=>A.recordVisits(D,who,[v]));
  return {D,db,env,T,set,step,list,top,count,vote,pick,save,decisions:()=>decisions};
}
test('the schedule preview never includes world secrets and drops closed or withdrawn activities',t=>{
  const {D,env,T,step,top,set}=fixture(t);
  step();const e=top();
  const read=()=>A.roleCommitments({...D,canCompare:()=>true},'r0',T,T+8*H,T-1);
  assert.deepEqual(read()?.items,[{start:e.startsAt,end:e.endsAt,source:'world'}]);
  assert.ok(read().sources.includes('world'));
  env.owner=false;assert.equal(read(),null);env.owner=true;
  set({worldActors:false});
  assert.equal(read()?.items.length||0,0);
  set({worldActors:true});env.now=e.world.closeAt;step();
  assert.equal(read()?.items.length||0,0);
});
test('角色行事曆只留下已同意且實際發生的城市活動',t=>{
  const {D,env,T,step,top,pick,save,set}=fixture(t);
  step();const e=top();
  const rows=()=>A.roleAgenda(D,'r0',T,T+8*H);
  assert.deepEqual(rows(),[{at:e.startsAt,title:e.title,source:'world',state:'accepted'}]);
  env.now=e.startsAt+H;
  const v=pick('r0',e.startsAt).visit;assert.equal(save('r0',v),1);
  env.now=e.world.closeAt;step();
  assert.deepEqual(rows(),[{at:v.at,title:e.title,source:'world',state:'attended'}]);
  assert.deepEqual(A.roleAgenda(D,'r1',T,T+8*H),[]);
  set({worldActors:false});assert.deepEqual(rows(),[]);
});
test('舊存檔、社團授權和世界事件不能互相啟用，關閉後不再同意角色參與',t=>{
  const f=fixture(t,2,{participate:true,soul:true,library:true}),{db,set,step,top}=f;
  assert.equal(A.cfg(db).world,false);assert.equal(A.cfg(db).worldActors,false);
  assert.equal(set({worldActors:true}).worldActors,false);
  assert.deepEqual(step(),{opened:0,closed:0,invited:0});
  assert.equal(top(),undefined);
  assert.equal(set({world:true}).worldActors,false);
  assert.deepEqual(step(),{opened:1,closed:0,invited:0});
  assert.deepEqual(top().actors,[]);
  assert.equal(f.decisions(),0);
  set({worldActors:true});
  assert.equal(step().invited,2);
  assert.equal(set({world:false}).worldSince,0);
  assert.equal(set({world:true}).worldActors,false);
});
test('只有本機規則，讀取不推進故事，建立、重開和登記都只發生一次',async t=>{
  const {D,db,env,T,top,count,step,vote}=fixture(t);
  D.llm=()=>{throw Error('不得呼叫模型');};
  assert.equal(top(),undefined);
  const result=await A.tick(D,{force:true});
  assert.equal(result.world.opened,1);
  assert.deepEqual(step(),{opened:0,closed:0,invited:0});
  const e=top();
  assert.equal(e.world.level,'城市事件');assert.equal(e.world.canChoose,false);
  assert.equal(e.startsAt,T+30*M);assert.equal(e.endsAt,T+150*M);
  assert.equal(e.phase,'upcoming');assert.ok(e.news);
  assert.equal(count('an_world'),1);
  assert.equal(count('an_posts',"WHERE kind='news'"),1);
  assert.equal(count('an_visits'),0);
  assert.ok(A.rsvp(D,e.id,{state:'yes',ver:1}).error);
  assert.equal(vote(e.id,'a').status,409);
  env.now=e.startsAt;
  assert.equal(top().world.canChoose,true);
  assert.equal(vote(e.id,'a',0).status,400);
  assert.equal(vote(e.id,'invalid').status,400);
  assert.equal(A.checkIn(D,e.id,{ver:1}).status,409);
  assert.equal(vote(e.id,'b').choice,'b');
  assert.equal(vote(e.id,'b').duplicate,true);
  assert.equal(vote(e.id,'a').status,409);
  assert.equal(count('an_visits'),1);
  assert.deepEqual(top().actors.map(a=>a.id),['me']);
  assert.equal(top().world.mine,e.world.right);
  env.now=e.endsAt;
  assert.equal(top().phase,'finished');assert.equal(step().closed,0);
  assert.equal(top().world.result,'');
  env.now=e.world.closeAt;
  assert.equal(step().closed,1);assert.equal(step().closed,0);
  assert.equal(count('an_log',"WHERE act='world_result'"),1);
  assert.equal(count('an_posts',"WHERE kind='news'"),1);
  assert.ok(db.get("SELECT text FROM an_posts WHERE id=?",e.news).text.includes(e.world.right));
  env.now=T+DAY;
  assert.equal(step().opened,1);
  assert.equal(top().world.parent,e.id);
  assert.equal(top().world.level,'季節事件');
  assert.equal(count('an_world'),2);
  assert.deepEqual(env.requests,[]);
});
test('只觀察時不替玩家報到，未出席的角色不影響分支',t=>{
  const {D,db,env,step,T,list,top,save,pick,count}=fixture(t);
  db.run("UPDATE an_accounts SET interests=? WHERE id='r0'",JSON.stringify(['books']));
  db.run("UPDATE an_accounts SET interests=? WHERE id='r1'",JSON.stringify(['stars']));
  step();
  const e=top();
  assert.equal(e.actors.length,0);
  env.now=T+H;
  const p=pick('r1');
  assert.equal(p.action,'create');
  assert.equal(save('r1',p.visit),1);
  assert.equal(save('r1',p.visit),0);
  assert.deepEqual(top().actors.map(a=>a.id),['r1']);
  assert.equal(count('an_visits',"WHERE account='me'"),0);
  assert.match(A.ctxFor(db,'r1',env.now,D),/世界事件/);
  assert.doesNotMatch(String(A.ctxFor(db,'r0',env.now,D)),/世界事件/);
  env.now=T+DAY;
  assert.equal(step().closed,1);
  assert.equal(top().world.level,'季節事件');
  assert.equal(list()[1].world.result.includes(e.world.right),true);
});
test('沒有出席者時走預設路線，時間大跳不補發，倒轉時鐘和重複進入不重播',t=>{
  const {env,step,T,count,list,top,vote}=fixture(t,0,{world:true});
  env.now+=25*M;
  assert.equal(step().opened,1);
  const first=top();
  assert.ok(first.startsAt>=env.now+30*M);
  env.now=first.endsAt;assert.equal(vote(first.id,'a').status,409);
  env.now=T+120*DAY;
  assert.deepEqual(step(),{opened:1,closed:1,invited:0});
  assert.equal(count('an_world'),2);
  assert.equal(top().world.level,'網路事件');
  assert.equal(list()[1].world.result.includes('自由觀展'),true);
  const id=top().id;
  env.now=T-DAY;
  assert.deepEqual(step(),{opened:0,closed:0,invited:0});
  assert.equal(count('an_world'),2);assert.equal(count('an_visits'),0);
  env.now=T+120*DAY;step();assert.equal(top().id,id);
  env.now=T+121*DAY;step();
  assert.equal(top().world.level,'世界劇情');
});
test('暫停、安靜時段、換帳號、無法辨認目前帳號都不排程',t=>{
  for(const mode of ['quiet','off','paused','owner','legacy']) {
    const {D,env,step,set,count}=fixture(t,1);
    if(mode==='quiet')set({quiet:{on:true,from:'14:30',to:'16:00'}});
    if(mode==='off')set({freq:'off'});
    if(mode==='paused')D.canGenerate=()=>false;
    if(mode==='owner')env.owner=false;
    if(mode==='legacy')delete D.current;
    assert.equal(step().opened,0,mode);
    assert.equal(count('an_world'),0,mode);
  }
});
test('角色已表態但撤權、封鎖、休息、時間或場次錯誤都不能補記出席',t=>{
  for(const mode of ['off','pause','roles','owner','muted','role','adapter','clock','quiet','expired','ver','conflict','ended','sleep']){
    const {db,D,env,set,step,T,top,pick,save,count}=fixture(t);
    step();env.now=T+H;
    const e=top(),v=pick().visit;
    switch(mode) {
      case 'off':set({world:false});break;
      case 'pause':D.canGenerate=()=>false;break;
      case 'roles':set({worldActors:false});break;
      case 'owner':env.owner=false;break;
      case 'muted':A.block(D,'r0','mute');break;
      case 'role':env.denied.add('r0');break;
      case 'adapter':delete D.allowed;break;
      case 'clock':env.now=T;break;
      case 'quiet':set({quiet:{on:true,from:'15:00',to:'16:30'}});break;
      case 'expired':env.now+=2*DAY;break;
      case 'ver':v.ver=2;break;
      case 'conflict':db.run("INSERT INTO an_visits VALUES('another',1,'r0',?,?,'rule',NULL)",v.at,v.until);break;
      case 'ended':env.now=e.world.closeAt;step();break;
      case 'sleep':db.run("UPDATE an_accounts SET habit=? WHERE id='r0'",JSON.stringify({sleep:['15:00','16:00']}));break;
    }
    assert.equal(save('r0',v),0,mode);
    assert.equal(count('an_visits',"WHERE event<>'another'"),0,mode);
  }
});
test('尚未結算時撤回同意，先前的票不再影響公開結果，重新同意不復原姓名或聊天提示',t=>{
  for(const mode of ['off','block','actor','off-on']){
    const {D,db,env,T,step,top,save,pick,set}=fixture(t,1);
    step();env.now=T+H;
    assert.equal(save('r0',pick('r0').visit),1);
    if(mode==='block')A.block(D,'r0','mute');
    else if(mode==='actor')env.denied.add('r0');
    else {set({worldActors:false});if(mode==='off-on')set({worldActors:true});}
    assert.equal(top().actors.length,0);
    assert.doesNotMatch(JSON.stringify(A.account(D,'r0')),/廣場上空白的牆/);
    assert.doesNotMatch(String(A.ctxFor(db,'r0',env.now,D)),/廣場上空白的牆/);
    env.now=top().world.closeAt;
    step();assert.match(top().world.result,/自由觀展/);
  }
});
test('主動參加社團先保留時段，同時間的世界事件不能重疊，日額共用',t=>{
  const {D,db,env,T,step,top,save,pick,set}=fixture(t,2);
  set({participate:true,freq:'low'});
  const club=A.createClub(D,{name:'讀書',topic:'閱讀',members:['r0','r1']});
  const c=A.write(D,{event:true,vis:'public',title:'一起看書',text:'討論',startsAt:T+30*M,durationMin:30,community:club.id});
  assert.ok(c.event,JSON.stringify(c));
  step();
  const world=top();
  env.now=T+2*H;
  const p=pick();
  assert.equal(p.visit.id,c.event);
  assert.equal(save('r0',p.visit),1);
  assert.equal(pick('r0',T+H),null);
  assert.equal(save('r0',{id:world.id,ver:1,at:T+H,until:T+90*M}),0);
  assert.equal(db.get("SELECT COUNT(*) AS n FROM an_visits WHERE account='r0'").n,1);
});
test('在場相遇後才增加兩邊合作，撤權後移除角色姓名、最近活動和聊天提示',t=>{
  const {D,db,env,T,step,set,top,save,pick,count}=fixture(t);
  step();env.now=T+H;
  const id=top().id;
  for(const who of ['r0','r1'])assert.equal(save(who,pick(who).visit),1);
  assert.equal(top().actors.length,2);
  assert.equal(count('an_log',"WHERE act='event_meet'"),2);
  assert.equal(count('an_visits',"WHERE peer IS NOT NULL"),2);
  assert.match(JSON.stringify(A.account(D,'r0')),/廣場上空白的牆/);
  assert.match(A.ctxFor(db,'r0',env.now,D),/廣場上空白的牆/);
  A.block(D,'r1','block');
  assert.equal(top().actors.length,1);
  set({worldActors:false});
  assert.deepEqual(top().actors,[]);
  assert.doesNotMatch(JSON.stringify(A.account(D,'r0')),/廣場上空白的牆/);
  assert.doesNotMatch(String(A.ctxFor(db,'r0',env.now,D)),/廣場上空白的牆/);
  assert.equal(top().id,id);
  assert.equal(count('an_visits'),2);
});
test('單純因世界活動認識的角色隨授權隱藏。舊版紀錄、關閉再開、未封鎖的角色都適用',t=>{
  for(const legacy of [false,true]){
    const {D,db,env,T,step,set,save,pick,count}=fixture(t);
    step();env.now=T+H;
    for(const who of ['r0','r1'])assert.equal(save(who,pick(who).visit),1);
    if(legacy)db.run("UPDATE an_ties SET src='interact' WHERE a<>'me' AND b<>'me'");
    const linked=()=>A.account(D,'r0').ties.map(t=>t.who.id);
    assert.deepEqual(linked(),['r1']);
    env.denied.add('r1');
    assert.deepEqual(linked(),[]);
    env.denied.clear();
    assert.deepEqual(linked(),['r1']);
    env.owner=false;
    assert.deepEqual(linked(),[]);
    env.owner=true;
    set({worldActors:false});
    assert.deepEqual(linked(),[]);
    assert.deepEqual(A.account(D,'r1').ties,[]);
    env.now+=H;set({worldActors:true});
    assert.deepEqual(linked(),[]);
    assert.equal(count('an_visits'),2);
    assert.equal(count('an_log',"WHERE act='event_meet'"),2);
    assert.equal(count('an_ties',"WHERE a<>'me' AND b<>'me'"),2);
  }
});
test('原有關係、不相關的互動及事後建立的好友不因活動撤權被抹去',t=>{
  const {D,db,env,T,step,set,save,pick}=fixture(t,4);
  D.rels=()=>[{a:'r0',b:'r1',desc:'同學'}];
  A.sync(D);
  step();env.now=T+H;
  for(const who of ['r0','r1'])assert.equal(save(who,pick(who).visit),1);
  db.run("INSERT INTO an_ties(a,b,src,fam,coop,updated_at) VALUES('r0','r2','interact',.01,.01,?)",env.now);
  set({worldActors:false});
  const a=A.account(D,'r0');
  assert.deepEqual(a.ties.map(t=>t.who.id),['r1','r2']);
  assert.equal(a.ties[0].note,'同學');
  assert.ok(!a.log.some(x=>x.act==='event_meet'));
  assert.deepEqual(A.account(D,'r1').ties,[]);
  D.worldFriends=()=>[{a:'r1',b:'r0',points:6}];
  A.sync(D);
  assert.deepEqual(A.account(D,'r1').ties.map(t=>t.who.id),['r0']);
});
test('缺少對方報到、錯誤的活動版本或撤下的貼文無法顯示相遇',t=>{
  for(const mode of ['peer','time','version','post']){
    const {D,db,env,T,step,top,save,pick}=fixture(t);
    step();env.now=T+H;
    const id=top().id;
    for(const who of ['r0','r1'])assert.equal(save(who,pick(who).visit),1);
    switch(mode){
      case 'peer':db.run("UPDATE an_visits SET peer=NULL WHERE account='r1'");break;
      case 'time':db.run("UPDATE an_visits SET arrived_at=until_at WHERE account='r1'");break;
      case 'version':db.run("UPDATE an_events SET ver=ver+1 WHERE id=?",id);break;
      case 'post':db.run("UPDATE an_posts SET deleted=1 WHERE event=?",id);break;
    }
    const a=A.account(D,'r0');
    assert.deepEqual(a.ties,[],mode);
    assert.ok(!a.log.some(r=>r.act==='event_meet'),mode);
  }
});
test('角色手機依本次同意列相遇者，使用唯讀資料庫，重開時不回填',t=>{
  const {D,env,db,step,T,save,pick,set}=fixture(t,4);
  step();env.now=T+H;
  for(const who of ['r0','r1','r2'])assert.equal(save(who,pick(who).visit),1);
  const peers=()=>A.phonePeers(D,'r0');
  db.raw.exec('PRAGMA query_only=ON');
  assert.deepEqual(peers(),['r1']);
  assert.deepEqual(A.phonePeers(D,'r1'),['r0']);
  assert.deepEqual(A.phonePeers(D,'r2'),[],'同一場卻沒有實際相遇');
  assert.deepEqual(A.phonePeers(D,'r3'),[],'只有事前表態');
  env.owner=false;assert.deepEqual(peers(),[]);
  env.owner=true;env.denied.add('r0');assert.deepEqual(peers(),[]);
  env.denied.clear();env.denied.add('r1');assert.deepEqual(peers(),[]);
  env.denied.clear();assert.deepEqual(peers(),['r1']);
  assert.deepEqual(A.phonePeers({...D,allowed:undefined},'r0'),[]);
  db.raw.exec('PRAGMA query_only=OFF');
  set({world:false});assert.deepEqual(peers(),[]);
  env.now+=H;set({world:true,worldActors:true});assert.deepEqual(peers(),[]);
  assert.deepEqual(env.requests,[]);
});
test('舊存檔還沒建立出席資料時，查閱手機不新增資料表、不觸發移轉',t=>{
  const {D,db}=fixture(t);
  db.raw.exec('DROP TABLE an_visits; PRAGMA query_only=ON');
  assert.deepEqual(A.phonePeers(D,'r0'),[]);
  assert.equal(db.get("SELECT COUNT(*) n FROM sqlite_master WHERE name='an_visits'").n,0);
});
test('多筆相遇共用查詢，最近 12 筆日誌以外的已確認關係仍有效',t=>{
  const {D,db,env,T,step,top,save,pick,set}=fixture(t,40);
  step();env.now=T+H;
  const id=top().id;
  // The invitation window rotates by instant. 15:00 local time is a
  // different window on a Taipei runner than it is on a UTC runner.
  const invited=db.all("SELECT account FROM an_rsvp WHERE event=? AND gen='sys' AND state='yes' ORDER BY account",id);
  assert.equal(invited.length,4);
  const [{account:actor},{account:other}]=invited;
  for(const who of [actor,other])assert.equal(save(who,pick(who).visit),1);
  for(let n=0;n<20;n++)db.run("INSERT INTO an_log(id,actor,act,target,note,created_at) VALUES(?,?,'event_visit',?,'',?)",
    'log_'+n,actor,id,env.now+n+1);
  const queries=[], get=db.get,all=db.all;
  for(const k of ['get','all'])db[k]=function(sql,...args){queries.push(sql);return (k==='get'?get:all).call(this,sql,...args);};
  try {
    const a=A.account(D,actor);
    assert.equal(a.log.filter(r=>r.act==='event_visit').length,12);
    assert.equal(a.ties[0].who.id,other);
    const visits=queries.filter(q=>/\b(?:FROM|JOIN) an_visits\b/i.test(q));
    assert.equal(visits.length,2,JSON.stringify(visits));
  } finally {db.get=get;db.all=all;}
  set({worldActors:false});
  assert.deepEqual(A.account(D,actor).ties,[]);
});
test('一千個帳號依次抽取，每輪決策上限 4、每場最多 8，不載入私人作息',t=>{
  const {step,count,decisions,env}=fixture(t,1000);
  assert.equal(step().invited,4);assert.equal(decisions(),4);
  step();step();step();
  assert.equal(decisions(),8);
  assert.equal(count('an_rsvp',"WHERE gen='sys'"),8);
  assert.deepEqual(env.reads,[]);assert.deepEqual(env.requests,[]);
});
test('關閉後再授權，不回填停用期間的生活',t=>{
  const {step,env,T,pick,save,set}=fixture(t);
  step();env.now=T+H;
  const late=pick().visit;
  set({worldActors:false});set({worldActors:true});
  assert.equal(save('r0',late),0);
  env.now=T+90*M;
  const fresh=pick('r0',T+H);
  assert.ok(fresh);
  assert.equal(save('r0',fresh.visit),1);
});
test('建立、投票與結算失敗會回滾，清除遷移後不再重複建立同一天的事件',t=>{
  const {db,step,env,vote,count,top}=fixture(t);
  const run=db.run;
  function fault(text,fn){
    db.run=(q,...p)=>{if(q.includes(text))throw Error('injected');return run(q,...p);};
    try{assert.throws(fn,/injected/);}finally{db.run=run;}
  }
  fault('INSERT INTO an_posts',step);
  assert.equal(count('an_world'),0);assert.equal(count('an_events'),0);
  step();
  const e=top();
  env.now=e.startsAt;
  fault('UPDATE an_world SET choice',()=>vote(e.id,'a'));
  assert.equal(count('an_visits'),0);
  assert.equal(vote(e.id,'a').choice,'a');
  env.now=e.world.closeAt;
  fault('UPDATE an_posts SET text',step);
  assert.equal(count('an_world','WHERE resolved_at IS NOT NULL'),0);
  assert.equal(step().closed,1);
  assert.equal(A.exportAll(db).an_world.length,1);
  A.rollbackStep(db,'world');A.migrate(db);step();
  assert.equal(count('an_world'),0);assert.equal(count('an_events'),1);
});

test('新的城市活動對齊裝置的整點或半點，夏令轉換時仍有至少三十分鐘可準備',t=>{
  for(const [month,day,hour,minute] of [[3,8,1,12],[11,1,0,56],[11,1,1,29],[10,4,1,58],[12,1,15,0],[12,1,23,55]]){
    const {env,step,top}=fixture(t,2,{world:true,worldActors:false});
    env.now=new Date(2026,month-1,day,hour,minute,minute?56:0,minute?987:0).getTime();
    assert.equal(step().opened,1);
    const {startsAt,endsAt}=top(), start=new Date(startsAt);
    assert.equal(start.getMinutes()%30,0);
    assert.equal(start.getSeconds(),0);
    assert.equal(start.getMilliseconds(),0);
    assert(startsAt-env.now>=30*M && startsAt-env.now<H);
    assert.equal(endsAt-startsAt,2*H);
    env.now+=27*M;
    assert.equal(step().opened,0);
    assert.equal(top().startsAt,startsAt);
  }
});
