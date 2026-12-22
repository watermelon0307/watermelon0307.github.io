import {duration,locate,scenes,ticks,check} from './reel-model.mjs';
import {openMedia,seek,bounded,reader,live} from './reel-media.mjs';
import {draw,prepare} from './reel-paint.mjs';
import {clips,mix,rate} from './reel-mix.mjs';

function encoding(audio){
  if(!globalThis.HTMLCanvasElement?.prototype.captureStream||!globalThis.MediaRecorder?.isTypeSupported)return '';
  const choices=audio?['video/webm;codecs=vp8,opus','video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/webm','video/mp4']:
    ['video/webm;codecs=vp8','video/mp4;codecs=avc1.42E01F','video/webm','video/mp4'];
  return choices.find(v=>MediaRecorder.isTypeSupported(v))||'';
}
export const supported=doc=>!!encoding(clips(doc).length>0);
async function load(scene,position,read,signal){
  const {media}=scene.clip;
  if(!media||media.kind==='audio')return null;
  const file=await read(media);
  const view=await openMedia(file,media.kind,signal);
  try{
    check(view.frames>=scene.clip.to,'CUT_DURATION');
    if(media.kind==='video')await seek(view.el,position/ticks,signal);
    return view;
  }catch(e){view.close();throw e;}
}
export async function poster(canvas,store,row,position,signal){
  const read=reader(store,row,signal);
  const scene=locate(scenes(row.doc),position);
  const view=await load(scene,scene.position,read,signal);
  try{
    live(signal);
    draw(prepare(canvas,row.doc),row.doc,scene,view,position);
  }finally{view?.close();}
}
// A playhead may move faster than a browser can decode frames. Keep just
// the latest position and one decoder per visible editor. Cancelling and
// reloading while a WebKit decoder is still opening can stall its media
// thread. No stale seek can draw over a newer one.
export function monitor(canvas,store,row,onError){
  const controller=new AbortController(),{signal}=controller;
  const read=reader(store,row,signal),plan=scenes(row.doc);
  let running=false,pending=null,view=null,source=null,idle;
  function release(){
    clearTimeout(idle);
    view?.close();view=null;source=null;
  }
  async function run(){
    if(running||signal.aborted)return;
    running=true;
    try{
      while(pending!==null&&!signal.aborted){
        const at=pending;pending=null;
        try{
          const scene=locate(plan,at),media=scene.clip.media;
          const key=media&&media.kind!=='audio'?media.hash:null;
          if(key!==source){
            release();
            view=await load(scene,scene.position,read,signal);source=key;
          }else if(media?.kind==='video')await seek(view.el,scene.position/ticks,signal);
          live(signal);
          if(pending===null)draw(prepare(canvas,row.doc),row.doc,scene,view,at);
        }catch(error){
          release();
          if(!signal.aborted&&pending===null)onError(error);
        }
      }
    }finally{
      running=false;
      if(view&&!signal.aborted)idle=setTimeout(release,8000);
    }
  }
  return {
    show(position){
      if(signal.aborted)return;
      clearTimeout(idle);pending=position;void run();
    },
    abort(){
      pending=null;controller.abort();release();
    }
  };
}
function record(canvas,audio,signal) {
  const mimeType=encoding(!!audio);
  check(mimeType,'CUT_RECORDER');
  const manual=typeof globalThis.CanvasCaptureMediaStreamTrack?.prototype.requestFrame==='function';
  const stream=canvas.captureStream(manual?0:30);
  let movie,resolve,reject,failed,bytes=0;
  const parts=[];
  const result=new Promise((yes,no)=>{resolve=yes;reject=no;});
  result.catch(()=>{});
  function close(){
    signal.removeEventListener('abort',close);
    if(movie&&movie.state!=='inactive')try{movie.stop();}catch{}
    stream.getTracks().forEach(track=>track.stop());
  }
  function fail(code){
    failed=new Error(code);
    reject(failed);close();
  }
  try{
    if(audio)for(const track of audio.stream.getAudioTracks())stream.addTrack(track);
    movie=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:3200000,audioBitsPerSecond:96000});
    movie.onerror=()=>fail('CUT_RECORDER');
    movie.ondataavailable=e=>{
      if(signal.aborted||failed||!e.data?.size)return;
      bytes+=e.data.size;
      if(bytes>144*1024*1024){fail('CUT_OUTPUT');return;}
      parts.push(e.data);
    };
    movie.onstop=()=>{
      if(failed||signal.aborted||bytes<128)return reject(new Error('CUT_RECORDER'));
      resolve(new Blob(parts,{type:mimeType.split(';')[0]}));
    };
    signal.addEventListener('abort',close,{once:true});
    movie.start(1000);
  }catch{
    close();check(false,'CUT_RECORDER');
  }
  return {
    close,
    frame(){if(manual)stream.getVideoTracks()[0].requestFrame();},
    check(){if(failed)throw failed;check(movie.state==='recording','CUT_RECORDER');},
    async finish(){movie.stop();return bounded(result,signal,'CUT_RECORDER',9000);}
  };
}
function nextFrame(signal){
  live(signal);
  return new Promise((resolve,reject)=>{
    const cancel=()=>{
      cancelAnimationFrame(id);
      reject(new Error('CUT_SCOPE'));
    };
    const id=requestAnimationFrame(()=>{
      signal.removeEventListener('abort',cancel);
      resolve();
    });
    signal.addEventListener('abort',cancel,{once:true});
  });
}
function clock(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  check(Audio,'CUT_SOUND');
  return new Audio({latencyHint:'playback'});
}

