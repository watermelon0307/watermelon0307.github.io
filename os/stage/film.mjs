// Silent replay. Record our own canvas only. No device capture, shared
// display, speech, external images, private cast handles or background URLs.
import {backdrop} from './backdrop.mjs';
import {draw} from './figures.mjs';

const fail=()=>new Error('no_video');
const cancelled=()=>new DOMException('Cancelled','AbortError');
const font='34px system-ui, sans-serif';
const W=1280,H=720;
export function videoFormat(){
  const R=globalThis.MediaRecorder;
  if(!R?.isTypeSupported||!globalThis.HTMLCanvasElement?.prototype.captureStream)return '';
  return ['video/webm;codecs=vp8','video/webm','video/mp4'].find(m=>R.isTypeSupported(m))||'';
}
function artwork(markup,w,h) {
  const image=new Image();
  const svg=markup.html.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" ');
  return new Promise((resolve,reject)=>{
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(fail());
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  });
}
function wrap(ctx,text){
  const rows=[];
  const segments=globalThis.Intl?.Segmenter?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
  for(const part of text.split(/\r\n?|\n/)){
    let line='',width=0;
    for(const unit of segments?segments.segment(part):part){
      const value=unit.segment??unit;
      const size=ctx.measureText(value).width;
      if(line&&width+size>1110){rows.push(line);line='';width=0;}
      line+=value;
      width+=size;
    }
    rows.push(line);
  }
  return rows;
}
function schedule(ctx,lines){
  const D=globalThis.YWStage,roles=new Map(),frames=[];
  ctx.font=font;
  for(const line of lines){
    if(!line.text?.trim())continue;
    const who=String(line.who||'');
    const set=D.sets.includes(line.set)?line.set:'twilight';
    const mood=D.feelings.includes(line.feeling)?line.feeling:'neutral';
    if(who&&!roles.has(who))roles.set(who,D.figures[roles.size%D.figures.length]);
    const figure=D.figures.includes(line.figure)?line.figure:roles.get(who);
    const rows=wrap(ctx,line.text);
    for(let i=0;i<rows.length;i+=3)frames.push({who,set,mood,figure,rows:rows.slice(i,i+3)});
  }
  return frames;
}
function frame(ctx,title,page,image,actor,progress){
  ctx.drawImage(image,0,0,W,H);
  if(actor)ctx.drawImage(actor,432,66,416,480);
  const g=ctx.createLinearGradient(0,0,0,145);
  g.addColorStop(0,'#13102fd9');g.addColorStop(1,'#13102f00');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,145);
  ctx.font='bold 25px system-ui, sans-serif';
  ctx.fillStyle='#fff8ef';
  ctx.fillText(title,48,56,894);
  ctx.fillStyle='#f6d795';ctx.fillText('W A R M T H',1048,56,176);
  ctx.fillStyle='#141028f0';
  ctx.fillRect(0,486,W,234);
  ctx.fillStyle='#f6d795';
  ctx.fillText(page.who,78,535,1110);
  ctx.fillRect(0,714,W*progress,6);
  ctx.font=font;ctx.fillStyle='#fff8ef';
  page.rows.forEach((line,i)=>ctx.fillText(line,78,581+i*50,1110));
}

export async function film(title,lines,signal,onProgress=()=>{}){
  if(signal?.aborted)throw cancelled();
  const mimeType=videoFormat();
  if(!mimeType)throw fail();
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw fail();
  const pages=schedule(ctx,lines);
  if(!pages.length)throw Error('bad_scene');
  const stream=canvas.captureStream(12);
  let recorder,interval;
  try{
    recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:1800000});
    const parts=[];
    await new Promise((resolve,reject)=>{
      let index=0,tick=0,page,bg,actor,done=false;
      const stop=()=>{
        done=true;
        clearInterval(interval);
        signal?.removeEventListener('abort',abort);
        document.removeEventListener('visibilitychange',hidden);
      };
      const abort=()=>{stop();reject(cancelled());};
      const hidden=()=>{if(document.hidden)abort();};
      signal?.addEventListener('abort',abort,{once:true});
      document.addEventListener('visibilitychange',hidden);
      recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
      recorder.onerror=()=>{stop();reject(fail());};
      recorder.onstop=()=>{stop();resolve();};
      async function advance(){
        clearInterval(interval);
        if(done)return;
        if(signal?.aborted||document.hidden)return abort();
        if(index>=pages.length){recorder.stop();return;}
        const next=pages[index];
        const [image,sprite]=await Promise.all([
          page?.set===next.set?bg:artwork(backdrop(next.set,'film'),W,H),
          next.figure?artwork(draw(next.figure,next.mood,''),416,480):null
        ]);
        if(done)return;
        if(signal?.aborted||document.hidden)return abort();
        if(!index)recorder.start(1000);
        page=next;bg=image;actor=sprite;
        const length=Math.max(2000,Math.min(9500,900+page.rows.join('').length*92));
        index++;
        onProgress(index,pages.length);
        const paint=()=>frame(ctx,title,page,bg,actor,index/pages.length);
        paint();tick=performance.now();
        interval=setInterval(()=>{
          if(performance.now()-tick>=length)advance().catch(error=>{stop();reject(error);});
          else paint();
        },120);
      }
      advance().catch(error=>{stop();reject(error);});
    });
    if(signal?.aborted)throw cancelled();
    if(!parts.length)throw fail();
    const a=document.createElement('a'),ext=mimeType.includes('mp4')?'mp4':'webm';
    a.download=(String(title||'').replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'-').trim().slice(0,72)||'Story')+'.'+ext;
    a.href=URL.createObjectURL(new Blob(parts,{type:mimeType}));
    document.body.append(a);
    try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
  }finally{
    clearInterval(interval);
    if(recorder?.state==='recording')recorder.stop();
    stream.getTracks().forEach(track=>track.stop());
    canvas.width=canvas.height=0;
  }
}
