// 記帳的各種入口：打一句話、用說的、拍照或截圖、電子發票、一次好幾筆。
// 只有「打字、看得出是一筆」會直接記；其他都先給你看過，按了才存。
import { html, useState, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, addDays } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Input, sheet, menu, toast, pickFiles } from '../../core/ui.mjs';
import { activeTarget, withTarget } from './capture-target.mjs';
import { me } from '../../core/account.mjs';
import { listen, canListen } from '../../core/speech.mjs';
import * as L from './data.mjs';
import { duplicate } from './duplicate.mjs';
import { iconFor } from './parts.mjs';
import { openEntry } from './form.mjs';
import { validDate, needsTime } from './checks.mjs';
import { pickStatement, receiveNote, screen } from './deferred.mjs';
import { route, split } from '../../core/router.mjs';
import { lock, shut } from './lock.mjs';
import { put, needsReview, foreign } from './capture-rows.mjs';

/** 常記的：最近兩個月同樣名稱、同樣金額記過三次以上 */
export function often(n = 4) {
  if(L.veiled())return [];
  const groups=new Map(), to=today(), from=addDays(to,-60);
  const accounts=new Set(L.accounts().map(a=>a.id));
  for(const e of store.all('expense',{archived:false})){
    if(e.type!=='out'||!e.title||e.date<from||e.date>to||e.fixId||e.bookId||e.split||e.invoice||
       e.orderId||e.adjust||e.settle||L.feeParent(e)||e.account&&!accounts.has(e.account)||!L.readable(e))continue;
    const key=JSON.stringify([e.title,e.shop||'',e.amount,e.currency,e.account||'']);
    const group=groups.get(key)||{n:0,e};
    group.n++;
    if(e.date>=group.e.date)group.e=e;
    groups.set(key,group);
  }
  return [...groups.values()].filter(g=>g.n>2).sort((a,b)=>b.n-a.n).slice(0,n).map(g=>g.e);
}

function repeatTitle(e,rows){
  if(!rows.some(r=>r!==e&&r.title===e.title&&r.amount===e.amount&&r.currency===e.currency))return e.title;
  return [e.title,e.shop,store.get(e.account)?.title||'不指定'].filter(Boolean).join(' · ');
}
function repeat(e){
  if(L.veiled()||!L.readable(e)||store.get(e.id)!==e)return;
  const row={type:'out',date:today(),title:e.title,amount:e.amount,currency:e.currency,
    category:e.category,account:e.account,shop:e.shop||'',tags:e.tags,need:e.need??null};
  if(duplicate(row))return openBatch([row],{title:'可能重複記帳'});
  try{
    const saved=L.save(row);
    toast(`${e.title} ${L.fmt(saved.amount,saved.currency)}`,{undo:true,icon:'check-circle'});
  }catch(err){toast(err.message,{tone:'warn'});}
}

