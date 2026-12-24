// 日曆牆：一週一列，往前往後都沒有盡頭，月份用粗一點的線分開。縮放決定一個畫面看得到多久；「全年」是一年一頁（wall-year.mjs）。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, addDays, daysOf, diffDays, startOfWeek, weekday, fmtDate } from '../../../core/time.mjs';
import { useSize, Seg, cx, loadCSS } from '../../../core/ui.mjs';
import { WeekHead, monthOf, landing } from '../mini.mjs';
import { weekLayout, clamp } from './lay.mjs';
import { Chip, DayNote } from './parts.mjs';
import { RoadHint } from './road-hint.mjs';
import { useDateGrab, dayPop, oneCell, cellKeys } from './month.mjs';
import { YearWall } from './wall-year.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
export const WALL_ZOOMS = [{ v: 'month', label: '一個月', weeks: 5.6 }, { v: 'two', label: '兩個月', weeks: 9.6 }, { v: 'season', label: '一季', weeks: 14 }, { v: 'year', label: '全年' }];
export const wallZoom = () => settings.get('cal.wallZoom', 'two');
export const WallZoom = ({ block }) => html`<${Seg} size="s" block=${block} label="一個畫面看多久" value=${wallZoom()} options=${WALL_ZOOMS.map(({ v, label }) => ({ v, label }))} onChange=${(v) => settings.set('cal.wallZoom', v)} />`;
const BLOCK = 8;                                                                    // 一次拿八週的資料，捲動時不用每一列都重算

/** 一格。兩個月交界的地方畫粗線，偶數月淡淡上色，捲得快也分得出月份 */
function Cell({ ctx, d, col, gut, notes, aim }) {
  const one = d.slice(8) === '01';
  const tone = cx('cv-cell', +d.slice(5, 7) % 2 === 0 && 'is-even', monthOf(addDays(d, -7)) !== monthOf(d) && 'm-top', col > 0 && one && 'm-left', d === today() && 'is-today', d === ctx.date && 'is-on', weekday(d) > 5 && 'is-we', aim && 'is-aim');
  return html`<div class=${tone} data-date=${d} role="gridcell" aria-label=${fmtDate(d)} tabindex=${d === ctx.date ? 0 : -1} onKeyDown=${cellKeys(ctx, d)}
    onClick=${(e) => { ctx.go(d); dayPop(e.currentTarget, ctx, d); }} onDblClick=${(e) => ctx.canAdd && ctx.add({ date: d }, e.currentTarget)}>
    <b>${one && !gut ? `${+d.slice(5, 7)}月` : +d.slice(8)}</b>${notes && html`<${DayNote} date=${d} />`}</div>`;
}
/** 左邊的月份：寫在有一號的那一週 */
function Gutter({ days }) {
  const first = days.find((d) => d.slice(8) === '01');
  return html`<div class="cv-w-m">${first && html`<b>${+first.slice(5, 7)}月</b>${first.slice(5, 7) === '01' && html`<small>${first.slice(0, 4)}</small>`}`}</div>`;
}
function Row({ ctx, days, list, rh, dense, gut, draft, notes }) {
  const head = dense ? 22 : 30, lane = dense ? 19 : 24, fit = Math.max(1, Math.floor((rh - head - 2) / lane));
  const { bars, more } = weekLayout(days, list.filter((i) => i.to >= days[0] && i.from <= days[6]), fit), aim = (d) => draft && draft.mode !== 'edge' && d >= draft.from && d <= draft.to;
  return html`<div class="cv-w-r" style=${{ height: rh + 'px' }}>${gut > 0 && html`<${Gutter} days=${days} />`}<div class="cv-wk" role="row">
    ${days.map((d, c) => html`<${Cell} key=${d} ctx=${ctx} d=${d} col=${c} gut=${gut} notes=${notes} aim=${aim(d)} />`)}
    <div class="cv-wk-l" style=${{ top: head + 'px', gridAutoRows: lane + 'px' }}>
      ${bars.map((b) => html`<${Chip} key=${b.item.key} item=${b.item} left=${b.left} right=${b.right} class=${cx(draft?.mode === 'move' && draft.key === b.item.key && 'is-hole')} style=${{ gridColumn: `${b.col + 1} / span ${b.span}`, gridRow: b.lane + 1 }} />`)}
      ${more.map((n, c) => n > 0 && html`<button type="button" class="cv-more" key=${'m' + c} style=${{ gridColumn: c + 1, gridRow: fit }} onClick=${(e) => { e.stopPropagation(); dayPop(e.currentTarget, ctx, days[c]); }}>${dense && fit > 1 ? `+${n}` : `${fit > 1 ? '還有 ' : ''}${n} 件`}</button>`)}</div></div></div>`;
}

