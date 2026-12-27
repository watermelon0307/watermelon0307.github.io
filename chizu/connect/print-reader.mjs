// 可攜包沿用手機版鎖定的 Tesseract 版本、繁中和英文資料。所有路徑都在芝芝的離線範圍內。
// 只在使用者按下「裝置讀字」時載入，辨識結束或中途離開即釋放工作執行緒。
import {loadScript} from '../core/ui/hooks.mjs';

const base=new URL('../vendor/tesseract/',import.meta.url);
const local=name=>new URL(name,base).href;
const failed=()=>Error('讀字沒有完成，請改用文字輸入或重新選取清楚的照片。');

export async function readPrinted(photo,active){
  if(!active())return '';
  if(!photo?.size||photo.size>25000000)throw failed();
  let worker,ended=false,stop;
  const cancel=new Promise((resolve,reject)=>{
    stop=error=>error?reject(failed()):resolve('');
  });
  const timer=setTimeout(()=>stop(true),120000);
  const check=setInterval(()=>{if(!active())stop();},250);
  const leave=()=>stop();
  addEventListener('pagehide',leave,{once:true});
  async function run(){
    await loadScript(local('tesseract.min.js'));
    if(ended||!active())return '';
    const w=await globalThis.Tesseract.createWorker(['chi_tra','eng'],1,{
      workerPath:local('worker.min.js'),workerBlobURL:false,
      corePath:local('core'),langPath:local('lang'),cacheMethod:'none',
      errorHandler:()=>stop(true)
    });
    if(ended){await w.terminate();return '';}
    worker=w;
    if(!active())return '';
    const result=await w.recognize(photo);
    if(ended||!active())return '';
    const {text,confidence}=result?.data||{};
    if(typeof text!=='string'||!text.trim()||confidence<30||text.length>50000)return null;
    return text.trim();
  }
  try{
    return await Promise.race([cancel,run()]);
  }catch{
    if(!active())return '';
    throw failed();
  }finally{
    ended=true;
    removeEventListener('pagehide',leave);
    clearInterval(check);clearTimeout(timer);
    try{await worker?.terminate();}catch{/* 已離開頁面 */}
  }
}
