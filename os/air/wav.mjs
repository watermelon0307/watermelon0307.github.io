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
export async function makeWav(track,options){
  const compact=!!options?.compact;
  const pcm=await makePcm(track,options);
  check(options?.signal);
  return new Blob([wavFormat(compact).header(lengthMs),pcm],{type:'audio/wav'});
}

// The mixdown needs the boundary samples before writing its single WAV
// header. Serialize all renders through the same queue on this page.
export function makePcm(track,options){
  const job=rendering.then(()=>renderTrack(track,options));
  rendering=job.then(()=>{},()=>{});
  return job;
}
async function renderTrack(track,{compact=false,signal}={}){
  if(!Object.hasOwn(trackNames,track))throw Error('track');
  const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
  if(!Offline)throw Error('offline audio');
  check(signal);
  const {rate,channels,stride}=wavFormat(compact),length=rate*(lengthMs/1000);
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
  return wav;
}

// All 48 s cues use the same encoder as the album download. Concatenate
// immutable PCM slices, not multiple RIFF headers. Repeated tracks and
// silence reference existing blobs, avoiding an episode-sized PCM array.
export async function renderWav(item,{compact=true,signal,progress=()=>{},captionBed=false}={}){
  if(!Array.isArray(item?.chapters)||!item.chapters.length||item.chapters.length>12||(!captionBed&&!item.chapters.some(c=>c.score)))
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

// Preview the exact PCM file. Read at most two seconds per block instead
// of handing a long Blob to a native media element or decoding it all at once.
export function listen(q,item,file,compact,visible,failed,{cue,authorize}={}){
  const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
  const {rate,channels,stride}=wavFormat(compact);
  const frames=(file.size-44)/stride;
  const seek=q('[data-seek]'),clock=q('[data-clock]'),caption=q('[data-subtitle]');
  const toggle=q('[data-record=preview]');
  const entry=Number.isSafeInteger(cue)&&cue>0&&cue<item.total?Math.round(cue*rate/1000):0;
  let at=entry,job=null,restart=false,dead=false;
  function paint(){
    const ms=Math.floor(1000*at/rate);
    const stamp=time(ms)+' / '+time(item.total);
    seek.value=String(ms);
    if(clock.textContent!==stamp){clock.textContent=stamp;seek.setAttribute('aria-valuetext',stamp);}
    const part=item.chapters.find(c=>ms>=c.from&&ms<c.to);
    const line=part?.text||trackNames[part?.score]||'';
    if(caption.textContent!==line)caption.textContent=line;
    const label=job?'暫停試聽':at===frames?'再聽一次':
      cue!=null&&at===entry?'試聽本段':at?'繼續試聽':'試聽音檔';
    if(toggle.textContent!==label)toggle.textContent=label;
  }
  function stop(){
    const prev=job;
    job=null;
    if(prev){
      clearInterval(prev.tick);
      clearTimeout(prev.startup);
      prev.ctx.close().catch(()=>{});
    }
    paint();
  }
  function reject(j){
    if(job!==j)return;
    stop();
    if(!dead&&visible())failed();
  }
  async function fill(j){
    if(j.reading||j.cursor>=frames)return;
    j.reading=true;
    const ctx=j.ctx;
    try{
      while(job===j&&j.cursor<frames&&(j.origin===null||j.origin+j.cursor/rate<ctx.currentTime+1.1)){
        const n=Math.min(2*rate,frames-j.cursor),start=44+stride*j.cursor;
        const raw=await file.slice(start,start+n*stride).arrayBuffer();
        if(job!==j)return;
        if(!visible()||raw.byteLength!==n*stride)throw Error('read');
        const pcm=new DataView(raw),chunk=ctx.createBuffer(channels,n,rate);
        for(let ch=0;ch<channels;ch++){
          const data=chunk.getChannelData(ch);
          for(let i=0;i<n;i++)data[i]=pcm.getInt16(i*stride+ch*2,true)/32768;
        }
        const source=ctx.createBufferSource();
        source.buffer=chunk;
        source.connect(ctx.destination);
        const earliest=ctx.currentTime+.035;
        if(j.origin===null||j.origin+j.cursor/rate<earliest)
          j.origin=earliest-j.cursor/rate;
        source.start(j.origin+j.cursor/rate);
        j.cursor+=n;
        clearTimeout(j.startup);
      }
    }catch{reject(j);}
    finally{j.reading=false;}
  }
  function tick(j){
    if(job!==j)return;
    if(!visible()||j.ctx.state!=='running'){reject(j);return;}
    if(j.origin!==null)at=Math.min(j.cursor,Math.max(at,Math.floor((j.ctx.currentTime-j.origin)*rate)));
    if(at>=frames){stop();return;}
    paint();fill(j);
  }
  async function play(){
    if(job||dead||!visible())return;
    if(at===frames)at=entry;
    let j;
    try{
      const ctx=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
      j=job={ctx,cursor:at,origin:null,reading:false};
      j.startup=setTimeout(()=>reject(j),7000);
      paint();
      await ctx.resume();
      if(job!==j)return;
      if(authorize){
        const allowed=await authorize(()=>job===j&&visible()&&!dead);
        if(job!==j)return;
        if(!allowed){stop();return;}
      }
      if(ctx.state!=='running'||!visible()){reject(j);return;}
      j.tick=setInterval(()=>tick(j),125);
      tick(j);
    }catch{if(j)reject(j);else failed();}
  }
  seek.oninput=()=>{
    const ms=Number(seek.value);
    if(job){restart=true;stop();}
    at=Math.max(0,Math.min(frames,Math.round(ms*rate/1000)));
    paint();
  };
  seek.onchange=()=>{
    if(restart&&at<frames)play();
    restart=false;
  };
  paint();
  return {
    cue(){restart=false;if(job)stop();at=entry;paint();},
    toggle(){restart=false;if(job)stop();else play();},
    pause(){restart=false;if(job)stop();},
    destroy(){dead=true;stop();seek.oninput=seek.onchange=null;caption.textContent='';}
  };
}
