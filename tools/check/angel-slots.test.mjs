// Private time previews use the same SQLite database and write transaction
// as the club, never a second attendance or planner database.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {A,setup} from './angel-test-db.mjs';
const M=60000, H=60*M;

function fixture(t,n=3){
  const {D,db,env}=setup(t,n);
  const T=env.now,settings=p=>A.setCfg(db,p,env.now);
  settings({ai:false,freq:'normal',participate:true,quiet:{on:false}});
  const make=(name='林間讀書會')=>A.createClub(D,{name,topic:'閱讀',members:D.cast().map(a=>a.id)}).id;
  const club=make();
  const start=T+H/2,reads=[];
  env.hours=()=>2;
  D.clubHours=(id,first,count)=>{
    reads.push(id);
    return {born:T-1,cells:Array.from({length:count},(_,i)=>env.hours(id,first+i*H/2))};
  };
  const input=(p={},id=club)=>A.clubSlots(D,id,{durationMin:60,...p});
  const send=(s,over={})=>db.tx(()=>A.write(D,{event:true,community:club,vis:'public',text:'交換一本書',title:'秋天的書',
    startsAt:s.startsAt,slot:s.ticket,durationMin:60,operationId:'bookclub_slot_test01',...over}));
  const posts=()=>db.get("SELECT COUNT(*) n FROM an_posts WHERE author='me' AND event IS NOT NULL").n;
  return {D,db,env,make,T,start,settings,reads,club,input,send,posts};
}

test('aggregate slots rank full spans, avoid overlap and do not mutate the database',t=>{
  const {db,env,T,start,input,reads,posts}=fixture(t);
  env.hours=(id,at)=>at===start+H/2&&id==='r2'?0:at===start+H?1:2;
  const before=db.get('SELECT total_changes() AS n').n;
  const plan=input();
  assert.deepEqual(reads,['r0','r1','r2']);
  assert.equal(plan.slots.length,3);
  assert.equal(plan.slots[0].startsAt,start+1.5*H);
  for(const [i,s] of plan.slots.entries()){
    assert.deepEqual(Object.keys(s).sort(),['available','estimated','startsAt','ticket']);
    assert.equal(s.available,3);
    assert.equal(s.estimated,false);
    assert.ok(s.startsAt>T && s.startsAt+H<=T+24*H);
    if(i)assert(s.startsAt-plan.slots[i-1].startsAt>=H);
  }
  assert.equal(db.get('SELECT total_changes() AS n').n,before);
  assert.deepEqual(env.requests,[]);
  assert.deepEqual(env.reads,[]);
  assert.equal(posts(),0);
  env.hours=()=>1;
  assert.equal(input().slots[0].estimated,true);
  env.hours=(id,at)=>at===start||at===start+H/2?2:0;
  assert.equal(input().slots.length,1);
  assert.equal(input({durationMin:90}).slots.length,0);
  for(const durationMin of [30,60,90,120,180])assert.equal(input({durationMin}).durationMin,durationMin);
  for(const durationMin of [15,300,'60',{},null])assert.equal(input({durationMin}).status,400);
});

test('quiet periods apply to every minute including a break inside the event',t=>{
  const {start,input,settings,env}=fixture(t);
  settings({quiet:{on:true,from:'15:44',to:'15:45'}});
  assert.equal(input().slots[0].startsAt,start+H/2);
  settings({quiet:{on:true,from:'21:00',to:'08:00'}});
  env.hours=(id,at)=>new Date(at).getHours()>=20||new Date(at).getHours()<10?2:0;
  const plan=input({durationMin:120});
  assert.equal(plan.slots.length,1);
  assert.equal(new Date(plan.slots[0].startsAt).getHours(),8);
  settings({quiet:{on:true,from:'14:00',to:'23:59'}});
  assert.equal(input().status,403);
});

