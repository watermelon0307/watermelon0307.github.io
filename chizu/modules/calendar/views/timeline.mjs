// 時間軸：橫的是時間，一段一種分類（或一個行事曆）。看得出每一類的事各落在什麼時候。
import { html, useRef, useState, useLayoutEffect } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { workHours } from '../../../core/agenda.mjs';
import { today, addDays, daysOf, mins, minsToTime, weekday } from '../../../core/time.mjs';
import { Seg, useNow, cx, loadCSS } from '../../../core/ui.mjs';
import { pack, textWidth } from '../../../views/more-scale.mjs';
import { CATS } from '../create/draft.mjs';
import { calendars } from '../layers.mjs';
import { useGrab } from '../drag.mjs';
import { absOf, fromAbs, snapTo, clamp } from './lay.mjs';
import { press, toneClass, canMove, isTask, Tick, itemMenu, planTask, byTouch, hhmm, nowIn, weekName, isoAt, md } from './parts.mjs';
import { RoadHint } from './road-hint.mjs';
import { moveEvent } from '../open.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
// px 是一小時多寬；手機用 slim，一個畫面才看得到大半天。every 是幾小時標一次
const SPANS = [{ v: 1, label: '一天', px: 72, slim: 46, every: 1 }, { v: 3, label: '三天', px: 34, slim: 24, every: 3 }, { v: 7, label: '一週', px: 17, slim: 12, every: 6 }];
const BY = [{ v: 'category', label: '依分類' }, { v: 'calendar', label: '依行事曆' }], DAY = 1440, ROW = 34;
const catOf = (i) => i.occ?.event.category || i.task?.category || (i.person || i.mark ? 'fun' : i.work ? 'create' : i.type === 'habit' ? 'life' : 'other');
const byCategory = () => CATS.map((c) => ({ id: c.v, name: c.label, cls: 'c-' + c.v, has: (i) => catOf(i) === c.v }));
const byCalendar = () => [
  ...calendars().map((c) => ({ id: c.id, name: titleOf(c), own: c.color, has: (i) => i.occ && !i.task && (i.occ.event.calendarId || 'main') === c.id })),
  { id: '_', name: '待辦與其他', has: (i) => !i.occ || i.task }
];
const groupsOf = (list, by) => (by === 'calendar' ? byCalendar() : byCategory()).map((s) => ({ ...s, items: list.filter(s.has) })).filter((s) => s.items.length);

