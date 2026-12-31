import assert from "node:assert/strict";
import {blend,copyFrame,monoWav} from "../../os/call-take.mjs";

for(const rate of [8000,22050,44100,48000,96000,192000]) {
  const packet=Math.round(rate/50);
  const size=Math.round(960*rate/175);
  const src=new Float32Array(packet).fill(.0625);
  const clip=new Float32Array(size);
  let n=0;
  for(let i=-packet*2-3;i<size+packet;i+=packet)n+=copyFrame(clip,src,i);
  assert.equal(n,size);
  assert.ok(clip.every(v=>v===.0625));
  const buf=await monoWav(clip,rate).arrayBuffer();
  assert.equal(buf.byteLength,44+2*size);
  const view=new DataView(buf);
  assert.equal(view.getUint32(24,true),rate);
  assert.equal(view.getUint32(40,true),size*2);
  assert.equal(view.getInt16(44,true),2048);
}
const lead=Float32Array.of(.25,.25,.25,.25);
const mic=Float32Array.of(0,1,0,0);
assert.deepEqual([...blend(mic,lead,.5,1,0)],[.25,.75,.25,.25]);
assert.deepEqual([...blend(mic,lead,.5,1,1)],[.75,.25,.25,.25]);
assert.deepEqual([...blend(mic,lead,.5,1,-1)],[.25,.25,.75,.25]);
const full=blend(mic,lead,2,1,0);
assert.ok(full.every(x=>Math.abs(x)<=.981));
assert.ok(Math.abs(full[1]/full[0]-9)<.001);
assert.deepEqual([...mic],[0,1,0,0]);
console.log("✓ Frame-accurate count-in and cut-off, alignment in both directions, gain ratios, bounded peaks and mono WAV.");

// Fixed single-frequency probes only, not a singing model or reference song.
const {humNotes}=await import("../../os/call-practice.mjs");
for(const rate of [8000,22050,44100,48000,96000,192000]){
  const bpm=175,length=Math.round(960*rate/bpm);
  const signal=new Float32Array(length);
  const silent=await humNotes(signal,rate,bpm,0,0);
  assert.equal(silent.count,0);
  assert.ok(silent.notes.every(n=>n.rests===7));
  for(let i=0;i<length/2;i++)signal[i]=.17*Math.sin(2*Math.PI*220*i/rate);
  const plain=await humNotes(signal,rate,bpm,0,0);
  assert.equal(plain.count,2);
  assert.equal(plain.notes.length,4);
  assert.ok(plain.notes.every((n,i)=>n.tick===i*8&&n.duration===8&&(i<2?n.pitch===57&&n.rests===6:n.rests===7)));
  const shifted=await humNotes(signal,rate,bpm,-3,30/bpm);
  assert.equal(shifted.notes[0].pitch,60);
  assert.equal(shifted.notes.find(n=>n.rests===7).tick,15);
  assert.equal(await humNotes(signal,rate,bpm,0,.6),undefined);
  assert.equal(await humNotes(signal,rate,bpm,0,0,()=>false),undefined);
  assert.equal(await humNotes(signal.subarray(14),rate,bpm,0,0),undefined);
  let steps=0;
  assert.equal(await humNotes(signal,rate,bpm,0,0,()=>++steps<20),undefined);
  assert.equal(steps,20);
}
{
  const bpm=55,rate=16000;
  const pcm=Float32Array.from({length:Math.round(960*rate/bpm)},(_,i)=>
    .3*Math.sin(2*Math.PI*220*i/rate)*Number(Math.abs(i/rate-60/bpm)>.08));
  const held=await humNotes(pcm,rate,bpm,0,0);
  assert.equal(held.count,5);
  assert.equal(held.notes[0].duration,2);
  assert.equal(held.notes[1].duration,6);
  assert.equal(held.notes[4].tick,24);
  const below=Float32Array.from(pcm,(_,i)=>.22*Math.sin(2*Math.PI*78*i/rate));
  const result=await humNotes(below,rate,bpm,12,0);
  assert.equal(result.count,0);
  assert.ok(result.skipped>20);
}
{
  // A single held vowel near a rounding boundary, followed by a
  // deliberate semitone shift. No key chatter or flattening the shift.
  const rate=16000,bpm=120,pcm=new Float32Array(8*rate);
  let phase=0;
  for(let i=0;i<pcm.length;i++){
    const hz=i>=4*rate?233.08:226.2-1.25*Math.sin(2*Math.PI*i/rate);
    phase+=2*Math.PI*hz/rate;pcm[i]=.21*Math.sin(phase);
  }
  const wavering=await humNotes(pcm,rate,bpm,0,0);
  assert.deepEqual(wavering.notes.map(n=>[n.pitch,n.duration]),[[57,8],[57,8],[58,8],[58,8]]);
}
console.log("✓ One-pitch dry takes, rests, register, tempo extremes, grid, rearticulation, latency correction and cancellation.");
