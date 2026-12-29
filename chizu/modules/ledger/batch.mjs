import { html, useState, useRef, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Input, normalizeInput, Check, Seg, DateField, popover, toast, confirm } from '../../core/ui.mjs';
import { useReceiptWriter, ReceiptPicture, maskPhoto } from './receipt-photo.mjs';
import { ReceiptParts } from './receipt-parts.mjs';
import { exactItems } from './receipt-model.mjs';
import { activeTarget, targetLabel, withTarget } from './capture-target.mjs';
import { me } from '../../core/account.mjs';
import * as L from './data.mjs';
import { checkTotal } from './entry-total.mjs';
import { readList, dateProblem } from './read.mjs';
import { newId } from '../../core/id.mjs';
import { RecordPages } from './records.mjs';
import { enqueue } from './review-data.mjs';
import { duplicate } from './duplicate.mjs';
import { CatIcon, iconFor } from './parts.mjs';
import { CatGrid, AccSelect } from './form.mjs';
import { validDate, needsTime } from './checks.mjs';
import { currentDay } from './rollover.mjs';
import { chooseCurrency } from './currency-select.mjs';
import { moneyValue, parseRate } from './calc.mjs';
import { put, different, needsReview, foreign } from './capture-rows.mjs';

// ── 一次好幾筆 ── 每列都能改；可能重複的先不勾
let rid = 0; const blank = (date = today()) => ({ k: ++rid, on: true, type: 'out', date, title: '', amount: '', category: null, account: L.useAcc() });
// 既有交易與這一批中較早出現的交易都要比較。仍能勾回確實買了兩次的項目。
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
// 合計提示隨修改、重複排除和勾選更新。確認差額只對當前這次選擇有效。
function TotalNote({result,count,accepted,toggle,anchor}){
  const {amount,unit,match,problem,delta}=result;
  const declared=result.onlyCount?'原句 '+result.count+' 筆':amount!=null?'原句合計 '+L.fmt(amount,unit):'核對合計';
  const amountText=delta==null?'':delta===0?'金額相符':delta>0?'多 '+L.fmt(delta,unit):'少 '+L.fmt(-delta,unit);
  const message=result.onlyCount?`已選 ${count} 筆`:problem||(match?'與所選 '+count+' 筆相符':
    '已選 '+L.fmt(result.sum,unit)+'，'+amountText+
    (result.count&&result.count!==count?' · 原句 '+result.count+' 筆，已選 '+count+' 筆':''));
  return html`<div ref=${anchor} tabindex="-1" class=${match?'le-stated is-same':'le-stated'}>
    <div role="status"><${Icon} n=${match?'check-circle':'list-checks'} size=${17}/>
      <span><b>${declared}</b> · ${message}</span>
    </div>
    ${!match&&count>0&&html`<label><input type="checkbox" checked=${accepted}
      onChange=${e=>toggle(e.currentTarget.checked)}/>已核對，採用所選的 ${count} 筆</label>`}
  </div>`;
}
export function Batch({ rows, o, close }) {
  const writer=useReceiptWriter();
  const originals=useRef(new Map());
  const {scope}=o,owner=useRef(me.peek().id),base=useRef(L.base());
  const fresh=date=>withTarget({...blank(date||scope?.date),account:scope?null:L.useAcc()},scope);
  const [list,set]=useState(()=>rows.length?prepare(rows,scope):[fresh(),fresh(),fresh()]),end=useRef(),tally=useRef();
  const [totals,setTotals]=useState(o.totals),[approval,approve]=useState(null);
  const l=checkBatch(list),[reveal,show]=useState(null);
  useEffect(()=>{
    if(!o.signal)return;
    const leave=()=>close(null);
    if(o.signal.aborted)leave();
    else o.signal.addEventListener('abort',leave,{once:true});
    return ()=>o.signal.removeEventListener('abort',leave);
  },[o.signal]);
  const privateRows=o.signal||totals||rows.some(r=>r.items?.length||r.receipt||r.invoice||r.shop);
  const hidden=o.signal?.aborted||o.sourceActive?.()===false||base.current!==L.base()||!activeTarget(scope)||owner.current!==me.value.id||!!(privateRows&&L.veiled());
  useLayoutEffect(()=>{if(hidden)close(null);},[hidden]);
  if(hidden)return null;
  const up = (k, p) => set(x => x.map(r => r.k === k ? { ...r, ...p, ...(r.choice===true && signature({...r,...p})!==signature(r)?{choice:null}:{}) } : r));
  const good = l.filter(r => r.on && !badRate(r) && totalOf(r)>0 && validDate(r.date) && (r.type !== 'move' || (r.account && r.to && r.account!==r.to)));
  const stated=totals&&checkTotal(totals,good.map(r=>({...r,amount:totalOf(r)})),scope?.currency||L.base());
  const selected=stated?good.map(r=>r.k).join(','):'';
  const accepted=approval?.list===list&&approval.selected===selected;
  const verify=stated&&!stated.match&&!accepted;
  const complete=new Set(good);
  const unfinished=l.filter(r=>r.on&&(r.receipt||r.title.trim()||r.amount||badRate(r))&&!complete.has(r));
  const T=currentDay(),unverified=good.some(needsReview);
  const future=good.filter(r=>needsTime(r,T)),waiting=unverified||future.length>0;
  const total = type => good.filter(r=>r.type===type&&!r.transferHint&&!r.refundOf).reduce((n,r)=>n+(L.toBase(r,totalOf(r))||0),0);
  const sum=total('out'), inn=total('in'), missing=good.filter(r=>r.type!=='move'&&L.toBase(r,1)==null).length;
  const add = () => { show({index:list.length});set((x) => [...x, fresh(x.at(-1)?.date)]); setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 30); };
  const paste=e=>{
    const text=normalizeInput(e.clipboardData?.getData('text/plain')||'');
    if(!/[\n\t]/.test(text))return;
    const problem=dateProblem(text);
    if(problem){e.preventDefault();toast(problem,{tone:'warn'});return;}
    const {rows:got,totals:stated,problem:lineError}=readList(text.replace(/\t/g,' '),scope?.currency,scope?.date,scope?.bookId);
    if(lineError){e.preventDefault();toast(lineError,{tone:'warn'});return;}
    if(!got.length||got.length<2&&!stated)return;
    e.preventDefault();
    const existing=list.filter(r=>r.title||r.amount||r.receipt);
    if(existing.length&&stated)return toast('這批已有明細，請另開一批核對含合計的內容。');
    if(!existing.length)setTotals(stated);
    set([...existing,...prepare(got,scope)]);
  };
  const pick = (e, r) => popover(e.currentTarget, ({ close: c }) => html`<div class="le-pick"><${CatGrid} type=${r.refundOf?'out':r.type} value=${r.category} onPick=${(category) => { up(r.k, { category, own: true }); c(); }} /></div>`, { width: 340 });
  // 拆開後保留時間、付款帳戶、換匯、張數與收據。還原時只看當下仍附著的圖片，
  // 不在復原資料裡留存使用者已遮蔽或移除的原始照片。
  function split(r){
    if(!exactItems(r,L.base())||writer.busy||r.transferHint)return;
    const {receipt,...source}=r;
    originals.current.set(r.k,source);
    const charges=r.items.filter(i=>i.amount>0),paperKey=newId('paper');
    const classify=L.classifier(r.bookId);
    const rows=charges.map(i=>({
      ...fresh(r.date),page:r.page,group:r.k,paperKey,paperCount:charges.length,choice:r.choice,time:r.time,tags:r.tags,note:r.note,
      bookId:r.bookId,projectId:r.projectId,shop:r.shop,vat:r.vat,invoice:r.invoice,receipt,
      account:r.account,currency:r.currency,rate:r.rate,rateTo:r.rateTo,draftRate:r.draftRate,
      title:i.name,amount:String(i.amount),items:[i],category:classify(i.name)||r.category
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
  const valid=()=>base.current===L.base()&&activeTarget(scope)&&owner.current===me.peek().id&&!o.signal?.aborted&&o.sourceActive?.()!==false&&!(privateRows&&L.veiled());
  function submit(wait){
    if(!valid()||verify||!wait&&waiting||unfinished.length||!good.length||writer.busy)return;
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
  const save=!waiting&&html`<${Btn} type="submit" kind="primary" disabled=${writer.busy||verify||unfinished.length>0||!good.length}>${o.preview?'確認記帳':good.length ? `記下 ${good.length} 筆` : '記下來'}</${Btn}>`;
  const hold=html`<div class="le-hold"><${Btn} kind=${waiting?'primary':undefined} size="s" icon="inbox" disabled=${writer.busy||verify||unfinished.length>0||!good.length||good.length>2000} onClick=${()=>submit(true)}>存到待確認</${Btn}></div>`;
  const checkLabel=stated?.problem?'核對合計':stated?.delta?'核對差額':'核對筆數';
  const showTotal=()=>{
    tally.current?.focus({preventScroll:true});
    tally.current?.scrollIntoView({block:'center'});
  };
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
      return html`<li key=${r.k} class=${r.on ? '' : 'is-off'}><${Check} on=${r.on} label=${`第 ${i + 1} 筆${r.on ? '要記' : '不記'}`} onChange=${(on) => up(r.k, { choice:on })} /><button type="button" class="le-bat-c" aria-label=${`分類：${iconFor(r).name}`} disabled=${r.type === 'move'} onClick=${(e) => pick(e, r)}><${CatIcon} c=${iconFor(r)} /></button><${Input} value=${r.title} placeholder=${r.type === 'in' ? '哪來的' : '買了什麼'} aria-label=${`第 ${i + 1} 筆名稱`} maxlength="60" onInput=${(title) => up(r.k, { title, ...(!r.own && { category: L.guessCat(title,r.refundOf?'out':r.type,r.bookId) }) })} /><${Input} class="le-bat-n" value=${r.amount} inputmode="decimal" placeholder="0" aria-label=${`第 ${i + 1} 筆金額`} maxlength="120" aria-invalid=${Number.isNaN(totalOf(r))} onInput=${amount=>up(r.k,{amount})} />
      ${r.on&&Number.isNaN(totalOf(r))&&html`<p class="le-warn" role="alert">請核對金額和幣別的小數位數</p>`}
      <div class="le-bat-m"><${Seg} size="s" label="收入或支出" value=${r.refundOf?'refund':r.type} options=${r.type === 'move' ? [{ v: 'move', label: '轉帳' }] : [{ v: 'out', label: '支出' }, { v: 'in', label: '收入' },{v:'refund',label:'退款'}]} onChange=${v=>up(r.k,{
        type:v==='refund'?'in':v,refundOf:v==='refund'?'external':null,transferHint:false,category:L.guessCat(r.title,v==='in'?'in':'out',r.bookId)})} /><${DateField} size="s" clear=${false} value=${r.date} label="哪一天" onChange=${(date) => up(r.k, { date })} />${!scope?.projectId && L.accounts().length > 0 && r.type !== 'move' && html`<${AccSelect} value=${r.account} onChange=${(account) => up(r.k, { account })} />`}${r.type!=='move'&&!foreign(r)&&html`<${Btn} kind="plain" size="s" class="le-bat-unit" aria-label=${`第 ${i+1} 筆幣別`}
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
    ${missing>0&&html`<p class="le-warn" role="status">有 ${missing} 筆缺少匯率，保留原幣，暫不計入 ${L.base()} 總額。</p>`}
    ${future.length>0&&html`<div class="le-hold le-import-next">
      <small role="status">這批有 ${future.length} 筆未到期。可以先保留整批，或取消勾選未到期的項目。</small>
      <${Btn} size="s" kind="plain" onClick=${()=>set(old=>old.map(r=>needsTime(r,T)?{...r,choice:false}:r))}>略過未來的交易</${Btn}>
    </div>`}
    ${unverified&&html`<p role="status" class="cz-dim">退款或轉帳需要核對。請先存到待確認，再配對原交易或檢查帳戶。</p>`}
    ${good.length>2000&&html`<small>待確認每批最多 2,000 筆。</small>`}
    ${stated&&html`<${TotalNote} result=${stated} count=${good.length} accepted=${accepted} anchor=${tally}
      toggle=${on=>approve(on?{list,selected}:null)}/>`}
    ${!stated&&hold}
    <footer class=${stated?'le-tally-bar':''}>
      ${verify?html`<button type="button" class="le-check-total" onClick=${showTotal}>${checkLabel}<${Icon} n="caret-up" size=${14} /></button>`:html`<span class="cz-side">${waiting?'暫不入帳 · ':''}${[sum && `支出 ${L.fmt(sum)}`, inn && `收入 ${L.fmt(inn)}`].filter(Boolean).join('・')}${missing>0&&html`<small class="le-warn">${missing} 筆未換算</small>`}</span>`}
      <span class="sp" />
      ${stated?html`<div class="le-tally-actions">${hold}${save}</div>`:save}</footer></form>`;
}
