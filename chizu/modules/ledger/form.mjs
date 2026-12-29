import {useReceiptWriter,ReceiptPicture,receiptPhoto,maskPhoto} from './receipt-photo.mjs';
import {enqueue} from './review-data.mjs';
import {duplicate} from './duplicate.mjs';
import {needsTime} from './checks.mjs';
import {currentDay} from './rollover.mjs';
import {checkedLabel,masked} from './bank-model.mjs';
import { digits } from './currencies.mjs';
// 記一筆：上面算式、中間分類、下面數字鍵。手機用畫面上的數字鍵，電腦直接打字，Enter 就存。改一筆也是這張。
import { html, useState, useRef } from '../../core/lib.mjs';
import {HiddenForm} from './hidden-form.mjs';
import { store } from '../../core/store.mjs';
import { today, fmtRelDay } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Input, Area, Seg, Select, Field, DateField, TagField, sheet, menu, confirm, toast, pickFiles, cx, isTouch } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { books, bookOf } from './split.mjs';
import { readSplit } from './split-entry.mjs';
import { SplitBox, splitOK, openSettle, openRefund } from './share.mjs';
import { choosePath, pathText } from './classification.mjs';
import { suggestPath } from './catalog.mjs';
import { chooseCurrency } from './currency-select.mjs';
import { costs, revenues, usage, usageData } from './profit.mjs';
import { moneyValue, press, pretty, parseRate } from './calc.mjs';
import { shut, bookShut } from './lock.mjs';

// 記一筆可直接填寫專案欄位，無須載入整張專案損益表。
export function CostFields({ value, change, income=false }) {
  const cost=value||{};
  const label=income?'收入來源':'成本項目',kinds=income?revenues:costs;
  return html`<${Field} row label=${label}><${Select} size="s" label=${label}
      value=${kinds.find(x=>x.v===cost.costKind)?.v||'other'} options=${kinds}
      onChange=${costKind=>change({costKind,feature:cost.feature,tier:cost.tier})}/></${Field}>
    <div class="le-fields">${[['feature','對應功能'],['tier','會員方案']].map(([k,name])=>html`<${Field} key=${k} label=${name}>
      <${Input} aria-label=${name} value=${cost[k]||''} maxlength="48" onInput=${text=>change({...cost,[k]:text})}/></${Field}>`)}</div>
    ${!income&&['api','tts','image','model3d'].includes(cost.costKind) && html`<div class="le-fields">
      ${usage.map(([k,label])=>html`<${Field} key=${k} label=${label}><${Input} inputmode=${k==='model'?'text':'numeric'}
        value=${cost[k]??''} onInput=${v=>change({...cost,[k]:v})} maxlength=${k==='model'?80:14}/></${Field}>`)}
    </div>`}`;
}

export const TYPES = [{ v: 'out', label: '支出' }, { v: 'in', label: '收入' }, { v: 'move', label: '轉帳' }];
// 鎖著的時候可以記新的，但不能打開舊的
export function openEntry(o = {}, {onSaved} = {}) {
  const old = o.id && store.peek(o.id);
  if (o.id && !L.editable(old)) { location.hash = '#/ledger'; return; }
  if (old?.feeFor && L.readable(store.peek(old.feeFor))) return openEntry({id:old.feeFor});
  if (old?.settle) return openSettle({id:o.id});
  return sheet(({close}) => html`<${EditSession} view=${Entry} o=${o} close=${close} onSaved=${onSaved} />`, {
    bare:true, title:o.id?'改一筆':'記一筆', size:'m', side:!!o.id, cls:'is-le', privateArea:'money'
  });
}

