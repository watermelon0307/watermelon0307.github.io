// Rule decisions, visits and simulated social contact. Real SQLite and an explicit clock.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {A,setup} from './angel-test-db.mjs';

const M=60000, H=60*M, day=24*H;
const tuning={sleepBelow:20,stepMin:30,actions:Object.fromEntries(['watch_show','create','study','reflect','browse'].map(id=>[id,{cost:8}]))};
function fixture(t,n=2,enabled=true,freq='normal'){
  const {D,env,db}=setup(t,n);
  const T=D.now(), cfg=p=>A.setCfg(db,p,env.now);
  cfg({ai:false,participate:enabled,freq});
  const club=A.createClub(D,{name:'小小讀書會',topic:'閱讀',members:D.cast().map(a=>a.id)});
  assert.ok(club.id,JSON.stringify(club));
  D.decideEvent=()=>'yes';
  const create=(overrides={})=>db.tx(()=>A.write(D,{event:true,vis:'public',title:'週末書展',text:'下午來看展覽',
    community:club.id,startsAt:T+H,durationMin:90,...overrides}));
  const pick=(id,at=T+H,energy=70,fatigue=.15)=>{
    const plan=A.plansFor(D,id,T,env.now);
    return plan?.(at,{energy,fatigue},tuning)??null;
  };
  const commit=(id,...v)=>db.tx(()=>A.recordVisits(D,id,v));
  return {D,db,T,env,cfg,club,create,pick,commit};
}
test('opt-in is separate from AI, existing version, public feed and phone library',async t=>{
  const {D,db,T,env,cfg,create,pick}=fixture(t,2,false);
  const id=create().event;
  assert.deepEqual(A.event(D,id).rsvps.map(r=>r.gen),['user','','']);
  assert.equal(A.cfg(db).participateSince,0);
  cfg({soul:true,library:true,participate:'true',participateSince:T-H});
  assert.equal(A.cfg(db).participate,false);
  env.now+=2*H;
  cfg({soul:false,library:false,participate:true,participateSince:T-H});
  assert.equal(A.cfg(db).participateSince,env.now);
  assert.equal(pick('r0'),null);
  const later=create({startsAt:T+3*H}).event;
  assert.equal(A.event(D,later).rsvps.filter(r=>r.gen==='sys').length,2);
  const res=await A.tick(D,{force:true});
  assert.equal(res.decisions,0);
  assert.equal(db.get("SELECT count(*) n FROM an_comments").n,0);
  assert.equal(env.requests.length,0);
});
test('durations, old rows, missing times and the exact interval [start,end)',t=>{
  const {D,T,create}=fixture(t);
  for(const invalid of [null,'30',31,0,Infinity,false,{},-60,181])assert.equal(create({durationMin:invalid}).status,400);
  assert.equal(A.eventWindow({starts_at:null},T).phase,'record');
  assert.equal(A.eventWindow({starts_at:T,spread:2},T).phase,'cancelled');
  assert.equal(A.eventWindow({starts_at:T,ends_at:T-H},T).endsAt,T+H);
  for (const durationMin of [30,60,90,120,180]){
    const id=create({durationMin}).event;
    const old=D.now(),end=old+H+durationMin*M;
    const e=D.db.get('SELECT * FROM an_events WHERE id=?',id);
    assert.equal(e.ends_at,end);
    assert.equal(A.eventWindow(e,T+H-1).phase,'upcoming');
    assert.equal(A.eventWindow(e,T+H).phase,'running');
    assert.equal(A.eventWindow(e,end-1).phase,'running');
    assert.equal(A.eventWindow(e,end).phase,'finished');
  }
});
test('duplicate submission checks duration, reschedule keeps duration, stale check-in rejected',t=>{
  const {D,env,T,create}=fixture(t);
  const operationId='request_2026121800',id=create({operationId}).event;
  assert.ok(create({operationId}).duplicate);
  assert.equal(create({operationId,durationMin:120}).status,409);
  assert.equal(A.checkIn(D,id,{ver:1}).status,409);
  assert.equal(A.reschedule(D,id,{startsAt:T+2*H,ver:1}).ver,2);
  assert.equal(A.event(D,id).endsAt,T+3.5*H);
  assert.equal(A.reschedule(D,id,{startsAt:T+2*H,ver:1}).duplicate,true);
  env.now=T+2*H;
  assert.equal(A.checkIn(D,id,{ver:1}).status,409);
  assert.equal(A.reschedule(D,id,{startsAt:T+4*H,ver:2}).status,409);
  const view=A.event(D,id);
  assert.equal(view.attendance.canCheckIn,true);
  assert.equal(view.attendance.people.length,0);
  assert.equal(A.checkIn(D,id,{ver:2}).at,env.now);
  assert.equal(A.checkIn(D,id,{ver:2}).duplicate,true);
  assert.equal(A.event(D,id).attendance.mine,true);
  assert.equal(A.event(D,id).attendance.canCheckIn,false);
  assert.equal(D.db.get("SELECT COUNT(*) n FROM an_log WHERE act='check_in'").n,1);
  env.now=T+4*H;
  assert.equal(A.event(D,id).phase,'finished');
  assert.ok(A.checkIn(D,id,{ver:2}).duplicate);
});
test('a full review never claims to be clear when the query exceeds its bounded window',t=>{
  const {D,db,T,create}=fixture(t);
  const event=create().event;
  const copy=(table,row)=>db.run('INSERT INTO '+table+' ('+Object.keys(row).join(',')+') VALUES ('+Object.keys(row).map(()=>'?').join(',')+')',...Object.values(row));
  const e=db.get("SELECT * FROM an_events WHERE id=?",event);
  const p=db.get("SELECT * FROM an_posts WHERE id=?",e.ref);
  const r=db.get("SELECT * FROM an_rsvp WHERE event=? AND account='r0'",event);
  const add=n=>{
    const id='event_'+n,ref='post_'+n;
    copy('an_events',{...e,id,ref});
    copy('an_posts',{...p,id:ref,event:id});
    copy('an_rsvp',{...r,event:id});
  };
  const check=()=>A.roleCommitments({...D,canCompare:()=>true},'r0',T,T+3*H,T);
  db.tx(()=>{for(let i=1;i<128;i++)add(i);});
  assert.equal(check().items.length,128);
  add(128);
  assert.deepEqual(check(),{overflow:true});
  db.run("UPDATE an_posts SET deleted=1 WHERE id='post_7'");
  assert.equal(check().items.length,128);
});
test('opt-in schedule review only reads upcoming anonymous windows with live consent, membership, version and birth',t=>{
  const {D,db,env,T,cfg,create,club}=fixture(t);
  const id=create().event;
  const before=db.get('SELECT total_changes() n').n;
  const check=(changes={},born=T-1)=>A.roleCommitments({...D,canCompare:n=>n==='r0',...changes},'r0',T,T+3*H,born);
  const good={sources:['club'],items:[{start:T+H,end:T+H+90*M,source:'club'}]};
  assert.deepEqual(check(),good);
  for(const deny of [{current:()=>false},{allowed:()=>false},{canCompare:()=>false},{canCompare:undefined}])
    assert.equal(check(deny),null);
  assert.deepEqual(check({},T+1),{sources:['club'],items:[]});
  assert.equal(A.roleCommitments(D,'r0',T,T+3*H,T),null);
  assert.equal(A.roleCommitments({...D,canCompare:()=>true},'r0',T,T+41*day,T),null);
  assert.equal(before,db.get('SELECT total_changes() n').n);
  env.now=T+H+M;
  assert.deepEqual(check().items,[]);
  const at=(from,override={})=>A.roleCommitments({...D,canCompare:()=>true,...override},'r0',from,T+3*H,T-1,{overlap:true});
  assert.deepEqual(at(T+2*H),good);
  assert.deepEqual(at(T+H+90*M),{sources:['club'],items:[]});
  assert.equal(at(T+2*H,{canCompare:()=>false}),null);
  db.run('UPDATE an_events SET ver=ver+1 WHERE id=?',id);
  assert.deepEqual(at(T+2*H),{sources:['club'],items:[]});
  db.run('UPDATE an_events SET ver=ver-1 WHERE id=?',id);
  env.now=T;
  db.run('UPDATE an_events SET ver=ver+1 WHERE id=?',id);
  assert.deepEqual(check().items,[]);
  db.run('UPDATE an_events SET ver=ver-1,spread=2 WHERE id=?',id);
  assert.deepEqual(check().items,[]);
  db.run('UPDATE an_events SET spread=0 WHERE id=?',id);
  assert.deepEqual(check(),good);
  db.run("UPDATE an_members SET created_at=? WHERE community=? AND account='r0'",T+1,club.id);
  assert.deepEqual(check().items,[]);
  db.run("UPDATE an_members SET created_at=? WHERE community=? AND account='r0'",T,club.id);
  assert.deepEqual(check(),good);
  cfg({participate:false});
  assert.equal(check(),null);
  env.now+=M;
  cfg({participate:true});
  assert.deepEqual(check().items,[]);
});
test('private role agenda distinguishes accepted from visited, filters activity and rechecks membership',t=>{
  const {D,db,env,T,cfg,create,pick,commit,club}=fixture(t);
  const id=create().event;
  const before=db.get('SELECT total_changes() n').n;
  const rows=()=>A.roleAgenda(D,'r0',T,T+3*H);
  assert.deepEqual(rows(),[{at:T+H,title:'週末書展',source:'club',state:'accepted'}]);
  assert.equal(before,db.get('SELECT total_changes() n').n);
  assert.deepEqual(A.roleAgenda(D,'me',T,T+3*H),[]);
  assert.deepEqual(A.roleAgenda(D,'r0',T,T+H),[]);
  assert.deepEqual(A.roleAgenda({...D,allowed:()=>false},'r0',T,T+3*H),[]);
  env.now=T+2*H;
  assert.equal(commit('r0',pick('r0',T+H+10*M).visit),1);
  env.now=T+3*H;
  assert.deepEqual(rows(),[{at:T+H+10*M,title:'週末書展',source:'club',state:'attended'}]);
  assert.deepEqual(A.roleAgenda(D,'r1',T,T+3*H),[]);
  env.owner=false;assert.deepEqual(rows(),[]);env.owner=true;
  db.run("UPDATE an_members SET created_at=? WHERE community=? AND account='me'",env.now,club.id);
  assert.deepEqual(rows(),[]);
  db.run("UPDATE an_members SET created_at=? WHERE community=? AND account='me'",T,club.id);
  assert.equal(rows().length,1);
  db.run("UPDATE an_events SET spread=2 WHERE id=?",id);
  assert.deepEqual(rows(),[]);
  db.run("UPDATE an_events SET spread=0 WHERE id=?",id);
  cfg({participate:false});assert.deepEqual(rows(),[]);
  cfg({participate:true});assert.deepEqual(rows(),[]);
  assert.equal(db.get("SELECT COUNT(*) n FROM an_visits").n,1);
});
test('RSVP does not count as a visit, overlap changes both ties once without following',t=>{
  const {D,db,env,T,create,pick,commit}=fixture(t);
  const id=create().event;
  assert.equal(A.event(D,id).counts.yes,3);
  assert.ok(A.event(D,id).rsvps.filter(x=>x.gen==='sys').every(r=>r.genLabel==='規則模擬' && !r.text && !r.comment));
  env.now=T+2*H;
  const a=pick('r0'),b=pick('r1',T+H+10*M);
  assert.equal(a.action,'study');
  assert.equal(a.reason,'event');
  assert.deepEqual(a.visit,{id,ver:1,at:T+H,until:T+H+30*M});
  assert.equal(commit('r0',a.visit),1);
  assert.equal(A.event(D,id).attendance.pairs,0);
  assert.equal(commit('r1',b.visit),1);
  assert.equal(commit('r1',b.visit),0);
  assert.equal(pick('r0'),null);
  assert.equal(A.event(D,id).attendance.pairs,1);
  assert.equal(A.event(D,id).attendance.mine,false);
  const ties=db.all("SELECT * FROM an_ties WHERE (a='r0' AND b='r1') OR (a='r1' AND b='r0')");
  assert.equal(ties.length,2);
  assert.ok(ties.every(r=>r.fam===.01 && r.coop===.01 && r.follow===0));
  assert.equal(db.get("SELECT COUNT(*) n FROM an_log WHERE act='event_meet'").n,2);
  assert.ok(!db.get("SELECT 1 FROM an_reacts"));
});
test('touching boundaries never count as meeting, no energy or wrong hour means no visit',t=>{
  const {db,env,T,create,pick,commit}=fixture(t);create();env.now=T+2.5*H;
  for(const args of [[T+H-1],[T+2.5*H],[T+H,24],[T+H,90,.81]])assert.equal(pick('r0',...args),null);
  assert.equal(commit('r0',pick('r0').visit),1);
  assert.equal(commit('r1',pick('r1',T+1.5*H).visit),1);
  assert.equal(db.get("SELECT count(*) n FROM an_visits WHERE peer IS NOT NULL").n,0);
  assert.equal(db.get("SELECT count(*) n FROM an_log WHERE act='event_meet'").n,0);
});

