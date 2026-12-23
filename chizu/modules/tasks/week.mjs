// 這一週：七天各一欄，左邊是還沒排日子的。拖到哪天就是打算那天做；看得到那天的日程和大概多滿。
import { html, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { occurrences, loadOn, wasDoneOn } from '../../core/agenda.mjs';
import { today, addDays, weekOf, startOfWeek, fmtShort, fmtRelDay, timeOf, toDate, WEEK } from '../../core/time.mjs';
import { IconBtn, Btn, useSort, moveIn, toast, cx } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { MiniRow, Cap } from './list.mjs';

const hours = (m) => (m < 60 ? `${Math.round(m)} 分` : `${Math.round(m / 30) / 2} 小時`);
export default function Week({ onOpen }) {
  const first = settings.get('week.first', 1), [from, setFrom] = useState(startOfWeek(today(), first)), days = weekOf(from, first), T = today(), box = useRef(), all = L.live().filter((t) => !t.someday && t.status !== 'cancelled');
  // 過期的歸在今天；做完的留在做完那天
  const dayFor = (t) => { if (!L.isOpen(t)) return null; const d = L.dayOf(t); return d && d < T ? (from === startOfWeek(T, first) ? T : null) : d; }, on = (d) => [...all.filter((t) => dayFor(t) === d).sort(L.sorter()), ...all.filter((t) => dayFor(t) !== d && wasDoneOn(t, d))], pool = all.filter((t) => L.isOpen(t) && !L.dayOf(t) && !t.parentId).sort(L.sorter()), load = new Map(loadOn(days[0], days[6]).map((d) => [d.date, d])), occ = occurrences(days[0], days[6]);
  const put = (id, d) => { L.moveTo([id], d === 'pool' ? null : d); toast(d === 'pool' ? '先不排日子' : `排到${fmtRelDay(d)}`, { undo: true }); };
  useSort(box, { skip: 'input,textarea,[data-nodrag]', onSort: ({ id, from: a, to, index }) => { if (a === to) L.reorder(moveIn(to === 'pool' ? pool : on(to), id, index).map((t) => t.id)); else put(id, to); } });
  const move = (t, here) => [...days.filter((d) => d !== here && d >= T).map((d) => ({ label: `${fmtRelDay(d)}`, hint: fmtShort(d), run: () => put(t.id, d) })), here !== 'pool' && { label: '先不排日子', run: () => put(t.id, 'pool') }].filter(Boolean), rows = (l, here) => html`<${Cap} items=${l} n=${24}>${(t) => html`<${MiniRow} key=${t.id} t=${t} done=${here !== 'pool' && wasDoneOn(t, here) && dayFor(t) !== here} onOpen=${onOpen} move=${move(t, here)} meta=${L.metaOf(t).filter((m) => ['due', 'plan', 'est', 'who'].includes(m.k) && !(m.k === 'due' && /做$|^今天到期$/.test(m.text))).slice(0, 2)} />`}</${Cap}>`;
  return html`<div class="tk-wk-h"><${IconBtn} n="caret-left" label="上一週" onClick=${() => setFrom(addDays(from, -7))} /><b>${fmtShort(days[0])} – ${fmtShort(days[6])}</b><${IconBtn} n="caret-right" label="下一週" onClick=${() => setFrom(addDays(from, 7))} />${!days.includes(T) && html`<${Btn} size="s" onClick=${() => setFrom(startOfWeek(T, first))}>回這週</${Btn}>`}</div>
  <div class="tk-wk" ref=${box}><section><header><div>還沒排日子</div><small>${pool.length ? `${pool.length} 件` : ''}</small></header><div class="tk-drop" data-list="pool">${rows(pool, 'pool')}${!pool.length && html`<p class="tk-none">都排好日子了。</p>`}</div></section>
    ${days.map((d) => { const l = on(d), o = occ.filter((x) => x.date === d), m = l.filter((t) => L.isOpen(t)).reduce((n, t) => n + (t.estimate || 0), 0), full = d >= T && (load.get(d)?.ratio || 0) >= 0.9; return html`<section key=${d} class=${cx(d === T && 'is-today', d < T && 'is-past', !l.length && !o.length && 'is-none')}><header><div>週${WEEK[toDate(d).getDay()]}<b>${+d.slice(8)}</b></div><small class=${full ? 'is-full' : ''}>${[m && hours(m), full && '排滿了'].filter(Boolean).join('・')}</small></header>
      ${o.length > 0 && html`<div class="tk-evs">${o.slice(0, 5).map((x) => html`<span key=${x.key} class=${'c-' + (x.event.category || 'other')}>${x.allDay ? '' : timeOf(x.startAt) + ' '}${titleOf(x.event)}</span>`)}${o.length > 5 && html`<span>還有 ${o.length - 5} 個</span>`}</div>`}<div class="tk-drop" data-list=${d}>${rows(l, d)}</div></section>`; })}</div>`;
}