// ── 記帳列 ──
export function Capture({ home, shortcuts, preview, voice, done, scope=null } = {}) {
  const [t, set] = useState(''), [hear, setHear] = useState(null), box = useRef();
  // 遮住金額時，離開首頁輸入欄就收起草稿。繼續編輯前不能直接送出看不見的內容。
  const [editing, edit] = useState(false), veil=home&&L.veiled();
  const covered=veil&&!editing&&!hear&&!!t.trim(), l=veil?[]:often();
  const active=useRef(true),serial=useRef(0),[reading,busy]=useState(false);
  useLayoutEffect(()=>()=>{active.current=false;},[]);
  // 只在開始輸入時載入分詞和日期字典。等候期間改字、離開、換帳戶或上鎖都取消這次送出。
  const change=value=>{serial.current++;busy(false);set(value);};
  const prepare=()=>{import('./read.mjs').catch(()=>{});};
  const reader=async()=>{
    const id=++serial.current,owner=me.peek().id,gate=lock.peek(),hash=location.hash;
    const page=route.peek(),side=split.peek(),currency=L.base(),account=L.useAcc(),masked=L.veiled();
    busy(true);
    const loaded=await import('./read.mjs').catch(()=>null);
    if(!active.current||serial.current!==id)return;
    busy(false);
    if(owner!==me.peek().id||gate!==lock.peek()||hash!==location.hash||page!==route.peek()||
       side!==split.peek()||currency!==L.base()||account!==L.useAcc()||masked!==L.veiled()||!activeTarget(scope))return;
    if(!loaded)toast('文字辨識尚未載入，請確認連線或改用「記一筆」。',{tone:'warn'});
    return loaded;
  };
  useEffect(() => () => hear?.stop(), [hear]);
  const review=(rows,o)=>openBatch(rows,{origin:voice?'voice':'text',...o,preview,scope}).then(n=>{if(n&&done)done(n);});
  const go=async(text=t)=>{
    if(!activeTarget(scope)||hear||reading)return;
    if(covered){box.current?.focus();return;}
    if(!text.trim())return openEntry(withTarget({},scope));
    const rules=await reader();
    if(!rules)return;
    const {dateProblem,readMany}=rules;
    const invalid=dateProblem(text);
    if(invalid)return toast(invalid,{tone:'warn'});
    const rows=readMany(text,scope?.currency,scope?.date);
    if(!rows.length){
      if(preview)return toast('找不到已發生的交易。請輸入用途與金額，例如「午餐 120」。');
      openEntry(withTarget({title:text.trim().slice(0,40)},scope));set('');return;
    }
    const first=rows[0];
    if(!preview&&!scope&&rows.length===1&&!first.reviewLanguage&&!foreign(first)&&validDate(first.date)&&!needsTime(first)&&!needsReview(first)&&
       !duplicate({...first,account:first.account||L.useAcc()})&&(first.category||first.type!=='out')){
      try{
        const e=put(first);set('');
        toast(`${first.type==='in'?'收入':first.type==='move'?'轉帳':L.nameOf(e)} ${L.fmt(e.amount,e.currency)}`,
          {undo:true,icon:'check-circle',action:{label:'改',run:()=>openEntry({id:e.id})}});
      }catch(e){toast(e.message,{tone:'warn'});}
    }else{
      set('');review(rows,{title:`看一下這 ${rows.length} 筆`});
    }
  };
  const mic=async()=>{
    if(hear){hear.stop();return;}
    if(reading)return;
    if(!canListen()){
      box.current?.focus();
      return toast('這個瀏覽器沒有語音辨識，請使用鍵盤聽寫或直接輸入。');
    }
    try{
      prepare();
      const h=await listen({who:'ledger',onText:x=>set(x)});
      if(!active.current){h.stop();await h.done;return;}
      setHear(h);
      const text=await h.done;
      if(!active.current||!activeTarget(scope))return;
      setHear(null);
      if(!text)return;
      set(text);
      const rules=await reader();
      if(!rules)return;
      const invalid=rules.dateProblem(text);
      if(invalid){toast(invalid,{tone:'warn'});return;}
      const rows=rules.readMany(text,scope?.currency,scope?.date);
      if(!rows.length){toast('沒聽出金額，改一下再按送出');return;}
      set('');
      review(rows,{origin:'voice',title:rows.length>1?'聽到 '+rows.length+' 筆':'聽到這一筆',say:text});
    }catch(e){
      if(active.current){setHear(null);toast(e.message||'現在不能用語音',{tone:'warn'});}
    }
  };
  useEffect(()=>{if(voice) mic(); else if(preview) box.current?.focus();},[]);
  const more = (e) => menu(e.currentTarget, [{ label: '拍收據、發票', icon: 'camera', run: () => openScan('photo',null,scope) }, { label: '付款截圖', icon: 'image', run: () => openScan('shot',null,scope) }, {label:'收據文字',icon:'receipt',run:()=>openReceiptText(scope)}, { label: '一次好幾筆', icon: 'table', run: () => openBatch([], { title: '一次好幾筆', scope }) }, !scope&&{ label: '匯入電子發票明細', icon: 'receipt', run: importInvoices },
    !scope&&{label:'電子收據、聊天或通知',icon:'mail',run:()=>receiveNote()}].filter(Boolean), { title: '其他記法' });
  return html`<section class="le-cap">
    ${shortcuts || home && html`<div class="le-quick">
      <${Btn} icon="plus" kind="primary" onClick=${()=>openEntry()}>記一筆</${Btn}>
      <${Btn} icon="camera" kind="plain" onClick=${()=>openScan('photo')}>拍照記帳</${Btn}>
      <${Btn} icon=${hear?'square':'mic'} kind="plain" onClick=${mic}>${hear?'停止聽':'語音記帳'}</${Btn}>
      <${Btn} icon="upload" kind="plain" onClick=${()=>pickStatement()}>匯入帳單</${Btn}>
    </div>`}
    <form onSubmit=${(e) => { e.preventDefault(); go(); }}><${Input} inputRef=${box} value=${covered?'':t}
      onInput=${change} onFocus=${()=>{edit(true);prepare();}} onBlur=${()=>edit(false)} autocomplete="off"
      placeholder=${hear?'正在聽，說完按一下停':covered?'繼續記帳':veil?'輸入用途與金額':'午餐 120、昨天計程車 230'}
      aria-label="記一筆，用一句話" enterkeyhint="done" maxlength="300" />
      ${t.trim() && !hear ? html`<${IconBtn} n=${covered?'pencil':'corner-down-left'} disabled=${reading} label=${reading?'辨識中':covered?'繼續記帳':'記下來'}
        onPointerDown=${e=>{if(veil&&!covered)e.preventDefault();}} onClick=${() => go()} class="is-go" />` : (home?!!shortcuts:canListen()) && html`<${IconBtn} n=${hear ? 'square' : 'mic'} label=${hear ? '停止聽' : home?'語音記帳':'用說的'} on=${!!hear} onClick=${mic} />`}<${IconBtn} n=${home?"dots-three":"camera"} label="拍照、截圖、一次好幾筆" onClick=${more} /></form>
    ${!preview && l.length > 0 && !t && html`<div class="le-often" role="group" aria-label="常記的">${l.map((e) => html`<button type="button" key=${e.id} class="cz-chip" onClick=${()=>repeat(e)}><${Icon} n=${iconFor(e).icon} />${repeatTitle(e,l)}<b>${L.fmt(e.amount, e.currency)}</b></button>`)}</div>`}</section>`;
}

