// Offline unit checks use synthetic numbers. They never produce evidence files.
import assert from 'node:assert/strict';
import {rounds} from '../perf-test/rounds-v151.mjs';
import {series,capture,summarize} from '../perf-test/compare-v151.mjs';

const jobs=rounds();
assert.equal(jobs.length,110);
assert.equal(new Set(jobs.map(r=>r.name)).size,jobs.length);
for(const group of new Set(jobs.map(r=>r.group))){
  const out=jobs.filter(r=>r.group===group);
  const sides=out.map(r=>r.version==='before'?'a':'b').join('');
  assert.match(sides,group==='soak'?/^ab$/:/^(abba|baab)+$/);
  for(const job of out)assert.ok(job.command.includes('"$LOGDIR/'+job.name+'.json"'));
}
const unsorted=[151,...Array(19).fill(150)];
assert.deepEqual(series(unsorted,150),{n:20,p50:150,p95:150,p99:151,max:151,over:1,limit:150});
assert.equal(unsorted[0],151);
assert.deepEqual(series([],150),{n:0});
for(const bad of [NaN,Infinity,-1,'100',undefined,null])assert.throws(()=>series([bad]));
const fake={count:50,cpu:4,history:10000,reopened:50,lookupMs:5,errors:[],
  reads:Array(50).fill(.1),duringRead:{count:1,matched:true},legacy:{duplicate:true,conflict:true},
  pair:{firstMatched:true,ordered:true,same:true,replay:true,events:2},plan:['idx_messages_cid'],
  samples:Array.from({length:50},(_,i)=>({ready:40,visible:40,frames:1,toClick:60,dispatch:58,
    fromRelease:100,secret:'omitted-'+i}))};
const raw={display:fake,errors:[],crashes:[]};
const convert=d=>capture('touch4',d);
const pooled=[convert(raw),convert(raw)];
for(const t of pooled[0].timings.slice(0,4)){t[6]=131;t[4]=91;}
assert.ok(!JSON.stringify(pooled).includes('omitted'));
const summary=summarize('touch4',pooled);
assert.equal(summary.measured.n,100);
assert.deepEqual(summary.rounds.map(r=>r.p95),[131,100]);
assert.equal(summary.measured.p95,100);
assert.equal(summary.measured.over,4);
assert.equal(summary.click.p95,40);
for(const [key,val] of Object.entries({history:9999,cpu:1,reopened:49,lookupMs:50})) {
  assert.throws(()=>summarize('touch4',[{...pooled[0],[key]:val}]),key);
}
assert.throws(()=>convert({...raw,errors:['failed']}));
assert.throws(()=>convert({...raw,crashes:['failed']}));
assert.throws(()=>convert({...raw,display:{...fake,reads:[]}}));
assert.throws(()=>convert({...raw,display:{...fake,pair:{...fake.pair,replay:false}}}));
assert.throws(()=>convert({...raw,display:{...fake,plan:['table scan']}}));
const trials=Array.from({length:50},(_,i)=>({width:i%2?390:1440,pending:true,accepted:true,notified:9,ready:11,settled:16}));
assert.equal(summarize('tab',[trials]).phone.accepted,25);
trials[4].ready=4;
assert.throws(()=>summarize('tab',[trials]));
console.log('V1.5.1 benchmark order, nearest rank, pooled tails, timing clocks, raw checks and rejected data passed.');