const KEYS = ['7', '8', '9', 'back', '4', '5', '6', '+', '1', '2', '3', '−', '.', '0', '00', '×'], SAY = { back: '刪一個字', '+': '加', '−': '減', '×': '乘' };
export const Pad = ({ onKey }) => html`<div class="le-pad" role="group" aria-label="數字鍵">${KEYS.map((k) => html`<button type="button" key=${k} tabindex="-1" aria-label=${SAY[k] || k} class=${/\d|\./.test(k) ? '' : 'is-op'} onPointerDown=${(e) => e.preventDefault()} onClick=${() => { navigator.vibrate?.(5); onKey(k); }}>${k === 'back' ? html`<${Icon} n="delete" />` : k}</button>`)}</div>`;
/** 分類格子 */
export const CatGrid = ({ type, value, onPick, onEdit, favorites=[] }) => html`<div class="le-cats" role="radiogroup" aria-label="分類">${[...L.cats(type)].sort((a,b)=>Number(favorites.includes(b.id))-Number(favorites.includes(a.id))).map((c) => html`<button type="button" key=${c.id} role="radio" aria-checked=${value === c.id} class=${cx('t-' + c.tint, value === c.id && 'is-on')} onClick=${() => onPick(c.id)}><span><${Icon} n=${c.icon} /></span>${c.name}</button>`)}${onEdit && html`<button type="button" class="is-more" onClick=${onEdit}><span><${Icon} n="sliders-horizontal" /></span>編輯</button>`}</div>`;
export function AccSelect({value,onChange,label='帳戶',none='不指定',not,points,unit,compact}){
  const options=none?[{v:'',label:none}]:[];
  for(const a of L.accounts()){
    if(a.id===not||unit&&(a.currency!==unit||a.type==='due')||!points&&L.isPoint(a.currency))continue;
    const tail=a.bank&&!L.veiled()?masked(a):'';
    const name=titleOf(a);
    const caption=compact?[tail&&tail.slice(-4),a.currency!==L.base()&&a.currency,name].filter(Boolean).join(' ')
      :[name,tail,a.bank&&a.currency].filter(Boolean).join(' ');
    options.push({v:a.id,label:caption,icon:L.accIcon(a),sub:compact&&a.currency===L.base()?a.currency:undefined});
  }
  return html`<${Select} size="s" label=${label} value=${value||''} options=${options} onChange=${v=>onChange(v||null)}/>`;
}
/** 沒有設過匯率的外幣：就地問一次 */
export function RateRow({cur,rate,onRate}){
  const base=L.base();
  if(cur===base||L.isPoint(cur))return null;
  return html`<${RateEntry} key=${base+cur} cur=${cur} base=${base} rate=${rate} onRate=${onRate}/>`;
}
function RateEntry({cur,rate,base,onRate}){
  const [draft,set]=useState(null);
  const known=L.rateFor(cur),invalid=Number.isNaN(rate);
  const hint=invalid?'請輸入有效的正數匯率':rate||known?'':'還沒有匯率，先不算進總額';
  return html`<${Field} row label=${`1 ${L.curOf(cur).name}`} hint=${hint}>
    <span class="le-rate"><${Input} type="text" inputmode="decimal" maxlength="22"
      value=${draft??rate??''} placeholder=${known??'選填'} aria-invalid=${invalid}
      aria-label=${`1 ${L.curOf(cur).name}等於多少${L.curOf(base).name}`}
      onInput=${x=>{set(x);onRate(parseRate(x));}}/>${L.curOf(base).name}</span>
  </${Field}>`;
}
export const curMenu = (e, value, onPick) => chooseCurrency(value,onPick);