test('withdrawal or missing adapters at write time prevent a late commitment',t=>{
  for(const mode of ['off','owner','muted','actor','left','expired','post','archive','me-left','hours','adapter','version','cover','sleep','no']){
    const {D,db,env,T,cfg,create,club,pick,commit}=fixture(t);
    const result=create(),event=result.event;
    env.now=T+2*H;
    const v=pick('r0').visit;
    switch(mode) {
      case 'off': cfg({participate:false});break;
      case 'owner':env.owner=false;break;
      case 'muted':A.block(D,'r0','mute');break;
      case 'actor':env.denied.add('r0');break;
      case 'left':db.run("DELETE FROM an_members WHERE community=? AND account='r0'",club.id);break;
      case 'expired':env.now+=day;break;
      case 'post':A.remove(D,result.id);break;
      case 'archive':A.archiveClub(D,club.id,true);break;
      case 'me-left':db.run("DELETE FROM an_members WHERE community=? AND account='me'",club.id);break;
      case 'hours':cfg({quiet:{on:true,from:'16:00',to:'16:30'}});break;
      case 'adapter':delete D.allowed;break;
      case 'version':db.run("UPDATE an_events SET ver=2 WHERE id=?",event);break;
      case 'cover':db.run("UPDATE an_posts SET vis='private' WHERE id=?",result.id);break;
      case 'sleep':db.run("UPDATE an_accounts SET habit=? WHERE id='r0'",JSON.stringify({sleep:['16:00','16:30']}));break;
      case 'no':db.run("UPDATE an_rsvp SET state='no' WHERE account='r0'");break;
    }
    assert.equal(commit('r0',v),0,mode);
    assert.equal(pick('r0'),null,mode);
    assert.equal(db.get("SELECT COUNT(*) n FROM an_visits").n,0,mode);
  }
});
test('reactivation never authorizes hours missed while paused, muted or archived',t=>{
  for(const k of ['participate','freq','block','archive','actor']){
    const {D,env,T,create,club,cfg,pick}=fixture(t);
    create({durationMin:180});
    if(k==='participate')cfg({participate:false});
    if(k==='freq')cfg({freq:'off'});
    if(k==='block')A.block(D,'r0','block');
    if(k==='archive')A.archiveClub(D,club.id,true);
    env.now=T+2*H;
    if(k==='participate')cfg({participate:true});
    if(k==='freq')cfg({freq:'normal'});
    if(k==='block')A.block(D,'r0','none');
    if(k==='archive')A.archiveClub(D,club.id,false);
    if(k==='actor')A.changedPermission(D.db,D.now(),'r0');
    env.now+=H;
    assert.equal(pick('r0'),null,k);
    assert.ok(pick('r0',T+2*H),k);
  }
});
test('consent must hold for both parties when matching an overlapping step',t=>{
  const {D,db,env,T,create,pick,commit}=fixture(t);
  const id=create().event;env.now=T+2*H;
  assert.equal(commit('r0',pick('r0').visit),1);
  A.block(D,'r0','block');
  assert.equal(commit('r1',pick('r1').visit),1);
  const view=A.event(D,id);
  assert.equal(view.attendance.pairs,0);
  assert.deepEqual(view.attendance.people.map(x=>x.id),['r1']);
  assert.equal(db.get("SELECT COUNT(*) n FROM an_log WHERE act='event_meet'").n,0);
});
test('no forged visit can exceed the declared interval or claim the future',t=>{
  const {env,T,create,pick,commit}=fixture(t);create();env.now=T+2*H;
  const v=pick('r0').visit;
  for(const patch of [{id:'not-real'},{ver:2},{at:v.at-1},{until:v.at},{until:env.now+1},{at:null},{at:NaN},{until:Infinity}])
    assert.equal(commit('r0',{...v,...patch}),0);
  assert.equal(commit('me',v),0);
  assert.equal(commit('r0',v),1);
});
test('hour boundaries, activity budget and version changes cannot repeat a simulated contact',t=>{
  for(const [freq,cap] of [['low',1],['normal',2],['high',3]]){
    const {db,T,env,create,commit,pick}=fixture(t,1,true,freq);
    for(let n=0;n<9;n++)create({startsAt:T+(n+1)*H,durationMin:30});
    assert.equal(db.get("SELECT COUNT(*) n FROM an_log WHERE act='event_decision'").n,cap*2);
    env.now=T+10*H;
    let count=0;
    for(let n=1;n<=9;n++){
      const v=pick('r0',T+n*H)?.visit;
      if(v) count+=commit('r0',v);
    }
    assert.equal(count,cap);
  }
});
test('failed second tie update rolls back both sides, attendance, log and peer state',t=>{
  const {D,db,env,T,create,pick,commit}=fixture(t);const id=create().event;env.now=T+2*H;
  assert.equal(commit('r0',pick('r0').visit),1);
  db.raw.exec("CREATE TRIGGER fail_meet BEFORE INSERT ON an_log WHEN new.act='event_meet' AND new.actor='r0' BEGIN SELECT RAISE(ABORT,'write-fault'); END;");
  const v=pick('r1').visit;
  assert.throws(()=>commit('r1',v),/write-fault/);
  assert.equal(db.get("SELECT COUNT(*) n FROM an_ties WHERE a IN ('r0','r1') AND b IN ('r0','r1')").n,0);
  assert.deepEqual(db.all("SELECT account,peer FROM an_visits").map(x=>[x.account,x.peer]),[['r0',null]]);
  assert.equal(db.get("SELECT COUNT(*) n FROM an_log WHERE act='event_meet'").n,0);
  db.raw.exec("DROP TRIGGER fail_meet");
  assert.equal(commit('r1',v),1);
  assert.equal(A.event(D,id).attendance.pairs,1);
});
test('an AI response is usable only with the original valid comment',t=>{
  const {db,env,T,create,pick}=fixture(t);
  const res=create();env.now=T+2*H;
  db.run("UPDATE an_rsvp SET gen='ai',ref='reply' WHERE account='r0'");
  assert.equal(pick('r0'),null);
  db.run("INSERT INTO an_comments(id,post,author,text,gen,stance,created_at) VALUES ('reply',?,'r1','同意','ai','agree',?)",res.id,T);
  assert.equal(pick('r0'),null);
  db.run("UPDATE an_comments SET author='r0'");
  assert.ok(pick('r0'));
  db.run("UPDATE an_comments SET deleted=1");
  assert.equal(pick('r0'),null);
});
test('only owned roles can be simulated, no leaked state, no synthetic comments',t=>{
  const {D,db,create}=fixture(t,4);
  db.run("UPDATE an_accounts SET mine=0 WHERE id='r3'");
  db.run("UPDATE an_accounts SET kind='official' WHERE id='r1'");
  D.decideEvent=id=>({r0:'yes',r1:'maybe',r2:'no',r3:'yes'})[id];
  const w=create(),r=A.event(D,w.event);
  assert.deepEqual(r.counts,{yes:2,maybe:1,no:1,waiting:1,said:0,stale:0});
  assert.equal(db.get("SELECT count(*) n FROM an_comments").n,0);
  assert.equal(r.rsvps.filter(x=>x.gen==='sys').length,3);
});
test('upgrade and rollback preserve event rows, default one hour and repeatable migration',t=>{
  const {D,db,T,create}=fixture(t);const id=create().event;
  A.rollbackStep(db,'attendance');
  db.run("UPDATE an_events SET ends_at=NULL");
  A.migrate(db);A.migrate(db);
  assert.equal(A.event(D,id).endsAt,T+2*H);
  assert.ok(db.get("SELECT 1 FROM sqlite_master WHERE name='an_visits'"));
  assert.equal(db.get("SELECT COUNT(*) n FROM an_rsvp WHERE event=?",id).n,3);
});

