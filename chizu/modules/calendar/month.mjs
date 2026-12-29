// 月曆與年曆。日程可以拖到別天，在空白的地方按住拖過幾天就是跨天的安排；放不下的收成「還有幾個」。
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, monthGrid, startOfMonth, minsToTime, WEEK, weekday, diffDays, dateOf, fmtDate, fmtRelDay } from '../../core/time.mjs';
import { daysOfOccurrence, isTaskOpen, setTaskDone, taskSlot, deadlineOn } from '../../core/agenda.mjs';
import { Btn, Check, cx, menu, popover, toast, useSize, usePress, useDrag, useDrop, press, justDragged, useLatest } from '../../core/ui.mjs';
import { look, eventMenu, isLocked, change, minOf, atMin, shifted, seen, seenTasks, isPast } from './item.mjs';
import { lunarOf, isFest } from './lunar.mjs';
import { DayList } from './list.mjs';

const LANE = 23, HEAD = 30;
export const weeksOf = (month) => { const d = monthGrid(month, settings.get('week.first', 1)), out = []; for (let i = 0; i < d.length; i += 7) { const w = d.slice(i, i + 7); if (w.some((x) => x.slice(0, 7) === month.slice(0, 7))) out.push(w); } return out; };
// 一週裡的每一個日程、待辦要放在第幾排
function layout(days, occ, tasks) {
  const items = [], rows = [], from = days[0], to = days[6];
  for (const o of occ) { const d = daysOfOccurrence(o), a = d[0], z = d.at(-1); if (z < from || a > to) continue; items.push({ key: o.key, o, a: Math.max(0, diffDays(from, a)), z: Math.min(6, diffDays(from, z)), cut: a < from, skip: Math.max(0, diffDays(a, from)), more: z > to, wide: o.allDay || d.length > 1, at: o.allDay ? '' : minsToTime(minOf(o.startAt).min) }); }
  for (const t of tasks) {
    const slot = taskSlot(t);
    if (t.due >= from && t.due <= to && deadlineOn(t,t.due)) {
      const i = diffDays(from,t.due);
      items.push({ key:t.id + '-due', t, at:t.dueTime || '24', a:i, z:i, deadline:true, span:1 });
    }
    if (!slot || slot.last < from || slot.date > to) continue;
    const { date:start, last } = slot;
    items.push({ key:t.id, t, at:slot.time, a:Math.max(0,diffDays(from,start)), z:Math.min(6,diffDays(from,last)),
      cut:start < from, skip:Math.max(0,diffDays(start,from)), more:last > to, wide:last > start, span:diffDays(start,last) + 1 });
  }
  items.sort((x, y) => (y.wide ? 1 : 0) - (x.wide ? 1 : 0) || (x.wide && (x.a - y.a || (y.z - y.a) - (x.z - x.a))) || x.at.localeCompare(y.at));
  for (const it of items) { let r = 0; while (rows[r]?.slice(it.a, it.z + 1).some(Boolean)) r++; (rows[r] ||= Array(7).fill(null)).fill(it, it.a, it.z + 1); it.row = r; } return items;
}
// 放不下的那幾天，最後一排讓給「還有幾個」
function fit(items, lanes) { const over = Array(7).fill(0); if (lanes < 1) return { shown: [], over: over.map((_, i) => items.filter((x) => x.a <= i && x.z >= i).length) }; const hit = Array(7).fill(false); for (const x of items) if (x.row >= lanes) for (let i = x.a; i <= x.z; i++) hit[i] = true; const shown = items.filter((x) => { const gone = x.row >= lanes || (x.row === lanes - 1 && hit.slice(x.a, x.z + 1).some(Boolean)); if (gone) for (let i = x.a; i <= x.z; i++) over[i]++; return !gone; }); return { shown, over }; }

