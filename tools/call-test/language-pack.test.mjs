// Deterministic contracts for the optional acoustic hint. No installed
// model, network, microphone, browser or user recording is required.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {createLanguageModel,labels} from "../../os/call-pack-worker.mjs";
import {wideFiles,turnFiles,parts} from "../../os/call-pack.mjs";
import {LanguageWindow} from "../../os/call-turn.mjs";

const ctx={Date,performance,localStorage:{getItem(){return null;}}};
ctx.window=ctx;
for(const s of ["language","sense"])
  runInNewContext(readFileSync(new URL("../../os/call-"+s+".js",import.meta.url),"utf8"),ctx);
const L=ctx.WarmthPolyglot,S=ctx.WarmthVoiceSense;
assert.equal(wideFiles.parts[0],parts[0]);
assert.equal(wideFiles.total,41451238);
assert.notEqual(wideFiles.cacheName,turnFiles.cacheName);
assert.notEqual(wideFiles.key("ready"),turnFiles.key("ready"));
assert.equal(labels.length,107);
assert.equal(new Set(labels).size,107);
for(const code of labels)assert.ok(L.locale(code),code);
assert.equal(L.locale("iw"),"he-IL");
assert.equal(L.locale("jw"),"jv-ID");
assert.equal(L.locale("no"),"nb-NO");
assert.equal(S.defaults.previewAudio,false);
assert.equal(S.defaults.wideAudio,false);

let input,disposed=0,out;
const mock={
  InferenceSession:{create:async()=>({run:async({wav})=>{
    input=wav.data;
    assert.equal(input.length,26240);
    assert.equal(input[0],-.75);
    return {logp:{data:out,dispose(){disposed++;}}};
  }})},
  Tensor:class{constructor(type,data,dims){
    assert.equal(type,"float32");this.data=data;assert.deepEqual(dims,[1,data.length]);
  }dispose(){disposed++;}}
};
const run=await createLanguageModel(mock);
out=Float32Array.from(labels,s=>s==="ja"?0:-1000);
const sample=new Int16Array(26240).fill(-24576);
assert.deepEqual(await run(sample),{code:"ja",weight:1});
assert.ok(input.every(v=>v===0));
for(const bad of [[],new Array(107).fill(1),new Array(107).fill(NaN),new Array(107).fill(-Infinity)]){
  out=bad;
  await assert.rejects(()=>run(sample),/pack-output/);
  assert.ok(input.every(v=>v===0));
}
assert.equal(disposed,10);
await assert.rejects(()=>run(new Int16Array(43201)),/pack-input/);
await assert.rejects(()=>run(new Int16Array(8000)),/pack-input/);
await assert.rejects(()=>run(new Float32Array(26240)),/pack-input/);

const on=()=>({prefs:{previewAudio:true,wideAudio:true},simulate:true});
for(const hz of [16000,24000,44100,48000]){
  const jobs=[];
  let closed=0;
  const model={get busy(){return !!jobs.length;},close(){closed++;},
    decode(data){return new Promise(resolve=>jobs.push({resolve,data}));}};
  const settle=async (code,weight)=>{jobs.shift().resolve({code,weight});await Promise.resolve();};
  const w=new LanguageWindow(model),s=new S.Session({id:"c"},on());
  const reply=s.router.reply;
  const x=hz===16000?new Int16Array(320).fill(16384):new Float32Array(hz/50).fill(.5);
  const feed=(n,active=true,playing=false,score=.97)=>{
    for(let i=0;i<n;i++)w.feed(x,hz,active,playing,s,score);
  };
  feed(300,false);
  assert.equal(w.n,2240);
  assert.ok(w.ring.filter(x=>x!==0).length<=2240);
  s.start();
  feed(74);assert.equal(jobs.length,0);
  feed(1);assert.equal(jobs.length,1);
  assert.equal(jobs[0].data.length,1640*16);
  assert.ok(jobs[0].data.every(v=>v===16384));
  feed(20);assert.equal(jobs.length,1);
  await settle("ja",.90);assert.equal(s.previewed,false);
  feed(33);assert.equal(jobs.length,1);assert.equal(jobs[0].data.length,2700*16);
  await settle("ja",.982);
  assert.equal(s.state.primary_language,"ja-JP");
  assert.equal(s.state.language_source,"acoustic-preview");
  assert.equal(s.state.language_confidence,null);
  assert.equal(s.state.reply_language,reply);
  assert.equal(s.router.reply,reply);
  feed(300);assert.equal(jobs.length,0);assert.equal(w.n,0);
  // A stronger fragment from ASR always wins over the acoustic preview.
  s.partial("Which book should I read next?");
  assert.notEqual(s.state.language_source,"acoustic-preview");
  const reset=()=>{s.pause();w.clear();s.start();};
  reset();
  feed(180,true,true);assert.equal(jobs.length,0);
  feed(180,true,false,.03);assert.equal(jobs.length,0);
  reset();feed(85);await settle("es",.89);feed(100);await settle("ja",.984);
  assert.equal(s.previewed,false,"disagreement needs stronger evidence");
  feed(200);assert.equal(jobs.length,0,"two jobs at most");
  reset();feed(88);reset();await settle("fr",.999);
  assert.equal(s.previewed,false,"previous utterance");
  feed(90);s.partial("接下來用中文回答。");const after=s.state;
  await settle("de",1);assert.equal(s.state,after);
  reset();feed(90);s.configure({previewAudio:true,wideAudio:false});
  await settle("ru",.9999);assert.equal(s.previewed,false);
  s.acousticPreview("ru",true);assert.equal(s.previewed,false);
  s.configure(on().prefs);reset();feed(90);
  w.close();w.close();assert.equal(closed,1);
  assert.ok(w.ring.every(v=>!v));
  await settle("ko",1);assert.equal(s.previewed,false);
  s.close();
}
console.log("✓ 107 local labels, finite scores, two short windows, no reply lock, partial priority and per-turn release.");
