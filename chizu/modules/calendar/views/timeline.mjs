// 時間軸：橫的是時間，一段一種分類（或一個行事曆）。看得出每一類的事各落在什麼時候。
import { html, useRef, useState, useLayoutEffect } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { workHours } from '../../../core/agenda.mjs';
import { today, addDays, daysOf, mins, minsToTime, weekday } from '../../../core/time.mjs';
import { Seg, useNow, cx } from '../../../core/ui.mjs';
import { pack, textWidth } from '../../../views/more-scale.mjs';
import { CATS } from '../create/draft.mjs';
import { calendars } from '../layers.mjs';
import { useGrab } from '../drag.mjs';
import { absOf, fromAbs, snapTo, clamp } from './lay.mjs';
import { press, toneClass, canMove, isTask, Tick, itemMenu, planTask, byTouch, hhmm, nowIn, weekName, isoAt, md } from './parts.mjs';
import { moveEvent } from '../open.mjs';

const SPANS = [{ v: 1, label: '一天', px: 72, every: 1 }, { v: 3, label: '三天', px: 34, every: 3 }, { v: 7, label: '一週', px: 17, every: 6 }], DAY = 1440, ROW = 34;
function groupsOf(list, by) {
  const cat = (i) => i.occ?.event.category || i.task?.category || (i.person || i.mark ? 'fun' : i.type === 'habit' ? 'life' : 'other');
  const sets = by === 'calendar' ? [...calendars().map((c) => ({ id: c.id, name: titleOf(c), own: c.color, has: (i) => i.occ && !i.task && (i.occ.event.calendarId || 'main') === c.id })), { id: '_', name: '待辦與其他', has: (i) => !i.occ || i.task }] : CATS.map((c) => ({ id: c.v, name: c.label, cls: 'c-' + c.v, has: (i) => cat(i) === c.v }));
  return sets.map((s) => ({ ...s, items: list.filter(s.has) })).filter((s) => s.items.length);
}
export function TimelineView({ ctx }) {
  const span = SPANS.find((s) => s.v === settings.get('cal.tlSpan', 1)) || SPANS[0], by = settings.get('cal.tlBy', 'category'), box = useRef(), inner = useRef(), base = ctx.date, days = daysOf(base, addDays(base, span.v - 1)), px = span.px, width = px * 24 * span.v, [draft, setDraft] = useState(null), run = useRef(0);
  useNow(60000); const now = nowIn(), nowX = days.includes(now.date) ? absOf(base, now.date, now.min) / 60 * px : null, step = settings.get('cal.step', 15), list = ctx.items(days[0], days.at(-1)).filter((i) => i.type !== 'habit').map((i) => (draft?.item.key === i.key ? { ...i, live: draft } : i));
  useLayoutEffect(() => { const el = box.current; el.scrollLeft = nowX != null ? nowX - el.clientWidth * 0.35 : (mins(workHours().start) / 60) * px - 24; }, [base, span.v]);
  const ends = (i) => (i.live ? [i.live.a, i.live.z] : i.wide || i.s == null ? [absOf(base, i.from, 0), absOf(base, i.to, DAY)] : [absOf(base, i.from, i.s), i.e == null ? absOf(base, i.from, i.s) : absOf(base, i.to, i.e)]);
  const boxes = (items) => pack(items.map((i) => { const [a, z] = ends(i), x0 = Math.max(0, (a / 60) * px), x1 = Math.max(x0 + 8, Math.min(width, (z / 60) * px)), label = textWidth(i.title, 13) + (isTask(i) ? 44 : 26), out = x1 - x0 < label; return { i, x0, end: x1, x1: out ? x0 + (i.e == null && !i.wide ? 0 : x1 - x0) + label : x1, out }; }));
  const find = (key) => list.find((i) => i.key === key), minAt = (x) => clamp(((x - inner.current.getBoundingClientRect().left) / px) * 60, 0, DAY * span.v);
  useGrab(inner, {
    pick(el, { x }) { const c = el.closest('[data-key]'), i = c && find(c.dataset.key); run.current++; if (!canMove(i) || i.wide || i.s == null) return null; const [a, z] = ends(i); return { i, a, z, off: minAt(x) - a, mode: el.closest('[data-edge]')?.dataset.edge || 'move' }; },
    move(g, x) { const m = minAt(x), s = (v) => snapTo(v, step, [], 0), d = g.mode === 'end' ? { a: g.a, z: Math.max(g.a + step, s(m)) } : g.mode === 'start' ? { a: Math.min(g.z - step, s(m)), z: g.z } : { a: s(m - g.off), z: s(m - g.off) + g.z - g.a }; if (g.d?.a === d.a && g.d?.z === d.z) return; g.d = d; setDraft({ item: g.i, ...d }); },
    async drop(g) { const id = run.current, d = g.d; if (!d) return; const s = fromAbs(base, d.a), e = fromAbs(base, d.z); try { if (g.i.type === 'due') planTask(g.i.task, s.date, s.min); else await moveEvent(g.i.occ, { startAt: isoAt(s.date, s.min), endAt: isoAt(e.date, e.min), allDay: false }); } finally { if (run.current === id) setDraft(null); } },
    cancel: () => setDraft(null), hold: (g, x, y) => itemMenu(g.i, { x, y })
  });
  const add = (e, g) => { if (!ctx.canAdd || byTouch() || e.target.closest('[data-key]')) return; const s = fromAbs(base, Math.floor(minAt(e.clientX) / 30) * 30); ctx.add({ date: s.date, start: minsToTime(s.min), ...(by === 'category' ? { category: g.id } : g.id !== '_' ? { calendarId: g.id } : {}) }, { x: e.clientX, y: e.clientY }); };
  const groups = groupsOf(list, by);
  return html`<div class="cv-tl"><div class="cv-bar1"><${Seg} size="s" label="看多久" value=${span.v} options=${SPANS} onChange=${(v) => settings.set('cal.tlSpan', v)} /><${Seg} size="s" label="怎麼分列" value=${by} options=${[{ v: 'category', label: '依分類' }, { v: 'calendar', label: '依行事曆' }]} onChange=${(v) => settings.set('cal.tlBy', v)} /></div>
    <div class="cv-tl-s" ref=${box} data-noswipe><div class="cv-tl-i" ref=${inner} style=${{ width: width + 'px', '--px': px + 'px', '--every': span.every }}>
      <div class="cv-tl-h">${days.map((d, k) => html`<div key=${d} class=${cx(d === today() && 'is-today', weekday(d) > 5 && 'is-we')} style=${{ left: k * 24 * px + 'px', width: 24 * px + 'px' }}><b>${md(d)} ${weekName(d)}</b>${Array.from({ length: 24 / span.every }, (_, h) => h * span.every).map((h) => html`<small key=${h} style=${{ left: h * px + 'px' }}>${span.v === 7 ? h : hhmm(h * 60)}</small>`)}</div>`)}</div>
      ${days.map((d, k) => k > 0 && html`<i key=${'d' + d} class="cv-tl-d" style=${{ left: k * 24 * px + 'px' }} />`)}
      ${groups.map((g) => { const p = boxes(g.items); return html`<section key=${g.id} class=${cx('cv-tl-g', g.cls)} style=${{ '--own': g.own || undefined }} onClick=${(e) => add(e, g)}><h3 class=${g.own ? 'cv-own' : ''}><i />${g.name}<small>${g.items.length}</small></h3><div style=${{ height: p.count * ROW + 'px' }}>${p.list.map(({ i, x0, end, out, lane }) => { const q = press(i), point = !i.wide && i.e == null && i.s != null && !i.live; return html`<div key=${i.key} ...${q} class=${cx('cv-tb', toneClass(i), i.wide && 'is-wide', i.s == null && !i.wide && !i.live && 'is-day', out && 'is-out', point && 'is-point', i.live && 'is-live', canMove(i) && 'can-move')} style=${{ ...q.style, left: x0 + 'px', width: (point ? 4 : Math.max(8, end - x0 - 2)) + 'px', top: lane * ROW + 'px' }}><span>${isTask(i) && html`<${Tick} item=${i} />`}${i.live ? `${hhmm(fromAbs(base, i.live.a).min)}–${hhmm(fromAbs(base, i.live.z).min)}　` : ''}${i.title}</span>${canMove(i) && !i.wide && !point && html`<i data-edge="start" /><i data-edge="end" />`}</div>`; })}</div></section>`; })}
      ${nowX != null && html`<i class="cv-tl-n" style=${{ left: nowX + 'px' }} />`}</div></div>${!groups.length && html`<p class="cv-tl-e cv-none is-mid">${span.v === 1 ? '這天還沒有安排' : '這幾天還沒有安排'}</p>`}</div>`;
}
