// Use a deterministic frame clock for timing rules, not a claim about any
// device's panel. Exercise real rendering separately in fluid.e2e.mjs.
import assert from 'node:assert/strict';
import {recordFrames} from '../../os/frame-run.mjs';

const frames=new Map(),alarms=new Map();
let next=0,answer,calls=0;
globalThis.document={hidden:false};
globalThis.requestAnimationFrame=cb=>{const id=next++;frames.set(id,cb);return id;};
globalThis.cancelAnimationFrame=id=>frames.delete(id);
globalThis.setTimeout=(cb,ms)=>{
  assert.ok(ms>=30000 && ms<=33000);
  const id=next++; alarms.set(id,cb);return id;
};
globalThis.clearTimeout=id=>alarms.delete(id);
function run(){
  answer=null;
  calls=0;
  return recordFrames(summary=>{ answer=summary;calls++; });
}
function step(ms){
  assert.equal(frames.size,1);
  const [[id,cb]]=frames;
  frames.delete(id);cb(ms);
}
function clean(expected=1){
  assert.equal(frames.size,0);
  assert.equal(alarms.size,0);
  assert.equal(calls,expected);
}
let stop=run();
const old=frames.values().next().value;
stop();stop();old(30);clean(0);
next=-1;
stop=run();
assert.ok(frames.has(0));
stop();clean(0);
for (const hz of [60,90,120]) {
  const stop=run();
  for(let i=0;i<=hz*30;i++)step(1000*i/hz);
  assert.deepEqual([answer.state,answer.fps,answer.elapsed,answer.n],
                   ['done',hz,30000,hz*30]);
  assert.equal(answer.p95,+(1000/hz).toFixed(1));
  for(const b of answer.budgets)
    assert.equal(b.late,b.hz>hz*1.5?answer.n:0);
  assert.ok(JSON.stringify(answer).length<300);
  stop();clean();
}
run();
for(const t of [0,0,10,9,20,50,200,30003])step(t);
assert.deepEqual(answer,{state:'done',elapsed:30003,n:5,fps:0.2,p50:30,p95:29803,p99:29803,max:29803,
  budgets:[{hz:60,late:3},{hz:90,late:3},{hz:120,late:3}]});
clean();
run();step(0);
document.hidden=true;
step(30000);
assert.deepEqual(answer,{state:'interrupted'});clean();
document.hidden=false;
run();step(1);step(1);alarms.values().next().value();
assert.deepEqual(answer,{state:'interrupted'});clean();
run();step(NaN);
assert.deepEqual(answer,{state:'interrupted'});clean();
console.log('✓ 60/90/120 Hz test clocks, stalls, suspended time, zero IDs and cleanup');