export function MonthGrid({ month, onOpen, onTask, onNew, onDay }) {
  const box = useRef(), size = useSize(box), weeks = weeksOf(month), from = weeks[0][0], to = weeks.at(-1)[6], occ = seen(from, to), tasks = seenTasks(from, to), T = today(), rowH = Math.max(88, (size.h || 640) / weeks.length), lanes = Math.floor((rowH - HEAD - 2) / LANE), [over, setOver] = useState(null), L = useLatest({ weeks, onNew }), first = settings.get('week.first', 1);
  const rows = useMemo(() => weeks.map((w) => fit(layout(w, occ, tasks), lanes)), [from, to, occ, tasks, lanes]);
  const at = (x, y) => { const r = box.current.getBoundingClientRect(), ws = L.current.weeks, w = Math.max(0, Math.min(ws.length - 1, Math.floor((y - r.top + box.current.scrollTop) / (box.current.scrollHeight / ws.length)))), d = Math.max(0, Math.min(6, Math.floor((x - r.left) / (box.current.clientWidth / 7)))); return ws[w][d]; };
  useDrop(box, { accept: (d) => (d.type === 'event' && !isLocked(d.o.event)) || (d.type === 'object' && d.ids.length === 1 && store.peek(d.ids[0])?.kind === 'task'), onOver: (d, p) => { const x = addDays(at(p.clientX, p.clientY), -(d.off || 0)); setOver((v) => (v?.[0] === x ? v : [x, addDays(x, (d.span || 1) - 1)])); }, onLeave: () => setOver(null), onDrop: (d, p) => {
    setOver(null); const x = addDays(at(p.clientX, p.clientY), -(d.off || 0)); if (d.type === 'object') { const t = store.peek(d.ids[0]); if (t.plannedAt && !d.deadline) store.update(t.id, { plannedAt: atMin(x, minOf(t.plannedAt).min) }, { label: '改日期' }); else store.update(t.id, { due: x }, { label: '改日期' }); toast(`改到${fmtRelDay(x)}了`, { undo: true }); return; }
    const n = diffDays(dateOf(d.o.startAt), x); if (n) change(d.o, shifted(d.o, { days: n }));
  } });
  useEffect(() => { let a = null, b = null; return press(box.current, { skip: '[data-ev],button', begin(e, s) { a = b = at(s.x, s.y); return true; }, move(e) { b = at(e.clientX, e.clientY); setOver(a < b ? [a, b] : [b, a]); }, async end(e, s, cancel) { const r = a < b ? [a, b] : [b, a]; if (cancel) { setOver(null); return; } const el = box.current.querySelector(`[data-day="${r[1]}"]`); try { await L.current.onNew({ date: r[0], allDay: true, days: diffDays(r[0], r[1]) + 1 }, el); } finally { setOver(null); } } }); }, []);
  const peek = (d, el) => popover(el, ({ close }) => html`<div class="ca-peek"><header><b>${fmtDate(d)}</b><${Btn} size="s" kind="plain" onClick=${() => { close(); onDay(d); }}>看這一天</${Btn}></header><${DayList} date=${d} bare onOpen=${(o, a) => { close(); setTimeout(() => onOpen(o, el || a), 0); }} onTask=${(t) => { close(); setTimeout(() => onTask(t, el), 0); }} /></div>`, { width: 320, cls: 'ca-pop' });
  return html`<div class="ca-m"><div class="ca-m-w" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => html`<span key=${i} class=${(i + first) % 7 === 0 || (i + first) % 7 === 6 ? 'is-we' : ''}>週${WEEK[(i + first) % 7]}</span>`)}</div>
    <div class="ca-m-b" ref=${box} style=${{ '--rows': weeks.length }}>${weeks.map((w, k) => html`<div class="ca-m-r" key=${w[0]}>
      ${w.map((d) => html`<div key=${d} data-day=${d} class=${cx('ca-m-d', d === T && 'is-today', d.slice(0, 7) !== month.slice(0, 7) && 'is-off', over && d >= over[0] && d <= over[1] && 'is-in')} onClick=${(e) => { if (justDragged() || e.target.closest('button')) return; onNew({ date: d }, e.currentTarget); }}><button type="button" onClick=${() => onDay(d)} aria-label=${'看' + fmtDate(d)}><b>${d.slice(8) === '01' ? `${+d.slice(5, 7)}/1` : +d.slice(8)}</b></button><small class=${isFest(d) ? 'is-fest' : ''}>${lunarOf(d)}</small></div>`)}
      ${rows[k].shown.map((x) => html`<${Item} key=${x.key + x.a} x=${x} onOpen=${onOpen} onTask=${onTask} />`)}
      ${lanes > 0 && rows[k].over.map((n, i) => n > 0 && html`<button type="button" key=${'m' + i} class="ca-m-n" style=${{ '--a': i, top: HEAD + (lanes - 1) * LANE + 'px' }} onClick=${(e) => peek(w[i], e.currentTarget)}>還有 ${n} 個</button>`)}
    </div>`)}</div></div>`;
}
function Item({ x, onOpen, onTask }) {
  const { o, t } = x, r = useRef(), grab = useRef(0), days = o ? daysOfOccurrence(o) : [], p = usePress((at) => { if (o) menu(at, eventMenu(o), { title: titleOf(o.event) }); }, (e) => { if (justDragged() || e.target.closest('.cz-ck')) return; if (o) onOpen(o, e.currentTarget); else onTask(t, e.currentTarget); });
  useDrag(r, () => (o ? (isLocked(o.event) ? null : { type: 'event', o, title: titleOf(o.event), icon: 'calendar-blank', span: days.length, off: grab.current }) : { type: 'object', ids: [t.id], title: titleOf(t), icon: 'check-circle', span:x.span, off:grab.current, deadline:x.deadline }), { skip: '.cz-ck' });
  const enter = (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); if (o) onOpen(o, e.currentTarget); else onTask(t, e.currentTarget); } }, st = { '--a': x.a, '--w': x.z - x.a + 1, top: HEAD + x.row * LANE + 'px' }, down = (e) => { if (o || x.wide) { const b = e.currentTarget.getBoundingClientRect(); grab.current = Math.floor((e.clientX - b.left) / (b.width / (x.z - x.a + 1))) + (x.skip || 0); } };
  if (t) { const done = !isTaskOpen(t); return html`<div ref=${r} class=${cx('ca-mi is-task', x.cut && 'is-cut', x.more && 'is-more', done && 'is-done')} style=${st} data-ev=${t.id} data-deadline=${x.deadline || undefined} role="button" tabindex="0" onPointerDownCapture=${down} ...${p} onKeyDown=${enter}><${Check} size="s" on=${done} label=${titleOf(t)} onChange=${(v) => setTaskDone(t.id, v)} /><b>${titleOf(t)}</b>${x.deadline && t.plannedAt && html`<small>截止</small>`}</div>`; }
  const tone = look(o.event), wide = x.wide; return html`<div ref=${r} class=${cx('ca-mi', tone.cls, wide ? 'is-bar' : 'is-line', x.cut && 'is-cut', x.more && 'is-more', o.event.status === 'done' && 'is-done', o.event.flexibility === 'tentative' && 'is-maybe', !wide && isPast(o) && 'is-past')} style=${{ ...tone.style, ...st }} data-ev=${o.key} data-key=${o.key} role="button" tabindex="0" onPointerDownCapture=${down} ...${p} onKeyDown=${enter}>${!wide && html`<i />`}<b>${titleOf(o.event)}</b>${!wide && html`<small>${x.at}</small>`}</div>`;
}

