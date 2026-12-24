// 甘特圖：橫跨好幾天的事放在一起看。專案、影片企劃、跨日的日程、有開始和期限的待辦；拖長條改日期，拉頭尾改長短。
import { html, useRef, useState, useEffect, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { childrenOf, isTaskOpen } from '../../../core/agenda.mjs';
import { today, addDays, diffDays, dateOf, fmtDate } from '../../../core/time.mjs';
import { Seg, Empty, Btn, Icon, openObject, toast, loadCSS, justDragged, cx } from '../../../core/ui.mjs';
import { useAxis, axisX, AxisHead, AxisGrid } from '../../../views/more-time.mjs';
import { ZOOMS } from '../../../views/more-scale.mjs';
import { useGrab } from '../drag.mjs';
import { worksOn } from '../layers.mjs';
import { openEvent } from '../open.mjs';
import { md, moveAllDay } from './parts.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
if (typeof document !== 'undefined') await loadCSS(new URL('../../../views/more.css', import.meta.url).href);
const ROW = 40, HEAD = 40, dayOf = (v) => (v ? dateOf(v) : null);

// ---------- 有哪些長條 ----------
/** 底下的待辦做完多少；沒有待辦是 null */
const doneShare = (kids) => (kids.length ? kids.filter((k) => !isTaskOpen(k)).length / kids.length : null);
function projectRow(p, now) {
  const start = p.start || dayOf(p.createdAt), part = doneShare(store.where('task', (x) => x.projectId === p.id));
  return {
    id: p.id, kind: 'project', title: titleOf(p), from: p.due && start > p.due ? p.due : start, to: p.due || (start > now ? start : now), open: !p.due,
    cls: 'c-create', own: p.color || null, part, late: !!p.due && p.due < now && part != null && part < 1, run: () => openObject(p)
  };
}
const STEPS = ['idea', 'outline', 'script', 'shoot', 'cut', 'post'];
/** 影片企劃：從開始想到發布那天，做到哪一步就填到哪裡 */
function filmRow(v, now) {
  const due = dayOf(v.due), start = dayOf(v.createdAt), done = v.step === 'done';
  return { id: v.id, kind: 'film', title: titleOf(v), from: start < due ? start : due, to: due, cls: 'c-create', own: v.color || null, done, part: done ? 1 : Math.max(0, STEPS.indexOf(v.step)) / STEPS.length, late: !done && due < now, run: () => openObject(v) };
}
const eventRow = (i) => ({ id: i.key, kind: 'event', title: i.title, from: i.from, to: i.to, cls: i.cls, own: i.own, done: i.done, locked: i.locked, item: i, run: (el) => openEvent(i.occ, el) });
/** 一件待辦從哪天到哪天；只有一頭的，另一頭看排程或當成同一天 */
function spanOfTask(t) { const a = t.start || dayOf(t.plannedAt) || t.due, z = t.due || t.start || dayOf(t.plannedAt); return a && z ? (a <= z ? [a, z] : [z, a]) : null; }
function taskRow(t, now) {
  const span = spanOfTask(t), open = isTaskOpen(t); if (!span) return null;
  return {
    id: t.id, kind: 'task', task: t, title: titleOf(t), from: span[0], to: span[1], cls: 'c-' + (t.category || 'other'), own: null,
    done: !open, part: doneShare(childrenOf(t.id)), late: open && !!t.due && t.due < now, run: () => openObject(t)
  };
}
/** 重複的、別件底下的不列；做完超過兩週的也收起來 */
const listed = (t, now) => t.status !== 'cancelled' && !t.parentId && !t.repeat && (isTaskOpen(t) || (t.doneAt && dayOf(t.doneAt) >= addDays(now, -14)));
const inOrder = (l) => l.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : 1));
function groupsOf(ctx) {
  const now = today(), tasks = settings.get('cal.showTasks', true) ? store.all('task', { archived: false }) : [], projects = store.all('project', { archived: false }).filter((p) => p.due || p.start), films = worksOn() ? store.all('vidplan', { archived: false }).filter((v) => v.due) : [];
  const events = ctx.items(addDays(now, -200), addDays(now, 400)).filter((i) => i.type === 'event' && i.wide && i.from !== i.to);
  return [
    { id: 'project', name: '專案', list: inOrder(projects.map((p) => projectRow(p, now))) }, { id: 'film', name: '影片企劃', list: inOrder(films.map((v) => filmRow(v, now))) }, { id: 'event', name: '跨日的日程', list: inOrder(events.map(eventRow)) },
    { id: 'task', name: '待辦', list: inOrder(tasks.filter((t) => listed(t, now)).map((t) => taskRow(t, now)).filter(Boolean)) }
  ].filter((g) => g.list.length);
}
/** 每一列排在多高；收起來的那一組只剩標題 */
function place(groups, fold) {
  let y = 0; const rows = [], add = (h, row) => { rows.push({ ...row, y, h }); y += h; };
  for (const g of groups) { add(HEAD, { group: g }); if (!fold.includes(g.id)) g.list.forEach((r) => add(ROW, { r })); }
  return { rows, height: y };
}

