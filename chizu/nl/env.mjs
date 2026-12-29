// 「現在」與偏好：引擎不讀系統時間，全部從 ctx 進來。
import { isoToZoned } from '../cal/tz.mjs';
import { addDays, weekday, daysInMonth, diffDays, toMin, fromMin, pad2, isDate } from '../cal/day.mjs';

export { addDays, weekday, daysInMonth, diffDays, toMin, isDate };
const PREFS = { defaultDuration: 60, morning: '09:00', noon: '12:00', afternoon: '14:00', evening: '19:00' };

export const PART_HOURS = { dawn: ['00:00', '06:00'], am: ['06:00', '12:00'], noon: ['11:00', '14:00'], pm: ['12:00', '18:00'], night: ['18:00', '00:00'], late: ['21:00', '00:00'] };

export function makeEnv(ctx) {
  const tz = ctx?.tz || 'Asia/Taipei', here = isoToZoned(ctx?.now, tz);
  if (!here?.time) throw new TypeError('自然語言引擎需要現在的時間：ctx.now 要是 ISO 字串');
  const prefs = { ...PREFS };
  for (const [k, v] of Object.entries(ctx.prefs || {})) if (k === 'defaultDuration' ? v > 0 : /^\d{2}:\d{2}$/.test(v)) prefs[k] = v;
  const today = here.date;
  return { today, now: toMin(here.time), wd: weekday(today), y: +today.slice(0, 4), m: +today.slice(5, 7), d: +today.slice(8), tz, prefs, last: ctx.last || null };
}

/** 第幾分鐘 → 'HH:mm'，超過一天的部分去掉（日期另外進位）。 */
export const clockText = (min) => fromMin(((min % 1440) + 1440) % 1440);
/** 年月日 → 'YYYY-MM-DD'；不是真的日子（2/30）回 null。 */
export const ymd = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m) ? `${y}-${pad2(m)}-${pad2(d)}` : null);
/** 從某年某月起算第 n 個月（可以是負的）→ { y, m } */
export const shiftMonth = (y, m, n) => { const k = y * 12 + (m - 1) + n; return { y: Math.floor(k / 12), m: (((k % 12) + 12) % 12) + 1 }; };
export const monthLast = (y, m) => ymd(y, m, daysInMonth(y, m));
/** 日期加 n 個月；沒有那一天就用月底。 */
export function addMonths(date, n) {
  const to = shiftMonth(+date.slice(0, 4), +date.slice(5, 7), n);
  return ymd(to.y, to.m, Math.min(+date.slice(8), daysInMonth(to.y, to.m)));
}
export const mondayOf = (date) => addDays(date, 1 - weekday(date));
/** 某月第 nth 個星期幾；nth 為負從月底倒數；沒有就回 null。 */
export function nthWeekday(y, m, wd, nth) {
  if (nth < 0) { const last = monthLast(y, m); const d = addDays(last, -((weekday(last) - wd + 7) % 7) + (nth + 1) * 7); return +d.slice(5, 7) === m ? d : null; }
  const first = ymd(y, m, 1), d = addDays(first, ((wd - weekday(first) + 7) % 7) + (nth - 1) * 7);
  return +d.slice(5, 7) === m ? d : null;
}

const NAMES = '一二三四五六日';
export const weekdayName = (wd) => '週' + NAMES[wd - 1];
/** 給問題選項用的日期：12/24（週四），不是今年就加年份。 */
export const dateLabel = (date, env) => `${+date.slice(0, 4) === env.y ? '' : date.slice(0, 4) + '/'}${+date.slice(5, 7)}/${+date.slice(8)}（${weekdayName(weekday(date))}）`;
/** '15:30' → '下午 3:30' */
export function timeLabel(time) {
  const min = toMin(time), h = Math.floor(min / 60), part = h < 5 ? '凌晨' : h < 12 ? '早上' : h < 13 ? '中午' : h < 18 ? '下午' : '晚上';
  return `${part} ${h % 12 || 12}:${time.slice(3)}`;
}
