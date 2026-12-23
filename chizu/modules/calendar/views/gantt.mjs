// 甘特圖：橫跨好幾天的事放在一起看。專案、跨日的日程、有開始和期限的待辦；拖長條改日期，拉頭尾改長短。
import { html, useRef, useState, useEffect, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { childrenOf, isTaskOpen } from '../../../core/agenda.mjs';
import { today, addDays, diffDays, dateOf, fmtDate } from '../../../core/time.mjs';
import { Seg, Empty, Btn, Icon, Note, openObject, toast, loadCSS, justDragged, cx } from '../../../core/ui.mjs';
import { useAxis, axisX, AxisHead, AxisGrid } from '../../../views/more-time.mjs';
import { ZOOMS } from '../../../views/more-scale.mjs';
import { useGrab } from '../drag.mjs';
import { openEvent } from '../open.mjs';
import { md, moveAllDay } from './parts.mjs';

if (typeof document !== 'undefined') await loadCSS(new URL('../../../views/more.css', import.meta.url).href);
const ROW = 40, HEAD = 40;
const dayOf = (v) => (v ? dateOf(v) : null);
/** 一件事從哪天到哪天；只有一頭的，另一頭看排程或當成同一天 */
function spanOfTask(t) { const a = t.start || dayOf(t.plannedAt) || t.due, z = t.due || t.start || dayOf(t.plannedAt); return a && z ? (a <= z ? [a, z] : [z, a]) : null; }
function rowsOf(ctx) {
  const t = today(), projects = store.all('project', { archived: false }).filter((p) => p.due || p.start).map((p) => { const from = p.start || dayOf(p.createdAt), kids = store.where('task', (x) => x.projectId === p.id), done = kids.filter((x) => !isTaskOpen(x)).length; return { id: p.id, kind: 'project', title: titleOf(p), from: p.due && from > p.due ? p.due : from, to: p.due || (from > t ? from : t), open: !p.due, part: kids.length ? done / kids.length : null, cls: 'c-create', own: p.color || null, late: !!p.due && p.due < t && done < kids.length, run: () => openObject(p) }; });
  const events = ctx.items(addDays(t, -200), addDays(t, 400)).filter((i) => i.type === 'event' && i.wide && i.from !== i.to).map((i) => ({ id: i.key, kind: 'event', title: i.title, from: i.from, to: i.to, cls: i.cls, own: i.own, done: i.done, locked: i.locked, item: i, run: (el) => openEvent(i.occ, el) }));
  const tasks = !settings.get('cal.showTasks', true) ? [] : store.all('task', { archived: false }).filter((x) => x.status !== 'cancelled' && !x.parentId && !x.repeat && (isTaskOpen(x) || (x.doneAt && dayOf(x.doneAt) >= addDays(t, -14)))).map((x) => { const s = spanOfTask(x), kids = childrenOf(x.id); return s && { id: x.id, kind: 'task', task: x, title: titleOf(x), from: s[0], to: s[1], cls: 'c-' + (x.category || 'other'), own: null, done: !isTaskOpen(x), part: kids.length ? kids.filter((k) => !isTaskOpen(k)).length / kids.length : null, late: isTaskOpen(x) && !!x.due && x.due < t, run: () => openObject(x) }; }).filter(Boolean);
  const sort = (l) => l.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : 1)); return [['project', '專案', sort(projects)], ['event', '跨日的日程', sort(events)], ['task', '待辦', sort(tasks)]].filter(([, , l]) => l.length);
}
/** 改完日期存回去 */
async function save(r, from, to) {
  if (r.kind === 'event') return moveAllDay(r.item, from, to);
  const patch = r.kind === 'project' ? { start: from, due: r.open && to === r.to ? null : to } : r.task.due ? { due: to, ...(from !== to || r.task.start ? { start: from } : {}) } : { start: from, ...(from !== to ? { due: to } : {}) };
  store.update(r.id, patch, { label: `改「${r.title}」的日期` }); toast(`「${r.title}」${from === to ? md(from) : `${md(from)} 到 ${md(to)}`}`, { undo: true, icon: 'calendar-check' }); return true;
}
export function GanttView({ ctx }) {
  const zoom = settings.get('cal.ganttZoom', 'week'), now = today(), narrow = ctx.size === 'narrow', lead = narrow ? 116 : 220, groups = rowsOf(ctx), all = groups.flatMap(([, , l]) => l), [fold, setFold] = useState([]), [draft, setDraft] = useState(null), inner = useRef(), run = useRef(0), seen = useRef(ctx.date);
  const [min, max] = useMemo(() => all.reduce(([a, z], r) => [r.from < a ? r.from : a, r.to > z ? r.to : z], [now, now]), [all.map((r) => r.from + r.to).join()]), t = useAxis({ min, max, today: now, zoom, lead });
  useEffect(() => { if (seen.current !== ctx.date) { seen.current = ctx.date; t.goTo(ctx.date); } }, [ctx.date]);
  let y = 0; const rows = []; for (const [k, name, list] of groups) { rows.push({ k, name, n: list.length, y, h: HEAD }); y += HEAD; if (!fold.includes(k)) for (const r of list) { rows.push({ r, y, h: ROW }); y += ROW; } }
  const dayAt = (x) => t.axis.dayAt(axisX(inner.current, x, lead));
  useGrab(inner, {
    pick(el, { x }) { const b = el.closest('.cv-gb'), r = b && all.find((q) => q.id === b.dataset.id); run.current++; return r && !r.locked ? { r, on: dayAt(x), mode: el.closest('[data-edge]')?.dataset.edge || 'move' } : null; },
    move(g, x) { const d = dayAt(x), n = diffDays(g.on, d), { from, to } = g.r, next = g.mode === 'move' ? { from: addDays(from, n), to: addDays(to, n) } : g.mode === 'end' ? { from, to: d < from ? from : d } : { from: d > to ? to : d, to }; if (g.d?.from === next.from && g.d?.to === next.to) return; g.d = next; setDraft({ id: g.r.id, ...next }); },
    async drop(g) { const id = run.current; try { if (g.d && (g.d.from !== g.r.from || g.d.to !== g.r.to)) await save(g.r, g.d.from, g.d.to); } finally { if (run.current === id) setDraft(null); } }, cancel: () => setDraft(null)
  });
  const keys = (e, r) => { const n = e.altKey && { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n && !r.locked) { e.preventDefault(); e.stopPropagation(); save(r, e.shiftKey ? r.from : addDays(r.from, n), addDays(r.to, n) < r.from ? r.from : addDays(r.to, n)); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.run(e.currentTarget); } };
  if (!all.length) return html`<div class="cv-scroll"><${Empty} icon="chart-gantt" title="還沒有橫跨好幾天的事" text="有開始和截止日的專案、待辦，或好幾天的日程，會在這裡排成長條。" action=${ctx.canAdd && html`<${Btn} icon="plus" onClick=${(e) => ctx.add({ date: ctx.date, endDate: addDays(ctx.date, 2), allDay: true }, e.currentTarget)}>加一個跨日的日程</${Btn}>`} /></div>`;
  return html`<div class="cv-gt"><div class="cv-bar1"><${Seg} size="s" label="縮放" value=${zoom} options=${ZOOMS.map(({ v, label }) => ({ v, label }))} onChange=${(v) => settings.set('cal.ganttZoom', v)} /></div>
    <div class="cv-gt-s" ref=${t.box} onScroll=${t.onScroll} data-noswipe><div class="cv-gt-i" ref=${inner} style=${{ width: lead + t.axis.width + 'px', '--lead': lead + 'px' }}><${AxisHead} t=${t} zoom=${zoom} today=${now} lead=${lead}><div class="mv-gt-c" style=${{ width: lead + 'px' }}>名稱</div></${AxisHead}>
      <div class="cv-gt-b" style=${{ height: y + 'px' }}><${AxisGrid} t=${t} zoom=${zoom} today=${now} lead=${lead} />${rows.filter((q) => q.y + q.h > t.y0 && q.y < t.y1).map((q) => {
        if (q.k) return html`<div key=${q.k} class="cv-gt-g" style=${{ top: q.y + 'px' }}><button type="button" aria-expanded=${!fold.includes(q.k)} onClick=${() => setFold(fold.includes(q.k) ? fold.filter((x) => x !== q.k) : [...fold, q.k])}><${Icon} n=${fold.includes(q.k) ? 'chevron-right' : 'chevron-down'} />${q.name}<small>${q.n}</small></button></div>`;
        const r = q.r, d = draft?.id === r.id ? draft : r, x = t.axis.x(d.from), w = (diffDays(d.from, d.to) + 1) * t.axis.px;
        return html`<div key=${r.id} class="cv-gt-r" style=${{ top: q.y + 'px' }}><button type="button" class=${cx('cv-gt-n', r.done && 'is-done')} title=${r.title} onClick=${(e) => (t.goTo(r.from), r.run(e.currentTarget))}>${r.title}</button><div class=${cx('cv-gb', r.cls, r.own && 'cv-own', r.done && 'is-done', r.late && 'is-late', r.open && 'is-open', !r.locked && 'can-move', draft?.id === r.id && 'is-live')} data-id=${r.id} role="button" tabindex="0" aria-label=${`${r.title}，${fmtDate(r.from)} 到 ${fmtDate(r.to)}`} style=${{ left: lead + x + 1 + 'px', width: Math.max(10, w - 2) + 'px', '--own': r.own || undefined, '--p': r.part == null ? undefined : r.part * 100 + '%' }} onClick=${(e) => !justDragged() && r.run(e.currentTarget)} onKeyDown=${(e) => keys(e, r)}>${r.part != null && html`<u />`}<span>${draft?.id === r.id ? (d.from === d.to ? md(d.from) : `${md(d.from)} – ${md(d.to)}`) : r.late ? '過期了' : r.part != null ? `${Math.round(r.part * 100)}%` : ''}</span>${!r.locked && html`<i data-edge="start" /><i data-edge="end" />`}</div></div>`; })}</div></div></div></div>`;
}
