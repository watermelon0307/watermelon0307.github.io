// 日曆牆的「全年」：一年一頁。寬的畫面一列一個月、星期對齊；手機一欄一個月、往下是日期。
// 整天和跨日的畫成長條，有時刻的只留小點，才看得出一年的輪廓；點日期看那天有什麼。
import { html, useRef, useMemo } from '../../../core/lib.mjs';
import { today, addDays, addMonths, daysOf, endOfMonth, weekday, fmtDate } from '../../../core/time.mjs';
import { useSize, cx } from '../../../core/ui.mjs';
import { WEEK_ZH, weekHead, monthOf, Dots } from '../mini.mjs';
import { dayNote } from '../layers.mjs';
import { useSwipe, Track } from '../drag.mjs';
import { weekLayout, clamp } from './lay.mjs';
import { byDay, Chip } from './parts.mjs';
import { useDateGrab, dayPop } from './month.mjs';

const COLS = 37, GUT = 56, HEAD = 26, LANE = 18;                                    // 31 天的月份從一週的最後一天開始時，要 37 欄
const monthsOf = (y) => Array.from({ length: 12 }, (_, k) => `${y}-${String(k + 1).padStart(2, '0')}`);
const daysIn = (m) => daysOf(m + '-01', endOfMonth(m + '-01'));
const big = (i) => i.wide && i.type !== 'habit';

/** 每一格共用的：顏色、點開、鍵盤。cross：上下鍵是換月份，不是換日期 */
function cellProps(ctx, d, list, { cross, more }) {
  const keys = (e) => {
    if (e.target !== e.currentTarget) return; const day = { ArrowLeft: -1, ArrowRight: 1 }, month = { ArrowUp: -1, ArrowDown: 1 }, [a, b] = cross ? [day, month] : [month, day];
    if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.click(); return; } const n = { ...day, ...month }[e.key]; if (!n) return;
    const root = e.currentTarget.closest('[data-cal]'), next = a[e.key] ? addDays(d, n) : b[e.key] ? addMonths(d, n) : d; e.preventDefault(); e.stopPropagation(); ctx.go(next);
    requestAnimationFrame(() => requestAnimationFrame(() => root.querySelector(`.is-cur [data-date="${next}"]`)?.focus()));
  };
  const n = list.filter((i) => i.type !== 'habit').length;
  return {
    'data-date': d, 'aria-label': `${fmtDate(d)}${n ? `，${n} 件` : ''}`, tabindex: d === ctx.date ? 0 : -1, onKeyDown: keys, onClick: (e) => { ctx.go(d); dayPop(e.currentTarget, ctx, d); },
    class: cx(d === today() && 'is-today', d === ctx.date && 'is-on', weekday(d) > 5 && 'is-we', dayNote(d)?.kind === 'red' && 'is-red', more)
  };
}

// ---------- 寬的：一列一個月 ----------
/** 名稱可以寫幾格寬。只佔一兩天的寫不下，右邊空著就借過去寫，最多五格 */
function reachOf(bar, bars, last) {
  const next = bars.filter((b) => b.lane === bar.lane && b.col > bar.col).map((b) => b.col);
  return Math.max(bar.span, Math.min(5, Math.min(last, ...next) - bar.col));
}
function MonthRow({ ctx, m, list, map, lanes, cw, draft }) {
  const days = daysIn(m), lead = (weekday(days[0]) - ctx.first + 7) % 7, { bars, more } = weekLayout(days, list.filter((i) => big(i) && i.from <= days.at(-1) && i.to >= days[0]), lanes);
  const aim = (d) => draft && draft.mode !== 'edge' && d >= draft.from && d <= draft.to;
  return html`<div class=${cx('cv-yw-r', m === monthOf(today()) && 'is-now')}><button type="button" class="cv-yw-m" onClick=${() => ctx.open('month', m === monthOf(today()) ? today() : m + '-01')}>${+m.slice(5)}月</button><div class="cv-yw-d" role="row">
    ${days.map((d, k) => html`<div key=${d} role="gridcell" style=${k ? undefined : { gridColumnStart: lead + 1 }} ...${cellProps(ctx, d, map.get(d), { cross: true, more: cx('cv-cell', aim(d) && 'is-aim') })} onDblClick=${(e) => ctx.canAdd && ctx.add({ date: d }, e.currentTarget)}><b>${k + 1}</b><${Dots} list=${map.get(d).filter((i) => !big(i))} /></div>`)}
    <div class="cv-wk-l">${bars.map((b) => html`<${Chip} key=${b.item.key} item=${b.item} left=${b.left} right=${b.right} class=${cx(draft?.mode === 'move' && draft.key === b.item.key && 'is-hole')} style=${{ '--room': reachOf(b, bars, COLS - lead) * cw + 'px', gridColumn: `${lead + b.col + 1} / span ${b.span}`, gridRow: b.lane + 1 }} />`)}
      ${more.map((n, c) => n > 0 && html`<button type="button" class="cv-more" key=${'m' + c} style=${{ gridColumn: lead + c + 1, gridRow: lanes }} aria-label=${`還有 ${n} 件`} onClick=${(e) => { e.stopPropagation(); dayPop(e.currentTarget, ctx, days[c]); }}>+${n}</button>`)}</div></div></div>`;
}
const Heads = ({ first }) => html`<div class="cv-yw-h" aria-hidden="true">${Array.from({ length: COLS }, (_, k) => weekHead(first)[k % 7]).map((w, k) => html`<span key=${k} class=${cx(w > 5 && 'is-we')}>${WEEK_ZH[w]}</span>`)}</div>`;

