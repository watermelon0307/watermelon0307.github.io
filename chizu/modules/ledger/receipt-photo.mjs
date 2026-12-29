// 相片先在記憶體內處理。只有確認要保存的交易才分配檔案編號；拆成多筆時共用同一張。
import {html,useLayoutEffect,useRef,useState} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {blobs} from '../../core/blobs.mjs';
import {Btn,Img,sheet,toast} from '../../core/ui.mjs';
import {shut} from './lock.mjs';

export async function receiptPhoto(file){
  const {photoFile}=await import('./card-photo.mjs');
  return (await photoFile(file)).draft;
}
export function usePhotoURL(blob){
  const [src,set]=useState('');
  useLayoutEffect(()=>{
    if(!(blob instanceof Blob)){set('');return;}
    const url=URL.createObjectURL(blob);
    set(url);
    return ()=>URL.revokeObjectURL(url);
  },[blob]);
  return src;
}
export function ReceiptPicture({photo,alt='收據'}){
  const src=usePhotoURL(photo);
  return photo instanceof Blob ? src&&html`<img src=${src} alt=${alt}/>` : photo&&html`<${Img} id=${photo} alt=${alt}/>`;
}

export function useReceiptWriter(title='收據'){
  const active=useRef(true),owner=useRef(me.peek().id),saving=useRef(false),[busy,set]=useState(false);
  useLayoutEffect(()=>()=>{active.current=false;},[]);
  const live=()=>active.current&&me.peek().id===owner.current&&!shut();
  const save=async(rows,write,allowed=()=>true)=>{
    if(saving.current||!live()||!allowed())return;
    saving.current=true;
    const ids=new Map();
    try{
      for(const {receipt} of rows){
        if(!(receipt instanceof Blob)||ids.has(receipt))continue;
        set(true);
        ids.set(receipt,await blobs.put(receipt,{name:title+(receipt.type==='image/png'?'.png':'.jpg'),private:true}));
        if(!live()||!allowed())return;
      }
      if(write(rows.map(r=>ids.has(r.receipt)?{...r,receipt:ids.get(r.receipt)}:r))!==false)ids.clear();
    }catch(e){
      if(live())toast(e.name==='QuotaExceededError'?'儲存空間不足，請先清出空間。':e.message||'收據沒有儲存，請重試。',{tone:'warn'});
    }finally{
      if(ids.size)await blobs.remove([...ids.values()]).catch(()=>{});
      saving.current=false;
      if(active.current)set(false);
    }
  };
  return {busy,live,save};
}
export function useGallery(){
  const {busy,save}=useReceiptWriter('手帳相片');
  const [loading,set]=useState(false);
  const store=(photos,write)=>{
    if(loading)return toast('請等照片處理完再儲存。');
    return save((photos||[]).map(receipt=>({receipt})),rows=>write(rows.map(r=>r.receipt)));
  };
  return {store,busy:busy||loading,onLoad:set};
}

export const maskPhoto=(photo,apply,alt='收據原圖')=>sheet(({close})=>html`<${Mask} photo=${photo} close=${close} apply=${apply} alt=${alt}/>`,
  {title:'遮住敏感資料',size:'m',icon:'eye-off',privateArea:'money'}).done;

const clamp=n=>Math.max(0,Math.min(n,1));
// 只調整最後一個黑框。百分比直接對應原始像素，放大字級或旋轉螢幕不改變選取範圍。
function MaskSize({r,change,busy}){
  const rows=[['x','左側',0,1-r.w],['y','頂端',0,1-r.h],['w','寬度',.001,1-r.x],['h','高度',.001,1-r.y]];
  return html`<div class="le-frame le-mask-size">
    ${rows.map(([k,label,lo,hi])=>html`<label key=${k}>${label}<input type="range" min=${lo*1000} max=${Math.floor(hi*1000+1e-6)}
      disabled=${busy} aria-label=${label} aria-valuetext=${Math.round(r[k]*1000)/10+'%'} value=${Math.round(r[k]*1000)}
      onInput=${e=>change({...r,[k]:Number(e.currentTarget.value)/1000})}/>
      <span>${Math.round(r[k]*1000)/10}%</span></label>`)}
  </div>`;
}

