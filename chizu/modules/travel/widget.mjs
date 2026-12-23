// 今日頁的小工具「旅行」：下一趟還有幾天；玩的時候變成今天的行程。
import { html } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { Icon, loadCSS } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { daysLeft, linkTo, nextTrip, stopsOn, ticketsOf, typeOf } from './data.mjs';
import { daysOfTrip, packedOf } from './facts.mjs';
import { Cover } from './map.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function TripBox({ size }) {
  const t = nextTrip(); if (!t) return html`<${Box} title="旅行" to="#/travel"><p class="td-quiet">決定去哪裡，就會開始倒數</p></${Box}>`;
  const n = daysLeft(t), now = n <= 0, p = packedOf(t.pack), list = now ? [...ticketsOf(t.id).filter((k) => k.date === today() && k.type !== 'stay').map((k) => ({ id: k.id, at: k.at, title: k.title, icon: typeOf(k.type).icon })), ...stopsOn(t.id, today())].sort((a, b) => (a.at || '99').localeCompare(b.at || '99')) : [];
  return html`<${Box} title="旅行" to=${linkTo(t.id)} note=${now ? `第 ${daysOfTrip(t).indexOf(today()) + 1} 天` : ''}>${now ? html`<ul class="tv-now">${list.length ? list.slice(0, size === 's' ? 2 : size === 'l' ? 8 : 4).map((s) => html`<li key=${s.id} class=${s.done ? 'is-done' : ''}><time>${s.at || ''}</time><${Icon} n=${s.icon || 'map-pin'} /><span>${s.title}</span></li>`) : html`<li><span>今天還沒排，慢慢走就好</span></li>`}</ul>` : html`<${Go} to=${linkTo(t.id)} class="tv-w">${size !== 's' && html`<${Cover} t=${t} />`}<span><b>${t.title}</b><em>還有 <i>${n}</i> 天</em>${p.all > 0 && html`<small>行李 ${p.done}／${p.all}</small>`}</span></${Go}>`}</${Box}>`;
}