// Only the current and the next visual source can be active. The router
// cancels the signal when hidden, closed or switching accounts. No live
// device capture is needed, including during export.
export async function play(canvas,store,row,start,exporting,signal,emit){
  live(signal);
  const doc=row.doc,plan=scenes(doc),end=duration(doc);
  const scene=locate(plan,start);
  const c=prepare(canvas,doc);
  const local=new AbortController();
  const stop=()=>local.abort();
  signal.addEventListener('abort',stop,{once:true});
  const read=reader(store,row,local.signal);
  let current,pending,index=scene.i,ctx,out,source,capture;
  const queue=()=>{
    const next=plan[index+1];
    pending=next?load(next,next.clip.from,read,local.signal).then(view=>({view}),error=>({error})):null;
  };
  const animate=async(view,item)=>{
    if(item.clip.media?.kind!=='video')return;
    // Video audio is always muted. Only trimmed, explicitly chosen PCM
    // goes to the monitor or recorder.
    view.el.muted=true;
    await bounded(view.el.play(),signal,'CUT_MEDIA',3500);
  };
  try{
    if(clips(doc).length){
      ctx=clock();
      await bounded(ctx.resume(),signal,'CUT_SOUND',3500);
    }
    await store.confirm(row,signal);
    const pcm=await mix(doc,read,signal,(n,count)=>emit('mix',n,count));
    if(ctx){
      const buffer=ctx.createBuffer(1,pcm.length,rate);buffer.copyToChannel(pcm,0);
      source=ctx.createBufferSource();source.buffer=buffer;
      if(exporting)out=ctx.createMediaStreamDestination();
      source.connect(out||ctx.destination);
    }
    current=await load(scene,scene.position,read,local.signal);
    live(signal);queue();
    const cache={};
    draw(c,doc,scene,current,start,cache);
    const now=()=>ctx?ctx.currentTime:performance.now()/1000;
    await animate(current,scene);
    live(signal);
    if(exporting)capture=record(canvas,out,signal);
    const zero=now();
    source?.start(0,start/ticks);
    let last=start,painted=-1,slow=0;
    for(;;){
      live(signal);capture?.check();
      check(!ctx||ctx.state==='running','CUT_SOUND');
      const at=start+Math.max(0,now()-zero)*ticks;
      check(!exporting||at-last<5,'CUT_SLOW');
      if(at>=end)break;
      if(at>=plan[index].stop){
        const next=await pending;
        live(signal);
        if(next.error)throw next.error;
        current?.close();current=next.view;index++;
        queue();await animate(current,plan[index]);
        continue;
      }
      // A 120 Hz display must not quadruple work for a 30 fps recorder.
      if(exporting&&at-last>.8)slow=at+2*ticks;
      const frame=Math.floor((at-start)*30/ticks);
      if(frame===painted||(painted>=0&&slow>at&&frame===painted+1&&at>plan[index].start+.34&&at<plan[index].stop-.33)){
        await nextFrame(signal);
        continue;
      }
      painted=frame;
      const item=plan[index],video=item.clip.media?.kind==='video'&&current.el;
      if(video){
        const expected=(item.clip.from+at-item.start)/ticks;
        if(Math.abs(video.currentTime-expected)>.23&&expected+.05<item.clip.to/ticks)
          await seek(video,expected,signal);
        // Never draw a decoded frame from beyond the requested cut.
        if(!video.seeking&&video.readyState>=2&&video.currentTime>=item.clip.from/ticks-.005&&
            video.currentTime<item.clip.to/ticks)draw(c,doc,item,current,at,cache);
      }else draw(c,doc,item,current,at,cache);
      capture?.frame();
      if(Math.floor(at)!==Math.floor(last)||last===start)emit('run',Math.floor(at),end);
      last=at;
      await nextFrame(signal);
    }
    current?.el?.pause?.();
    const file=capture?await capture.finish():null;
    if(file){
      if(file.type==='video/webm'){
        const {verify}=await import('./reel-verify.mjs');
        await verify(file,(end-start)*1000/ticks,!!pcm,signal);
      }
      await store.confirm(row,signal);
      live(signal);
    }
    return file;
  }finally{
    signal.removeEventListener('abort',stop);
    stop();capture?.close();
    try{source?.stop();}catch{}
    try{source?.disconnect();}catch{}
    out?.stream?.getTracks().forEach(track=>track.stop());
    await ctx?.close().catch(()=>{});
  }
}