// ---------- 手機：一欄一個月 ----------
function MonthStrip({ ctx, m, map }) {
  const mark = (i, d) => html`<i key=${i.key} class=${cx(i.cls, d === i.from && 'is-a', d === i.to && 'is-z')} style=${i.own ? { '--own': i.own } : undefined} />`;
  return html`<div class=${cx('cv-yt-m', m === monthOf(today()) && 'is-now')}><button type="button" class="cv-yt-h" onClick=${() => ctx.open('month', m === monthOf(today()) ? today() : m + '-01')} aria-label=${`${+m.slice(5)}月，看這個月`}>${+m.slice(5)}月</button>
    ${daysIn(m).map((d) => { const list = map.get(d); return html`<button type="button" key=${d} ...${cellProps(ctx, d, list, {})}>${list.filter(big).slice(0, 2).map((i) => mark(i, d))}<${Dots} list=${list.filter((i) => !big(i))} /></button>`; })}</div>`;
}

export function YearWall({ ctx, bar }) {
  const box = useRef(), { w, h } = useSize(box), y = +ctx.date.slice(0, 4), tall = w < 760, cw = (w - GUT) / COLS, rh = Math.max(46, Math.floor(h / 12)), lanes = clamp(Math.floor((rh - HEAD) / LANE), 1, 5);
  const flip = (n) => ctx.go(addMonths(ctx.date, 12 * n)), itemsOf = (year) => ctx.items(`${year}-01-01`, `${year}-12-31`), cur = () => box.current?.querySelector('.cv-tr-p.is-cur');
  useSwipe(box, String(y), { prev: String(y - 1), next: String(y + 1), go: flip });
  const dateAt = (px, py) => document.elementsFromPoint(px, py).find((el) => el.dataset?.date && box.current.contains(el))?.dataset.date || null;
  const draft = useDateGrab(box, { ctx, dateAt, find: (key) => itemsOf(y).find((i) => i.key === key), cellOf: (d) => cur()?.querySelector(`[data-date="${d}"]`), turn: flip });
  const page = (key, on) => html`<${YearPage} ctx=${ctx} y=${key} list=${itemsOf(key)} tall=${tall} size=${{ rh, lanes, cw, h }} draft=${on ? draft : null} />`;
  return html`<div class=${cx('cv-w cv-yw is-dense', ctx.bare && 'is-bare')} data-cal role="grid" aria-label=${`${y} 年`}>${bar}${!tall && html`<${Heads} first=${ctx.first} />`}
    <div class="cv-yw-b" ref=${box}>${h > 0 && html`<${Track} keys=${[y - 1, y, y + 1].map(String)} render=${page} />`}</div></div>`;
}
function YearPage({ ctx, y, list, tall, size, draft }) {
  const map = useMemo(() => byDay(list, daysOf(`${y}-01-01`, `${y}-12-31`)), [list, y]), shown = draft?.mode === 'edge' ? list.map((i) => (i.key === draft.key ? { ...i, from: draft.from, to: draft.to } : i)) : list;
  if (tall) return html`<div class="cv-yt" style=${{ '--rh': Math.max(18, Math.floor((size.h - 30) / 31)) + 'px' }}><div class="cv-yt-n" aria-hidden="true">${Array.from({ length: 31 }, (_, k) => html`<small key=${k}>${k + 1}</small>`)}</div>${monthsOf(y).map((m) => html`<${MonthStrip} key=${m} ctx=${ctx} m=${m} map=${map} />`)}</div>`;
  return html`<div class="cv-yw-y" style=${{ '--rh': size.rh + 'px' }}>${monthsOf(y).map((m) => html`<${MonthRow} key=${m} ctx=${ctx} m=${m} list=${shown} map=${map} lanes=${size.lanes} cw=${size.cw} draft=${draft} />`)}</div>`;
}
