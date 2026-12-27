// 和芝芝自己的離線程式核對可選讀字包。通道只接受操作名稱，不傳照片或文字。
const local=new URL('../sw.js',import.meta.url);
export function printAccess(action='status',signal){
  return new Promise(resolve=>{
    const worker=globalThis.navigator?.serviceWorker?.controller;
    const disabled={state:'unsupported'};
    if(!worker||signal?.aborted||!['status','install','remove'].includes(action))return resolve(disabled);
    const url=new URL(worker.scriptURL);
    if(url.origin!==local.origin||url.pathname!==local.pathname)return resolve(disabled);
    const {port1,port2}=new MessageChannel();
    const finish=value=>{
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      port1.close();
      resolve(value);
    };
    const cancel=()=>{
      port1.postMessage('cancel');
      finish({state:'cancelled'});
    };
    const timer=setTimeout(()=>finish(action==='status'?disabled:{state:'failed'}),action==='install'?130000:5000);
    port1.onmessage=e=>finish(e.data);
    signal?.addEventListener('abort',cancel,{once:true});
    try{worker.postMessage({type:'cz-print',action},[port2]);}
    catch{finish(disabled);}
  });
}