// 在載入批次表單之前也要核對帳號和幣別，避免把上一個帳戶的草稿帶到新畫面。
const Batch=screen(()=>import('./batch.mjs'),'Batch');
export function openBatch(rows,o={}) {
  const owner=me.peek().id,base=L.base();
  return sheet(({close})=>{
    const valid=owner===me.value.id&&base===L.base()&&activeTarget(o.scope)&&!o.signal?.aborted;
    useLayoutEffect(()=>{if(!valid)close(null);},[valid]);
    return valid?html`<${Batch} rows=${rows} o=${o} close=${close}/>`:null;
  },{title:o.title||'一次好幾筆',icon:'list-checks',size:'l',privateArea:'money'}).done;
}

// ── 拍照、截圖 ── 先找電子發票的 QR Code（離線就能讀）；沒有的話，有開放才傳給看得懂圖片的模型
export async function openReceiptText(scope=null){
  const owner=me.peek().id;
  const {receiptPaste}=await import('./receipt-paste.mjs');
  if(!activeTarget(scope)||owner!==me.peek().id)return;
  receiptPaste(scope,({row,assumedDate})=>{
    if(!activeTarget(scope)||owner!==me.peek().id||L.veiled())return;
    openBatch([row],{origin:'text',scope,title:'核對收據',note:assumedDate?'未讀到明確日期，請核對交易日期。':'請核對金額、日期與幣別。'});
  });
}
export async function openScan(kind,input,scope=null) {
  if(!activeTarget(scope))return;
  const owner=me.peek().id;
  const fs=Array.isArray(input)?input:await pickFiles({accept:'image/*',multiple:true});
  if(!fs.length||shut()||owner!==me.peek().id)return;
  const {scanPhotos}=await import('./scan-photo.mjs');
  if(owner===me.peek().id&&activeTarget(scope))return scanPhotos(fs,kind,
    (rows,opt)=>openBatch(rows,{...opt,scope}),r=>openEntry(withTarget(r,scope)),scope);
}

