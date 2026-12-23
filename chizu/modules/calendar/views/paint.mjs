// 把月曆畫成圖：列印和「存成圖片」用同一張，看到的就是印出來的。固定用白底，不跟著夜晚模式變。
import { today, addDays, monthGrid, startOfWeek, startOfMonth, endOfMonth, weekday, daysOf } from '../../../core/time.mjs';
import { settings } from '../../../core/settings.mjs';
import { itemsIn, dayNote, dayWords } from '../layers.mjs';
import { weekHead, WEEK_ZH, monthOf, shiftMonth } from '../mini.mjs';
import { weekLayout, busyByDay, busyLevel } from './lay.mjs';
import { oneCell } from './month.mjs';
import { groupDays } from './agenda.mjs';
import { hhmm, md, weekName } from './parts.mjs';

const P = { paper: '#FFFFFF', ink: '#2E2A24', soft: '#746C5F', faint: '#A59D8F', line: '#CFC8BA', hair: '#E6E0D4', red: '#B4485C', term: '#5E7A3C', off: '#F8F6F1', accent: '#FFD66B' };
const CATS = { 'c-work': ['#DCEAF4', '#7FB2D1'], 'c-study': ['#E4DCF5', '#A996D6'], 'c-life': ['#DFEBD1', '#9BBA74'], 'c-create': ['#FFE7BF', '#EBA94A'], 'c-fun': ['#FADADD', '#E58F9B'], 'c-other': ['#ECE8E0', '#ABA395'] };
const W = 2480, H = 1754, M = 84;                                                   // A4，每吋 212 點：字夠清楚，手機也畫得動
const mix = (hex, k) => { const n = parseInt(hex.slice(1), 16); return '#' + [16, 8, 0].map((s) => Math.round(255 - (255 - ((n >> s) & 255)) * k).toString(16).padStart(2, '0')).join(''); };
const toneOf = (i) => (/^#[0-9a-f]{6}$/i.test(i.own || '') ? [mix(i.own, 0.3), i.own] : CATS[i.cls] || CATS['c-other']);

export function paper(landscape) {
  const c = document.createElement('canvas'); [c.width, c.height] = landscape ? [W, H] : [H, W]; const g = c.getContext('2d'); g.fillStyle = P.paper; g.fillRect(0, 0, c.width, c.height); g.textBaseline = 'middle'; return { c, g, w: c.width, h: c.height };
}
const font = (g, size, weight = 400) => { g.font = `${weight} ${size}px "Chizu", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`; };
function cut(g, text, w) { let t = String(text); if (g.measureText(t).width <= w) return t; while (t && g.measureText(t + '…').width > w) t = [...t].slice(0, -1).join(''); return t + '…'; }
function write(g, text, x, y, w, { size = 26, weight = 400, color = P.ink, align = 'left' } = {}) { font(g, size, weight); g.fillStyle = color; g.textAlign = align; g.fillText(w ? cut(g, text, w) : text, x, y); g.textAlign = 'left'; }
const box = (g, x, y, w, h, r, fill) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fillStyle = fill; g.fill(); };
const line = (g, x0, y0, x1, y1, color = P.hair, w = 2) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };

