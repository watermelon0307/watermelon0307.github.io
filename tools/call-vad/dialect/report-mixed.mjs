// Report complete, uninterrupted runs only. No reference text or audio.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const lines=readFileSync(process.argv[2],"utf8").split("\n");
const header=lines.filter(s=>s.startsWith("ASCEND "));
assert.equal(header.length,1,"Pass one complete log");
const [,split,goal]=header[0].split(" ");
assert.ok(["validation","test"].includes(split));
assert.ok(lines.some(s=>s.startsWith("PASS install, local inference")),"Run incomplete");
const live=lines.some(s=>s.startsWith("mic {"));
if(live)assert.ok(lines.some(s=>s.startsWith("PASS one device microphone")));
const rows=lines.filter(s=>s.startsWith(live?"mic {":'{"i":')).map((s,i)=>{
  const row=JSON.parse(live?s.slice(4):s);
  assert.equal(row.i,i);
  assert.ok(row.mixed);
  assert.ok(Number.isFinite(row.duration)&&row.duration>0&&row.duration<=20000);
  for(const field of [row.edit,row.mixed.units]){
    assert.ok(Array.isArray(field)&&field.length===2&&field.every(v=>Number.isSafeInteger(v)&&v>=0));
  }
  if(live){
    assert.equal(row.calls,1);
    assert.deepEqual(row.errors,[]);
    assert.equal(row.posts,0);
    assert.equal(row.pending,0);
    assert.ok(row.results.every(v=>v.local));
  }else assert.ok(row.local);
  return row;
});
assert.equal(rows.length,Number(goal));
const sum=field=>rows.reduce((n,r)=>n+field(r),0);
const edit=by=>{
  const errors=sum(r=>by(r)[0]),units=sum(r=>by(r)[1]);
  return {errors,units,pct:+(errors*100/units).toFixed(2)};
};
const summary=times=>{
  times=times.filter(Number.isFinite).sort((a,b)=>a-b);
  const quantile=p=>times[Math.ceil(p*times.length)-1];
  return {count:times.length,p50:quantile(.5),p95:quantile(.95)};
};
const groups=(list,key)=>list.reduce((o,r)=>{const k=key(r);o[k]=(o[k]||0)+1;return o;},{});
const both=rows.filter(r=>r.mixed.han&&r.mixed.english);
const one=both.filter(r=>r.mixed.english===1&&r.mixed.han>=5);
const report={
  split,live,count:rows.length,full:rows.length===(split==="test"?373:213),
  seconds:+(sum(r=>r.duration)/1000).toFixed(3),
  charEdit:edit(r=>r.edit),mixedEdit:edit(r=>r.mixed.units),bothInLabel:both.length,
  bothInOutput:both.filter(r=>r.mixed.both).length,
  atLeastOneEnglishWord:both.filter(r=>r.mixed.latinHit).length,
  singleEnglishWord:one.length,wordRecovered:one.filter(r=>r.mixed.latinHit).length
};
if(live)Object.assign(report,{
  onsets:sum(r=>r.onsets),segments:sum(r=>r.results.length),
  issued:groups(rows,r=>r.decisions.length),
  oneIssued:groups(one,r=>r.decisions.length),
  oneASRWithWord:groups(one.filter(r=>r.mixed.latinHit),r=>r.decisions.at(-1)||"none"),
  lastReply:groups(rows,r=>r.decisions.at(-1)||"none"),
  oneLastReply:groups(one,r=>r.decisions.at(-1)||"none"),
  oneASR:groups(one,r=>r.results.at(-1)?.asr||"none"),
  lastKind:groups(rows,r=>r.results.at(-1)?.kind||"none"),
  lastTranscriptMs:summary(rows.map(r=>r.results.at(-1)?.ms))
});
else Object.assign(report,{
  language:groups(rows,r=>r.language||"none"),decodeMs:summary(rows.map(r=>r.ms))
});
console.log(JSON.stringify(report,null,2));
