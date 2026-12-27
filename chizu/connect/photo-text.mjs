// 課表和收據共用，只讀取使用者已選取的圖片。不啟動螢幕分享或連至外部辨識服務。
import {shell} from '../core/account.mjs';
import {printAccess} from './print-access.mjs';

function runtime(){
  const native=shell()?.YWNative;
  if(native?.native&&['ios','android'].includes(native.platform)&&native.hasPlugin?.('WarmthScreen')&&native.screen)return native;
  return null;
}
const packed=()=>!!(globalThis.document?.documentElement.hasAttribute('data-bundled-text')&&globalThis.Worker&&globalThis.WebAssembly);
export const canReadHere=()=>!!runtime()||packed()||!!(globalThis.TextDetector&&globalThis.createImageBitmap);

function ordered(detections){
  const raw=Array.from(detections);
  if(raw.length>500||raw.some(x=>String(x.rawValue||'').length>360))return null;
  const blocks=raw.map(({rawValue,boundingBox:b},index)=>({
    text:String(rawValue||'').trim(),y:b?b.y+b.height/2:index,h:b?.height||1,x:b?.x||0
  })).filter(x=>x.text).sort((a,b)=>a.y-b.y);
  const rows=[];
  for(const b of blocks){
    const row=rows.at(-1);
    if(row&&Math.abs(row[0].y-b.y)<Math.min(b.h,row[0].h)*.45)row.push(b);
    else rows.push([b]);
  }
  return rows.map(row=>row.sort((a,b)=>a.x-b.x).map(b=>b.text).join(' ')).join('\n');
}

export async function readHere(photo,active){
  if(!active())return '';
  const native=runtime();
  if(native){
    const service=await native.screen();
    if(!active()||runtime()!==native)return '';
    if(typeof service?.recognizeLocal!=='function')throw Error('無法使用裝置辨識。');
    const {text}=await service.recognizeLocal(photo);
    if(!active())return '';
    // 舊版 Vision 和 Tesseract 的橋接最多回傳 4,000 字，達到上限時無法保證尾段完整。
    return String(text||'').length>=4000?null:String(text||'');
  }
  if(packed()||(!canReadHere()&&(await printAccess()).state==='ready')){
    if(!active())return '';
    const {readPrinted}=await import('./print-reader.mjs');
    return readPrinted(photo,active);
  }
  if(typeof globalThis.TextDetector==='function'&&globalThis.createImageBitmap){
    const source=await createImageBitmap(photo);
    try{
      if(!active())return '';
      const found=await new globalThis.TextDetector().detect(source);
      return active()?ordered(found):'';
    }finally{source.close();}
  }
  throw Error('無法使用裝置辨識。');
}