/** 一條日程 */
function bar(g, i, x, y, w, h, { left, right } = {}) {
  const [soft, strong] = toneOf(i), size = Math.min(26, h - 10), task = i.type === 'due' || i.type === 'block'; g.save(); if (i.done) g.globalAlpha = 0.6;
  if (task) { g.strokeStyle = strong; g.lineWidth = 2.5; g.beginPath(); g.arc(x + h / 2, y + h / 2, h * 0.28, 0, 7); g.stroke(); if (i.done) { g.fillStyle = strong; g.fill(); } write(g, i.title, x + h, y + h / 2, w - h, { size }); g.restore(); return; }
  if (i.tentative) { g.setLineDash([8, 6]); g.strokeStyle = strong; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2); g.setLineDash([]); } else box(g, x - (left ? 6 : 0), y, w + (left ? 6 : 0) + (right ? 6 : 0), h, left || right ? 0 : 8, i.wide ? mix(strong, 0.5) : soft);
  if (!i.wide) box(g, x + 6, y + 6, 5, h - 12, 2.5, strong);
  const time = !i.wide && i.s != null && w > 200 ? hhmm(i.s) + ' ' : '', x0 = x + (i.wide ? 12 : 20); if (time) write(g, time, x0, y + h / 2, 0, { size, color: P.soft }); font(g, size); const tw = time ? g.measureText(time).width : 0; write(g, i.title, x0 + tw, y + h / 2, w - (x0 - x) - tw - 8, { size, weight: i.wide ? 600 : 400 }); g.restore();
}
/** 好幾週的格子。month 有給時，不是這個月的淡一點 */
function weeks(g, { days, x, y, w, h, month, first, small }) {
  const rows = days.length / 7, cw = w / 7, rh = h / rows, head = small ? 38 : 52, lane = small ? 32 : 40, list = oneCell(itemsIn(days[0], days.at(-1))), fit = Math.max(1, Math.floor((rh - head - 6) / lane));
  weekHead(first).forEach((d, k) => write(g, '週' + WEEK_ZH[d], x + cw * k + cw / 2, y - 26, 0, { size: 26, color: d > 5 ? P.red : P.soft, align: 'center' }));
  for (let r = 0; r < rows; r++) {
    const wk = days.slice(r * 7, r * 7 + 7), top = y + rh * r;
    wk.forEach((d, c) => {
      const off = month && monthOf(d) !== month, odd = !month && +d.slice(5, 7) % 2 === 0, x0 = x + cw * c, n = dayNote(d); if (off || odd) { g.fillStyle = P.off; g.fillRect(x0, top, cw, rh); }
      const size = small ? 24 : 32, first1 = +d.slice(8) === 1, label = !month && first1 ? `${+d.slice(5, 7)}月` : String(+d.slice(8)); g.globalAlpha = off ? 0.45 : 1; if (d === today()) { g.beginPath(); g.arc(x0 + 14 + size * 0.68, top + head / 2 + 2, size * 0.76, 0, 7); g.fillStyle = P.accent; g.fill(); }
      write(g, label, x0 + 14 + size * 0.68, top + head / 2 + 3, 0, { size, weight: 600, align: !month && first1 ? 'left' : 'center' }); if (n && cw > 150) write(g, n.text, x0 + cw - 12, top + head / 2 + 3, cw - 80, { size: small ? 20 : 24, color: n.kind === 'red' ? P.red : n.kind === 'term' ? P.term : P.faint, align: 'right' }); g.globalAlpha = 1;
    });
    const { bars, more } = weekLayout(wk, list.filter((i) => i.to >= wk[0] && i.from <= wk[6]), fit);
    for (const b of bars) bar(g, b.item, x + cw * b.col + (b.left ? 0 : 6), top + head + lane * b.lane, cw * b.span - (b.left ? 0 : 6) - (b.right ? 0 : 6), lane - 5, b); more.forEach((n, c) => n && write(g, `還有 ${n} 件`, x + cw * c + 14, top + head + lane * (fit - 1) + lane / 2, cw - 20, { size: small ? 20 : 24, color: P.soft }));
  }
  for (let r = 0; r <= rows; r++) line(g, x, y + rh * r, x + w, y + rh * r, r % rows ? P.hair : P.line); for (let c = 0; c <= 7; c++) line(g, x + cw * c, y, x + cw * c, y + h, c % 7 ? P.hair : P.line);
  if (!month) days.forEach((d, i) => { const c = i % 7, r = Math.floor(i / 7); if (r && monthOf(days[i - 7]) !== monthOf(d)) line(g, x + cw * c, y + rh * r, x + cw * (c + 1), y + rh * r, P.soft, 4); if (c && monthOf(days[i - 1]) !== monthOf(d)) line(g, x + cw * c, y + rh * r, x + cw * c, y + rh * (r + 1), P.soft, 4); });
}
const title = (g, text, sub, w) => { write(g, text, M, M + 34, 0, { size: 64, weight: 700 }); if (sub) write(g, sub, w - M, M + 40, 0, { size: 26, color: P.faint, align: 'right' }); };

