// Recompute nearest-rank percentiles from both runs. Averages of percentiles
// lose the tail, so combine samples only when individual measurements exist.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=process.argv[2] || 'docs/verification/238-turbo/reopens';
const load=name=>JSON.parse(readFileSync(resolve(root,name+'.json'),'utf8'));
function spread(values) {
  assert.ok(values.length && values.every(v=>Number.isFinite(v) && v>=0));
  const sorted=values.toSorted((a,b)=>a-b);
  const at=q=>sorted[Math.ceil(q*sorted.length)-1];
  return {n:sorted.length,p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)};
}
const data=[];
for (const variant of ['before','after']) {
  for (const cpu of [1,4]) {
    const all=[];
    for (const round of ['a','b']) {
      const name='room'+cpu+round+'-'+variant;
      const run=load(name);
      assert.equal(run.seed.kind,'sqlite');
      assert.equal(run.seed.count,10000);
      const rec=run.open.repeated;
      assert.equal(rec.samples.length,20);
      for (const x of rec.samples) {
        assert.ok(x.visible && x.rows===60 && x.last==='perf_10000',name);
      }
      const summary=spread(rec.samples.map(x=>x.openMs));
      assert.deepEqual(summary,rec.open);
      assert.deepEqual(spread(rec.samples.map(x=>x.blockedMs)),rec.blocked);
      assert.deepEqual(spread(rec.samples.map(x=>x.bubbles)),rec.bubbles);
      data.push({name,...summary});
      all.push(...rec.samples);
    }
    data.push({name:'room'+cpu+'-'+variant,...spread(all.map(x=>x.openMs))});
    data.push({name:'blocked'+cpu+'-'+variant,...spread(all.map(x=>x.blockedMs))});
  }
  for (const round of ['a','b','settled']) {
    const name=(round==='settled' ? round : 'os'+round)+'-'+variant;
    const run=load(name);
    assert.equal(run.opens,100);
    assert.deepEqual(run.errors,[]);
    assert.equal(run.warm.n+run.cold.n,run.opens);
    assert.equal(run.warm.n,run.warmInteractive.n);
    assert.equal(run.samples.at(-1).opens,run.opens);
    const byRoute=Object.values(run.byRoute);
    assert.equal(byRoute.reduce((n,x)=>n+(x.warm?.interactive.n||0),0),run.warm.n);
    data.push({name,...run.warmInteractive},{name:name+'-end',...run.warm});
    if (round==='settled') {
      const now=run.samples.at(-2), settled=run.samples.at(-1);
      assert.equal(now.opens,100);
      assert.ok(settled.settled && settled.sec>=now.sec && settled.frames===now.frames);
      assert.ok(Array.isArray(run.timings));
      const cold=run.timings.filter(x=>!x.warm);
      assert.deepEqual(spread(cold.map(x=>x.interactive)),run.coldInteractive);
      assert.deepEqual(spread(cold.map(x=>x.ms)),run.cold);
      data.push({name:name+'-cold',...run.coldInteractive});
    }
    if (run.timings) {
      const warm=run.timings.filter(x=>x.warm);
      assert.equal(run.timings.length,100);
      assert.deepEqual(spread(warm.map(x=>x.interactive)),run.warmInteractive);
      assert.deepEqual(spread(warm.map(x=>x.ms)),run.warm);
    }
  }
}
const control=load('settled-before'), candidate=load('settled-after');
const sequence=r=>r.timings.map(x=>[x.route,x.warm]);
assert.deepEqual(sequence(candidate),sequence(control));
console.table(data);
