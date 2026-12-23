// 時間範圍：一個開關，整頁一起換。跟「上一段的同樣天數」比，不拿還沒過完的這週去比整個上週。
import { today, addDays, diffDays } from '../../core/time.mjs';
export const RANGES = [{ v: 'today', label: '今天' }, { v: 'week', label: '這週' }, { v: 'month', label: '這個月' }, { v: 'quarter', label: '這季' }, { v: 'year', label: '今年' }, { v: 'custom', label: '自訂' }];
const pad = (n) => String(n).padStart(2, '0'), first = (y, m) => { const d = new Date(y, m, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; }, dow = (d) => (new Date(d + 'T12:00').getDay() + 6) % 7, min = (a, b) => (a < b ? a : b);
export function rangeOf(id = 'week', custom = null, now = today()) {
  const [y, m] = now.split('-').map(Number), q = Math.floor((m - 1) / 3) * 3; let from, to, pf, pt, vs;
  if (id === 'today') { from = to = now; pf = pt = addDays(now, -1); vs = '昨天'; } else if (id === 'month') { from = first(y, m - 1); to = addDays(first(y, m), -1); pf = first(y, m - 2); pt = addDays(from, -1); vs = '上個月這時候'; } else if (id === 'quarter') { from = first(y, q); to = addDays(first(y, q + 3), -1); pf = first(y, q - 3); pt = addDays(from, -1); vs = '上一季這時候'; } else if (id === 'year') { from = first(y, 0); to = `${y}-12-31`; pf = first(y - 1, 0); pt = `${y - 1}-12-31`; vs = '去年這時候'; }
  else if (id === 'custom' && custom?.from && custom?.to) { from = min(custom.from, custom.to); to = custom.from > custom.to ? custom.from : custom.to; const n = diffDays(from, to) + 1; pf = addDays(from, -n); pt = addDays(from, -1); vs = '前一段'; } else { id = 'week'; from = addDays(now, -dow(now)); to = addDays(from, 6); pf = addDays(from, -7); pt = addDays(from, -1); vs = '上週這時候'; }
  const until = min(to, now) < from ? from : min(to, now), days = diffDays(from, to) + 1; return { id, from, to, until, vs, days, now, prev: { from: pf, to: pt, until: min(pt, addDays(pf, diffDays(from, until))) }, bucket: days <= 45 ? 'day' : days <= 190 ? 'week' : 'month' };
}
export const inside = (d, r, end = r.until) => !!d && d >= r.from && d <= end;
export const keyOf = (d, bucket) => (bucket === 'month' ? d.slice(0, 7) : bucket === 'week' ? addDays(d, -dow(d)) : d);
const W = '一二三四五六日';
/** 橫軸的每一格。看「今天」時一根長條沒有意義，改成最近七天、今天標出來 */
export function slots(r) {
  const from = r.id === 'today' ? addDays(r.to, -6) : r.from, out = []; for (let d = from; d <= r.to; d = addDays(d, 1)) { const key = keyOf(d, r.bucket); if (out.at(-1)?.key !== key) out.push({ key, from: d, name: r.days <= 7 ? (r.id === 'today' && d === r.to ? '今天' : '週' + W[dow(d)]) : r.bucket === 'month' ? `${+key.slice(5)}月` : `${+key.slice(5, 7)}/${+key.slice(8)}` }); } return out;
}
/** 每一格加起來。還沒到的日子留空，不畫成 0；ahead 是像行程那種未來也有數字的 */
export function spread(r, rows, { date = (x) => x.date, value = () => 1, ahead } = {}) { const m = new Map(); for (const x of rows) { const d = date(x); if (d) { const k = keyOf(d, r.bucket); m.set(k, (m.get(k) || 0) + value(x)); } } return slots(r).map((s) => ({ name: s.name, value: m.get(s.key) ?? (!ahead && s.from > r.now ? null : 0) })); }
