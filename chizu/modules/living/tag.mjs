// 標籤只放開啟位置。資料、內容和授權仍留在原裝置。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, copyText, toast, sheet } from '../../core/ui.mjs';

export function appLink(hash){
  return new URL('./'+hash,location.href).href;
}
export const openTag=(hash,title,allowed=()=>true)=>sheet(()=>html`<${Tag} hash=${hash} allowed=${allowed}/>`,{title,icon:'nfc',size:'m'});

function Tag({hash,allowed}){
  const link=appLink(hash), ctl=useRef(null), [pending,wait]=useState(false), [status,say]=useState('');
  useEffect(()=>()=>ctl.current?.abort(),[]);
  const ready=typeof window.NDEFReader==='function'&&window.isSecureContext&&top===self;
  const write=async()=>{
    if(!ready||!allowed()||ctl.current)return;
    const controller=new AbortController();
    ctl.current=controller;wait(true);say('請將空白 NFC 標籤靠近手機。');
    try{
      await new window.NDEFReader().write({records:[{recordType:'url',data:link}]},{overwrite:false,signal:controller.signal});
      say('已寫入捷徑。');
    }catch(e){
      say(e.name==='AbortError'?'已停止寫入。':'未能寫入。請確認權限，並使用可寫入的空白標籤。');
    }finally{ctl.current=null;wait(false);}
  };
  if(!allowed()){ctl.current?.abort();return html`<p>請先解鎖這筆資料。</p>`;}
  return html`<div class="le-main">
    <p>把連結加入系統捷徑或 NFC 標籤，輕觸後開啟指定頁面。連結不含名稱、金額或密碼，只適用於有這筆資料的裝置。</p>
    <code style="font-size:.86rem;overflow-wrap:anywhere;user-select:all">${link}</code>
    <div class="le-acts">
      <${Btn} icon="copy" onClick=${async()=>allowed()&&await copyText(link)&&toast('已複製捷徑')}>複製連結</${Btn}>
      ${ready&&html`<${Btn} icon="nfc" onClick=${()=>pending?ctl.current?.abort():write()}>${pending?'停止寫入':'寫入空白標籤'}</${Btn}>`}
    </div>
    <p role="status" class="cz-dim">${status||(ready?'只寫入空白標籤，不覆蓋既有內容。':'這個視窗無法直接寫入 NFC，可以複製連結。')}</p>
  </div>`;
}
