// 可攜包沿用手機版鎖定的 Tesseract 版本、繁中和英文資料。所有路徑都在芝芝的離線範圍內。
// 只在使用者按下「裝置讀字」時載入，辨識結束或中途離開即釋放工作執行緒。
import {loadScript} from '../core/ui/hooks.mjs';

const base=new URL('../vendor/tesseract/',import.meta.url);
const local=name=>new URL(name,base).href;
const failed=()=>Error('讀字沒有完成，請改用文字輸入或重新選取清楚的照片。');

export async function readPrinted(photo,active){
  if(!active())return '';
  if(!photo?.size||photo.size>25000000)throw failed();
  const output=await readPrintedPages([photo],active);
  return active()?output[0]??null:'';
}

// 同一批勾選的圖片共用繁中、英文資料和一個辨識程序。每張獨立檢查時限與信心分數。
// 不跨批、分頁或帳號共用，離開或停止後不再取下一張。
export async function readPrintedPages(photos,active,progress=()=>{}){
  if(!active()||!photos.length)return [];
  let worker,ended=false,stop,timer;
  const cancel=new Promise((resolve,reject)=>{
    stop=error=>error?reject(failed()):resolve([]);
  });
  function startTimer(){
    clearTimeout(timer);
    timer=setTimeout(()=>stop(true),120000);
  }
  startTimer();
  const check=setInterval(()=>{if(!active())stop();},250);
  const leave=()=>stop();
  addEventListener('pagehide',leave,{once:true});
  const valid=()=>!ended&&active();
  async function run(){
    const texts=[];
    progress(0);
    await loadScript(local('tesseract.min.js'));
    if(!valid())return [];
    const w=await globalThis.Tesseract.createWorker(['chi_tra','eng'],1,{
      workerPath:local('worker.min.js'),workerBlobURL:false,
      corePath:local('core'),langPath:local('lang'),cacheMethod:'none',
      errorHandler:()=>stop(true)
    });
    if(ended){await w.terminate();return [];}
    worker=w;
    for(const [i,photo] of photos.entries()){
      if(!valid())return [];
      if(i){progress(i);startTimer();}
      if(!photo?.size||photo.size>25000000){texts.push(null);continue;}
      const result=await w.recognize(photo);
      if(!valid())return [];
      const {text,confidence}=result?.data||{};
      texts.push(typeof text==='string'&&text.trim()&&confidence>=30&&text.length<=50000?text.trim():null);
    }
    return texts;
  }
  try{
    return await Promise.race([run(),cancel]);
  }catch{
    if(!active())return [];
    throw failed();
  }finally{
    ended=true;
    removeEventListener('pagehide',leave);
    clearInterval(check);clearTimeout(timer);
    try{await worker?.terminate();}catch{/* 已離開頁面 */}
  }
}
