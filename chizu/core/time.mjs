// 日期時間小工具。日期一律用 'YYYY-MM-DD'、時刻用 'HH:mm'、有時刻的時間點用帶時差的 ISO 字串。
const p2 = (n) => String(n).padStart(2, '0');
export const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
export const MIN = 60000, HOUR = 3600000, DAY = 86400000;

export const localTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei'; } catch { return 'Asia/Taipei'; } };
export const ymd = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const hm = (d = new Date()) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const today = () => ymd();
export const nowISO = () => toISO(new Date());

// Date → 帶本機時差的 ISO（規格裡的格式：2026-12-24T15:00:00+08:00）
export function toISO(d) {
  const off = -d.getTimezoneOffset(), a = Math.abs(off);
  return `${ymd(d)}T${hm(d)}:${p2(d.getSeconds())}${off < 0 ? '-' : '+'}${p2(Math.floor(a / 60))}:${p2(a % 60)}`;
}
// 'YYYY-MM-DD' 或 ISO → Date（純日期當成本機的零點，不會被當成 UTC）
export function toDate(v) {
  if (v instanceof Date) return v;
  if (typeof v === 'number') return new Date(v);
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const d = m ? new Date(+m[1], m[2] - 1, +m[3]) : new Date(v);
  return isNaN(d) ? null : d;
}
export const at = (date, time = '00:00') => { const d = toDate(date), [h, m] = time.split(':').map(Number); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m || 0); };
export const atISO = (date, time) => toISO(at(date, time));
// 看不懂的時間：dateOf 給空字、timeOf 給 null，畫面少一行字就好，不要整頁打不開
export const dateOf = (v) => { if (typeof v === 'string' && v.length === 10) return v; const d = toDate(v); return d ? ymd(d) : ''; };
export const timeOf = (v) => { if (typeof v === 'string' && v.length === 10) return null; const d = toDate(v); return d ? hm(d) : null; };
export const hasTime = (v) => typeof v === 'string' && v.length > 10;
// 真的有這一天、這個時間（2027-02-30、25:99 這種只有格式對的不算）。模型或別人給的日期一律先過這關
export const isDate = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); if (!m) return false; const d = new Date(+m[1], m[2] - 1, +m[3]); return d.getFullYear() === +m[1] && d.getMonth() === m[2] - 1 && d.getDate() === +m[3]; };
export const isTime = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '');

export function addDays(date, n) { const d = toDate(date); return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); }
export function addMonths(date, n) {
  const d = toDate(date), last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return ymd(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)));
}
export const addMinutes = (v, n) => toISO(new Date(toDate(v).getTime() + n * MIN));
export const diffDays = (a, b) => { const x = toDate(dateOf(a)), y = toDate(dateOf(b)); return x && y ? Math.round((y - x) / DAY) : NaN; };
export const diffMinutes = (a, b) => Math.round((toDate(b) - toDate(a)) / MIN);
export const weekday = (date) => toDate(date).getDay() || 7;                         // 1＝週一 … 7＝週日
export const startOfWeek = (date, first = 1) => addDays(date, -((weekday(date) - first + 7) % 7));
export const startOfMonth = (date) => dateOf(date).slice(0, 8) + '01';
export const endOfMonth = (date) => { const d = toDate(date); return ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
export const daysOf = (from, to) => { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };
export const weekOf = (date, first = 1) => { const s = startOfWeek(date, first); return daysOf(s, addDays(s, 6)); };
export const monthGrid = (date, first = 1) => { const s = startOfWeek(startOfMonth(date), first); const e = addDays(startOfWeek(endOfMonth(date), first), 6); return daysOf(s, e); };
export const isWeekend = (date) => weekday(date) > 5;
export function weekNumber(date) { const d = toDate(date), t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 4 - (d.getDay() || 7)); return Math.ceil(((t - new Date(t.getFullYear(), 0, 1)) / DAY + 1) / 7); }

// ---- 顯示 ----
export const fmtDate = (v, { year = false, week = true } = {}) => { const d = toDate(v); if (!d) return ''; const y = year || d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '年' : ''; return `${y}${d.getMonth() + 1}月${d.getDate()}日${week ? `・星期${WEEK[d.getDay()]}` : ''}`; };
export const fmtShort = (v) => { const d = toDate(v); return d ? `${d.getMonth() + 1}/${d.getDate()}` : ''; };
export function fmtRelDay(v) {
  const d = toDate(v); if (!d) return '';
  const n = diffDays(today(), v);
  if (n === 0) return '今天'; if (n === 1) return '明天'; if (n === 2) return '後天'; if (n === -1) return '昨天'; if (n === -2) return '前天';
  if (n > 0 && n < 7) return (weekday(v) > weekday(today()) ? '週' : '下週') + WEEK[d.getDay()];
  if (d.getFullYear() === new Date().getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}
export function fmtAgo(v) {
  if (!toDate(v)) return ''; const s = (Date.now() - toDate(v)) / 1000;
  if (s < 45) return '剛剛'; if (s < 3600) return Math.round(s / 60) + ' 分鐘前'; if (s < 86400 && dateOf(v) === today()) return Math.round(s / 3600) + ' 小時前';
  return fmtRelDay(v) + (hasTime(v) && Math.abs(diffDays(today(), v)) < 2 ? ' ' + timeOf(v) : '');
}
export function fmtDuration(min) { min = Math.round(min); if (min < 60) return `${min} 分鐘`; const h = Math.floor(min / 60), m = min % 60; return m ? (m === 30 ? `${h} 個半小時` : `${h} 小時 ${m} 分`) : `${h} 小時`; }
export const fmtClock = (sec) => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60; return (h ? h + ':' + p2(m) : m) + ':' + p2(s); };
export function fmtRange(a, b, allDay) {
  if (!toDate(a)) return ''; if (b && !toDate(b)) b = null; if (allDay) return !b || dateOf(a) === dateOf(b) ? '整天' : `${fmtShort(a)} – ${fmtShort(b)}`;
  if (!b) return timeOf(a);
  return dateOf(a) === dateOf(b) ? `${timeOf(a)} – ${timeOf(b)}` : `${timeOf(a)} – ${fmtShort(b)} ${timeOf(b)}`;
}
export function greeting(d = new Date()) { const h = d.getHours(); return h < 5 ? '夜深了' : h < 11 ? '早安' : h < 14 ? '午安' : h < 18 ? '下午好' : h < 23 ? '晚安' : '夜深了'; }
export const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
export const minsToTime = (n) => `${p2(Math.floor(n / 60) % 24)}:${p2(Math.round(n) % 60)}`;
