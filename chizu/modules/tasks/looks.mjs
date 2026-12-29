// 清單以外的看法：四象限、看板、更多（表格、月曆、甘特圖與自己存的），還有完成的紀錄。看的都是上面選的那一批。
import { html, useState, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, fmtRelDay, weekday, WEEK, ymd, toDate } from '../../core/time.mjs';
import { Icon, Empty, Skeleton, useMore } from '../../core/ui.mjs';
import { loggedTimes, completedAt } from '../../core/activity-days.mjs';
import { wasDoneOn } from '../../core/agenda.mjs';
import { TaskRow } from './parts.mjs';
import { tasksIn, defaultsIn } from './scope.mjs';

let engine = null;
const useViews = () => { const [V, set] = useState(engine); useEffect(() => { let on = true; if (!engine) import('../../views/index.mjs').then((m) => { engine = m; if (on) set(m); }); return () => { on = false; }; }, []); return V; };
function sourceOf(V, s, { withDone } = {}) {
  const T = today(), ids = new Set(tasksIn(s, T).map((t) => t.id)), since = s.scope === 'today' ? T : addDays(T, -7), ok = (t) => (!s.project || t.projectId === s.project) && (!s.tag || t.tags?.includes(s.tag));
  // 看板有「完成」那一欄：今天的只放今天做完的，其他放最近七天
  const keep = (t) => ids.has(t.id) || (withDone && ok(t) && (s.scope === 'today' ? wasDoneOn(t, T) && t.status === 'done' : t.status === 'done' && t.doneAt && ymd(toDate(t.doneAt)) >= since));
  return V.kindSource('task', { id: 'tasks:' + [s.scope, s.project, s.tag].join(), filter: keep, defaults: defaultsIn(s) });   // 在「今天」加的就是今天，在專案裡加的就放進那個專案
}

export function Looks({ s, open }) {
  const V = useViews(); if (!V) return html`<div class="ts-look"><${Skeleton} lines=${6} /></div>`;
  return html`<div class="ts-look" key=${s.look}>${s.look === 'matrix' ? html`<${Matrix} V=${V} s=${s} open=${open} />` : s.look === 'board' ? html`<${Board} V=${V} s=${s} open=${open} />` : html`<${More} V=${V} s=${s} open=${open} />`}</div>`;
}
function Matrix({ V, s, open }) {
  const source = sourceOf(V, s), [view, set] = useState(() => ({ ...V.defaultView(source, 'matrix'), id: 'mx', x: 'urgent', y: 'important', show: ['due', 'projectId'] }));
  return html`<${V.DataView} source=${source} view=${view} onView=${(p) => set((v) => ({ ...v, ...p }))} toolbar=${false} onOpen=${(o) => open(o)} bare />`;
}
function Board({ V, s, open }) {
  const source = sourceOf(V, s, { withDone: true }), view = settings.get('tasks.board') || { ...V.defaultView(source, 'board', { group: 'status' }), id: 'board', show: ['due', 'projectId', 'tags'], opts: { closed: ['cancelled'] } };
  return html`<${V.DataView} source=${source} view=${view} onView=${(p) => settings.set('tasks.board', (v) => ({ ...(v || view), ...p, opts: { ...(v || view).opts, ...p.opts } }))} toolbar=${false} onOpen=${(o) => open(o)} bare />`;
}
export const moreViews = (V, source) => settings.get('tasks.views') || [{ ...V.defaultView(source, 'table'), id: 'table', name: '表格' }, { ...V.defaultView(source, 'calendar'), id: 'calendar', name: '月曆' }, { ...V.defaultView(source, 'gantt'), id: 'gantt', name: '甘特圖' }];
function More({ V, s, open }) {
  const source = sourceOf(V, s, { withDone: true }), views = moreViews(V, source), active = settings.get('tasks.view.on', views[0].id);
  return html`<${V.ViewHost} source=${source} views=${views} activeId=${views.some((v) => v.id === active) ? active : views[0].id} onViews=${(l) => settings.set('tasks.views', l)} onActive=${(i) => settings.set('tasks.view.on', i)} onOpen=${(o) => open(o)} />`;
}

// ── 完成的：照完成的日子排，上面是最近兩週每天完成幾次 ──
export function DoneBody({ s, open, id }) {
  const all = store.all('task', { archived: false }), log = useMemo(() => {
    const out = [];
    for (const t of all) {
      if ((s.project && t.projectId !== s.project) || (s.tag && !t.tags?.includes(s.tag))) continue;
      const last = completedAt(t);
      if (last !== null) out.push({ t, at: last });
      for (const item of loggedTimes(t)) if (item.at !== last) out.push({ t, ...item, again: true });
    }
    return out.sort((a, b) => b.at - a.at);
  }, [all, s.project, s.tag]);
  const by = new Map(); for (const x of log) { const d = ymd(toDate(x.at)); by.set(d, [...(by.get(d) || []), x]); } const T = today(), days = Array.from({ length: 14 }, (_, i) => addDays(T, i - 13)), max = Math.max(1, ...days.map((d) => by.get(d)?.length || 0)), list = [...by], [n, mark] = useMore(list.length, 14), root = useRef(), week = days.slice(7).reduce((k, d) => k + (by.get(d)?.length || 0), 0);
  if (!log.length) return html`<${Empty} icon="checks" title="還沒有完成的待辦" />`;
  return html`<div ref=${root} class="ts-body"><figure class="ts-days" aria-label="最近兩週每天完成幾次"><figcaption>最近七天做完 <b>${week}</b> 次</figcaption><div>${days.map((d) => { const k = by.get(d)?.length || 0; return html`<button type="button" key=${d} disabled=${!k} class=${d === T ? 'is-today' : ''} title=${`${fmtRelDay(d)}：${k} 次`} onClick=${() => root.current.querySelector(`[data-day="${d}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><i style=${{ '--h': k / max }}>${k > 0 && html`<b>${k}</b>`}</i><span>${WEEK[weekday(d) % 7]}</span></button>`; })}</div></figure>
    ${list.slice(0, n).map(([d, l]) => html`<section class="ts-g" key=${d} data-day=${d}><header><h2>${fmtRelDay(d)}</h2><small>${l.length} 次</small></header><div class="ts-l" role="list">${l.map((x, i) => html`<div key=${x.t.id + i} class="ts-i" role=${x.again ? 'listitem' : undefined}>${x.again ? html`<button type="button" class="ts-row is-done is-log" onClick=${() => open(x.t)}><span class="ts-log"><${Icon} n="repeat" /></span><span class="ts-tx"><b>${titleOf(x.t)}</b><small>${x.time && html`<time dateTime=${new Date(x.at).toISOString()}>${x.time}</time>`}重複待辦</small></span></button>` : html`<${TaskRow} t=${x.t} on=${id === x.t.id} onOpen=${open} hide=${['date']} />`}</div>`)}</div></section>`)}${mark}</div>`;
}
