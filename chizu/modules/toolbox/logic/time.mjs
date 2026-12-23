// 時間戳：什麼寫法都收（秒、毫秒、ISO、2026/12/23 10:00），換成各種寫法。純函式。
import { zonedToISO, isoToZoned } from '../../../cal/tz.mjs';

const pad = (n, w = 2) => String(n).padStart(w, '0');
/** 讀一個時間 → { ms, kind }；看不懂回 null。沒寫時區的照 tz 算。 */
export function readTime(text, tz) {
  const s = String(text ?? '').trim().normalize('NFKC'); if (!s) return null;
  const n = /^-?\d{1,19}$/.exec(s);
  if (n) { const digits = s.replace('-', '').length, v = Number(s); const [k, kind] = digits <= 11 ? [1000, '秒'] : digits <= 14 ? [1, '毫秒'] : digits <= 17 ? [.001, '微秒'] : [.000001, '奈秒']; return ok(v * k, kind); }
  const d = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:[T\s]+(\d{1,2})[:點](\d{2})?(?::(\d{2})(?:\.(\d{1,9}))?)?)?\s*(Z|UTC|GMT|[+-]\d{2}:?\d{2})?$/i.exec(s);
  if (d) {
    const [, y, m, day, h = '0', mi, sec, frac, zone] = d, date = `${y}-${pad(m)}-${pad(day)}`; if (+m > 12 || +day > 31 || +h > 23 || +(mi || 0) > 59) return null;
    const tail = (Number(sec || 0)) * 1000 + (frac ? Number(('0.' + frac)) * 1000 : 0);
    if (zone) { const z = /^[+-]/.test(zone) ? zone.replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2') : 'Z'; return ok(Date.parse(`${date}T${pad(h)}:${pad(mi || 0)}:00${z}`) + tail, '日期'); }
    return ok(Date.parse(zonedToISO(date, `${pad(h)}:${pad(mi || 0)}`, tz)) + tail, '日期');
  }
  const free = /[a-z]{3}/i.test(s) ? Date.parse(s) : NaN; return Number.isNaN(free) ? null : ok(free, '日期');
}
const ok = (ms, kind) => (Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? { ms: Math.trunc(ms), kind } : null);
const WEEK = '日一二三四五六';
/** 一個時刻的各種寫法：[{ id, name, value }] */
export function timeForms(ms, tz) {
  const d = new Date(ms), z = isoToZoned(d.toISOString(), tz), sec = pad(d.getUTCSeconds()), clock = `${z.time.slice(0, 5)}:${sec}`, start = Date.UTC(+z.date.slice(0, 4), 0, 1), day = Math.round((Date.parse(z.date + 'T00:00:00Z') - start) / 864e5) + 1;
  return [
    { id: 'local', name: '這個時區', value: `${z.date.replace(/-/g, '/')} ${clock}` }, { id: 'sec', name: 'Unix 秒', value: String(Math.floor(ms / 1000)) }, { id: 'ms', name: 'Unix 毫秒', value: String(ms) },
    { id: 'iso', name: 'ISO 8601', value: `${z.date}T${clock}${z.offset}` }, { id: 'utc', name: 'UTC', value: d.toISOString().replace(/\.000Z$/, 'Z') }, { id: 'http', name: 'HTTP 標頭', value: d.toUTCString() },
    { id: 'week', name: '星期', value: `星期${WEEK[new Date(z.date + 'T00:00:00Z').getUTCDay()]}・一年的第 ${day} 天` }
  ];
}
export function agoText(ms, now) { const s = Math.round((now - ms) / 1000), a = Math.abs(s), t = a < 60 ? `${a} 秒` : a < 3600 ? `${Math.round(a / 60)} 分鐘` : a < 86400 ? `${Math.round(a / 360) / 10} 小時` : a < 86400 * 60 ? `${Math.round(a / 86400)} 天` : a < 86400 * 730 ? `${Math.round(a / 2629800)} 個月` : `${Math.round(a / 3155760) / 10} 年`; return s === 0 ? '現在' : s > 0 ? t + '前' : t + '後'; }
