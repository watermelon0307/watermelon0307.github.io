// Real, private SQLite. The character card is a view, never a second journal.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {A,setup} from './angel-test-db.mjs';
const M=60000,H=60*M,DAY=24*H;
function scene(t,n=3){
  const {D,db,env}=setup(t,n);
  const T=env.now;
  const set=p=>A.setCfg(db,p,env.now);
  set({freq:'high',ai:false,participate:true,quiet:{on:false}});
  const roles=D.cast().map(a=>a.id);
  const grants=new Map(roles.map((id,i)=>[id,{name:['阿杏','青禾','青禾'][i]||'木木',since:T,hidden:new Set()}]));
  const club=A.createClub(D,{name:'書友會',topic:'閱讀',members:roles}).id;
  D.decideEvent=()=>'yes';
  D.outing=id=>grants.get(id);
  const read=(who='r0')=>A.roleOutings(D,who);
  const create=(title,at)=>db.tx(()=>A.write(D,{event:true,vis:'public',community:club,
    text:'內文不該出現',title,startsAt:at,durationMin:60})).event;
  const attend=(who,id,at)=>db.tx(()=>A.recordVisits(D,who,[{id,ver:1,at,until:at+H/4}]));
  function next(title,who='r1',delta=M){
    const at=env.now+H,id=create(title,at);
    assert.ok(id);
    env.now=at+H;
    assert.equal(attend('r0',id,at),1);
    if(who)assert.equal(attend(who,id,at+delta),1);
    return {at,id};
  }
  return {D,db,env,T,read,grants,club,set,attend,create,next};
}
test('報名、重疊、出席及相遇按證據區分，重遇只計目前可見的出席',t=>{
  const {db,T,env,read,next,grants,create,attend}=scene(t);
  const first=create('繪本',T+H);
  assert.deepEqual(read(),{sources:['club'],items:[]});
  env.now=T+2*H;
  assert.equal(attend('r0',first,T+H),1);
  const row={title:'繪本',at:T+H,source:'club'};
  assert.deepEqual(read().items,[row]);
  assert.equal(attend('r1',first,T+H+M),1);
  assert.deepEqual(read().items,[{...row,peer:{name:'青禾',meeting:1,ordinal:0}}]);
  const e=next('短篇');
  const f=next('詩集','r2');
  const before=db.get("SELECT total_changes() n").n;
  db.raw.exec('PRAGMA query_only=ON');
  const list=read();
  assert.deepEqual(list.items,[{title:'詩集',at:f.at,source:'club',peer:{name:'青禾',meeting:1,ordinal:2}},
    {title:'短篇',at:e.at,source:'club',peer:{name:'青禾',meeting:2,ordinal:1}},
    {...row,peer:{name:'青禾',meeting:1,ordinal:1}}]);
  assert.deepEqual(read('r2').items,[{title:'詩集',at:f.at+M,source:'club',peer:{name:'阿杏',meeting:1,ordinal:0}}]);
  assert(!JSON.stringify(list).includes('內文'));
  assert.equal(db.get("SELECT total_changes() n").n,before);
  assert.deepEqual(env.reads,[]);assert.deepEqual(env.requests,[]);
  grants.get('r2').since=env.now;
  assert.equal(read().items[0].peer,undefined);
  assert.equal(read().items[1].peer.ordinal,0);
  grants.get('r1').hidden.add(T+H+M);
  assert.equal(read().items[1].peer.meeting,1);
  assert.deepEqual(read().items[2],row);
  assert.equal(read('r1').items.length,1);
  env.now=T+H+30*DAY;
  assert.equal(read().items.length,3);
  env.now++;
  assert.equal(read().items.length,2);
});
test('不同時間到場、不對稱、未結束、舊版本、未授權及被遮蔽的角色一律不具名',t=>{
  for(const mode of ['different','end','nonreciprocal','role','version','updated','mute','left','joined','late','future','grant','hidden','actor','origin','event','ref','denied']){
    const {D,db,env,grants,next,read,club}=scene(t,2);
    const {at}=next('小書展','r1',mode==='different'?15*M:M);
    if(mode!=='different')assert.equal(read().items[0].peer.name,'青禾',mode);
    switch(mode){
      case 'end':db.run("UPDATE an_visits SET until_at=arrived_at WHERE account='r1'");break;
      case 'nonreciprocal':db.run("UPDATE an_visits SET peer=NULL WHERE account='r1'");break;
      case 'role':db.run("UPDATE an_accounts SET mine=0 WHERE id='r1'");break;
      case 'version':db.run("UPDATE an_rsvp SET ver=2 WHERE account='r1'");break;
      case 'updated':db.run("UPDATE an_rsvp SET updated_at=? WHERE account='r1'",at+2*M);break;
      case 'mute':A.block(D,'r1','mute');break;
      case 'left':db.run("DELETE FROM an_members WHERE community=? AND account='r1'",club);break;
      case 'joined':db.run("UPDATE an_members SET created_at=? WHERE community=? AND account='r1'",env.now,club);break;
      case 'late':grants.get('r1').since=at+M;break;
      case 'future':db.run("UPDATE an_visits SET until_at=? WHERE account='r1'",env.now+M);break;
      case 'grant':grants.delete('r1');break;
      case 'hidden':grants.get('r1').hidden.add(at+M);break;
      case 'actor':db.run("UPDATE an_accounts SET active=0 WHERE id='r1'");break;
      case 'origin':db.run("UPDATE an_visits SET source='user' WHERE account='r1'");break;
      case 'event':db.run("UPDATE an_visits SET event='other' WHERE account='r1'");break;
      case 'ref':db.run("UPDATE an_rsvp SET gen='ai',ref='gone' WHERE account='r1'");break;
      case 'denied':env.denied.add('r1');break;
    }
    assert.deepEqual(read().items,[{title:'小書展',at,source:'club'}],mode);
    assert.equal(db.get('SELECT COUNT(*) n FROM an_visits').n,2,mode);
  }
});
test('私人或撤下的內容、舊存檔、換帳號與未開啟的來源不透過生命檔案補出',t=>{
  for(const mode of ['setting','again','access','current','missing','gone','noGrant','recent','hidden','older',
    'old','blocked','me','version','archived','cancelled','deleted','private','sensitive','broken','ref','changed','off','future','past']){
    const {db,env,D,read,next,set,grants,club}=scene(t,2);
    const {at,id}=next('小說展');
    assert(read().items.length,mode);
    switch(mode){
      case 'setting':set({participate:false});break;
      case 'again':set({participate:false});env.now+=H;set({participate:true});break;
      case 'access':delete D.allowed;break;
      case 'current':delete D.current;break;
      case 'missing':delete D.outing;break;
      case 'gone':env.owner=false;break;
      case 'noGrant':grants.get('r0').since=0;break;
      case 'recent':grants.get('r0').since=at+1;break;
      case 'hidden':grants.get('r0').hidden.add(at);break;
      case 'older':env.now=at+31*DAY;break;
      case 'old':db.raw.exec('DROP TABLE an_visits');break;
      case 'blocked':env.denied.add('r0');break;
      case 'me':db.run("DELETE FROM an_members WHERE community=? AND account='me'",club);break;
      case 'version':db.run("UPDATE an_events SET ver=ver+1 WHERE id=?",id);break;
      case 'archived':A.archiveClub(D,club,true);break;
      case 'cancelled':db.run("UPDATE an_events SET spread=2 WHERE id=?",id);break;
      case 'deleted':db.run("UPDATE an_posts SET deleted=1 WHERE event=?",id);break;
      case 'private':db.run("UPDATE an_posts SET vis='private' WHERE event=?",id);break;
      case 'broken':db.run("UPDATE an_posts SET basis='{' WHERE event=?",id);break;
      case 'sensitive':db.run("UPDATE an_posts SET basis=? WHERE event=?",JSON.stringify({crisis:true}),id);break;
      case 'ref':db.run("UPDATE an_posts SET author='other' WHERE event=?",id);break;
      case 'changed':D.outing=who=>{env.owner=false;return grants.get(who);};break;
      case 'off':set({freq:'off'});break;
      case 'future':env.now=at+M;break;
      case 'past':db.run("UPDATE an_visits SET arrived_at=? WHERE account='r0'",at-M);break;
    }
    db.raw.exec('PRAGMA query_only=ON');
    assert.deepEqual(read().items,[],mode);
  }
});
test('世界與社團分開授權，舊世界的公開回顧也要重驗，目前使用者的選擇不會出現',t=>{
  const {D,db,read,env,T,set,attend,next}=scene(t,2);
  set({world:true,worldActors:true});
  db.tx(()=>A.advanceWorld(D));
  const e=A.events(D).find(x=>x.src==='city');
  env.now=T+H;
  for(const who of ['r0','r1'])assert.equal(attend(who,e.id,T+H/2),1);
  assert.deepEqual(read().items,[{title:e.title,source:'world',at:T+H/2,peer:{name:'青禾',meeting:1,ordinal:0}}]);
  next('一起讀詩');
  env.now=Math.max(env.now,e.world.closeAt);
  db.tx(()=>A.advanceWorld(D));
  assert.deepEqual(read().items.map(x=>[x.source,x.peer.meeting]),[['club',2],['world',1]]);
  set({worldActors:false});
  assert.deepEqual(read().items.map(x=>[x.source,x.peer.meeting]),[['club',1]]);
  env.now+=H;
  set({worldActors:true});
  assert.deepEqual(read().items.map(x=>x.source),['club']);
  set({participate:false});
  assert.deepEqual(read().items,[]);
  assert.equal(db.get("SELECT COUNT(*) n FROM an_visits").n,4);
});

