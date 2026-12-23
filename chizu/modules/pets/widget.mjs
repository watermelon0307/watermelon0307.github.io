// 今日頁的小工具「毛孩今天」：照片、今天要做的幾件小事，還有快用完的用品。
import { html } from '../../core/lib.mjs';
import { isOn } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Icon, cx, loadCSS } from '../../core/ui.mjs';
import { attempt, daysTo, leftText } from '../home/life/kit.mjs';
import { stockLeft } from '../home/life/stock.mjs';
import { Box } from '../today/widgets.mjs';
import { dueFor, family, lowSupplies, onList, putOnList, tick, todayFor } from './data.mjs';
import { Face } from './view.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 快用完的用品，按一下放進購物清單 */
function Low({ n }) {
  const all = lowSupplies().slice(0, n), wanted = onList(); if (!all.length) return null;
  return html`<ul class="pt-low">${all.map((s) => { const { days } = stockLeft(s, today()); return html`<li key=${s.id}><${Icon} n="package" /><a href="#/pets"><b>${s.title}</b><small>${days ? `大約再 ${days} 天用完` : '差不多用完了'}</small></a>${wanted.has(s.id) ? html`<small>在清單上</small>` : isOn('kitchen') && html`<button type="button" onClick=${() => attempt(() => putOnList(s.id), `${s.title}放到購物清單了`)}>要買</button>`}</li>`; })}</ul>`;
}
export function PetBox({ size }) {
  const all = family().slice(0, size === 'l' ? 4 : size === 'm' ? 2 : 1);
  return html`<${Box} title="毛孩今天" to="#/pets">${all.length ? html`<div class="pt-wg">${all.map((p) => { const list = todayFor(p), due = dueFor(p.id)[0], n = due && daysTo(due.next); return html`<div key=${p.id}><a href=${'#/pets/' + p.id}><${Face} p=${p} size=${40} /><span><b>${p.title}</b><small>${due && n < 30 ? `${due.title}${n < 0 ? '可以安排了' : leftText(n, { today: '就是今天', left: '還有' }).replace('到期', '')}` : list.length ? `還有 ${list.filter((x) => !x.done).length} 件` : ''}</small></span></a>${size !== 's' && list.length > 0 && html`<p>${list.slice(0, 4).map((x) => html`<button type="button" key=${x.key} role="checkbox" aria-checked=${x.done} aria-label=${x.name} class=${cx(x.done && 'is-done')} onClick=${() => attempt(() => tick(p.id, x.key), null)}><${Icon} n=${x.done ? 'check' : x.icon} /><span>${x.name}</span></button>`)}</p>`}</div>`; })}</div>${size !== 's' && html`<${Low} n=${size === 'l' ? 3 : 1} />`}` : html`<p class="td-quiet">做一本護照，疫苗和體重都記在一起</p>`}</${Box}>`;
}