test('only a verified visit can enter a role’s chat as participation, and preview matches',t=>{
  const {D,db,T,env,create,pick,commit,cfg,club}=fixture(t,3);
  const result=create();
  const chat=id=>A.ctxFor(db,id,env.now,D);
  assert.doesNotMatch(chat('r0'),/你參加了/);
  env.now=T+2*H;
  commit('r0',pick('r0').visit);
  assert.match(chat('r0'),/你參加了：社團活動「週末書展」（規則模擬）/);
  const preview=A.spacePreview(D,{as:'r0'}).chat.items;
  assert.ok(preview.some(x=>x.kind==='event-in'));
  assert.doesNotMatch(chat('r1'),/你參加了/);
  assert.match(chat('r1'),/進行中/);
  assert.doesNotMatch(A.ctxFor(db,'r0',env.now),/你參加了/);
  env.denied.add('r0');
  assert.doesNotMatch(chat('r0'),/你參加了/);
  env.denied.clear();
  cfg({ctx:false});
  assert.equal(chat('r0'),'');
  cfg({ctx:true});
  A.block(D,'r0','block');
  assert.equal(chat('r0'),'');
  A.block(D,'r0','none');
  A.archiveClub(D,club.id,true);
  assert.doesNotMatch(chat('r0'),/週末書展/);
  assert.deepEqual(A.event(D,result.event).attendance.people,[]);
  A.archiveClub(D,club.id,false);
  A.remove(D,result.id);
  assert.equal(A.event(D,result.event),null);
  assert.doesNotMatch(chat('r0'),/週末書展/);
});
test('sensitive content, departed members and blocked actors never produce a public decision or social context',t=>{
  const {D,db,T,env,create,club}=fixture(t,2);
  D.crisis=()=>true;
  const result=create();
  assert.equal(A.event(D,result.event).counts.yes,1);
  assert.doesNotMatch(A.ctxFor(db,'r0',T,D),/週末書展/);
  D.crisis=()=>false;
  db.run("DELETE FROM an_members WHERE account='r0' AND community=?",club.id);
  const fresh=create({title:'明天讀什麼',text:'新書'});
  assert.doesNotMatch(A.ctxFor(db,'r0',T,D),/明天讀什麼|新書/);
  env.now=T+H;
  assert.equal(A.checkIn(D,result.event,{ver:0}).status,409);
  env.owner=false;
  assert.equal(A.checkIn(D,fresh.event,{ver:1}).status,409);
  env.owner=true;
  db.run("DELETE FROM an_members WHERE account='me' AND community=?",club.id);
  assert.equal(A.checkIn(D,fresh.event,{ver:1}).status,403);
});

