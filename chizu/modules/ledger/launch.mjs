// 系統分享與「用其他應用打開」只給獨立錢包接收。先問使用者，再交給對應的本機預覽處理。
import {signal,effect,html,useState,useEffect,useRef,useLayoutEffect} from '../../core/lib.mjs';
import {Btn,IconBtn,toast,sheet,pickFiles} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {go,route,split} from '../../core/router.mjs';
import {offline,offlineNote,update,online} from '../../shell/state.mjs';
import {shut,lock} from './lock.mjs';
import {pickStatement} from './deferred.mjs';
import {scrubBankText} from './bank-model.mjs';
import {veiled} from './data.mjs';

const current=signal(null);
const limit='最多 6 個檔案，合計 25 MB。請分批匯入。';
const expired='分享已過期或內容無法讀取。可從「匯入帳單」重新選擇檔案。';
const types={
  book:'共同帳本',proof:'加密收據',photo:'收據或截圖',sheet:'交易明細',words:'文字',mail:'電子收據'
};
function kind(f,local){
  if(local&&/\.txt$/i.test(f.name))return 'sheet';
  if(/\.cbook$/i.test(f.name))return 'book';
  if(/\.cproof$/i.test(f.name))return 'proof';
  if(/^image\/(png|jpe?g|webp|heic|heif|avif|gif|bmp)$/i.test(f.type)||
    (!f.type||f.type==='application/octet-stream')&&/\.(png|jpe?g|webp|heic|heif|avif|gif|bmp)$/i.test(f.name))return 'photo';
  if(/\.(xlsx|csv|tsv|pdf|jsonl?|ndjson|ofx|qfx|qif|xml|mt940|sta)$/i.test(f.name))return 'sheet';
  if(/\.eml$/i.test(f.name)||f.type==='message/rfc822')return 'mail';
  if(/\.txt$/i.test(f.name)||f.type==='text/plain')return 'words';
  return '';
}
function discard(x){
  if(current.peek()!==x)return;
  // 已選檔案在頁面結束前有清除回呼。清空時就釋放 File，不等到離開頁面。
  x.parts=[];
  current.value=null;
}
function collect(id){
  const worker=navigator.serviceWorker?.controller;
  if(!worker||!window.MessageChannel||!/^[0-9a-f]{32}$/.test(id))return null;
  return new Promise(resolve=>{
    const {port1,port2}=new MessageChannel();
    const done=value=>{port1.close();clearTimeout(stop);resolve(value);};
    const stop=setTimeout(()=>done(null),4000);
    port1.onmessage=e=>done(e.data);
    worker.postMessage({type:'cz-wallet-collect',id},[port2]);
  });
}
// 使用者只選一份帳單時，保留首頁直接開啟欄位預覽的流程。多檔先列出，選擇後才讀取。
const attachments='.csv,.tsv,.txt,.xlsx,.pdf,.json,.jsonl,.ndjson,.qif,.ofx,.qfx,.mt940,.sta,.xml,.eml,.cbook,.cproof,text/csv,application/json,image/*';
function fileContext(){
  const owner=me.peek().id,page=route.peek(),gate=lock.peek(),side=split.peek(),hash=location.hash;
  return ()=>owner===me.peek().id&&page===route.peek()&&gate===lock.peek()&&side===split.peek()&&hash===location.hash&&!veiled();
}
export async function selectWalletFiles(source){
  if(veiled())return toast('顯示金額後才能預覽檔案。');
  const active=fileContext();
  const files=await pickFiles({accept:attachments,multiple:true});
  if(!active())return;
  return offerWalletFiles(files,source);
}
export function offerWalletFiles(files,source){
  if(!files.length||shut())return;
  try{return receiveWallet({files},source);}
  catch(e){toast(e.message,{tone:'warn'});}
}

