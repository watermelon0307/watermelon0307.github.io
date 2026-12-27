import { html } from '../../core/lib.mjs';
import { today, startOfWeek, addDays } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconField, Icon, Field, Input, Select, Options, download } from '../../core/ui.mjs';
import { toDelimited } from '../../calc/delimited.mjs';
import { usePane } from '../../core/router.mjs';
import * as L from './data.mjs';
import { memberName, paymentsOf } from './split.mjs';
import { bookShut, shut } from './lock.mjs';

export const bookStyles=[
 ['日常','wallet','cheese'], ['旅行','plane','sea'], ['家庭','house','caramel'], ['學生','book-open','taro'],
 ['遊戲','gamepad-2','sea'], ['寵物','paw-print','caramel'], ['購物','shopping-bag','strawberry'],
 ['專案','code','taro'], ['伙食','utensils','cheese'], ['護膚','sparkles','strawberry'], ['植物','sprout','matcha']
];
const cycles=[{v:'all',label:'整本'},{v:'month',label:'每月'},{v:'week',label:'每週'}];
const palette=[['cheese','起司'],['matcha','抹茶'],['sea','海藍'],['taro','芋紫'],['strawberry','草莓'],['caramel','焦糖'],['cocoa','可可']].map(([v,label])=>({v,label}));
export const initialStyle=b=>({cycle:b?.cycle||'all',budget:b?.budget||'',mark:b?.mark||'wallet',tint:b?.tint||'cheese',favorites:b?.favorites||[]});
export function BookStyle({v,change,cur}) {
  return html`<div class="le-main">
    <${Field} row label="封面圖示"><${IconField} value=${v.mark} onChange=${mark=>change({...v,mark:mark||'wallet'})} color=${`var(--${v.tint})`}/></${Field}>
    <${Field} row label="主題"><${Select} size="s" label="主題" value=${v.tint} options=${palette} onChange=${tint=>change({...v,tint})}/></${Field}>
    <${Field} row label="統計週期"><${Select} size="s" label="統計週期" value=${v.cycle} options=${cycles} onChange=${cycle=>change({...v,cycle})}/></${Field}>
    <${Field} label=${`帳本預算（${cur}）`} hint="依帳本幣別統計，留空可略過。"><${Input} inputmode="decimal" value=${v.budget} aria-label="帳本預算" onInput=${budget=>change({...v,budget})}/></${Field}>
    <details class="le-pref"><summary>常用分類 · ${v.favorites.length}</summary>
      <p class="cz-dim">選取的支出類別會排在這本帳最前面。</p>
      <${Options} label="常用分類" multi value=${v.favorites} options=${L.cats().map(c=>({v:c.id,icon:c.icon,label:c.name}))} onChange=${favorites=>change({...v,favorites})}/>
    </details>
  </div>`;
}

export function bookTotals(b,rows,now=today()){
  const fromWeek=startOfWeek(now,settings.get('week.first',1));
  const [from,to]=b.cycle==='month'?L.monthSpan(L.monthKey(now)):b.cycle==='week'?[fromWeek,addDays(fromWeek,6)]:[null,null];
  let income=0,spent=0,miss=0;
  for(const e of rows){
    if(e.type==='move' || (from&&(e.date<from||e.date>to))) continue;
    const n=L.inCur(e,e.amount,b.currency);
    if(n===null){miss++;continue;}
    if(e.refundOf)spent-=n;
    else if(e.type==='in')income+=n;
    else spent+=n;
  }
  return {income,spent,miss,from,to,left:(b.budget||0)-spent};
}

export function BookSummary({b,rows,pay}) {
  const pane=usePane(), t=bookTotals(b,rows), fmt=n=>L.fmt(n,b.currency);
  const exportFile=()=>{
    if(shut()||bookShut(b)||L.veiled())return;
    const names=id=>b.members.find(m=>m.id===id)?.name||memberName(id,b);
    const report=[['日期','名稱','類型','墊付人','金額','幣別',...b.members.map(m=>m.name+'分到')],
      ...rows.map(e=>{const shares=L.sharesOf(e);return [e.date,L.nameOf(e),e.settle?'還款':e.refundOf?'退款':e.type==='in'?'收入':'支出',
        e.settle?names(e.settle.from)+' → '+names(e.settle.to):[...paymentsOf(e)].map(([id,n])=>names(id)+' '+n).join('、'),e.amount,e.currency,...b.members.map(m=>shares.get(m.id)||0)];}),
      [],['付款人','收款人','待結算',b.currency],...pay.map(x=>[names(x.from),names(x.to),x.amount,b.currency])];
    download('\uFEFF'+toDelimited(report,',',{guard:true}),`結算報告-${today()}.csv`,'text/csv;charset=utf-8');
  };
  return html`<section class="le-card">
    <header><h2 class=${'le-bookmark t-'+(b.tint||'cheese')}><${Icon} n=${b.mark||'wallet'}/>${cycles.find(c=>c.v===b.cycle)?.label||'整本'}收支</h2>
      <${Btn} kind="plain" size="s" icon="calendar-days" onClick=${()=>pane.go('#/ledger/journal?book='+b.id)}>消費日曆</${Btn}></header>
    ${t.from && html`<small class="cz-dim">${t.from} – ${t.to}</small>`}
    <dl class="le-pairs">
      <div><dt>帳本支出</dt><dd>${fmt(t.spent)}</dd></div>
      <div><dt>帳本收入</dt><dd>${fmt(t.income)}</dd></div>
      ${b.budget>0&&html`<div><dt>剩餘預算</dt><dd class=${t.left<0?'is-neg':''}>${fmt(t.left)} / ${fmt(b.budget)}</dd></div>`}
    </dl>
    ${t.miss>0&&html`<p class="cz-dim">${t.miss} 筆缺少匯率，沒有計入。</p>`}
    ${rows.length>0&&!L.veiled()&&html`<div><${Btn} size="s" icon="download" onClick=${exportFile}>匯出全期結算報告</${Btn}></div>`}
  </section>`;
}