test('大型舊存檔只查本期有出席的少數角色，空清單絕不掃描私人資料',t=>{
  const {D,db,read,next,T,club}=scene(t,3);
  next('湖畔書展');
  db.tx(()=>{
    db.raw.exec("CREATE TEMP TABLE past(n INTEGER PRIMARY KEY);"+
      "WITH RECURSIVE src(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM src WHERE n<20000) INSERT INTO past SELECT n FROM src;");
    const past=T-100*DAY;
    db.run("INSERT INTO an_events(id,title,src,ref,created_at,community,starts_at,ends_at,ver) "+
      "SELECT 'old-'||n,'以前的活動','user','op-'||n,?,?,?+n,?+n,1 FROM past",past,club,past,past+H);
    db.run("INSERT INTO an_posts(id,author,kind,text,community,event,gen,created_at) "+
      "SELECT 'op-'||n,'me','post','早期內容',?,'old-'||n,'user',?+n FROM past",club,past);
    for(const a of ['r0','r1']){
      db.run("INSERT INTO an_rsvp(event,account,state,gen,ver,updated_at) "+
        "SELECT 'old-'||n,?,'yes','sys',1,?+n FROM past",a,past);
      db.run("INSERT INTO an_visits(event,ver,account,arrived_at,until_at,source,peer) "+
        "SELECT 'old-'||n,1,?,?+n,?+n,'rule',? FROM past",a,past,past+M,a==='r0'?'r1':'r0');
    }
  });
  db.raw.exec('PRAGMA query_only=ON');
  const lookup=D.outing,seen=[],queries=[],all=db.all;
  D.outing=id=>{seen.push(id);return lookup(id);};
  db.all=(q,...args)=>{queries.push(q);return all(q,...args);};
  const start=performance.now();
  assert.deepEqual(read().items.map(x=>x.title),['湖畔書展']);
  assert.deepEqual(seen,['r0','r1']);
  assert.equal(queries.filter(q=>q.includes('an_visits')).length,1);
  assert.deepEqual(read('r2').items,[]);
  assert.deepEqual(seen,['r0','r1','r2']);
  t.diagnostic('20k archived events, 40k visits, two reads in '+(performance.now()-start).toFixed(1)+' ms');
});

