// 日曆、時間軸、甘特圖共用：一筆資料佔哪幾天，搬動或拉長之後要寫回哪些值。純函式，不碰畫面、不讀系統時間。
import { addDays, dateOf, timeOf, hasTime, atISO, diffDays } from '../core/time.mjs';
import { isReadonly } from './fields.mjs';

export const isDue = (f) => !!f && (!!f.due || (f.type === 'date' && /期限|截止|到期|due|deadline/i.test(f.name)));
const earlier = (a, b) => (a < b ? a : b), later = (a, b) => (a > b ? a : b);

/**
 * 這個視圖用哪一兩個日期欄位。
 * main：沒有日期的那一筆放到某一天時，填的是這一欄（有期限就填期限，大多數人說的「排在星期五」是那天要好）。
 */
export function dateFields(source, view) {
  const a = source.field(view.date) || null, range = a?.type === 'daterange';
  const b = !range && view.end && view.end !== view.date ? source.field(view.end) || null : null;
  const free = (f) => !!f && !isReadonly(f) && !source.readonly;
  return { a, b, range, main: isDue(b) && free(b) ? b : a, canMove: free(a) || free(b), canStretch: range ? free(a) : free(a) && free(b) };
}

/** { start, end, time, endTime, from, to }：start、end 是日期；沒有日期回 null。只填一邊就當成那一天。 */
export function spanOf(source, view, item, fields = dateFields(source, view)) {
  const { a, b, range } = fields; if (!a) return null;
  const v = source.get(item, a.id), from = (range ? v?.start : v) || null, to = (range ? v?.end : b && source.get(item, b.id)) || null;
  if (!from && !to) return null;
  const first = from || to, last = to || from, one = dateOf(first); let two = dateOf(last);
  if (two > one && hasTime(last) && timeOf(last) === '00:00') two = addDays(two, -1);          // 到半夜十二點結束，不算佔了隔天
  return { start: earlier(one, two), end: later(one, two), time: hasTime(first) ? timeOf(first) : null, endTime: hasTime(last) ? timeOf(last) : null, from, to };
}

export const daysIn = (span) => diffDays(span.start, span.end) + 1;
export const shiftSpan = (span, days) => ({ ...span, start: addDays(span.start, days), end: addDays(span.end, days) });
/** 拉左邊或右邊：另一邊不動，最短一天 */
export function stretchSpan(span, edge, day) {
  return edge === 'start' ? { ...span, start: earlier(day, span.end) } : { ...span, end: later(day, span.start) };
}

// 換日子時保留原本的時刻
const shiftValue = (v, days) => (!v ? v : hasTime(v) ? atISO(addDays(dateOf(v), days), timeOf(v)) : addDays(v, days));
const onDay = (v, day) => (v && hasTime(v) ? atISO(day, timeOf(v)) : day);

/** 整條往前後搬幾天 → [{ id, field, value }]，直接給 source.setMany */
export function moveWrites(source, view, item, days) {
  const { a, b, range } = dateFields(source, view); if (!a || !days) return [];
  if (range) { const v = source.get(item, a.id); return v?.start || v?.end ? [{ id: item.id, field: a.id, value: { start: shiftValue(v.start, days), end: shiftValue(v.end, days) } }] : []; }
  return [a, b].filter((f) => f && !isReadonly(f) && source.get(item, f.id)).map((f) => ({ id: item.id, field: f.id, value: shiftValue(source.get(item, f.id), days) }));
}

/** 起訖改成這兩天（拉長、縮短）。原本只有一邊有值的，另一邊補上 */
export function spanWrites(source, view, item, { start, end }) {
  const { a, b, range } = dateFields(source, view); if (!a) return [];
  const id = item.id, v = source.get(item, a.id);
  if (range) return [{ id, field: a.id, value: { start: onDay(v?.start, start), end: onDay(v?.end || v?.start, end) } }];
  if (!b) return [{ id, field: a.id, value: onDay(v, start) }];
  return [{ id, field: a.id, value: onDay(v, start) }, { id, field: b.id, value: onDay(source.get(item, b.id), end) }].filter((w) => !isReadonly(source.field(w.field)));
}

/** 還沒有日期的那一筆，放到某一天（或某幾天） */
export function placeWrites(source, view, item, start, end = start) {
  const { a, b, range, main } = dateFields(source, view); if (!main) return [];
  if (range || (b && end !== start)) return spanWrites(source, view, item, { start, end });
  return [{ id: item.id, field: main.id, value: start }];
}
/** 在某一天新增時要先帶的值 */
export function valuesOn(source, view, day) {
  const { range, main } = dateFields(source, view); if (!main || isReadonly(main)) return {};
  return { [main.id]: range ? { start: day, end: day } : day };
}
export function clearWrites(source, view, item) {
  const { a, b } = dateFields(source, view);
  return [a, b].filter((f) => f && !isReadonly(f)).map((f) => ({ id: item.id, field: f.id, value: null }));
}

// ---------- 月曆的一週：誰排在第幾排 ----------
const long = (b) => b.span.end > b.span.start;
const inOrder = (x, y) => (long(y) - long(x)) || (x.span.start < y.span.start ? -1 : x.span.start > y.span.start ? 1 : 0) || (daysIn(y.span) - daysIn(x.span)) || (x.span.time || '99').localeCompare(y.span.time || '99');
/** bars：[{ item, span }]，days：連續的幾天。回傳 { list:[{ …bar, from, to, lane, head, tail }], count } */
export function weekLanes(bars, days) {
  const first = days[0], last = days.at(-1), ends = [], list = [];
  for (const b of bars.filter((x) => x.span.start <= last && x.span.end >= first).sort(inOrder)) {
    const from = Math.max(0, diffDays(first, b.span.start)), to = Math.min(days.length - 1, diffDays(first, b.span.end));
    let lane = ends.findIndex((end) => end < from); if (lane < 0) lane = ends.length;
    ends[lane] = to; list.push({ ...b, from, to, lane, head: b.span.start >= first, tail: b.span.end <= last, long: long(b) });
  }
  return { list, count: ends.length };
}
