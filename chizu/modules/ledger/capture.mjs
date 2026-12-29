// 記帳的各種入口：打一句話、用說的、拍照或截圖、電子發票、一次好幾筆。
// 只有「打字、看得出是一筆」會直接記；其他都先給你看過，按了才存。
import { html, useState, useRef, useEffect, useLayoutEffect, useSignal, useId } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, addDays } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, LineInput, normalizeInput, sheet, menu, toast, pickFiles } from '../../core/ui.mjs';
import { activeTarget, withTarget } from './capture-target.mjs';
import { isOn } from '../../core/registry.mjs';
import { me } from '../../core/account.mjs';
import { useDictation, canListen } from '../../core/speech.mjs';
import * as L from './data.mjs';
import { duplicate } from './duplicate.mjs';
import { iconFor } from './parts.mjs';
import { openEntry } from './form.mjs';
import { validDate, needsTime } from './checks.mjs';
import { action, openAssign, pickStatement, receiveNote, screen, viewImports } from './deferred.mjs';
import { route, split, usePane } from '../../core/router.mjs';
import { localOnly } from '../../ai/providers.mjs';
import { MoneyPickup, offerWalletFiles, selectWalletFiles } from './launch.mjs';
import { pending } from './review-data.mjs';
import { lock, shut, ready as lockReady } from './lock.mjs';
import { put, needsReview, foreign } from './capture-rows.mjs';

