// Exercise the real batching functions with independently controlled replies.
// No timers, provider credentials or app data leave the test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {setImmediate as flush} from 'node:timers/promises';

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const start=src.indexOf('const ywBurstByDb = '),end=src.indexOf('function ywOptOn(',start);
assert.ok(start>0&&end>start);
const fallback=[],jobs=new Map(),errors=[];
let serial=0;
const ctx={
  setTimeout:fn=>{jobs.set(++serial,fn);return serial;},
  clearTimeout:id=>jobs.delete(id),
  Xn:(db,id)=>({type:'direct',members:[db.actor||'char'],id,settings:{burst:db.mode,contextSize:db.size}}),
  zA:()=>({id:'char',data:{}}),ywRelOf:e=>({dm:!e.blocked}),
  ta:()=>[{sender:'user',kind:'text'}],
  Ul:()=>{const pending=Promise.withResolvers();fallback.push(pending);return pending.promise;},
  Vi:{afterTurn:()=>{}},
  console:{error:(_,error)=>errors.push(error.message)}
};
vm.runInNewContext(src.slice(start,end)+'\nthis.app={ywBurstPush,ywBurstNow,ywBurstState,ywBurstTyping,ywBurstWaiting}',ctx);
const {ywBurstPush:send,ywBurstNow:submit,ywBurstState:state,ywBurstTyping:typing,ywBurstWaiting:waiting}=ctx.app;
function owner(saved=new Map()){
  const db={
    all:(_sql,_id,ids)=>JSON.parse(ids).map(id=>({id,meta:'{}'})),
    getSetting:key=>JSON.parse(saved.get(key)||'null'),
    setSetting:(key,value)=>saved.set(key,JSON.stringify(value)),
    run:(sql,key)=>{assert.equal(sql,'DELETE FROM settings WHERE key = ?');saved.delete(key);}
  };
  const callbacks=[];
  return {db,now:()=>new Date(),bus:{
    subscribe(fn){callbacks.push(fn);},
    publish(event){for(const fn of callbacks)fn(event);}
  }};
}
const a=owner(),b=owner();
const runs=[];
let message=0;
function push(e,mode='manual',id='same',run=batch=>{
  const job=Promise.withResolvers();
  runs.push({owner:e,n:batch.n,job});
  return job.promise;
}){
  return send(e,{id,type:'direct',settings:{burst:mode}},{id:'char'},
    {id:'m_'+(++message),notes:['note'+message],rem:['reminder'+message],t:'測試',k:'text'},run);
}

// Identical conversation IDs on two databases must share no pending state.
push(a);push(a);push(b);
assert.equal(state(a).queue.get('same').n,2);
assert.equal(state(b).queue.get('same').n,1);
assert.notEqual(state(a).rhythm,state(b).rhythm);
assert.equal(jobs.size,0,'Manual mode must never start a reply on a timer');
assert.equal(state(a).queue.get('same').until,0);
assert.equal(await submit(a,'same'),true);
assert.equal(runs[0].n,2);
assert.deepEqual(await Promise.all(Array.from({length:12},()=>submit(a,'same'))),Array(12).fill(false));
assert.equal(fallback.length,0);
assert.equal(await submit(b,'same'),true);
assert.equal(runs[1].owner,b);
assert.equal(runs[1].n,1);
push(a,'auto');
const staleTimer=jobs.get(state(a).queue.get('same').timer);
push(a);
staleTimer();
assert.equal(state(a).queue.get('same').n,2);
assert.equal(jobs.size,0);
assert.equal(await submit(a,'same'),true);
assert.equal(runs[2].n,2);
assert.equal(state(a).active.get('same'),2);
runs[2].job.resolve();
await flush();
assert.equal(await submit(a,'same'),false);
assert.equal(state(a).active.get('same'),1);
runs[0].job.reject(Error('delayed failure'));
runs[1].job.resolve();
await flush();
assert.equal(state(a).active.size,0);
const edited=owner();
let batch;
const run=q=>{batch=q;};
push(edited,'manual','same',run);
const first=message;
push(edited,'manual','same',run);
push(edited,'manual','same',run);
edited.bus.publish({type:'messages_removed',conversationId:'same',ids:['m_'+first]});
edited.bus.publish({type:'message_update',message:{id:'m_'+(first+1),conversationId:'same',meta:{edited:1}}});
assert.equal(await submit(edited,'same'),true);
assert.equal(batch.n,2);
assert.deepEqual([...batch.notes],['note'+message]);
assert.deepEqual([...batch.rem],['reminder'+message]);
batch=null;
push(edited,'manual','same',run);
edited.blocked=true;
assert.equal(await submit(edited,'same'),false);
assert.equal(batch,null);
edited.blocked=false;
push(edited,'manual','same',run);
edited.db.all=()=>[];
assert.equal(await submit(edited,'same'),false);
assert.equal(batch,null);
assert.equal(state(edited).queue.size,0);
const switched=owner();
switched.db.mode='auto';
push(switched,'auto','same',run);
const alarm=jobs.get(state(switched).queue.get('same').timer);
switched.db.mode='manual';
alarm();
assert.equal(batch,null);
assert.equal(state(switched).queue.get('same').until,0);
assert.equal(state(switched).queue.get('same').mode,'manual');
switched.db.size=6;
assert.equal(await submit(switched,'same'),true);
assert.equal(batch.conv.settings.contextSize,6);
assert.equal(batch.actor.id,'char');
assert.equal(state(b).active.size,0);
assert.equal(jobs.size,0);

