import { prompt, confirm, toast } from '../../core/ui.mjs';
import { localOnly } from '../../ai/providers.mjs';

const cancelled=()=>new DOMException('已停止擷取','AbortError');
const ready = (v,event,active,run) => new Promise((resolve,reject) => {
  const clear=()=>{
    clearTimeout(timer);clearInterval(check);
    v.removeEventListener(event,finish);v.removeEventListener('error',fail);
  };
  const stop=()=>{clear();reject(cancelled());};
  const finish=()=>{clear();active()?resolve():stop();};
  const fail=()=>{clear();reject(new Error('無法讀取畫面，請上傳截圖或字幕。'));};
  const timer=setTimeout(fail,15000);
  const check=setInterval(()=>{if(!active())stop();},100);
  v.addEventListener(event,finish);
  v.addEventListener('error',fail);
  try{if(active())run()?.catch?.(fail);else stop();}catch{fail();}
});

export async function seek(video,seconds,active=()=>true){
  if(!active())throw cancelled();
  if(!Number.isFinite(seconds)||seconds<0||!Number.isFinite(video.duration)||seconds>video.duration)
    throw Error('請確認擷取時間在影片內。');
  if(video.readyState>=2&&!video.seeking&&Math.abs(video.currentTime-seconds)<.0005)return;
  await ready(video,'seeked',active,()=>{video.currentTime=seconds;});
  if(video.readyState<2)await ready(video,'loadeddata',active,()=>{});
}
async function frame(v, name) {
  if(v.readyState<2||!v.videoWidth||!v.videoHeight)throw Error('沒有可用的畫面，請改附截圖。');
  const k = Math.min(1, 1920 / Math.max(v.videoWidth,v.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1,Math.round(v.videoWidth*k)); c.height = Math.max(1,Math.round(v.videoHeight*k));
  c.getContext('2d').drawImage(v,0,0,c.width,c.height);
  const b = await new Promise(ok => c.toBlob(ok,'image/jpeg',0.87));
  c.width=c.height=0;
  if (!b) throw new Error('取得畫面失敗，請改附截圖。');
  return new File([b], name, { type: b.type });
}
const video = () => Object.assign(document.createElement('video'), { muted: true, playsInline: true });
// WebKit 在播放器離開可視區時可能完成 seek，卻無法在畫布畫出該格。
// 使用獨立、靜音、只存活到這次擷取結束的解碼器，主播放器不跳動。
function mount(v){
  Object.assign(v.style,{position:'fixed',left:'0',top:'0',width:'2px',height:'2px',opacity:'0',pointerEvents:'none'});
  v.setAttribute('aria-hidden','true');
  v.tabIndex=-1;
  document.body.append(v);
}
export async function sampleVideo(file,active,read){
  if(!active())throw cancelled();
  const v=video(),url=URL.createObjectURL(file);
  try{
    mount(v);
    v.preload='auto';
    await ready(v,'loadeddata',active,()=>{v.src=url;});
    if(!Number.isFinite(v.duration)||!v.duration)throw Error('讀不到影片長度，請改附截圖或字幕。');
    if(!active())throw cancelled();
    return await read(v);
  }finally{
    v.pause();v.removeAttribute('src');v.load();v.remove();
    URL.revokeObjectURL(url);
  }
}
export async function screenshot(active=()=>true) {
  if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('這個瀏覽器不能分享畫面，請改附截圖。');
  if(!active())throw cancelled();
  const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});
  let v;
  try{
    if(!active())throw cancelled();
    v=video();
    mount(v);
    await ready(v,'loadeddata',active,()=>{v.srcObject=stream;return v.play();});
    if(!active())throw cancelled();
    return await frame(v,'screen.jpg');
  }finally{
    stream.getTracks().forEach(t=>t.stop());
    if(v){v.pause();v.srcObject=null;v.remove();}
  }
}
export async function frames(file,count,active=()=>true) {
  return sampleVideo(file,active,async v=>{
    const images=[],stamps=[];
    for(let i=0;i<count;i++){
      const at=(i+.5)*v.duration/count;
      await seek(v,at,active);
      stamps.push(at.toFixed(1)+'s');
      images.push(await frame(v,'frame-'+i+'.jpg'));
    }
    return {images,note:{name:file.name,text:'影片抽樣畫面，未含音訊。依序為 '+stamps.join('、')}};
  });
}
export async function webPage(active=()=>true,signal) {
  if (localOnly()) return toast('純本機模式請附上已儲存的網頁檔。');
  const input = await prompt({ title: '閱讀網頁', placeholder: 'https://', ok: '讀取' });
  if (!input||!active()||signal?.aborted) return;
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error();
    if (/^(.*\.)?(youtube\.com|youtu\.be|bilibili\.com|b23\.tv|xiaohongshu\.com|xhslink\.com)$/.test(url.hostname)) {
      toast('請附上影片、字幕、截圖或貼上文字。'); return;
    }
    const {articleAt}=await import('../living/web.mjs');
    if(!active()||signal?.aborted)return;
    if(localOnly())return toast('純本機模式請附上已儲存的網頁檔。');
    const article=await articleAt(url,signal);
    if(!active()||signal?.aborted||localOnly())return;
    return { name: article.title || url.host, text: url.origin + url.pathname + '\n' + article.text };
  } catch { if(active()&&!signal?.aborted)toast('網頁無法直接讀取，請上傳網頁檔、截圖或貼上文字。', { tone: 'warn' }); }
}
export const consent = (service, name, signal) => confirm({ signal, title: '將錄音送去轉文字？', text: name + ' → ' + service, ok: '傳送' });
