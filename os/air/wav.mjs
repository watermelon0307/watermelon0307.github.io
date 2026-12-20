import {trackNames,bar,scheduleNote,lengthMs} from './music.mjs';

export const gain=2.5;
const check=signal=>{if(signal?.aborted)throw new DOMException('cancelled','AbortError');};

// The album and full-episode writer share one PCM encoder. Compute byte
// offsets from the cumulative clock, including silent caption intervals.
export function wavFormat(compact=false){
  const rate=compact?24000:44100,channels=compact?1:2,stride=2*channels;
  const bytes=ms=>Math.round(ms*rate/1000)*stride;
  function header(ms){
    const size=bytes(ms);
    if(!Number.isSafeInteger(size)||size<=0||size>0xffffffff-36)throw Error('duration');
    const out=new DataView(new ArrayBuffer(44));
    const tag=(i,s)=>{for(let n=0;n<s.length;n++)out.setUint8(i+n,s.charCodeAt(n));};
    const u32=(i,v)=>out.setUint32(i,v,true),u16=(i,v)=>out.setUint16(i,v,true);
    tag(0,'RIFF');u32(4,36+size);tag(8,'WAVE');tag(12,'fmt ');u32(16,16);
    u16(20,1);u16(22,channels);u32(24,rate);u32(28,rate*stride);u16(32,stride);u16(34,16);
    tag(36,'data');u32(40,size);
    return out.buffer;
  }
  return {rate,channels,stride,bytes,header};
}

// Render one selected title on demand. No audio blobs go into storage or sync.
// Browser audio rendering cannot be aborted once the engine has started.
// Bound work to one active OfflineAudioContext, even across quick retries.
let rendering=Promise.resolve();
export function makeWav(track,options){
  const job=rendering.then(()=>renderTrack(track,options));
  rendering=job.then(()=>{},()=>{});
  return job;
}
async function renderTrack(track,{compact=false,signal}={}){
  if(!Object.hasOwn(trackNames,track))throw Error('track');
  const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
  if(!Offline)throw Error('offline audio');
  check(signal);
  const {rate,channels,stride,header}=wavFormat(compact),length=rate*(lengthMs/1000);
  const ctx=new Offline(channels,length,rate);
  for(let n=0;n<16;n++)for(const event of bar(track,n))
    scheduleNote(ctx,ctx.destination,event,event.at,Math.min(lengthMs/1000,event.at+event.hold));
  const decoded=await ctx.startRendering();
  check(signal);
  const wav=new ArrayBuffer(length*stride), out=new DataView(wav);
  for(let n=0;n<channels;n++){
    const samples=decoded.getChannelData(n);
    for(let i=0;i<length;i++)out.setInt16(stride*i+2*n,Math.round(32767*Math.max(-1,Math.min(1,samples[i]*gain))),true);
  }
  return new Blob([header(lengthMs),wav],{type:'audio/wav'});
}

// All 48 s cues use the same encoder as the album download. Concatenate
// immutable PCM slices, not multiple RIFF headers. Repeated tracks and
// silence reference existing blobs, avoiding an episode-sized PCM array.
export async function renderWav(item,{compact=true,signal,progress=()=>{}}={}){
  if(!Array.isArray(item?.chapters)||item.chapters.length>12||!item.chapters.some(c=>c.score))
    throw Error('no score');
  let cursor=0;
  for(const part of item.chapters){
    if(part.from!==cursor||!Number.isInteger(part.to)||part.to<=cursor||
      (part.score?part.to-cursor!==lengthMs:part.to-cursor>320*230))throw Error('duration');
    cursor=part.to;
  }
  if(cursor!==item.total)throw Error('duration');
  check(signal);
  const {bytes,header}=wavFormat(compact);
  const output=[header(item.total)],cache=new Map();
  const empty=new Blob([new Uint8Array(bytes(1000))]);
  for(const {i,from,to,score} of item.chapters){
    check(signal);
    progress(i+1,item.chapters.length,score);
    if(score){
      if(!cache.has(score)){
        const file=await makeWav(score,{compact,signal});
        check(signal);
        if(file.size!==44+bytes(lengthMs))throw Error('incomplete');
        cache.set(score,file.slice(44));
      }
      output.push(cache.get(score));
    }else{
      let left=bytes(to)-bytes(from);
      while(left>=empty.size){output.push(empty);left-=empty.size;}
      if(left)output.push(empty.slice(0,left));
    }
    // Let the browser paint and deliver cancellation between tracks.
    await new Promise(done=>setTimeout(done,0));
  }
  check(signal);
  const file=new Blob(output,{type:'audio/wav'});
  if(file.size!==44+bytes(item.total))throw Error('length');
  return file;
}
