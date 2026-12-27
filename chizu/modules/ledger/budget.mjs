import {HiddenForm} from './hidden-form.mjs';
// 預算：一條橫線，深色是花掉的，小線是照天數今天該到哪裡。點一條就改金額。
import { html, useState, useRef } from '../../core/lib.mjs';
import { Btn, Icon, Empty, sheet, menu, toast, isTouch } from '../../core/ui.mjs';
import {fmtRelDay,dateOf,timeOf} from '../../core/time.mjs';
import * as L from './data.mjs';
import { usePlanCheck } from './plan-form.mjs';
import { Bar, CatIcon, budgetSay } from './parts.mjs';
import { Pad } from './form.mjs';
import { moneyValue, press, pretty } from './calc.mjs';
import { Envelopes, Reserved, Extra } from './envelopes.mjs';
import { Funds } from './funds.mjs';
import { digits } from './currencies.mjs';

const name=cat=>cat==='all'?'整個月的預算':`${L.catOf(cat).name}的預算`;
export function openBudget(cat){
  const rows=L.budgetGroups().get(cat)||[];
  if(rows.length===1&&!L.planView(rows[0]))return toast('有預算或目標無法換算，請核對匯率與金額精度。',{tone:'warn'});
  return sheet(({close})=>rows.length>1?html`<${Choose} rows=${rows} close=${close}/>`:
    html`<${Edit} cat=${cat} close=${close}/>`,
    {title:name(cat),icon:cat==='all'?'wallet':L.catOf(cat).icon,size:'s',center:true,privateArea:'money'}).done;
}
function Choose({rows,close}){
  const [chosen,pick]=useState(null);
  const check=usePlanCheck();
  if(L.veiled())return html`<p>請先顯示金額，再核對預算。</p>`;
  const confirm=()=>{
    if(!chosen||!check(...rows))return;
    try{
      L.keepBudget(rows,chosen);
      close();
      toast('已保留選取的預算',{undo:true});
    }catch(e){toast(e.message,{tone:'warn'});}
  };
  return html`<div class="le-pick-budget">
    <p class="cz-dim">選擇要保留的預算，其他會移到回收站。交易紀錄不受影響。</p>
    ${rows.map(o=>{
      const currency=L.planOrigin(o),unit=o.amountUnit||currency,view=L.planView(o);
      return html`<label key=${o.id} class=${chosen===o?'is-picked':''}>
        <input type="radio" name="budget-option" checked=${chosen===o} onChange=${()=>pick(o)}/>
        <span>
          <b>${L.fmt(o.amount,unit)}${unit!==L.base()&&!L.fmt(o.amount,unit).includes(unit)&&html` <small translate="no">${unit}</small>`}</b>
          ${unit!==L.base()&&html`<small>${view?'≈ '+L.fmt(view.amount):'尚未換算'}</small>`}
          ${o.updatedAt&&html`<small>${fmtRelDay(dateOf(o.updatedAt))} · ${timeOf(o.updatedAt)}</small>`}
          ${o.carry&&html`<small>預算結轉</small>`}
          ${o.reserve>0&&html`<small>預留 ${L.fmt(o.reserve,o.reserveUnit||currency)}</small>`}
          ${Object.entries(o.extra||{}).map(([at,x])=>html`<small>${at} 追加 ${L.fmt(x.amount,x.currency||currency)} ${x.note}</small>`)}
        </span>
      </label>`;
    })}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}>
      <${Btn} kind="primary" disabled=${!chosen} onClick=${confirm}>保留這份預算</${Btn}></footer>
  </div>`;
}
function Edit({ cat, close }) {
  const check=usePlanCheck(()=>L.budgets().get(cat)), precision=Math.max(2,digits(L.base()));
  const b = L.budgets().get(cat), [s, set] = useState(b ? String(b.amount) : ''), fresh = useRef(!!b), avg = L.average(cat), n = moneyValue(s,L.base()), touch = isTouch.value, near = avg && Math.max(100, Math.round(avg / 100) * 100);
  const initialSelect=useRef(!!b);
  if(b&&L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const save = (v) => { if(!check()||b&&L.veiled())return; if(v===b?.amount)return close(); try{L.setBudget(cat,v);}catch(e){toast(e.message,{tone:'warn'});return;} toast(v > 0 ? '預算改好了' : '拿掉預算了', { undo: true, icon: 'check-circle' }); close(); };
  return html`<form class="le-bud-f" onSubmit=${(e) => { e.preventDefault(); if (n > 0) save(n); }}><div class="le-amt"><span>${L.displaySign().trim()}</span><input data-auto=${touch?undefined:""} onFocus=${e=>{if(!touch&&initialSelect.current)e.target.select();initialSelect.current=false;}} maxlength="120" value=${touch ? pretty(s) : s} inputmode=${touch ? 'none' : 'decimal'} readonly=${touch} placeholder="0" aria-label="一個月多少" onInput=${(e) => set(e.target.value)} /></div>
    ${Number.isNaN(n)&&html`<p class="le-warn" role="alert">請核對金額和幣別的小數位數</p>`}
    ${near && html`<button type="button" class="cz-chip" onClick=${() => { set(String(near)); fresh.current = true; }}>最近平均 ${L.fmt(near)}</button>`}${touch && html`<${Pad} onKey=${(k) => { set((x) => press(fresh.current && /\d/.test(k) ? '' : x, k,precision)); fresh.current = false; }} />`}
    <footer>${b && html`<${Btn} kind="plain" onClick=${() => save(0)}>拿掉</${Btn}>`}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!(n > 0)}>儲存</${Btn}></footer></form>`;
}
export function Budget({ m }) {
  const repeats=L.duplicateBudgets(),multi=new Set(repeats.map(([cat])=>cat));
  const all = L.budgetOf('all', m), map = L.budgets(), list = L.cats('out').filter((c) => map.has(c.id)).map((c) => ({ c, b: L.budgetOf(c.id, m) })).sort((a, b) => b.b.used / b.b.amount - a.b.used / a.b.amount), rest = L.cats('out').filter((c) => !map.has(c.id)&&!multi.has(c.id)), given = list.reduce((n, x) => n + x.b.amount, 0), add = (e) => menu(e.currentTarget, rest.map((c) => ({ label: c.name, icon: c.icon, run: () => openBudget(c.id) })), { title: '哪一類' });
  if (!all && !list.length && !repeats.length) return html`<div class="le-bud"><${Empty} small icon="wallet" title="還沒有設預算" text="設一個整個月的數字，芝芝幫你看還剩多少。" action=${html`<${Btn} kind="primary" onClick=${() => openBudget('all')}>設預算</${Btn}>`} /><${Envelopes} m=${m}/><${Funds} /></div>`;
  return html`<div class="le-bud">
    ${repeats.length>0&&html`<section class="le-card le-repeat-budget">
      <header><h2>核對重複預算</h2></header>
      <p class="cz-dim">同一分類有多份預算，選好後再計算餘額。</p>
      ${repeats.map(([cat,rows])=>html`<${Btn} key=${cat} iconEnd="caret-right"
        onClick=${()=>openBudget(cat)}>${name(cat)} · ${rows.length} 份</${Btn}>`)}
    </section>`}
    ${!multi.has('all')&&html`<button type="button" class="le-bud-all" onClick=${() => openBudget('all')}>${all?.miss ? html`<p>待核對匯率</p><b>預算 ${L.fmt(all.amount)}</b>` : all ? html`<p>${all.over ? '這個月超過' : '這個月還剩'}</p><b class=${all.over ? 'is-neg' : ''}>${L.fmt(Math.abs(all.left))}</b><${Bar} b=${all} /><footer><span>用了 ${L.fmt(all.used)}</span><span>${all.day ? `一天約 ${L.fmt(all.daily)}` : ''}</span><span>預算 ${L.fmt(all.amount)}</span></footer>` : html`<span class="le-bud-0"><${Icon} n="plus" />加整個月的預算</span>`}</button>`}
    ${map.size>0&&html`<${Extra} m=${m}/>`}
    <${Reserved} m=${m}/>
    ${all && given > all.amount && html`<p class="cz-dim">各類加起來 ${L.fmt(given)}，比整個月的多。</p>`}
    <section class="le-card is-list"><header><h2>各類</h2>${rest.length > 0 && html`<${Btn} size="s" kind="plain" icon="plus" onClick=${add}>加一類</${Btn}>`}</header>${list.map(({ c, b }) => html`<button type="button" class="le-bl" key=${c.id} onClick=${() => openBudget(c.id)}><${CatIcon} c=${c} /><span><b>${c.name}</b><em class=${b.over ? 'is-neg' : ''}>${L.fmt(b.used)}<small> / ${L.fmt(b.amount)}</small></em><${Bar} b=${b} thin /><small>${budgetSay(b)}</small></span></button>`)}${!list.length && html`<p class="cz-dim">也可以替常花的幾類各設一個，例如餐飲。</p>`}</section><${Envelopes} m=${m}/><${Funds} /></div>`;
}
