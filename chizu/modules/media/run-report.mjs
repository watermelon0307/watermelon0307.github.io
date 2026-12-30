// 在獨立工作執行緒上整理長文件。取消、關閉頁面或切換帳號會終止運算。
function offThread(files,options,signal){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./report-worker.mjs',import.meta.url),{type:'module',name:'chizu-documents'});
    const complete=(fn,result)=>{
      signal.removeEventListener('abort',stop);
      worker.terminate();
      fn(result);
    };
    const stop=()=>complete(reject,signal.reason||new DOMException('已停止','AbortError'));
    signal.addEventListener('abort',stop,{once:true});
    if(signal.aborted)return stop();
    worker.onmessage=e=>complete(resolve,e.data);
    worker.onerror=e=>{e.preventDefault();complete(resolve,null);};
    worker.onmessageerror=()=>complete(resolve,null);
    try{worker.postMessage({files,options});}catch{complete(resolve,null);}
  });
}
export async function runReport(files,options,signal){
  signal.throwIfAborted?.();
  const large=files.length>6||files.reduce((n,f)=>n+f.text.length,0)>8000;
  if(large&&typeof Worker==='function'){
    let result;
    try{result=await offThread(files,options,signal);}
    catch(e){if(signal.aborted)throw e;}
    if(result?.error)throw Error(result.error);
    if(result?.output)return result.output;
  }
  // 部分內嵌瀏覽器不提供模組 Worker，短文字直接使用相同的純文字處理器。
  const {prepareReport}=await import('./report.mjs');
  signal.throwIfAborted?.();
  return prepareReport(files,options);
}