export function WallView({ ctx }) {
  const bar = !ctx.bare && html`<div class="cv-bar1"><${WallZoom} /></div>`;
  return wallZoom() === 'year' ? html`<${YearWall} ctx=${ctx} bar=${bar} />` : html`<${Endless} ctx=${ctx} bar=${bar} />`;
}
function Endless({ ctx, bar }) {
  const box = useRef(), inner = useRef(), { w, h } = useSize(box), zoom = WALL_ZOOMS.find((z) => z.v === wallZoom()) || WALL_ZOOMS[1], narrow = ctx.size === 'narrow', gut = narrow ? 0 : 72;
  const base = startOfWeek('1900-01-10', ctx.first), total = Math.floor(diffDays(base, '2100-12-31') / 7) + 1, rh = Math.max(narrow ? 62 : 44, Math.floor((h || 640) / (narrow ? zoom.weeks * 0.86 : zoom.weeks))), dense = rh < 84;
  const rowOf = (d) => clamp(Math.floor(diffDays(base, d) / 7), 0, total - 1), at = (i) => addDays(base, i * 7), [top, setTop] = useState(null), mine = useRef(null), timer = useRef(0), keep = useRef({});
  // 換月份、換縮放：那個月的第一週對齊上緣。自己捲過去的就不要再跳
  useLayoutEffect(() => {
    if (!h) return; const m = monthOf(ctx.date), k = keep.current; if (mine.current === m && k.rh === rh) return;
    const y = rowOf(m + '-01') * rh; k.rh = rh; mine.current = m; box.current.scrollTop = y; setTop(Math.floor(y / rh));
  }, [ctx.date, rh, h > 0]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onScroll = (e) => {
    const y = e.currentTarget.scrollTop, i = Math.floor(y / rh); if (i !== top) setTop(i);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { const m = monthOf(addDays(at(Math.round((y + h * 0.3) / rh)), 3)); if (m !== monthOf(ctx.date)) { mine.current = m; ctx.go(landing(m)); } }, 220);
  };
  const a = clamp((top ?? 0) - 3, 0, total), z = clamp((top ?? 0) + Math.ceil((h || 640) / rh) + 3, 0, total), from = at(Math.floor(a / BLOCK) * BLOCK), to = addDays(at(Math.ceil(z / BLOCK) * BLOCK), 6);
  const list = top == null ? [] : ctx.items(from, to), one = oneCell(list), notes = (w - gut) / 7 > (dense ? 104 : 88);
  const dateAt = (x, y) => { const r = inner.current.getBoundingClientRect(); return addDays(at(clamp(Math.floor((y - r.top) / rh), 0, total - 1)), clamp(Math.floor((x - r.left - gut) / ((r.width - gut) / 7)), 0, 6)); };
  const draft = useDateGrab(inner, { ctx, dateAt, find: (key) => list.find((i) => i.key === key), cellOf: (d) => inner.current?.querySelector(`.cv-cell[data-date="${d}"]`) });
  const shown = draft?.mode === 'edge' ? one.map((i) => (i.key === draft.key ? { ...i, from: draft.from, to: draft.to } : i)) : one, rows = top == null ? [] : Array.from({ length: z - a }, (_, k) => a + k);
  return html`<div class=${cx('cv-w', dense && 'is-dense', ctx.bare && 'is-bare')} data-cal>${bar}<div style=${{ paddingLeft: gut + 'px' }}><${WeekHead} first=${ctx.first} long=${!narrow} /></div>
    <div class="cv-w-b" ref=${box} onScroll=${onScroll}><div ref=${inner} class="cv-w-i" style=${{ height: total * rh + 'px' }}>${rows.map((i) => html`<div key=${i} class="cv-w-p" style=${{ transform: `translateY(${i * rh}px)` }}>
      <${Row} ctx=${ctx} days=${daysOf(at(i), addDays(at(i), 6))} list=${shown} rh=${rh} dense=${dense} gut=${gut} draft=${draft} notes=${notes} /></div>`)}</div></div><${RoadHint} item=${draft?.item} days=${draft?.days} /></div>`;
}