test('account, consent, archive, membership, blocks and role eligibility are checked before reading',t=>{
  const {D,db,env,club,input,reads,settings}=fixture(t,2);
  for(const operation of [{participate:false},{participate:true,freq:'off'}]){
    settings(operation);
    assert.equal(input().status,403);
  }
  settings({freq:'normal',participate:true});
  env.owner=false;
  assert.equal(input().status,403);
  env.owner=true;
  assert.equal(input({},'not-a-club').status,403);
  A.archiveClub(D,club,true);
  assert.equal(input().status,403);
  A.archiveClub(D,club,false);
  assert.deepEqual(reads,[]);
  env.denied.add('r0');
  assert.equal(input({actors:['r0','r1']}).status,403);
  env.denied.clear();
  A.block(D,'r0','mute');
  assert.equal(input().status,403);
  A.block(D,'r0','block');
  assert.equal(input().status,403);
  A.block(D,'r0','none');
  db.run("UPDATE an_accounts SET mine=0 WHERE id='r0'");
  assert.equal(input().status,403);
  assert(!reads.includes('r0'));
  db.run("DELETE FROM an_members WHERE community=? AND account='me'",club);
  assert.equal(input().status,403);
});

test('proof is local, short lived, single time and duration, with final membership checks and idempotent posting',t=>{
  const {db,D,env,T,input,send,make,posts}=fixture(t,4);
  const other=fixture(t,2);
  const b=make('週末書桌');
  env.denied.add('r3');
  const s=input().slots[0];
  assert.equal(other.send(s).status,409);
  for(const change of [{community:b},{slot:null},{slot:'other'},{durationMin:90},{startsAt:s.startsAt+H/2}])
    assert.equal(send(s,change).status,409);
  env.denied.delete('r3');env.denied.add('r2');
  assert.equal(input().slots[0].available,s.available);
  assert.equal(send(s).status,409,'same size, different cast');
  env.denied.delete('r2');env.denied.add('r3');
  env.owner=false;
  assert.equal(send(s).status,409);
  env.owner=true;env.now+=5*M;
  assert.equal(send(s).status,409);
  assert.equal(posts(),0);
  const next=input().slots[0];
  const r=send(next);
  assert.ok(r.event,JSON.stringify(r));
  assert.equal(send(next).duplicate,true);
  assert.equal(posts(),1);
  assert.equal(A.event(D,r.event).startsAt,next.startsAt);
  const log=JSON.stringify(db.all('SELECT * FROM an_log'))+JSON.stringify(db.all('SELECT * FROM an_posts'))+JSON.stringify(db.all('SELECT * FROM settings'));
  assert(!log.includes(next.ticket));
  assert.equal(input().slots[0].startsAt,next.startsAt+H);
  assert.ok(T<next.startsAt);
});

test('edits keep duration and old revision, and conflicts cannot silently post',t=>{
  const {D,db,input,send,posts,settings,env}=fixture(t);
  const slot=input().slots[0];
  const event=send(slot).event;
  const retry=(s,ver=1)=>db.tx(()=>A.reschedule(D,event,{ver,startsAt:s.startsAt,slot:s.ticket}));
  const change=(p={})=>input({event,ver:1,...p});
  assert.equal(change({durationMin:90}).status,409);
  assert.equal(change({ver:2}).status,409);
  assert.equal(change({event:'unknown'}).status,409);
  const next=change().slots[0];
  assert.notEqual(next.startsAt,slot.startsAt);
  env.hours=id=>id==='r2'?0:2;
  assert.equal(retry(next).status,409);
  assert.equal(A.event(D,event).startsAt,slot.startsAt);
  const replacement=change().slots[0];
  assert.equal(retry(replacement).ver,2);
  assert.equal(retry(replacement).duplicate,true);
  assert.equal(change().status,409);
  assert.equal(A.event(D,event).durationMin,60);
  const stale=input().slots[0];
  settings({participate:false});
  assert.equal(send(stale,{operationId:'another_operation'}).status,409);
  assert.equal(posts(),1);
  // Existing manual editing remains independent of optional availability.
  assert.ok(send(stale,{slot:undefined,operationId:'another_operation'}).event);
});

