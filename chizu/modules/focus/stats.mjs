// 專注的統計：都從紀錄現算，改了紀錄數字就跟著變。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, addMonths, dateOf, timeOf, daysOf, startOfMonth, weekOf, mins, fmtDuration, WEEK, toDate } from '../../core/time.mjs';
import { ACT, ACT_IDS, actOf } from './acts.mjs';
import { allSessions } from './yard.mjs';

export const nameS = (s) => s.title || (s.taskId && store.get(s.taskId) ? titleOf(store.get(s.taskId)) : '') || '專注';
export const RANGES = [{ v: 'week', label: '週' }, { v: 'month', label: '月' }, { v: 'year', label: '年' }];
export function spanOf(type, d = today()) { if (type === 'year') return [d.slice(0, 4) + '-01-01', d.slice(0, 4) + '-12-31']; if (type === 'month') { const a = startOfMonth(d); return [a, addDays(addMonths(a, 1), -1)]; } const w = weekOf(d, settings.get('week.first', 1)); return [w[0], w[6]]; }
export const shift = (type, d, n) => (type === 'year' ? `${+d.slice(0, 4) + n}-01-01` : type === 'month' ? addMonths(startOfMonth(d), n) : addDays(d, 7 * n));
export const inSpan = (a, b) => allSessions().filter((s) => { const d = dateOf(s.startAt); return d >= a && d <= b; });
/** 這段時間的全部數字 */
export function report(type, d = today(), l = null) {
  const [a, b] = spanOf(type, d), T = today(), list = (l || inSpan(a, b)).slice().sort((x, y) => Date.parse(x.startAt) - Date.parse(y.startAt)), end = b > T ? T : b, days = end < a ? [] : daysOf(a, end), by = new Map(days.map((x) => [x, 0])), acts = {}, tasks = new Map(), hours = Array(24).fill(0); let sum = 0;
  for (const s of list) { const m = s.minutes || 0, k = dateOf(s.startAt), c = actOf(s), n = nameS(s); sum += m; by.set(k, (by.get(k) || 0) + m); acts[c] = (acts[c] || 0) + m; tasks.set(n, (tasks.get(n) || 0) + m); let h = mins(timeOf(s.startAt)), left = m; while (left > 0) { const part = Math.min(left, 60 - (h % 60)); hours[Math.floor(h / 60) % 24] += part; h += part; left -= part; } }
  const active = [...by.values()].filter((x) => x > 0).length, best = [...by].sort((x, y) => y[1] - x[1])[0];
  return { type, a, b, end, list, sum: Math.round(sum), n: list.length, active, days, by, avg: days.length ? Math.round(sum / days.length) : 0, acts: ACT_IDS.filter((k) => acts[k]).map((k) => ({ id: k, m: Math.round(acts[k]), p: sum ? acts[k] / sum : 0 })).sort((x, y) => y.m - x.m), tasks: [...tasks].sort((x, y) => y[1] - x[1]), hours, best: best?.[1] ? best : null, peak: peakOf(hours) };
}
/** 最常專注的兩小時 */
function peakOf(h) { let k = -1, v = 0; for (let i = 0; i < 24; i++) { const n = h[i] + h[(i + 1) % 24]; if (n > v) { v = n; k = i; } } return k < 0 ? null : { from: k, to: (k + 2) % 24, m: v }; }
export function bars(r) {
  if (r.type === 'year') return Array.from({ length: 12 }, (_, i) => { const k = `${r.a.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`; let n = 0; for (const [d, m] of r.by) if (d.startsWith(k)) n += m; return { 日期: `${i + 1}月`, 分鐘: Math.round(n), d: k + '-01' }; });
  return daysOf(r.a, r.b).map((d) => ({ 日期: r.type === 'week' ? '週' + WEEK[toDate(d).getDay()] : String(+d.slice(8)), 分鐘: Math.round(r.by.get(d) || 0), d }));
}
export function yearMap() { const T = today(), from = addDays(T, -364), m = {}; for (const s of allSessions()) { const d = dateOf(s.startAt); if (d >= from) m[d] = (m[d] || 0) + (s.minutes || 0); } return Object.entries(m).map(([date, value]) => ({ date, value: Math.round(value) })); }
const NAME = { week: '這週', month: '這個月', year: '這一年' };
/** 幾句話說完：照數字寫，不替人打分數 */
export function said(r, was) {
  if (!r.n) return '這段時間沒有紀錄。'; const l = [`專注 ${fmtDuration(r.sum)}，共 ${r.n} 段。`]; if (r.acts[0]) l.push(`最多時間在${ACT[r.acts[0].id].name}，佔 ${Math.round(r.acts[0].p * 100)}%。`); if (r.peak && r.n >= 3) l.push(`常在 ${r.peak.from}:00 到 ${r.peak.to}:00 之間。`); if (was?.n) { const d = r.sum - was.sum; l.push(Math.abs(d) < 10 ? '和上一段時間差不多。' : d > 0 ? `比上一段時間多 ${fmtDuration(d)}。` : `比上一段時間少 ${fmtDuration(-d)}，休息也很好。`); } return l.join('');
}
export function markdown(r, was) { return [`## 專注${{ week: '週報', month: '月報', year: '年報' }[r.type]}　${r.a} ～ ${r.end}`, '', said(r, was), '', ...r.acts.map((x) => `- ${ACT[x.id].name}：${fmtDuration(x.m)}（${Math.round(x.p * 100)}%）`), '', ...(r.tasks.length ? ['**做了什麼**', ...r.tasks.slice(0, 8).map(([k, m]) => `- ${k}：${fmtDuration(Math.round(m))}`)] : [])].join('\n').trim(); }
export const rowsOf = (l) => [['日期', '開始', '結束', '分鐘', '做什麼', '類型', '方式', '備註'], ...l.map((s) => [dateOf(s.startAt), timeOf(s.startAt), s.endAt ? timeOf(s.endAt) : '', s.minutes, nameS(s), ACT[actOf(s)].name, s.type === 'manual' ? '補記' : '計時', s.note || ''])];
export { NAME };
