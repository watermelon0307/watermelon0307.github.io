import { html, useState } from '../../core/lib.mjs';
import { Search, Icon, sheet } from '../../core/ui.mjs';
import { currencies, currencyIndex } from './currencies.mjs';

export const chooseCurrency=(value,onChange,list=currencies)=>sheet(({close})=>{
  const [q,set]=useState(''), key=q.trim().toLowerCase();
  const visible=list.filter(c=>[c.name,c.id,c.sign].some(x=>x.toLowerCase().includes(key)));
  return html`<div class="le-main le-currency">
    <${Search} auto value=${q} onInput=${set} placeholder="搜尋幣別或代碼"/>
    <div>${visible.map(c=>html`<button key=${c.id} type="button" class="le-pairline" aria-pressed=${value===c.id} onClick=${()=>{close();onChange(c.id);}}>
      <span>${c.name}</span><b>${value===c.id&&html`<${Icon} n="check"/>`} ${c.id}</b></button>`)}
      ${!visible.length&&html`<p class="cz-dim">找不到這個幣別</p>`}
    </div></div>`;
},{size:'s',title:'幣別',icon:'coins'}).done;
export const Currency=({value,onChange,size,label='幣別'})=>html`<button type="button" class=${'cz-sel'+(size?' sz-'+size:'')} aria-label=${label} onClick=${()=>chooseCurrency(value,onChange)}>
  <span>${currencyIndex.get(value)?.name||value}</span><${Icon} n="caret-down"/></button>`;
