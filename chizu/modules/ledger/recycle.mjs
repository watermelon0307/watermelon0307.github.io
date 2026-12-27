import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { areaOf } from '../../core/privacy.mjs';
import { dateOf,fmtRelDay } from '../../core/time.mjs';
import { Btn, Empty, Search, toast, useMore } from '../../core/ui.mjs';
import { days } from '../trash/data.mjs';
import { bookShut, shut } from './lock.mjs';
import { passBook } from './safe.mjs';
import { nameOf,catOf,planOrigin, fmt,verifyEntry,feeParent } from './data.mjs';

const caption=o=>o.kind==='budget'?(o.cat==='all'?'整個月的預算':catOf(o.cat).name):
  o.kind==='expense'?nameOf(o):o.title||kindInfo(o.kind).name;
const parent=o=>o.kind==='lbook'?o:o.bookId?store.get(o.bookId):null;

export function recover(o){
  const row=store.peek(o.id), book=parent(o);
  if(shut()||!row?.deletedAt||bookShut(book))return;
  if(row.bookId&&(!book||book.deletedAt||book.role==='view'))return toast('請先復原帳本並確認你可以編輯。');
  if(row.kind==='expense'&&row.refundOf){
    try{verifyEntry({...row,deletedAt:null});}catch(e){return toast(e.message,{tone:'warn'});}
  }
  const ids=[row.id];
  if(row.kind==='expense')for(const fee of store.all('expense',{trash:true})){
    if(fee.deletedAt===row.deletedAt&&feeParent(fee)===row.id)ids.push(fee.id);
  }
  if(feeParent(row)){
    if(!store.peek(feeParent(row))||store.peek(feeParent(row)).deletedAt)return toast('請先復原這筆手續費對應的交易。');
    try{verifyEntry({...row,deletedAt:null});}catch(e){return toast(e.message,{tone:'warn'});}
  }
  if(row.kind==='lbook')for(const e of store.all('expense',{trash:true})){
    if(e.deletedAt===row.deletedAt&&e.bookId===row.id)ids.push(e.id);
  }
  store.restore(ids,{label:'復原錢包資料'});
  toast(ids.length>1&&row.kind==='lbook'?`已復原帳本與 ${ids.length-1} 筆交易`:'已放回錢包',{undo:true});
}
export function Recycle(){
  const [q,set]=useState(''), kinds=areaOf('money').kinds;
  const list=[], locked=new Set();
  if(!shut())for(const kind of kinds)for(const o of store.all(kind,{trash:true})){
    if(kind==='moneydraft'&&o.processed)continue;
    const b=parent(o);
    if(b&&bookShut(b)){locked.add(b.id);continue;}
    if(o.bookId&&b?.deletedAt)continue;
    const words=[caption(o),kindInfo(kind).name,o.date].join(' ').toLowerCase();
    if(words.includes(q.trim().toLowerCase()))list.push(o);
  }
  list.sort((a,b)=>b.deletedAt.localeCompare(a.deletedAt));
  const [n,more]=useMore(list.length,60);
  return html`<div class="le-main le-recycle">
    <section class="le-card">
      <header><h2>已刪除的紀錄</h2></header>
      <p class="cz-dim">${days()?`跟垃圾桶一起保留 ${days()} 天。`:'已關閉自動清除。'}復原帳本時，會一起放回同批刪除的交易。</p>
      <${Search} value=${q} onInput=${set} placeholder="搜尋已刪除的紀錄"/>
      ${[...locked].map((id,i)=>html`<${Btn} key=${id} icon="lock" onClick=${()=>passBook(id)}>檢視上鎖帳本 ${i+1}</${Btn}>`)}
      ${list.slice(0,n).map(o=>html`<div key=${o.id} class="le-row is-still">
        <span class="le-row-t"><b>${caption(o)}</b>
        <small>${kindInfo(o.kind).name} · ${fmtRelDay(dateOf(o.deletedAt))}刪除${o.kind==='expense'?' · '+fmt(o.amount,o.currency):o.kind==='budget'?' · '+fmt(o.amount,o.amountUnit||planOrigin(o)):''}</small></span>
        <${Btn} size="s" disabled=${!!o.bookId&&parent(o)?.role==='view'} onClick=${()=>recover(o)}>放回錢包</${Btn}>
      </div>`)}
      ${more}
      ${!list.length&&html`<${Empty} icon="trash" title=${q?'沒有符合的紀錄':'目前沒有可以復原的紀錄'}/>`}
    </section>
  </div>`;
}