test('world participation excludes an overlapping interval only while authorised',t=>{
  const {D,db,input,settings}=fixture(t,2);
  D.decideEvent=()=>'yes';
  settings({world:true,worldActors:true});
  const first=input().slots[0];
  db.tx(()=>A.advanceWorld(D));
  const w=A.events(D).find(e=>e.src==='city');
  assert.ok(w.startsAt<first.startsAt+H && w.endsAt>first.startsAt);
  for(const s of input().slots)assert.ok(s.startsAt>=w.endsAt || s.startsAt+H<=w.startsAt);
  D.allowed=(a,kind)=>kind!=='world';
  assert.equal(input().slots[0].startsAt,first.startsAt);
  D.allowed=()=>true;
  settings({worldActors:false});
  assert.equal(input().slots[0].startsAt,first.startsAt);
});

test('an overlapping event registered after preview is rechecked, adjacent intervals remain available',t=>{
  const {D,input,send,make,start,posts}=fixture(t);
  const next=input({durationMin:30}).slots;
  const c=make('其他社團');
  const late=send({startsAt:start+30*M},{durationMin:30,community:c,operationId:'another_club_test01'});
  assert(late.event);
  assert.equal(send(next[1],{durationMin:30}).status,409);
  assert.equal(posts(),1);
  const same=send(next[0],{durationMin:30});
  assert.equal(A.event(D,same.event).startsAt,start);
  assert.equal(posts(),2);
});

test('a selected day in the next week uses the local calendar and is rechecked at commit',t=>{
  const {input,env,send,posts,T}=fixture(t);
  const target=new Date(2026,11,25,12,30).getTime();
  env.hours=(_,at)=>at>=target && at<target+H?1:0;
  assert.equal(input().slots.length,0);
  for(const day of [0,{},null,'2026-12-0','2026/12/25','2026-12-25T00:00']){
    assert.equal(input({day}).status,400,String(day));
  }
  for(const day of ['2026-12-17','2026-12-18','2026-12-26','2026-02-31','2026-13-01']){
    assert.equal(input({day}).status,409,day);
  }
  assert.equal(input({day:'2026-12-24'}).slots.length,0);
  const p=input({day:'2026-12-25'}),s=p.slots[0];
  assert.equal(p.day,'2026-12-25');
  assert.equal(p.slots.length,1);
  assert.equal(s.startsAt,target);
  assert(s.estimated);
  assert.equal(send(s,{startsAt:target-24*H}).status,409);
  env.now=T+M;
  env.hours=()=>0;
  assert.equal(send(s).status,409);
  assert.equal(posts(),0);
  env.hours=()=>1;
  const r=send(s);
  assert(r.event);
  assert.equal(send(s).duplicate,true);
  assert.equal(posts(),1);
});

test('visits use the rolling attendance limit, exactly 24 hours is available again',t=>{
  const {input,D,db,env,send,settings,T}=fixture(t,2);
  settings({freq:'low'});
  D.decideEvent=()=>'yes';
  const id=send(input().slots[0]).event,at=T+H/2;
  env.now=at+H;
  const before=input().slots[0];
  assert(before.startsAt<at+24*H,'only an RSVP should not occupy the next day');
  for(const who of ['r0','r1'])assert.equal(db.tx(()=>A.recordVisits(D,who,[{id,ver:1,at,until:at+H/2}])),1);
  assert.equal(send(before,{operationId:'another_book_slot'}).status,409);
  const after=input({day:'2026-12-19'}).slots;
  assert.equal(after[0].startsAt,at+24*H);
  assert(after.every(s=>s.startsAt>=at+24*H));
  settings({freq:'normal'});
  assert.equal(input().slots[0].startsAt,before.startsAt);
  assert.deepEqual(env.requests,[]);
});

function outing(t,n=4) {
  const f=fixture(t,n),{D,db,T,settings,env,input,send}=f;
  D.decideEvent=()=>'yes';
  settings({freq:'high'});
  const e=send(input().slots[0],{operationId:'first_book_occasion'});
  assert(e.event);
  const again={id:e.event,ver:1};
  const compare=(patch={})=>input({again,...patch});
  const another=(s,patch={})=>send(s,{again,operationId:'second_book_occasion',title:'下一次分享',...patch});
  const arrive=(a,delta=0)=>{
    const at=T+H/2+delta;
    return db.tx(()=>A.recordVisits(D,a,[{...again,at,until:at+H/4}]));
  };
  const finish=()=>{env.now=T+1.5*H;
    assert.equal(arrive('r0'),1);
    assert.equal(arrive('r1',5*M),1);
  };
  return {...f,e,again,compare,another,arrive,finish};
}

