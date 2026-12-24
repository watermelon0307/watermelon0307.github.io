// 把月曆畫成圖：列印和「存成圖片」用同一張，看到的就是印出來的。
import { today, addDays, monthGrid, startOfWeek, startOfMonth, endOfMonth, daysOf } from '../../../core/time.mjs';
import { settings } from '../../../core/settings.mjs';
import { isHidden, BUSY_TITLE } from '../../../cal/share.mjs';
import { itemsIn, dayNote, dayWords } from '../layers.mjs';
import { monthOf, shiftMonth } from '../mini.mjs';
import { weekLayout } from './lay.mjs';
import { oneCell } from './month.mjs';
import { groupDays } from './agenda.mjs';
import { hhmm, md, weekName } from './parts.mjs';
import { P, M, BRAND, paper, write, line, dot, title, weekRow, bar } from './paint-kit.mjs';
import { yearGrid, yearRows } from './paint-year.mjs';

const noteColor = (n) => (n.kind === 'red' ? P.red : n.kind === 'term' ? P.term : P.faint), sayMonth = (m) => `${+m.slice(0, 4)}年${+m.slice(5, 7)}月`;

// 要給別人看的那一種：「只有我」「指定的人」的只畫「忙碌」，和匯出行事曆同一份規則
const cover = (i) => (i.occ && isHidden(i.occ, { many: true }) ? { ...i, title: BUSY_TITLE, icon: null, cls: 'c-other', own: null } : i);
const coveredIn = (from, to) => itemsIn(from, to).map(cover);

// ---------- 月、一季：好幾週的格子 ----------
/** 一格的日期與節日。month 有給時，不是這個月的淡一點；沒給就是連著好幾個月，偶數月上底色 */
function dayCell(g, d, { x, y, cw, rh, head, small, month }) {
  const off = month && monthOf(d) !== month, odd = !month && +d.slice(5, 7) % 2 === 0, one = !month && +d.slice(8) === 1, size = small ? 24 : 32, n = dayNote(d);
  if (off || odd) { g.fillStyle = P.off; g.fillRect(x, y, cw, rh); } g.globalAlpha = off ? 0.45 : 1; if (d === today()) dot(g, x + 14 + size * 0.68, y + head / 2 + 2, size * 0.76, P.accent);
  write(g, one ? `${+d.slice(5, 7)}月` : String(+d.slice(8)), x + 14 + size * 0.68, y + head / 2 + 3, 0, { size, weight: 600, align: one ? 'left' : 'center' });
  if (n && cw > 150) write(g, n.text, x + cw - 12, y + head / 2 + 3, cw - 80, { size: small ? 20 : 24, color: noteColor(n), align: 'right' }); g.globalAlpha = 1;
}
function weeks(g, { days, items, x, y, w, h, month, first, small }) {
  const rows = days.length / 7, cw = w / 7, rh = h / rows, head = small ? 38 : 52, lane = small ? 32 : 40, list = oneCell(items(days[0], days.at(-1))), fit = Math.max(1, Math.floor((rh - head - 6) / lane));
  weekRow(g, first, (k) => [x + cw * k + cw / 2, y - 26], { prefix: '週' });
  for (let r = 0; r < rows; r++) {
    const wk = days.slice(r * 7, r * 7 + 7), top = y + rh * r, { bars, more } = weekLayout(wk, list.filter((i) => i.to >= wk[0] && i.from <= wk[6]), fit); wk.forEach((d, c) => dayCell(g, d, { x: x + cw * c, y: top, cw, rh, head, small, month }));
    for (const b of bars) bar(g, b.item, x + cw * b.col + (b.left ? 0 : 6), top + head + lane * b.lane, cw * b.span - (b.left ? 0 : 6) - (b.right ? 0 : 6), lane - 5, b);
    more.forEach((n, c) => n && write(g, `還有 ${n} 件`, x + cw * c + 14, top + head + lane * (fit - 1) + lane / 2, cw - 20, { size: small ? 20 : 24, color: P.soft }));
  }
  for (let r = 0; r <= rows; r++) line(g, x, y + rh * r, x + w, y + rh * r, r % rows ? P.hair : P.line); for (let c = 0; c <= 7; c++) line(g, x + cw * c, y, x + cw * c, y + h, c % 7 ? P.hair : P.line);
  if (!month) borders(g, days, { x, y, cw, rh });
}
/** 連著好幾個月時，兩個月之間畫粗線 */
function borders(g, days, { x, y, cw, rh }) {
  days.forEach((d, i) => {
    const c = i % 7, r = Math.floor(i / 7), x0 = x + cw * c, y0 = y + rh * r;
    if (r && monthOf(days[i - 7]) !== monthOf(d)) line(g, x0, y0, x0 + cw, y0, P.soft, 4); if (c && monthOf(days[i - 1]) !== monthOf(d)) line(g, x0, y0, x0, y0 + rh, P.soft, 4);
  });
}
const area = (w, h) => ({ x: M, y: M + 150, w: w - M * 2, h: h - M * 2 - 150 });
function month({ g, w, h, items }, date, first) { const m = monthOf(date); title(g, sayMonth(m), BRAND, w); weeks(g, { days: monthGrid(m + '-01', first), items, month: m, first, ...area(w, h) }); }
function season({ g, w, h, items }, date, first) {
  const a = startOfMonth(date), b = endOfMonth(shiftMonth(monthOf(date), 2) + '-01'), days = daysOf(startOfWeek(a, first), addDays(startOfWeek(b, first), 6));
  title(g, `${sayMonth(a)} – ${a.slice(0, 4) === b.slice(0, 4) ? `${+b.slice(5, 7)}月` : sayMonth(b)}`, BRAND, w); weeks(g, { days, items, first, small: true, ...area(w, h) });
}

