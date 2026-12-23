// 日曆：看每一天有什麼。拖到別天就改日期，拉邊緣就變長；沒有日期的放旁邊，拖過去就排好。
// 寬的畫面是一格一格的月曆；手機的格子太小放不下字，改成上面小月曆、下面那一天的清單。
import { html, useState, useRef, useMemo } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Seg, Toggle, Field, popover, pickDate, useSize } from '../core/ui.mjs';
import { settings } from '../core/settings.mjs';
import { addDays, addMonths, monthGrid, weekOf, diffDays, weekday, fmtRelDay, fmtDate, fmtShort } from '../core/time.mjs';
import { expandAll } from '../cal/index.mjs';
import { shownFields } from './source.mjs';
import { viewState } from './parts.mjs';
import { Meta } from './cell.mjs';
import { tickOf } from './list.mjs';
import { dateFields, spanOf, shiftSpan, stretchSpan, moveWrites, spanWrites, placeWrites, valuesOn, weekLanes } from './more-dates.mjs';
import { NONE, nameOf, colorField, toneOf, ColorPick, setPanel, write, tapItem, itemMenu, dateMenu, dateKeys, isLate, useGrab, Edges, dayUnder, ItemRow, Undated } from './more-parts.mjs';

setPanel('calendar', ({ source, view, opt }) => html`<${ColorPick} source=${source} view=${view} opt=${opt} /><${Field} label="週末" row><${Toggle} on=${!view.opts?.noWeekend} label="顯示週末" onChange=${(v) => opt({ noWeekend: !v })} /></${Field}>`);

const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const covers = (b, day) => b.span.start <= day && b.span.end >= day;

export default function CalendarView(p) {
  const { source, view, items, patch, create, open, selection, readonly, narrow, size, auto, today } = p;
  const opts = view.opts || {}, mode = opts.mode === 'week' ? 'week' : 'month', first = settings.get('week.first', 1), root = useRef();
  const [at, setAt] = useState(today), [day, setDay] = useState(today), [aim, setAim] = useState(null);
  const fields = useMemo(() => dateFields(source, view), [source, view.date, view.end]), shown = shownFields(source, view).filter((f) => ![fields.a?.id, fields.b?.id].includes(f.id)), tick = useMemo(() => tickOf(source), [source]), paint = colorField(source, view);
  const days = useMemo(() => (mode === 'week' ? weekOf(at, first) : monthGrid(at, first)).filter((d) => !opts.noWeekend || weekday(d) < 6), [mode, at, first, opts.noWeekend]);
  const { bars, loose } = useMemo(() => split(source, view, items, fields, days), [items, source, fields, days]);
  const cols = opts.noWeekend ? 5 : 7, side = size === 'wide' && !auto && !readonly && opts.side !== false;

  const move = (n) => setAt(mode === 'week' ? addDays(at, 7 * n) : addMonths(at.slice(0, 8) + '01', n)), jump = (d) => { setAt(d); setDay(d); };
  const add = readonly || !source.create ? null : (d) => { const made = create(valuesOn(source, view, d)); if (made) open(made); };
  useGrab(root, {
    disabled: readonly || !fields.canMove,
    pick(el, { x, y }) {
      const id = el.closest('[data-grab]')?.dataset.grab, item = id && source.item(id), span = item && spanOf(source, view, item, fields); if (!item || (span && item.recurrence)) return null;
      const edge = el.closest('[data-edge]')?.dataset.edge; return { item, span, edge, from: dayUnder(x, y), ids: selection.has(id) ? [...selection] : [id], label: edge ? null : nameOf(source, item), icon: 'calendar-days' };
    },
    move(g, x, y) { const to = dayUnder(x, y), next = to && target(g, to); setAim((o) => (o?.start === next?.start && o?.end === next?.end && o?.id === g.item.id ? o : next && { ...next, id: g.item.id })); },
    cancel: () => setAim(null),
    drop(g, x, y) { setAim(null); const to = dayUnder(x, y); if (to) drop(p, g, to); }
  });

  const ctx = { p, fields, shown, tick, paint, aim, add, today, cols, pick: setDay };
  return html`<div class=${cx('mv-cal', auto && 'is-auto', side && loose.length > 0 && 'has-side')} ref=${root}>
    <div class="mv-cal-l"><header class="mv-bar"><button type="button" class="mv-when" onClick=${async (e) => { const d = await pickDate(e.currentTarget, at, { clear: false, quick: false }); if (d) jump(d); }}>${mode === 'week' ? weekTitle(days) : html`<b>${+at.slice(0, 4)}</b> 年 <b>${+at.slice(5, 7)}</b> 月`}</button><${IconBtn} n="caret-left" size="s" label=${mode === 'week' ? '上一週' : '上個月'} onClick=${() => move(-1)} /><${IconBtn} n="caret-right" size="s" label=${mode === 'week' ? '下一週' : '下個月'} onClick=${() => move(1)} /><span class="sp" />${!days.includes(today) && html`<${Btn} kind="plain" size="s" onClick=${() => jump(today)}>今天</${Btn}>`}<${Seg} size="s" value=${mode} onChange=${(v) => patch({ opts: { ...opts, mode: v } }, viewState)} options=${[{ v: 'month', label: '月' }, { v: 'week', label: '週' }]} label="看多長" /></header>
      ${narrow ? (mode === 'week' ? html`<${Agenda} ctx=${ctx} days=${days} bars=${bars} />` : html`<${SmallMonth} ctx=${ctx} days=${days} month=${at.slice(0, 7)} day=${day} bars=${bars} />`) : mode === 'week' ? html`<${Week} ctx=${ctx} days=${days} bars=${bars} />` : html`<${Month} ctx=${ctx} days=${days} month=${at.slice(0, 7)} bars=${bars} auto=${auto} />`}
      ${!side && html`<${Undated} p=${p} items=${loose} fields=${shown} />`}</div>
    ${side && html`<${Undated} p=${p} items=${loose} fields=${shown} side onHide=${() => patch({ opts: { ...opts, side: false } }, viewState)} />`}</div>`;
}
const weekTitle = (days) => html`<b>${fmtShort(days[0])}</b> – <b>${fmtShort(days.at(-1))}</b>`;

