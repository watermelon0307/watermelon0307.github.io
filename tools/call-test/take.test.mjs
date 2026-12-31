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
