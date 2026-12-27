// 記帳的各種入口：打一句話、用說的、拍照或截圖、電子發票、一次好幾筆。
// 只有「打字、看得出是一筆」會直接記；其他都先給你看過，按了才存。
import {pickStatement,receiveNote} from './deferred.mjs';
import { html, useState, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, addDays } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Input, Check, Seg, DateField, sheet, popover, menu, toast, confirm, pickFiles } from '../../core/ui.mjs';
import { useReceiptWriter, ReceiptPicture, maskPhoto } from './receipt-photo.mjs';
import {paperFields} from './paper-bill.mjs';
import {ReceiptParts} from './receipt-parts.mjs';
import { exactItems } from './receipt-model.mjs';
import {activeTarget,targetLabel,withTarget} from './capture-target.mjs';
import { me } from '../../core/account.mjs';
import { listen, canListen } from '../../core/speech.mjs';
import * as L from './data.mjs';
import { shut } from './lock.mjs';
import { readMany,dateProblem } from './read.mjs';
import { readInvoiceReport, invoiceMaxBytes, toRow } from './invoice.mjs';
import { newId } from '../../core/id.mjs';
import { RecordPages } from './records.mjs';
import {enqueue} from './review-data.mjs';
import {duplicate} from './duplicate.mjs';
import { CatIcon, iconFor } from './parts.mjs';
import { openEntry, CatGrid, AccSelect } from './form.mjs';
import {validDate,needsTime} from './checks.mjs';
import {currentDay} from './rollover.mjs';
import {chooseCurrency} from './currency-select.mjs';
import { moneyValue,parseRate } from './calc.mjs';

