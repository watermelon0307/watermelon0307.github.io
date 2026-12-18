// Never keep a photo in the script or the draft. Read the current album
// entry every time a scene opens. Render only the first frame, downscaled.
import {t} from './strings.mjs';
const album=globalThis.WarmthAlbum;
function allowed(ok){if(!ok)throw Error('bad_art');}
export async function still(ref,check){
  allowed(check()&&album?.stillSource&&globalThis.crypto?.subtle);
  const {id,mt}=ref;
  const blob=await album.stillSource(id,mt);
  allowed(blob&&check());
  const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
  const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  allowed(check()&&(!ref.hash||ref.hash===hash));
  let image;
  const canvas=document.createElement('canvas');
  try{
    image=await album.loadImg(blob);
    allowed(check());
    const {naturalWidth:w,naturalHeight:h}=image.im;
    allowed(w&&h&&w*h<=24000000);
    const k=Math.min(1600/Math.max(w,h),1);
    canvas.width=Math.max(1,Math.round(w*k));canvas.height=Math.max(1,Math.round(h*k));
    canvas.getContext('2d').drawImage(image.im,0,0,canvas.width,canvas.height);
  }catch{throw Error('bad_art');}
  finally{if(image?.u)URL.revokeObjectURL(image.u);}
  const frame=await album.canvasBlob(canvas,'image/jpeg',.9);
  canvas.width=0;canvas.height=0;
  allowed(check()&&frame&&await album.stillSource(id,mt)&&check());
  return {ref:{id,mt,hash},frame};
}
export async function pictures(before,live) {
  allowed(album?.stillPage&&live());
  const {items,next}=await album.stillPage(before);
  allowed(live());
  const list=[];
  try{
    for(const {id,mt,w,h,thumb} of items)list.push({id,mt,w,h,url:URL.createObjectURL(thumb)});
    return {items:list,next};
  }catch{
    release({items:list});throw Error('bad_art');
  }
}
export function release(state){
  if(state?.kind==='preview'&&state.url)URL.revokeObjectURL(state.url);
  for(const x of state?.items||[])if(x.url)URL.revokeObjectURL(x.url);
}
export function gallery(live) {
  let epoch=0,url='',key='',target,pending=false;
  function clear() {
    epoch++;pending=false;
    if(target)target.replaceChildren();
    if(url)URL.revokeObjectURL(url);
    url=key='';target=null;
  }
  async function show(container,ref){
    if(!live()||!container||!ref){clear();return;}
    const id=JSON.stringify(ref);
    if(target===container&&key===id&&(url||pending))return;
    clear();
    key=id;target=container;pending=true;
    const n=epoch,valid=()=>n===epoch&&live()&&container.isConnected;
    const status=container.closest('.image')?.querySelector('.art-state');
    try{
      const {frame}=await still(ref,valid);
      if(!valid())return;
      const img=new Image();
      img.alt='';img.src=url=URL.createObjectURL(frame);
      await img.decode();
      if(!valid())return;
      container.replaceChildren(img);
      if(status)status.hidden=true;
    }catch{
      if(!valid())return;
      clear();
      if(status){status.hidden=false;status.textContent=t('照片已變更或無法使用，顯示內建場景。');}
    }finally{if(n===epoch)pending=false;}
  }
  return {show,clear};
}
