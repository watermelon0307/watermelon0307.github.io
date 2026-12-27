// 這個選取器不寫入連線設定。關閉時撤掉頁面內的讀取能力，不會代使用者修改第三方帳戶。
import { html,useState,useRef,useEffect,useSignalEffect } from '../core/lib.mjs';
import { Btn,Input,Field,Seg,Row,List,sheet } from '../core/ui.mjs';
import { me } from '../core/account.mjs';
import { localOnly } from '../ai/providers.mjs';
import { redirectUri } from './oauth.mjs';
import { readOnce } from './read-once.mjs';

export function readPicker({title,icon,...config}){
  return sheet(({close})=>html`<${Picker} ...${config} close=${close}/>`,{title,icon,size:'m'}).done;
}
function Picker({providers,description,list,empty,select,browse,allowed=()=>true,action='授權並列出',close}){
  const [provider,choose]=useState(providers[0].provider),[id,set]=useState(''),[msg,status]=useState(''),
    [rows,show]=useState(null),[busy,wait]=useState(''),session=useRef(null),owner=useRef(me.peek());
  const [trail,path]=useState([]);
  const spec=providers.find(s=>s.provider===provider);
  const blocked=()=>localOnly()||me.value!==owner.current||!allowed();
  function dispose(){
    const s=session.current;
    session.current=null;
    s?.ac.abort();clearTimeout(s?.timer);
  }
  function reset(message=''){
    dispose();path([]);status(message);show(null);wait('');
  }
  function finish(value){
    dispose();close(value);
  }
  useSignalEffect(()=>{if(blocked())finish();});
  useEffect(()=>{
    function hidden(){
      if(document.hidden&&session.current?.read)reset('已離開畫面，請重新授權。');
    }
    const exit=()=>dispose();
    document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',exit);
    return ()=>{dispose();document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',exit);};
  },[]);
  const current=s=>session.current===s&&!s.ac.signal.aborted&&!blocked();
  async function connect(){
    if(busy||blocked())return;
    reset();wait('請在登入視窗確認授權');
    const s={ac:new AbortController()};
    session.current=s;
    try{
      const read=await readOnce(spec,id.trim(),s.ac,allowed);
      if(!current(s))return;
      s.read=read;
      s.timer=setTimeout(()=>reset('連線已結束，請重新授權。'),300000);
      wait('正在讀取清單');
      const data=await list(spec,read,s.ac.signal);
      if(current(s)){
        if(!data.length)return reset(empty);
        show(data);wait('');
      }
    }catch(e){if(current(s))reset(e.message||'無法取得資料。');}
  }
  async function navigate(row){
    const s=session.current;
    if(busy||!s||!current(s)||!browse)return;
    wait('正在讀取清單');status('');
    try{
      const next=row?[...trail,{name:row.title,items:rows}]:trail.slice(0,-1);
      const data=row?await browse(spec,s.read,row,s.ac.signal):trail.at(-1)?.items;
      if(!current(s))return;
      if(!data?.length)status(empty);
      else{path(next);show(data);}
    }catch(e){if(current(s))status(e.message||'無法讀取清單。');}
    finally{if(current(s))wait('');}
  }
  async function pick(row){
    const s=session.current;
    if(busy||!s||!current(s)||!rows.includes(row))return;
    if((row.folder||row.more)&&browse)return navigate(row);
    wait('正在讀取選取的內容');status('');
    try{
      const value=await select(spec,s.read,row,s.ac.signal);
      if(current(s))finish(value);
    }catch(e){if(current(s)){wait('');status(e.message||'讀取失敗，請再試一次。');}}
  }
  if(blocked())return null;
  return html`<div class="cz-stack" style="display:flex;flex-direction:column;gap:14px;overflow-wrap:anywhere">
    ${!rows&&!busy&&html`<${Seg} label="資料來源" options=${providers.map(s=>({v:s.provider,label:s.name}))}
      value=${provider} onChange=${v=>{reset();choose(v);set('');}}/>
      <p>${description(spec)}</p>
      <${Field} label="公開的 Client ID" hint=${spec.description+'。請勿輸入密碼或金鑰。'}>
        <${Input} value=${id} onInput=${set} autocapitalize="none" spellcheck="false" autocomplete="off"
          aria-label="公開的 Client ID" maxlength="240" placeholder=${spec.provider==='google'?'…apps.googleusercontent.com':spec.provider==='dropbox'?'App key':'應用程式識別碼'}/>
      </${Field}>
      <details><summary>如何設定單次授權</summary>
        <p>在你管理的 ${spec.provider==='google'?'Google Cloud 網頁應用程式':spec.provider==='microsoft'?'Microsoft Entra 單頁應用程式':'Dropbox 應用程式'}啟用上述權限，並登記以下重新導向網址。</p>
        <p style="user-select:all">${redirectUri()}</p>
        <p>確認授權畫面的服務與權限。可隨時在服務的帳戶設定撤銷授權。</p>
      </details>`}
    ${busy&&html`<p role="status">${busy}…</p>`}
    ${msg&&html`<p role="status">${msg}</p>`}
    ${trail.length>0&&!busy&&html`<div><${Btn} icon="caret-left" onClick=${()=>navigate(null)}>上一層</${Btn}>　${trail.at(-1).name}</div>`}
    ${rows&&!busy&&html`<${List}>${rows.map(r=>html`<${Row} key=${r.id} icon=${r.folder?'folder':r.more?'caret-right':null} title=${r.title} sub=${r.caption} onClick=${()=>pick(r)}/>`)}</${List}>`}
    <small class="cz-dim">唯讀連線最長五分鐘。選取後或關閉視窗即清除本頁的授權資訊。</small>
    <div style="display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap">
      <${Btn} kind="plain" onClick=${()=>finish()}>${busy?'中止連線':rows?'結束連線':'取消'}</${Btn}>
      ${!rows&&!busy&&html`<${Btn} kind="primary" disabled=${!id.trim()} onClick=${connect}>${action}</${Btn}>`}
    </div>
  </div>`;
}
