import {fps,limit,dimensions,pack,rgb565} from './tape.mjs';
import {fault} from './session.mjs';

function check(signal){
  if(signal.aborted)throw fault('RETIRED');
}
function once(node,name,signal){
  check(signal);
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      node.removeEventListener('error',bad);
      node.removeEventListener(name,ok);
    };
    const abort=()=>{cleanup();reject(fault('RETIRED'));};
    const bad=()=>{cleanup();reject(fault('TAKE_FILE'));};
    const ok=()=>{cleanup();resolve();};
    const timer=setTimeout(bad,9000);
    signal.addEventListener('abort',abort,{once:true});
    node.addEventListener('error',bad,{once:true});
    node.addEventListener(name,ok,{once:true});
  });
}
function lens(video){
  const w=video.videoWidth,h=video.videoHeight;
  if(!w||!h||w*h>16777216)throw fault('TAKE_FILE');
  const shape=w>=h?'wide':'tall',[width,height]=dimensions(shape);
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  if(!c)throw fault('TAKE_FILE');
  return {shape,frame(){
    const w=video.videoWidth,h=video.videoHeight;
    if(!w||!h||video.readyState<2)throw fault('TAKE_FILE');
    const scale=Math.min(width/w,height/h);
    c.fillStyle='#131e2a';c.fillRect(0,0,width,height);
    c.drawImage(video,(width-w*scale)/2,(height-h*scale)/2,w*scale,h*scale);
    return rgb565(c.getImageData(0,0,width,height).data);
  }};
}

// Decode the user's local choice. Video file imports are silent by design.
// There is no remote preview URL, original filename or background transfer.
export async function importMedia(file,video,signal,onFrame){
  check(signal);
  if(!file?.size||file.size>12*1024*1024||
    !(video?/^video\/(?:webm|mp4|quicktime)$/:/^audio\/(?:wav|x-wav|wave|vnd\.wave|mpeg|mp4|x-m4a|ogg|webm|aac)$/).test(file.type))
    throw fault('TAKE_FILE');
  const url=URL.createObjectURL(file),el=document.createElement(video?'video':'audio');
  el.preload='auto';el.muted=true;el.playsInline=true;
  try{
    const ready=once(el,video?'loadeddata':'loadedmetadata',signal);
    el.src=url;
    await ready;check(signal);
    if(!Number.isFinite(el.duration)||el.duration>60||el.duration<0.5)throw fault('TAKE_FILE');
    if(video){
      const frames=Math.min(limit,Math.floor(el.duration*fps)),images=[],cam=lens(el);
      for(let i=0;i<frames;i++){
        if(i>0){
          const seek=once(el,'seeked',signal);
          el.currentTime=i/fps;
          await seek;check(signal);
        }
        images.push(cam.frame());onFrame(i+1,frames);
      }
      return pack(null,0,images,cam.shape);
    }
    const offline=new OfflineAudioContext(1,1,16000);
    const clip=await offline.decodeAudioData(await file.arrayBuffer());
    check(signal);
    if(!clip.numberOfChannels||clip.duration>60)throw fault('TAKE_FILE');
    const mono=new Float32Array(Math.min(clip.length,clip.sampleRate*6));
    for(let ch=0;ch<clip.numberOfChannels;ch++){
      const vals=clip.getChannelData(ch);
      for(let i=0;i<mono.length;i++)mono[i]+=vals[i]/clip.numberOfChannels;
    }
    return pack(mono,clip.sampleRate,[],'audio');
  }catch(e){throw e?.code==='RETIRED'?e:fault('TAKE_FILE');}
  finally{el.removeAttribute('src');el.load();URL.revokeObjectURL(url);}
}
const stop=stream=>stream?.getTracks().forEach(t=>t.stop());

// Start only from a trusted button. Aborting during the browser permission
// sheet retires the request and stops even a stream granted much later.
export function record({sound,video,preview,signal,progress}){
  check(signal);
  if(!navigator.mediaDevices?.getUserMedia||!sound&&!video)throw fault('TAKE_DEVICE');
  let ctx;
  try{ctx=sound?new AudioContext({latencyHint:'interactive'}):null;}
  catch{throw fault('TAKE_DEVICE');}
  if(sound&&!ctx.audioWorklet){ctx.close().catch(()=>{});throw fault('TAKE_DEVICE');}
  const pcm=[],images=[];
  let stream,source,node,sampler,finished=false,recording=false,timer,cutoff,resolve,reject;
  const done=new Promise((ok,fail)=>{resolve=ok;reject=fail;});
  function finish(error){
    if(finished)return;
    finished=true;
    clearTimeout(cutoff);clearInterval(timer);
    signal.removeEventListener('abort',abort);
    stop(stream);
    if(preview){preview.pause();preview.srcObject=null;}
    if(node){node.port.onmessage=null;node.port.close();node.disconnect();}
    source?.disconnect();
    if(ctx)ctx.close().catch(()=>{});
    if(error){reject(error);return;}
    try{
      const joined=sound?new Float32Array(pcm.length*1024):null;
      if(joined)pcm.forEach((chunk,i)=>joined.set(chunk,i*1024));
      resolve(pack(joined,ctx?.sampleRate,images,sampler?.shape||'audio'));
    }catch(e){reject(e);}
  }
  const abort=()=>finish(fault('RETIRED'));
  signal.addEventListener('abort',abort,{once:true});
  cutoff=setTimeout(()=>finish(fault('TAKE_DEVICE')),30000);
  (async()=>{
    try{
      const live=navigator.mediaDevices.getUserMedia({
        audio:sound?{channelCount:1,echoCancellation:true}:false,
        video:video?{width:{ideal:640},height:{ideal:360},frameRate:{ideal:16,max:30}}:false
      }).then(media=>{
        if(finished||signal.aborted){stop(media);throw fault('RETIRED');}
        stream=media;
        for(const track of stream.getTracks())track.onended=()=>finish(fault('TAKE_DEVICE'));
        if((sound&&!stream.getAudioTracks().length)||(video&&!stream.getVideoTracks().length))
          throw fault('TAKE_DEVICE');
      });
      await Promise.all([live,ctx?.resume(),ctx?.audioWorklet.addModule(new URL('./take-mic.mjs',import.meta.url))]);
      if(finished)return;
      if(video){
        preview.muted=true;preview.playsInline=true;preview.srcObject=stream;
        await preview.play();
        if(finished)return;
        if(preview.readyState<2)await once(preview,'loadeddata',signal);
        if(finished)return;
        sampler=lens(preview);
      }
      if(sound){
        source=ctx.createMediaStreamSource(stream);
        node=new AudioWorkletNode(ctx,'warmth-take-mic',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
        node.port.onmessage=e=>{if(!finished)pcm.push(e.data);};
        source.connect(node);node.connect(ctx.destination);
      }
      clearTimeout(cutoff);
      recording=true;
      const start=performance.now();
      let last=-1;
      function sample(){
        if(finished)return;
        try{
          const frame=Math.floor((performance.now()-start)*fps/1000);
          if(frame>=limit){finish();return;}
          if(frame<=last)return;
          if(frame>last+1)throw fault('TAKE_DEVICE');
          last=frame;
          if(video)images.push(sampler.frame());
          progress(frame);
        }catch{finish(fault('TAKE_DEVICE'));}
      }
      timer=setInterval(sample,24);
      cutoff=setTimeout(()=>finish(),6100);
      sample();
    }catch(e){finish(e?.code==='RETIRED'?e:fault('TAKE_DEVICE'));}
  })();
  return {done,finish:()=>finish(recording?null:fault('RETIRED'))};
}