const bookJSON=async file=>/\.json$/i.test(file.name)&&
  /^\s*\{\s*"app"\s*:\s*"chizu-ledger"/.test(await file.slice(0,160).text());
async function openStatement(file){
  const active=fileContext();
  try{
    const isBook=await bookJSON(file);
    if(!active()||current.peek())return;
    if(isBook)return stagePacket([{file,type:'book'}],{local:true,hub:false,skip:0});
    return await pickStatement(file,{beforePreview:()=>active()&&!current.peek()});
  }catch(e){if(active())toast(e.message||expired,{tone:'warn'});}
}
export function receiveWallet({files=[],words=''},source='share'){
  const local=source!=='share';
  if(local&&veiled())throw Error('顯示金額後才能預覽檔案。');
  if(files.length>6||files.reduce((n,f)=>n+f.size,0)>25*1024*1024||words.length>100000)throw Error(limit);
  const parts=files.map(file=>({file,type:kind(file,local)})).filter(x=>x.type);
  const skip=files.length-parts.length;
  if(words.trim())parts.push({type:'words',words});
  if(!parts.length)throw Error(local?'請選擇支援的帳單、圖片或郵件檔。':'請分享收據、文字、郵件、共同帳本或支援的帳單。');
  if(current.peek())throw Error(current.peek().local?'請先預覽或清空已選檔案。':'先處理或捨棄前一份分享，再開啟新的檔案。');
  if(source==='home'&&files.length===1&&parts[0].type==='sheet')return openStatement(files[0]);
  stagePacket(parts,{local,hub:source==='import',skip});
}
function stagePacket(parts,{local,hub,skip}){
  const packet={owner:me.peek().id,parts,local,hub,skip,until:Date.now()+120000};
  current.value=packet;
  const clear=setTimeout(()=>discard(packet),120000);
  let unlocked=false;
  const off=effect(()=>{
    if(current.value!==packet){clearTimeout(clear);queueMicrotask(()=>off());return;}
    if(me.value.id!==packet.owner||unlocked&&shut()||local&&veiled())discard(packet);
    else if(!shut())unlocked=true;
  });
  if(!local&&location.hash!=='#/ledger')go('#/ledger');
  if(shut())toast('已收到分享，兩分鐘內解鎖錢包後可查看。');
}
export async function startWallet(token){
  const owner=me.peek().id;
  addEventListener('pagehide',()=>{const x=current.peek();if(x)discard(x);});
  if(window.launchQueue?.setConsumer)window.launchQueue.setConsumer(async x=>{
    if(!x.files?.length)return;
    const before=me.peek().id;
    try{
      const files=await Promise.all(x.files.map(h=>h.getFile()));
      if(before===me.peek().id)receiveWallet({files});
    }catch(e){toast(e.message||expired);}
  });
  if(!token)return;
  try{
    if(token==='limit')throw Error(limit);
    const packet=await collect(token);
    if(owner!==me.peek().id||!packet)throw Error(expired);
    receiveWallet(packet);
  }catch(e){toast(e.message||expired);}
}
export function MoneyPickup({hub=false}={}){
  const x=current.value,[busy,set]=useState(false),[,refresh]=useState(0);
  const region=useRef(null),local=x?.local;
  useLayoutEffect(()=>{
    if(!local||x.hub!==hub)return;
    region.current?.focus();
    const clear=()=>discard(x);
    addEventListener('pagehide',clear);
    return ()=>{removeEventListener('pagehide',clear);clear();};
  },[hub,x]);
  if(!x||x.hub!==hub||x.owner!==me.value.id||shut())return null;
  if(veiled())return html`<section class="le-card">有新的分享。請顯示金額後查看。<${Btn} onClick=${()=>discard(x)}>捨棄分享</${Btn}></section>`;
  const valid=()=>!veiled()&&current.peek()===x&&x.owner===me.peek().id&&Date.now()<=x.until;
  const check=()=>{if(!valid())throw Error(expired);};
  const remove=part=>{
    x.parts=x.parts.filter(z=>z!==part&&!(part.all&&part.type===z.type));
    if(!x.parts.length)discard(x);
    else refresh(n=>n+1);
  };
  const review=async part=>{
    if(busy)return;
    set(true);
    try{
      check();
      const {type,file}=part;
      // JSON 也可用來交換共同帳本。選擇預覽後才讀檔頭，避免把帳本拆成一般帳單。
      const json=type==='sheet'&&await bookJSON(file);
      check();
      let opened;
      if(type==='book'||json){
        const {readBook}=await import('./book-files.mjs');check();
        opened=await readBook(null,file,check);
        if(!opened)return;
      }else if(type==='proof'){
        const {shareReceipts}=await import('./book-proof-page.mjs');check();
        opened=await shareReceipts(null,file);
        if(!opened)return;
      }else if(type==='photo'){
        const {openScan}=await import('./capture.mjs');check();
        const photos=part.all?x.parts.filter(f=>f.type==='photo').map(f=>f.file):[file];
        if(!await openScan('shot',photos,null,valid))return;
      }else if(type==='sheet'){
        const {importCSV}=await import('./io.mjs');check();
        if(!await importCSV(file,{reconcile:!local,beforePreview:valid}))return;
      }else{
        const {incoming}=await import('./incoming.mjs'),{readMail,maxMail}=await import('./receipt-inbox.mjs');
        if(file&&file.size>maxMail)throw Error('電子收據或文字檔太大，請只分享交易段落。');
        const s=type==='mail'?readMail(new Uint8Array(await file.arrayBuffer())):part.words||await file.text();
        check();
        if(!await incoming(scrubBankText(s).slice(0,100000),type==='mail'?'mail':'chat',valid))return;
      }
      if(current.peek()===x){
        remove(part);
        if(!x.parts.length&&typeof opened==='string'&&/^lbook_[\w-]{1,50}$/.test(opened)&&x.owner===me.peek().id&&!shut()&&!veiled())
          go('#/ledger/book/'+opened);
      }
    }catch(e){if(valid())toast(e.message||expired);}
    finally{set(false);}
  };
  return html`<section class="le-card le-wallet-pickup" ref=${region} tabIndex=${local?-1:undefined}>
    <header><h2 aria-live="polite">${local?'已選檔案':'收到分享'}</h2><${Btn} kind="plain" size="s" onClick=${()=>discard(x)}>${local?'清空選取':'捨棄分享'}</${Btn}></header>
    <p class="cz-dim">只在本機暫留 2 分鐘。選擇要預覽的內容，核對後再記帳。${x.skip>0&&'另有 '+x.skip+' 個不支援的檔案。'}</p>
    ${x.parts.some(p=>p.type==='proof')&&html`<p class="cz-dim">請先匯入或解鎖對應的共同帳本。</p>`}
    ${x.parts.filter(p=>p.type==='photo').length>1&&html`<${Btn} icon="scan-line" disabled=${busy}
      onClick=${()=>review({type:'photo',all:true})}>一起預覽全部照片</${Btn}>`}
    ${x.parts.map((part,i)=>html`<div class="le-pick-row" key=${i}>
      <${Btn} icon=${part.type==='photo'?'scan-line':part.type==='book'?'book-open':'receipt'} disabled=${busy} onClick=${()=>review(part)}>
        預覽${types[part.type]}${part.file&&' · '+scrubBankText(part.file.name).slice(0,52)}
      </${Btn}>
      ${local&&html`<${IconBtn} n="x" label=${'移除第 '+(i+1)+' 個檔案'} disabled=${busy} onClick=${()=>remove(part)}/>`}
    </div>`)}
  </section>`;
}

function WalletOffline(){
  const [result,setResult]=useState(null);
  const status=offline.value,apply=update.value,connected=online.value;
  if(!offlineNote.value)return null;
  const last=result?.status===status&&!apply&&connected?result.state:null;
  const check=async()=>{
    setResult({status,state:'checking'});
    const state=await status.check();
    setResult({status:state==='unchanged'?offline.value:status,state});
  };
  const message=last==='unchanged'?'未發現新版本':last==='failed'?'檢查失敗，仍可離線使用':offlineNote.value;
  return html`<div class="le-offline" role="status">
    <strong>${message}</strong>
    ${!apply&&status?.total&&html`<progress aria-label="離線檔案" value=${status.done} max=${status.total}/>`}
    ${apply?html`<${Btn} size="s" icon="arrow-clockwise" onClick=${apply}>套用更新</${Btn}>`:
      status?.retry?(connected?html`<${Btn} size="s" onClick=${status.retry}>繼續下載</${Btn}>`:!status.autoRetry&&'請連上網路再試'):
      status?.check&&connected&&html`<${Btn} size="s" icon="arrow-clockwise" busy=${last==='checking'} onClick=${check}>檢查更新</${Btn}>`}
  </div>`;
}

export function walletEntry(){
  const solo=document.documentElement.hasAttribute('data-money');
  const installed=solo&&(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone);
  const url=new URL('../../money.html#/ledger',import.meta.url).href;
  return sheet(({close})=>{
    const [prompt,set]=useState(window.czMoneyInstall||null);
    const [Printer,put]=useState(null);
    // 面板打開後瀏覽器才決定能否安裝時，沿用 boot.js 保存的一次性提示。
    useEffect(()=>{
      if(!solo||installed)return;
      const sync=()=>set(window.czMoneyInstall||null);
      window.addEventListener('beforeinstallprompt',sync);
      window.addEventListener('appinstalled',sync);
      sync();
      return ()=>{
        window.removeEventListener('beforeinstallprompt',sync);
        window.removeEventListener('appinstalled',sync);
      };
    },[]);
    useEffect(()=>{
      let active=true;
      import('../../connect/print-choice.mjs').then(({PrintChoice})=>{if(active)put(()=>PrintChoice);}).catch(()=>{});
      return ()=>{active=false;};
    },[]);
    const install=async()=>{
      if(!prompt||prompt!==window.czMoneyInstall)return;
      set(null);delete window.czMoneyInstall;
      try{
        const result=await prompt.prompt();
        if((result?.outcome||(await prompt.userChoice)?.outcome)==='accepted')close();
      }
      catch{toast('請改用瀏覽器選單，選擇「加到主畫面」。');}
    };
    return html`<div class="le-form le-standalone">
      <div class="le-draft-title">
        <img width="58" height="58" style="border-radius:16px" src=${new URL('../../icons/money-192.png',import.meta.url).href} alt=""/>
        <div><strong>起司錢包</strong><small>CHEESE MONEY</small></div>
      </div>
      ${installed?html`<p>現在正使用獨立錢包。</p>`:!prompt&&html`<p>${solo?'從選單或分享選「加到主畫面」或「安裝」。':'先開啟獨立頁面，再從瀏覽器選單或分享加到主畫面。'}</p>`}
      <${WalletOffline}/>
      ${Printer&&html`<${Printer} manage/>`}
      <p class="cz-dim">同一儲存空間共用芝芝帳本。換裝置或 App 前，請先做加密備份。</p>
      <footer><${Btn} onClick=${()=>close()}>關閉</${Btn}><span class="sp"/>
        ${!solo?html`<a href=${url} target="_blank" rel="noopener noreferrer" class="cz-btn is-primary">開啟獨立頁面</a>`:
          prompt&&!installed&&html`<${Btn} kind="primary" onClick=${install}>安裝錢包</${Btn}>`}
      </footer>
    </div>`;
  },{title:'獨立錢包',size:'s',icon:'wallet'});
}
