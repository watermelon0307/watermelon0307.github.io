// 月檢視。電腦與平板是一格一天的大月曆；手機是上面可以收合的月曆、下面那天的清單。
import { html, useRef, useState } from '../../../core/lib.mjs';
import { today, addDays, diffDays, monthGrid, weekday, fmtDate } from '../../../core/time.mjs';
import { useSize, useDrop, popover, cx } from '../../../core/ui.mjs';
import { weekLayout, clamp } from './lay.mjs';
import { useGrab, ghostOf, useSwipe, Track } from '../drag.mjs';
import { WeekHead, monthOf, shiftMonth, landing, PhoneMonth } from '../mini.mjs';
import { Chip, DayNote, DayList, canMove, moveDays, moveAllDay, itemMenu, dropObjects } from './parts.mjs';

const HEAD = 34, LANE = 24, LOW = 86;                                               // 日期那一行、一條日程、一列最矮多高
const least = (a, b) => (a < b ? a : b), most = (a, b) => (a > b ? a : b);
/** 這一天的全部，放在小視窗裡 */
export const dayPop = (el, ctx, date) => popover(el, () => html`<div class="cv-pop"><${DayList} ctx=${ctx} date=${date} /></div>`, { width: 340 });

function Cell({ ctx, date, month, aim }) {
  const off = monthOf(date) !== month, n = ctx.items(date).filter((i) => i.type !== 'habit').length;
  const move = (e) => {
    if (e.target !== e.currentTarget) return; const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], root = e.currentTarget.closest('[data-cal]');
    if (step) { e.preventDefault(); const d = addDays(date, step); ctx.go(d); requestAnimationFrame(() => requestAnimationFrame(() => root.querySelector(`.is-cur .cv-cell[data-date="${d}"]`)?.focus())); } else if (e.key === 'Enter') { e.preventDefault(); ctx.go(date); if (!ctx.lists) dayPop(e.currentTarget, ctx, date); }
  };
  return html`<div class=${cx('cv-cell', off && 'is-off', date === today() && 'is-today', date === ctx.date && 'is-on', weekday(date) > 5 && 'is-we', aim && 'is-aim')} data-date=${date} role="gridcell" aria-selected=${date === ctx.date} aria-label=${`${fmtDate(date)}${n ? `，${n} 件` : ''}`} tabindex=${date === ctx.date ? 0 : -1} onKeyDown=${move} onClick=${(e) => { ctx.go(date); if (!ctx.lists) dayPop(e.currentTarget, ctx, date); }} onDblClick=${(e) => ctx.canAdd && ctx.add({ date }, e.currentTarget)}><b>${off && +date.slice(8) === 1 ? `${+date.slice(5, 7)}/1` : +date.slice(8)}</b><${DayNote} date=${date} /></div>`;
}
function Week({ ctx, days, list, month, rh, fit, draft, roomy }) {
  const { bars, more } = weekLayout(days, list.filter((i) => i.to >= days[0] && i.from <= days[6]), fit);
  return html`<div class="cv-wk" role="row" style=${{ height: rh + 'px' }}>${days.map((d) => html`<${Cell} key=${d} ctx=${ctx} date=${d} month=${month} aim=${draft && draft.mode !== 'edge' && d >= draft.from && d <= draft.to} />`)}
    <div class="cv-wk-l">${bars.map((b) => html`<${Chip} key=${b.item.key} item=${b.item} left=${b.left} right=${b.right} time=${roomy} class=${cx(draft?.mode === 'move' && draft.key === b.item.key && 'is-hole', monthOf(days[b.col]) !== month && monthOf(days[b.col + b.span - 1]) !== month && 'is-off')} style=${{ gridColumn: `${b.col + 1} / span ${b.span}`, gridRow: b.lane + 1 }} />`)}
    ${more.map((n, c) => n > 0 && html`<button type="button" class="cv-more" key=${'m' + c} style=${{ gridColumn: c + 1, gridRow: fit }} onClick=${(e) => { e.stopPropagation(); dayPop(e.currentTarget, ctx, days[c]); }}>還有 ${n} 件</button>`)}</div></div>`;
}
function Panel({ ctx, month, h, w, draft }) {
  const days = monthGrid(month + '-01', ctx.first), rows = days.length / 7, rh = Math.max(ctx.low || LOW, Math.floor(h / rows)), fit = Math.max(1, Math.floor((rh - HEAD - 3) / LANE));
  let list = ctx.items(days[0], days.at(-1)); if (draft?.mode === 'edge') list = list.map((i) => (i.key === draft.key ? { ...i, from: draft.from, to: draft.to } : i));
  return Array.from({ length: rows }, (_, k) => days.slice(k * 7, k * 7 + 7)).map((d) => html`<${Week} key=${d[0]} ctx=${ctx} days=${d} list=${list} month=${month} rh=${rh} fit=${fit} draft=${draft} roomy=${w / 7 >= 132} />`);
}

