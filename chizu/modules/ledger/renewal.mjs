import {MonthAmount,useMonthGrid} from './month-amount.mjs';
import { html, useState } from '../../core/lib.mjs';
import { today, startOfMonth, endOfMonth, addMonths, monthGrid, WEEK, fmtDate, fmtShort } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn } from '../../core/ui.mjs';
import * as L from './data.mjs';
import * as S from './subdata.mjs';
import { shut } from './lock.mjs';

export function repeatedServices(on){
  const groups=new Map();
  for(const s of on){
    const key=s.title?.normalize('NFKC').toLowerCase().replace(/[\s_-]|月付|年付|月繳|年繳|月費|年費|訂閱|包月|包年/g,'');
    if(!key)continue;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(s);
  }
  return [...groups.values()].filter(rows=>rows.length>1);
}
export function charges(from,to) {
  if(shut())return [];
  const services=new Map(S.all().map(s=>[s.id,s]));
  const past=L.pick({from,to}).filter(e=>e.fixId&&services.has(e.fixId)&&e.type==='out')
    .map(e=>({sub:services.get(e.fixId),date:e.date,entry:e}));
  const keys=new Set(past.map(x=>x.sub.id+x.date));
  const due=L.ahead(from,to).filter(x=>services.has(x.sub.id)&&!keys.has(x.sub.id+x.date));
  return [...past,...due].sort((a,b)=>a.date.localeCompare(b.date));
}
export function Renewal({on,open}){
  const ref=useMonthGrid();
  const T=today(), [month,go]=useState(startOfMonth(T)), [date,select]=useState(null);
  if(shut())return null;
  const first=settings.get('week.first',1), all=charges(month,endOfMonth(month)), groups=repeatedServices(on);
  const list=date?all.filter(x=>x.date===date):all, steps=monthGrid(month,first);
  function cycle(n){go(addMonths(month,n));select(null);}
  const show=({sub,date,entry})=>entry?'已入帳':S.onTrial(sub)&&date===sub.start?'試用結束':date<=T?'待確認':'預計扣款';
  const fee=({entry,sub,date})=>entry||{currency:sub.currency,amount:L.expectedAmount(sub,date)};
  return html`${groups.length>0&&html`<section class="le-card le-similar">
      <h2>可能重複訂閱</h2>
      <p class="cz-dim">有名稱相近的服務，請核對方案與付款帳戶。變更這裡的紀錄不會取消服務。</p>
      ${groups.map(rows=>html`<div key=${rows[0].id} class="le-acts">
        ${rows.map(s=>html`<${Btn} key=${s.id} size="s" onClick=${()=>open(s.id)}>${L.nameOf(s)} · ${L.fmt(s.amount,s.currency)}</${Btn}>`)}
      </div>`)}
    </section>`}
    <section class="le-card le-month le-renewal">
      <header><h2>訂閱日曆</h2><span class="sp"/>
        <span class="le-renewal-month"><${IconBtn} n="caret-left" label="上一個月" size="s" onClick=${()=>cycle(-1)}/>
        <${Btn} size="s" kind="plain" onClick=${()=>{go(startOfMonth(T));select(null);}}>${month.slice(0,7).replace('-','.')}</${Btn}>
        <${IconBtn} n="caret-right" label="下一個月" size="s" onClick=${()=>cycle(1)}/></span>
      </header>
      <div ref=${ref} class="le-month-grid" role="group" aria-label="訂閱日曆">
        ${Array.from({length:7},(_,i)=>html`<span key=${i}>${WEEK[(i+first)%7]}</span>`)}
        ${steps.map(d=>{
          if(!d.startsWith(month.slice(0,7)))return html`<i key=${d}/>`;
          const items=all.filter(x=>x.date===d), e=items.length&&fee(items[0]);
          const t=items.length>1?items.length+' 筆':e?L.fmt(e.amount,e.currency):'';
          return html`<button type="button" key=${d} aria-label=${fmtDate(d)+' '+t} aria-pressed=${d===date} aria-current=${d===T?'date':undefined}
            onClick=${()=>select(d===date?null:d)}><span>${+d.slice(8)}</span><${MonthAmount} text=${t} count=${items.length}/></button>`;
        })}
      </div>
      <div class="le-pay-h"><b>${date?fmtShort(date):'整個月'} · ${list.length} 筆</b>
        ${date&&html`<${Btn} kind="plain" size="s" onClick=${()=>select(null)}>看整月</${Btn}>`}</div>
      ${list.map(x=>html`<button type="button" class="le-row" key=${x.sub.id+x.date} onClick=${()=>open(x.sub.id)}>
        <span class="le-row-t"><b>${L.nameOf(x.sub)}</b><small>${fmtShort(x.date)} · ${show(x)}</small></span>
        <b>${L.fmt(fee(x).amount,fee(x).currency)}</b></button>`)}
      ${!list.length&&html`<p class="cz-dim">這段時間沒有扣款紀錄或預定扣款。</p>`}
    </section>`;
}
