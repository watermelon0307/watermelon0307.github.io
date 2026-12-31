// No model, speaker data, DOM, network or microphone. Synthetic logits test
// only the local feature format, control tokens, boundaries and error policy.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {decode,features,vectors,dictionary,checked} from "../../os/call-pack-worker.mjs";
import {parts,total,language,previewAfter} from "../../os/call-pack.mjs";

// Schedule an early partial only if there is adequate decoder headroom.
assert.equal(previewAfter(),2600);
assert.equal(previewAfter(.12),940);
assert.ok(previewAfter(.26)<previewAfter(.46));
assert.ok(previewAfter(.82)>previewAfter(.46));
assert.equal(previewAfter(1.1),Infinity);
assert.equal(previewAfter(NaN),2600);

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