/** 大月曆：拖曳改日期、拉長條的頭尾改天數、在空白處拖出好幾天 */
export function MonthGrid({ ctx }) {
  const root = useRef(), body = useRef(), { w, h } = useSize(body), month = monthOf(ctx.date), days = monthGrid(month + '-01', ctx.first), rows = days.length / 7, [draft, setDraft] = useState(null), g0 = useRef(0);
  const flip = (n) => ctx.go(landing(shiftMonth(month, n))), cur = () => body.current.querySelector('.cv-tr-p.is-cur');
  const dateAt = (x, y) => { const r = cur().getBoundingClientRect(); return days[clamp(Math.floor((y - r.top) / (r.height / rows)), 0, rows - 1) * 7 + clamp(Math.floor((x - r.left) / (r.width / 7)), 0, 6)]; };
  const show = (g, d) => { if (g.d && g.d.from === d.from && g.d.to === d.to) return; g.d = d; setDraft(d); }, cellOf = (d) => cur()?.querySelector(`.cv-cell[data-date="${d}"]`);
  const clear = (id) => { if (g0.current === id) setDraft(null); };
  useSwipe(body, month, { prev: shiftMonth(month, -1), next: shiftMonth(month, 1), go: flip });
  useGrab(body, {
    pick(el, { x, y }) {
      const chip = el.closest('.cv-chip'), date = dateAt(x, y), id = ++g0.current;
      if (!chip) return ctx.canAdd && el.closest('.cv-cell') ? { id, mode: 'new', date } : null;
      const item = ctx.items(days[0], days.at(-1)).find((i) => i.key === chip.dataset.key), edge = el.closest('[data-edge]')?.dataset.edge;
      return canMove(item) ? { id, mode: edge || 'move', item, date, ghost: edge ? null : ghostOf(chip, x, y) } : null;
    },
    move(g, x, y) {
      const d = dateAt(x, y), i = g.item; g.ghost?.move(x, y); g.n = diffDays(g.date, d);
      if (g.mode === 'new') show(g, { mode: 'new', from: least(g.date, d), to: most(g.date, d) });
      else if (g.mode === 'move') show(g, { mode: 'move', key: i.key, from: addDays(i.from, g.n), to: addDays(i.to, g.n) });
      else show(g, g.mode === 'end' ? { mode: 'edge', key: i.key, from: i.from, to: most(i.from, d) } : { mode: 'edge', key: i.key, from: least(i.to, d), to: i.to });
    },
    async drop(g) {
      g.ghost?.end(); const { from, to } = g.d;
      if (g.mode === 'new') await ctx.add(from === to ? { date: from } : { date: from, endDate: to, allDay: true }, cellOf(from)); else if (g.mode === 'move') await moveDays(g.item, g.n); else await moveAllDay(g.item, from, to);
      clear(g.id);
    },
    cancel(g) { g.ghost?.end(); setDraft(null); },
    hold(g, x, y) { if (g.item) itemMenu(g.item, { x, y }); else ctx.add({ date: g.date }, cellOf(g.date)); },
    turn: flip
  });
  useDrop(body, { accept: (d) => d.type === 'object', onOver: (_, at) => { const d = dateAt(at.clientX, at.clientY); setDraft((o) => (o?.from === d ? o : { mode: 'drop', from: d, to: d })); }, onLeave: () => setDraft(null), onDrop: (data, at) => { setDraft(null); dropObjects(ctx, data, dateAt(at.clientX, at.clientY), null); } });
  return html`<div class="cv-m" ref=${root} data-cal role="grid" aria-label=${`${+month.slice(0, 4)} 年 ${+month.slice(5)} 月`}><${WeekHead} first=${ctx.first} long=${ctx.size !== 'narrow'} /><div class="cv-m-b" ref=${body}>${h > 0 && html`<${Track} keys=${[shiftMonth(month, -1), month, shiftMonth(month, 1)]} render=${(m, on) => html`<${Panel} ctx=${ctx} month=${m} h=${h} w=${w} draft=${on ? draft : null} />`} />`}</div></div>`;
}

export function MonthView({ ctx }) {
  if (ctx.size === 'narrow') return html`<div class="cv-ph"><${PhoneMonth} ctx=${ctx} /><div class="cv-scroll"><${DayList} ctx=${ctx} date=${ctx.date} key=${ctx.date} /></div></div>`;
  if (ctx.size === 'mid' && !ctx.embed) return html`<div class="cv-mid"><${MonthGrid} ctx=${{ ...ctx, lists: true, low: 72 }} /><div class="cv-scroll"><${DayList} ctx=${ctx} date=${ctx.date} key=${ctx.date} /></div></div>`;
  return html`<${MonthGrid} ctx=${ctx} />`;
}
