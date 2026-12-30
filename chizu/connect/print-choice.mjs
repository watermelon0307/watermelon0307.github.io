import {html,useEffect,useRef,useState} from '../core/lib.mjs';
import {Btn} from '../core/ui.mjs';
import {offline,online} from '../shell/state.mjs';
import {canReadHere} from './photo-text.mjs';
import {printAccess} from './print-access.mjs';

// 已能用裝置、瀏覽器或可攜版讀取時，直接顯示原本的操作。
export function PrintChoice({manage=false,children,disabled=false,unsupported=null,locations=false}){
  // 部分原生外掛只回傳純文字，無法用來畫遮罩。
  const available=locations?globalThis.TextDetector||(document.documentElement.hasAttribute('data-bundled-text')&&globalThis.Worker&&globalThis.WebAssembly):canReadHere();
  if(available)return manage?null:children;
  if(!globalThis.Worker||!globalThis.WebAssembly||!navigator.serviceWorker)return unsupported;
  return html`<${OptionalReader} manage=${manage} disabled=${disabled} unsupported=${unsupported}>${children}</${OptionalReader}>`;
}

function OptionalReader({manage,disabled,children,unsupported}){
  const [info,set]=useState(null),[problem,warn]=useState('');
  const request=useRef(null);
  useEffect(()=>{
    const sw=navigator.serviceWorker;
    let alive=true;
    const check=async()=>{
      if(!alive||request.current)return;
      const next=await printAccess();
      if(alive&&!request.current)set(next);
    };
    const changed=e=>{if(e.source===sw.controller&&e.data?.type==='cz-print-changed')check();};
    check();
    sw.addEventListener('controllerchange',check);
    sw.addEventListener('message',changed);
    addEventListener('pageshow',check);
    return ()=>{
      alive=false;
      sw.removeEventListener('controllerchange',check);
      sw.removeEventListener('message',changed);
      removeEventListener('pageshow',check);
      request.current?.abort();
      request.current=null;
    };
  },[]);
  if(!info||info.state==='unsupported')return !manage&&offline.value?.state==='installing'
    ?html`<small class="cz-dim" role="status">離線準備完成後，可下載裝置讀字。</small>`:info?unsupported:null;
  const ready=info.state==='ready',pending=info.state==='installing';
  if(ready&&!manage)return children;
  const change=async action=>{
    if(request.current||disabled)return;
    const ctl=request.current=new AbortController();
    warn('');
    set({...info,state:action==='install'?'installing':'busy'});
    const result=await printAccess(action,ctl.signal);
    if(request.current!==ctl)return;
    const error=result.state==='quota'?'空間不足，請先釋放裝置空間。':
      result.state==='failed'?(action==='remove'?'無法移除，請稍後再試。':'下載未完成，請檢查連線後重試。'):'';
    const next=error||result.state==='cancelled'?await printAccess():result;
    if(request.current!==ctl)return;
    request.current=null;
    warn(error);
    set(next);
  };
  const size=(info.bytes/1000000).toFixed(1)+' MB';
  const busy=info.state==='busy',disconnected=!ready&&!online.value;
  return html`<div class="cz-print-choice">
    <small class="cz-dim" role="status">${ready?'繁中與英文可離線辨識。':pending?'正在下載及核對讀字檔案…':
      busy?'正在更新讀字檔案…':disconnected?'連線後可下載裝置讀字。':'支援繁中與英文。照片只在裝置上辨識。'}</small>
    ${!busy&&(pending?html`<${Btn} size="s" onClick=${()=>request.current?.abort()}>取消下載</${Btn}>`:
      html`<${Btn} size="s" icon=${ready?'trash':'download-simple'} disabled=${disabled||disconnected}
        onClick=${()=>change(ready?'remove':'install')}>${ready?'移除讀字檔案':'下載裝置讀字 · '+size}</${Btn}>`)}
    ${problem&&html`<small role="alert">${problem}</small>`}
  </div>`;
}
