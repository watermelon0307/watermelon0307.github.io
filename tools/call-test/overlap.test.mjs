// An independent 20 ms capture clock and 32 ms VAD clock line up once
// every 160 ms. Sweep the phase of one short, already licensed speech
// fixture. This is an audio alignment test, not a word accuracy estimate.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const read=file=>readFileSync(new URL("../../"+file,import.meta.url));
const {instance:{exports:model}}=await WebAssembly.instantiate(read("os/call-vad.wasm"),
  {env:{sin:Math.sin,exp:Math.exp}});
const input=new Float32Array(model.memory.buffer,model.init(),512);
const window={};
for(const js of ["sense","stream"]) {
  const url="https://warmth.invalid/os/call-"+js+".js";
  runInNewContext(read("os/call-"+js+".js").toString(),{
    window,document:{currentScript:{src:url}},URL,Number,Math,Float32Array
  });
}
const raw=read("docs/angel-fm-takes/letter-1.wav");
assert.equal(raw.readUInt32LE(24),24000);
const i=raw.indexOf("data")+8;
const pcm=new Int16Array(raw.buffer.slice(raw.byteOffset+i,raw.byteOffset+i+raw.readUInt32LE(i-4)));
const clip=Float32Array.from(pcm.subarray(3190*24,3350*24),v=>v/32768);
const timing=[];
for(let phase=0;phase<160;phase+=2){
  const pad=(480+phase)*24;
  const track=new Float32Array(32000);
  track.set(clip,pad);
  model.reset();
  let k=0,last=0,active=false,end="",first;
  const meter=new window.WarmthVoiceLink.Endpoint();
  // The score is visible to the page no earlier than the next block.
  meter.quietGate.activity.observe=()=>last;
  for(let j=0;j+480<=track.length;j+=480){
    const x=track.subarray(j,j+480);
    const ev=meter.push(x,24000,{playing:true});
    const t=(j+480-pad)/24;
    if(ev==="start")active=true;
    if(ev==="drop"||ev==="commit"){end=ev;break;}
    if(active||meter.quietGate.cue)first??=t;
    // 24→16 kHz area average, matching the worker.
    for(let h=0;h<480;h+=3) {
      input[k++]=(x[h]*2+x[h+1])/3;
      input[k++]=(x[h+1]+2*x[h+2])/3;
      if(k===512){k=0;last=model.score();}
    }
  }
  assert.equal(active,true,"missed at "+phase+" ms");
  assert.equal(end,"commit","dropped at "+phase+" ms");
  assert.ok(first>0&&first<=200);
  assert.equal(meter.confirmed,false,"a short acknowledgement is reversible");
  meter.reset();
  assert.ok(meter.preRoll.every(x=>x===0));
  timing.push(first);
}
timing.sort((a,b)=>a-b);
const fast=timing.filter(t=>t<=150).length;
assert.ok(fast>=76);
console.log("160ms speech over",timing.length,"alignments. First cue in 150ms",fast,"p50",timing[39],"p95",timing[75]);
