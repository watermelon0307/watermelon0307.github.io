// 追番的時間：首播日＋星期幾幾點 → 現在播到第幾集、下一集什麼時候、這週有哪些。純函式。
// 深夜檔可以寫 25:30：日本的說法，算前一天的節目，實際播出是隔天凌晨。
import { DAY, addDays, diffDays, startOfWeek, toDate, weekday, ymd } from '../../core/time.mjs';

const clock = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m && +m[1] < 30 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
/** 沒寫首播日時用星期幾推一個最近的 */
export function airStart(x) { if (x.firstAir) return x.firstAir; return null; }
export const startMs = (date, time) => { const d = toDate(date); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, clock(time) ?? 12 * 60).getTime(); };
/** → { latest 播到第幾集, next 下一集的時間（毫秒）, nextNo, over 播完了, day 星期幾 }；沒有在播的回 null */
export function airOf(x, now = Date.now()) {
  const from = airStart(x); if (!from && !x.airDay) return null;
  if (!from) { const t = new Date(now); for (let i = 0; i < 8; i++) { const d = addDays(ymd(t), i); if (weekday(d) === x.airDay) { const ms = startMs(d, x.airTime); if (ms > now) return { latest: null, next: ms, nextNo: null, over: false, day: x.airDay }; } } return null; }
  const first = startMs(from, x.airTime), gone = Number(x.airGap) || 0, n = now < first ? 0 : Math.floor((now - first) / (7 * DAY)) + 1 - gone, latest = Math.max(0, x.total ? Math.min(x.total, n) : n), over = !!x.total && n >= x.total;
  return { latest, next: over ? null : first + Math.max(0, n + gone) * 7 * DAY, nextNo: over ? null : latest + 1, over, day: weekday(from) };
}
/** 還有幾集沒追上；不知道播到哪就是 0 */
export function behind(x, now) { const a = airOf(x, now); return a?.latest ? Math.max(0, a.latest - (x.at || 0)) : 0; }
/** 這週每天更新什麼 → [{ date, list:[{ item, time, no }] }] */
export function weekOf(items, today, now = Date.now()) {
  const from = startOfWeek(today); return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i), list = []; for (const x of items) { const f = airStart(x), day = f ? weekday(f) : x.airDay; if (day !== weekday(date)) continue; if (f) { const no = Math.floor(diffDays(f, date) / 7) + 1 - (Number(x.airGap) || 0); if (no < 1 || (x.total && no > x.total)) continue; list.push({ item: x, time: x.airTime || '', no }); } else list.push({ item: x, time: x.airTime || '', no: null }); }
    return { date, past: startMs(date, '23:59') < now, list: list.sort((a, b) => (clock(a.time) ?? 0) - (clock(b.time) ?? 0)) };
  });
}
/** '2026-10-03' → '2026 秋'；一月冬番、四月春番、七月夏番、十月秋番 */
export function seasonOf(date) { const m = /^(\d{4})-(\d\d)/.exec(date || ''); if (!m) return ''; const q = Math.floor((+m[2] - 1) / 3); return `${m[1]} ${'冬春夏秋'[q]}`; }
export const nextText = (a, now = Date.now()) => { if (!a?.next) return a?.over ? '播完了' : ''; const d = new Date(a.next), left = diffDays(ymd(new Date(now)), ymd(d)), hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; return `${left === 0 ? '今天' : left === 1 ? '明天' : left < 7 ? '週' + '日一二三四五六'[d.getDay()] : `${d.getMonth() + 1}/${d.getDate()}`} ${hm}${a.nextNo ? ` 第 ${a.nextNo} 集` : ' 更新'}`; };