// ---------- 改日期 ----------
/** 本來沒有截止日的專案，只動開始就不替它加上截止日；沒有期限的待辦也一樣 */
function patchOf(r, from, to) {
  if (r.kind === 'film') return { due: to };                                          // 影片只有發布日，開頭是開始想的那天
  if (r.kind === 'project') return { start: from, due: r.open && to === r.to ? null : to };
  if (r.task.due) return { due: to, ...(from !== to || r.task.start ? { start: from } : {}) };
  return { start: from, ...(from !== to ? { due: to } : {}) };
}
async function save(r, from, to) {
  if (r.kind === 'event') return moveAllDay(r.item, from, to); if (r.kind === 'film' && to === r.to) return true;
  store.update(r.id, patchOf(r, from, to), { label: `改「${r.title}」的日期` });
  toast(`「${r.title}」${from === to ? md(from) : `${md(from)} 到 ${md(to)}`}`, { undo: true, icon: 'calendar-check' }); return true;
}
/** 拖到 day 之後的頭尾 */
function dragged({ mode, on, r: { from, to } }, day) {
  if (mode === 'move') { const n = diffDays(on, day); return { from: addDays(from, n), to: addDays(to, n) }; }
  return mode === 'end' ? { from, to: day < from ? from : day } : { from: day > to ? to : day, to };
}
/** Alt＋左右搬一天，再加 Shift 只動結束那天 */
function keysOn(e, r) {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); r.run(e.currentTarget); return; }
  const n = e.altKey && { ArrowLeft: -1, ArrowRight: 1 }[e.key], to = n && addDays(r.to, n); if (!n || r.locked) return;
  e.preventDefault(); e.stopPropagation(); if (e.shiftKey) save(r, r.from, to < r.from ? r.from : to); else save(r, addDays(r.from, n), to);
}

