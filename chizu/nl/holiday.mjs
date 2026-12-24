// 「元旦連假」是哪幾天：國定假日接著週末、補假的那一段。
// 補假規則照《紀念日及節日實施條例》：週六的假往前一個上班日補，週日的往後補；小年夜到初三遇到週末一律往後補。
// 政府公布的辦公日曆可能另外調整，這裡只用來估大概的範圍，草稿上都還能改。
import { festivalDate } from '../cal/lunar.mjs';
import { addDays, weekday } from './env.mjs';

const FIXED = ['01-01', '02-28', '04-04', '05-01', '09-28', '10-10', '10-25', '12-25'], MOVING = ['清明節', '端午節', '中秋節'];
const isWeekend = (date) => weekday(date) > 5;

function makeUp(off, date, step) {
  let d = date;
  do d = addDays(d, step); while (isWeekend(d) || off.has(d));
  off.add(d);
}
const years = new Map();
function offDays(year) {
  if (years.has(year)) return years.get(year);
  const spring = festivalDate('春節', year), week = spring ? [-2, -1, 0, 1, 2].map((n) => addDays(spring, n)) : [];
  const days = [...FIXED.map((d) => `${year}-${d}`), ...MOVING.map((name) => festivalDate(name, year)).filter(Boolean)].sort(), off = new Set([...week, ...days]);
  // 清明和兒童節同一天時另外多放一天
  const both = days.find((d, k) => d === days[k + 1]);
  if (both) off.add(addDays(both, weekday(both) === 4 ? 1 : -1));
  for (const d of week) if (isWeekend(d)) makeUp(off, week[4], 1);
  for (const d of new Set(days)) if (isWeekend(d)) makeUp(off, d, weekday(d) === 6 ? -1 : 1);
  // 明年元旦是週六，補假落在今年最後一天
  if (weekday(`${year + 1}-01-01`) === 6) off.add(`${year}-12-31`);
  years.set(year, off);
  return off;
}
/** 國定假日或補假（不含一般週末）。 */
export const isDayOff = (date) => offDays(+date.slice(0, 4)).has(date);
/** 這個假日前後連在一起的休假 → { from, to }；沒有連著就是當天。 */
export function longHoliday(date) {
  const isOff = (d) => isWeekend(d) || offDays(+d.slice(0, 4)).has(d);
  let from = date, to = date;
  while (isOff(addDays(from, -1))) from = addDays(from, -1);
  while (isOff(addDays(to, 1))) to = addDays(to, 1);
  return { from, to };
}
