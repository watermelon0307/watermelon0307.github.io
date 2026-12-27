// 系統分享與「用其他應用打開」只給獨立錢包接收。先問使用者，再交給對應的本機預覽處理。
import {signal,effect,html,useState,useEffect} from '../../core/lib.mjs';
import {Btn,toast,sheet} from '../../core/ui.mjs';
import {me} from '../../core/account.mjs';
import {go} from '../../core/router.mjs';
import {offline,offlineNote,update,online} from '../../shell/state.mjs';
import {shut} from './lock.mjs';
import {scrubBankText} from './bank-model.mjs';
import {veiled} from './data.mjs';

const current=signal(null);
const limit='最多 6 個檔案，合計 25 MB。請分批匯入。';
const expired='分享已過期或內容無法讀取。可從「匯入帳單」重新選擇檔案。';
const types={
  book:'共同帳本',proof:'加密收據',photo:'收據或截圖',sheet:'交易明細',words:'文字',mail:'電子收據'
};
function kind(f){
  if(/\.cbook$/i.test(f.name))return 'book';
  if(/\.cproof$/i.test(f.name))return 'proof';
  if(/^image\/(png|jpe?g|webp|heic|heif|avif|gif|bmp)$/i.test(f.type))return 'photo';
  if(/\.(xlsx|csv|tsv|pdf|jsonl?|ndjson|ofx|qfx|qif|xml|mt940|sta)$/i.test(f.name))return 'sheet';
  if(/\.eml$/i.test(f.name)||f.type==='message/rfc822')return 'mail';
  if(/\.txt$/i.test(f.name)||f.type==='text/plain')return 'words';
  return '';
}
function discard(x){if(current.peek()===x)current.value=null;}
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
export function receiveWallet({files=[],words=''}){
  if(files.length>6||files.reduce((n,f)=>n+f.size,0)>25*1024*1024||words.length>100000)throw Error(limit);
  const parts=files.map(file=>({file,type:kind(file)})).filter(x=>x.type);
  if(words.trim())parts.push({type:'words',words});
  if(!parts.length)throw Error('請分享收據、文字、郵件、共同帳本或支援的帳單。');
  if(current.peek())throw Error('先處理或捨棄前一份分享，再開啟新的檔案。');
  const packet={owner:me.peek().id,parts,skip:files.filter(f=>!kind(f)).length,until:Date.now()+120000};
  current.value=packet;
  const clear=setTimeout(()=>discard(packet),120000);
  let unlocked=false;
  const off=effect(()=>{
    if(current.value!==packet){clearTimeout(clear);queueMicrotask(()=>off());return;}
    if(me.value.id!==packet.owner||unlocked&&shut())discard(packet);
    else if(!shut())unlocked=true;
  });
  if(location.hash!=='#/ledger')go('#/ledger');
  if(shut())toast('已收到分享，兩分鐘內解鎖錢包後可查看。');
}
export async function startWallet(token){
  const owner=me.peek().id;
  addEventListener('pagehide',()=>{current.value=null;});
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
export function MoneyPickup(){
  const x=current.value,[busy,set]=useState(false),[,refresh]=useState(0);
  if(!x||x.owner!==me.value.id||shut())return null;
  if(veiled())return html`<section class="le-card">有新的分享。請顯示金額後查看。<${Btn} onClick=${()=>discard(x)}>捨棄分享</${Btn}></section>`;
  const check=()=>{
    if(shut()||current.peek()!==x||x.owner!==me.peek().id||Date.now()>x.until||veiled())throw Error(expired);
  };
  const review=async part=>{
    if(busy)return;
    set(true);
    try{
      check();
      const {type,file}=part;
      // JSON 也可用來交換共同帳本。選擇預覽後才讀檔頭，避免把帳本拆成一般帳單。
      const json=type==='sheet'&&/\.json$/i.test(file.name)&&
        /^\s*\{\s*"app"\s*:\s*"chizu-ledger"/.test(await file.slice(0,160).text());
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
        await openScan('shot',part.all?x.parts.filter(f=>f.type==='photo').map(f=>f.file):[file]);
      }else if(type==='sheet'){
        const {importCSV}=await import('./io.mjs');check();
        await importCSV(file,{reconcile:true});
      }else{
        const {incoming}=await import('./incoming.mjs'),{readMail,maxMail}=await import('./receipt-inbox.mjs');
        if(file&&file.size>maxMail)throw Error('電子收據或文字檔太大，請只分享交易段落。');
        const s=type==='mail'?readMail(new Uint8Array(await file.arrayBuffer())):part.words||await file.text();
        check();
        incoming(scrubBankText(s).slice(0,100000),type==='mail'?'mail':'chat');
      }
      if(current.peek()===x){
        x.parts=x.parts.filter(z=>z!==part&&!(part.all&&part.type===z.type));
        if(!x.parts.length){
          discard(x);
          if(typeof opened==='string'&&/^lbook_[\w-]{1,50}$/.test(opened)&&x.owner===me.peek().id&&!shut()&&!veiled())
            go('#/ledger/book/'+opened);
        }
        else refresh(n=>n+1);
      }
    }catch(e){toast(e.message||expired);}
    finally{set(false);}
  };
  return html`<section class="le-card le-wallet-pickup">
    <header><h2>收到分享</h2><${Btn} kind="plain" size="s" onClick=${()=>discard(x)}>捨棄分享</${Btn}></header>
    <p class="cz-dim">只在本機暫留 2 分鐘。選擇要預覽的內容，核對後再記帳。${x.skip>0&&'另有 '+x.skip+' 個不支援的檔案。'}</p>
    ${x.parts.some(p=>p.type==='proof')&&html`<p class="cz-dim">請先匯入或解鎖對應的共同帳本。</p>`}
    ${x.parts.filter(p=>p.type==='photo').length>1&&html`<${Btn} icon="scan-line" disabled=${busy}
      onClick=${()=>review({type:'photo',all:true})}>一起預覽全部照片</${Btn}>`}
    ${x.parts.map((part,i)=>html`<${Btn} key=${i} icon=${part.type==='photo'?'scan-line':part.type==='book'?'book-open':'receipt'} disabled=${busy} onClick=${()=>review(part)}>
      預覽${types[part.type]}${part.file&&' · '+scrubBankText(part.file.name).slice(0,52)}
    </${Btn}>`)}
  </section>`;
}

export function walletEntry(){
  const solo=document.documentElement.hasAttribute('data-money');
  const installed=solo&&(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone);
  const url=new URL('../../money.html#/ledger',import.meta.url).href;
  return sheet(({close})=>{
    const [prompt,set]=useState(window.czMoneyInstall||null);
    const [Printer,put]=useState(null);
    useEffect(()=>{
      let active=true;
      import('../../connect/print-choice.mjs').then(({PrintChoice})=>{if(active)put(()=>PrintChoice);}).catch(()=>{});
      return ()=>{active=false;};
    },[]);
    const install=async()=>{
      set(null);delete window.czMoneyInstall;
      try{await prompt.prompt();if((await prompt.userChoice)?.outcome==='accepted')close();}
      catch{toast('請改用瀏覽器選單，選擇「加到主畫面」。');}
    };
    return html`<div class="le-form le-standalone">
      <div class="le-draft-title">
        <img width="58" height="58" style="border-radius:16px" src=${new URL('../../icons/money-192.png',import.meta.url).href} alt=""/>
        <div><strong>起司錢包</strong><small>CHEESE MONEY</small></div>
      </div>
      ${installed?html`<p>現在正使用獨立錢包。</p>`:html`<p>${solo?'從瀏覽器的選單或分享選擇「加到主畫面」或「安裝」。':'先開啟獨立頁面，再從瀏覽器選單或分享加到主畫面。'}</p>`}
      ${offlineNote.value&&html`<div class="le-offline" role="status">
        <strong>${offlineNote.value}</strong>
        ${!update.value&&offline.value?.total&&html`<progress aria-label="離線檔案" value=${offline.value.done} max=${offline.value.total}/>`}
        ${update.value?html`<${Btn} size="s" icon="arrow-clockwise" onClick=${update.value}>套用更新</${Btn}>`:
          offline.value?.retry&&(online.value?html`<${Btn} size="s" onClick=${offline.value.retry}>繼續下載</${Btn}>`:'請連上網路再試')}
      </div>`}
      ${Printer&&html`<${Printer} manage/>`}
      <p class="cz-dim">同一儲存空間共用芝芝帳本。換裝置或 App 前，請先做加密備份。</p>
      <footer><${Btn} onClick=${()=>close()}>關閉</${Btn}><span class="sp"/>
        ${!solo?html`<a href=${url} target="_blank" rel="noopener noreferrer" class="cz-btn is-primary">開啟獨立頁面</a>`:
          prompt&&!installed&&html`<${Btn} kind="primary" onClick=${install}>安裝錢包</${Btn}>`}
      </footer>
    </div>`;
  },{title:'獨立錢包',size:'s',icon:'wallet'});
}