// 月曆、週列、年曆與側欄都按「看得到的時間」做記號。限制在正在看的範圍內，
// 例如一次只展開小月曆上的六週，不對每一天各做一次重複日程查詢。
function marksOf(from, to, occ, tasks, colors = false) {
  const days = new Map();
  const mark = (date, dot) => {
    if (!colors) { days.set(date, (days.get(date) || 0) + 1); return; }
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(dot);
  };
  for (const o of occ) {
    const tone = colors && look(o.event);
    const dot = tone && { c:tone.style['--cat-line'], cls:tone.cls };
    for (const d of daysOfOccurrence(o, {from,to})) mark(d,dot);
  }
  const task = { task:true, c:'var(--accent)' };
  for (const t of tasks) {
    if (t.due >= from && t.due <= to && deadlineOn(t,t.due)) mark(t.due,task);
    const slot = taskSlot(t);
    if (!slot) continue;
    const end = slot.last > to ? to : slot.last;
    for (let d = slot.date < from ? from : slot.date; d <= end; d = addDays(d,1)) mark(d,task);
  }
  return days;
}
export function calendarMarks(from,to) {
  return marksOf(from, to, seen(from,to), seenTasks(from,to));
}

// 手機的月曆：格子裡只放顏色，點一天在下面看清單
export function MonthSmall({ month, value, onPick }) {
  const weeks = weeksOf(month), from = weeks[0][0], to = weeks.at(-1)[6], occ = seen(from, to), tasks = seenTasks(from,to), T = today(), first = settings.get('week.first', 1);
  const by = useMemo(() => marksOf(from,to,occ,tasks,true), [from,to,occ,tasks]);
  return html`<div class="ca-ms"><div class="ca-m-w" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => html`<span key=${i}>${WEEK[(i + first) % 7]}</span>`)}</div><div class="ca-ms-g">${weeks.flat().map((d) => { const l = by.get(d) || [], n = l.filter(x=>x.task).length; return html`<button type="button" key=${d} class=${cx(d === T && 'is-today', d === value && 'is-on', d.slice(0, 7) !== month.slice(0, 7) && 'is-off')} aria-pressed=${d === value} aria-label=${`${fmtDate(d)}，${n ? [l.length > n ? (l.length - n) + ' 個日程' : '', n + ' 個待辦'].filter(Boolean).join('，') : l.length ? `${l.length} 個日程` : '沒有日程'}`} onClick=${() => onPick(d)}><b>${+d.slice(8)}</b><small class=${isFest(d) ? 'is-fest' : ''}>${lunarOf(d)}</small><span>${l.slice(0, 4).map((x, i) => html`<i key=${i} class=${x.cls} style=${x.c ? { background: x.c } : undefined} />`)}</span></button>`; })}</div></div>`;
}