function Mask({photo,close,apply,alt}){
  const src=usePhotoURL(photo),img=useRef(),start=useRef(),active=useRef(true),owner=useRef(me.peek().id),
    [parts,update]=useState([]),[box,move]=useState(null),[busy,set]=useState(false),
    [tune,adjust]=useState(false),[ready,loaded]=useState(false);
  const last=parts[parts.length-1];
  useLayoutEffect(()=>()=>{active.current=false;},[]);
  const point=e=>{
    const r=img.current.getBoundingClientRect();
    return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height),id:e.pointerId};
  };
  const down=e=>{
    if(busy||!ready||start.current||e.button!==0)return;
    e.preventDefault();start.current=point(e);e.currentTarget.setPointerCapture(e.pointerId);
  };
  const drag=e=>{
    const s=start.current;
    if(!s||s.id!==e.pointerId)return null;
    const {x,y}=point(e);
    return {x:Math.min(x,s.x),y:Math.min(y,s.y),w:Math.abs(x-s.x),h:Math.abs(y-s.y)};
  };
  const stop=()=>{start.current=null;move(null);};
  const release=e=>{
    const r=drag(e);
    if(!r)return;
    if(r.w>0.001&&r.h>0.001)update(list=>[...list,r]);
    stop();
  };
  const live=()=>active.current&&me.peek().id===owner.current&&!shut();
  async function flatten(){
    if(!live()||!ready||!parts.length||busy)return;
    set(true);
    const c=document.createElement('canvas');
    try{
      const im=img.current,w=c.width=im.naturalWidth,h=c.height=im.naturalHeight;
      const g=c.getContext('2d',{alpha:false});
      g.drawImage(im,0,0);g.fillStyle='#17191b';
      for(const r of parts)g.fillRect(Math.floor(r.x*w)-1,Math.floor(r.y*h)-1,Math.ceil(r.w*w)+3,Math.ceil(r.h*h)+3);
      const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.94));
      if(!blob)throw Error();
      if(live()){apply(blob);close();}
    }catch{if(live())toast('無法處理這張照片，請再選一次。',{tone:'warn'});}
    finally{c.width=c.height=0;if(active.current)set(false);}
  }
  if(shut()||owner.current!==me.value.id)return null;
  return html`<div class="le-mask">
    <p>拖曳或按「新增黑框」，蓋住卡號、驗證碼和個人資料。套用後只保留遮好的圖片。</p>
    <div class="le-mask-center"><div class="le-mask-image" onPointerDown=${down} onPointerMove=${e=>{const r=drag(e);if(r)move(r);}}
      onPointerUp=${release} onPointerCancel=${stop} onLostPointerCapture=${stop}>
      <img ref=${img} draggable="false" src=${src||undefined} alt=${alt} onLoad=${()=>loaded(true)}
        onError=${()=>{if(src){loaded(false);toast('無法處理這張照片，請再選一次。',{tone:'warn'});}}}/>
      ${[...parts,box].filter(Boolean).map(r=>html`<span style=${{left:r.x*100+'%',top:r.y*100+'%',width:r.w*100+'%',height:r.h*100+'%'}}/>`)}
    </div></div>
    <div class="le-design-row">
      <${Btn} size="s" kind="soft" icon="plus" onClick=${()=>{update([...parts,{x:.15,y:.42,w:.7,h:.16}]);adjust(true);}}
        disabled=${busy||!ready}>新增黑框</${Btn}>
      ${last&&html`<${Btn} size="s" kind="plain" onClick=${()=>adjust(!tune)}>
        ${tune?'收起微調':'微調最後一框'}</${Btn}>`}
    </div>
    ${tune&&last&&html`<${MaskSize} busy=${busy} r=${last} change=${r=>update([...parts.slice(0,-1),r])}/>`}
    <footer><${Btn} onClick=${()=>update(parts.slice(0,-1))} disabled=${busy||!parts.length}>復原</${Btn}><span class="sp"/>
      <${Btn} onClick=${()=>close()}>取消</${Btn}>
      <${Btn} kind="primary" disabled=${busy||!ready||!parts.length} onClick=${flatten}>套用遮罩</${Btn}>
    </footer></div>`;
}