const put = (r, more) => L.save({ ...paperFields(r), type: r.type, date: r.date, title: r.title, amount: r.amount, currency: r.currency || L.base(), category: r.category || null, ...(r.rate>0&&r.rateTo===L.base()&&{rate:r.rate,rateTo:r.rateTo}), ...(r.bookId&&{bookId:r.bookId}), ...(r.projectId&&{projectId:r.projectId}), account: r.account || (r.type === 'move' ? null : L.useAcc()), to: r.to || null, ...(r.shop && { shop: r.shop }), ...(r.vat && { vat: r.vat }), ...(r.invoice && { invoice: r.invoice }), ...(r.items?.length && { items: r.items }), ...(r.receipt && { receipt: r.receipt }), ...(r.note && { note: r.note }), ...(r.tags?.length && { tags: r.tags }), ...(r.time && { time: r.time }), ...more });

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
  const active = useRef(true);
  useEffect(() => () => { active.current = false; }, []);
  useEffect(() => () => hear?.stop(), [hear]);
  const review=(rows,o)=>openBatch(rows,{origin:voice?'voice':'text',...o,preview,scope}).then(n=>{if(n&&done)done(n);});
  const go=(text=t)=>{
    if(!activeTarget(scope)||hear)return;
    if(covered){box.current?.focus();return;}
    if(!text.trim())return openEntry(withTarget({},scope));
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
  const mic = async () => { if (hear) { hear.stop(); return; } if (!canListen()) { box.current?.focus(); return toast('這個瀏覽器沒有語音辨識，請使用鍵盤聽寫或直接輸入。'); } try { const h = await listen({ who: 'ledger', onText: (x) => set(x) }); if (!active.current) { h.stop(); await h.done; return; } setHear(h); const text = await h.done; if (!active.current || !activeTarget(scope)) return; setHear(null); if (!text) return; const invalid=dateProblem(text);if(invalid){set(text);toast(invalid,{tone:'warn'});return;} const rows = readMany(text,scope?.currency,scope?.date); if (rows.length) { set(''); review(rows, { origin:'voice',title: rows.length > 1 ? `聽到 ${rows.length} 筆` : '聽到這一筆', say: text }); } else { set(text); toast('沒聽出金額，改一下再按送出'); } } catch (e) { setHear(null); toast(e.message || '現在不能用語音', { tone: 'warn' }); } };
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
      onInput=${set} onFocus=${()=>edit(true)} onBlur=${()=>edit(false)} autocomplete="off"
      placeholder=${hear?'正在聽，說完按一下停':covered?'繼續記帳':veil?'輸入用途與金額':'午餐 120、昨天計程車 230'}
      aria-label="記一筆，用一句話" enterkeyhint="done" maxlength="300" />
      ${t.trim() && !hear ? html`<${IconBtn} n=${covered?'pencil':'corner-down-left'} label=${covered?'繼續記帳':'記下來'}
        onPointerDown=${e=>{if(veil&&!covered)e.preventDefault();}} onClick=${() => go()} class="is-go" />` : (home?!!shortcuts:canListen()) && html`<${IconBtn} n=${hear ? 'square' : 'mic'} label=${hear ? '停止聽' : home?'語音記帳':'用說的'} on=${!!hear} onClick=${mic} />`}<${IconBtn} n=${home?"dots-three":"camera"} label="拍照、截圖、一次好幾筆" onClick=${more} /></form>
    ${!preview && l.length > 0 && !t && html`<div class="le-often" role="group" aria-label="常記的">${l.map((e) => html`<button type="button" key=${e.id} class="cz-chip" onClick=${()=>repeat(e)}><${Icon} n=${iconFor(e).icon} />${repeatTitle(e,l)}<b>${L.fmt(e.amount, e.currency)}</b></button>`)}</div>`}</section>`;
}

// ── 一次好幾筆 ── 每列都能改；可能重複的先不勾
let rid = 0; const blank = (date = today()) => ({ k: ++rid, on: true, type: 'out', date, title: '', amount: '', category: null, account: L.useAcc() });
export const openBatch = (rows, o = {}) => sheet(({ close }) => html`<${Batch} rows=${rows} o=${o} close=${close} />`, { title: o.title || '一次好幾筆', icon: 'list-checks', size: 'l' }).done;
// 既有交易與這一批中較早出現的交易都要比較。仍能勾回確實買了兩次的項目。
const different=r=>r.type==='move'&&[r.account,r.to].some(id=>L.accOf(id)?.currency!==(r.currency||L.base()));
const needsReview=r=>!!r.refundOf||r.transferHint||different(r);
const totalOf=r=>moneyValue(r.amount,r.currency||L.base());
const signature=r=>JSON.stringify([r.bookId||'',...(r.invoice?['invoice',r.invoice]:
  [r.type||'out',!!r.refundOf,r.date,r.currency||L.base(),totalOf(r),r.title?.trim()||'',r.shop||'',r.type==='move'?r.to||'':''])]);
function prepare(rows,scope){
  return rows.map(r=>withTarget({...blank(r.date||scope?.date),...r,account:r.account||(!scope&&r.type!=='move'?L.useAcc():null),
    k:++rid,amount:String(r.amount??'')},scope));
}
function checkBatch(rows){
  const seen=new Map();
  return rows.map(r=>{
    const amount=totalOf(r),key=signature(r);
    // 空白的相片仍等使用者補上金額；一張發票拆開記的品項則是同一組。
    const valid=Number.isFinite(amount)&&amount>0,prior=seen.get(key);
    const same=valid&&(!!prior&&(!r.group||prior!==r.group)||!!duplicate({...r,amount}));
    const on=r.choice??!same;
    if(valid&&on)seen.set(key,r.group||r.k);
    return {...r,on,same};
  });
}
// 逐筆匯率只跟著這筆交易。清空欄位會回到帳本的參考匯率，不會改掉其他日期的設定。
const foreign=r=>r.type!=='move'&&r.currency&&r.currency!==L.base()&&!L.isPoint(r.currency);
const typedRate=r=>r.draftRate??(r.rateTo===L.base()&&r.rate>0?String(r.rate):'');
const badRate=r=>foreign(r)&&!!typedRate(r)&&!(r.rate>0&&r.rateTo===L.base());
function ratePatch(raw){
  const draftRate=raw.normalize('NFKC').trim();
  const rate=parseRate(draftRate)||null;
  return {draftRate,rate,rateTo:rate?L.base():null};
}
function BatchRate({row:r,index,list,up,set}){
  if(!foreign(r))return null;
  const value=typedRate(r),invalid=badRate(r),known=L.rateFor(r.currency);
  const targets=r.on&&value&&!invalid&&validDate(r.date)?
    list.filter(x=>x.on&&x.k!==r.k&&x.currency===r.currency&&x.date===r.date&&foreign(x)&&!typedRate(x)):[];
  const copy=()=>{
    const keys=new Set(targets.map(x=>x.k));
    set(rows=>rows.map(x=>keys.has(x.k)?{...x,...ratePatch(value)}:x));
  };
  const base=L.base();
  return html`<div class="le-bat-rate">
    <div class="le-bat-pair">
      <${Btn} size="s" iconEnd="caret-down" aria-label=${`第 ${index+1} 筆幣別`}
        onClick=${()=>chooseCurrency(r.currency,c=>{if(c!==r.currency)up(r.k,{currency:c,...ratePatch('')});})}>
        1 ${r.currency}
      </${Btn}>
      <span>=</span>
      <${Input} value=${value} inputmode="decimal" autocomplete="off" maxlength="22" aria-label=${`第 ${index+1} 筆匯率`}
        aria-invalid=${!!invalid} placeholder=${known||'選填'} onInput=${v=>up(r.k,ratePatch(v))} />
      <span>${base}</span></div>
    ${invalid?html`<small class="le-warn" role="alert">請輸入有效的正數匯率</small>`:
       targets.length>0?html`<${Btn} size="s" kind="plain" onClick=${copy}>套用到同日另 ${targets.length} 筆</${Btn}>`:
       r.on&&totalOf(r)>0&&L.toBase(r,1)!=null&&html`<small translate="no">≈ ${L.fmt(L.toBase(r,totalOf(r)))}</small>`}
  </div>`;
}
function Batch({ rows, o, close }) {
  const writer=useReceiptWriter();
  const originals=useRef(new Map());
  const {scope}=o,owner=useRef(me.peek().id),base=useRef(L.base());
  const fresh=date=>withTarget({...blank(date||scope?.date),account:scope?null:L.useAcc()},scope);
  const [list,set]=useState(()=>rows.length?prepare(rows,scope):[fresh(),fresh(),fresh()]),end=useRef();
  const l=checkBatch(list),[reveal,show]=useState(null);
  useEffect(()=>{
    if(!o.signal)return;
    const leave=()=>close(null);
    if(o.signal.aborted)leave();
    else o.signal.addEventListener('abort',leave,{once:true});
    return ()=>o.signal.removeEventListener('abort',leave);
  },[o.signal]);
  const privateRows=o.signal||rows.some(r=>r.items?.length||r.receipt||r.invoice||r.shop);
  const hidden=base.current!==L.base()||!activeTarget(scope)||owner.current!==me.value.id||!!(privateRows&&L.veiled());
  useLayoutEffect(()=>{if(hidden)close(null);},[hidden]);
  if(hidden)return null;
  const up = (k, p) => set(x => x.map(r => r.k === k ? { ...r, ...p, ...(r.choice===true && signature({...r,...p})!==signature(r)?{choice:null}:{}) } : r));
  const good = l.filter(r => r.on && !badRate(r) && totalOf(r)>0 && validDate(r.date) && (r.type !== 'move' || (r.account && r.to && r.account!==r.to)));
  const complete=new Set(good);
  const unfinished=l.filter(r=>r.on&&(r.receipt||r.title.trim()||r.amount||badRate(r))&&!complete.has(r));
  const T=currentDay(),unverified=good.some(needsReview);
  const future=good.filter(r=>needsTime(r,T)),waiting=unverified||future.length>0;
  const total = type => good.filter(r=>r.type===type&&!r.transferHint&&!r.refundOf).reduce((n,r)=>n+(L.toBase(r,totalOf(r))||0),0);
  const sum=total('out'), inn=total('in'), missing=good.filter(r=>r.type!=='move'&&L.toBase(r,1)==null).length;
  const add = () => { show({index:list.length});set((x) => [...x, fresh(x.at(-1)?.date)]); setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 30); }, paste = (e) => { const t = e.clipboardData?.getData('text/plain') || ''; if (!/[\n\t]/.test(t)) return; const problem=dateProblem(t); if(problem){ e.preventDefault();toast(problem,{tone:'warn'});return;} const got = readMany(t.replace(/\t/g, ' '),scope?.currency); if (got.length < 2) return; e.preventDefault(); set((x) => [...x.filter((r) => r.title || r.amount || r.receipt), ...prepare(got,scope)]); };
  const pick = (e, r) => popover(e.currentTarget, ({ close: c }) => html`<div class="le-pick"><${CatGrid} type=${r.refundOf?'out':r.type} value=${r.category} onPick=${(category) => { up(r.k, { category, own: true }); c(); }} /></div>`, { width: 340 });
  // 拆開後保留時間、付款帳戶、換匯、張數與收據。還原時只看當下仍附著的圖片，
  // 不在復原資料裡留存使用者已遮蔽或移除的原始照片。
  function split(r){
    if(!exactItems(r,L.base())||writer.busy||r.transferHint)return;
    const {receipt,...source}=r;
    originals.current.set(r.k,source);
    const charges=r.items.filter(i=>i.amount>0),paperKey=newId('paper');
    const rows=charges.map(i=>({
      ...fresh(r.date),page:r.page,group:r.k,paperKey,paperCount:charges.length,choice:r.choice,time:r.time,tags:r.tags,note:r.note,
      bookId:r.bookId,projectId:r.projectId,shop:r.shop,vat:r.vat,invoice:r.invoice,receipt,
      account:r.account,currency:r.currency,rate:r.rate,rateTo:r.rateTo,draftRate:r.draftRate,
      title:i.name,amount:String(i.amount),items:[i],category:L.guessCat(i.name)||r.category
    }));
    set(x=>x.flatMap(y=>y.k===r.k?rows:[y]));
  }
  async function join(group){
    if(writer.busy||!originals.current.has(group)||!await confirm({title:'合回原收據？',
      text:'拆開後修改的品項會還原，移除或遮蔽的照片不會復原。',ok:'合回一筆',privateArea:'money'}))return;
    const original=originals.current.get(group);
    if(!valid()||!original)return;
    set(rows=>{
      const groupRows=rows.filter(r=>r.group===group);
      const photo=groupRows[0]?.receipt;
      const receipt=photo&&groupRows.every(r=>r.receipt===photo)?photo:null;
      return rows.flatMap(r=>r.group!==group?[r]:r===groupRows[0]?[{...original,receipt}]:[]);
    });
    originals.current.delete(group);
  }
  const valid=()=>base.current===L.base()&&activeTarget(scope)&&owner.current===me.peek().id&&!o.signal?.aborted&&!(privateRows&&L.veiled());
  function submit(wait){
    if(!valid()||!wait&&waiting||unfinished.length||!good.length||writer.busy)return;
    const picked=good.map(({draftRate,lineAdjustment,beforeAllocation,...r})=>({...r,amount:totalOf(r),
      ...(r.group&&r.items?.length===1&&{items:[{...r.items[0],amount:totalOf(r)}]}),
      ...(foreign(r)&&!r.rate&&L.rateFor(r.currency)&&{rate:L.rateFor(r.currency),rateTo:L.base()})}));
    writer.save(picked,entries=>{
      const batchId=o.origin==='invoice'||entries.length>1?newId('batch'):null;
      if(wait){
        enqueue(entries,o.origin||'text',batchId);
        toast('已保留 '+entries.length+' 筆待確認帳單',{undo:true,action:{label:'查看',run:()=>location.hash='#/ledger/review'}});
        close('pending');
        return;
      }
      if(entries.some(r=>needsTime(r)))throw Error('日期已變動，請再核對一次。');
      entries.forEach(r=>L.verifyEntry(r));
      store.tx(`記 ${entries.length} 筆收支`,()=>entries.forEach(r=>put(r,{account:r.account||null,...(batchId&&{batchId}),origin:o.origin||'text'})));
      toast(`記下 ${entries.length} 筆`,{undo:true,icon:'check-circle'});
      close(entries.length);
    },valid);
  }
  const photos=[...new Set(l.map(r=>r.receipt).filter(f=>f instanceof Blob))];
  const replace=(before,after)=>set(old=>old.map(r=>r.receipt===before?{...r,receipt:after}:r));
  return html`<form class="le-bat" onPaste=${paste} onSubmit=${e=>{e.preventDefault();submit(false);}} aria-busy=${writer.busy}>
    ${scope&&html`<strong>${targetLabel(scope)} · ${scope.currency}</strong>`}
    ${scope?.projectId&&html`<p class="cz-dim">明細只記入專案，不動個人帳戶。</p>`}
    ${photos.length>0&&html`<div class="le-scan-pages">${photos.map(photo=>html`<button class="le-bat-p" type="button"
      onClick=${()=>maskPhoto(photo,after=>replace(photo,after))} disabled=${writer.busy}>
      <${ReceiptPicture} photo=${photo}/><span>第 ${l.find(r=>r.receipt===photo).page} 張 · 遮住資料</span></button>`)}</div>`}
    ${o.say && html`<p class="cz-dim">「${o.say}」</p>`}${o.note && html`<p class="cz-dim">${o.note}</p>`}
    ${l.length>20&&html`<div class="le-hold le-batch-choices">
      <small role="status">已選 ${good.length} / ${l.length} 筆</small>
      <${Btn} size="s" kind="plain" onClick=${()=>set(old=>old.map(r=>({...r,choice:false})))}>取消全選</${Btn}>
      <${Btn} size="s" kind="plain" onClick=${()=>set(old=>old.map(r=>({...r,choice:undefined})))}>選取未重複的交易</${Btn}>
    </div>`}
    <${RecordPages} list=${l} size=${20} reveal=${reveal} show=${(part,start)=>html`<ul>${part.map((r,offset) => {
      const i=start+offset;
      return html`<li key=${r.k} class=${r.on ? '' : 'is-off'}><${Check} on=${r.on} label=${`第 ${i + 1} 筆${r.on ? '要記' : '不記'}`} onChange=${(on) => up(r.k, { choice:on })} /><button type="button" class="le-bat-c" aria-label=${`分類：${iconFor(r).name}`} disabled=${r.type === 'move'} onClick=${(e) => pick(e, r)}><${CatIcon} c=${iconFor(r)} /></button><${Input} value=${r.title} placeholder=${r.type === 'in' ? '哪來的' : '買了什麼'} aria-label=${`第 ${i + 1} 筆名稱`} maxlength="60" onInput=${(title) => up(r.k, { title, ...(!r.own && { category: L.guessCat(title,r.refundOf?'out':r.type) }) })} /><${Input} class="le-bat-n" value=${r.amount} inputmode="decimal" placeholder="0" aria-label=${`第 ${i + 1} 筆金額`} maxlength="120" aria-invalid=${Number.isNaN(totalOf(r))} onInput=${amount=>up(r.k,{amount})} />
      ${r.on&&Number.isNaN(totalOf(r))&&html`<p class="le-warn" role="alert">請核對金額和幣別的小數位數</p>`}
      <div class="le-bat-m"><${Seg} size="s" label="收入或支出" value=${r.refundOf?'refund':r.type} options=${r.type === 'move' ? [{ v: 'move', label: '轉帳' }] : [{ v: 'out', label: '支出' }, { v: 'in', label: '收入' },{v:'refund',label:'退款'}]} onChange=${v=>up(r.k,{
        type:v==='refund'?'in':v,refundOf:v==='refund'?'external':null,transferHint:false,category:L.guessCat(r.title,v==='in'?'in':'out')})} /><${DateField} size="s" clear=${false} value=${r.date} label="哪一天" onChange=${(date) => up(r.k, { date })} />${!scope?.projectId && L.accounts().length > 0 && r.type !== 'move' && html`<${AccSelect} value=${r.account} onChange=${(account) => up(r.k, { account })} />`}${r.type!=='move'&&!foreign(r)&&html`<${Btn} kind="plain" size="s" aria-label=${`第 ${i+1} 筆幣別`}
        onClick=${()=>chooseCurrency(r.currency||L.base(),currency=>up(r.k,currency===r.currency?{}:{currency,...ratePatch('')}))}>${r.currency||L.base()}</${Btn}>`}${r.shop && !r.invoice && html`<span class="cz-side">${r.shop}</span>`}${r.receipt instanceof Blob&&html`<${Btn} kind="plain" size="s" icon="x" onClick=${()=>up(r.k,{receipt:null})}>移除第 ${r.page} 張收據</${Btn}>`}
      ${r.invoice&&html`<span class="le-invoice-code" translate="no">${r.invoice}${r.shop?' · '+r.shop:''}</span>`}
      ${r.transferHint&&html`<span class="le-warn">可能是轉帳，請補選帳戶</span>`}
      ${different(r)&&html`<span class="le-warn">跨幣別轉帳請從「記一筆」填寫實際到帳金額。</span>`}
      ${!r.group&&r.items?.length>0&&html`<${ReceiptParts} row=${r} up=${up}/>`}
      ${r.group&&l.find(x=>x.group===r.group)?.k===r.k&&html`<${Btn} size="s" icon="arrow-counter-clockwise" kind="plain" onClick=${()=>join(r.group)}>合回一筆</${Btn}>`}
      ${r.group&&r.items?.[0]?.n>1&&html`<span class="cz-side">數量 ${r.items[0].n}</span>`}
      ${r.items?.length>1&&!r.lineAdjustment&&!exactItems(r,L.base())&&html`<span class="cz-side">品項不完整或與金額不同，按總額記帳</span>`}
      ${!r.transferHint&&exactItems(r,L.base()) && html`<${Btn} size="s" kind="plain" icon="split" onClick=${() => split(r)}>分開記</${Btn}>`}${r.same && html`<span class="le-same"><${Icon} n="copy" />已經有一筆一樣的</span>`}<span class="sp" /><${IconBtn} n="x" size="s" label=${`拿掉第 ${i + 1} 筆`} onClick=${() => set((x) => x.filter((y) => y.k !== r.k))} />
      <${BatchRate} row=${r} index=${i} list=${l} up=${up} set=${set} />
      </div></li>`;})}</ul>`}/>
    <div ref=${end}><${Btn} size="s" kind="plain" icon="plus" onClick=${add}>再加一列</${Btn}></div>
    ${unfinished.length>0&&html`<p role="status" class="cz-dim">還有 ${unfinished.length} 筆未填完。請補上有效金額或取消勾選。</p>`}
    ${missing>0&&html`<p class="le-warn" role="status">有 ${missing} 筆缺少匯率，會保留原幣金額，暫不計入合計。</p>`}
    ${future.length>0&&html`<div class="le-hold le-import-next">
      <small role="status">這批有 ${future.length} 筆未到期。可以先保留整批，或取消勾選未到期的項目。</small>
      <${Btn} size="s" kind="plain" onClick=${()=>set(old=>old.map(r=>needsTime(r,T)?{...r,choice:false}:r))}>略過未來的交易</${Btn}>
    </div>`}
    ${unverified&&html`<p role="status" class="cz-dim">退款或轉帳需要核對。請先存到待確認，再配對原交易或檢查帳戶。</p>`}
    ${good.length>2000&&html`<small>待確認每批最多 2,000 筆。</small>`}
    <div class="le-hold"><${Btn} kind=${waiting?'primary':undefined} size="s" icon="inbox" disabled=${writer.busy||unfinished.length>0||!good.length||good.length>2000} onClick=${()=>submit(true)}>存到待確認</${Btn}></div>
    <footer><span class="cz-side">${waiting?'暫不入帳 · ':''}${[sum && `支出 ${L.fmt(sum)}`, inn && `收入 ${L.fmt(inn)}`].filter(Boolean).join('・')}${missing>0&&html`<small class="le-warn">${missing} 筆未換算</small>`}</span><span class="sp" />${!waiting&&html`<${Btn} type="submit" kind="primary" disabled=${writer.busy||unfinished.length>0||!good.length}>${o.preview?'確認記帳':good.length ? `記下 ${good.length} 筆` : '記下來'}</${Btn}>`}</footer></form>`;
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
