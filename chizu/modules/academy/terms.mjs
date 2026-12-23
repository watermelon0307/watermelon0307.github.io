// 學期、節次與單雙週。課表存成一般的重複日程，這裡只負責換算：第幾節是幾點、這一週是第幾週。
import { settings } from '../../core/settings.mjs';
import { addDays, atISO, diffDays, mins, startOfWeek, today, weekday } from '../../core/time.mjs';

export const PERIODS = [['1', '08:10', '09:00'], ['2', '09:10', '10:00'], ['3', '10:20', '11:10'], ['4', '11:20', '12:10'], ['5', '13:10', '14:00'], ['6', '14:10', '15:00'], ['7', '15:30', '16:20'], ['8', '16:30', '17:20']].map(([n, from, to]) => ({ n, from, to }));
export const PARITY = [{ v: 'every', label: '每週' }, { v: 'odd', label: '單週' }, { v: 'even', label: '雙週' }];
export const periods = () => { const p = settings.get('academy.periods', null); return Array.isArray(p) && p.length ? p : PERIODS; };
export const setPeriods = (list) => settings.set('academy.periods', list);
/** 學期 { title, start, end }；還沒設定時是 null，畫面就不寫第幾週 */
export const term = () => { const t = settings.get('academy.term', null); return t?.start ? t : null; };
export const setTerm = (t) => settings.set('academy.term', t);

/** 這一天是學期的第幾週（從 1 算起）；學期外回 null */
export function weekNo(date, t = term()) {
  if (!t) return null;
  const n = Math.floor(diffDays(startOfWeek(t.start, 1), startOfWeek(date, 1)) / 7) + 1;
  return n < 1 || (t.end && date > t.end) ? null : n;
}
export const parityOf = (n) => (n == null ? null : n % 2 ? 'odd' : 'even');
export const weekLabel = (date, t = term()) => { const n = weekNo(date, t); return n == null ? '' : `第 ${n} 週（${n % 2 ? '單' : '雙'}週）`; };

/** 這堂課第一次上課是哪一天：從學期開始那週起，找對的星期與單雙週。沒設定學期就從這一週的星期一起，週末排課表也馬上看得到整週 */
export function firstDate(day, parity = 'every', t = term(), from = today()) {
  const base = startOfWeek(t ? t.start : from, 1); let d = addDays(base, day - 1);
  if (parity === 'even') d = addDays(d, 7);
  while (t && d < t.start) d = addDays(d, parity === 'every' ? 7 : 14);
  return d;
}
/** 一堂課 → 重複日程的欄位 */
export function classRule({ day, from, to, parity = 'every' }, t = term(), now = today()) {
  const d = firstDate(day, parity, t, now);
  return { startAt: atISO(d, from), endAt: atISO(d, to), recurrence: { freq: 'weekly', interval: parity === 'every' ? 1 : 2, byWeekday: [day], ...(t?.end ? { until: t.end } : {}) } };
}
/** 日程 → 每週、單週或雙週（隔週的課看它落在第幾週） */
export function parityOfEvent(o, t = term()) { return o.recurrence?.interval === 2 ? parityOf(weekNo(o.startAt.slice(0, 10), t)) || 'odd' : 'every'; }

/** 時間對到第幾節；對不上任何一節回 null（例如晚上的社團課，畫面會多一列） */
export function periodsOf(from, to, list = periods()) {
  const a = mins(from), b = mins(to), hit = list.map((p, i) => [i, mins(p.from), mins(p.to)]).filter(([, s, e]) => Math.min(b, e) - Math.max(a, s) >= Math.min(15, (e - s) / 2));
  return hit.length ? [hit[0][0], hit.at(-1)[0]] : null;
}
export const periodText = (from, to, list = periods()) => { const r = periodsOf(from, to, list); return r ? (r[0] === r[1] ? `第 ${list[r[0]].n} 節` : `第 ${list[r[0]].n}–${list[r[1]].n} 節`) : ''; };
/** 節次編號（'3'、'A'、'四'）→ 時間 */
export function periodTime(a, b, list = periods()) {
  const at = (n) => list.findIndex((p) => p.n.toUpperCase() === String(n).toUpperCase()), i = at(a), j = b == null ? i : at(b);
  return i < 0 || j < 0 ? null : { from: list[Math.min(i, j)].from, to: list[Math.max(i, j)].to };
}
export const dayOf = (date) => weekday(date);
