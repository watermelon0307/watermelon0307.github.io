// No model, speaker data, DOM, network or microphone. Synthetic logits test
// only the local feature format, control tokens, boundaries and error policy.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {decode,features,vectors,dictionary,checked} from "../../os/call-pack-worker.mjs";
import {parts,total,language,previewAfter,preferTerm,speechPace} from "../../os/call-pack.mjs";

// Schedule an early partial only if there is adequate decoder headroom.
assert.equal(previewAfter(),2600);
assert.equal(previewAfter(.12),940);
assert.ok(previewAfter(.26)<previewAfter(.46));
assert.ok(previewAfter(.82)>previewAfter(.46));
assert.equal(previewAfter(1.1),Infinity);
assert.equal(previewAfter(NaN),2600);
{
  const speed=speechPace(true);
  for(const r of [.25,.32,.61,.33,.44])speed.update(2500,r);
  speed.update(600,.1);
  assert.equal(speed.limited,true);
  speed.update(1300,.33);
  assert.equal(speed.limited,false);
  for(const r of [1.7,1,1.9])speed.update(1700,r);
  assert.equal(speed.limited,false);
  speed.update(2200,1.6);
  assert.equal(speed.limited,true);
  assert.equal(speechPace(false).limited,false);
}

assert.equal(total,254398587);
for(const p of parts) {
  assert.match(p.sha,/^[\da-f]{64}$/);
  assert.ok(["huggingface.co","cdn.jsdelivr.net"].includes(new URL(p.source).host));
}
for(const [id,num] of Object.entries({
  "":0,auto:0,"zh-TW":3,"cmn-hans-cn":3,"zh-HK":7,"yue-HK":7,"ja-JP":11,"ko":12,
  "en-GB":4,"nan-TW":null,"fr-FR":null,"de":null,"constructOr":null
}))assert.equal(language(id),num,id);

const norm={offset:new Float32Array(560),scale:new Float32Array(560).fill(1)};
assert.throws(()=>vectors(new Uint8Array(32768)),/metadata/);
assert.throws(()=>features(new Int16Array(399),norm),/length/);
assert.throws(()=>features(new Int16Array(22*16000+1),norm),/length/);
const zero=features(new Int16Array(400),norm);
assert.equal(zero.length,560);
assert.ok(zero.every(v=>Math.abs(v-Math.log(2**-23))<1e-5));
const signal=new Int16Array(16000);
signal[12000]=15000;
const x=features(signal,norm);
assert.equal(x.length,Math.ceil(98/6)*560);
assert.ok(x.every(Number.isFinite));
assert.ok(x.some(v=>v>5));
assert.throws(()=>dictionary("x 1"),/dictionary/);
const tokens=Array.from({length:25055},(_,i)=>"token"+i);
tokens[3]="▁Friday";tokens[4]="!";tokens[24888]="<|yue|>";
assert.deepEqual(dictionary(tokens.map((x,i)=>x+" "+i).join("\n")),tokens);
function decodeRow(lid,event,emotion){
  const ids=[lid,emotion,event,25016,3,3,0,4,4,0,4];
  const data=new Float32Array(ids.length*tokens.length);
  ids.forEach((id,i)=>{data[i*tokens.length+id]=28;});
  return decode({dims:[1,ids.length,tokens.length],data},tokens);
}
for(const [code,tag] of Object.entries({en:24885,zh:24884,ja:24892,ko:24896,yue:24888})){
  const result=decodeRow(tag,24993,25001);
  assert.equal(result.text,"Friday!!");
  assert.equal(result.language,code);
  assert.ok(result.languageConfidence>.9);
  assert.ok(result.wordPeak>.99);
  assert.equal(result.nonverbal,false);
  assert.equal(result.localModel,true);
  assert.deepEqual(result,decodeRow(tag,24993,25002));
  assert.equal(Object.hasOwn(result,"emotion"),false);
}
for(const tag of [25011,25012,25013,25014])assert.equal(decodeRow(24884,tag,25002).nonverbal,true);
assert.equal(decodeRow(24992,24993,25002).nonverbal,true);
// A highly probable language token, weak "word", then punctuation
// with nearly certain posterior. Punctuation must not mask a weak word.
{
  const col=tokens.length,data=new Float32Array(6*col);
  for(const [i,id] of [24885,25002,24993,25016,3,4].entries())data[i*col+id]=i===4?8:25;
  const result=decode({dims:[1,6,col],data},tokens);
  assert.ok(result.languageConfidence>.99);
  assert.ok(result.wordPeak>0&&result.wordPeak<.15);
  assert.equal(result.text,"Friday!");
}
const payload=Uint8Array.of(1,2,3,4,5);
const spec={size:5,sha:createHash("sha256").update(payload).digest("hex")};
assert.deepEqual(await checked(new Response(payload),spec),payload);
await assert.rejects(checked(new Response("",{status:404}),spec),/pack-fetch/);
for(const altered of [payload.slice(1),Uint8Array.of(1,2,3,4,5,6),Uint8Array.of(1,2,3,4,6)])
  await assert.rejects(checked(new Response(altered),spec),/pack-hash/);
