// 一年畫成一頁。grid 是十二個小月曆（看忙不忙）；rows 是掛在牆上的年曆：橫的一列一個月，直的一欄一個月，整天和跨日的事寫得出名稱。
import { today, monthGrid, startOfMonth, endOfMonth, weekday, daysOf } from '../../../core/time.mjs';
import { dayNote } from '../layers.mjs';
import { WEEK_ZH, monthOf } from '../mini.mjs';
import { weekLayout, busyByDay, busyLevel, reachOf } from './lay.mjs';
import { byDay } from './parts.mjs';
import { P, M, BRAND, mix, toneOf, strongOf, font, write, box, line, dot, title, weekRow, bar } from './paint-kit.mjs';

const COLS = 37, big = (i) => i.wide && i.type !== 'habit', isRed = (d) => dayNote(d)?.kind === 'red';
const monthsOf = (y) => Array.from({ length: 12 }, (_, k) => `${y}-${String(k + 1).padStart(2, '0')}`), daysIn = (m) => daysOf(startOfMonth(m + '-01'), endOfMonth(m + '-01'));
/** 那天有時刻的事，一種顏色一點 */
const colors = (list) => [...new Set(list.filter((i) => !big(i) && i.type !== 'habit').map((i) => toneOf(i)[1]))].slice(0, 4);
function yearOf(date, itemsIn) { const y = date.slice(0, 4), days = daysOf(`${y}-01-01`, `${y}-12-31`), list = itemsIn(days[0], days.at(-1)); return { y, days, list }; }

export function yearGrid({ g, w, h, items }, date, first) {
  const { y, days, list } = yearOf(date, items), busy = busyByDay(list, days), cols = w > h ? 4 : 3, cw = (w - M * 2) / cols, ch = (h - M * 2 - 120) / (12 / cols); title(g, `${+y}年`, BRAND, w);
  monthsOf(y).forEach((m, k) => {
    const x = M + (k % cols) * cw, t = M + 130 + Math.floor(k / cols) * ch, s = Math.min((cw - 40) / 7, (ch - 110) / 6);
    write(g, `${k + 1}月`, x + 6, t + 24, 0, { size: 34, weight: 700 }); weekRow(g, first, (c) => [x + s * (c + 0.5), t + 72], { size: 22, plain: true });
    monthGrid(m + '-01', first).forEach((d, i) => {
      if (monthOf(d) !== m) return; const cx = x + s * (i % 7), cy = t + 94 + s * Math.floor(i / 7), l = busyLevel(busy.get(d)); if (l) box(g, cx + 3, cy + 3, s - 6, s - 6, 8, mix(P.accent, l * 0.25));
      write(g, String(+d.slice(8)), cx + s / 2, cy + s / 2 + 1, 0, { size: Math.min(26, s * 0.42), color: isRed(d) ? P.red : weekday(d) > 5 ? P.soft : P.ink, align: 'center' });
    });
  });
}

/** 掛在牆上的年曆 */
export function yearRows(page, date, first) { const year = yearOf(date, page.items), map = byDay(year.list, year.days); title(page.g, `${+year.y}年`, BRAND, page.w); (page.w > page.h ? across : down)(page, year, map, first); }