// ── 電子發票明細 ── 在財政部平台登入下載後匯進來，密碼不經過芝芝
export const importInvoices = () => sheet(({ close }) => {
  const owner=useRef(me.peek().id),alive=useRef(true),[busy,setBusy]=useState(false);
  useEffect(()=>()=>{alive.current=false;},[]);
  const active=()=>alive.current&&me.peek().id===owner.current&&!shut();
  const go=async()=>{
    if(!active()||busy)return;
    setBusy(true);
    try{
      const [f]=await pickFiles({accept:'.csv,.txt,text/csv,text/plain'});
      if(!f||!active())return;
      const {readInvoiceReport,invoiceMaxBytes,toRow}=await import('./invoice.mjs');
      if(!active())return;
      if(f.size>invoiceMaxBytes)throw Error('檔案超過 12 MB，請依月份分檔。');
      const raw=new Uint8Array(await f.arrayBuffer());
      if(!active())return;
      let text;
      try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw);}
      catch{text=new TextDecoder('big5',{fatal:true}).decode(raw);}
      const report=readInvoiceReport(text);
      const summary=[['作廢',report.cancelled],['無效發票',report.invalid],['同號內容不符',report.conflicts],
        ['檔內重複',report.repeated],['無法對應的品項',report.omitted]].filter(([,n])=>n).map(([label,n])=>label+' '+n);
      if(!report.rows.length)throw Error(summary.length?'沒有可匯入的發票。'+summary.join(' · '):'這個檔案不是電子發票明細');
      const names=new Map();
      for(const e of store.all('expense'))if(e.vat&&e.shop&&L.readable(e))names.set(e.vat,e.shop);
      const options={guess:L.classifier(),cur:'TWD',shopFor:id=>names.get(id)||''};
      const rows=report.rows.sort((a,b)=>b.date.localeCompare(a.date)).map(x=>toRow(x,options));
      const had=rows.filter(r=>duplicate(r)).length;
      if(had)summary.push('疑似重複 '+had+' 筆');
      close();
      openBatch(rows,{origin:'invoice',title:`${rows.length} 張發票`,note:summary.join(' · ')});
    }catch(e){if(active())toast(e instanceof TypeError?'無法讀取這個編碼，請另存 UTF-8 或 Big5。':e.message,{tone:'warn'});}
    finally{if(alive.current)setBusy(false);}
  };
  return html`<div class="le-inv"><ol><li>到財政部「電子發票整合服務平台」登入，查手機條碼載具的消費明細。</li><li>下載 CSV 檔。</li><li>回來選那個檔案，看過再記。</li></ol><p class="cz-dim">登入和授權都在財政部網站上做，芝芝不會拿到你的密碼。紙本發票直接拍 QR Code 就可以。</p><footer><${Btn} onClick=${() => window.open('https://www.einvoice.nat.gov.tw/', '_blank', 'noopener')}>打開平台</${Btn}><span class="sp" /><${Btn} kind="primary" icon="upload" busy=${busy} onClick=${go}>選檔案</${Btn}></footer></div>`; }, { title: '匯入電子發票明細', icon: 'receipt', size: 's', center: true });
