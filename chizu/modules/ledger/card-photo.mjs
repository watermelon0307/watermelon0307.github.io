import { useLayoutEffect, useRef, useState } from '../../core/lib.mjs';
import { toast } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { me } from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import { shut,bookShut } from './lock.mjs';
import { aspect, frame, material } from './card-frame.mjs';

export {photoFile} from './card-image.mjs';

// 新照片可選擇只保存取景。不要先存原圖再存裁切版本，以免原圖進入復原或備份。
// 正面直接共用立體卡面的裁切座標和圓角。JPEG 沒有透明度，邊角以奶油白填滿。
async function visiblePhoto(look){
  const {makeFace}=await import('./card-print.mjs');
  const face=await makeFace({...frame(look),source:look.draft});
  try{
    const g=face.getContext('2d');
    g.globalCompositeOperation='destination-over';
    g.fillStyle='#fff6df';g.fillRect(0,0,face.width,face.height);
    const draft=await new Promise(ok=>face.toBlob(ok,'image/jpeg',.95));
    if(!draft)throw Error('無法裁切照片，請重新選擇。');
    return {draft,ratio:aspect};
  }finally{face.width=0;}
}

export function useSaveCard(id,kind='account') {
  const opened=useRef(id&&store.peek(id)),owner=useRef(me.peek().id);
  const alive=useRef(true),inFlight=useRef(false),[busy,set]=useState(false);
  useLayoutEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
  const valid=()=>{
    if(!alive.current||owner.current!==me.peek().id||shut())return false;
    const old=id&&store.peek(id);
    return !id||old?.kind===kind&&!old.deletedAt&&(kind!=='lbook'||!bookShut(old));
  };
  const save=async(look,write)=>{
    if(inFlight.current||!valid())return;
    inFlight.current=true;
    let pending;
    try{
      let result=look;
      if(look?.draft instanceof Blob){
        set(true);
        const data=look.cropToFrame?await visiblePhoto(look):look;
        if(!valid())return;
        pending=await blobs.put(data.draft,{name:kind==='lbook'?'帳本封面.jpg':'錢包卡面.jpg',private:true});
        result={img:pending,ratio:data.ratio,finish:material(look.finish),...frame(data)};
      }
      if(!valid())return;
      if(id&&opened.current!==store.peek(id))
        throw Error(kind==='lbook'?'帳本已更新，請重新開啟。':'帳戶已更新，請重新開啟。');
      write(result);
      pending=null;
    }catch(e){
      if(valid())toast(e.name==='QuotaExceededError'?'裝置空間不足，請騰出空間再試。':e.message||'卡面沒有儲存，請再試一次。');
    }finally{
      if(pending)await blobs.remove(pending).catch(()=>{});
      inFlight.current=false;
      if(alive.current)set(false);
    }
  };
  return [busy,save];
}
