import { html } from '../../core/lib.mjs';
import { Btn } from '../../core/ui.mjs';
import { adjustedLines } from './receipt-lines.mjs';
import { exactItems } from './receipt-model.mjs';
import { rounded } from './currencies.mjs';
import { base,fmt,veiled } from './data.mjs';

// 這裡只改預覽列。確認前可以隨時退回紙本的價錢，也能完全略過品項。
export function ReceiptParts({row:r,up}){
  if(!r.items?.length||veiled())return null;
  const currency=r.currency||base(),money=n=>fmt(n,currency);
  const next=adjustedLines(r),same=exactItems(r,currency),one=r.items.length===1;
  const total=rounded(r.items.reduce((s,i)=>s+(Number(i.amount)||0),0),currency);
  const delta=Number(r.amount)-total;
  const valid=same||one&&total===Number(r.amount);
  return html`<details class="le-parts">
    <summary>核對品項 · ${r.items.length} 項</summary>
    <div class="le-parts-table">
      <header><span>品名與數量</span><span>小計</span>${next&&html`<span>分攤後</span>`}</header>
      ${r.items.map((i,index)=>html`<div><span><b translate="no">${i.name}</b> × ${i.n||1}</span>
        <span>${money(i.amount)}</span>${next&&html`<strong>${money(next[index].amount)}</strong>`}</div>`)}
      <footer><span>合計</span><span>${money(total)}</span>${next&&html`<strong>${money(Number(r.amount))}</strong>`}</footer>
    </div>
    ${next&&html`<p class="cz-dim">${delta<0?'折扣':'額外費用'} ${money(Math.abs(delta))}，依各項金額比例分攤。尾差從第一項起分配。</p>`}
    ${r.beforeAllocation&&html`<p class="cz-dim">已套用分攤。請先核對各項金額。</p>`}
    ${!next&&!valid&&html`<p class="cz-dim">品項不完整或與金額不同，按總額記帳</p>`}
    <div class="le-acts">
      ${next&&html`<${Btn} size="s" onClick=${()=>up(r.k,{items:next,beforeAllocation:r.items})}>套用分攤</${Btn}>`}
      ${r.beforeAllocation&&html`<${Btn} size="s" onClick=${()=>up(r.k,{items:r.beforeAllocation,beforeAllocation:null})}>還原原價</${Btn}>`}
      <${Btn} size="s" kind="plain" onClick=${()=>up(r.k,{items:[],beforeAllocation:null,lineAdjustment:null})}>只留總額</${Btn}>
    </div>
  </details>`;
}
