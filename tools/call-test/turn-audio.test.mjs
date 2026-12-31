// Optional pre-utterance classifier. Synthetic frames only. Never fetch
// weights, access a recognition service or acquire an audio device.
import assert from "node:assert/strict";
import {turnPack,turnFiles,parts} from "../../os/call-pack.mjs";
import {features,createTurnModel} from "../../os/call-turn-worker.mjs";
import {TurnWindow} from "../../os/call-turn.mjs";

assert.equal(turnFiles.total,23528034);
assert.equal(parts[0],turnFiles.parts[0]);
assert.equal(typeof turnPack.installed,"function");
assert.ok(!turnFiles.parts.some(v=>v.source.includes("token")));
const zero=features(new Int16Array(0));
assert.equal(zero.length,64000);
assert.ok(zero.every(x=>x===-1.5));
const wav=Int16Array.from({length:140800},(_,i)=>Math.round(Math.sin(i*.17)*8000+Math.sin(i*.05)*4000));
const long=features(wav);
const trimmed=features(wav.subarray(wav.length-128000));
assert.deepEqual(long,trimmed);
assert.ok(long.every(Number.isFinite));
assert.ok(long.some(v=>v>.9));
// Reference columns: normalized left-padded 8s 16 kHz Whisper Hann/Slaney
// analysis, including the last reflected column.
const hf=features(wav.subarray(0,25312));
const checks=[
  [0,0,-.0599742],[4,640,-.1902089],[12,642,1.6381485],[6,644,.6175234],
  [3,655,1.6082572],[5,763,.8822234],[10,782,1.7532815],[16,798,.407441],[65,799,-.1902089]
];
for(const [band,frame,want] of checks)
  assert.ok(Math.abs(hf[band*800+frame]-want)<.00015,[band,frame,hf[band*800+frame],want]);

let closed=0,logits=0,disposed=0;
const backend={
  InferenceSession:{create:async()=>({run:async({input_features:x})=>{
    assert.deepEqual(x.dims,[1,80,800]);return {logits:{data:[logits],dispose(){disposed++;}}};
  }})},
  Tensor:class{constructor(type,data,dims){this.dims=dims;assert.equal(type,"float32");}dispose(){disposed++;}}
};
const fn=await createTurnModel(backend);
logits=.4;assert.equal(await fn(new Int16Array(0)),.4);
for(const invalid of [1.3,-.2,NaN,undefined]){
  logits=invalid;
  await assert.rejects(()=>fn(new Int16Array(0)),/pack-output/);
}
assert.equal(disposed,10);
await assert.rejects(()=>fn(new Int16Array(128001)),/pack-input/);
await assert.rejects(()=>fn(new Float32Array(500)),/pack-input/);

let work=[];
const model={
  get busy(){return work.length>0;},
  decode(data){return new Promise(resolve=>work.push({resolve,data}));},
  close(){closed++;}
};
for(const hz of [16000,24000,44100,48000]){
  const cap=new TurnWindow(model);
  const chunk=hz===16000?new Int16Array(320).fill(16384):new Float32Array(hz/50).fill(.5);
  for(let i=0;i<400;i++)cap.push(chunk,hz,false);
  assert.equal(cap.n,3200);
  assert.equal(cap.ring.filter(x=>x!==0).length,3200);
  for(let j=0;j<34;j++)cap.push(chunk,hz,true);
  cap.observe(40,540);
  cap.observe(80,170);
  assert.equal(work.length,0);
  cap.observe(80,650);
  cap.observe(100,650);
  assert.equal(work.length,1);
  assert.equal(work[0].data.length,43*320);
  assert.ok(work[0].data.every(v=>v===16384));
  cap.observe(0,680); // resumed, discard this hint even if already in flight
  cap.observe(80,680);
  assert.equal(work.length,1);
  assert.equal(cap.hint,null);
  work.shift().resolve(.98);await Promise.resolve();assert.equal(cap.hint,null);
  cap.observe(100,680);
  const hint=cap.finish(true);
  assert.deepEqual(hint,{});
  assert.equal(cap.n,0);assert.ok(cap.ring.every(x=>!x));
  work.shift().resolve(.01);
  await Promise.resolve();
  assert.equal(hint.score,.01);
  assert.ok(hint.ms>=0);
  for(let j=0;j<430;j++)cap.push(chunk,hz,true);
  assert.equal(cap.n,128000);
  cap.observe(80,6000);
  const late=cap.finish(true);
  cap.close();cap.close();
  assert.ok(cap.ring.every(x=>!x));
  work.shift().resolve(1);
  await Promise.resolve();
  assert.deepEqual(late,{});
}
assert.equal(closed,4);
console.log("✓ Acoustic completion model front end, pre-roll, resampling, silence boundaries, one in-flight score, cancellation and zeroization.");
