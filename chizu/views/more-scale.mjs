// 橫向的時間尺：日期和位置互換、刻度、把長條排成不重疊的幾排。時間軸與甘特圖共用，純函式。
import { addDays, addMonths, diffDays, startOfWeek, startOfMonth, weekday } from '../core/time.mjs';

export const ZOOMS = [{ v: 'day', label: '天', px: 44 }, { v: 'week', label: '週', px: 16 }, { v: 'month', label: '月', px: 5 }];
export const zoomOf = (v) => ZOOMS.find((z) => z.v === v) || ZOOMS[1];

/** 從 from 到 to 的一把尺，一天 px 寬 */
export function makeAxis(from, to, px) {
  const days = diffDays(from, to) + 1;
  return { from, to, px, days, width: days * px, x: (day) => diffDays(from, day) * px, dayAt: (x) => addDays(from, Math.max(0, Math.min(days - 1, Math.floor(x / px)))) };
}
/** 蓋住所有資料和今天，左右再各留一個畫面；more 是使用者捲到邊邊時多補的天數 */
export function fitAxis({ min, max, today, px, view = 800, more = { before: 0, after: 0 } }) {
  const pad = Math.ceil(view / px), first = !min || min > today ? today : min, last = !max || max < today ? today : max;
  const from = startOfWeek(addDays(first, -pad - more.before)), to = addDays(last, pad + more.after);
  return makeAxis(px < 8 ? startOfMonth(from) : from, to, px);
}

/** 看得到的那一段的刻度：上排是大單位、下排是小單位 */
export function ticks(axis, x0, x1, zoom) {
  const from = axis.dayAt(x0), to = axis.dayAt(x1), months = steps(axis, startOfMonth(from), to, (d) => addMonths(d, 1));
  const monthName = (d) => `${+d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月`;
  if (zoom === 'month') {
    const years = steps(axis, from.slice(0, 4) + '-01-01', to, (d) => `${+d.slice(0, 4) + 1}-01-01`);
    return { top: years.map((t) => ({ ...t, label: t.day.slice(0, 4) + ' 年' })), low: months.map((t) => ({ ...t, label: `${+t.day.slice(5, 7)} 月` })) };
  }
  const top = months.map((t) => ({ ...t, label: monthName(t.day) }));
  if (zoom === 'week') return { top, low: steps(axis, startOfWeek(from), to, (d) => addDays(d, 7)).map((t) => ({ ...t, label: `${+t.day.slice(5, 7)}/${+t.day.slice(8)}` })) };
  return { top, low: steps(axis, from, to, (d) => addDays(d, 1)).map((t) => ({ ...t, label: String(+t.day.slice(8)), sub: '日一二三四五六日'[weekday(t.day)], off: weekday(t.day) > 5 })) };
}
function steps(axis, from, to, next) {
  const out = []; for (let d = from; d <= to; ) { const n = next(d), x = axis.x(d); out.push({ day: d, x, w: axis.x(n) - x }); d = n; }
  return out;
}

/** 名稱大約多寬：中文算一個字高，英數算一半多一點。只用來決定要不要換一排，不用很準 */
export const textWidth = (text, size = 14) => [...String(text || '')].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? size : size * 0.56), 0);

/** 排成幾排，同一排不重疊。boxes：[{ x0, x1, … }]，回傳加上 lane 的清單與排數 */
export function pack(boxes, gap = 10) {
  const ends = [], list = [...boxes].sort((a, b) => a.x0 - b.x0 || b.x1 - a.x1).map((b) => {
    let lane = ends.findIndex((end) => end + gap <= b.x0); if (lane < 0) lane = ends.length;
    ends[lane] = b.x1; return { ...b, lane };
  });
  return { list, count: Math.max(1, ends.length) };
}
