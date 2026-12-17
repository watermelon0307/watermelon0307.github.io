// Separate series. Do not pool mobile emulation and desktop pointer clicks.
// --capture accepts six ROOM_BASELINE=1 files, -- and six candidate files.
// Each input must be recorded with DISPLAY_TOUCH=1 and DISPLAY_COUNT=50.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const sides=['before','after'];
const read=file=>JSON.parse(readFileSync(file,'utf8'));
function capture(files){
  assert.equal(files.length,13);
  assert.equal(files[6],'--');
  const record={source:'touchend',viewport:[390,844],pixelRatio:2};
  for(const [i,side] of sides.entries()){
    record[side]=files.slice(i*7,i*7+6).map(file=>{
      const run=read(file);
      record.engine??=run.engine;
      assert.equal(run.engine,record.engine);
      assert.deepEqual(run.errors,[]);
      assert.deepEqual(run.crashes,[]);
      const {cpu,history,count,reopened,samples,reads,touch}=run.display;
      assert.ok(touch && count===samples.length && count===reads.length);
      assert.ok(samples.every(s=>!Object.hasOwn(s,'phases')));
      const values=stats(samples.map(s=>s.fromRelease));
      assert.equal(values.p95,touch.p95);
      assert.equal(values.max,touch.max);
      assert.equal(samples.filter(s=>s.fromRelease>100).length,touch.over100);
      return {cpu,history,reopened,clicks:samples.map((s,k)=>
        [s.dispatch,s.fromRelease,s.frames,reads[k],s.toClick,s.visible])};
    });
  }
  return record;
}
function stats(numbers){
  assert.ok(numbers.length);
  const values=numbers.toSorted((a,b)=>a-b);
  const at=p=>values[Math.ceil(values.length*p/100)-1];
  return {n:values.length,p50:at(50),p95:at(95),p99:at(99),max:at(100)};
}
function summary(record){
  assert.match(record.engine,/^\d+(\.\d+)+$/);
  assert.equal(record.source,'touchend');
  assert.deepEqual(record.viewport,[390,844]);
  assert.equal(record.pixelRatio,2);
  const result={};
  for(const side of sides){
    result[side]={};
    assert.equal(record[side].length,6);
    for(const cpu of [1,4]){
      const batch=record[side].filter(row=>row.cpu===cpu);
      assert.equal(batch.length,3);
      for(const {history,reopened,clicks} of batch){
        assert.equal(history,10000);
        assert.equal(reopened,50);
        assert.equal(clicks.length,reopened);
        for(const row of clicks){
          const [dispatch,visible,frames,,gap,click]=row;
          assert.ok(row.length===6 && row.every(n=>Number.isFinite(n) && n>=0));
          assert.ok(Number.isSafeInteger(frames) && frames>=1);
          assert.ok(dispatch<=visible && click<=visible && Math.abs(click+gap-visible)<0.11);
        }
      }
      const rows=batch.flatMap(x=>x.clicks);
      result[side][cpu]={fromRelease:stats(rows.map(r=>r[1])),dispatch:stats(rows.map(r=>r[0])),
        fromClick:stats(rows.map(r=>r[5])),over100:rows.filter(r=>r[1]>100).length,
        reopened:batch.reduce((sum,r)=>sum+r.reopened,0)};
    }
  }
  return result;
}
const [mode,...files]=process.argv.slice(2);
const record=mode==='--capture'?capture(files):read((mode==='--table'?files[0]:mode)||'docs/verification/warmth-v1.5/touch.json');
const result=summary(record);
if(mode==='--capture')console.log(JSON.stringify(record));
else if(mode==='--table'){
  console.log('Chromium '+record.engine+' · 模擬觸控放開至完整氣泡 · 毫秒');
  console.table(sides.flatMap(side=>Object.entries(result[side]).map(([cpu,r])=>
    ({side,cpu,...r.fromRelease,over100:r.over100,reopened:r.reopened}))));
}else console.log(JSON.stringify(result,null,2));
