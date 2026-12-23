// 年、季、月、週、日五層：期間的寫法、起訖、名字、前後與上下層。全部是純計算，不讀資料。
//   年 '2026'　季 '2026-Q4'　月 '2026-12'　週 '2026-W52'（週一開始）　日 '2026-12-23'
import { today, toDate, ymd, addDays, diffDays, endOfMonth, startOfWeek, weekNumber, WEEK } from '../../core/time.mjs';

export const LEVELS = [{ id: 'year', name: '年' }, { id: 'quarter', name: '季' }, { id: 'month', name: '月' }, { id: 'week', name: '週' }, { id: 'day', name: '日' }];
const ORDER = LEVELS.map((l) => l.id), two = (n) => String(n).padStart(2, '0');
export const GOAL_LEVELS = [{ v: 'year', label: '今年', word: '年度' }, { v: 'quarter', label: '這一季', word: '季度' }, { v: 'month', label: '這個月', word: '月' }, { v: 'week', label: '這一週', word: '週' }];
export const levelWord = (level) => GOAL_LEVELS.find((l) => l.v === level)?.word || '';
export const isLevel = (x) => ORDER.includes(x);
export const below = (level) => ORDER[ORDER.indexOf(level) + 1] || null;
export const above = (level) => ORDER[ORDER.indexOf(level) - 1] || null;

const quarterOf = (date) => Math.floor((+date.slice(5, 7) - 1) / 3) + 1;
const thursday = (date) => addDays(startOfWeek(date), 3);                            // 一週屬於哪一年，看星期四在哪一年
const mondayOf = (year, week) => addDays(startOfWeek(`${year}-01-04`), (week - 1) * 7);

/** 某一天落在哪個期間 */
export function periodOf(level, date = today()) {
  if (level === 'year') return date.slice(0, 4);
  if (level === 'quarter') return `${date.slice(0, 4)}-Q${quarterOf(date)}`;
  if (level === 'month') return date.slice(0, 7);
  if (level === 'week') return `${thursday(date).slice(0, 4)}-W${two(weekNumber(date))}`;
  return date;
}
/** 期間的第一天和最後一天；看不懂的期間當成今天所在的那一個 */
export function rangeOf(level, period) {
  const p = String(period || ''), y = p.slice(0, 4);
  if (level === 'year' && /^\d{4}$/.test(p)) return { from: `${y}-01-01`, to: `${y}-12-31` };
  if (level === 'quarter' && /^\d{4}-Q[1-4]$/.test(p)) { const m = (+p[6] - 1) * 3 + 1; return { from: `${y}-${two(m)}-01`, to: endOfMonth(`${y}-${two(m + 2)}-01`) }; }
  if (level === 'month' && /^\d{4}-(0[1-9]|1[0-2])$/.test(p)) return { from: p + '-01', to: endOfMonth(p + '-01') };
  if (level === 'week') {
    const m = /^(\d{4})-W(\d{2})$/.exec(p), from = m ? mondayOf(+m[1], +m[2]) : /^\d{4}-\d\d-\d\d$/.test(p) ? startOfWeek(p) : startOfWeek(today());
    return { from, to: addDays(from, 6) };
  }
  if (level === 'day' && /^\d{4}-\d\d-\d\d$/.test(p)) return { from: p, to: p };
  return rangeOf(level, periodOf(level));
}
export function shift(level, period, n) {
  const { from } = rangeOf(level, period);
  if (level === 'day' || level === 'week') return periodOf(level, addDays(from, n * (level === 'day' ? 1 : 7)));
  const d = toDate(from), step = { year: 12, quarter: 3, month: 1 }[level];
  return periodOf(level, ymd(new Date(d.getFullYear(), d.getMonth() + n * step, 1)));
}
/** 往下一層有哪幾個期間：年→四季、季→三個月、月→幾週、週→七天 */
export function partsOf(level, period) {
  const { from, to } = rangeOf(level, period), child = below(level), out = [];
  if (!child) return out;
  for (let p = periodOf(child, from); ; p = shift(child, p, 1)) { const r = rangeOf(child, p); if (r.from > to) break; out.push(p); }
  return out;
}
const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
export const spanText = ({ from, to }) => (from === to ? md(from) : `${md(from)} – ${md(to)}`);
/** 大標題。同一年的不重複寫年份 */
export function nameOf(level, period, now = today()) {
  const { from } = rangeOf(level, period), y = +from.slice(0, 4), year = String(y) === now.slice(0, 4) ? '' : `${y} 年 `;
  if (level === 'year') return `${y} 年`;
  if (level === 'quarter') return `${year}第 ${quarterOf(from)} 季`;
  if (level === 'month') return `${year}${+from.slice(5, 7)} 月`;
  if (level === 'week') { const n = diffDays(startOfWeek(now), from) / 7; return n === 0 ? '這一週' : n === 1 ? '下一週' : n === -1 ? '上一週' : `${year}${spanText(rangeOf(level, period))}`; }
  return `${year}${md(from).replace('/', ' 月 ')} 日`;
}
/** 不在今年的要寫年份，不然「12/22 會到」看起來像已經過了 */
export const dayText = (d) => { const y = +d.slice(0, 4), now = +today().slice(0, 4); return y === now ? md(d) : y === now + 1 ? `明年 ${md(d)}` : `${y}/${md(d)}`; };
/** 接在中文字後面用：數字開頭的前面空一格 */
export const toDay = (d) => { const t = dayText(d); return /^\d/.test(t) ? ' ' + t : t; };
/** 接在「晚」後面的長度：天數多就寫大約幾個月 */
export const daysText = (n) => (n < 45 ? ` ${n} 天` : `約 ${Math.round(n / 30)} 個月`);
export const weekdayName = (date) => '週' + WEEK[toDate(date).getDay()];
/** 還剩幾天（含今天）；還沒開始是總天數，過了是 0 */
export function daysLeft(level, period, now = today()) {
  const { from, to } = rangeOf(level, period);
  return now > to ? 0 : diffDays(now < from ? from : now, to) + 1;
}
export const isNow = (level, period, now = today()) => periodOf(level, now) === periodOf(level, rangeOf(level, period).from);
/** 這個期間裡，哪一天適合拿來當「下一層」的落點：今天在裡面就用今天，不然用第一天 */
export const pointIn = (level, period, now = today()) => { const { from, to } = rangeOf(level, period); return now >= from && now <= to ? now : from; };