// Deterministic alternative to live recording. Decode only the selected
// frame. There is never a stream, microphone or real-time clock involved.
export async function render(store,row,signal,emit,compact=false){
  const {movie,maxOutput}=await import('./reel-movie.mjs');
  live(signal);await store.confirm(row,signal);
  const {doc}=row,read=reader(store,row,signal);
  const pcm=await mix(doc,read,signal,(n,count)=>emit('mix',n,count));
  const frames=[],end=duration(doc),cache={};
  check(end>0,'CUT_TRIM');
  const canvas=document.createElement('canvas');
  [canvas.width,canvas.height]=doc.canvas==='tall'?[540,960]:doc.canvas==='square'?[720,720]:[960,540];
  if(compact)prepare(canvas,doc);
  const c=canvas.getContext('2d',{alpha:false});
  check(c,'CUT_MEDIA');
  let bytes=pcm?pcm.length*2:0;
  const writer=compact?await (await import('./reel-compact.mjs')).encoder(doc,pcm,signal):null;
  try{
    for(const item of scenes(doc)){
      const frame=await load(item,item.clip.from,read,signal);
      try{
        for(let at=item.start;at<item.stop;at++){
          live(signal);
          if(item.clip.media?.kind==='video'){
            const time=(item.clip.from+at-item.start)/ticks;
            await seek(frame.el,time,signal);
            check(frame.el.currentTime>=item.clip.from/ticks-.005&&frame.el.currentTime<item.clip.to/ticks,'CUT_MEDIA');
          }
          draw(c,doc,item,frame,at,cache);
          if(writer)await writer.write(canvas);
          else{
            const jpeg=await bounded(new Promise(yes=>canvas.toBlob(yes,'image/jpeg',.84)),signal,'CUT_OUTPUT');
            check(jpeg&&jpeg.type==='image/jpeg'&&jpeg.size>100,'CUT_OUTPUT');
            live(signal);
            frames.push(jpeg);bytes+=jpeg.size;
            check(bytes<=maxOutput,'CUT_OUTPUT');
          }
          emit('frame',at+1,end);
        }
      }finally{frame?.close();}
    }
    await store.confirm(row,signal);
    live(signal);
    return writer?await writer.finish():movie(canvas.width,canvas.height,frames,pcm);
  }finally{writer?.close();}
}