// 橫的：一列一個月，星期對齊
function across({ g, w, h }, { y, list }, map, first) {
  const x0 = M + 90, top = M + 160, cw = (w - M - x0) / COLS, rh = (h - M - top) / 12, head = 54, lane = 30, lanes = Math.max(1, Math.floor((rh - head) / lane));
  for (let k = 0; k < COLS; k += 7) weekRow(g, first, (c) => (k + c < COLS ? [x0 + cw * (k + c + 0.5), top - 24] : [-99, -99]), { size: 20 });
  monthsOf(y).forEach((m, r) => {
    const days = daysIn(m), lead = (weekday(days[0]) - first + 7) % 7, t = top + rh * r, at = (c) => x0 + cw * (lead + c); write(g, `${r + 1}月`, M, t + 26, 0, { size: 30, weight: 700 });
    days.forEach((d, c) => {
      if (weekday(d) > 5) { g.fillStyle = P.off; g.fillRect(at(c), t, cw, rh); } if (d === today()) dot(g, at(c) + cw / 2, t + 22, 17, P.accent);
      write(g, String(c + 1), at(c) + cw / 2, t + 23, 0, { size: 22, weight: 500, color: isRed(d) ? P.red : weekday(d) > 5 ? P.soft : P.ink, align: 'center' });
      const l = colors(map.get(d)); l.forEach((color, i) => dot(g, at(c) + cw / 2 + (i - (l.length - 1) / 2) * 11, t + 44, 3.6, color));
    });
    const { bars, more } = weekLayout(days, list.filter((i) => big(i) && i.from <= days.at(-1) && i.to >= days[0]), lanes);
    for (const b of bars) bar(g, b.item, at(b.col) + 2, t + head + lane * b.lane, cw * b.span - 4, lane - 4, { ...b, room: reachOf(b, bars, COLS - lead) * cw });
    more.forEach((n, c) => n && write(g, `+${n}`, at(c) + cw / 2, t + head + lane * (lanes - 1) + 13, 0, { size: 20, color: P.soft, align: 'center' }));
  });
  for (let r = 0; r <= 12; r++) line(g, x0, top + rh * r, w - M, top + rh * r, r % 12 ? P.hair : P.line);
}

/** 窄格子裡的名稱：一個字一個字排，放不下就到此為止 */
function wrap(g, text, x, y, w, rows) {
  const size = 17; font(g, size, 600); let row = '', k = 0;
  for (const ch of [...text, null]) {
    if (ch != null && g.measureText(row + ch).width <= w) { row += ch; continue; }
    write(g, row, x, y + k * 20, 0, { size, weight: 600 }); row = ch; if (++k >= rows) return;
  }
}
// 直的：一欄一個月，往下是日期
function down({ g, w, h }, { y }, map) {
  const top = M + 170, cw = (w - M * 2) / 12, rh = (h - M - top) / 31, side = 44, at = (r) => top + rh * r;
  const back = (d, r, x) => {
    const fill = d === today() ? P.today : weekday(d) > 5 ? P.off : null; if (fill) { g.fillStyle = fill; g.fillRect(x, at(r), cw, rh); } line(g, x, at(r), x + cw, at(r), P.hair);
  };
  const names = (d, r, x) => {
    const list = map.get(d).filter(big).slice(0, 2), dw = (cw - side - 6) / (list.length || 1);
    list.forEach((i, c) => { const x0 = x + side + dw * c; g.fillStyle = strongOf(i); g.fillRect(x0, at(r), dw - (c ? 0 : 2), rh); if (d === i.from || !r) wrap(g, i.title, x0 + 5, at(r) + 14, dw - 10, 3); });
  };
  const dates = (d, r, x) => {
    write(g, String(r + 1), x + 6, at(r) + 18, 0, { size: 22, weight: 500, color: isRed(d) ? P.red : weekday(d) > 5 ? P.soft : P.ink }); write(g, WEEK_ZH[weekday(d)], x + 6, at(r) + 44, 0, { size: 16, color: P.faint });
    colors(map.get(d)).forEach((color, i) => dot(g, x + 28 + (i % 2) * 9, at(r) + 40 + Math.floor(i / 2) * 9, 3.2, color));
  };
  monthsOf(y).forEach((m, k) => {
    const x = M + cw * k, days = daysIn(m), end = at(days.length); write(g, `${k + 1}月`, x + cw / 2, top - 28, 0, { size: 28, weight: 700, align: 'center' });
    for (const draw of [back, names, dates]) days.forEach((d, r) => draw(d, r, x)); line(g, x, top, x, h - M, P.line); line(g, x, end, x + cw, end, P.line);
  });
  line(g, w - M, top, w - M, h - M, P.line);
}
