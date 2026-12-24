// 固定收支與訂閱共用的週期。日期從第一次那天算起：1/31 開始的每月扣款，二月是 2/28，三月要回到 3/31。
import { addDays, addMonths, diffDays } from '../../core/time.mjs';

const D = (v, label, n) => ({ v, label, unit: 'day', n, year: 365.25 / n }),
  M = (v, label, n) => ({ v, label, unit: 'month', n, year: 12 / n });
export const CYCLES = [
  D('week', '每週', 7),
  D('week2', '每兩週', 14),
  M('month', '每月', 1),
  M('month2', '每兩個月', 2),
  M('quarter', '每季', 3),
  M('half', '每半年', 6),
  M('year', '每年', 12),
  M('year2', '每兩年', 24)
];
// 只有這一次的帳單（「電費 1/5 前要繳」）：沒有下一次，付了就收起來。不放進 CYCLES，訂閱不會有這一種
export const ONCE = { v: 'once', label: '只有這次', unit: 'once', n: 1, year: 0 };
const NEVER = '9999-12-31';
export const cycleOf = (v) => (v === 'once' ? ONCE : CYCLES.find((c) => c.v === v || c.label === v) || CYCLES[2]);
export const dateAt = (start, cycle, i) => {
  const c = cycleOf(cycle);
  if (c === ONCE) return i ? NEVER : start;
  return c.unit === 'day' ? addDays(start, c.n * i) : addMonths(start, c.n * i);
};

// 直接跳到附近再走，十年前開始的也不用從頭數
function near(start, cycle, date) {
  const c = cycleOf(cycle),
    days = diffDays(start, date);
  if (c === ONCE) return 0;
  return Math.max(0, Math.floor(c.unit === 'day' ? days / c.n : days / 31 / c.n) - 1);
}
/** from（含）之後的第一次 */
export function nextFrom(start, cycle, from) {
  for (let i = near(start, cycle, from); ; i++) {
    const d = dateAt(start, cycle, i);
    if (d >= from) return d;
  }
}
export function datesIn(start, cycle, from, to, limit = 400) {
  const out = [];
  for (let i = near(start, cycle, from); out.length < limit; i++) {
    const d = dateAt(start, cycle, i);
    if (d > to) break;
    if (d >= from) out.push(d);
  }
  return out;
}
/** 某一次的下一次。使用者手動改過日期、不在原本的節奏上時，從改過的那天重新算 */
export function stepOn(start, cycle, date) {
  const base = anchor(start, cycle, date);
  return nextFrom(base, cycle, addDays(date, 1));
}
export const anchor = (start, cycle, next) => (start && next && start <= next && nextFrom(start, cycle, next) === next ? start : next || start);
/** 換成一個月、一年平均多少 */
export const perYear = (amount, cycle) => (Number(amount) || 0) * cycleOf(cycle).year;
export const perMonth = (amount, cycle) => perYear(amount, cycle) / 12;
