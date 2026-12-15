// Exercise the compiled app gate and day-reader code with deterministic timers
// and no provider, filesystem writes or authentication.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
function section(a,b){
  const from=src.indexOf(a),to=src.indexOf(b,from);
  assert.ok(from>=0&&to>from);
  return src.slice(from,to);
}
const timers=new Map();
let serial=0;
const api=vm.createContext({
  AbortController,DOMException,
  setTimeout(fn,ms){timers.set(++serial,{fn,ms});return serial;},
  clearTimeout(id){timers.delete(id);},
  Ye:day=>day, zA:(_,id)=>({id,data:{}}),st:JSON.parse
});
vm.runInContext(section('const ywGate =','// A conversation can have more than one provider')+
  section('const VZ = new WeakMap();','function BNA(')+';globalThis.gate=ywGate;globalThis.isPriority=ywPri;',api);
const {gate,Wo}=api;
const service='local-one', other='local-two';
for(let n=0;n<4;n++)await gate.enter(service,true);
const deferred=new AbortController();
const parked=gate.enter(service,false,deferred.signal);
assert.equal(gate.q[service].length,1);
await gate.enter(other,false);
gate.leave(other);
assert.equal(gate.n[other],undefined);

const rows=new Map(),writes=[],starts=[],jobs=[];
const app={
  db:{
    get(sql,date,id){return rows.has(id)?{data:rows.get(id)}:undefined;},
    run(sql,date,id,value){writes.push(id);rows.set(id,value);},
    tx:fn=>fn()
  },bus:{publish(){}}
};
api.QNA=async(_,id,day,date,job)=>{
  jobs.push(job);
  await gate.enter(service,false,job.ctrl.signal,job.queue);
  try {
    starts.push(id);
    return [{time:'12:00',activity:id}];
  } finally {gate.leave(service);}
};
const day='2026-12-15';
const reader=new AbortController();
const first=Wo(app,'actor-a',day,{signal:reader.signal});
assert.equal(gate.q[service].length,2);
assert.equal(starts.length,0);
const joined=Wo(app,'actor-a',day,{live:true});
assert.equal(gate.q[service].length,1);
reader.abort();
await assert.rejects(first,{name:'AbortError'});
assert.equal((await joined)[0].activity,'actor-a');
assert.equal(jobs[0].ctrl.signal.aborted,false);
assert.equal(jobs[0].queue.wake,undefined);
assert.deepEqual(starts,['actor-a']);
assert.deepEqual(writes,['actor-a']);
assert.equal(gate.n[service],4);

const cached=await Wo(app,'actor-a',day,{live:true});
assert.equal(cached[0].activity,'actor-a');
assert.equal(jobs.length,1);
await Wo(app,'actor-b',day,{live:true});
assert.deepEqual(starts,['actor-a','actor-b']);
assert.equal(gate.q[service].length,1);
const abandoned=new AbortController();
const unused=Wo(app,'actor-c',day,{signal:abandoned.signal});
assert.equal(gate.q[service].length,2);
abandoned.abort();
await assert.rejects(unused,{name:'AbortError'});
assert.equal(gate.q[service].length,1);
assert.equal(jobs.at(-1).queue.wake,undefined);
assert.deepEqual(writes,['actor-a','actor-b']);

// A just-freed slot belongs to the oldest waiter, including in this same task.
gate.leave(service);
const last=gate.enter(service,false);
assert.equal(gate.n[service],4);
assert.equal(gate.q[service].length,1);
await parked;
gate.leave(service);
await last;
assert.equal(gate.n[service],4);
assert.equal(gate.q[service],undefined);
assert.equal(timers.size,0);

const ticket={live:false};
const aged=gate.enter(service,false,null,ticket);
const [{fn,ms}]=timers.values();
assert.equal(ms,15000);
fn();
await aged;
assert.equal(gate.n[service],5);
assert.equal(ticket.wake,undefined);
assert.equal(timers.size,0);
for(let n=0;n<5;n++)gate.leave(service);
assert.deepEqual(Object.keys(gate.n),[]);
assert.deepEqual(Object.keys(gate.q),[]);
assert.equal(api.isPriority({purpose:'task'}),false);
assert.equal(api.isPriority({purpose:'chat'}),true);
console.log('✓ day requests share a single reservation, retain cancellation, stay isolated and release their queue');
