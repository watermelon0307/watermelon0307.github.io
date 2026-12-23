// 行程 → 行事曆檔（.ics）。只有計算，不碰畫面。
// 時間寫成「浮動時間」（不帶時區）：行程上的 09:30 是當地的 09:30，帶著手機飛過去也不會跑掉。
import { fromKey, dayKey } from '../social/time.mjs';

const esc = (t) => String(t ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n?|\n/g, '\\n').replace(/[\u0000-\u0009\u000B-\u001F]/g, '');
const enc = new TextEncoder();
/** 一行最多 75 個位元組，超過要折（不能從一個字中間切開） */
export function fold(line) {
  const out = []; let cur = '', n = 0;
  for (const c of line) { const b = enc.encode(c).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += c; n += b; }
  out.push(cur); return out.join('\r\n ');
}
const flat = (key) => key.replace(/-/g, '');
export const addDays = (key, n) => { const d = new Date(fromKey(key)); return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
/** 這趟的每一天：['2027-03-12', …]。沒有日期是空的；最長 60 天 */
export function daysOf(from, to) { const a = fromKey(from), b = fromKey(to || from), out = []; if (Number.isNaN(a) || Number.isNaN(b)) return out; for (let k = from, i = 0; i < 60 && fromKey(k) <= b; i++, k = addDays(k, 1)) out.push(k); return out; }
const hour = (day, t, add = 0) => { const [h, m] = t.split(':').map(Number), d = new Date(fromKey(day)); d.setHours(h, m + add); const p = (x) => String(x).padStart(2, '0'); return flat(dayKey(d)) + 'T' + p(d.getHours()) + p(d.getMinutes()) + '00'; };

/** trip、stops 是 store 裡的東西（stops 照顯示的順序）。沒有時間的景點收進那一天的說明裡 */
export function ics({ trip, stops, now = Date.now() }) {
  const stamp = new Date(now).toISOString().replace(/[-:]|\.\d+/g, ''), out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WARMTH//Travel//ZH', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + esc(trip.title)];
  const event = (id, lines) => out.push('BEGIN:VEVENT', 'UID:' + id + '@warmth', 'DTSTAMP:' + stamp, ...lines.filter(Boolean), 'END:VEVENT');
  const d = trip.data, days = daysOf(d.from, d.to);
  if (days.length) event(trip.id, ['DTSTART;VALUE=DATE:' + flat(days[0]), 'DTEND;VALUE=DATE:' + flat(addDays(days[days.length - 1], 1)), 'SUMMARY:' + esc(trip.title), trip.body && 'DESCRIPTION:' + esc(trip.body), 'TRANSP:TRANSPARENT']);
  days.forEach((day, i) => {
    const list = stops.filter((s) => s.data.day === day), loose = list.filter((s) => !s.data.t);
    if (loose.length) event(trip.id + '-' + flat(day), ['DTSTART;VALUE=DATE:' + flat(day), 'DTEND;VALUE=DATE:' + flat(addDays(day, 1)), 'SUMMARY:' + esc(trip.title + ' ' + (d.days?.[day] || '第 ' + (i + 1) + ' 天')), 'DESCRIPTION:' + esc(loose.map((s) => s.title + (s.data.how ? '（' + s.data.how + '）' : '')).join('\n')), 'TRANSP:TRANSPARENT']);
    for (const s of list) if (s.data.t) event(s.id, ['DTSTART:' + hour(day, s.data.t), 'DTEND:' + hour(day, s.data.t, s.data.mins || 60), 'SUMMARY:' + esc(s.title), 'LOCATION:' + esc(s.data.addr || s.title), (s.data.how || s.body || s.data.url) && 'DESCRIPTION:' + esc([s.data.how, s.body, s.data.url].filter(Boolean).join('\n'))]);
  });
  out.push('END:VCALENDAR'); return out.map(fold).join('\r\n') + '\r\n';
}