console.log("PASS device speech language controls, CTC repeats, nonverbal tags, no emotion output, bounded PCM and pack validation.");

// A network cut during a user-requested model transfer may be retried in
// memory. A cached read never gets this callback. No blind splice on a
// 200, wrong byte range, altered suffix, zero progress or explicit abort.
{
  const n=65536,source=Uint8Array.from({length:n*4},(_,i)=>Math.floor(i/n)+1);
  const size=source.length,manifest={size,sha:createHash("sha256").update(source).digest("hex")};
  const head=()=>new Response(source.slice(0,n));
  const range=(at,body=source.slice(at),a=at)=>new Response(body,{status:206,
    headers:{"Content-Range":"bytes "+a+"-"+(size-1)+"/"+size}});
  function dropped(error){
    let wrote=false;
    return new Response(new ReadableStream({pull(o){
      if(wrote)o.error(error);
      else o.enqueue(source.slice(0,n));
      wrote=true;
    }}));
  }
  const seen=[],meter=[];
  const bytes=await checked(dropped(TypeError("offline")),manifest,v=>meter.push(v),async at=>{
    seen.push(at);
    return range(at,source.slice(at,at===n?n*2:size));
  });
  assert.deepEqual(seen,[n,2*n]);
  assert.deepEqual(meter,[n,2*n,size]);
  assert.deepEqual(bytes,source);
  for(const res of [head(),range(n,source.slice(n),0),new Response("",{status:206}),new Response(null,{status:416})])
    await assert.rejects(checked(head(),manifest,null,async()=>res),/pack-fetch/);
  await assert.rejects(checked(head(),manifest,null,async at=>range(at,new Uint8Array(size-at))),/pack-hash/);
  let attempts=0;
  await assert.rejects(checked(head(),manifest,null,async at=>{
    attempts++;return range(at,source.slice(at,at+n));
  }),/pack-(?:hash|fetch)/);
  assert.equal(attempts,2);
  await assert.rejects(checked(head(),manifest,null,async at=>{
    attempts++;return range(at,new Uint8Array());
  }),/pack-(?:hash|fetch)/);
  assert.equal(attempts,3);
  const never=()=>assert.fail("must not issue a new read");
  await assert.rejects(checked(dropped(new DOMException("stop","AbortError")),manifest,null,never),{name:"AbortError"});
  await assert.rejects(checked(new Response(source),{...manifest,sha:"0".repeat(64)},null,never),/pack-hash/);
  await assert.rejects(checked(new Response(source),{...manifest,size:size-1},null,never),/pack-hash/);
  await assert.rejects(checked(head(),manifest),/pack-hash/);
}

