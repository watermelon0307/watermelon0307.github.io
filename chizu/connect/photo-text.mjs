// 課表和收據共用，只讀取使用者已選取的圖片。不啟動螢幕分享或連至外部辨識服務。
import {shell} from '../core/account.mjs';
import {printAccess} from './print-access.mjs';

// 只提示可能的收據。實際金額、日期、品項與敏感資料一律用錢包既有的規則處理。
export const looksPaid = text => /[0-9０-９]/.test(text) &&
  /(?:[總总合][計计額额]|[實实]付|付款|支付|退款|收款|金[額额]|發票|发票|收據|收据|合算|total|paid|receipt|refund|합계)/i.test(text.replace(/[ \t　]/g, ''));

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

export async function readPagesHere(photos,active,progress){
  if(!active()||!photos.length)return [];
  if(!runtime()&&(packed()||(!canReadHere()&&(await printAccess()).state==='ready'))){
    if(!active())return [];
    const {readPrintedPages}=await import('./print-reader.mjs');
    return readPrintedPages(photos,active,progress);
  }
  const texts=[];
  for(const [i,photo] of photos.entries()){
    if(!active())return [];
    progress(i);
    try{texts.push(await readHere(photo,active));}
    catch{texts.push(null);}
  }
  return texts;
}