test('reunion only reads real, authorised visits. RSVP alone and a supplied guest list grant nothing',t=>{
  const {compare,input,db,D,env,reads,again,finish,club,make,settings}=outing(t);
  reads.length=0;
  for(const bad of [null,[],{},0,{id:again.id,ver:0}])assert.equal(compare({again:bad}).status,400);
  assert.equal(compare().status,409);
  env.now+=H;
  assert.equal(compare().status,409);
  env.now+=H;
  assert.equal(compare().status,403);
  assert.equal(compare({event:again.id,ver:again.ver}).status,400);
  assert.equal(input({again},make('別的社團')).status,409);
  assert.deepEqual(reads,[]);
  finish();
  assert.equal(A.event(D,again.id).counts.yes,5);
  const before=db.get('SELECT total_changes() n').n;
  const plan=compare({actors:['r2','r3'],attendees:['r2','r3']});
  assert.equal(db.get('SELECT total_changes() n').n,before);
  assert.equal(plan.returning,true,JSON.stringify(plan));
  assert.equal(plan.slots[0].available,2);
  assert.deepEqual(reads,['r0','r1']);
  assert.doesNotMatch(JSON.stringify(plan),/角色|秋天的書|r[0123]("|,)|\baccount\b|attendees/);
  for(const who of ['r0','r1']){
    env.denied.add(who);
    assert.equal(compare().status,403);
    env.denied.clear();
  }
  A.block(D,'r0','block');
  assert.equal(compare().status,403);
  A.block(D,'r0','none');
  // Restoring a permission must not import that actor's old visit.
  settings({participate:false});
  env.now+=M;
  settings({participate:true});
  assert.equal(compare().status,403);
  assert.equal(input().slots[0].available,4);
  assert.deepEqual(env.requests,[]);
  assert(db.get('SELECT 1 FROM an_members WHERE community=?',club));
});

test('the next public occasion has one predecessor and separate replies. Removing it reopens planning.',t=>{
  const {D,db,e,again,send,input,compare,another,posts,finish,env}=outing(t);
  finish();
  const s=compare({day:'2026-12-20'}).slots[0];
  assert.equal(another({...s,ticket:undefined}).status,409);
  assert.equal(send(s,{operationId:'missing_past_event'}).status,409);
  assert.equal(another(input().slots[0]).status,409);
  assert.equal(another(s,{again:{id:e.event,ver:2}}).status,409);
  assert.equal(posts(),1);
  const concurrent=compare().slots[0];
  const second=another(s);
  assert(second.event,JSON.stringify(second));
  assert.equal(another(s).duplicate,true);
  assert.equal(another(s,{again:undefined}).status,409);
  assert.equal(another(concurrent,{operationId:'third_book_occasion'}).status,409);
  assert.equal(compare().status,409);
  assert.equal(posts(),2);
  const old=A.event(D,again.id),recent=A.event(D,second.event);
  assert.deepEqual(recent.previous,{id:again.id,post:e.id,title:old.title,startsAt:old.startsAt});
  assert.deepEqual(old.following,{id:second.event,post:second.id,title:recent.title,startsAt:recent.startsAt});
  assert.equal(old.attendance.people.length,2);
  assert.equal(recent.attendance.people.length,0);
  assert.equal(recent.counts.yes,1,'the previous RSVPs are never copied');
  assert.equal(recent.counts.waiting,4);
  assert.equal(db.get('SELECT prior_event FROM an_events WHERE id=?',second.event).prior_event,e.event);
  const text=db.get('SELECT text,basis FROM an_posts WHERE id=?',second.id);
  assert.deepEqual({...text},{text:'交換一本書',basis:'{}'});
  assert(db.tx(()=>A.reschedule(D,second.event,{ver:1,startsAt:s.startsAt+H})).ver===2);
  assert.equal(A.event(D,again.id).following.startsAt,s.startsAt+H);
  A.remove(D,second.id);
  assert(!A.event(D,again.id).following);
  const retry=another(compare().slots[0],{operationId:'replacement_occasion'});
  assert(retry.event);
  A.remove(D,e.id);
  assert(!A.event(D,retry.event).previous);
  assert.equal(compare().status,409);
  assert.equal(env.requests.length,0);
});

test('a cancelled post, rejoin, late arrival, replaced role or live consent change invalidates a reunion proof',t=>{
  for(const what of ['delete','rejoin','rsvp','arrival','born','denied','pause','archive','newowner']){
    const {D,e,db,env,settings,arrive,another,compare,finish,club,posts}=outing(t);
    finish();
    const s=compare().slots[0];
    switch(what){
      case 'delete':A.remove(D,e.id);break;
      case 'rejoin':db.run("UPDATE an_members SET created_at=? WHERE community=? AND account='r0'",env.now,club);break;
      case 'rsvp':db.run("UPDATE an_rsvp SET state='no' WHERE account='r1' AND event=?",e.event);break;
      case 'arrival':assert.equal(arrive('r2',10*M),1);break;
      case 'born':D.clubHours=(id,t,n)=>({born:env.now,cells:Array(n).fill(2)});break;
      case 'denied':env.denied.add('r1');break;
      case 'pause':settings({participate:false});break;
      case 'archive':A.archiveClub(D,club,true);break;
      case 'newowner':env.owner=false;break;
    }
    const result=another(s);
    assert.equal(result.status,409,what+JSON.stringify(result));
    assert.equal(posts(),1);
    assert.deepEqual(env.requests,[]);
  }
});

test('specific dates cross season changes without offering a missing or duplicated wall time',t=>{
  const saved=process.env.TZ;
  try{
    process.env.TZ='America/New_York';
    const {D,env,input}=fixture(t,2);
    let count;
    D.clubHours=(_,at,n)=>{count=n;return {born:1,cells:Array(n).fill(2)};};
    for(const [date,day,cells] of [[new Date(2027,2,13,15),'2027-03-14',46],[new Date(2027,10,6,15),'2027-11-07',50]]){
      env.now=+date;
      const plan=input({day});
      assert.equal(count,cells);
      assert.equal(plan.slots.length,3);
      const seen=new Set();
      for(const s of plan.slots){
        const d=new Date(s.startsAt);
        assert.equal(d.getTimezoneOffset(),new Date(+d+H).getTimezoneOffset());
        assert.equal(+new Date(d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes()),s.startsAt);
        seen.add(d.getHours()+':'+d.getMinutes());
      }
      assert.equal(seen.size,3);
    }
  }finally{
    if(saved===undefined)delete process.env.TZ;
    else process.env.TZ=saved;
  }
});

test('opening an older club upgrades in place, even when only the schema marker is present',t=>{
  const {D,db,e,compare,another,finish}=outing(t);
  finish();
  const old=db.get('SELECT title,body,starts_at,ends_at,ver FROM an_events WHERE id=?',e.event);
  const arrivals=db.all('SELECT * FROM an_visits ORDER BY account');
  db.raw.exec('DROP INDEX idx_an_events_prior; ALTER TABLE an_events DROP COLUMN prior_event');
  assert(db.getSetting('an:mig:events',null));
  for(let i=0;i<2;i++){
    const view=A.event(D,e.event);
    assert.equal(view.title,old.title);
    assert.equal(view.attendance.people.length,2);
    assert(!view.following && !view.previous);
  }
  assert.equal(db.get('SELECT prior_event FROM an_events WHERE id=?',e.event).prior_event,null);
  assert.equal(db.all('PRAGMA table_info(an_events)').filter(r=>r.name==='prior_event').length,1);
  assert(another(compare().slots[0]).event);
  assert.deepEqual(db.get('SELECT title,body,starts_at,ends_at,ver FROM an_events WHERE id=?',e.event),old);
  assert.deepEqual(db.all('SELECT * FROM an_visits ORDER BY account'),arrivals);
});

test('the calendar filter runs before ranking, only on opt-in and after club permission',t=>{
  const {env,db,D,settings,club,start,input}=fixture(t);
  const requests=[];
  const review=(times,mins,except)=>{
    requests.push({times,mins,except});
    return times.map((s,i)=>({busy:s<start+4*H,allDay:i===8,private:'not a public reason'}));
  };
  const arg={durationMin:60,personal:true};
  const changes=db.get('SELECT total_changes() AS n').n;
  assert.equal(input().slots[0].startsAt,start);
  assert.equal(A.clubSlots(D,club,{...arg,personal:false},review).personal,undefined);
  assert.equal(A.clubSlots(D,club,{...arg,personal:'true'},review).status,400);
  assert.equal(A.clubSlots(D,'missing',arg,review).status,403);
  assert.equal(A.clubSlots(D,club,arg).status,409);
  assert.equal(requests.length,0);
  const result=A.clubSlots(D,club,arg,review);
  assert.deepEqual(result.slots.map(s=>s.startsAt),[start+4*H,start+5*H,start+6*H]);
  assert.deepEqual(result.slots.map(s=>s.allDay),[true,false,false]);
  assert.equal(result.personal,true);
  assert.equal(requests.length,1);
  assert.equal(requests[0].except,'');
  assert.equal(requests[0].mins,60);
  assert.doesNotMatch(JSON.stringify(result),/private|public reason|busy|calendar/);
  assert.equal(changes,db.get('SELECT total_changes() AS n').n);
  assert.deepEqual(env.requests,[]);
  settings({participate:false});
  assert.equal(A.clubSlots(D,club,arg,review).status,403);
  assert.equal(requests.length,1);
});
test('a broken or incomplete calendar cannot silently return unfiltered recommendations',t=>{
  const {D,club}=fixture(t);
  const arg={durationMin:60,personal:true};
  for(const check of [()=>null,()=>false,()=>[],()=>{throw Error('PRIVATE')},
    times=>new Array(times.length),times=>times.map(()=>({busy:0})),times=>times.map(()=>({allDay:false}))]){
    const res=A.clubSlots(D,club,arg,check);
    assert.equal(res.status,409);
    assert.doesNotMatch(JSON.stringify(res),/PRIVATE|slots|ticket/);
  }
  assert.deepEqual(A.clubSlots(D,club,arg,times=>times.map(()=>({busy:true,allDay:false}))).slots,[]);
});
test('recheck just the selected time when posting or moving, then deduplicate the receipt',t=>{
  const {D,db,club,posts,send}=fixture(t);
  const checks=[];
  let busy=false,allDay=false,fail=false;
  const preview=(more={})=>A.clubSlots(D,club,{durationMin:60,personal:true,...more},(times,minutes,except)=>{
    checks.push({times,minutes,except});
    if(fail)throw Error('PRIVATE');
    return times.map(()=>({busy,allDay}));
  }).slots[0];
  const at=preview();
  busy=true;
  assert.equal(send(at,{personal:false}).status,409);
  assert.deepEqual(checks.at(-1),{times:[at.startsAt],minutes:60,except:''});
  busy=false;allDay=true;
  assert.equal(send(at).status,409);
  allDay=false;fail=true;
  assert.equal(send(at).status,409);
  assert.equal(posts(),0);
  fail=false;
  const sent=send(at);
  assert.ok(sent.event);
  const {event}=sent;
  const n=checks.length;
  fail=true;
  assert.ok(send(at).duplicate);
  assert.equal(checks.length,n);
  fail=false;
  const move=preview({event,ver:1});
  assert.equal(checks.at(-1).except,event);
  const save=()=>db.tx(()=>A.reschedule(D,event,{ver:1,startsAt:move.startsAt,slot:move.ticket}));
  busy=true;
  assert.equal(save().status,409);
  assert.equal(A.event(D,event).startsAt,at.startsAt);
  busy=false;
  assert.ok(!save().error);
  assert.equal(A.event(D,event).startsAt,move.startsAt);
  assert.equal(posts(),1);
  assert.doesNotMatch(JSON.stringify(db.all('SELECT * FROM an_posts')),/allDay|personal|PRIVATE|calendar/);
});
