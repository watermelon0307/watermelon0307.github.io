// Run the shipped worklet and the converter on deterministic sample data.
// No audio devices, stored recordings, API calls or audio files.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const src=await readFile(new URL('../../yw-stt.js',import.meta.url),'utf8');
const worklet=src.match(/var CAP_SRC = \`([\s\S]+?)\`;/)[1];
const converter=src.slice(src.indexOf('  function resampler('),src.indexOf('  function wavBlob('));

// Independent reference: low-pass in one pass, interpolate in a second.
// Keep the same arithmetic order at integral and fractional sample rates.
function reference(input,hz){
  const w0=2*Math.PI*Math.min(7000,hz*.45)/hz,c=Math.cos(w0),a=Math.sin(w0)/(2*.7071);
  const b=(1-c)/2/(1+a), b1=(1-c)/(1+a), a1=-2*c/(1+a), a2=(1-a)/(1+a);
  let z1=0,z2=0,pos=0,prior=0;
  const samples=Array.from(input,x=>{
    const y=b*x+z1;
    z1=b1*x-a1*y+z2;z2=b*x-a2*y;
    return y;
  });
  const out=[];
  for(const y of samples){
    while(pos<=1){
      const v=prior+(y-prior)*pos;
      out.push(v<=-1?-32768:v>=1?32767:Math.round(32767*v)||0);
      pos+=hz/16000;
    }
    pos--;prior=y;
  }
  return out;
}

for(const sampleRate of [8000,11025,16000,22050,32000,44100,48000,96000]){
  const pcm=[], chunks=[];
  let allocated=0, Proc;
  const convert=runInNewContext(converter+'\nresampler',{
    FR:320,Int16Array:class extends Int16Array{constructor(n){super(n);allocated++;}}
  });
  const feed=convert(sampleRate,fr=>{pcm.push(fr);return true;});
  const port={postMessage:buf=>{chunks.push(buf);feed(buf);}};
  runInNewContext(worklet,{
    sampleRate,AudioWorkletProcessor:class{constructor(){this.port=port;}},
    registerProcessor(name,p){assert.equal(name,'yw-cap');Proc=p;}
  });
  const worker=new Proc(),block=Math.round(sampleRate/50);
  const input=Float32Array.from({length:120*block},(_,i)=>((i*191)%2047-1023)/950);
  for(let i=0;i<input.length;i+=128){
    assert.equal(worker.process([[input.subarray(i,i+128)]]),true);
  }
  assert.equal(chunks.length,120);
  assert.ok(chunks.every(b=>b.length===block));
  assert.equal(new Set(chunks.map(c=>c.buffer)).size,chunks.length);
  assert.equal(allocated,pcm.length+1);
  const expected=reference(input,sampleRate);
  assert.equal(pcm.length,Math.floor(expected.length/320));
  assert.deepEqual(pcm.flatMap(b=>Array.from(b)),expected.slice(0,pcm.length*320));
  // A disconnected port never feeds its previously queued samples.
  port.onmessage({data:'stop'});
  assert.equal(worker.process([[input]]),false);
  assert.equal(chunks.length,120);
  let accepted=0;
  convert(sampleRate,()=>{accepted++;return false;})(input);
  assert.equal(accepted,1);
}
console.log('✓ 8 sample rates, exact VAD frames across 128-sample buffers and mid-packet cancellation');
