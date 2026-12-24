// 一段期間：'2026'、'2026-Q4'、'2026-12'、'2026-W52'（週一開始，跨年的週算在星期四那一年）。只算日期，不碰資料。
import { today, addDays, addMonths, endOfMonth, startOfWeek, daysOf, diffDays, fmtShort } from '../../core/time.mjs';

export const LEVELS = [{ v: 'week', label: '週' }, { v: 'month', label: '月' }, { v: 'quarter', label: '季' }, { v: 'year', label: '年' }];
const p2 = (n) => String(n).padStart(2, '0'), W = /^(\d{4})-W(\d\d)$/, Q = /^(\d{4})-Q([1-4])$/;
export const isPeriod = (p) => /^\d{4}(-(Q[1-4]|0[1-9]|1[0-2]|W(0[1-9]|[1-4]\d|5[0-3])))?$/.test(p || '');
export const levelOf = (p) => (W.test(p) ? 'week' : Q.test(p) ? 'quarter' : p.length === 4 ? 'year' : 'month');
export function periodOf(level, date = today()) {
  const y = date.slice(0, 4), m = +date.slice(5, 7); if (level === 'year') return y; if (level === 'quarter') return `${y}-Q${Math.ceil(m / 3)}`; if (level === 'month') return date.slice(0, 7);
  const th = addDays(startOfWeek(date, 1), 3), yy = th.slice(0, 4); return `${yy}-W${p2(Math.floor(diffDays(`${yy}-01-01`, th) / 7) + 1)}`;
}
export function spanOf(p) {
  const l = levelOf(p), y = p.slice(0, 4); if (l === 'year') return { from: `${y}-01-01`, to: `${y}-12-31` }; if (l === 'month') return { from: p + '-01', to: endOfMonth(p + '-01') };
  if (l === 'quarter') { const q = +p[6]; return { from: `${y}-${p2(q * 3 - 2)}-01`, to: endOfMonth(`${y}-${p2(q * 3)}-01`) }; }
  const a = addDays(startOfWeek(`${y}-01-04`, 1), (+p.slice(6) - 1) * 7); return { from: a, to: addDays(a, 6) };
}
export function shift(p, n) { const l = levelOf(p), a = spanOf(p).from; return periodOf(l, l === 'week' ? addDays(a, n * 7) : addMonths(a, n * { month: 1, quarter: 3, year: 12 }[l])); }
/** 往下拆一層：年→季、季→月、月→週、週→天 */
export function partsOf(p) {
  const l = levelOf(p), { from, to } = spanOf(p); if (l === 'week') return daysOf(from, to); if (l === 'year') return [1, 2, 3, 4].map((q) => `${p}-Q${q}`); if (l === 'quarter') return [0, 1, 2].map((i) => addMonths(from, i).slice(0, 7));
  const out = []; for (let d = addDays(startOfWeek(from, 1), 3); d <= to; d = addDays(d, 7)) if (d >= from) out.push(periodOf('week', d)); return out;
}
export const midOf = (p) => (levelOf(p) === 'week' ? addDays(spanOf(p).from, 3) : spanOf(p).from);
/** 上面的每一層，近的在前 */
export const aboveOf = (p) => ['month', 'quarter', 'year'].slice({ week: 0, month: 1, quarter: 2, year: 3 }[levelOf(p)]).map((l) => periodOf(l, midOf(p)));
export const isNow = (p) => { const s = spanOf(p), T = today(); return T >= s.from && T <= s.to; };
/** 走了多少，0 到 1 */
export const gone = (p) => { const { from, to } = spanOf(p), T = today(); return T < from ? 0 : T > to ? 1 : (diffDays(from, T) + 1) / (diffDays(from, to) + 1); };
export const rangeText = (p) => { const { from, to } = spanOf(p); return `${fmtShort(from)}–${fmtShort(to)}`; };
export const leftText = (p) => { const { from, to } = spanOf(p), T = today(), n = diffDays(T, to); return T < from ? `${diffDays(T, from)} 天後開始` : n < 0 ? '已經過去' : n === 0 ? '最後一天' : `還有 ${n} 天`; };
/** 完整的名字：2026 年、2026 第 4 季、2026 年 12 月、12/21 那週 */
export function nameOf(p) { const l = levelOf(p), y = p.slice(0, 4); return l === 'year' ? `${y} 年` : l === 'quarter' ? `${y} 第 ${p[6]} 季` : l === 'month' ? `${y} 年 ${+p.slice(5)} 月` : `${fmtShort(spanOf(p).from)} 那週`; }
/** 欄頭用的短名 */
export const shortOf = (p) => { const l = levelOf(p); return l === 'year' ? p : l === 'quarter' ? `第 ${p[6]} 季` : l === 'month' ? `${+p.slice(5)} 月` : rangeText(p); };
/** 從現在看過去的叫法；離太遠就用完整的名字 */
export function sayOf(p) { const l = levelOf(p), c = periodOf(l), i = [-1, 0, 1].find((n) => shift(c, n) === p); return i === undefined ? nameOf(p) : { year: ['去年', '今年', '明年'], quarter: ['上一季', '這一季', '下一季'], month: ['上個月', '這個月', '下個月'], week: ['上週', '這週', '下週'] }[l][i + 1]; }
