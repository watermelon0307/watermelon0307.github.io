// 預算：一條橫線，深色是花掉的，小線是照天數今天該到哪裡。點一條就改金額。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Btn, Icon, Empty, sheet, menu, toast, isTouch } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { Bar, CatIcon, budgetSay } from './parts.mjs';
import { Pad } from './form.mjs';
import { solve, press, pretty, tidy } from './calc.mjs';
import { Funds } from './funds.mjs';

export const openBudget = (cat) => sheet(({ close }) => html`<${Edit} cat=${cat} close=${close} />`, { title: cat === 'all' ? '整個月的預算' : `${L.catOf(cat).name}的預算`, icon: cat === 'all' ? 'wallet' : L.catOf(cat).icon, size: 's', center: true }).done;
function Edit({ cat, close }) {
  const b = L.budgets().get(cat), [s, set] = useState(b ? String(b.amount) : ''), r = useRef(), fresh = useRef(!!b), avg = L.average(cat), n = solve(s), touch = isTouch.value, near = avg && Math.max(100, Math.round(avg / 100) * 100);
  useEffect(() => { if (touch) return; const t = setTimeout(() => { r.current?.focus(); r.current?.select(); }, 60); return () => clearTimeout(t); }, []);
  const save = (v) => { L.setBudget(cat, v); toast(v > 0 ? '預算改好了' : '拿掉預算了', { undo: true, icon: 'check-circle' }); close(); };
  return html`<form class="le-bud-f" onSubmit=${(e) => { e.preventDefault(); if (n > 0) save(n); }}><div class="le-amt"><span>${L.curOf(L.base()).sign.trim()}</span><input ref=${r} value=${touch ? pretty(s) : s} inputmode=${touch ? 'none' : 'decimal'} readonly=${touch} placeholder="0" aria-label="一個月多少" onInput=${(e) => set(tidy(e.target.value))} /></div>
    ${near && html`<button type="button" class="cz-chip" onClick=${() => { set(String(near)); fresh.current = true; }}>最近平均 ${L.fmt(near)}</button>`}${touch && html`<${Pad} onKey=${(k) => { set((x) => press(fresh.current && /\d/.test(k) ? '' : x, k)); fresh.current = false; }} />`}
    <footer>${b && html`<${Btn} kind="plain" onClick=${() => save(0)}>拿掉</${Btn}>`}<span class="sp" /><${Btn} type="submit" kind="primary" disabled=${!(n > 0)}>儲存</${Btn}></footer></form>`;
}
export function Budget({ m }) {
  const all = L.budgetOf('all', m), map = L.budgets(), list = L.cats('out').filter((c) => map.has(c.id)).map((c) => ({ c, b: L.budgetOf(c.id, m) })).sort((a, b) => b.b.used / b.b.amount - a.b.used / a.b.amount), rest = L.cats('out').filter((c) => !map.has(c.id)), given = list.reduce((n, x) => n + x.b.amount, 0), add = (e) => menu(e.currentTarget, rest.map((c) => ({ label: c.name, icon: c.icon, run: () => openBudget(c.id) })), { title: '哪一類' });
  if (!all && !list.length) return html`<div class="le-bud"><${Empty} small icon="wallet" title="還沒有設預算" text="設一個整個月的數字，芝芝幫你看還剩多少。" action=${html`<${Btn} kind="primary" onClick=${() => openBudget('all')}>設預算</${Btn}>`} /><${Funds} /></div>`;
  return html`<div class="le-bud"><button type="button" class="le-bud-all" onClick=${() => openBudget('all')}>${all ? html`<p>${all.over ? '這個月超過' : '這個月還剩'}</p><b class=${all.over ? 'is-neg' : ''}>${L.fmt(Math.abs(all.left))}</b><${Bar} b=${all} /><footer><span>用了 ${L.fmt(all.used)}</span><span>${all.day ? `一天約 ${L.fmt(Math.floor(all.day))}` : ''}</span><span>預算 ${L.fmt(all.amount)}</span></footer>` : html`<span class="le-bud-0"><${Icon} n="plus" />加整個月的預算</span>`}</button>
    ${all && given > all.amount && html`<p class="cz-dim">各類加起來 ${L.fmt(given)}，比整個月的多。</p>`}
    <section class="le-card is-list"><header><h2>各類</h2>${rest.length > 0 && html`<${Btn} size="s" kind="plain" icon="plus" onClick=${add}>加一類</${Btn}>`}</header>${list.map(({ c, b }) => html`<button type="button" class="le-bl" key=${c.id} onClick=${() => openBudget(c.id)}><${CatIcon} c=${c} /><span><b>${c.name}</b><em class=${b.over ? 'is-neg' : ''}>${L.fmt(b.used)}<small> / ${L.fmt(b.amount)}</small></em><${Bar} b=${b} thin /><small>${budgetSay(b)}</small></span></button>`)}${!list.length && html`<p class="cz-dim">也可以替常花的幾類各設一個，例如餐飲。</p>`}</section><${Funds} /></div>`;
}