/** 分成有日期和沒日期的；重複的日程在這段期間每一次都放上去 */
function split(source, view, items, fields, days) {
  const bars = [], loose = [], from = days[0], to = days.at(-1);
  for (const item of items) {
    const span = spanOf(source, view, item, fields); if (!span) { if (!source.done(item)) loose.push(item); continue; }
    if (!item.recurrence) { bars.push({ item, span, key: item.id }); continue; }
    for (const o of expandAll([item], { from, to, tz: item.timezone })) { const len = diffDays(span.start, span.end); bars.push({ item, span: { ...span, start: o.date, end: addDays(o.date, len) }, key: o.key, again: true }); }
  }
  return { bars, loose };
}
/** 拖到 day 的話會排在哪幾天 */
function target(g, day) {
  if (!g.span) return { start: day, end: day }; if (g.edge) return stretchSpan(g.span, g.edge, day);
  return g.from ? shiftSpan(g.span, diffDays(g.from, day)) : { start: day, end: day };
}
function drop(p, g, day) {
  const { source, view } = p, next = target(g, day); if (g.span && next.start === g.span.start && next.end === g.span.end) return;
  if (g.edge) { write(source, spanWrites(source, view, g.item, next), `${fmtShort(next.start)} 到 ${fmtShort(next.end)}`); return; }
  const days = g.span ? diffDays(g.span.start, next.start) : 0, list = g.ids.flatMap((id) => { const it = source.item(id); return !it ? [] : spanOf(source, view, it) ? moveWrites(source, view, it, days) : placeWrites(source, view, it, day); });
  write(source, list, `${g.ids.length > 1 ? g.ids.length + ' 筆' : ''}改到 ${fmtRelDay(next.start)}`);
}

