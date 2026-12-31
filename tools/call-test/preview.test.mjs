// A cue runs in the microphone worker only when enabled. It can offer a
// tentative label but cannot commit a turn. This test needs no recording.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";

const input=new URL("../../os/",import.meta.url);
const read=key=>readFileSync(new URL(key,input));
const base="https://warmth.invalid/os/";
const bytes=read("call-lid.wasm");
assert.ok(bytes.byteLength<145000);
const model=await WebAssembly.compile(bytes);
assert.deepEqual(WebAssembly.Module.imports(model).map(i=>i.name),["log"]);
const lid=new WebAssembly.Instance(model,{env:Math}).exports;
const frame=new Float32Array(lid.memory.buffer,lid.init(),516);
for(let i=0;i<27;i++) {
  for(let j=0;j<516;j++)frame[j]=Math.sin((j+i)*.07)**4;
  lid.feed();assert.equal(lid.predict(),0);
}
lid.feed();
const at=lid.predict();
assert.ok(at);
const logits=new Float32Array(lid.memory.buffer,at,6);
assert.ok(logits.every(Number.isFinite)&&new Set(logits).size===6);
lid.reset();
assert.ok(logits.every(x=>x===0)&&frame.every(x=>x===0));
assert.equal(lid.predict(),0);

const req=[],events=[];
const self={location:{href:base+"call-vad-worker.js"},close:assert.fail};
const c={URL,performance,WebAssembly,Math,self,
  postMessage:m=>events.push({...m}),
  fetch:async(url,opt)=>{
    const key=url.href.slice(base.length);
    assert.equal(url.href,base+key);
    assert.equal(opt.credentials,'omit');assert.equal(opt.mode,'same-origin');assert.equal(opt.redirect,'error');
    req.push(key);
    return new Response(read(key));
  }};
const run=code=>vm.runInNewContext(code,c);
const wait=async s=>{
  for(let i=0;i<100;i++){
    if(run(s))return;
    await new Promise(ok=>setTimeout(ok,8));
  }
  throw Error(s);
};
run(read('call-vad-worker.js').toString());
await wait("!!engine");
const send=data=>self.onmessage({data});
assert.deepEqual(req,["call-vad.wasm"]);
send({epoch:0,turn:1,mode:4});
await wait("!!lid");
assert.deepEqual(req,["call-vad.wasm","call-lid.wasm"]);
run("for(let i=0;i<160;i++)updatePreview(.95)");
assert.equal(run("steps"),0);
send({epoch:0,turn:2,mode:10});
await wait("!!lid&&!!hint");
assert.deepEqual(req,["call-vad.wasm","call-lid.wasm","call-yue.wasm"]);
assert.equal(run('previewCode([0,0,0,0,4.5,0])'),"");
assert.equal(run('previewCode([0,0,0,0,4.5,0])'),"ko-KR");
assert.equal(run('previewCode([0,0,0,0,0,12])'),"");
assert.equal(run('previewCode([0,0,0,0,4.5,0])'),"");
assert.equal(run('previewCode([0,0,0,0,NaN,0])'),"");
assert.equal(run('previewCode([0,0,0,0,0,0])'),"");
// Controlled output boundary for an unambiguous new signal. The
// actual model is also evaluated on separate public speech recordings.
run(`
  const testMemory={buffer:new ArrayBuffer(32)};
  new Float32Array(testMemory.buffer,4,6).set([0,0,10,0,0,0]);
  lid.model={memory:testMemory,feed(){},predict(){return 4},reset(){}};
  for(let i=0;i<120;i++)updatePreview(.03);
`);
assert.equal(run("steps"),0);
run("for(let i=0;i<27;i++)updatePreview(.96)");
assert.equal(events.filter(e=>'preview' in e).length,0);
run("for(let i=0;i<180;i++)updatePreview(.96)");
assert.deepEqual(events.filter(e=>'preview' in e),[{epoch:0,turn:2,preview:"ja-JP"}]);
send({reset:true,epoch:1});
assert.equal(run('lid===null&&hint===null&&!steps&&!elapsed'),true);
send({epoch:0,turn:3,mode:10});
assert.equal(run('mode'),0);

// No preview for a stale turn, a different microphone, a muted gate,
// a fixed input language, a disabled signal model, or after consent ends.
let worker;
const topics=[];
const ui={URL,WebAssembly,performance,document:{currentScript:{src:base+'call-sense.js'}},
 Worker:class {constructor(){worker=this;}postMessage(m){this.last=m;}terminate(){this.dead=true;}}};
ui.window=ui;
vm.runInNewContext(read("call-sense.js").toString(),ui);
const gate=new ui.WarmthVoiceSense.QuietGate();
const samples=new Float32Array(320), direct={detector:()=>.97,releaseDetector(){}};
function push(active,options={},enabled=true) {
  gate.push(samples,16000,.03,active,false,enabled,direct,
    {previewAudio:true,yueAudio:true,...options},{acousticPreview:value=>topics.push(value)});
}
push(false);
worker.onmessage({data:{ready:true}});
const epoch=worker.last.epoch;
worker.onmessage({data:{reset:true,epoch}});
push(false);assert.equal(gate.activity.mode,5);
push(true);assert.equal(gate.activity.mode,10);
const now=gate.activity.turn;
const label={preview:'ja-JP',epoch,turn:now};
worker.onmessage({data:{...label,turn:now-1}});
worker.onmessage({data:{...label,epoch:epoch-1}});
push(true);assert.equal(topics.length,0);
worker.onmessage({data:label});
worker.onmessage({data:{yue:true,turn:now,epoch}});
push(true);push(true);
assert.equal(gate.yue,true);
assert.deepEqual(topics,['ja-JP']);
worker.onmessage({data:label});
push(false);
worker.onmessage({data:label});
push(true);
push(true,{listen:'en-US'});assert.equal(gate.activity.mode,0);
push(true,{detect:false});assert.equal(gate.activity.mode,0);
push(true,{yueAudio:false});assert.equal(gate.activity.mode,8);
push(true,{},false);
assert.equal(worker.dead,true);
assert.deepEqual(topics,['ja-JP']);
gate.close();
console.log('✓ Optional preview model, wait for voiced frames, abstention, stale results and cleanup.');