test('安靜時段在報名後調整，兩個檢視只收調整後確實到場的活動，不翻出舊活動',t=>{
  const {D,read,T,env,create,set,attend}=scene(t,2);
  const at=T+H,id=create('書展',at);
  env.now=T+10*M;
  set({quiet:{on:true,from:'23:00',to:'07:00'}});
  const calendar=()=>A.roleAgenda(D,'r0',T,T+4*H);
  assert.deepEqual(calendar(),[],'do not publish an older RSVP');
  assert.deepEqual(read().items,[]);
  env.now=at+H;
  for(const who of ['r0','r1'])assert.equal(attend(who,id,at),1);
  assert.deepEqual(read().items,[{title:'書展',source:'club',at,peer:{name:'青禾',meeting:1,ordinal:0}}]);
  assert.deepEqual(calendar(),[{title:'書展',source:'club',at,state:'attended'}]);
  set({quiet:{on:false}});
  assert.deepEqual(read().items,[]);
  assert.deepEqual(calendar(),[]);
});

test('調整主動設定不會改寫已出席的表態，尚未到場者仍只從此刻開始',t=>{
  const {D,db,T,read,next,grants}=scene(t);
  const {id}=next('留住已出席的相遇');
  const time=role=>db.get("SELECT updated_at FROM an_rsvp WHERE event=? AND account=?",id,role).updated_at;
  const snapshot=read();
  assert.equal(snapshot.items[0].peer.meeting,1);
  for(const [who,g] of grants)g.version='ov_sample_'+who;
  A.changedPermission(db,D.now());
  assert.equal(time('r0'),T);
  assert.equal(time('r1'),T);
  assert.equal(time('r2'),D.now());
  assert.deepEqual(read(),snapshot);
  const evidence=who=>{
    const map=new WeakMap();
    const row=A.roleOutings(D,who,null,map).items[0];
    assert.doesNotMatch(JSON.stringify(row),/ov_sample|r[01]|內文/);
    return map.get(row);
  };
  const left=evidence('r0'),right=evidence('r1');
  assert.equal(left.key,right.key);
  assert.equal(left.topic,'閱讀與寫作');
  assert.doesNotMatch(left.key,/留住已出席|內文/);
  for(const [who,other] of [['r0','r1'],['r1','r0']])
    assert.equal(left.proof,A.phonePeers(D,who,true).find(r=>r.id===other).proof);
  grants.get('r0').version='ov_renewed';
  assert.notEqual(left.key,evidence('r1').key);
});

