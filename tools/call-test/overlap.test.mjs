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

// A detector gap allows a reversible pause, never an irreversible cut.
// Exercise actual speech as well as motor rumble that can resemble the
// lowest or highest lag of the pitch search.
function missing(channel,rate){
  const meter=new window.WarmthVoiceLink.Endpoint(),hop=rate/50;
  const silent=new Float32Array(hop);
  let raised=0,accepted=0;
  for(let i=0;i<channel.length+rate;i+=hop) {
    const x=channel.subarray(i,i+hop);
    const action=meter.push(x.length===hop?x:silent,rate,{playing:true,prefs:{nonverbal:true}});
    if(action==="start")raised++;
    if(meter.on){
      assert.ok(meter.unverified);
      assert.equal(meter.confirmed,false,"no definitive cut from an unscored interval");
    }
    if(action==="commit")accepted++;
    if(["drop","commit","split"].includes(action))meter.reset();
  }
  return {raised,accepted};
}
for(const hz of [16000,24000,44100,48000]){
  const rumble=Float32Array.from({length:hz*2},(_,i)=>
    (.01+.007*Math.sin(2*Math.PI*4*i/hz))*Math.sin(2*Math.PI*42*i/hz));
  assert.equal(missing(rumble,hz).accepted,0);
}
for(const gain of [1,.35]){
  const narration=Float32Array.from(pcm.subarray(0,8*24000),n=>gain*n/32768);
  assert.ok(missing(narration,24000).accepted,"still passes speech to the transcription gate");
}
console.log("✓ Lost VAD scores allow reversible pauses, reject motor rumble and leave cancellation to the transcript.");