/** 常記的：最近兩個月同樣名稱、同樣金額記過三次以上 */
export function often(n = 4) {
  if(L.veiled())return [];
  const groups=new Map(), to=today(), from=addDays(to,-60);
  const accounts=new Set(L.accounts().map(a=>a.id));
  for(const e of L.suggestedHistory()){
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
function entryDefaults() {
  const account=L.useAcc();
  return {date:today(),base:L.base(),account,currency:L.accOf(account)?.currency};
}
function checkDefaults(from) {
  if(!from)return '';
  const now=entryDefaults(), changes=[];
  if(from.date!==now.date)changes.push('日期');
  if(from.account!==now.account)changes.push('預設帳戶');
  if(from.base!==now.base||from.account===now.account&&from.currency!==now.currency)changes.push('幣別');
  return changes.length?'送出前請核對已變更的'+changes.join('、')+'。':'';
}
export function Capture({ home, shortcuts, preview, voice, done, scope=null, draft } = {}) {
  const local=useSignal(null), line=draft||local, box=useRef();
  const [partial,say]=useState('');
  const [issue,report]=useState(''), issueId=useId();
  const {mic:hear,talk,cancelDictation}=useDictation('ledger',say,e=>toast(e.message||'現在不能用語音',{tone:'warn'}));
  const t=hear==='listening'?partial:line.value?.text||'';
  const stopLabel=hear==='waiting'?'取消準備':'停止聽';
  // 改字時沿用第一個字當下的日期與帳戶。只在確實存入後清除送出的那份。
  const set=(text,spoken=false)=>{
    report('');
    const old=line.peek();
    line.value=text?{text,from:old?.from??entryDefaults(),spoken:spoken||old?.spoken}:null;
  };
  const clearOnSave=()=>{
    const submitted=line.peek();
    return ()=>{if(line.peek()===submitted)line.value=null;};
  };
  // 遮住金額時，離開首頁輸入欄就收起草稿。繼續編輯前不能直接送出看不見的內容。
  const [editing, edit] = useState(false), veil=home&&L.veiled();
  const covered=veil&&!editing&&!hear&&!!t.trim(), l=veil||scope?.bookId?[]:often();
  const visibleIssue=!!issue&&!covered&&!hear&&!!t.trim();
  const active=useRef(true),serial=useRef(0),[reading,busy]=useState(false);
  useLayoutEffect(()=>()=>{active.current=false;},[]);
  // 只在開始輸入時載入分詞和日期字典。等候期間改字、離開、換帳戶或上鎖都取消這次送出。
  const change=value=>{cancelDictation();serial.current++;busy(false);set(normalizeInput(value));};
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
  // 包含尚在查詢瀏覽器支援的階段。切換帳戶、換頁、隱藏金額時都丟棄未完成的片段。
  useLayoutEffect(()=>{cancelDictation();say('');},
    [me.value.id,lock.value,route.value,split.value,L.veiled(),L.base(),L.useAcc(),activeTarget(scope)]);
  const review=async(rows,o)=>{
    if(o.totals&&L.veiled())return toast('金額已隱藏，請先顯示金額再核對合計。');
    const clear=clearOnSave();
    const n=await openBatch(rows,{origin:voice||line.peek()?.spoken?'voice':'text',...o,preview,scope});
    if(n){clear();done?.(n);}
  };
  const go=async(text=t)=>{
    if(!activeTarget(scope)||hear||reading)return;
    if(covered){box.current?.focus();return;}
    if(!text.trim())return openEntry(withTarget({},scope));
    const rules=await reader();
    if(!rules)return;
    const {dateProblem,readList}=rules;
    const invalid=dateProblem(text);
    if(invalid)return toast(invalid,{tone:'warn'});
    const many=text.includes('\n');
    const {rows,totals,partial,problem,missing}=readList(text,scope?.currency,scope?.date,scope?.bookId);
    if(problem){
      const el=box.current;
      if(missing&&el?.value===text){
        const lines=text.split('\n');
        const start=lines.slice(0,missing-1).reduce((n,s)=>n+s.length+1,0);
        el.focus();
        el.setSelectionRange(start,start+lines[missing-1].length);
      }
      return report(problem);
    }
    if(!rows.length){
      if(preview||many)return toast('找不到已發生的交易。請輸入用途與金額，例如「午餐 120」。');
      openEntry(withTarget({title:text.trim().slice(0,40)},scope),{onSaved:clearOnSave()});return;
    }
    // 切回錢包時，不能把原句靜默記到另一個帳戶。取消過的聽寫仍走預覽。
    const first=rows[0], original=line.peek();
    const note=[scope?'':checkDefaults(original?.from),partial?'略過計畫、詢問或未完成的交易，請核對明細。':''].filter(Boolean).join(' ');
    if(!many&&!totals&&!note&&!original?.spoken&&!preview&&!scope&&rows.length===1&&!first.reviewLanguage&&!foreign(first)&&validDate(first.date)&&!needsTime(first)&&!needsReview(first)&&
       !duplicate({...first,account:first.account||L.useAcc()})&&(first.category||first.type!=='out')){
      try{
        const e=put(first);set('');
        toast(`${first.type==='in'?'收入':first.type==='move'?'轉帳':L.nameOf(e)} ${L.fmt(e.amount,e.currency)}`,
          {undo:true,icon:'check-circle',action:{label:'改',run:()=>openEntry({id:e.id})}});
      }catch(e){toast(e.message,{tone:'warn'});}
    }else{
      review(rows,{title:`看一下這 ${rows.length} 筆`,note,totals});
    }
  };
  const mic=async()=>{
    if(hear)return talk();
    if(reading)return;
    if(L.veiled())return toast('金額已隱藏，請先在錢包顯示金額。');
    if(!canListen()){
      box.current?.focus();
      return toast('這個瀏覽器沒有語音辨識，請使用鍵盤聽寫或直接輸入。');
    }
    try{
      prepare();
      // 語音尚未辨識完的片段只在目前輸入欄顯示。
      const before=line.peek(), owner=me.peek().id, gate=lock.peek();
      const current=()=>active.current&&line.peek()===before&&owner===me.peek().id&&gate===lock.peek()&&activeTarget(scope);
      say('');
      const text=await talk();
      if(!text||!current())return;
      set(text,true);
      const rules=await reader();
      if(!rules)return;
      const invalid=rules.dateProblem(text);
      if(invalid){toast(invalid,{tone:'warn'});return;}
      const {rows,totals}=rules.readEntries(text,scope?.currency,scope?.date,scope?.bookId);
      if(!rows.length){toast('沒聽出金額，改一下再按送出');return;}
      review(rows,{origin:'voice',totals,title:rows.length>1?'聽到 '+rows.length+' 筆':'聽到這一筆',say:text});
    }catch(e){
      if(active.current)toast(e.message||'現在不能用語音',{tone:'warn'});
    }
  };
  useEffect(()=>{if(voice) mic(); else if(preview) box.current?.focus();},[]);
  const more = (e) => menu(e.currentTarget, [{ label: '拍收據、發票', icon: 'camera', run: () => openScan('photo',null,scope) }, { label: '付款截圖', icon: 'image', run: () => openScan('shot',null,scope) }, {label:'收據文字',icon:'receipt',run:()=>openReceiptText(scope)}, { label: '一次好幾筆', icon: 'table', run: () => openBatch([], { title: '一次好幾筆', scope }) }, !scope&&{ label: '匯入電子發票明細', icon: 'receipt', run: importInvoices },
    !scope&&{label:'電子收據、聊天或通知',icon:'mail',run:()=>receiveNote()}].filter(Boolean), { title: '其他記法' });
  return html`<section class="le-cap">
    ${shortcuts || home && html`<div class="le-quick">
      <${Btn} icon="plus" kind="primary" onClick=${()=>openEntry()}>記一筆</${Btn}>
      <${Btn} icon="camera" kind="plain" onClick=${()=>openScan('photo')}>拍照記帳</${Btn}>
      <${Btn} icon=${hear?'square':'mic'} kind="plain" onClick=${mic}>${hear?stopLabel:'語音記帳'}</${Btn}>
      <${Btn} icon="upload" kind="plain" onClick=${()=>pickStatement()}>匯入帳單</${Btn}>
    </div>`}
    <form onSubmit=${(e) => { e.preventDefault(); go(); }}><${LineInput} inputRef=${box} value=${t} masked=${covered} onEnter=${()=>go()}
      onInput=${change} onFocus=${()=>{edit(true);prepare();}} onBlur=${()=>edit(false)} autocomplete="off"
      placeholder=${hear==='waiting'?'準備聽寫中':hear?'正在聽，說完按一下停':covered?'繼續記帳':veil?'輸入用途與金額':'午餐 120、昨天計程車 230'}
      aria-label="記一筆，用一句話" aria-invalid=${visibleIssue||undefined} aria-describedby=${visibleIssue?issueId:undefined}
      enterkeyhint="done" maxlength="2000"
      onOverflow=${()=>toast('一次最多 2000 字，請分段貼上。',{tone:'warn'})} />
      ${t.trim() && !hear ? html`<${IconBtn} n=${covered?'pencil':t.includes('\n')?'list-checks':'corner-down-left'} disabled=${reading} label=${reading?'辨識中':covered?'繼續記帳':t.includes('\n')?'核對清單':'記下來'}
        onPointerDown=${e=>{if(veil&&!covered)e.preventDefault();}} onClick=${() => go()} class="is-go" />` : (home?!!shortcuts:canListen()) && html`<${IconBtn} n=${hear ? 'square' : 'mic'} label=${hear ? stopLabel : home?'語音記帳':'用說的'} on=${!!hear} onClick=${mic} />`}<${IconBtn} n=${home?"dots-three":"camera"} label="拍照、截圖、一次好幾筆" onClick=${more} /></form>
    ${visibleIssue&&html`<div class="le-warn" id=${issueId} role="alert"><${Icon} n="warning-circle"/>${issue}</div>`}
    ${!preview && l.length > 0 && !t && html`<div class="le-often" role="group" aria-label="常記的">${l.map((e) => html`<button type="button" key=${e.id} class="cz-chip" onClick=${()=>repeat(e)}><${Icon} n=${iconFor(e).icon} />${repeatTitle(e,l)}<b>${L.fmt(e.amount, e.currency)}</b></button>`)}</div>`}</section>`;
}

// 從芝芝的「＋」開啟。取消或換身分都不能讓舊草稿入帳。
export async function reviewFromShell(text,{date,owner,signal,receipt,active}) {
  const valid=()=>!signal.aborted&&owner===me.value.id&&isOn('ledger')&&active?.()!==false;
  await lockReady;
  if(!valid())return;
  if(shut())throw Error('收支上鎖了，先到起司錢包打開');
  const gate=lock.peek();
  // 圖片只交出使用者選定的這一張文字。核對表單只接收已篩選的欄位，保留原圖在對話。
  if(receipt){
    const {receiptFromText}=await import('./receipt-text.mjs');
    if(!valid()||gate!==lock.peek())return;
    if(L.veiled())throw Error('金額已隱藏，請先在錢包顯示金額');
    const result=receiptFromText(text,{base:L.base(),today:today(),guess:L.classifier(),localOCR:receipt.localOCR===true});
    if(!result.row)throw Error(result.reason || '請核對收據的付款狀態和總額。');
    const note=[
      result.inferredTWD?'裝置讀到 NTS，已暫填新臺幣。請核對金額、日期與幣別。':'請核對金額、日期與幣別。',
      result.assumedDate&&'未讀到明確日期，請核對交易日期。',
      result.sensitive&&'已略過疑似敏感資料。',
      '不會附上照片或收據原文。'
    ].filter(Boolean).join(' ');
    return openBatch([result.row],{origin:'photo',title:'核對收據',note,signal,sourceActive:valid});
  }
  const {dateProblem,readList}=await import('./read.mjs');
  if(!valid()||gate!==lock.peek())return;
  if(L.veiled())throw Error('金額已隱藏，請先在錢包顯示金額');
  const invalid=dateProblem(text);
  if(invalid)throw Error(invalid);
  const {rows,totals,partial,problem}=readList(normalizeInput(text),L.base(),date);
  if(problem)throw Error(problem);
  if(partial)throw Error('未辨識，請修改或分開輸入。');
  if(!rows.length)throw Error('找不到已發生的交易。請輸入用途與金額，例如「午餐 120」。');
  return openBatch(rows,{origin:'text',totals,title:`看一下這 ${rows.length} 筆`,signal,sourceActive:valid});
}

// 在載入批次表單之前也要核對帳號和幣別，避免把上一個帳戶的草稿帶到新畫面。
const Batch=screen(()=>import('./batch.mjs'),'Batch');
export function openBatch(rows,o={}) {
  const owner=me.peek().id,base=L.base();
  return sheet(({close})=>{
    const valid=owner===me.value.id&&base===L.base()&&activeTarget(o.scope)&&!o.signal?.aborted&&o.sourceActive?.()!==false;
    useLayoutEffect(()=>{if(!valid)close(null);},[valid]);
    return valid?html`<${Batch} rows=${rows} o=${o} close=${close}/>`:null;
  },{title:o.title||'一次好幾筆',icon:'list-checks',size:'l',privateArea:'money'}).done;
}

// ── 拍照、截圖 ── 先找電子發票的 QR Code（離線就能讀）；沒有的話，有開放才傳給看得懂圖片的模型
export async function openReceiptText(scope=null){
  const owner=me.peek().id;
  const loaded=await import('./receipt-paste.mjs').catch(()=>null);
  if(!activeTarget(scope)||owner!==me.peek().id)return;
  if(!loaded)return toast('這一頁沒有載入成功，重新整理再試一次。');
  loaded.receiptPaste(scope,({row,assumedDate})=>{
    if(!activeTarget(scope)||owner!==me.peek().id||L.veiled())return;
    openBatch([row],{origin:'text',scope,title:'核對收據',note:assumedDate?'未讀到明確日期，請核對交易日期。':'請核對金額、日期與幣別。'});
  });
}
export async function openScan(kind,input,scope=null,beforePreview=()=>true) {
  if(!activeTarget(scope))return;
  const owner=me.peek().id;
  const fs=Array.isArray(input)?input:await pickFiles({accept:'image/*',multiple:true});
  if(!fs.length||shut()||owner!==me.peek().id||!beforePreview())return;
  const loaded=await import('./scan-photo.mjs').catch(()=>null);
  if(owner!==me.peek().id||!activeTarget(scope)||!beforePreview())return;
  if(!loaded){toast('這一頁沒有載入成功，重新整理再試一次。');return;}
  return loaded.scanPhotos(fs,kind,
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
      for(const e of L.suggestedHistory())if(e.vat&&e.shop)names.set(e.vat,e.shop);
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

// 匯入中心只用錢包啟動時已有的元件。銀行核對、帳戶編輯和各種讀檔器等到使用時才開。
const cloudStatement=action(()=>import('./io.mjs'),'cloudStatement');
function ImportFiles(){
  const [over,highlight]=useState(false);
  const accept=files=>offerWalletFiles(files,'import');
  useLayoutEffect(()=>{
    // 只處理在匯入頁空白處主動貼上的檔案。輸入框、分割畫面與其他視窗各自處理貼上。
    const pasted=e=>{
      if(e.defaultPrevented||e.target!==document.body||document.hidden||split.peek()||
        location.hash.split('?')[0]!=='#/ledger/import'||document.querySelector('[role="dialog"],dialog[open]'))return;
      paste(e);
    };
    addEventListener('paste',pasted);
    return ()=>removeEventListener('paste',pasted);
  },[]);
  const drag=e=>{
    if(!Array.from(e.dataTransfer?.types||[]).includes('Files'))return;
    e.preventDefault();
    e.dataTransfer.dropEffect='copy';
    highlight(true);
  };
  const paste=e=>{
    if(!e.clipboardData?.files?.length)return;
    e.preventDefault();
    accept([...e.clipboardData.files]);
  };
  return html`<div class="le-import-files">
    <button type="button" class=${'le-file-target'+(over?' is-over':'')} onClick=${()=>selectWalletFiles('import')}
      onDragOver=${drag} onDragLeave=${()=>highlight(false)} onPaste=${paste}
      onDrop=${e=>{e.preventDefault();highlight(false);accept(Array.from(e.dataTransfer?.files||[]));}}>
      <i><${Icon} n="upload"/></i>
      <span><b>選取帳單檔案</b><small>CSV、Excel、PDF、圖片與郵件</small>
        <small>最多 6 個，共 25 MB</small>
        <small class="le-drop-hint">可拖入檔案或貼上截圖</small></span>
      <${Icon} n="caret-right"/>
    </button>
    <p class="cz-dim">請先遮住完整卡號、密碼和驗證碼。</p>
  </div>`;
}

export function ImportHub({at}){
  const pane=usePane(),go=id=>()=>pane.go(at(id)),n=pending().length,local=localOnly();
  const quick=[
    ['拍照記帳','camera',()=>openScan('photo')],
    ['付款截圖','image',()=>openScan('shot')],
    ['收據文字','receipt',()=>openReceiptText()],
    ['批量記帳','list-checks',()=>openBatch([])]
  ];
  const sources=[
    ['電子發票明細','receipt','電子發票平台下載的明細檔',importInvoices],
    ['電子收據','mail',local?'選取郵件檔':'選取郵件檔或授權讀取單封收據',()=>receiveNote('','mail')],
    ['付款通知','bell','貼上通知，或在相容裝置選擇來源',()=>receiveNote('','notice')],
    ['指定聊天內容','messages-square','從選取的文字產生草稿',()=>receiveNote('','chat')],
    !local&&['雲端帳單','cloud','單次授權，選取雲端硬碟中的檔案',()=>cloudStatement()]
  ].filter(Boolean);
  const tools=[
    ['銀行流水核對','landmark','選定帳戶，比對已記帳的項目和差額',go('match')],
    ['補上帳戶','wallet','選擇尚未指定帳戶的個人收支',()=>openAssign()],
    ['帳單匯入紀錄','history','查看及撤銷未修改的批次',()=>viewImports()]
  ];
  return html`<div class="le-main le-import">
    <${MoneyPickup} hub/>
    <${ImportFiles}/>
    <div class="le-main le-import-access">
      <div class="le-quick le-favourites" role="group" aria-label="快速記帳">
        ${quick.map(([label,icon,run])=>html`<button type="button" key=${label} onClick=${run}>
          <i><${Icon} n=${icon}/></i><span>${label}</span>
        </button>`)}
      </div>
      <button type="button" class="le-line-b" onClick=${go('review')}><${Icon} n="inbox"/>
        <span>待確認帳單 · ${n} 筆</span><${Icon} n="caret-right"/></button>
    </div>
    ${[['其他來源',sources],['對帳與紀錄',tools]].map(([title,items])=>html`
      <section key=${title} class="le-card le-options">
        <h2>${title}</h2>
        ${items.map(([name,icon,sub,run])=>html`<button type="button" key=${name} onClick=${run}>
          <${Icon} n=${icon}/><div><b>${name}</b><small>${sub}</small></div><${Icon} n="caret-right"/>
        </button>`)}
      </section>`)}
  </div>`;
}