/** 最上面的日期與鐘點 */
function Ruler({ days, px, every, brief }) {
  const hours = Array.from({ length: 24 / every }, (_, k) => k * every);
  return html`<div class="cv-tl-h">${days.map((d, k) => html`<div key=${d} class=${cx(d === today() && 'is-today', weekday(d) > 5 && 'is-we')} style=${{ left: k * 24 * px + 'px', width: 24 * px + 'px' }}>
    <b>${md(d)} ${weekName(d)}</b>${hours.map((h) => html`<small key=${h} style=${{ left: h * px + 'px' }}>${brief ? h : hhmm(h * 60)}</small>`)}</div>`)}</div>`;
}
/** 一件事。out：條子太短，名稱寫在右邊；point：只有一個時刻 */
function Bar({ base, i, x0, end, out, lane }) {
  const q = press(i), point = !i.wide && i.e == null && i.s != null && !i.live, live = i.live && `${hhmm(fromAbs(base, i.live.a).min)}–${hhmm(fromAbs(base, i.live.z).min)}　`;
  const tone = cx('cv-tb', toneClass(i), i.wide && 'is-wide', i.s == null && !i.wide && !i.live && 'is-day', out && 'is-out', point && 'is-point', i.live && 'is-live', canMove(i) && 'can-move');
  return html`<div ...${q} class=${tone} style=${{ ...q.style, left: x0 + 'px', width: (point ? 4 : Math.max(8, end - x0 - 2)) + 'px', top: lane * ROW + 'px' }}>
    <span>${isTask(i) && html`<${Tick} item=${i} />`}${live}${i.title}</span>${canMove(i) && !i.wide && !point && html`<i data-edge="start" /><i data-edge="end" />`}</div>`;
}
export function TimelineView({ ctx }) {
  const span = SPANS.find((s) => s.v === settings.get('cal.tlSpan', 1)) || SPANS[0], by = settings.get('cal.tlBy', 'category'), px = ctx.size === 'narrow' ? span.slim : span.px;
  const box = useRef(), inner = useRef(), base = ctx.date, days = daysOf(base, addDays(base, span.v - 1)), width = px * 24 * span.v, [draft, setDraft] = useState(null), run = useRef(0);
  useNow(60000); const now = nowIn(), nowX = days.includes(now.date) ? absOf(base, now.date, now.min) / 60 * px : null, step = settings.get('cal.step', 15);
  const list = ctx.items(days[0], days.at(-1)).filter((i) => i.type !== 'habit').map((i) => (draft?.item.key === i.key ? { ...i, live: draft } : i));
  useLayoutEffect(() => { const el = box.current; el.scrollLeft = nowX != null ? nowX - el.clientWidth * 0.35 : (mins(workHours().start) / 60) * px - 24; }, [base, span.v]);

  // 每件事的頭尾（從第一天零點起算的分鐘），再排成一列一列
  const ends = (i) => (i.live ? [i.live.a, i.live.z] : i.wide || i.s == null ? [absOf(base, i.from, 0), absOf(base, i.to, DAY)] : [absOf(base, i.from, i.s), i.e == null ? absOf(base, i.from, i.s) : absOf(base, i.to, i.e)]);
  const place = (i) => {
    const [a, z] = ends(i), x0 = Math.max(0, (a / 60) * px), x1 = Math.max(x0 + 8, Math.min(width, (z / 60) * px)), label = textWidth(i.title, 13) + (isTask(i) ? 44 : 26), out = x1 - x0 < label;
    return { i, x0, end: x1, x1: out ? x0 + (i.e == null && !i.wide ? 0 : x1 - x0) + label : x1, out };
  };
  const find = (key) => list.find((i) => i.key === key), minAt = (x) => clamp(((x - inner.current.getBoundingClientRect().left) / px) * 60, 0, DAY * span.v), grid = (v) => snapTo(v, step, [], 0);
  const timesOf = (d) => { const s = fromAbs(base, d.a), e = fromAbs(base, d.z); return { startAt: isoAt(s.date, s.min), endAt: isoAt(e.date, e.min), allDay: false }; };
  const save = (i, d) => { const s = fromAbs(base, d.a); return i.type === 'due' ? planTask(i.task, s.date, s.min) : moveEvent(i.occ, timesOf(d)); };
  useGrab(inner, {
    pick(el, { x }) {
      const chip = el.closest('[data-key]'), i = chip && find(chip.dataset.key); run.current++; if (!canMove(i) || i.wide || i.s == null) return null;
      const [a, z] = ends(i); return { i, a, z, off: minAt(x) - a, mode: el.closest('[data-edge]')?.dataset.edge || 'move' };
    },
    move(g, x) {
      const m = minAt(x), a = grid(m - g.off), d = g.mode === 'end' ? { a: g.a, z: Math.max(g.a + step, grid(m)) } : g.mode === 'start' ? { a: Math.min(g.z - step, grid(m)), z: g.z } : { a, z: a + g.z - g.a };
      if (g.d?.a === d.a && g.d?.z === d.z) return; g.d = d; setDraft({ item: g.i, ...d });
    },
    async drop(g) { const id = run.current; if (!g.d) return; try { await save(g.i, g.d); } finally { if (run.current === id) setDraft(null); } },
    cancel: () => setDraft(null), hold: (g, x, y) => itemMenu(g.i, { x, y })
  });
  const add = (e, g) => {
    if (!ctx.canAdd || byTouch() || e.target.closest('[data-key]')) return;
    const s = fromAbs(base, Math.floor(minAt(e.clientX) / 30) * 30), where = by === 'category' ? { category: g.id } : g.id !== '_' ? { calendarId: g.id } : {}; ctx.add({ date: s.date, start: minsToTime(s.min), ...where }, { x: e.clientX, y: e.clientY });
  };
  const groups = groupsOf(list, by), row = (g) => { const p = pack(g.items.map(place)); return html`<section key=${g.id} class=${cx('cv-tl-g', g.cls)} style=${{ '--own': g.own || undefined }} onClick=${(e) => add(e, g)}>
    <h3 class=${g.own ? 'cv-own' : ''}><i />${g.name}<small>${g.items.length}</small></h3><div style=${{ height: p.count * ROW + 'px' }}>${p.list.map((b) => html`<${Bar} key=${b.i.key} base=${base} ...${b} />`)}</div></section>`; };
  return html`<div class="cv-tl"><div class="cv-bar1"><${Seg} size="s" label="看多久" value=${span.v} options=${SPANS} onChange=${(v) => settings.set('cal.tlSpan', v)} /><${Seg} size="s" label="怎麼分列" value=${by} options=${BY} onChange=${(v) => settings.set('cal.tlBy', v)} /></div>
    <div class="cv-tl-s" ref=${box} data-noswipe><div class="cv-tl-i" ref=${inner} style=${{ width: width + 'px', '--px': px + 'px', '--every': span.every }}><${Ruler} days=${days} px=${px} every=${span.every} brief=${span.v === 7} />
      ${days.map((d, k) => k > 0 && html`<i key=${'d' + d} class="cv-tl-d" style=${{ left: k * 24 * px + 'px' }} />`)}${groups.map(row)}${nowX != null && html`<i class="cv-tl-n" style=${{ left: nowX + 'px' }} />`}</div></div>
    ${!groups.length && html`<p class="cv-tl-e cv-none is-mid">${span.v === 1 ? '這天還沒有安排' : '這幾天還沒有安排'}</p>`}<${RoadHint} item=${draft?.item} to=${draft ? timesOf(draft) : null} /></div>`;
}
