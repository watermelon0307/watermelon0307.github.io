import test from 'node:test';
import assert from 'node:assert/strict';
import {mux} from '../../os/quill/reel-webm.mjs';
import {verify,timings} from '../../os/quill/reel-verify.mjs';

const signal=new AbortController().signal;
const opus=Uint8Array.from([...Buffer.from('OpusHead'),1,1,56,1,128,187,0,0,0,0,0]);
const packet=n=>({key:true,data:new Uint8Array(n).fill(31)});
function film(count,withSound=true){
  return mux(720,1280,Array.from({length:count},(_,i)=>packet(i%3===0?65781:133)),
    Array.from({length:withSound?count*5+1:0},()=>packet(12)),opus);
}

test('sizes, key frames, millisecond tracks, cancellation and truncated data',async()=>{
  const data=film(45);
  assert.equal(data.type,'video/webm');
  assert(data.size>3*262144);
  assert.deepEqual(await timings(data,signal),[
    {kind:1,count:45,first:0,last:4400,gap:100},
    {kind:2,count:226,first:0,last:4500,gap:20}
  ]);
  await verify(data,4500,true,signal);
  await verify(film(3,false),300,false,signal);
  await assert.rejects(verify(film(3,false),300,true,signal),/CUT_SLOW/);
  await assert.rejects(timings(data.slice(0,-1),signal),/CUT_RECORDER/);
  await assert.rejects(timings(new Blob([Uint8Array.of(0)]),signal),/CUT_RECORDER/);
  await assert.rejects(timings(data,AbortSignal.abort()),/CUT_SCOPE/);
  assert.throws(()=>mux(720,1280,[{key:false,data:packet(4).data}],[],null),/CUT_COMPACT/);
  assert.throws(()=>mux(720,1280,[packet(4)],[packet(10)],opus),/CUT_COMPACT/);
});
test('a full audio track must not hide the missing last 0.8 seconds of video',async()=>{
  const data=new Uint8Array(await film(28).arrayBuffer());
  // Turn second-cluster video blocks into same-length EBML Void elements.
  // The audio packets, timestamps, segment length and duration stay intact.
  let changed=0;
  for(let i=0;i<data.length-10;i++){
    if(data[i]!==0xa3)continue;
    const width=Math.clz32(data[i+1])-23;
    const head=i+1+width;
    if(data[head]!==129||data[head+3]!==128||data[head+4]!==31)continue;
    if(++changed>20)data[i]=0xec;
  }
  assert.equal(changed,28);
  const partial=new Blob([data]);
  assert.deepEqual((await timings(partial,signal)).map(t=>t.last),[1900,2800]);
  await assert.rejects(verify(partial,2800,true,signal),/CUT_SLOW/);
});