// ---------- 週：橫的七欄，直的七列 ----------
function weekDay(g, d, list, { x, t, cw, ch, tall }) {
  const n = dayNote(d); if (d === today()) { g.fillStyle = P.today; g.fillRect(x, t, cw, ch); } line(g, x, t, x + cw, t, P.line); if (!tall && x > M) line(g, x, t, x, t + ch, P.hair);
  write(g, String(+d.slice(8)), x + 16, t + 44, 0, { size: 44, weight: 700 }); write(g, weekName(d), x + 76, t + 46, 0, { size: 26, color: P.soft });
  if (n) write(g, n.text, tall ? x + 16 : x + cw - 12, tall ? t + 88 : t + 46, cw - 160, { size: 24, color: n.kind === 'red' ? P.red : P.faint, align: tall ? 'left' : 'right' });
  const x0 = tall ? x + 190 : x + 10, w0 = tall ? cw - 200 : cw - 20, top = tall ? t + 18 : t + 84, cols = tall ? 2 : 1, fit = Math.max(1, Math.floor((ch - (top - t) - 10) / 46)) * cols, at = (q) => [x0 + (q % cols) * (w0 / cols), top + Math.floor(q / cols) * 46];
  list.slice(0, list.length > fit ? fit - 1 : fit).forEach((i, q) => bar(g, i, ...at(q), w0 / cols - 10, 40)); if (list.length > fit) { const [px, py] = at(fit - 1); write(g, `還有 ${list.length - fit + 1} 件`, px + 12, py + 20, 0, { size: 24, color: P.soft }); }
}
function week({ g, w, h, items }, date, first) {
  const a = startOfWeek(date, first), days = daysOf(a, addDays(a, 6)), list = oneCell(items(a, days[6])), tall = h > w, y = M + 120, cw = tall ? w - M * 2 : (w - M * 2) / 7, ch = tall ? (h - y - M) / 7 : h - y - M; title(g, `${md(a)} – ${md(days[6])}`, `${+a.slice(0, 4)} 年`, w);
  days.forEach((d, k) => weekDay(g, d, list.filter((i) => i.from <= d && i.to >= d), { x: tall ? M : M + cw * k, t: tall ? y + ch * k : y, cw, ch, tall }));
}

// ---------- 清單：可能不只一頁 ----------
function lists(date, landscape, items) {
  const m = monthOf(date), a = m + '-01', groups = groupDays(items(a, endOfMonth(a)).filter((i) => i.type !== 'habit'), a), pages = [], cols = landscape ? 2 : 1, top = M + 140; let p = null, col = 0, y = 0;
  const next = () => { y = top; if (p && col < cols - 1) { col++; return; } p = paper(landscape); pages.push(p); col = 0; title(p.g, sayMonth(m), pages.length > 1 ? `第 ${pages.length} 頁` : BRAND, p.w); }; next();
  for (const [d, list] of groups) list.forEach((i, k) => {
    if (y + 60 > p.h - M) next(); const { g } = p, cw = (p.w - M * 2 - (cols - 1) * 60) / cols, x = M + col * (cw + 60);
    if (!k) { line(g, x, y, x + cw, y, P.hair); write(g, `${+d.slice(8)}`, x + 6, y + 32, 0, { size: 34, weight: 700 }); write(g, weekName(d), x + 62, y + 34, 0, { size: 24, color: P.soft }); write(g, dayWords(d), x + cw, y + 34, cw * 0.4, { size: 20, color: P.faint, align: 'right' }); }
    write(g, i.wide ? '整天' : i.s == null ? '' : hhmm(i.s), x + 230, y + 32, 0, { size: 26, color: P.soft, align: 'right' }); bar(g, { ...i, wide: false, s: null }, x + 250, y + 10, cw * (k ? 1 : 0.72) - 250, 44); y += 56;
  });
  if (!groups.length) write(p.g, '這個月沒有安排。', M, y + 40, 0, { size: 30, color: P.soft }); return pages.map((x) => x.c);
}

const PAGES = { month, season, week, year: yearRows, 'year-grid': yearGrid };
const NEXT = {
  month: (d, n) => shiftMonth(monthOf(d), n) + '-01', season: (d, n) => shiftMonth(monthOf(d), n * 3) + '-01', week: (d, n) => addDays(d, n * 7), year: (d, n) => `${+d.slice(0, 4) + n}-01-01`
};
export const TYPES = [{ v: 'month', label: '月' }, { v: 'week', label: '週' }, { v: 'list', label: '清單' }, { v: 'season', label: '一季' }, { v: 'year', label: '全年' }];
/** 畫一種版面，回傳一張或好幾張 canvas。grid：全年畫成十二個小月曆；others：要給別人看的，「只有我」的只寫「忙碌」 */
export function paint(type, date, { landscape = true, count = 1, grid, others = false } = {}) {
  const items = others ? coveredIn : itemsIn; if (type === 'list') return lists(date, landscape, items); const first = settings.peek('week.first', 1), draw = PAGES[type === 'year' && grid ? 'year-grid' : type];
  return Array.from({ length: count }, (_, n) => { const p = paper(landscape); draw({ ...p, items }, n ? NEXT[type](date, n) : date, first); return p.c; });
}
