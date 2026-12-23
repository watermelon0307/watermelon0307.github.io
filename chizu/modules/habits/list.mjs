// 清單：想快速打勾的人用。左邊點一下就記，右邊是最近七天。
import { html, useState } from '../../core/lib.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, WEEK, toDate } from '../../core/time.mjs';
import { Icon, Btn, cx, usePress, List } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { ArtView } from './island.mjs';
import { hit, habitMenu, startNow } from './acts.mjs';

const lastDays = (T, n = 7) => Array.from({ length: n }, (_, i) => addDays(T, i - n + 1));
export function dayClass(h, d) { const v = L.valueOn(h, d); if (h.avoid) return v ? 'is-part' : 'is-on'; return L.doneOn(h, d) ? 'is-on' : v ? 'is-part' : L.skippedOn(h, d) || L.pausedOn(h, d) ? 'is-skip' : ''; }
// 左邊那顆：有做就好是勾，數量是加號外面一圈進度，時間是播放
export function Tick({ h, size = 34 }) {
  const s = L.stateOf(h), m = L.measureOf(h), v = L.valueOn(h), [a, b] = L.periodOf(h, today()), p = h.avoid ? Math.min(1, L.countIn(h, a, b) / Math.max(1, L.targetOf(h))) : Math.min(1, v / L.targetOf(h)), done = s === 'done' && !h.avoid, r = 15.5, c = 2 * Math.PI * r, icon = done ? 'check' : h.avoid || m === 'count' ? 'plus' : m === 'time' ? 'play' : '';
  return html`<button type="button" class=${cx('hab-tick', done && 'is-on', s === 'over' && 'is-over')} style=${{ '--sz': size + 'px' }} aria-pressed=${done} aria-label=${`${titleOf(h)}：${m === 'check' && !h.avoid ? (done ? '取消' : '做了') : m === 'time' ? '開始或記下時間' : `加 ${h.avoid ? 1 : L.stepOf(h)} ${L.unitOf(h)}`}`} onClick=${(e) => { e.stopPropagation(); hit(h, e.currentTarget); }}><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r=${r} />${(m !== 'check' || h.avoid) && p > 0 && !done && html`<circle class="p" cx="18" cy="18" r=${r} stroke-dasharray=${`${(c * p).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 18 18)" />`}</svg>${icon && html`<${Icon} n=${icon} />`}</button>`;
}
function Item({ h, list, edit, days }) {
  const pane = usePane(), press = usePress((at) => habitMenu(h, at, { list, edit }), () => pane.go('#/habits/' + h.id)), s = L.stateOf(h), text = L.progressText(h);
  return html`<div class=${cx('hab-row', 'is-' + s)}><${Tick} h=${h} /><button type="button" class="hab-row-m" ...${press}><${ArtView} h=${h} size=${38} /><span><b>${titleOf(h)}</b><small>${[s === 'paused' ? '' : text === '還沒做' || text === '做了' ? '' : text, L.scheduleText(h)].filter((x, i, a) => x && a.indexOf(x) === i).join('・')}</small></span>${days && html`<span class="hab-week" aria-hidden="true">${days.map((d) => html`<i key=${d} class=${dayClass(h, d)}><em>${WEEK[toDate(d).getDay()]}</em></i>`)}</span>`}<${Icon} n="caret-right" /></button></div>`;
}
export function HabitList({ list, paused, edit }) {
  const pane = usePane(), T = today(), days = pane.size === 'narrow' ? null : lastDays(T), now = list.filter((h) => L.stateOf(h) !== 'rest'), rest = list.filter((h) => L.stateOf(h) === 'rest'), [open, setOpen] = useState(false), rows = (l) => l.map((h) => html`<${Item} key=${h.id} h=${h} list=${list} edit=${edit} days=${days} />`);
  return html`<div class="hab-list">${rows(now)}${rest.length > 0 && html`<h3>今天不用</h3>${rows(rest)}`}${paused.length > 0 && html`<h3><button type="button" onClick=${() => setOpen(!open)} aria-expanded=${open}>暫停中 ${paused.length}<${Icon} n=${open ? 'caret-up' : 'caret-down'} /></button></h3>${open && rows(paused)}`}</div>`;
}
