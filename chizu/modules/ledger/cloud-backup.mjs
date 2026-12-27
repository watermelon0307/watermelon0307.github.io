import {html,useState,useEffect,useRef} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {me} from '../../core/account.mjs';
import {Btn,Field,Input,Seg,Select,Toggle,toast,sheet} from '../../core/ui.mjs';
import {connections} from '../../connect/index.mjs';
import {sizeText} from '../../connect/filein.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {remote} from './backup-dav.mjs';
import {openAll,previewRestore} from './safe.mjs';
import {checkWallet} from './attachments.mjs';
import {shut,bookShut} from './lock.mjs';

const formatted=v=>{
  const date=new Date(v);
  return Number.isFinite(+date)?date.toLocaleString('zh-TW',{hour12:false}):'時間未知';
};
const openSettings=c=>import('../agents/services.mjs').then(m=>m.webdavSettings(c));
const Password=({label,value,set})=>html`<${Field} label=${label}>
  <${Input} aria-label=${label} type="password" value=${value} autocomplete="off" onInput=${set}/>
</${Field}>`;
function Versions({rows,select}){
  return html`<section class="le-dav-list">
    ${rows.map(row=>html`<button type="button" key=${row.path} onClick=${()=>select(row)}>
      <strong>${formatted(row.at)}</strong><span>${sizeText(row.size)}</span>
      <small>${row.name}</small>
    </button>`)}
    ${!rows.length&&html`<p class="cz-dim">這個位置沒有錢包備份。</p>`}
  </section>`;
}
function RestorePreview({plan}){
  const {counts:c}=plan;
  return html`<div class="le-restore-preview">
    <h3>還原預覽</h3>
    <p class="cz-dim">${formatted(plan.at)} · ${plan.photos} 張照片</p>
    <dl>${[['新增',c.add],['更新',c.update],['從回收站復原',c.revive],['保留本機版本',c.keep]].map(([label,n])=>
      html`<div key=${label}><dt>${label}</dt><dd>${n} 筆</dd></div>`)}</dl>
    <small>只更新備份中較新的紀錄。會保留其他本機資料，並在還原前建立復原點。</small>
    ${c.revive>0&&html`<p class="le-warn">這份備份會復原已刪除的項目。</p>`}
  </div>`;
}
function BackupSession({c,local,close}){
  const [mode,change]=useState(local||!c?.allow.includes('update')?'read':'save');
  const [rows,setRows]=useState(null),[chosen,choose]=useState(null),[post,setPost]=useState(null),[plan,planSet]=useState(null);
  const [pass,set]=useState(''),[twice,setTwice]=useState(''),[err,warn]=useState(''),[busy,setBusy]=useState(false);
  const [photos,include]=useState(false),owner=useRef(me.peek()),controller=useRef(null);
  const locked=useRef(false);
  if(!controller.current)controller.current=new AbortController();
  const signal=controller.current.signal,access=!local&&remote(c,signal);
  const creating=mode==='save',reading=local||chosen;
  const allowed=!!local||c.allow.includes(creating?'update':'read');
  useEffect(()=>()=>controller.current.abort(),[]);
  const switchMode=v=>{
    if(locked.current)return;
    change(v);set('');setTwice('');setRows(null);choose(null);setPost(null);planSet(null);warn('');
  };
  const guard=()=>{
    if(signal.aborted||owner.current!==me.peek())throw Error('請重新開啟備份。');
    if(!local)access.check(creating?'update':'read');
    checkWallet();
  };
  const run=async e=>{
    e.preventDefault();
    if(locked.current)return;
    locked.current=true;setBusy(true);warn('');
    try{
      guard();
      if(plan){
        const r=await plan.apply(guard);
        toast(`加回 ${r.add} 筆，更新 ${r.upd} 筆，補回 ${r.photos} 張照片`,{undo:true,icon:'check-circle'});
        close();
      }else if(post){
        await post.upload();guard();
        toast('已建立一份獨立的 WebDAV 加密備份',{icon:'check-circle'});
        close();
      }else if(creating){
        if(pass!==twice)throw Error('兩次輸入的密碼不同。');
        const packet=await access.prepare(pass,photos);
        guard();setPost(packet);set('');setTwice('');
      }else if(reading){
        const j=local?await openAll(new Uint8Array(await local.arrayBuffer()),pass):await access.read(chosen,pass);
        guard();set('');planSet(previewRestore(j));
      }else{
        const versions=await access.list();
        guard();setRows(versions);
      }
    }catch(x){
      if(!signal.aborted)warn(x.message||'無法完成這一步，請再試一次。');
    }finally{locked.current=false;if(!signal.aborted)setBusy(false);}
  };
  const submit=plan?'確認還原':post?'確認上傳':creating?'加密並預覽':reading?'打開':'讀取備份清單';
  return html`<form class="le-form le-backup-session" onSubmit=${run}>
    ${!local&&!busy&&!plan&&!post&&html`<${Seg} block size="s" label="備份操作" options=${[{v:'save',label:'建立備份'},{v:'read',label:'查看版本'}]} value=${mode} onChange=${switchMode}/>`}
    ${!allowed?html`<p class="cz-dim">請在「連線權限」開啟${creating?'寫入檔案':'讀取檔案'}，再${creating?'建立備份':'查看版本'}。</p>`:
      plan?html`<${RestorePreview} plan=${plan}/>`:post?html`
      <div class="le-restore-preview">
        <h3>確認 WebDAV 備份</h3>
        <p>${post.count} 筆 · ${post.photos?'含照片':'不含照片'} · ${sizeText(post.size)}</p>
        <small>${c.name} / ${post.path}</small>
        <p>只新增這份加密檔案，不會覆蓋舊版本。</p>
      </div>`:creating?html`
      <p>只備份錢包，包含已解鎖的私密帳本。備份密碼不會送到伺服器，遺失後無法還原。</p>
      <${Password} label="備份密碼" value=${pass} set=${set}/>
      <${Password} label="再輸入一次" value=${twice} set=${setTwice}/>
      <${Field} label="附上卡面和收據等照片" row><${Toggle} label="附上照片" on=${photos} onChange=${include}/></${Field}>
      <small class="cz-dim">密碼至少 8 個字。照片合計限 32 MB。</small>`:reading?html`
      ${chosen&&html`<p>${formatted(chosen.at)} · ${sizeText(chosen.size)}</p>`}
      <${Password} label="備份密碼" value=${pass} set=${set}/>
      <small class="cz-dim">先解密檢查，在你確認後才還原。</small>`:html`
      <small class="cz-dim">只列出此連線下 CheeseMoney 資料夾中的錢包版本。</small>
      ${rows&&html`<${Versions} rows=${rows} select=${x=>{choose(x);warn('');}}/>`}`}
    ${err&&html`<p class="le-warn" role="alert">${err}</p>`}
    <footer>${(plan||post||chosen)&&html`<${Btn} disabled=${busy} onClick=${()=>switchMode(mode)}>重新選擇</${Btn}>`}
      <span class="sp"/><${Btn} type="submit" kind="primary" busy=${busy}
        disabled=${!allowed||!plan&&!post&&(creating?(!pass||!twice):reading&&!pass)}>${submit}</${Btn}>
    </footer>
  </form>`;
}
function BackupPanel({close,local,owner}){
  const all=connections.value.filter(c=>c.service==='webdav');
  const [id,pick]=useState(all[0]?.id||''),c=all.find(x=>x.id===id)||all[0];
  if(owner!==me.value||shut()||store.all('lbook').some(bookShut))return html`<p>帳號已變更或錢包已上鎖。請解鎖後重新開啟。</p>`;
  if(local)return html`<${BackupSession} close=${close} local=${local}/>`;
  if(localOnly())return html`<p>純本機模式已開啟，請使用本機加密備份。</p>`;
  if(!c)return html`<div class="le-form">
    <p>用自己的 WebDAV 空間保存加密版本，每次都由你決定何時上傳或還原。</p>
    <${Btn} icon="plus" onClick=${()=>openSettings()}>連接 WebDAV</${Btn}>
  </div>`;
  return html`<div class="le-form le-cloud-backup">
    ${all.length>1&&html`<${Field} label="儲存位置"><${Select} label="WebDAV 連線" value=${c.id} onChange=${pick}
      options=${all.map(x=>({v:x.id,label:x.name}))}/></${Field}>`}
    <div class="le-acts"><small>${all.length===1&&c.name+' · '}${new URL(c.config.url).host} · ${c.config.folder||'根目錄'}</small>
      <${Btn} size="s" kind="plain" onClick=${()=>openSettings(c)}>連線權限</${Btn}></div>
    <${BackupSession} key=${JSON.stringify([c.id,c.config,c.allow,c.secrets])} c=${c} close=${close}/>
  </div>`;
}
export function openCloud(local=null){
  const owner=me.peek();
  return sheet(({close})=>html`<${BackupPanel} local=${local} close=${close} owner=${owner}/>`,
    {title:local?'還原備份':'WebDAV 加密備份',sub:local?.name,icon:local?'upload':'cloud-arrow-up',size:'s'}).done;
}