test('public profile journal resolves the event, hiding removed or blocked people and never raw ids',t=>{
  const {D,db,T,env,pick,commit,create,club}=fixture(t);
  const {event}=create();
  env.now=T+2*H;
  commit('r0',pick('r0').visit);commit('r1',pick('r1').visit);
  const history=()=>A.account(D,'r0').log.filter(r=>/^event_(decision|visit|meet)$/.test(r.act));
  assert.equal(history().length,3);
  assert.ok(history().every(x=>x.note.includes('週末書展') && !x.note.includes(event)));
  assert.equal(history().find(x=>x.act==='event_meet').target.id,'r1');
  A.block(D,'r1','mute');
  assert.ok(!history().some(x=>x.act==='event_meet'));
  assert.ok(!A.account(D,'r0').ties.some(x=>x.who.id==='r1'));
  assert.ok(!A.event(D,event).rsvps.some(x=>x.who.id==='r1'));
  A.archiveClub(D,club.id,true);
  assert.deepEqual(history(),[]);
  assert.equal(A.exportAll(db).an_visits.length,2);
});
test('社團歷史在退出、重新加入、封存或失去共同出席憑據後隱藏，保留存檔',t=>{
  for(const mode of ['leave','rejoin','me','archive','pair','version']){
    const {D,db,env,T,create,pick,commit,club,cfg}=fixture(t);
    const {event}=create();env.now=T+2*H;
    for(const who of ['r0','r1'])assert.equal(commit(who,pick(who).visit),1);
    assert.deepEqual(A.phonePeers(D,'r0'),['r1']);
    cfg({participate:false});
    assert.deepEqual(A.phonePeers(D,'r0'),[]);
    assert.equal(A.account(D,'r0').ties[0].who.id,'r1');
    switch(mode){
      case 'leave':db.run("DELETE FROM an_members WHERE community=? AND account='r1'",club.id);break;
      case 'rejoin':db.run("UPDATE an_members SET created_at=? WHERE community=? AND account='r1'",env.now+1,club.id);break;
      case 'me':db.run("DELETE FROM an_members WHERE community=? AND account='me'",club.id);break;
      case 'archive':A.archiveClub(D,club.id,true);break;
      case 'pair':db.run("DELETE FROM an_visits WHERE account='r1'");break;
      case 'version':db.run("UPDATE an_events SET ver=ver+1 WHERE id=?",event);break;
    }
    const a=A.account(D,'r0');
    assert.deepEqual(a.ties,[],mode);
    assert.ok(!a.log.some(r=>r.act==='event_meet'),mode);
    assert.equal(db.get("SELECT COUNT(*) n FROM an_log WHERE act='event_meet'").n,2);
  }
});
test('community loads 30 activities with one batched read per event table',t=>{
  const {D,db,club,create}=fixture(t,12,false);
  const trace=()=>{
    const reads=[];
    const prev={all:db.all,get:db.get};
    for (const fn of ['get','all'])db[fn]=function(sql,...args){reads.push(sql);return prev[fn].call(db,sql,...args);};
    try{
      const events=A.community(D,club.id,{}).events;
      for(const table of ['an_events','an_rsvp','an_visits']){
        const re=new RegExp('FROM '+table+'\\b','i');
        assert.equal(reads.filter(x=>re.test(x)).length,1,table);
      }
      console.log('community size',events.length,'reads',reads.length);
      return {views:events.length,reads:reads.length};
    }finally{Object.assign(db,prev);}
  };
  create();
  const first=trace();
  for(let i=1;i<30;i++)create({title:'閱讀日 '+i});
  const full=trace();
  assert.equal(first.views,1);
  assert.equal(full.views,30);
  assert.ok(full.reads<=first.reads+2,'feed and events are batched');
});
test('per-pass budget and pagination skip unavailable roles without starving later invitations',async t=>{
  const {D,db,env,create}=fixture(t,12);
  for(let i=0;i<10;i++)env.denied.add('r'+i);
  const id=create().event;
  assert.equal(A.event(D,id).rsvps.filter(r=>r.gen==='sys').length,2);
  env.denied.clear();
  for(let i=0;i<5;i++){
    const m=await A.tick(D,{force:true});
    assert.ok(m.decisions<=4);
  }
  assert.equal(db.get("SELECT count(*) n FROM an_rsvp WHERE gen='sys' AND event=?",id).n,12);
  assert.equal(db.get("SELECT count(*) n FROM an_log WHERE act='event_decision'").n,12);
});
