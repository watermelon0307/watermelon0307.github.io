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
