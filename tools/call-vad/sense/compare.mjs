// Offline comparison against the bundled ORT graph on public or generated
// fixtures. Compare every output byte before CTC decoding, not just words.
// Never print audio, logits, per-clip hashes, embeddings or recognized text.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync as read} from "node:fs";
import {basename,resolve} from "node:path";
import {parts} from "../../../os/call-pack.mjs";
import {features,vectors} from "../../../os/call-pack-worker.mjs";
import ort from "../../../vendor/ort/ort.wasm.min.mjs";

const [folder,source,total="40",mode="auto"]=process.argv.slice(2);
const count=Number(total);
assert.ok(Number.isInteger(count)&&count>=1&&count<=5000&&["auto","simd","both"].includes(mode));
const hash=buf=>createHash("sha256").update(buf).digest("hex");
function checked(key){
  const file=parts.find(p=>p.name===key);
  const bytes=read(resolve(folder,basename(file.source)));
  assert.equal(bytes.length,file.size);
  assert.equal(hash(bytes),file.sha);
  return bytes;
}
const model=checked("model");
const norm=vectors(model);
const runtime=new URL("../../../vendor/ort/ort-wasm-simd-threaded.mjs",import.meta.url);
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths={mjs:runtime.href};
ort.env.wasm.wasmBinary=checked("runtime");
const graph=await ort.InferenceSession.create(model,{
  executionProviders:["wasm"],executionMode:"sequential",enableCpuMemArena:false,
  enableMemPattern:false,logSeverityLevel:3,graphOptimizationLevel:"all"
});
const int=n=>new ort.Tensor("int32",Int32Array.of(n),[1]);
const reference=async (bank,n,lang)=>{
  const feed={x:new ort.Tensor("float32",bank,[1,n,560]),x_length:int(n),language:int(lang),text_norm:int(14)};
  const {logits}=await graph.run(feed);
  return {scores:logits.data,release:()=>{logits.dispose();Object.values(feed).forEach(t=>t.dispose())}};
};
const base=await WebAssembly.compile(read(new URL("../../../os/call-encoder.wasm",import.meta.url)));
const [dot]=WebAssembly.Module.customSections(base,"warmth.dot");
const versions={ort:reference};
async function local(module){
  const {exports:e}=await WebAssembly.instantiate(module);
  assert.equal(e.check(),1);
  assert.equal(e.bytes(),model.length);
  new Uint8Array(e.memory.buffer,e.model(),model.byteLength).set(model);
  assert.equal(e.init(),1);
  assert.equal(e.init(),0);
  for(const [n,cue] of [[-1,0],[0,0],[368,0],[1,42]])assert.equal(e.run(n,cue),0);
  return (bank,n,lang)=>{
    const inputs=new Float32Array(e.memory.buffer,e.input(),bank.length);
    inputs.set(bank);
    const ptr=e.run(n,lang);
    assert.ok(ptr);
    assert.equal(e.run(n,lang),0);
    const scores=new Float32Array(e.memory.buffer,ptr,(n+4)*25055);
    return {scores,release:()=>{
      e.clear();
      assert.ok(inputs.every(x=>x===0));
      assert.equal(scores[0],0);
      assert.equal(scores.at(-1),0);
    }};
  };
}
if(mode!=="simd"&&dot&&WebAssembly.validate(dot))versions.dot=await local(await WebAssembly.compile(dot));
if(mode!=="auto"||!versions.dot)versions.simd=await local(base);
const streams=["cmn_hans_cn","ja_jp","en_us","yue_hant_hk","ko_kr"];
const synth=process.env.FLEURS!=="1";
const cases=synth?JSON.parse(read(resolve(source,"turns.json"),"utf8")):null;
function frames(i){
  const wav=read(resolve(source,synth?i+".wav":"test-"+streams[i%5]+"-"+Math.floor(i/5)+".wav"));
  if(synth)assert.equal(hash(wav),cases[i].sha256);
  const fmt=wav.indexOf("fmt ")+8,pos=wav.indexOf("data")+8;
  assert.ok(fmt>=8&&pos>fmt);
  assert.equal(wav.readUInt16LE(fmt),3);
  assert.equal(wav.readUInt16LE(fmt+2),1);
  assert.equal(wav.readUInt32LE(fmt+4),16000);
  assert.equal(wav.readUInt16LE(fmt+14),32);
  const start=pos+wav.byteOffset;
  const floats=new Float32Array(wav.buffer.slice(start,start+wav.readUInt32LE(pos-4)));
  // Match the input cap of a single production decode.
  return Int16Array.from(floats.subarray(0,22*16000),v=>Math.max(-32768,Math.min(32767,Math.round(v*32768))));
}
const names=Object.keys(versions);
const times=Object.fromEntries(names.map(k=>[k,[]]));
const variants=[0,3,4,7,11,12];
async function test(i,pcm,lang){
  const bank=features(pcm,norm),n=bank.length/560;
  let expected;
  // Rotate the first runner so CPU state does not always favour one backend.
  for(let j=0;j<names.length;j++){
    const key=names[(j+i+names.length)%names.length];
    const at=performance.now();
    const {scores,release}=await versions[key](bank,n,lang);
    const dt=performance.now()-at;
    assert.equal(scores.length,(n+4)*25055);
    const digest=hash(scores);
    release();
    assert.ok(!expected||digest===expected,"Different scores at fixture "+i+" for "+key);
    expected=digest;
    if(i>=0)times[key].push(dt);
  }
}
try{
  // Cover all control embeddings, minimum and maximum length outside timings.
  for(const [k,language] of variants.entries()){
    const samples=new Int16Array([400,1567,352000,4321,21600,37000][k]);
    for(let t=0;t<samples.length;t++)samples[t]=(t*2311)%431;
    await test(-1,samples,language);
  }
  for(let i=0;i<count;i++)await test(i,frames(i),0);
  console.log("Same logits for all "+count+" utterances and "+variants.length+" input guards.");
  for(const key of names){
    const v=times[key].sort((a,b)=>a-b);
    const pct=p=>Math.round(v[Math.ceil(count*p)-1]);
    console.log(key,{count,p50:pct(.5),p95:pct(.95),unit:"ms / encoder invocation"});
  }
} finally {await graph.release()}
