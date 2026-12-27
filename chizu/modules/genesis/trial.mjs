import { html,useRef,useEffect,useState } from '../../core/lib.mjs';
import { download,Btn,toast } from '../../core/ui.mjs';
import { clean,planOf } from './plan.mjs';

const url=name=>new URL(name,import.meta.url).href;
const failed='未能完成隔離測試。請確認檔案已下載，再重試。';
export function checkPlan(frame,plan,signal){
  const ready=new Promise((resolve,reject)=>{
    const {port1,port2}=new MessageChannel();
    const fail=()=>stop(new Error(failed));
    const cancel=()=>stop(new DOMException('已取消測試。','AbortError'));
    const timer=setTimeout(fail,25000);
    function stop(error,data){
      clearTimeout(timer);
      port1.close();port2.close();
      signal?.removeEventListener('abort',cancel);
      frame.onload=frame.onerror=null;
      if(error)reject(error);else resolve(data);
    }
    if(signal?.aborted)return cancel();
    signal?.addEventListener('abort',cancel,{once:true});
    port1.onmessage=e=>{
      const result=e.data;
      if(!result?.ok||result.tables!==plan.tables.length||result.cards!==plan.home.length)
        return stop(Error(result?.message||failed));
      stop(null,{tables:result.tables,cards:result.cards});
    };
    frame.onerror=fail;
    frame.onload=()=>{
      // 沒有 allow-same-origin 的視窗只能使用萬用目的地。只送這份設計，回傳走獨立埠。
      try{frame.contentWindow.postMessage({type:'chizu.trial',plan},'*',[port2]);}catch{fail();}
    };
    frame.setAttribute('sandbox','allow-scripts');
    frame.setAttribute('referrerpolicy','no-referrer');
    frame.src=url('trial.html');
  });
  return ready;
}
export async function preflight(plan,signal){
  const frame=document.createElement('iframe');
  frame.hidden=true;frame.title='測試設計';
  const ready=checkPlan(frame,plan,signal);
  document.body.appendChild(frame);
  try{return await ready;}finally{frame.remove();}
}

export function Trial({plan,done}){
  const root=useRef(null),[attempt,retry]=useState(0),[open,expand]=useState(false),[path,status]=useState({});
  useEffect(()=>{
    const controller=new AbortController();
    const time=setTimeout(()=>{
      const f=document.createElement('iframe');f.title='隔離試用';
      const go=async()=>{
        try{
          const design=clean(plan);
          if(!plan.title?.trim()||!design.tables.length||plan.tables.some((t,i)=>
            !t.title?.trim()||!t.main?.trim()||design.tables[i]?.fields.length!==t.fields.length))
            throw Error('請補齊名稱並檢查重複欄位。');
          const ready=checkPlan(f,design,controller.signal);
          root.current.replaceChildren(f);
          const result=await ready;
          if(!controller.signal.aborted){
            status({...result,plan,attempt});done({plan,design});
          }
        }catch(e){
          if(!controller.signal.aborted){status({plan,attempt,error:e.message||failed});done(null);}
        }
      };
      go();
    },220);
    return ()=>{clearTimeout(time);controller.abort();root.current?.replaceChildren();};
  },[plan,attempt]);
  const current=path.plan===plan&&attempt===path.attempt;
  return html`<section class="gn-trial" data-tested=${current&&!path.error?'yes':'no'}>
    <div><b>隔離試用</b>
      ${current&&(path.error?html`<${Btn} size="s" onClick=${()=>retry(n=>n+1)}>重試</${Btn}>`:
        html`<${Btn} size="s" onClick=${()=>expand(!open)}>${open?'收起試用':'試填看看'}</${Btn}>`)}
    </div>
    <small role="status">${current?(path.error||path.tables+' 份資料表已通過新增、搜尋、編輯及刪除測試。'):'正在隔離環境測試設計…'}</small>
    <div class="gn-trial-wrap" hidden=${!open||!current||!!path.error} ref=${root}></div>
    <small>試用資料不會保存。按「做出來」才會建立空白應用，預設只限手動使用。</small>
  </section>`;
}

// 可離線打開的單檔試用版使用同一組元件。資料以文字嵌入，不包含記錄，也不執行使用者提供的程式碼。
export async function exportTrial(id){
  try{
    const design=clean(planOf(id));
    await preflight(design);
    const [base,js,css]=await Promise.all(['trial.html','trial.js','trial.css'].map(async n=>{
      const r=await fetch(url(n));if(!r.ok)throw Error('無法載入試用版的程式。');return r.text();
    }));
    const text=JSON.stringify(design).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
    const html=base.replace("script-src 'self'; style-src 'self'","script-src 'unsafe-inline'; style-src 'unsafe-inline'")
      .replace('<script defer src="trial.js"></script>','').replace('<link rel="stylesheet" href="trial.css">',()=>'<style>'+css+'</style>')
      .replace('</body>',()=>'<script id="design" type="application/json">'+text+'</script><script>'+js+'</script></body>');
    download(new Blob([html],{type:'text/html'}),design.title.replace(/[\\/:*?"<>|]/g,'-')+'-試用版.html');
  }catch(e){toast(e.message||failed,{tone:'bad'});}
}