const PAGES = {
  month({ g, w, h }, date, first) { const m = monthOf(date); title(g, `${+m.slice(0, 4)}年${+m.slice(5)}月`, '芝芝 CHIZU', w); weeks(g, { days: monthGrid(m + '-01', first), month: m, first, x: M, y: M + 150, w: w - M * 2, h: h - M * 2 - 150 }); },
  season({ g, w, h }, date, first) { const a = startOfMonth(date), b = endOfMonth(shiftMonth(monthOf(date), 2) + '-01'); title(g, `${+a.slice(0, 4)}年 ${+a.slice(5, 7)} – ${+b.slice(5, 7)}月`, '芝芝 CHIZU', w); weeks(g, { days: daysOf(startOfWeek(a, first), addDays(startOfWeek(b, first), 6)), first, small: true, x: M, y: M + 150, w: w - M * 2, h: h - M * 2 - 150 }); },
  week({ g, w, h }, date, first) {
    const a = startOfWeek(date, first), days = daysOf(a, addDays(a, 6)), list = oneCell(itemsIn(a, days[6])), tall = h > w, y = M + 120; title(g, `${md(a)} – ${md(days[6])}`, `${+a.slice(0, 4)} 年`, w);
    const cw = tall ? w - M * 2 : (w - M * 2) / 7, ch = tall ? (h - y - M) / 7 : h - y - M;
    days.forEach((d, k) => {
      const x = tall ? M : M + cw * k, t = tall ? y + ch * k : y, n = dayNote(d); if (d === today()) { g.fillStyle = '#FFF7DC'; g.fillRect(x, t, cw, ch); } line(g, x, t, x + cw, t, P.line); if (!tall && k) line(g, x, t, x, t + ch, P.hair);
      write(g, String(+d.slice(8)), x + 16, t + 44, 0, { size: 44, weight: 700 }); write(g, weekName(d), x + 76, t + 46, 0, { size: 26, color: P.soft }); if (n) write(g, n.text, tall ? x + 16 : x + cw - 12, tall ? t + 88 : t + 46, cw - 160, { size: 24, color: n.kind === 'red' ? P.red : P.faint, align: tall ? 'left' : 'right' });
      const x0 = tall ? x + 190 : x + 10, w0 = tall ? cw - 200 : cw - 20, top = tall ? t + 18 : t + 84, all = list.filter((i) => i.from <= d && i.to >= d), cols = tall ? 2 : 1, fit = Math.max(1, Math.floor((ch - (top - t) - 10) / 46)) * cols; all.slice(0, all.length > fit ? fit - 1 : fit).forEach((i, q) => bar(g, i, x0 + (q % cols) * (w0 / cols), top + Math.floor(q / cols) * 46, w0 / cols - 10, 40)); if (all.length > fit) write(g, `還有 ${all.length - fit + 1} 件`, x0 + ((fit - 1) % cols) * (w0 / cols) + 12, top + Math.floor((fit - 1) / cols) * 46 + 20, 0, { size: 24, color: P.soft });
    });
  },
  year({ g, w, h }, date, first) {
    const y = date.slice(0, 4), days = daysOf(`${y}-01-01`, `${y}-12-31`), busy = busyByDay(itemsIn(days[0], days.at(-1)), days), cols = w > h ? 4 : 3, rows = 12 / cols, cw = (w - M * 2) / cols, ch = (h - M * 2 - 120) / rows; title(g, `${+y}年`, '芝芝 CHIZU', w);
    for (let k = 0; k < 12; k++) {
      const m = `${y}-${String(k + 1).padStart(2, '0')}`, x = M + (k % cols) * cw, t = M + 130 + Math.floor(k / cols) * ch, s = Math.min((cw - 40) / 7, (ch - 110) / 6); write(g, `${k + 1}月`, x + 6, t + 24, 0, { size: 34, weight: 700 }); weekHead(first).forEach((d, c) => write(g, WEEK_ZH[d], x + s * (c + 0.5), t + 72, 0, { size: 22, color: P.faint, align: 'center' }));
      monthGrid(m + '-01', first).forEach((d, i) => { if (monthOf(d) !== m) return; const cx0 = x + s * (i % 7), cy = t + 94 + s * Math.floor(i / 7), l = busyLevel(busy.get(d)), red = dayNote(d)?.kind === 'red'; if (l) box(g, cx0 + 3, cy + 3, s - 6, s - 6, 8, mix(P.accent, l * 0.25)); write(g, String(+d.slice(8)), cx0 + s / 2, cy + s / 2 + 1, 0, { size: Math.min(26, s * 0.42), color: red ? P.red : weekday(d) > 5 ? P.soft : P.ink, align: 'center' }); });
    }
  }
};
/** 清單可能不只一頁 */
function lists(date, landscape) {
  const m = monthOf(date), a = m + '-01', groups = groupDays(itemsIn(a, endOfMonth(a)).filter((i) => i.type !== 'habit'), a), pages = []; let p = null, col = 0, y = 0; const cols = landscape ? 2 : 1;
  const next = () => { if (p && col < cols - 1) { col++; y = M + 140; return; } p = paper(landscape); pages.push(p); col = 0; y = M + 140; title(p.g, `${+m.slice(0, 4)}年${+m.slice(5)}月`, pages.length > 1 ? `第 ${pages.length} 頁` : '芝芝 CHIZU', p.w); }; next();
  for (const [d, list] of groups) list.forEach((i, k) => {
    if (y + 60 > p.h - M) next(); const cw = (p.w - M * 2 - (cols - 1) * 60) / cols, x = M + col * (cw + 60);
    if (!k) { line(p.g, x, y, x + cw, y, P.hair); write(p.g, `${+d.slice(8)}`, x + 6, y + 32, 0, { size: 34, weight: 700 }); write(p.g, weekName(d), x + 62, y + 34, 0, { size: 24, color: P.soft }); write(p.g, dayWords(d), x + cw, y + 34, cw * 0.4, { size: 20, color: P.faint, align: 'right' }); }
    write(p.g, i.wide ? '整天' : i.s == null ? '' : hhmm(i.s), x + 230, y + 32, 0, { size: 26, color: P.soft, align: 'right' }); bar(p.g, { ...i, wide: false, s: null }, x + 250, y + 10, cw * (k ? 1 : 0.72) - 250, 44); y += 56;
  });
  if (!groups.length) write(p.g, '這個月沒有安排。', M, y + 40, 0, { size: 30, color: P.soft }); return pages.map((x) => x.c);
}
export const TYPES = [{ v: 'month', label: '月' }, { v: 'week', label: '週' }, { v: 'list', label: '清單' }, { v: 'season', label: '一季' }, { v: 'year', label: '全年' }];
/** 畫一種版面，回傳一張或好幾張 canvas */
export function paint(type, date, { landscape = true, count = 1 } = {}) {
  const first = settings.peek('week.first', 1); if (type === 'list') return lists(date, landscape); const step = { month: (n) => shiftMonth(monthOf(date), n) + '-01', season: (n) => shiftMonth(monthOf(date), n * 3) + '-01', week: (n) => addDays(date, n * 7), year: (n) => `${+date.slice(0, 4) + n}-01-01` }[type];
  return Array.from({ length: count }, (_, n) => { const p = paper(landscape); PAGES[type](p, n ? step(n) : date, first); return p.c; });
}