// ---------- 月 ----------
const WeekHead = ({ days, cols }) => html`<div class="mv-cal-w" aria-hidden="true" style=${{ '--cols': cols }}>${days.slice(0, cols).map((d) => html`<span key=${d}>${'日一二三四五六日'[weekday(d)]}</span>`)}</div>`;
function Month({ ctx, days, month, bars, auto }) {
  const box = useRef(), h = useSize(box).h, weeks = chunk(days, ctx.cols), row = auto ? 118 : Math.max(92, (h || 600) / weeks.length), fit = Math.max(1, Math.floor((row - 36) / 24));
  return html`<${WeekHead} days=${days} cols=${ctx.cols} /><div class="mv-cal-m" ref=${box} role="grid" aria-label="月曆" style=${{ '--rows': weeks.length, '--cols': ctx.cols, '--rh': row + 'px' }} onKeyDown=${walk}>${weeks.map((w) => html`<${MonthWeek} key=${w[0]} ctx=${ctx} days=${w} month=${month} bars=${bars} fit=${fit} />`)}</div>`;
}
/** 方向鍵在日期之間走 */
function walk(e) {
  const day = e.target.dataset?.num, n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!day || !n || e.altKey) return;
  const next = e.currentTarget.querySelector(`[data-num="${addDays(day, n)}"]`); if (next) { e.preventDefault(); next.focus(); }
}
function MonthWeek({ ctx, days, month, bars, fit }) {
  const lay = weekLanes(bars, days), tight = lay.count > fit, show = tight ? fit - 1 : fit, { aim, today, add, p } = ctx;
  return html`<div class="mv-wk" role="row">${days.map((d, i) => { const hidden = tight ? lay.list.filter((b) => b.lane >= show && b.from <= i && b.to >= i).length : 0; return html`<div key=${d} role="gridcell" data-day=${d} class=${cx('mv-dc', d.slice(0, 7) !== month && 'is-off', d === today && 'is-today', weekday(d) > 5 && 'is-we', aim && aim.start <= d && aim.end >= d && 'is-aim')}>
      <button type="button" class="mv-dn" data-num=${d} aria-label=${`${fmtDate(d)}，${bars.filter((b) => covers(b, d)).length} 筆`} onClick=${(e) => dayList(e, ctx, d, bars)}><span>${+d.slice(8) === 1 ? `${+d.slice(5, 7)}月1日` : +d.slice(8)}</span></button>${add && html`<button type="button" class="mv-da" aria-label=${`在 ${fmtShort(d)} 新增`} onClick=${() => add(d)}><${Icon} n="plus" /></button>`}
      ${hidden > 0 && html`<button type="button" class="mv-dm" onClick=${(e) => dayList(e, ctx, d, bars)}>還有 ${hidden} 筆</button>`}</div>`; })}
    <div class="mv-wb">${lay.list.filter((b) => b.lane < show).map((b) => html`<${DayBar} key=${b.key} b=${b} ctx=${ctx} lift=${aim?.id === b.item.id} />`)}</div></div>`;
}
function DayBar({ b, ctx, lift }) {
  const { p, fields, paint, today } = ctx, { item, span } = b, tone = toneOf(p.source, paint, item), title = nameOf(p.source, item), done = p.source.done(item);
  return html`<button type="button" data-grab=${item.id} class=${cx('mv-b', tone.class, b.long ? 'is-long' : 'is-one', b.head && 'is-head', b.tail && 'is-tail', done && 'is-done', isLate(p.source, fields, item, span, today) && 'is-late', p.selection.has(item.id) && 'is-on', lift && 'is-lift')} style=${{ ...tone.style, gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.lane + 1 }} title=${title} onClick=${tapItem(p, item)} onContextMenu=${(e) => itemMenu(e, p, item, b.again ? NONE : dateMenu(e, p, item))} onKeyDown=${dateKeys(p, item)}>${!b.long && html`<i class="mv-dot" />`}${!b.long && span.time && html`<small>${span.time}</small>`}<span>${title}</span>${fields.canStretch && !p.readonly && !b.again && html`<${Edges} />`}</button>`;
}
/** 點日期：這一天的全部 */
function dayList(e, ctx, day, bars) {
  const ids = bars.filter((b) => covers(b, day)).map((b) => b.item.id);
  popover(e, ({ close }) => html`<${DayPanel} ctx=${ctx} day=${day} ids=${ids} close=${close} />`, { width: 320, cls: 'vw-pop is-panel' });
}
function DayPanel({ ctx, day, ids, close }) {
  const source = ctx.p.source.again?.() || ctx.p.source, p = { ...ctx.p, source, open: (o) => { close(); ctx.p.open(o); } }, list = [...new Set(ids)].map((id) => source.item(id)).filter(Boolean);
  return html`<div class="vw-panel"><header><h3>${fmtDate(day)}</h3>${ctx.add && html`<${IconBtn} n="plus" size="s" label="在這天新增" onClick=${() => { close(); ctx.add(day); }} />`}</header><div class="mv-irs">${list.map((o) => html`<${ItemRow} key=${o.id} p=${p} item=${o} fields=${ctx.shown.slice(0, 2)} tick=${ctx.tick} tone=${toneOf(source, ctx.paint, o)} />`)}</div>${!list.length && html`<p class="vw-hint">這天沒有安排。</p>`}</div>`;
}

