import { html } from '../../core/lib.mjs';
import { Btn, IconBtn, Input, Toggle } from '../../core/ui.mjs';
import { byItem } from './apportion.mjs';
import { readLines, portions } from './split-entry.mjs';
import { memberName } from './split.mjs';
import { fmt, round } from './data.mjs';

export function linesFor(v,amount,ids){
  const items=(v.items||[]).filter(x=>x.amount>0).slice(0,100);
  const lines=(items.length?items:[{name:v.title,amount}]).map(x=>({
    name:x.name||'',amount:x.amount||'',members:ids.slice()
  }));
  return {mode:'items',lines,parts:byItem(lines,v.currency)};
}
export function SharedItems({book,v,amount,up}){
  const {lines}=v.split, c=v.currency;
  const update=next=>up({split:{...v.split,lines:next,parts:byItem(readLines(next,c),c)}});
  const edit=(i,p)=>update(lines.map((r,j)=>i===j?{...r,...p}:r));
  const values=readLines(lines,c);
  const invalid=values.some(l=>!(l.amount>0));
  const diff=invalid?NaN:round((amount||0)-values.reduce((n,l)=>n+l.amount,0),c);
  return html`<div class="le-distribute">
    ${lines.map(({name,amount,members},i)=>html`<fieldset key=${i}>
      <legend>品項 ${i+1}</legend>
      <div class="le-portion">
        <${Input} aria-label=${`品項 ${i+1} 名稱`} value=${name} placeholder="品項名稱" onInput=${x=>edit(i,{name:x.slice(0,60)})} />
        <${Input} aria-label=${`品項 ${i+1} 金額`} inputmode="decimal" value=${amount} placeholder="小計" onInput=${x=>edit(i,{amount:x})}/>
        <${IconBtn} n="x" size="s" label=${`移除品項 ${i+1}`} disabled=${lines.length<2} onClick=${()=>update(lines.filter((_,j)=>j!==i))}/>
      </div>
      <div class="le-parties">
        ${book.members.map(({id})=>{
          const on=members.includes(id);
          return html`<button type="button" key=${id} aria-pressed=${on} onClick=${()=>edit(i,{members:on?members.filter(k=>k!==id):[...members,id]})}>${memberName(id,book)}</button>`;
        })}
      </div>
      ${!members.length&&html`<p class="le-warn">請選要分這一項的人。</p>`}
    </fieldset>`)}
    <div class="le-pay-h"><${Btn} size="s" icon="plus" disabled=${lines.length>=100} onClick=${()=>update([...lines,{name:'',amount:diff>0?diff:'',members:book.members.map(m=>m.id)}])}>加品項</${Btn}>
      <span class=${invalid||diff?'le-warn':'cz-dim'}>${invalid?'請核對品項金額。':diff?`${diff>0?'還差':'多了'} ${fmt(Math.abs(diff),c)}`:'和總額相符'}</span></div>
  </div>`;
}
export function SharedPayments({book,v,amount,up}){
  const s=v.split, multi=s.payments, set=payments=>up({split:{...s,payments}});
  const diff=round((amount||0)-Object.values(portions(multi,v.currency)).reduce((a,b)=>a+b,0),v.currency);
  return html`<div class="le-distribute"><div class="le-pay-h"><b>多人代墊</b>
    <${Toggle} label="多人代墊" on=${!!multi} onChange=${on=>set(on?{[v.payer||book.me]:amount||''}:null)}/></div>
    ${multi&&html`<ul>${book.members.map(({id})=>html`<li key=${id}><span>${memberName(id,book)}</span><span class="sp"/>
       <${Input} class="le-num-in" aria-label=${memberName(id,book)+'代墊'} inputmode="decimal" placeholder="0" value=${multi[id]??''} onInput=${x=>set({...multi,[id]:x})}/></li>`)}</ul>
       <small class=${Number.isNaN(diff)||diff?'le-warn':'cz-dim'}>${Number.isNaN(diff)?'請核對代墊金額。':diff?`代墊金額${diff>0?'還差':'多了'} ${fmt(Math.abs(diff),v.currency)}`:'付款金額和總額相符'}</small>`}
  </div>`;
}