// Recovery after a reload can start once and is released on error.
assert.equal(await submit(a,'same'),true);
assert.equal(await submit(a,'same'),false);
assert.equal(fallback.length,1);
fallback[0].reject(Error('offline'));
await flush();
assert.deepEqual(errors,['offline']);
assert.equal(await submit(a,'same'),true);
fallback[1].resolve();
await flush();
assert.equal(state(a).active.size,0);

// Auto timers, typing notifications, off mode and reentrant submissions.
push(a,'auto');
assert.equal(typing(b,'same',true),0);
assert.equal(typing(a,'same',true),1);
assert.equal(typing(a,'same',false),1);
jobs.get(state(a).queue.get('same').timer)();
assert.equal(runs[3].n,1);
push(a,'off');
push(a,'off');
assert.equal(runs.length,6);
assert.equal(await submit(a,'same'),false);
for(const {job} of runs.slice(3))job.resolve();
await flush();
assert.equal(state(a).active.size,0);
let reentrant;
a.bus.publish=event=>{if(event.n===0)reentrant=submit(a,'same');};
push(a,'manual','same',()=>{throw Error('sync failure');});
assert.equal(await submit(a,'same'),true);
assert.equal(await reentrant,false);
assert.equal(fallback.length,2);
assert.equal(state(a).active.size,0);
assert.equal(jobs.size,0);
assert.deepEqual(errors,['offline','sync failure']);
// Reloading must not replay notes, invoke a model or revive invalid sources.
const saved=new Map(),key='chat:manual:same';
const original=owner(saved);
push(original);push(original);push(original);
const ids=[message-2,message-1,message].map(i=>'m_'+i);
assert.deepEqual(JSON.parse(saved.get(key)),{actor:'char',ids});
assert.equal(saved.size,1);
const restore=()=>owner(new Map(saved));
const removed=restore();
removed.db.all=()=>[{id:ids[0],meta:'{"recalled":true}'},{id:ids[1],meta:'{}'}];
const recovered=waiting(removed,'same');
assert.equal(recovered.n,1);
assert.equal(recovered.until,0);
assert.equal(recovered.mode,'manual');
assert.deepEqual(removed.db.getSetting(key),{actor:'char',ids:[ids[1]]});
assert.equal(waiting(removed,'same'),recovered);
assert.equal(jobs.size,0);
assert.equal(fallback.length,2);
removed.blocked=true;
assert.equal(await submit(removed,'same'),false);
assert.equal(removed.db.getSetting(key),null);
const blocked=restore();blocked.blocked=true;
assert.ok(!waiting(blocked,'same'));
assert.equal(blocked.db.getSetting(key),null);
const changed=restore();changed.db.actor='other';
assert.equal(await submit(changed,'same'),false,'Never send an obsolete batch to the new participant');
assert.equal(changed.db.getSetting(key),null);
assert.equal(fallback.length,2);
const clicked=restore();
assert.equal(await submit(clicked,'same'),true);
assert.equal(await submit(clicked,'same'),false);
assert.equal(fallback.length,3);
assert.equal(clicked.db.getSetting(key),null);
assert.equal(state(clicked).queue.size,0);
fallback[2].resolve();
await flush();
assert.equal(state(clicked).active.size,0);
const carried=restore();
push(carried,'manual','same',run);
assert.equal(waiting(carried,'same').n,4);
assert.equal(await submit(carried,'same'),true);
assert.equal(carried.db.getSetting(key),null);
assert.deepEqual([...batch.notes],['note'+message]);
assert.deepEqual([...batch.rem],['reminder'+message]);
assert.equal(batch.n,4);
assert.equal(jobs.size,0);
const malformed=owner(new Map([[key,'{']]));
assert.equal(await submit(malformed,'same'),false);
assert.equal(malformed.db.getSetting(key),null);
// An old identity or a tab that lost the writer lock may neither spend
// credits nor erase pending work from the database it no longer owns.
for(const [name,value] of [['YWVecMemApp',{db:{}}],['YWIdn',{isCurrent:()=>false}],['ywLock',{writable:()=>false}]]){
  const inactive=restore();
  const timed=owner();
  push(timed,'auto');
  const timer=jobs.get(state(timed).queue.get('same').timer);
  ctx[name]=value;
  assert.ok(!waiting(inactive,'same'));
  assert.equal(await submit(inactive,'same'),false);
  timer();
  assert.equal(state(timed).queue.size,0);
  assert.equal(jobs.size,0);
  assert.equal(runs.length,6);
  assert.equal(fallback.length,3);
  assert.deepEqual(inactive.db.getSetting(key),{actor:'char',ids});
  delete ctx[name];
  assert.equal(waiting(inactive,'same').n,3);
}
console.log('Burst ownership, 12 replays, stale timer, overlapping batches, retry and reentrancy passed');