const pkg=await import("../../os/call-pack.mjs");
const desktop={crossOriginIsolated:true,SharedArrayBuffer,WebAssembly,navigator:{hardwareConcurrency:4,deviceMemory:8}};
assert.equal(pkg.threads(desktop),2);
for(const opts of [{crossOriginIsolated:false},{SharedArrayBuffer:null},{WebAssembly:{}},
  {navigator:{hardwareConcurrency:2}},{navigator:{hardwareConcurrency:16,deviceMemory:2}},
  {navigator:{hardwareConcurrency:6,userAgent:"Android"}},
  {navigator:{hardwareConcurrency:8,userAgentData:{mobile:true}}}])
  assert.equal(pkg.threads({...desktop,...opts}),1);

// Explicitly selected local terms can only resolve near ties. All
// strings must come directly from high-scoring, nonblank frame tokens.
{
  const custom=tokens.slice();
  const names=["星","野","也","夜","▁cat","▁cats","▁car","。”","▁Mio","海","▁가","の","カ"];
  custom.splice(5,names.length,...names);
  const candidate=(ids,rivals,gap=1,on=true)=>{
    const indices=[24884,25002,24993,25016,...ids],cols=custom.length;
    const data=new Float32Array(indices.length*cols);
    for(const [i,id] of indices.entries())data[i*cols+id]=21;
    for(const [i,id] of rivals)data[(4+i)*cols+id]=21-gap;
    return decode({dims:[1,indices.length,cols],data},custom,on);
  };
  assert.equal(candidate([5,7],[[1,6]],1,false).choices,undefined);
  const pick=candidate([5,7],[[1,6],[1,8]]);
  assert.equal(pick.text,"星也");
  assert.deepEqual(pick.choices,["星野","星夜"]);
  assert.equal(preferTerm(pick,["星野"]),"星野");
  assert.equal(preferTerm(pick,["星野","星夜"]),"星也");
  assert.equal(preferTerm(pick,["星野","星也"]),"星也");
  assert.equal(preferTerm(pick,["野"]),"星也");
  assert.equal(preferTerm(pick,["星野"],()=>" "),"星也");
  assert.deepEqual(candidate([5,7],[[1,6]],1.51).choices,[]);
  for(const [ids,i,id] of [
    [[5,0],1,6],[[5,12],1,6],[[5,7,7],1,6],[[5,7],1,5],[[5,7],0,7],[[5,7],1,13],
    [[5,7],1,12],[[5,7],1,24995],[[13,11],1,15],[[16],0,17]
  ])assert.deepEqual(candidate(ids,[[i,id]]).choices,[]);
  const en=candidate([13,11],[[1,9],[1,10]]);
  assert.equal(preferTerm(en,["Mio","cat"]),"Mio cat");
  assert.equal(preferTerm(en,["Mio","cats"]),"Mio cats");
  assert.equal(preferTerm(en,["at"]),"Mio car");
  assert.equal(preferTerm(en,["Cat","cats"]),"Mio car");
  assert.equal(preferTerm({text:"我想看星也",choices:["我想看星野"]},["星野"]),"我想看星野");
  assert.equal(preferTerm({text:"看书",choices:["买书"]},["買書"],s=>s.replace("买","買").replace("书","書")),"买书");
}