// ---------- 週 ----------
function Week({ ctx, days, bars }) {
  const { p, aim, today, add, shown, paint, fields } = ctx, lay = weekLanes(bars.filter((b) => b.span.end > b.span.start), days), ones = bars.filter((b) => b.span.end === b.span.start).sort((a, b) => (a.span.time || '').localeCompare(b.span.time || ''));
  return html`<div class="mv-w7" style=${{ '--cols': ctx.cols }}><div class="mv-w7-h">${days.map((d) => html`<div key=${d} class=${cx(d === today && 'is-today')}><small>${'日一二三四五六日'[weekday(d)]}</small><b>${+d.slice(8)}</b></div>`)}</div>
    ${lay.count > 0 && html`<div class="mv-wb">${lay.list.map((b) => html`<${DayBar} key=${b.key} b=${b} ctx=${ctx} lift=${aim?.id === b.item.id} />`)}</div>`}
    <div class="mv-w7-c">${days.map((d) => html`<div key=${d} data-day=${d} class=${cx('mv-w7-d', aim && aim.start <= d && aim.end >= d && 'is-aim')}>${ones.filter((b) => b.span.start === d).map(({ item, span, key }) => { const tone = toneOf(p.source, paint, item); return html`<button type="button" key=${key} data-grab=${item.id} class=${cx('mv-wc', tone.class, p.source.done(item) && 'is-done', isLate(p.source, fields, item, span, today) && 'is-late', p.selection.has(item.id) && 'is-on', aim?.id === item.id && 'is-lift')} style=${tone.style} onClick=${tapItem(p, item)} onContextMenu=${(e) => itemMenu(e, p, item, dateMenu(e, p, item))} onKeyDown=${dateKeys(p, item)}>${span.time && html`<small>${span.time}</small>`}<b>${nameOf(p.source, item)}</b><span class="mv-ir-m"><${Meta} source=${p.source} item=${item} fields=${shown.slice(0, 3)} /></span></button>`; })}${add && html`<button type="button" class="mv-w7-a" aria-label=${`在 ${fmtShort(d)} 新增`} onClick=${() => add(d)}><${Icon} n="plus" /></button>`}</div>`)}</div></div>`;
}

// ---------- 手機 ----------
const DayRows = ({ ctx, day, bars }) => { const list = bars.filter((b) => covers(b, day)); return html`${list.map(({ item, span, key, again }) => html`<${ItemRow} key=${key} p=${ctx.p} item=${item} tick=${ctx.tick} tone=${toneOf(ctx.p.source, ctx.paint, item)} sub=${span.end > span.start ? html`<span class="vw-meta">${fmtShort(span.start)} – ${fmtShort(span.end)}</span>` : span.time && html`<span class="vw-meta">${span.time}</span>`} fields=${ctx.shown.slice(0, 2)} extra=${(e) => (again ? NONE : dateMenu(e, ctx.p, item))} />`)}`; };
function SmallMonth({ ctx, days, month, day, bars }) {
  const { today, p, paint, add } = ctx, here = bars.filter((b) => covers(b, day)).length;
  return html`<${WeekHead} days=${days} cols=${ctx.cols} /><div class="mv-sm" style=${{ '--cols': ctx.cols }} role="grid" aria-label="月曆" onKeyDown=${walk}>${days.map((d) => { const list = bars.filter((b) => covers(b, d)); return html`<button type="button" key=${d} data-day=${d} data-num=${d} aria-label=${`${fmtDate(d)}，${list.length} 筆`} aria-pressed=${d === day} class=${cx(d.slice(0, 7) !== month && 'is-off', d === today && 'is-today', d === day && 'is-on')} onClick=${() => ctx.pick(d)}><b>${+d.slice(8)}</b><span>${list.slice(0, 3).map((b) => { const t = toneOf(p.source, paint, b.item); return html`<i key=${b.key} class=${cx(t.class, p.source.done(b.item) && 'is-done')} style=${t.style} />`; })}</span></button>`; })}</div>
    <section class="mv-sd"><header><h3>${fmtDate(day)}</h3>${add && html`<${Btn} kind="plain" size="s" icon="plus" onClick=${() => add(day)}>新增</${Btn}>`}</header>${here ? html`<div class="mv-irs"><${DayRows} ctx=${ctx} day=${day} bars=${bars} /></div>` : html`<p class="vw-hint">這天沒有安排。</p>`}</section>`;
}
function Agenda({ ctx, days, bars }) {
  return html`<div class="mv-ag">${days.map((d) => { const n = bars.filter((b) => covers(b, d)).length; return html`<section key=${d} class=${cx(d === ctx.today && 'is-today')}><header><b>${+d.slice(8)}</b><small>週${'日一二三四五六日'[weekday(d)]}</small><span class="sp" />${ctx.add && html`<${IconBtn} n="plus" size="s" label=${`在 ${fmtShort(d)} 新增`} onClick=${() => ctx.add(d)} />`}</header>${n > 0 && html`<div class="mv-irs"><${DayRows} ctx=${ctx} day=${d} bars=${bars} /></div>`}</section>`; })}</div>`;
}
