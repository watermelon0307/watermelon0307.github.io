// Export with back-pressure rather than racing a wall clock. At most one
// two-second group is fed to WebCodecs before the video encoder is drained.
import {sizes,ticks,check} from './reel-model.mjs';
import {live,bounded} from './reel-media.mjs';
import {clips,unit} from './reel-mix.mjs';
import {maxOutput} from './reel-movie.mjs';
import {verify} from './reel-verify.mjs';
import {mux,group} from './reel-webm.mjs';

const audioConfig={codec:'opus',sampleRate:48000,numberOfChannels:1,bitrate:80000};
function videoConfig(doc){
  const [width,height]=sizes[doc.canvas];
  return {codec:'vp8',width,height,framerate:ticks,bitrate:2000000,latencyMode:'quality'};
}
export async function available(doc){
  try{
    if(!globalThis.VideoFrame||!globalThis.VideoEncoder)return false;
    if(!(await VideoEncoder.isConfigSupported(videoConfig(doc))).supported)return false;
    return !clips(doc).length||!!(globalThis.AudioData&&globalThis.AudioEncoder&&
      (await AudioEncoder.isConfigSupported(audioConfig)).supported);
  }catch{return false;}
}

// The mixer uses 24 kHz PCM. Use one 20 ms scratch packet to interpolate to
// Opus' 48 kHz clock, so its pre-skip and WebM's codec delay agree exactly.
function packet(pcm,i){
  const start=480*i,samples=new Float32Array(960);
  for(let j=0;j<480;j++){
    const at=start+j,b=pcm[at]??0,c=pcm[at+1]??0;
    samples[j*2]=b;
    const half=(9*(b+c)-(pcm[at-1]??0)-(pcm[at+2]??0))/16;
    samples[j*2+1]=Math.max(-1,Math.min(1,half));
  }
  return new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:960,
    numberOfChannels:1,timestamp:i*20000,data:samples});
}

export async function encoder(doc,pcm,signal){
  const config=videoConfig(doc),video=[],audio=[],step=1e6/ticks;
  check(await available(doc),'CUT_COMPACT');live(signal);
  let a,v,failure,opus,bytes=0,index=0;
  const failed=()=>{failure??='CUT_COMPACT';};
  const ensure=()=>{live(signal);check(!failure,failure);};
  function close(){
    for(const codec of [a,v])if(codec&&codec.state!=='closed')try{codec.close();}catch{}
    signal.removeEventListener('abort',close);
  }
  function save(out,span){
    return (chunk,meta)=>{
      if(signal.aborted||failure)return;
      // Chromium can round an Opus packet down by one microsecond.
      if(Math.abs(chunk.timestamp-out.length*span)>1||!chunk.byteLength){failed();return;}
      bytes+=chunk.byteLength;
      if(bytes>maxOutput){failure='CUT_OUTPUT';return;}
      if(out===audio&&!opus&&meta?.decoderConfig?.description)
        opus=new Uint8Array(meta.decoderConfig.description).slice();
      const data=new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      out.push({key:chunk.type==='key',data});
    };
  }
  try{
    v=new VideoEncoder({output:save(video,step),error:failed});
    v.configure(config);
    if(pcm){
      a=new AudioEncoder({output:save(audio,20000),error:failed});
      a.configure(audioConfig);
    }
    signal.addEventListener('abort',close,{once:true});
  }catch{close();check(false,'CUT_COMPACT');}
  async function drain(end=false){
    // Flushing Opus between groups inserts padding at each boundary.
    try{await bounded(Promise.all([v.flush(),end&&a?.flush()]),signal,'CUT_COMPACT',25000);}
    catch{ensure();check(false,'CUT_COMPACT');}
    ensure();
    check(video.length===index,'CUT_COMPACT');
  }
  function sound(i){
    const input=packet(pcm,i);
    try{a.encode(input);}finally{input.close();}
  }
  return {
    close,
    async write(canvas){
      ensure();
      // Limit outstanding raw frames even on browsers with a slow encoder.
      try{
        const frame=new VideoFrame(canvas,{timestamp:index*step,duration:step});
        try{v.encode(frame,{keyFrame:index%group===0});}finally{frame.close();}
        if(a)for(let i=index*unit/480;i<(index+1)*unit/480;i++)sound(i);
        index++;
        if(index%group===0||v.encodeQueueSize>=4)await drain();
      }catch{ensure();check(false,'CUT_COMPACT');}
    },
    async finish(){
      ensure();
      // Supply enough silence for the lookahead even on encoders that
      // skip automatic padding. Ignore an extra flush-only packet.
      const packets=index*unit/480;
      if(a)sound(packets);
      await drain(true);
      if(a&&audio.length===packets+2)audio.pop();
      if(a)check(audio.length===packets+1,'CUT_COMPACT');
      const file=mux(config.width,config.height,video,audio,opus);
      await verify(file,index*step/1000,!!pcm,signal);
      return file;
    }
  };
}