// 芝芝和獨立錢包可同時開啟。以表單打開時的不可變物件為準，不能用重繪後的新版冒充原始版本。
export function EditSession({view:View,...props}){
  const [generation,set]=useState(0);
  const reload=async()=>{
    if(await confirm({title:'載入新版？',text:'這張表單未儲存的修改會清除。',ok:'載入新版'}))
      set(n=>n+1);
  };
  return html`<${View} ...${props} key=${generation} reload=${reload}/>`;
}
const staleMessage='交易已在別處更新，請核對新版。';
function Entry({ o, close,reload, onSaved }) {
  const writer=useReceiptWriter();
  const [opened]=useState(()=>({entry:o.id&&store.peek(o.id),fees:L.linkedFees(o.id)}));
  const old=opened.entry;
  const stale=()=>{
    if(!o.id)return false;
    const now=store.get(o.id);
    if(!old||now!==old)return true;
    const fees=L.linkedFees(o.id);
    return fees.length!==opened.fees.length||opened.fees.some(e=>!fees.includes(e));
  };
  const src = old || o, first = { supplement:src.supplement||'',reviewFlag:!!src.reviewFlag,type: src.type || 'out', currency: src.currency || L.base(), rate: src.rateTo && src.rateTo!==L.base()?null:src.rate??null, category: src.category || null, categoryPath:src.categoryPath??null, account: src.account !== undefined ? src.account : L.useAcc(), to: src.to || null, date: src.date || today(), targetDate:src.type==='move'?src.targetDate||null:null, title: src.title || '', note: src.note || '', receipt: src.receipt || null, projectId: src.projectId || null, cost:src.cost||null, shop: src.shop || '', tags: src.tags || [], need: src.need ?? null, bookId: src.bookId || null, split: src.split || null, payer: src.payer || null, invoice: src.invoice || null, items: src.items || null };
  if (!old && first.bookId && !first.split) { const b = bookOf(first.bookId); if(b?.solo)first.currency=src.currency||b.currency||L.base(); else if (b && first.type==='out') Object.assign(first, { split: { mode: 'even', parts: Object.fromEntries(b.members.map((m) => [m.id, 1])) }, payer: b.me, currency: src.currency || b.currency || L.base(), account: L.useAcc() }); }
  const assigned=first.bookId&&bookOf(first.bookId)?.financeProject;
  if(assigned)Object.assign(first,{projectId:assigned,account:null,to:null});
  const [fee,charge]=useState(String(L.feeOf(old?.id)?.amount||src.fee||'')),[received,arrives]=useState(String(src.targetAmount||''));
  const [v, setV] = useState(first), [amt, setAmt] = useState(src.amount ? String(src.amount) : ''), [pad, setPad] = useState(true), [picked, setPicked] = useState(!!src.category), [more, setMore] = useState(!!(src.note || src.receipt || src.projectId || src.shop || src.tags?.length || src.split || first.bookId || src.need != null)), [shake, setShake] = useState(0), box = useRef(), fresh = useRef(!!old), up = (p) => setV((x) => ({ ...x, ...p })), n = moneyValue(amt,v.currency), ops = /[+−×÷Xx*/-]/.test(amt.normalize("NFKC").slice(1)), touch = isTouch.value, book = v.bookId ? bookOf(v.bookId) : null, meId = book ? book.me : 'me', split=readSplit(v.split,v.currency), iPay = split?.payments? split.payments[meId]>0 : !v.split || (v.payer || meId) === meId;
  // 由面板設定一次初始焦點。若已在編輯手續費等欄位，不能再搶回金額欄。
  const initialSelect=useRef(!!old);
  const feeAmount=moneyValue(fee,L.accOf(v.account)?.currency||v.currency);
  const amountError=Number.isNaN(n);
  const key = (k) => { setAmt((s) => press(fresh.current && /\d/.test(k) ? '' : s, k,Math.max(2,digits(v.currency)))); fresh.current = false; }, focus = () => { setPad(true); if (!touch) box.current?.focus(); };
  const name = (title) => { up({ title, ...(!picked && v.type !== 'move' && { category: L.guessCat(title, v.type, v.bookId),categoryPath:null }) }); };
  // 按下日期或選單時若立刻收起數字鍵，彈窗位置會在放開前改變，點擊就會落空。
  const focusField=e=>{if(e.target.matches('input,textarea,[contenteditable="true"]'))setPad(false);};
  const a=L.accOf(v.account),dest=L.accOf(v.to);
  const future=needsTime(v,currentDay());
  const restriction=old?'已入帳的交易不能改到未來。':v.split||book&&!book.solo||L.isPoint(v.currency)?
    '分帳和點數請在交易發生後再記。':'';
  const hold=future&&!restriction;
  const checking=useRef(false);
  // 複製交易、套用範本及帶入手續費也可能包含既有金額。
  const prefilled=!!old||src.amount!=null||src.fee!=null||src.targetAmount!=null||!!src.receipt;
  const save = async (again) => {
    if(checking.current||writer.busy||prefilled&&L.veiled())return;
    if(Number.isNaN(v.rate))return toast('請輸入有效的正數匯率',{tone:'warn'});
    if(shut())return toast('請先解鎖起司錢包。');
    if(stale())return toast(staleMessage,{tone:'warn'});
    if(needsTime(v)&&restriction)return toast(restriction,{tone:'warn'});
    if(hold!==needsTime(v))return toast('日期已變動，請再核對一次。');
    if(old?.type==='move'&&v.type!=='move'&&(old.targetAmount||L.feeOf(old.id)))return toast('請先移除關聯的手續費或跨幣別轉帳。');
    if(old?.adjust)return toast('請從帳戶的對帳功能調整餘額。');
    if ((old && !L.editable(store.peek(old.id))) || (v.bookId && !L.editable(v))) return toast('這本帳無法修改');
    if(amountError)return toast('請核對金額和幣別的小數位數',{tone:'warn'});
    if (!(n > 0)) { setShake((x) => x + 1); focus(); return; } if (v.type === 'move' && (!v.account || !v.to || v.account === v.to)) return toast('轉帳要選兩個不同的帳戶', { tone: 'warn' });
    if(old?.claim && (v.type!=='out'||n<old.claim.amount||v.currency!==old.currency||v.bookId||v.split))return toast('這筆有報銷申請，請先核對報銷金額與帳戶。');
    if(old?.reimbursement && (v.type!=='in'||n!==old.amount||v.currency!==old.currency||v.bookId||v.split))return toast('這筆是報銷入帳，請從報銷申請核對。');
    if(book&&!book.solo&&(!v.split||(!old?.refundOf&&v.type!=='out')))return toast('共同帳本的支出請選擇分帳方式',{tone:'warn'});
    if (v.type === 'out' && !splitOK({split,currency:v.currency}, n)) { setMore(true); return toast('分帳加起來要等於總額', { tone: 'warn' }); }
    let cost=null;
    if(v.projectId && v.type!=='move' && !old?.refundOf) {
      try { cost=usageData(v.cost||{},v.type==='in'); } catch(e){ return toast(e.message,{tone:'warn'}); }
    }
    try{L.verifyEntry({...old,...v,amount:L.round(n,v.currency)},old);}catch(e){return toast(e.message,{tone:'warn'});}
    const comparison={...v,title:v.title.trim(),amount:L.round(n,v.currency)};
    const prior=!old&&!L.veiled()?duplicate(comparison):null;
    if(prior){
      checking.current=true;
      const text=prior.kind==='moneydraft'?'待確認裡有相符的草稿。':'帳本裡有相符的交易。';
      try{
        if(!await confirm({title:'可能重複記帳',text:text+'請確認是否為另一筆。',ok:hold?'再存一筆草稿':'仍要記帳',cancel:'回去核對'}))return;
      }finally{checking.current=false;}
      if(!writer.live())return;
    }
    const commit=([{receipt}])=>{
    const historical=old && old.currency===v.currency && old.rate && old.rateTo && old.rateTo!==L.base() && !v.rate;
    let e;
    try{
      if(stale())throw Error(staleMessage);
      if(!old&&!L.veiled()&&duplicate(comparison)!==prior)throw Error('相符的交易已變動，請重新核對。');
      if(v.account&&(iPay||v.type==='move')&&(!old||old.account!==v.account)&&
         !L.accounts().some(x=>x.id===v.account))throw Error('帳戶已停用，請換一個可用帳戶。');
      const data={ ...v, split, receipt, ...(historical&&{rate:old.rate,rateTo:old.rateTo}), cost, ...(v.type !== 'out' && { need: null, ...(!old?.refundOf && { split: null, payer: null }) }), ...(!iPay && { account: null }), ...(old && { id: old.id }), amount: n };
      data.supplement=a?.type==='card'&&v.type==='out'?checkedLabel(v.supplement).slice(0,24):null;
      if(hold){
        // 使用者按下「存到待確認」後，即使儲存照片期間換日也不直接入帳。
        const move=data.type==='move'?L.prepareMove(data,{fee,received}):null;
        const draft=move?{...move.data,moveFee:move.charge}:data;
        enqueue([draft],'manual');
        onSaved?.();
        toast('已保留 1 筆待確認帳單',{undo:true,action:{label:'查看',run:()=>location.hash='#/ledger/review'}});
        // 沒有交易 id，避免讓呼叫端把這筆當作已付款。
        return close();
      }
      if(needsTime(v))throw Error('日期已變動，請再核對一次。');
      e=v.type==='move'?L.moveWithFee(data,{fee,received}):L.save(data);
      if(!old&&v.rate&&v.currency!==L.base()&&!L.rateFor(v.currency))L.setRate(v.currency,v.rate);
    }catch(err){if(v.receipt instanceof Blob)throw err;return toast(err.message,{tone:'warn'});}
    // 「再記一筆」會繼續顯示表單，不能用關閉表單判斷原句是否已入帳。
    onSaved?.();
    const action=!old && !book?.financeProject && !shut() && v.type==='out' && !L.isPoint(e.currency) ? {label:'加入物品',run:()=>import('./items.mjs').then(m=>m.addItem(e))}:null;
    toast(old ? '改好了' : `${v.type === 'in' ? '收入' : v.type === 'move' ? '轉帳' : '支出'} ${L.fmt(e.amount, e.currency)}`, { undo: true, icon: 'check-circle',action }); if (!again) return close(e); setAmt('');charge('');arrives(''); setPicked(false); up({ targetDate:null, supplement:'',reviewFlag:false,title: '', cost:null, categoryPath:null, note: '', receipt: null, category: null, shop: '', need: null, invoice: null, items: null }); focus();
    };
    if(v.receipt instanceof Blob)return writer.save([v],commit);
    commit([v]);
  };
  const photo = async () => {
    if(shut())return toast('請先解鎖錢包。');
    const [f]=await pickFiles({accept:'image/*'});
    if(!f||!writer.live())return;
    try{
      const receipt=await receiptPhoto(f);
      if(writer.live())up({receipt});
    }catch(e){if(writer.live())toast(e.message||'無法讀取照片',{tone:'warn'});}
  };
  const setAcc = (account) => { const a = L.accOf(account), was = L.isPoint(v.currency); up({ account, ...(L.isPoint(a?.currency) ? { currency: a.currency, rate: null } : was && { currency: L.base(), rate: null }) }); }, acc = L.accounts(), projects = store.all('project', { archived: false }).filter((p) => p.status !== 'done');
  if(o.id&&!store.get(o.id))return html`<div class="le-card"><p>交易已移除。</p><${Btn} onClick=${()=>close()}>關閉</${Btn}></div>`;
  if ((old && (!L.readable(old)||!L.readable(store.get(old.id)))) || (v.bookId && !L.readable(v))) return html`<div class="le-card"><p>這本帳上鎖了</p><${Btn} onClick=${()=>close()}>關閉</${Btn}></div>`;
  if(prefilled&&L.veiled())return html`<${HiddenForm} close=${close}/>`;
  if(shut()||book&&bookShut(book))return null;
  return html`<form class="le-add"   onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <header><${Seg} label="哪一種" value=${v.type} options=${book?.financeProject?TYPES.slice(0,2):book&&!book.solo?TYPES.filter(t=>t.v===v.type):TYPES} onChange=${(type) => { up({ type, targetDate:null, cost:null, categoryPath:null, category: type === 'move' ? null : L.guessCat(v.title, type, v.bookId) }); setPicked(false); }} /><span class="sp" /><${IconBtn} n="x" label="關閉" onClick=${() => close()} /></header>
    <div class=${cx('le-amt', 'is-' + v.type, shake && 'is-shake')} key=${'s' + shake}><button type="button" aria-label="幣別" onClick=${(e) => curMenu(e, v.currency, (currency) => up({ currency, rate: null }))}>${L.displaySign(v.currency).trim() || L.curOf(v.currency).name}</button><input ref=${box} data-auto=${touch?undefined:""} maxlength="120" aria-invalid=${amountError} value=${touch ? pretty(amt) : amt} inputmode=${touch ? 'none' : 'decimal'} readonly=${touch} placeholder="0" aria-label="金額" autocomplete="off" onFocus=${e=>{setPad(true);if(!touch&&initialSelect.current)e.target.select();initialSelect.current=false;}} onInput=${e=>{fresh.current=false;setAmt(e.target.value);}} />${ops && Number.isFinite(n) && html`<b>= ${L.displayMoney(n,v.currency,L.displaySign(v.currency))}</b>`}</div>
    <div class="le-add-b">
      ${amountError&&html`<p class="le-warn" role="alert">請核對金額和幣別的小數位數</p>`}
      ${v.type !== 'move' && html`<${CatGrid} type=${v.type} favorites=${book?.favorites} value=${v.category} onPick=${(category) => { setPicked(true); up({category,categoryPath:null}); }} onEdit=${() => import('./manage.mjs').then((m) => m.openCats(v.type))} />`}
      <${RateRow} cur=${v.currency} rate=${v.rate} onRate=${(rate) => up({ rate })} />
      <div class="le-set">${v.type!=='move'&&html`<${Btn} size="s" kind="plain" icon="list-tree" aria-label="細分類" onClick=${()=>choosePath(v.type,v.category,(category,categoryPath)=>{setPicked(true);up({category,categoryPath});})}>${pathText(v.categoryPath??suggestPath(v.category,v.title))||'細分類'}</${Btn}>`}<${DateField} size="s" clear=${false} value=${v.date} label="哪一天" onChange=${date=>up({date,...(v.targetDate===v.date&&{targetDate:date})})} />${v.type === 'move' ? html`<div class="le-move-ends"><${AccSelect} compact label="從哪裡" none="從哪裡" value=${v.account} onChange=${account=>{arrives('');up({account,currency:L.accOf(account)?.currency||v.currency,rate:null});}} /><${Icon} n="arrow-right" /><${AccSelect} compact label="到哪裡" none="到哪裡" value=${v.to} not=${v.account} onChange=${to=>{arrives('');up({to,targetDate:null});}} /></div>` : book?.financeProject?null:(iPay ? acc.length > 0 && html`<${AccSelect} points value=${v.account} onChange=${setAcc} />` : html`<span class="cz-side">${L.isPoint(v.currency) ? '' : '別人付的，不動你的帳戶'}</span>`)}${book && html`<span class="le-book-chip"><${Icon} n="users" />${titleOf(book)}</span>`}</div>
      ${v.type === 'move' && acc.length < 2 && html`<p class="cz-dim">轉帳要有兩個帳戶。<button type="button" class="le-link" onClick=${() => import('./accounts.mjs').then((m) => m.openAccount())}>加帳戶</button></p>`}
      ${v.type==='move'&&a&&dest&&html`<div class="le-more" onFocusIn=${focusField}>
        <${Field} row label="轉入日期" hint=${v.targetDate&&v.targetDate!==v.date?'轉出與到帳分日計算':''}>
          <${DateField} label="轉入日期" value=${v.targetDate||v.date} clear=${false} onChange=${targetDate=>up({targetDate})}/>
        </${Field}>
        ${a.currency!==dest.currency&&html`<${Field} row label=${'實際到帳 · '+dest.currency}>
          <${Input} inputmode="decimal" aria-label="實際到帳" placeholder="0" class="le-in-s" value=${received} onInput=${arrives}/>
        </${Field}>`}
        <${Field} row label=${'轉帳手續費 · '+a.currency} hint="另列支出">
          <${Input} inputmode="decimal" aria-label="轉帳手續費" placeholder="0" class="le-in-s" value=${fee} onInput=${charge}/>
        </${Field}>
        ${(Number.isNaN(feeAmount)||feeAmount<0)&&html`<p class="le-warn" role="alert">請核對手續費。</p>`}
        ${feeAmount>0&&n>0&&html`<p class="cz-dim">轉出合計 ${L.fmt(n+feeAmount,a.currency)}，只有手續費計入支出。</p>`}
      </div>`}
      <div class="le-name"><${Input} value=${v.title} onInput=${name} onFocus=${() => setPad(false)} placeholder=${v.type === 'in' ? '哪來的（可以不寫）' : v.type === 'move' ? '備註（可以不寫）' : '買了什麼（可以不寫）'} aria-label="名稱" maxlength="60" enterkeyhint="done" /><${IconBtn} n="dots-three" label="店家、標籤、分帳、收據" on=${more} onClick=${() => setMore(!more)} /></div>
      ${more && html`<div class="le-more" onFocusIn=${focusField}>${v.type === 'out' && !book?.solo && html`<${SplitBox} v=${v} amount=${n} up=${up} book=${book} />`}${v.type !== 'move' && html`<${Field} row label="店家"><${Input} value=${v.shop} onInput=${(shop) => up({ shop })} maxlength="40" placeholder="可以不寫" aria-label="店家" /></${Field}>`}<${Field} row label="標籤"><${TagField} tagSource=${() => L.tagRecords(v.bookId)} value=${v.tags} onChange=${(tags) => up({ tags })} suggest=${['旅行', '學校', '工作', '專案']} /></${Field}>
        ${v.type === 'out' && html`<${Field} row label="必要嗎"><${Seg} size="s" label="必要嗎" value=${v.need ?? L.catNeed(L.catOf(v.category))} options=${[{ v: true, label: '必要' }, { v: false, label: '想要' }]} onChange=${(need) => up({ need })} /></${Field}>`}${!old && books().some(b=>!bookShut(b) && b.role!=='view' && (v.type==='out'||b.solo)) && v.type !== 'move' && html`<${Field} row label="記在哪本"><${Select} size="s" label="記在哪本" value=${v.bookId || ''} options=${[{ v: '', label: '我的收支' }, ...books().filter((b) => b.role !== 'view' && !bookShut(b) && (v.type==='out'||b.solo)).map((b) => ({ v: b.id, label: titleOf(b) }))]} onChange=${(x) => { const b = bookOf(x);
          if(!picked)up({category:L.guessCat(v.title,v.type,x),categoryPath:null});
          if(b?.financeProject)return up({bookId:x,projectId:b.financeProject,cost:null,split:null,payer:null,account:null,to:null,currency:b.currency,rate:null});
          if(book?.financeProject)up({projectId:null,cost:null,account:L.useAcc()});
          up(b ? b.solo?{bookId:x,split:null,payer:null,currency:b.currency,rate:null}:{ bookId: x, currency:b.currency,rate:null,split: { mode: 'even', parts: Object.fromEntries(b.members.map((m) => [m.id, 1])) }, payer: b.me } : { bookId: null, split: null, payer: null }); }} /></${Field}>`}
        ${a?.type==='card'&&v.type==='out'&&html`<${Field} row label="附卡分類">
          <${Input} class="le-in-s" maxlength="24" aria-label="附卡分類" placeholder="附卡別名，可留空" value=${v.supplement} onInput=${supplement=>up({supplement})}/>
        </${Field}>`}
        ${book?.financeProject?html`<p class="cz-dim">這筆只記在專案帳本，個人餘額不變。</p>`:projects.length > 0 && html`<${Field} row label="算在哪個專案" hint="只標記專案，仍計入目前帳本" ><${Select} size="s" label="算在哪個專案" value=${v.projectId || ''} options=${[{ v: '', label: '沒有' }, ...projects.map((p) => ({ v: p.id, label: titleOf(p) }))]} onChange=${(x) => up({ projectId: x || null })} /></${Field}>`}${v.projectId&&!old?.refundOf&&v.type!=='move' && html`<${CostFields} income=${v.type==='in'} value=${v.cost} change=${cost=>up({cost})}/>`}<${Field} label="發票號碼"><${Input} aria-label="發票號碼" value=${v.invoice||''} maxlength="32" onInput=${invoice=>up({invoice:invoice.trim()||null})}/></${Field}>
      <${Field} row label="收據" hint="請先遮住完整卡號與驗證資料">${v.receipt ? html`<span class="le-rcp"><${ReceiptPicture} photo=${v.receipt}/>
        ${v.receipt instanceof Blob&&html`<${IconBtn} n="eye-off" size="s" label="遮住敏感資料" onClick=${()=>maskPhoto(v.receipt,receipt=>up({receipt}))}/>`}<${IconBtn} n="x" size="s" label="拿掉收據" onClick=${() => up({ receipt: null })} /></span>` : html`<${Btn} size="s" icon="camera" onClick=${photo}>加照片</${Btn}>`}</${Field}>${v.items?.length > 0 && html`<ul class="le-items">${v.items.map((x, i) => html`<li key=${i}><span>${x.name}${x.n > 1 ? ` × ${x.n}` : ''}</span><em>${L.fmt(x.amount, v.currency)}</em></li>`)}</ul>`}${v.invoice && html`<p class="cz-dim">發票 ${v.invoice}</p>`}<${Area} value=${v.note} onInput=${(note) => up({ note })} rows=${2} placeholder="備註" aria-label="備註" /></div>`}
      ${old&&html`<${Btn} size="s" kind="plain" icon="flag" onClick=${()=>up({reviewFlag:!v.reviewFlag})}>${v.reviewFlag?'取消待核對標記':'標記需要核對'}</${Btn}>`}
      ${old && old.type === 'out' && html`<div class="le-back">${!old.bookId&&!old.split&&!old.adjust&&!L.isPoint(old.currency)&&(old.claim||L.refunded(old.id)<old.amount)&&html`<${Btn} size="s" kind="plain" icon="hand-coins" onClick=${()=>{close();import('./dues.mjs').then(m=>m.openClaim(old));}}>報銷申請</${Btn}>`}${!book?.financeProject&&!L.isPoint(old.currency) && html`<${Btn} size="s" kind="plain" icon="package" onClick=${()=>{close();import('./items.mjs').then(m=>m.addItem(old));}}>加入物品</${Btn}>`}${L.refunded(old.id) > 0 && html`<span>已退 ${L.fmt(L.refunded(old.id), old.currency)}</span>`}${L.refunded(old.id) < old.amount && html`<${Btn} size="s" kind="plain" icon="undo-2" onClick=${() => { close(); openRefund(old); }}>退款</${Btn}>`}</div>`}${old?.refundOf && store.peek(old.refundOf) && html`<button type="button" class="le-link" onClick=${() => { close(); openEntry({ id: old.refundOf }); }}>看原本那筆</button>`}
    </div>
    ${touch && pad && html`<${Pad} onKey=${key} />`}
    ${old&&L.linkedFees(old.id).length>0&&html`<p class="cz-dim">刪除這筆交易時，相關手續費會一起移到回收站。</p>`}
    ${stale()&&html`<div role="alert" class="le-future-info">${staleMessage}
      <${Btn} kind="plain" size="s" onClick=${reload}>載入新版</${Btn}></div>`}
    ${future&&html`<p role="status" class="le-future-info">${restriction||'未到期，確認入帳前不影響餘額。'}</p>`}
    <footer>${old ? html`<${Btn} kind="plain" icon="trash" onClick=${() => { if(stale())return toast(staleMessage,{tone:'warn'}); if(!L.drop(old))return toast("請先核對訂單配對、退款或報銷紀錄。",{tone:"warn"}); toast('移到垃圾桶', { undo: true, icon: 'trash' }); close(); }}>刪除</${Btn}><span class="sp" />` : hold ? html`<span class="sp" />` : html`<${Btn} disabled=${writer.busy||future} onClick=${() => save(true)}>再記一筆</${Btn}>`}<${Btn} type="submit" disabled=${writer.busy||future&&!hold} kind="primary" class="le-ok">${hold?'存到待確認':old ? '儲存' : v.date === today() ? '記下來' : `記在${fmtRelDay(v.date)}`}</${Btn}></footer></form>`;
}
