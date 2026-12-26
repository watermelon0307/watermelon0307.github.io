// 習慣的統計：每天做到幾成、一週一月的回顧、星期幾最順。全部從紀錄算，沒有的就寫沒有。
import { store } from '../../core/store.mjs';
import { today, addDays, diffDays, weekday, weekOf, startOfMonth, addMonths, daysOf } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { earned } from '../../core/leaf.mjs';
import { alive, doneOn, wants, firstDay, rateOf, awayOn, daysDone } from './data.mjs';
import { ISLES, isleOf } from './world.mjs';

/** 那天：排到幾個、做到幾個。一週幾次的只算有做的那幾天 */
export function dayOf(d, l = alive()) { let due = 0, ok = 0; for (const h of l) { if (d < firstDay(h)) continue; const y = doneOn(h, d); if (y) { ok++; due++; } else if (!h.paused && h.schedule?.type !== 'weekly' && wants(h, d)) due++; } return { d, due, ok, away: !!awayOn(d) }; }
export const levelOf = ({ due, ok }) => (!ok ? 0 : ok >= due ? 4 : ok / due >= 0.66 ? 3 : ok / due >= 0.33 ? 2 : 1);
/** 熱力圖：最近 n 週，一欄一週 */
export function heat(n = 18, l = alive()) { const first = settings.get('week.first', 1), T = today(), out = []; for (let i = n - 1; i >= 0; i--) out.push(weekOf(addDays(T, -7 * i), first).map((d) => (d > T ? null : dayOf(d, l)))); return out; }
export const spanOf = (type, d = today()) => { if (type === 'month') { const a = startOfMonth(d); return [a, addDays(addMonths(a, 1), -1)]; } const w = weekOf(d, settings.get('week.first', 1)); return [w[0], w[6]]; };
export const shift = (type, d, n) => (type === 'month' ? addMonths(startOfMonth(d), n) : addDays(d, 7 * n));
/** 一段時間的回顧 */
export function report(from, to, l = alive()) {
  const T = today(), end = to > T ? T : to; if (end < from) return null; const days = daysOf(from, end).map((d) => dayOf(d, l)), sum = (k) => days.reduce((n, x) => n + x[k], 0), due = sum('due') - (days.at(-1)?.d === T ? days.at(-1).due - days.at(-1).ok : 0), ok = sum('ok');
  const per = l.map((h) => ({ h, n: daysOf(from, end).filter((d) => doneOn(h, d)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n), by = [1, 2, 3, 4, 5, 6, 7].map((w) => { const x = days.filter((y) => weekday(y.d) === w && y.due); return { w, pct: x.length ? x.reduce((n, y) => n + y.ok, 0) / x.reduce((n, y) => n + y.due, 0) : null }; });
  return { from, to: end, days, ok, due, pct: due ? Math.min(100, Math.round((ok / due) * 100)) : null, full: days.filter((x) => x.due && x.ok === x.due).length, on: days.filter((x) => x.ok).length, away: days.filter((x) => x.away).length, leaf: earned(from, end), per, by, small: l.reduce((n, h) => n + Object.keys(h.small || {}).filter((d) => d >= from && d <= end).length, 0), isles: ISLES.map((x) => ({ ...x, n: per.filter((p) => isleOf(p.h) === x.id).reduce((n, p) => n + p.n, 0) })).filter((x) => x.n).sort((a, b) => b.n - a.n), fresh: store.where('habit', (h) => h.createdAt.slice(0, 10) >= from && h.createdAt.slice(0, 10) <= end) };
}
/** 哪幾個最近比較吃力（給管家建議調整用） */
export const heavy = (l = alive()) => l.filter((h) => !h.paused && diffDays(firstDay(h), today()) >= 10).map((h) => ({ h, r: rateOf(h, 21) })).filter((x) => x.r.all >= 4 && x.r.pct < 45).sort((a, b) => a.r.pct - b.r.pct);
export const steady = (l = alive()) => l.filter((h) => !h.paused && daysDone(h) >= 21).map((h) => ({ h, r: rateOf(h, 21) })).filter((x) => x.r.pct >= 90);
