// 健康的提醒：全部預設關。鎖定畫面看得到的字一律中性，不寫藥名、週期、診所。
// 喝水、週期避開安靜時段；睡前和用藥是使用者自己訂的時間，要準時，所以標成 urgent（不然整個 App 的安靜時段會把它們留到隔天早上）。
// 喝水、睡前、週期合起來有每天上限，用藥不算。
import { addDays, atISO, mins, minsToTime, today, weekday, ymd } from '../../core/time.mjs';
import { dosesOn, drank, guessNext, lastWater, periods, prefs, takeDose } from './data.mjs';

export const MOST = 24;                                                             // 一天最多幾次，設定畫面和芝芝用同一個上限
const STALE = 15 * 60000;                                                           // 錯過一刻鐘以上的喝水、睡前就算了，不要一打開跳出一長串
export const inQuiet = (time, q) => { const n = mins(time), a = mins(q.from), b = mins(q.to); return a === b ? false : a < b ? n >= a && n < b : n >= a || n < b; };
// 固定的格子：間隔算出來超過上限，就把次數平均分在時段裡
export function waterSlots({ from, to, every }, max) { const a = mins(from), b = mins(to); if (b <= a || max < 1) return []; const n = Math.min(max, Math.floor((b - a) / every)), step = Math.floor((b - a) / every) <= max ? every : (b - a) / n; return Array.from({ length: n }, (_, i) => minsToTime(Math.round(a + step * (i + 1)))); }

export function dayPlan(date, p, { now = Date.now() } = {}) {
  const r = p.remind, soft = [], hard = [], at = (time) => Date.parse(atISO(date, time)), ok = (time) => !inQuiet(time, r.quiet), fresh = (t) => t > now - STALE, open = '#/health', isToday = date === today();
  if (r.bed.on && fresh(at(r.bed.at))) soft.push({ key: `health:bed:${date}`, at: at(r.bed.at), title: '今天先到這裡', body: '你設定的睡前時間到了', icon: 'moon', tone: 'sea', open, urgent: true, rank: 0 });
  if (r.cycle.on && periods().length) { const g = guessNext(date); if (g.ok && addDays(g.next.from, -r.cycle.before) === date && ok('09:30')) soft.push({ key: `health:c:${g.next.from}`, at: at('09:30'), title: '一則你設定的提醒', body: '打開來看', icon: 'calendar-check', open: '#/health/cycle', rank: 0 }); }
  if (r.water.on && r.water.skip !== date && r.water.days.includes(weekday(date)) && !(isToday && p.goal && drank(date) >= p.goal)) {
    const last = isToday ? Date.parse(lastWater(date)?.at || 0) : 0;
    // 彈性：剛喝過就跳過這一格，不用一直被叫
    for (const time of waterSlots(r.water, r.max - soft.length)) { const t = at(time); if (ok(time) && fresh(t) && t - last > r.water.every * 40000) soft.push({ key: `health:w:${date}:${time}`, at: t, title: '喝口水吧', body: '', icon: 'glass-water', tone: 'sea', open: '#/health', rank: 1, actions: [{ id: 'drink', label: '喝了一杯', run: async () => { const d = await import('./data.mjs'); d.addWater(); } }] }); }
  }
  if (r.med.on) { const by = new Map(); for (const d of dosesOn(date)) if (!d.done) by.set(d.time, [...(by.get(d.time) || []), d]); for (const [time, l] of by) hard.push({ key: `health:m:${date}:${time}`, at: at(time), title: '一則你設定的提醒', body: '打開來看今天的紀錄', icon: 'bell', open: '#/health/meds', urgent: true, actions: [{ id: 'done', label: l.length > 1 ? `${l.length} 項都做好了` : '做好了', run: () => l.forEach((d) => takeDose(d.med, { date, time })) }] }); }
  return [...hard, ...soft.sort((a, b) => a.rank - b.rank || a.at - b.at).slice(0, r.max)];
}
export function list({ from, to }) { const p = prefs(), out = [], r = p.remind; if (!r.water.on && !r.bed.on && !r.cycle.on && !r.med.on) return out; for (let d = ymd(new Date(from)); Date.parse(atISO(d, '00:00')) <= to; d = addDays(d, 1)) out.push(...dayPlan(d, p)); return out; }
