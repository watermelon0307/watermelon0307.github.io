import {dimensions,rate,audio,unpack,fps,seconds} from './tape.mjs';
import {t} from './strings.mjs';
import {fault} from './session.mjs';

export function transport(root,clip,onFrame){
  const canvas=root.querySelector('canvas'),clock=root.querySelector('output');
  const range=root.querySelector('[type=range]'),button=root.querySelector('[data-take=play]');
  const sound=audio(clip),video=clip.shape!=='audio';
  const [width,height]=video?dimensions(clip.shape):[640,148];
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d',{alpha:false});
  if(!c)throw fault('TAKE_DEVICE');
  const image=video?c.createImageData(width,height):null;
  const bars=[];
  if(!video)for(let i=0;i<80;i++){
    const start=Math.floor(i*sound.length/80),end=Math.floor((i+1)*sound.length/80);
    let peak=0;
    for(let j=start;j<end;j++)peak=Math.max(peak,Math.abs(sound[j]));
    bars.push(peak);
  }
  let offset=0,frame=0,ended=false,raf=null,audioNode=null,ctx=null,retired=false,seq=0;
  function paint(i){
    if(retired)return;
    frame=Math.max(0,Math.min(clip.frames-1,i));
    if(video){
      unpack(clip,frame,image.data);c.putImageData(image,0,0);
    }else{
      c.fillStyle='#153f40';c.fillRect(0,0,width,height);
      const at=Math.floor((ended?1:frame/clip.frames)*width);
      bars.forEach((p,n)=>{
        const h=2+Math.round(Math.sqrt(p)*118);
        c.fillStyle=n*8<=at?'#ffce95':'#87bab2';c.fillRect(n*8+1,(height-h)/2,5,h);
      });
      c.fillStyle='#ffefcf';c.fillRect(Math.min(at,width-3),6,3,height-12);
    }
    range.value=String(frame);
    clock.textContent=seconds(ended?clip.frames:frame)+' / '+seconds(clip.frames)+' s';
    onFrame(frame);
  }
  function pause(){
    seq++;
    if(raf!==null)cancelAnimationFrame(raf);
    raf=null;
    if(audioNode){try{audioNode.stop();}catch{}audioNode.disconnect();audioNode=null;}
    if(ctx){ctx.close().catch(()=>{});ctx=null;}
    button.textContent=t('播放');button.setAttribute('aria-pressed','false');
  }
  function go(i){
    pause();ended=false;paint(i);offset=frame/fps;
  }
  async function toggle(){
    if(retired)return;
    if(raf!==null||ctx){pause();offset=frame/fps;return;}
    if(ended)go(0);
    const token=++seq;
    if(sound){
      try{
        ctx=new AudioContext();
        await ctx.resume();
        if(retired||token!==seq)return;
        const pcm=ctx.createBuffer(1,sound.length,rate);
        pcm.getChannelData(0).set(sound);
        const gain=ctx.createGain();gain.gain.value=.68;
        audioNode=ctx.createBufferSource();audioNode.buffer=pcm;
        audioNode.connect(gain).connect(ctx.destination);
        audioNode.start(0,offset);
      }catch{
        if(token!==seq)return;
        pause();throw fault('TAKE_DEVICE');
      }
    }
    button.textContent=t('暫停');button.setAttribute('aria-pressed','true');
    const clockNow=()=>ctx?ctx.currentTime:performance.now()/1000;
    const begin=clockNow();
    const tick=()=>{
      if(token!==seq||retired)return;
      const current=Math.floor((clockNow()-begin+offset)*fps);
      if(current>=clip.frames){
        pause();offset=0;ended=true;paint(clip.frames-1);
        return;
      }
      if(current!==frame)paint(current);
      raf=requestAnimationFrame(tick);
    };
    tick();
  }
  paint(0);
  return {toggle,go,stop(){pause();retired=true;sound?.fill(0);canvas.width=0;canvas.height=0;}};
}