// ---------- 畫面 ----------
const GroupHead = ({ g, y, closed, toggle }) => html`<div class="cv-gt-g" style=${{ top: y + 'px' }}><button type="button" aria-expanded=${!closed} onClick=${toggle}><${Icon} n=${closed ? 'chevron-right' : 'chevron-down'} />${g.name}<small>${g.list.length}</small></button></div>`;
/** live：正在拖的頭尾 */
function Row({ r, y, live, t, lead }) {
  const d = live || r, word = live ? (d.from === d.to ? md(d.from) : `${md(d.from)} – ${md(d.to)}`) : r.late ? '過期了' : r.part != null ? `${Math.round(r.part * 100)}%` : '';
  const style = { left: lead + t.axis.x(d.from) + 1 + 'px', width: Math.max(10, (diffDays(d.from, d.to) + 1) * t.axis.px - 2) + 'px', '--own': r.own || undefined, '--p': r.part == null ? undefined : r.part * 100 + '%' };
  const tone = cx('cv-gb', r.cls, r.own && 'cv-own', r.done && 'is-done', r.late && 'is-late', r.open && 'is-open', !r.locked && 'can-move', live && 'is-live');
  return html`<div class="cv-gt-r" style=${{ top: y + 'px' }}><button type="button" class=${cx('cv-gt-n', r.done && 'is-done')} title=${r.title} onClick=${(e) => { t.goTo(r.from); r.run(e.currentTarget); }}>${r.title}</button>
    <div class=${tone} data-id=${r.id} role="button" tabindex="0" aria-label=${`${r.title}，${fmtDate(r.from)} 到 ${fmtDate(r.to)}`} style=${style} onClick=${(e) => !justDragged() && r.run(e.currentTarget)} onKeyDown=${(e) => keysOn(e, r)}>
      ${r.part != null && html`<u />`}<span>${word}</span>${!r.locked && html`<i data-edge="start" /><i data-edge="end" />`}</div></div>`;
}
function None({ ctx }) {
  const add = (e) => ctx.add({ date: ctx.date, endDate: addDays(ctx.date, 2), allDay: true }, e.currentTarget);
  return html`<div class="cv-scroll"><${Empty} icon="chart-gantt" title="還沒有橫跨好幾天的事" text="有開始和截止日的專案、待辦，或好幾天的日程，會在這裡排成長條。" action=${ctx.canAdd && html`<${Btn} icon="plus" onClick=${add}>加一個跨日的日程</${Btn}>`} /></div>`;
}
export function GanttView({ ctx }) {
  const zoom = settings.get('cal.ganttZoom', 'week'), now = today(), lead = ctx.size === 'narrow' ? 116 : 220, groups = groupsOf(ctx), all = groups.flatMap((g) => g.list);
  const [fold, setFold] = useState([]), [draft, setDraft] = useState(null), inner = useRef(), run = useRef(0), seen = useRef(ctx.date);
  const [min, max] = useMemo(() => all.reduce(([a, z], r) => [r.from < a ? r.from : a, r.to > z ? r.to : z], [now, now]), [all.map((r) => r.from + r.to).join()]), t = useAxis({ min, max, today: now, zoom, lead });
  useEffect(() => { if (seen.current !== ctx.date) { seen.current = ctx.date; t.goTo(ctx.date); } }, [ctx.date]);
  const dayAt = (x) => t.axis.dayAt(axisX(inner.current, x, lead)), same = (a, b) => a.from === b.from && a.to === b.to;
  useGrab(inner, {
    pick(el, { x }) {
      const r = all.find((q) => q.id === el.closest('.cv-gb')?.dataset.id); run.current++;
      return r && !r.locked ? { r, on: dayAt(x), mode: el.closest('[data-edge]')?.dataset.edge || 'move' } : null;
    },
    move(g, x) { const next = dragged(g, dayAt(x)); if (g.d && same(g.d, next)) return; g.d = next; setDraft({ id: g.r.id, ...next }); },
    async drop(g) { const id = run.current; try { if (g.d && !same(g.d, g.r)) await save(g.r, g.d.from, g.d.to); } finally { if (run.current === id) setDraft(null); } },
    cancel: () => setDraft(null)
  });
  if (!all.length) return html`<${None} ctx=${ctx} />`;
  const { rows, height } = place(groups, fold), shown = rows.filter((q) => q.y + q.h > t.y0 && q.y < t.y1), toggle = (id) => setFold(fold.includes(id) ? fold.filter((x) => x !== id) : [...fold, id]);
  return html`<div class="cv-gt"><div class="cv-bar1"><${Seg} size="s" label="縮放" value=${zoom} options=${ZOOMS.map(({ v, label }) => ({ v, label }))} onChange=${(v) => settings.set('cal.ganttZoom', v)} /></div>
    <div class="cv-gt-s" ref=${t.box} onScroll=${t.onScroll} data-noswipe><div class="cv-gt-i" ref=${inner} style=${{ width: lead + t.axis.width + 'px', '--lead': lead + 'px' }}>
      <${AxisHead} t=${t} zoom=${zoom} today=${now} lead=${lead}><div class="mv-gt-c" style=${{ width: lead + 'px' }}>名稱</div></${AxisHead}>
      <div class="cv-gt-b" style=${{ height: height + 'px' }}><${AxisGrid} t=${t} zoom=${zoom} today=${now} lead=${lead} />${shown.map((q) => (q.group
        ? html`<${GroupHead} key=${q.group.id} g=${q.group} y=${q.y} closed=${fold.includes(q.group.id)} toggle=${() => toggle(q.group.id)} />`
        : html`<${Row} key=${q.r.id} r=${q.r} y=${q.y} live=${draft?.id === q.r.id ? draft : null} t=${t} lead=${lead} />`))}</div></div></div></div>`;
}
