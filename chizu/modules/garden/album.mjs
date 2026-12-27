import { html,useState,useRef,useEffect } from '../../core/lib.mjs';
import { Img,IconBtn,Btn,Select,sheet,download } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { getPlant } from './data.mjs';
import { showImage } from '../living/common.mjs';
import { logCare } from './form.mjs';

function album(p,log){
  const photos=log.filter(o=>o.cover).map(o=>({id:o.cover,date:o.date,note:o.note||''}));
  if(p.cover&&!photos.some(x=>x.id===p.cover))photos.push({id:p.cover,date:p.since,note:'檔案照片'});
  return photos.sort((a,b)=>a.date.localeCompare(b.date));
}
const canRecord=()=>typeof MediaRecorder==='function'&&!!HTMLCanvasElement.prototype.captureStream;
async function renderFilm(p,list,step,stop,tick){
  const c=document.createElement('canvas');c.width=960;c.height=1080;
  const ctx=c.getContext('2d');
  if(!ctx)throw Error('裝置無法產生影片。');
  const mime=['video/mp4;codecs=avc1','video/webm;codecs=vp8','video/webm','video/mp4'].find(x=>MediaRecorder.isTypeSupported?.(x));
  const stream=c.captureStream(24);
  let rec,bad=false;
  try{
    rec=new MediaRecorder(stream,{...(mime&&{mimeType:mime}),videoBitsPerSecond:3600000});
    const chunks=[],done=new Promise(resolve=>{
      rec.onstop=resolve;rec.onerror=()=>{bad=true;resolve();};
      rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
    });
    for(let i=0;i<list.length;i++){
      if(bad||stop.aborted)break;
      getPlant(p.id);
      const item=list[i], blob=await blobs.blob(item.id);
      if(!blob)throw Error('有一張照片已無法讀取。');
      const url=URL.createObjectURL(blob), img=new Image();
      try{
        img.src=url;await img.decode();
        if(stop.aborted)break;
        const ratio=Math.min(960/img.width,930/img.height),w=img.width*ratio,h=img.height*ratio;
        ctx.fillStyle='#eff4e8';ctx.fillRect(0,0,c.width,c.height);
        ctx.drawImage(img,(960-w)/2,(930-h)/2,w,h);
        ctx.fillStyle='#203d34';ctx.font='600 44px sans-serif';ctx.fillText(p.title,44,1013,550);
        ctx.font='32px sans-serif';ctx.fillText(item.date,700,1013,240);
        ctx.fillStyle='#729e81';ctx.fillRect(0,1065,960*(i+1)/list.length,15);
      } finally {URL.revokeObjectURL(url);}
      if(!i)rec.start();
      // 畫面靜止時仍送出影格，最後一張也能保留相同的停留時間。
      tick(i);
      const start=performance.now();
      do {
        ctx.fillRect(0,1065,1,1);
        await new Promise(ok=>setTimeout(ok,65));
      }while(!stop.aborted&&performance.now()-start<step);
    }
    if(rec.state!=='inactive'){rec.stop();await done;}
    if(stop.aborted)return null;
    if(bad||!chunks.length)throw Error('裝置無法錄製這段影片，仍可在這裡播放。');
    return new Blob(chunks,{type:rec.mimeType||chunks[0].type||mime});
  }finally{
    if(rec&&rec.state!=='inactive')rec.stop();
    stream.getTracks().forEach(t=>t.stop());
  }
}
function Film({p,list}){
  const [i,select]=useState(0),[play,set]=useState(false),[step,speed]=useState(750);
  const [busy,wait]=useState(false),[msg,tell]=useState(''),controller=useRef();
  useEffect(()=>{
    if(!play)return;
    const id=setInterval(()=>select(x=>(x+1)%list.length),step);
    return()=>clearInterval(id);
  },[play,step]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  const current=list[i];
  async function run(){
    tell('');set(false);wait(true);
    const c=controller.current=new AbortController();
    try{
      const blob=await renderFilm(p,list,step,c.signal,select);
      if(!blob||c.signal.aborted)return;
      getPlant(p.id);
      download(blob,p.title+'-生長縮時.'+(blob.type.includes('mp4')?'mp4':'webm'));
    }catch(e){tell(e.message||'無法匯出影片。');}
    finally{if(!c.signal.aborted)wait(false);}
  }
  return html`<div class="lv-stack"><div class="gd-film"><${Img} id=${current.id} alt=${current.date+' '+p.title}/><p>${current.date} · ${i+1} / ${list.length}</p></div>
    <div class="lv-row">
      <${IconBtn} n="caret-left" label="上一張" disabled=${busy||i===0} onClick=${()=>select(i-1)}/>
      <${Btn} disabled=${busy} onClick=${()=>set(!play)}>${play?'暫停':'播放'}</${Btn}>
      <${IconBtn} n="caret-right" label="下一張" disabled=${busy||i===list.length-1} onClick=${()=>select(i+1)}/>
      <span class="sp"/>
      <${Select} size="s" label="停留時間" disabled=${busy} value=${step} onChange=${v=>speed(+v)} options=${[250,750,1500].map(x=>({v:x,label:x/1000+' 秒'}))}/>
    </div>
    ${msg&&html`<p role="alert">${msg}</p>`}
    ${canRecord()?html`<small>在此裝置製作，約 ${Math.ceil(list.length*step/1000)} 秒。匯出時請保持視窗開啟。</small>
      ${busy?html`<${Btn} onClick=${()=>{controller.current?.abort();wait(false);}}>停止製作</${Btn}>`:html`<${Btn} kind="primary" onClick=${run}>匯出縮時影片</${Btn}>`}`:
      html`<small>這個瀏覽器不支援影片匯出，可以在這裡播放。</small>`}
  </div>`;
}
export function Album({p,log}){
  const all=album(p,log), [start,choose]=useState(0), list=all.slice(start,start+100);
  const show=()=>sheet(()=>html`<${Film} p=${p} list=${list}/>`,{title:p.title+' · 生長縮時',icon:'video',size:'s'});
  return html`<section class="lv-card"><header><h2>生長相冊</h2>
    <div class="lv-row"><${Btn} size="s" icon="camera" onClick=${()=>logCare(p,'observe')}>加生長照片</${Btn}>
    ${list.length>1&&html`<${Btn} size="s" icon="video" onClick=${show}>生長縮時</${Btn}>`}</div>
    </header>
    ${list.length<2&&html`<small>累積兩張以上的照片就可以依日期播放。檔案照片使用入手日。</small>`}
    ${all.length>100&&html`<${Select} label="相冊範圍" value=${start} onChange=${x=>choose(+x)} options=${Array.from({length:Math.ceil(all.length/100)},(_,i)=>({v:i*100,label:i*100+1+' – '+Math.min(i*100+100,all.length)}))}/>`}
    <div class="gd-album">${list.map((o,i)=>html`<button type="button" key=${i} onClick=${()=>showImage(o.id,o.date)}>
      <${Img} id=${o.id} alt=${o.date}/><b>${o.date}</b><small>${o.note}</small>
    </button>`)}</div>
  </section>`;
}