// Simulate an isolated desktop with local files but a policy that blocks
// the second WASM thread. An unclaimed worker must not see any audio.
const workers=[];
class TestWorker{
  constructor(){this.posted=[];workers.push(this);}
  postMessage(m){
    this.posted.push(m);
    const reply=m.parallel?{retrySerial:true}:m.open?{ready:true}:{id:m.id,result:m.personal?{text:"星也",choices:["星野"]}:{ok:true}};
    queueMicrotask(()=>this.onmessage?.({data:reply}));
  }
  terminate(){this.done=true;}
}
const available=["ready",...pkg.parts.map(p=>p.name)].map(t=>({url:pkg.key(t)}));
const fake={...desktop,Worker:TestWorker,caches:{
  has:async()=>true,open:async()=>({keys:async()=>available,match:async()=>new Response("test")})
}};
const restore=new Map();
try{
  for(const [k,v] of Object.entries(fake)){
    restore.set(k,Object.getOwnPropertyDescriptor(globalThis,k));
    Object.defineProperty(globalThis,k,{configurable:true,value:v});
  }
  const owner=new AbortController();
  await pkg.prepare(owner.signal);
  const stream=await pkg.open(owner.signal);
  assert.equal(workers.length,2);
  assert.equal(workers[0].done,true);
  assert.deepEqual(workers[0].posted,[{open:true,parallel:true}]);
  assert.deepEqual(workers[1].posted,[{open:true,benchmark:false}]);
  assert.ok((await stream.decode(signal,"zh-TW")).ok);
  assert.equal(workers[0].posted.length,1);
  assert.equal(workers[1].posted.length,2);
  assert.deepEqual(await stream.decode(signal,"zh-TW",["星野"]),{text:"星野"});
  assert.equal(workers[1].posted[2].personal,true);
  assert.ok(!JSON.stringify(workers[1].posted[2]).includes("星野"));
  // A local review can only request a pause. Candidate text is never
  // returned, persisted or sent back to the worker. Saved names win.
  const review=({text,choices})=>text==="星也"&&choices?.[0]==="星野"?"stop":null;
  assert.deepEqual(await stream.decode(signal,"zh-TW",null,review),{text:"星也",holdHint:"stop"});
  assert.equal(workers[1].posted[3].personal,true);
  assert.deepEqual(Object.keys(workers[1].posted[3]).sort(),["id","lang","personal","samples"]);
  assert.deepEqual(await stream.decode(signal,"zh-TW",null,()=>"resume"),{text:"星也"});
  assert.deepEqual(await stream.decode(signal,"zh-TW",null,()=>{throw Error("optional");}),{text:"星也"});
  assert.deepEqual(await stream.decode(signal,"zh-TW",["星野"],review),{text:"星野"});
  assert.deepEqual(await stream.decode(signal,"zh-TW",[],true),{ok:true});
  owner.abort();
  assert.equal(workers[1].done,true);
  const next=new AbortController();
  await pkg.open(next.signal);
  assert.deepEqual(workers[2].posted,[{open:true}]);
  next.abort();
  // The three installers may use the same operator runtime, never the
  // same worker after capture. An idle turn predictor isn't a decoder.
  available.push(...["ready","model","runtime"].map(n=>({url:pkg.turnFiles.key(n)})));
  available.push(...["ready","model","runtime"].map(n=>({url:pkg.wideFiles.key(n)})));
  const both=new AbortController();
  await pkg.turnPack.prepare(both.signal);
  await pkg.prepare(both.signal);
  await pkg.turnPack.prepare(both.signal);
  await pkg.widePack.prepare(both.signal);
  await pkg.widePack.prepare(both.signal);
  assert.equal(workers.length,6);
  assert.deepEqual(workers[3].posted,[{open:true,turn:true}]);
  assert.deepEqual(workers[4].posted,[{open:true}]);
  assert.deepEqual(workers[5].posted,[{open:true,wide:true}]);
  const preview=await pkg.widePack.open(both.signal);
  const transcription=await pkg.open(both.signal);
  const predictor=await pkg.turnPack.open(both.signal);
  await transcription.decode(signal,"ja-JP");
  assert.equal(workers[3].posted.length,1);
  assert.equal(workers[4].posted.length,2);
  await predictor.decode(signal);
  assert.equal(workers[3].posted.length,2);
  assert.equal(workers[5].posted.length,1);
  await preview.decode(signal);
  assert.equal(workers[5].posted.length,2);
  assert.equal(workers.length,6);
  assert.ok(workers.slice(3).every(w=>!w.done));
  both.abort();
  assert.ok(workers.every(w=>w.done));
  const unused=new AbortController();
  await pkg.turnPack.prepare(unused.signal);
  unused.abort();
  assert.ok(workers[6].done);
}finally{
  for(const [k,d] of restore)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];
}
console.log("PASS isolated desktops, serial fallback before microphone, no re-download or duplicate audio.");