test('只有本人已完成的那一版活動可從事件簿回到原文，不會夾帶他人資料',t=>{
  const {D,env,db,grants,next}=scene(t);
  const {id,at}=next('週末分享');
  grants.clear(); // Logging an event does not require or enable profile outings.
  const source=()=>A.visitSource(D,'r0',id+':1',false), post=db.get('SELECT ref FROM an_events WHERE id=?',id).ref;
  assert.deepEqual(source(),{at,post});
  assert.equal(A.visitSource(D,'r2',id+':1',false),null);
  for(const ref of [id,id+':2',id+':01',id+':1e0',id+':1.0',undefined,null])
    assert.equal(A.visitSource(D,'r0',ref,false),null);
  assert.equal(A.visitSource(D,'r0',id+':1',true),null);
  for(const change of [
    "UPDATE an_events SET spread=2",
    "UPDATE an_posts SET vis='private'",
    "UPDATE an_posts SET basis='invalid'",
    "UPDATE an_rsvp SET state='no' WHERE account='r0'",
    "UPDATE an_visits SET until_at=arrived_at+99999999",
    "UPDATE an_communities SET archived_at=1000",
    "DELETE FROM an_members WHERE account='me'",
    "DELETE FROM an_members WHERE account='r0'"
  ]){
    db.run('SAVEPOINT change');
    db.run(change);
    assert.equal(source(),null,change);
    db.run('ROLLBACK TO change');
    db.run('RELEASE change');
  }
  assert.equal(A.visitSource({...D,current:()=>false},'r0',id+':1',false),null);
  assert.equal(A.visitSource({...D,allowed:()=>false},'r0',id+':1',false),null);
  assert.deepEqual(source(),{at,post});
  env.now+=30*DAY;
  assert.equal(source(),null);
});
test('世界新聞也需要本人出席，關閉來源後舊的事件簿連結不再適用',t=>{
  const {D,env,T,set,attend,db}=scene(t,2);
  set({world:true,worldActors:true});
  db.tx(()=>A.advanceWorld(D));
  const {id}=A.events(D).find(x=>x.src==='city');
  const source=()=>A.visitSource(D,'r0',id+':1',true);
  assert.equal(source(),null);
  env.now=T+H;
  assert.equal(attend('r0',id,T+H/2),1);
  const post=db.get('SELECT ref FROM an_events WHERE id=?',id).ref;
  assert.deepEqual(source(),{post,at:T+H/2});
  assert.equal(A.visitSource(D,'r0',id+':1',false),null);
  set({worldActors:false});
  assert.equal(source(),null);
  env.now+=H;
  set({worldActors:true});
  assert.equal(source(),null);
});
