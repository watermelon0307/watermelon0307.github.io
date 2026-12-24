// 時間類的規則接下來是什麼時候。不碰畫面、不碰網路；算法跟資料庫的 warmth_link__flow_next 一樣（tools/link-test/flow.sql.test.mjs 拿隨機的規則互相對）。
// 照規則自己的時區算「牆上的時間」：每天 21:00 遇到日光節約時間還是 21:00。
const DAY = 864e5, HERE = Intl.DateTimeFormat().resolvedOptions().timeZone, clocks = new Map();
export const zone = HERE || 'Asia/Taipei';
function face(tz) {
  if (!clocks.has(tz)) { let f; try { f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch { f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } clocks.set(tz, f); }
  return clocks.get(tz);
}
/** 那個時區現在幾點，用同樣數字的 UTC 毫秒表示 */
export function wall(t, tz) { const o = {}; for (const p of face(tz).formatToParts(t)) o[p.type] = +p.value; return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute); }
/** 牆上的時間 → 真正的時刻。被日光節約時間跳過的算成往後的那一刻，重複的算第二次：跟 PostgreSQL 一樣 */
export function moment(w, tz) {
  const before = w - (wall(w - DAY, tz) - (w - DAY)), after = w - (wall(w + DAY, tz) - (w + DAY));
  return wall(after, tz) === w ? after : before;
}
const mins = (hm) => { const m = /^(\d{2}):(\d{2})$/.exec(hm || ''); return m ? +m[1] * 60 + +m[2] : 0; }, last = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
/** after 之後的每一次（毫秒）。on＝規則的「什麼時候」；選了日程的要看伺服器給的 due，這裡算不出來 */
export function nexts(on, after, { n = 3, until = Infinity } = {}) {
  const out = [], tz = on.tz || 'Asia/Taipei', at = mins(on.at) * 6e4, a = new Date(wall(after, tz)), y = a.getUTCFullYear(), mo = a.getUTCMonth(), d = a.getUTCDate();
  const put = (day) => { const t = moment(day + at, tz); if (t > after && t <= until && out.length < n) out.push(t); return t > until || out.length >= n; };
  if (on.t === 'time') {
    if (on.every === 'month') { for (let i = 0; i < 60; i++) { const f = new Date(Date.UTC(y, mo + i, 1)); if (put(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), Math.min(on.day, last(f.getUTCFullYear(), f.getUTCMonth()))))) break; } return out; }
    for (let i = 0; i < 400; i++) { const day = Date.UTC(y, mo, d + i); if (on.every === 'week' && !(on.days || []).includes(new Date(day).getUTCDay())) continue; if (put(day)) break; }
    return out;
  }
  if (on.t !== 'date' || on.item || !on.day) return out;
  const [yy, mm, dd] = on.day.split('-').map(Number), early = (on.before || 0) * DAY;
  if (!on.yearly) { put(Date.UTC(yy, mm - 1, dd) - early); return out; }
  for (let i = 0; i < 20; i++) if (put(Date.UTC(y + i, mm - 1, Math.min(dd, last(y + i, mm - 1))) - early)) break;
  return out;
}
