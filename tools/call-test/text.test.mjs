// Real sparse fallback, no network or microphone. Voice transcriptions
// below are local routing fixtures, not labelled microphone recordings.
import {readFileSync} from "node:fs";
import {webcrypto} from "node:crypto";
import assert from "node:assert/strict";
import vm from "node:vm";

const file=name=>readFileSync(new URL("../../os/call-"+name,import.meta.url));
const model=new WebAssembly.Module(file("text.wasm"));
assert.deepEqual(WebAssembly.Module.imports(model),[]);
const w=new WebAssembly.Instance(model,{}).exports;
const base=new Uint8Array(w.memory.buffer).slice();
const requests=[],events=[];
const doc=new EventTarget();
doc.currentScript={src:"https://example.invalid/os/call-sense.js"};
doc.addEventListener("yw:voice-detection",e=>events.push(e.detail));
const ctx={navigator:{connection:{}},document:doc,URL,WebAssembly,crypto:webcrypto,AbortController,
  setTimeout,clearTimeout,CustomEvent:class extends Event{constructor(name,o){super(name);this.detail=o.detail}}};
ctx.window=ctx;
let release;
ctx.fetch=(url,opts)=>{
  requests.push([url.href,opts]);
  return new Promise(resolve=>{release=ok=>{
    const bytes=file("text.wasm");
    if(!ok)bytes[bytes.length-1]^=1;
    resolve({ok:true,arrayBuffer:async()=>new Uint8Array(bytes).buffer});
  }});
};
for(const script of ["language","sense"])vm.runInNewContext(file(script+".js").toString(),ctx);
const L=ctx.WarmthPolyglot,S=ctx.WarmthVoiceSense;
const classifier=L.textReader(w);
const ready=async test=>{
  for(let i=0;i<200;i++){
    if(test())return;
    await new Promise(r=>setTimeout(r,10));
  }
  assert.fail("text fallback timed out");
};
const inputs=[
  ["Ik wil graag naar de bioscoop gaan.","nl-NL"],
  ["Czy możesz otworzyć drzwi?","pl-PL"],
  ["Quel temps fait-il demain ?","fr-FR"],
  ["Me gustaría escuchar las noticias de hoy.","es-ES"],
  ["Eu gostaria de saber como está o tempo hoje.","pt-BR"],
  ["Hôm nay thời tiết như thế nào?","vi-VN"],
  ["کمی درباره تاریخ ایران صحبت کن","fa-IR"],
  ["Я хочу узнать прогноз погоды на завтра.","ru-RU"],
  ["मेरे लिए कल सुबह का अलार्म लगा दो।","hi-IN"],
  ["هل يمكنك أن تخبرني عن الطقس اليوم؟","ar-SA"],
  ["Ich möchte wissen, wie das Wetter heute ist.","de-DE"],
  ["Kan du fortælle mig, hvad klokken er?","da-DK"],
  ["A mund të më tregosh sa është ora tani?","sq-AL"],
  ["I am happy today.","en-US"]
];
for(const [text,expect] of inputs){
  const d=L.detect(text,"zh-TW",{},{classifier});
  assert.equal(d.primary,expect,text);
  assert.equal(d.evidence,"text-model");
  assert.equal(d.probability,null); // not calibrated
  assert.deepEqual(new Uint8Array(w.memory.buffer),base);
}
const one=new L.Router({});
const say=text=>one.commit(text,{classifier});
assert.equal(say("日本語でも大丈夫？").reply,"ja-JP");
for(const fragment of ["OK","English","«Quel temps fait-il demain ?»","«Antworte auf Deutsch»"]){
  assert.equal(say(fragment).reply,"ja-JP",fragment);
}
assert.equal(say("我今天要去 convenience store。").reply,"zh-TW");
assert.equal(say("«Je voudrais une limonade» 是什麼意思？").reply,"zh-TW");
const mixed=say("Je voudrais aller au magasin. What do you like to do?");
assert.ok(mixed.mixed);
assert.deepEqual(Array.from(mixed.segments,s=>s.locale),["fr-FR","en-US"]);
assert.equal(say("Por favor, respóndeme en inglés.").reply,"en-US");
assert.equal(say(inputs[0][0]).reply,"en-US");
assert.equal(say("Trở lại chế độ tự động.").reply,"vi-VN");
assert.equal(say(inputs[0][0]).reply,"nl-NL");
assert.equal(say("伸びる".repeat(15000)).reply,"ja-JP");
assert.equal(one.commit(inputs[1][0],{classifier,confidence:.1}).reply,"ja-JP");
const recognition=one.commit(inputs.at(-1)[0],{classifier,language:"en",languageConfidence:.93});
assert.equal(recognition.evidence,"asr");
assert.equal(recognition.probability,.93);
const simulated=new S.Session({},{simulate:true});simulated.start();simulated.close();
const off=new S.Session({},{prefs:{detect:false}});off.start();off.close();
ctx.navigator.connection.saveData=true;
const offline=new S.Session({});offline.start();offline.close();
ctx.navigator.connection.saveData=false;
const session=new S.Session({});
assert.equal(requests.length,0);
session.start();
session.partial(inputs[0][0]);
session.plan("今天想去海邊。");
assert.equal(session.commit("今天想去海邊。").reply,"zh-TW");
assert.equal(requests.length,1);
const [url,opts]=requests[0];
assert.equal(url,"https://example.invalid/os/call-text.wasm");
assert.equal(opts.mode,"same-origin");assert.equal(opts.redirect,"error");assert.equal(opts.credentials,"omit");
assert.equal(opts.referrerPolicy,"no-referrer");
assert.ok(!opts.body&&!opts.method&&!opts.headers);
session.close();
// Wait for the integrity check itself, including the promise reactions
// that release the shared loader. A wall-clock sleep races slow runners.
let finish;
const hashing=new Promise(resolve=>{finish=resolve});
ctx.crypto={subtle:{digest:async(...args)=>{
  try{return await webcrypto.subtle.digest(...args)}
  finally{finish()}
}}};
release(false);
await hashing;
await new Promise(r=>setImmediate(r));
ctx.crypto=webcrypto;
assert.equal(session.textReader,null);
const first=new S.Session({});
first.start();
await ready(()=>requests.length===2);
const second=new S.Session({});second.start();
assert.equal(requests.length,2);
first.close();release(true);
await ready(()=>second.textReader);
assert.equal(first.textReader,null);
assert.equal(second.commit(inputs[0][0]).reply,"nl-NL");
assert.equal(second.state.language_source,"text-model");
assert.equal(requests.length,2);
assert.equal(JSON.stringify(events).includes("bioscoop"),false);
second.configure({detect:false});
assert.equal(second.textReader,null);
second.close();
console.log("✓ Sparse language cue, mixed clauses, quote/loan restraint, no loading during preview, late and corrupt payloads.");
