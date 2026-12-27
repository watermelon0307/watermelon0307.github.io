import {html,useState,useLayoutEffect,useRef} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {today} from '../../core/time.mjs';
import {Btn,Input,Img,Field,Seg,Toggle,sheet,toast,download,pickFiles} from '../../core/ui.mjs';
import {choices,sealReceipts,readReceipts,putReceipts} from './book-receipts.mjs';
import {nameOf,fmt,veiled} from './data.mjs';
import {me} from '../../core/account.mjs';
import {scrubBankText} from './bank-model.mjs';
import {bookShut,shut} from './lock.mjs';

function Preview({blob}){
  const [url,set]=useState('');
  useLayoutEffect(()=>{
    const u=URL.createObjectURL(blob);
    set(u);return ()=>URL.revokeObjectURL(u);
  },[blob]);
  return url&&html`<img src=${url} alt="預覽收據"/>`;
}
function Proofs({b:source,close,file:initial=null,user}){
  const [mode,tab]=useState(initial||source.role==='view'?'in':'out'),[marked,set]=useState(new Set());
  const [pass,write]=useState(''),[confirm,writeAgain]=useState(''),[ok,accept]=useState(false);
  const [busy,wait]=useState(false),[error,warn]=useState(''),[plan,stage]=useState(null),[file,pick]=useState(initial);
  const b=source||plan?.book;
  const active=useRef(true);
  useLayoutEffect(()=>()=>{active.current=false;},[]);
  if(user!==me.value||shut()||veiled()||b&&(bookShut(b)||store.get(b.id)!==b))return html`<p>帳本已變動或上鎖，請重新開啟。</p>`;
  const outgoing=mode==='out',alive=()=>active.current&&user===me.peek()&&!shut()&&!veiled();
  const rows=outgoing?choices(b).map(e=>({e})):plan?.rows||[];
  const change=v=>{
    if(busy)return;
    tab(v);warn('');write('');writeAgain('');stage(null);pick(null);set(new Set());accept(false);
  };
  const choose=async()=>{
    const [f]=await pickFiles({accept:'.cproof,application/octet-stream'});
    if(f&&alive()){pick(f);warn('');stage(null);set(new Set());}
  };
  const submit=async e=>{
    e.preventDefault();
    if(busy)return;
    wait(true);warn('');
    try{
      const selection=rows.filter(({e})=>marked.has(e.id));
      if(outgoing){
        if(!ok)throw Error('請先確認收據內容。');
        if(pass!==confirm)throw Error('兩次輸入的密碼不同。');
        const f=await sealReceipts(b,selection.map(x=>x.e),pass,alive);
        if(!alive())return;
        download(f,'共同收據-'+today()+'.cproof');close();toast('已存成加密檔，請分開提供檔案和密碼。');
      }else if(!plan){
        if(!file)throw Error('請選擇收據檔。');
        const result=await readReceipts(b,file,pass,alive);
        if(alive()){stage(result);write('');}
      }else{
        const n=await putReceipts(b,selection,alive);
        if(alive()){close(b.id);toast('已附上 '+n+' 張收據',{undo:true});}
      }
    }catch(e){if(alive())warn(e.message||'無法處理這份檔案。');}
    finally{if(alive())wait(false);}
  };
  return html`<form class="le-form" onSubmit=${submit}>
    ${initial&&plan&&html`<strong translate="no">${b.title}</strong>`}
    ${!initial&&b.role!=='view'&&html`<${Seg} block label="共用收據" value=${mode} onChange=${change}
      options=${[{v:'out',label:'選取收據'},{v:'in',label:'匯入收據'}]}/>`}
    <p class="cz-dim">${outgoing?'只會打包你勾選的收據和對應交易的日期、金額及幣別。每次最多 30 張，合計 12 MB。':'先匯入共同帳本，再開啟另存的收據檔。原有照片會保留。'}</p>
    ${!outgoing&&!initial&&html`<${Btn} icon="upload" disabled=${busy} onClick=${choose}>${file?scrubBankText(file.name).slice(0,60):'選擇加密收據檔'}</${Btn}>`}
    ${plan&&html`<p>可附上 ${rows.length} 張，略過 ${plan.skipped} 張已存在或資料不符的收據。</p>`}
    ${outgoing&&!rows.length&&html`<p>這本帳還沒有自己加入的收據照片。</p>`}
    ${rows.length>0&&html`<div class="le-proof-list">${rows.map(({e,blob})=>html`<div key=${e.id}>
      <${Field} row label=${nameOf(e)} hint=${e.date+' · '+fmt(e.amount,e.currency)}>
        <${Toggle} label=${'選取 '+nameOf(e)} on=${marked.has(e.id)} disabled=${busy} onChange=${on=>{
          const next=new Set(marked);if(on)next.add(e.id);else next.delete(e.id);
          set(next);accept(false);warn('');
        }}/>
      </${Field}>
      <details open=${marked.has(e.id)}><summary>檢查照片</summary>
        ${blob?html`<${Preview} blob=${blob}/>`:html`<${Img} id=${e.receipt} alt="收據"/>`}
      </details>
    </div>`)}</div>`}
    ${outgoing&&rows.length>0&&html`<${Field} row label="已遮住卡號、驗證資料和個人資訊">
      <${Toggle} label="確認照片內容" on=${ok} disabled=${busy} onChange=${accept}/>
    </${Field}>`}
    ${!plan&&(!outgoing||rows.length>0)&&html`<${Field} label="檔案密碼">
      <${Input} aria-label="檔案密碼" type="password" autocomplete="off" placeholder="至少 8 個字" value=${pass} onInput=${write}/>
    </${Field}>`}
    ${outgoing&&rows.length>0&&html`<${Field} label="再輸入一次"><${Input} type="password" autocomplete="off"
      aria-label="再輸入一次" value=${confirm} onInput=${writeAgain}/></${Field}>`}
    ${error&&html`<p class="le-warn" role="alert">${error}</p>`}
    <footer><span class="sp"/><${Btn} type="submit" kind="primary" busy=${busy} disabled=${outgoing?!ok||!marked.size||!pass||!confirm:plan?!marked.size:!file||!pass}>
      ${outgoing?'存成加密檔':plan?'附上所選照片':'打開並預覽'}</${Btn}></footer>
  </form>`;
}
export function shareReceipts(b,file=null){
  if(shut()||veiled()||bookShut(b)||!b&&!file)return toast('請先解鎖並顯示金額。');
  const user=me.peek();
  return sheet(({close})=>html`<${Proofs} b=${b} file=${file} user=${user} close=${close}/>`,{title:'共用收據',privateArea:'money',sub:b?.title,icon:'receipt',size:'s'}).done;
}
