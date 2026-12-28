// 預覽只呈現交換檔可帶出的欄位。即使本機交易連著私人帳戶或收據，也不在這裡顯示。
import {html} from '../../core/lib.mjs';
import {Icon} from '../../core/ui.mjs';
import {store} from '../../core/store.mjs';
import {RecordPages} from './records.mjs';
import {sharesOf,paymentsOf} from './split.mjs';
import {bookPrice} from './short-price.mjs';
import {nameOf,catOf} from './data.mjs';

const amount=(e,main)=>(e.type==='in'?'+':e.type==='out'?'−':'')+bookPrice(e.amount,e.currency,main);
const receiptLabel=e=>e.refundOf?'退款':e.type==='in'?'收入':'付款';
function Line({e,book,compare,main,after}){
  const member=k=>book.members.find(m=>m.id===k)?.name||'未指定';
  const parts=map=>[...map].map(([k,n],i)=>html`<span class="le-member-price" key=${k}>
    ${member(k)} ${bookPrice(n,e.currency,main)}${i+1<map.size?'、':''}</span>`);
  const heading=after&&[e.date!==after.date&&e.date,nameOf(e)!==nameOf(after)&&nameOf(e)].filter(Boolean).join(' · ');
  const extra=[e.time,e.shop,e.category&&catOf(e.category,e.refundOf?'out':e.type).name,...(e.categoryPath||[]),...(e.tags||[]).map(t=>'#'+t)].filter(Boolean).join(' · ');
  return html`<div>
    ${compare&&html`<small><b>${compare}</b>${heading&&' · '+heading}</small>`}
    ${e.settle?html`<small>${member(e.settle.from)} → ${member(e.settle.to)}</small>`:e.split&&html`
      <small>${receiptLabel(e)} · ${parts(paymentsOf(e))}</small>
      <small>分攤 · ${parts(sharesOf(e))}</small>
      ${e.refundOf==='external'&&html`<small>未配對原消費</small>`}
      ${e.split.lines?.map(l=>html`<small>${l.name} · ${bookPrice(l.amount,e.currency,main)} · ${l.members.map(member).join('、')}</small>`)}`}
    ${extra&&html`<small>${extra}</small>`}
    ${e.note&&html`<small>${e.note}</small>`}
  </div>`;
}

export function BookChanges({plan,main}){
  const chosen=new Set(plan.conflicts.map(c=>c.id));
  const rows=(list,label,edit=false)=>list.filter(e=>!chosen.has(e.id)).map(e=>({e,label,date:e.date,old:edit&&store.peek(e.id)}));
  const list=[...rows(plan.remove,'移到回收站'),...rows(plan.change,'更新',true),...rows(plan.add,'新增')];
  const show=(items,start)=>html`<div class="le-share-changes" key=${start}>
    ${items.map(({label,e,old})=>html`<details key=${e.id}>
      <summary><b>${label}</b> · ${e.date} · ${nameOf(e)} · ${old&&html`${amount(old,main)} → `}${amount(e,main)}</summary>
      <section>
        ${old&&html`<${Line} main=${main} e=${old} after=${e} book=${plan.had} compare="修改前"/>`}
        <${Line} main=${main} e=${e} book=${plan.patch} compare=${old?'修改後':''}/>
      </section>
    </details>`)}
  </div>`;
  return html`<${RecordPages} list=${list} size=${50} show=${show} bottom=${false}/>`;
}

// 共同帳本的更新可以逐筆核對。刪除也只會在使用者確認整份檔案後送進回收站。
export function BookConflicts({plan,main,choices,choose}){
  if(!plan.conflicts.length)return null;
  const side=(e,book,file,showName,showDate)=>html`<div class="le-copy">
    <small>${file?'對方檔案':'這台裝置'}</small>
    ${e?html`<b>${amount(e,main)}</b>
      ${showName&&html`<span translate=${e.title?'no':null}>${nameOf(e)}</span>`}
      ${showDate&&html`<small>${e.date}</small>`}
      <${Line} e=${e} main=${main} book=${book}/>`:html`<b>移到回收站</b>`}
  </div>`;
  const show=items=>html`<div class="le-book-diffs">
    ${items.map(({id,local,incoming})=>{
      const changedName=incoming&&nameOf(local)!==nameOf(incoming),changedDay=incoming&&local.date!==incoming.date;
      return html`<article key=${id}>
      <header><b translate=${local.title&&!changedName?'no':null}>${changedName?'名稱變更':nameOf(local)}</b>
        ${!changedDay&&html`<small>${local.date.replaceAll('-','.')}</small>`}</header>
      ${incoming&&Boolean(local.refundOf)!==Boolean(incoming.refundOf)&&html`<p class="cz-dim">退款會抵扣支出，不計入收入。</p>`}
      <div class="le-copy-pair">${side(local,plan.had,false,changedName,changedDay)}${side(incoming,plan.patch,true,changedName,changedDay)}</div>
      <div role="group" aria-label=${'核對 '+nameOf(local)}>
        <button type="button" aria-pressed=${!choices.has(id)} onClick=${()=>choose(id,false)}>${!choices.has(id)&&html`<${Icon} n="check"/>`}保留本機</button>
        <button type="button" aria-pressed=${choices.has(id)} class=${!incoming?'is-destructive':''}
          onClick=${()=>choose(id,true)}>${choices.has(id)&&html`<${Icon} n="check"/>`}${incoming?'使用對方版本':'同意移除'}</button>
      </div>
    </article>`;})}
  </div>`;
  return html`<section class="le-book-review">
    <strong>${plan.conflicts.length} 筆需要核對</strong>
    <p class="cz-dim">兩邊有不同版本。預設保留本機，選好後再確認匯入。</p>
    <${RecordPages} list=${plan.conflicts} size=${8} show=${show}/>
    ${plan.invalid&&html`<p role="alert" class="le-warn">${plan.invalid}</p>`}
  </section>`;
}
