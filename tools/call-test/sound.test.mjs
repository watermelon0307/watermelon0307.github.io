// Non-speech detection is opt-in, local and advisory. No model or
// microphone needed to exercise pause ownership, output and privacy.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {createSoundModel} from "../../os/call-pack-worker.mjs";
import {parts,soundFiles,wideFiles,turnFiles} from "../../os/call-pack.mjs";
import {SoundWindow} from "../../os/call-turn.mjs";

const c={navigator:{},document:new EventTarget(),window:null,performance,Date,AbortController,localStorage:{getItem(){return null;}}};
c.window=c;
for(const f of ["language","rhythm","sense"])
  runInNewContext(readFileSync(new URL("../../os/call-"+f+".js",import.meta.url),"utf8"),c);
const S=c.WarmthVoiceSense;
assert.equal(soundFiles.parts[0],parts[0]);
assert.equal(soundFiles.total,30910748);
assert.equal(new Set([turnFiles,wideFiles,soundFiles].map(f=>f.cacheName)).size,3);
assert.equal(S.defaults.soundAudio,false);
const active={...S.defaults,soundAudio:true};
assert.equal(S.sanitize(active).soundAudio,true);

let last,freed=0,values=new Float32Array(521);
const run=await createSoundModel({
  Tensor:class{
    constructor(type,data,shape){
      assert.equal(type,"float32");assert.deepEqual(shape,[15600]);last=this.data=data;
    }
    dispose(){freed++;}
  },
  InferenceSession:{async create(){
    return {async run({waveform},names){
      assert.equal(waveform.data[0],-.5);
      assert.equal(waveform.data[1],.25);
      assert.ok(waveform.data.subarray(2).every(x=>!x));
      assert.deepEqual(names,["scores"]);
      return {scores:{data:values,dispose(){freed++;}}};
    }};
  }}
});
const input=new Int16Array([-16384,8192]);
for(const [scores,ok] of [
  [{},false],[{494:.99},false],[{44:.98},true],[{42:.31},true],
  [{42:.20},false],[{42:.9,0:.09},false],[{44:.8,12:.1},false],[{42:.9,32:.21},false]
]){
  values.fill(0);Object.assign(values,scores);
  const prior=freed;
  assert.equal(await run(input),ok);
  assert.equal(freed,prior+2);
  assert.ok(last.every(x=>!x));
}
await assert.rejects(run(new Int16Array(15601)),/pack-input/);
values[471]=NaN;
await assert.rejects(run(input),/pack-output/);
values=new Float32Array(12);
await assert.rejects(run(input),/pack-output/);
assert.ok(last.every(x=>!x));

const mock={count:0,close(){this.closed=true;},decode(data){
  this.count++;
  assert.ok(data.length<=15600&&data.length>=2560);
  return new Promise(resolve=>{this.resolve=resolve;});
}};
const sound=new SoundWindow(mock);
const feed=(n,active=true)=>{
  for(let i=0;i<n;i++)sound.push(new Float32Array(960).fill(.25),48000,active);
};
feed(40,false);assert.equal(sound.n,4000);
feed(80);assert.equal(sound.n,15600);
sound.observe(80,1400);
assert.equal(mock.count,0);
sound.clear();feed(21);
for(const [quiet,voiced] of [[0,200],[60,200],[280,200],[80,60]])sound.observe(quiet,voiced);
mock.busy=true;sound.observe(80,200);mock.busy=false;
assert.equal(mock.count,0);
sound.observe(80,200);sound.observe(120,200);assert.equal(mock.count,1);
const first=mock.resolve;
sound.observe(0,220);feed(8);sound.observe(80,320);
assert.equal(mock.count,2);
first(true);await Promise.resolve();
assert.equal(sound.hint.noise,undefined);
const gate=new S.QuietGate();
gate.soundOwner=new AbortController();
gate.soundOwner.signal.addEventListener("abort",()=>sound.close(),{once:true});
gate.sound=sound;
const earlier={};
gate.turn={finish:()=>earlier};
const current=gate.finishTurn(true);
earlier.score=.9;
assert.equal(current.score,.9);
assert.ok(sound.ring.every(x=>!x));
mock.resolve(true);await Promise.resolve();
assert.equal(current.sound.noise,true);
feed(20);sound.observe(80,240);
assert.equal(sound.finish(false),null);
feed(24);sound.observe(80,260);
const late=sound.finish(true);
gate.close();mock.resolve(true);await Promise.resolve();
assert.ok(mock.closed);assert.equal(late.noise,undefined);

const kind=(s,ctx={},p=active,meta={})=>S.decide(s,{turnHint:current,...meta},ctx,p).kind;
assert.equal(kind("哈囉"),"noise");
const brief={localModel:true,voicedMs:440,wordPeak:.98,languageConfidence:.96};
assert.equal(kind("好啊",{},active,brief),"complete");
assert.equal(kind("嗯",{},active,brief),"thinking");
for(const drop of [{wordPeak:.42},{languageConfidence:.73},{localModel:false}])
  assert.equal(kind("好啊",{},active,{...brief,...drop}),"noise");
for(const [s,ctx,p,meta] of [
  ["哈囉",{},S.defaults],["哈囉",{},{...active,nonverbal:false}],
  ["哈囉",{afterQuestion:true}],["嗯",{expectAnswer:true}],
  ["我還沒說完"],["繼續說"],["不是，我是說週五。"],["你覺得怎麼樣？"],
  ["餘溫，幫我看看"],["嗯嗯",{speaking:true}],
  ["我們去",{},active,{continues:true}],["隨便說說",{},active,{turnHint:{sound:{noise:1}}}]
])assert.notEqual(kind(s,ctx,p,meta),"noise",s);
console.log("✓ Optional on-device sound veto, isolated tickets, late replies, controls and explicit questions.");
