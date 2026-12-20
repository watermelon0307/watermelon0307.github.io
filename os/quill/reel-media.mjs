// Local file decoders only. Reject playlist/text input before creating an
// object URL. A clip is content-addressed and never carries the filename.
import {check,maxFile,limit,ticks,source} from './reel-model.mjs';

export function live(signal){check(!signal.aborted,'CUT_SCOPE');}
const error=name=>new Error(name);
export async function bounded(job,signal,code='CUT_MEDIA',ms=12000){
  live(signal);
  let timeout,reject;
  const fail=new Promise((_,no)=>{reject=no;});
  const abort=()=>reject(error('CUT_SCOPE'));
  timeout=setTimeout(()=>reject(error(code)),ms);
  signal.addEventListener('abort',abort,{once:true});
  try{return await Promise.race([job,fail]);}
  finally{clearTimeout(timeout);signal.removeEventListener('abort',abort);}
}
export function mime(bytes,kind){
  const match=(n,val)=>Array.from(val).every((c,i)=>bytes[n+i]===c.charCodeAt(0));
  if(kind==='photo'){
    if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
    if(match(0,'\x89PNG\r\n\x1a\n'))return 'image/png';
    if(match(0,'RIFF')&&match(8,'WEBP'))return 'image/webp';
  }else if(kind==='video'||kind==='audio'){
    if(match(0,'\x1a\x45\xdf\xa3'))return kind+'/webm';
    if(match(4,'ftyp')&&!['heic','heix','mif1','avif','avis'].some(v=>match(8,v)))
      return kind==='video'&&match(8,'qt  ')?'video/quicktime':kind+'/mp4';
    if(kind==='audio'){
      if(match(0,'RIFF')&&match(8,'WAVE'))return 'audio/wav';
      if(match(0,'OggS'))return 'audio/ogg';
      if(match(0,'ID3')||bytes[0]===255&&(bytes[1]&224)===224)return 'audio/mpeg';
    }
  }
  return '';
}
export async function digest(file,signal){
  const buffer=await bounded(file.arrayBuffer(),signal);
  live(signal);
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
  live(signal);
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}
async function wait(el,name,start,signal){
  let pass,fail;
  const job=new Promise((yes,no)=>{
    pass=()=>yes();fail=()=>no(error('CUT_MEDIA'));
    el.addEventListener(name,pass,{once:true});el.addEventListener('error',fail,{once:true});
  });
  try{
    live(signal);start();
    await bounded(job,signal);live(signal);
  }finally{
    el.removeEventListener(name,pass);el.removeEventListener('error',fail);
  }
}
export async function seek(el,seconds,signal){
  live(signal);
  if(el.readyState>=2&&!el.seeking&&Math.abs(el.currentTime-seconds)<.001)return;
  // WebKit can report "seeked" while drawImage still reads the old
  // frame, including the leading frame of a trimmed clip. Subscribe before
  // seeking and reject stale presentation times. Cancel even on decode error.
  let id,awaiting=false;
  const started=el.currentTime;
  const video=el.tagName==='VIDEO';
  const observe=video&&typeof el.requestVideoFrameCallback==='function';
  const presented=observe&&new Promise(resolve=>{
    const accept=(_,info)=>{
      if(!awaiting)return;
      if(Number.isFinite(info.mediaTime)&&Math.abs(info.mediaTime-seconds)<.099&&
          (seconds===0||info.mediaTime!==started)){
        resolve();
      }else id=el.requestVideoFrameCallback(accept);
    };
    awaiting=true;id=el.requestVideoFrameCallback(accept);
  });
  try{
    await wait(el,'seeked',()=>{el.currentTime=seconds;},signal);
    if(observe)await bounded(presented,signal,'CUT_MEDIA',3000);
    else if(video)await bounded(new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))),signal);
    live(signal);
    check(el.readyState>=2&&Math.abs(el.currentTime-seconds)<.13,'CUT_MEDIA');
  }finally{
    awaiting=false;
    if(id!=null)el.cancelVideoFrameCallback?.(id);
  }
}
export async function openMedia(file,kind,signal){
  live(signal);
  const type=mime(new Uint8Array(await file.slice(0,32).arrayBuffer()),kind);
  check(type,'CUT_MEDIA');live(signal);
  const still=kind==='photo';
  const url=URL.createObjectURL(file.slice(0,file.size,type));
  const el=still?new Image():document.createElement(kind==='audio'?'audio':'video');
  let closed=false;
  function close(){
    if(closed)return;
    closed=true;signal.removeEventListener('abort',close);
    if(!still)el.pause();
    el.removeAttribute('src');
    el.remove();
    if(!still)el.load();
    URL.revokeObjectURL(url);
  }
  signal.addEventListener('abort',close,{once:true});
  try{
    if(!still){
      el.muted=true;el.playsInline=true;el.preload='auto';
      el.disableRemotePlayback=true;
      if(kind==='video'){
        // WebKit does not always expose decoded frames for detached
        // elements. Keep a non-interactive, silent decoder in the document.
        el.setAttribute('aria-hidden','true');el.tabIndex=-1;
        el.style.cssText='position:fixed;left:0;top:0;opacity:0;width:1px;height:1px;pointer-events:none';
        document.body.append(el);
      }
    }
    await wait(el,still?'load':'loadeddata',()=>{el.src=url;},signal);
    if(!still&&el.duration===Infinity){
      // A browser-produced WebM may only expose its length after a seek.
      await wait(el,'seeked',()=>{el.currentTime=1e7;},signal);
      await seek(el,0,signal);
    }
    const frames=still?limit:Math.floor(el.duration*ticks+1e-5);
    check(Number.isSafeInteger(frames)&&frames>=3&&frames<=limit,'CUT_DURATION');
    const width=still?el.naturalWidth:el.videoWidth,height=still?el.naturalHeight:el.videoHeight;
    if(kind!=='audio')check(width>0&&height>0&&width*height<=(still?24000000:8847360),'CUT_DIM');
    return {el,frames,width,height,type,close};
  }catch(e){close();throw e;}
}
export async function inspect(file,kind,signal,expected=null){
  live(signal);
  check(file instanceof Blob&&file.size>0&&file.size<=(kind==='photo'?12*1024*1024:maxFile),'CUT_SIZE');
  if(expected)check(file.size===expected.bytes&&expected.kind===kind,'CUT_MATCH');
  const hash=await digest(file,signal);
  if(expected)check(hash===expected.hash,'CUT_MATCH');
  const opened=await openMedia(file,kind,signal);
  try{
    if(expected)check(opened.frames>=expected.ticks,'CUT_DURATION');
    const media=source({kind,hash,bytes:file.size,ticks:expected?.ticks??opened.frames});
    return {media,file:file.slice(0,file.size,opened.type)};
  }finally{opened.close();}
}

// A short-lived decoder for a bounded operation. Each distinct original
// must match the stored content id before any frames or audio can be used.
export function reader(store,row,signal){
  const seen=new Set();
  return async media=>{
    live(signal);
    const file=await store.read(row,media,signal);
    live(signal);
    if(!seen.has(media.hash)){
      check(await digest(file,signal)===media.hash,'CUT_MATCH');
      seen.add(media.hash);
    }
    return file;
  };
}