// 一整年：顏色越深，那天越滿
export function YearGrid({ year, onDay, onMonth, tap }) {
  const box = useRef(), from = `${year}-01-01`, to = `${year}-12-31`, occ = seen(from, to), T = today(), first = settings.get('week.first', 1), tasks = seenTasks(from,to);
  const n = useMemo(() => marksOf(from,to,occ,tasks), [from,to,occ,tasks]);
  useEffect(() => { const el = box.current.querySelector('.is-now'), p = box.current.parentElement; if (el) p.scrollTop = el.offsetTop - p.clientHeight / 2 + el.offsetHeight / 2; }, [year]);
  return html`<div class="ca-y" ref=${box}>${Array.from({ length: 12 }, (_, i) => { const m = `${year}-${String(i + 1).padStart(2, '0')}-01`, now = m.slice(0, 7) === T.slice(0, 7), lead = (weekday(m) - first + 7) % 7, len = diffDays(m, startOfMonth(addDays(m, 32))); return html`<section key=${m} class=${now ? 'is-now' : ''} onClick=${tap ? () => onMonth(m) : undefined}><button type="button" onClick=${(e) => { e.stopPropagation(); onMonth(m); }}>${i + 1} 月</button><div>${Array.from({ length: 7 }, (_, k) => html`<small key=${'w' + k}>${WEEK[(k + first) % 7]}</small>`)}${Array.from({ length: lead }, (_, k) => html`<i key=${'l' + k} />`)}${Array.from({ length: len }, (_, k) => { const d = addDays(m, k), c = Math.min(4, n.get(d) || 0); return tap ? html`<span key=${d} class=${cx(d === T && 'is-today', c && 'n' + c)}>${k + 1}</span>` : html`<button type="button" key=${d} class=${cx(d === T && 'is-today', c && 'n' + c)} title=${c ? `${n.get(d)} 個安排` : undefined} onClick=${() => onDay(d)}>${k + 1}</button>`; })}</div></section>`; })}</div>`;
}
