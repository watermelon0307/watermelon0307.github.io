// 睡眠的時間換算：純計算。紀錄算在「醒來那天」；畫圖的位置用「離那天 0 點幾分鐘」，前一晚是負的。
import { addDays, atISO, dateOf, diffDays, diffMinutes, mins, minsToTime, timeOf } from '../../core/time.mjs';

export const QUALITY = [{ v: 'good', label: '好', icon: 'smile' }, { v: 'ok', label: '普通', icon: 'meh' }, { v: 'bad', label: '不好', icon: 'frown' }];
export const qualityName = (v) => QUALITY.find((q) => q.v === v)?.label || '';
export const pos = (iso, date) => diffDays(date, dateOf(iso)) * 1440 + mins(timeOf(iso));
export const clock = (m) => minsToTime(((Math.round(m) % 1440) + 1440) % 1440);

// 四個 HH:mm 換成真正的時刻：睡著晚於醒來就是前一天的事，上床不會晚於睡著，起床不會早於醒來
export function place(date, { bed, start, end, up }) {
  if (!start || !end) throw new Error('要有睡著和醒來兩個時間'); if (start === end) throw new Error('睡著和醒來是同一個時間，請改其中一個');
  const s = start < end ? date : addDays(date, -1);
  return { start: atISO(s, start), end: atISO(date, end), bed: bed ? atISO(bed <= start ? s : addDays(s, -1), bed) : null, up: up ? atISO(up >= end ? date : addDays(date, 1), up) : null };
}
export const asleep = (r) => Math.max(0, diffMinutes(r.start, r.end) - (r.awake || 0));
// 打錯時先擋下來：睡超過 20 小時多半是上午下午弄反
export function check(r) { const m = asleep(r), all = diffMinutes(r.start, r.end); if (all > 1200) throw new Error('這樣算起來睡了 20 小時以上，看一下時間是不是填反了'); if (m <= 0) throw new Error('中途醒著的時間比整晚還長，請再看一次'); if (Date.parse(r.end) > Date.now() + 60000) throw new Error('醒來的時間還沒到'); return m; }

const round5 = (n) => Math.round(n / 5) * 5;
const middle = (l) => { const s = [...l].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
// 還沒記的時候先擺哪裡：最近 7 次的中間值，沒有就 23:30–07:00
export function usualNight(list) { const l = list.slice(-7); return l.length ? { start: round5(middle(l.map((r) => pos(r.start, r.date)))), end: round5(middle(l.map((r) => pos(r.end, r.date)))) } : { start: -30, end: 420 }; }
export function averages(list) {
  if (!list.length) return null; const m = (f) => list.reduce((s, r) => s + f(r), 0) / list.length;
  return { n: list.length, sleep: m(asleep), start: m((r) => pos(r.start, r.date)), end: m((r) => pos(r.end, r.date)) };
}
// 一張圖的左右界：包住所有紀錄再留一點邊，最少 12 小時；刻度挑 2、3、4 小時一格，手機才不會擠在一起
export function domain(list, { pad = 100, least = 720, from, to } = {}) {
  const a = list.flatMap((r) => [pos(r.bed || r.start, r.date), pos(r.start, r.date)]), b = list.flatMap((r) => [pos(r.up || r.end, r.date), pos(r.end, r.date)]);
  let lo = Math.min(from ?? Infinity, ...(a.length ? a : [-30])) - pad, hi = Math.max(to ?? -Infinity, ...(b.length ? b : [420])) + pad; const lack = least - (hi - lo); if (lack > 0) { lo -= lack / 2; hi += lack / 2; }
  return [Math.floor(lo / 60) * 60, Math.ceil(hi / 60) * 60];
}
export function hours([lo, hi], step = hi - lo > 1080 ? 240 : hi - lo > 780 ? 180 : 120) { const out = []; for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push({ t, label: String((((t / 60) % 24) + 24) % 24) }); return out; }
