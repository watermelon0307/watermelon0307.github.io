// The only file inputs are committed application code and a WARMTH FM
// synthetic narration. No network, recorder, account or external runtime.
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const read=f=>readFileSync(new URL("../../"+f,import.meta.url));
const bytes=Uint8Array.from(read("os/call-vad.wasm"));
const mod=await WebAssembly.compile(bytes);
assert.ok(bytes.byteLength<460000);
assert.deepEqual(WebAssembly.Module.imports(mod).map(x=>[x.module,x.name]).sort(),[["env","exp"],["env","sin"]]);
const {memory,score,init,reset}=new WebAssembly.Instance(mod,{env:Math}).exports;
const buf=new Float32Array(memory.buffer,init(),512);
const size=memory.buffer.byteLength;
assert.equal(buf.every(v=>v===0),true);
const fresh=score();
assert.ok(fresh>=0&&fresh<.08);
buf.fill(.4);
score();reset();
assert.ok(buf.every(v=>v===0));
assert.equal(score(),fresh);
assert.equal(memory.buffer.byteLength,size);

// Run the actual worker entry point and require an in-place reset. The
// previous microphone's epochs must neither update scores nor retain PCM.
const posts=[],requests=[];
const self={location:{href:"https://warmth.invalid/os/call-vad-worker.js"},close(){assert.fail("worker bootstrap");}};
const sandbox={Math,Number,URL,self,WebAssembly,postMessage:v=>posts.push(v),fetch:async(url,options)=>{
  requests.push(String(url));
  assert.equal(options.mode,"same-origin");
  assert.equal(options.credentials,"omit");
  assert.equal(options.redirect,"error");
  return new Response(bytes);
}};
runInNewContext(read("os/call-vad-worker.js").toString(),sandbox);
for(let i=0;!posts.length&&i<100;i++)await new Promise(r=>setTimeout(r,10));
assert.ok(posts.pop()?.ready);
let epoch=0;
const clear=()=>{
  self.onmessage({data:{epoch:++epoch,reset:true}});
  const m=posts.pop();
  assert.ok(m.reset&&m.epoch===epoch);
};
const send=(audio,seq=1)=>{
  self.onmessage({data:{epoch,seq,audio}});
  const packet=posts.pop();
  assert.deepEqual(Object.keys(packet).sort(),["epoch","score","seq"]);
  assert.equal(packet.epoch,epoch);
  assert.equal(packet.seq,seq);
  return packet.score;
};
const run=(samples,rate)=>{
  clear();
  const list=[],frame=rate/50;
  for(let i=0;i+frame<=samples.length;i+=frame) {
    const value=send(samples.subarray(i,i+frame),1+i/frame);
    if(value!=null) {
      assert.ok(Number.isFinite(value)&&value>=0&&value<=1);
      list.push(value);
    }
  }
  assert.equal(list.length,Math.floor(Math.floor(samples.length/frame)*320/512));
  return list;
};
const file=read("docs/angel-fm-takes/letter-1.wav");
const offset=file.indexOf("data")+8;
const voice=Int16Array.from({length:24000*4},(_,i)=>file.readInt16LE(offset+i*2));
// Equal inputs must produce identical scores and spectra in both kernels.
// Keep separate state for this check, including after a mid-stream reset.
{
  const [bytes]=WebAssembly.Module.customSections(mod,"warmth.simd");
  assert.ok(bytes.byteLength<=4096);
  const kernel=new WebAssembly.Module(bytes);
  assert.deepEqual(WebAssembly.Module.imports(kernel).map(t=>t.name).sort(),["exp","memory"]);
  const b=new WebAssembly.Instance(mod,{env:Math}).exports;
  const f=new WebAssembly.Instance(kernel,{env:{exp:Math.exp,memory:b.memory}}).exports;
  const a=new WebAssembly.Instance(mod,{env:Math}).exports;
  const audio=m=>new Float32Array(m.memory.buffer,m.init(),512);
  const fft=m=>new Uint32Array(m.memory.buffer,m.spectrum(),516);
  const first=audio(a),second=audio(b),sa=fft(a),sb=fft(b);
  for(let k=0;k<voice.length-768;k+=768){
    if(k===768*47){a.reset();b.reset();}
    for(let j=0;j<512;j++)first[j]=voice[k+Math.floor(j*1.5)]/32768;
    second.set(first);
    assert.equal(a.score(),f.score(b.base()));assert.deepEqual(sa,sb);
  }
  const scalar=sandbox.scorer(mod,a);
  assert.notEqual(scalar,a.score);
  assert.equal(sandbox.scorer({},a),a.score);
}
const x=run(voice,24000);
assert.ok(x.some(v=>v>.8));
assert.ok(run(Float32Array.from(voice,v=>v/32768*.03),24000).some(v=>v>.7));
assert.deepEqual(run(voice,24000),x);
// A long, normally voiced sentence followed by a much softer speaker used
// to lower the next onset below threshold even after an 800 ms gap.
const next=24000*5,quiet=next+24000*.8;
const exchange=new Float32Array(quiet+voice.length);
for(let i=0;i<next;i++)exchange[i]=file.readInt16LE(offset+i*2)/32768;
for(let i=0;i<voice.length;i++)exchange[quiet+i]=voice[i]/32768*.003;
const last=run(exchange,24000).slice(Math.ceil(quiet/768));
assert.ok(last.filter(v=>v>.52).length>=10);
// The SAME short reply should not become background noise after a
// series of isolated acknowledgements. Do not reset between clips.
const burst=voice.slice(3190*24,3350*24);
const repeated=new Int16Array(24000*105);
const starts=Array.from({length:120},(_,i)=>(i*850+360+i*29%160)*24);
for(const first of starts)repeated.set(burst,first);
const responses=run(repeated,24000);
const detected=starts.filter(first=>{
  const frame=Math.floor(first/768);
  return responses.slice(frame,frame+9).some(v=>v>=.72);
}).length;
console.log("Short repeated speech on one detector",detected,"/",starts.length);
assert.ok(detected>=118);
for(const rate of [16000,44100,48000]) {
  const silence=new Float32Array(rate);
  assert.ok(run(silence,rate).every(v=>v<.12));
  let seed=42;
  const wind=Float32Array.from(silence,()=>(((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)-.5)*.04);
  assert.ok(run(wind,rate).every(v=>v<.52));
}
clear();self.onmessage({data:{epoch:epoch-1,seq:1,audio:voice}});
assert.equal(posts.length,0);
assert.deepEqual(requests,["https://warmth.invalid/os/call-vad.wasm"]);

// The worklet and the model have their own audio clock. Simulate a
// blocked page and a stalled worker, then swap microphone generations.
let Worklet;
const frames=[];
const node={currentTime:0,sampleRate:16000,registerProcessor:(name,ctor)=>{if(name==="warmth-capture")Worklet=ctor;},
  AudioWorkletProcessor:class {constructor(){this.port={postMessage:info=>frames.push(info)};}}};
runInNewContext(read('os/call-capture.js').toString(),node);
const tap=new Worklet();
const receive=data=>tap.port.onmessage({data});
const one=()=>{
  tap.process([[new Float32Array(320)]],[[new Float32Array(320)]]);
  node.currentTime+=.02;
  return frames.pop();
};
const pending=[];
const route={close(){this.closed=true;},postMessage(data){pending.push(data);}};
const counterpart={close(){this.closed=true;},postMessage(data){route.onmessage({data});}};
receive(1);
receive({epoch:1,ticket:7,port:route});
self.onmessage({data:{epoch,port:counterpart}});
assert.equal(one().ticket,7);
counterpart.onmessage({data:pending.shift()});
one();counterpart.onmessage({data:pending.shift()});
assert.ok(one().score<.1);
for(let n=0;n<29;n++)one();
const blocked=one();
assert.equal(blocked.score,null);
assert.equal(blocked.stalled,true);
assert.equal(pending.length,6);
const delayed=route.onmessage,workerFrame=counterpart.onmessage;
receive(0);
clear();
assert.ok(route.closed&&counterpart.closed);
assert.equal(one(),undefined);
workerFrame({data:pending.shift()});
delayed({data:{seq:38,score:1}});
receive(2);
receive({epoch:1,ticket:1,port:route});
assert.equal(one().score,undefined);
assert.equal(one().ticket,undefined);
const early={close(){this.closed=true;},postMessage(data){this.seq=data.seq;}};
receive({epoch:2,ticket:8,port:early,early:true});
const first=one(),second=one();
assert.equal(second.seq,first.seq+1);
const prior=frames.length;
early.onmessage({data:{seq:first.seq,score:.44}});
assert.equal(frames.length,prior,"no stale rising edge");
early.onmessage({data:{seq:second.seq,score:.7}});
const rise=frames.pop();
assert.equal(rise.confidence,.7);
assert.equal(rise.end,second.end);
assert.equal(rise.audio,undefined);
assert.equal(rise.ticket,8);
const steady=one();
early.onmessage({data:{seq:steady.seq,score:.9}});
assert.equal(frames.length,prior,"do not flood the page during continuous speech");
receive(-1);
assert.equal(tap.process([],[]),false);
assert.equal(posts.length,0);

// A lagging worker cannot accumulate an unlimited history. Revocation
// clears the last result and terminates it even before it becomes ready.
const workers=[];
let now=4200;
const env={Math,performance:{now:()=>now},URL,document:{currentScript:{src:self.location.href}},WebAssembly,
  Worker:class {
    constructor(){this.queue=[];workers.push(this);}
    postMessage(m){this.queue.push(m);}
    terminate(){this.dead=true;}
  }};
env.window=env;
runInNewContext(read("os/call-sense.js").toString(),env);
const gate=new env.WarmthVoiceSense.QuietGate();
const input=voice.subarray(0,320);
const push=(enabled=true)=>gate.push(input,16000,.003,false,false,enabled);
push(false);assert.equal(workers.length,0);
push();const worker=workers[0];assert.equal(worker.queue.length,0);
worker.onmessage({data:{ready:true}});
const firstEpoch=worker.queue[0].epoch;
worker.onmessage({data:{epoch:firstEpoch,reset:true}});
for(let i=0;i<7;i++)push();
assert.equal(worker.queue.filter(m=>m.audio).length,6);
assert.ok(worker.queue.at(-1).reset);
worker.onmessage({data:{epoch:firstEpoch,seq:2,score:1}});
for(let i=0;i<16;i++)push();
assert.equal(gate.score,null);
assert.equal(worker.queue.filter(m=>m.audio).length,6);
worker.onmessage({data:{epoch:worker.queue.at(-1).epoch,reset:true}});
push();assert.equal(worker.queue.filter(m=>m.audio).length,7);
// A burst can outrun message dispatch even with a healthy worker. The
// bounded queue must drop the backlog without racing to terminate it.
for(let n=0;n<6;n++) {
  for(let i=0;i<7;i++) push();
  const m=worker.queue.at(-1);
  assert.ok(m.reset&&!worker.dead);
  worker.onmessage({data:{epoch:m.epoch,reset:true}});
}
push();
const stamp=worker.queue.at(-1);
now+=200;
worker.onmessage({data:{epoch:stamp.epoch,seq:stamp.seq,score:.96}});
push();assert.equal(gate.score,null,'receipt time cannot refresh a stale result');
worker.onmessage({data:{epoch:stamp.epoch,seq:stamp.seq+1,score:.86}});
push();assert.equal(gate.score,.86);
// A stalled reset is cleared, then a new authorized frame can start a
// fresh detector after cooldown. No queued audio or timer can revive it.
gate.reset();now+=550;push();
assert.ok(worker.dead&&!worker.onmessage);
push();assert.equal(workers.length,1);
now+=1200;push();assert.equal(workers.length,2);
gate.suspend();assert.ok(workers[1].dead);
push();assert.equal(workers.length,3);
gate.close();assert.ok(workers[2].dead);
// Periodic provider flushes must not throw away a calibrated microphone.
runInNewContext(read("os/call-webrtc.js").toString(),env);
let resets=0,cleared=0;
const client=Object.assign(Object.create(env.WarmthRTC.Call.prototype),{
  connected:true,early:new Map(),sense:{sample(){},prefs:{}},
  endpoint:{quietGate:{reset(){resets++;}},push(){return "clear";},reset(){}},
  send(e){if(e.type==="input_audio_buffer.clear") cleared++;}
});
client.audioFrame(input,16000);
assert.equal(cleared,1);
assert.equal(resets,0);
client.resetEndpoint();
assert.equal(resets,1);
console.log("✓ Local 32 ms voice detector, input rates, quiet speech, stale frames, bounded worker and release.");
