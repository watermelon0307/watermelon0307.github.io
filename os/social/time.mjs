// 時間的寫法，全部用使用者裝置的時區。參數收毫秒、ISO 字串或 Date。
const two = (n) => String(n).padStart(2, '0');
const D = (t) => (t instanceof Date ? t : new Date(t));
const DAY = 864e5, WEEK = ['日', '一', '二', '三', '四', '五', '六'];
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** 差幾天（今天 0、明天 1、昨天 -1）：照日期算，不是照 24 小時算 */
export const dayGap = (t, from = Date.now()) => Math.round((midnight(D(t)) - midnight(D(from))) / DAY);
export const clock = (t) => { const d = D(t); return two(d.getHours()) + ':' + two(d.getMinutes()); };
/** 2026-12-23：拿來當鍵、存進資料庫的日期 */
export const dayKey = (t = Date.now()) => { const d = D(t); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };
/** '2026-12-23' → 當地當天零點（毫秒）；不是日期回 NaN */
export const fromKey = (key) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || '')); if (!m) return NaN; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d.getTime() : NaN; };
export const weekday = (t) => '星期' + WEEK[D(t).getDay()];
export const weekShort = (t) => WEEK[D(t).getDay()];
/** 12 月 23 日（不是今年就加年份） */
export const date = (t) => { const d = D(t); return (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + ' 年 ') + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; };
export const fullDate = (t) => { const d = D(t); return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; };
/** 今天／明天／星期六／12 月 26 日 */
export const day = (t) => { const g = dayGap(t); return g === 0 ? '今天' : g === 1 ? '明天' : g === 2 ? '後天' : g === -1 ? '昨天' : g > 2 && g < 7 ? weekday(t) : date(t); };
/** 今天 14:30／星期六 14:30／12 月 26 日 14:30 */
export const at = (t) => day(t) + ' ' + clock(t);
/** 剛剛／5 分鐘前／3 小時前／昨天 14:30／12 月 3 日 */
export const ago = (t) => {
  const ms = Date.now() - D(t).getTime(), g = dayGap(t);
  if (ms < 60e3 && ms > -60e3) return '剛剛';
  if (ms < 0) return at(t);
  if (ms < 36e5) return Math.floor(ms / 60e3) + ' 分鐘前';
  if (g === 0 || ms < 6 * 36e5) return Math.floor(ms / 36e5) + ' 小時前';
  return g === -1 ? '昨天 ' + clock(t) : date(t);
};
/** 清單右邊的小時間：今天給時分、昨天、一週內給星期、其他給日期 */
export const stamp = (t) => { const g = dayGap(t); return g === 0 ? clock(t) : g === -1 ? '昨天' : g < 0 && g > -7 ? weekday(t) : date(t); };
/** 1 小時 20 分／45 分鐘／30 秒 */
export const span = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60), hh = Math.floor(m / 60), dd = Math.floor(hh / 24);
  if (dd) return dd + ' 天' + (hh % 24 ? ' ' + (hh % 24) + ' 小時' : '');
  if (hh) return hh + ' 小時' + (m % 60 ? ' ' + (m % 60) + ' 分' : '');
  return m ? m + ' 分鐘' : s + ' 秒';
};
/** 還有 3 天／還有 2 小時／已截止 */
export const left = (t, over = '已截止') => { const ms = D(t).getTime() - Date.now(); return ms <= 0 ? over : '還有 ' + (ms > 2 * DAY ? Math.floor(ms / DAY) + ' 天' : span(ms > 36e5 ? Math.floor(ms / 36e5) * 36e5 : ms)); };
/** 04:05、1:02:03：播放器與計時器 */
export const track = (sec) => { const s = Math.max(0, Math.floor(sec || 0)), hh = Math.floor(s / 3600); return (hh ? hh + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60); };
/** <input type="datetime-local"> 用的值，和反過來 */
export const toInput = (t, type = 'datetime-local') => (t == null || Number.isNaN(D(t).getTime()) ? '' : type === 'date' ? dayKey(t) : type === 'time' ? clock(t) : dayKey(t) + 'T' + clock(t));
export const fromInput = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime() : null; };
/** 每年都有的日子：下一次是哪天、還有幾天、第幾年。'2024-03-07'、'03-07' 都可以 */
export const yearly = (key) => {
  const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(String(key || '')); if (!m) return null;
  const n = new Date(), mk = (y) => { const d = new Date(y, +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d : new Date(y, 1, 28); };   // 2 月 29 日在平年算 28 日
  let d = mk(n.getFullYear()); if (midnight(d) < midnight(n)) d = mk(n.getFullYear() + 1);
  return { next: d.getTime(), days: dayGap(d), years: m[1] ? d.getFullYear() - +m[1] : null };
};
/** 一個月的格子（從星期日開始，補滿整週） */
export const monthGrid = (y, m) => {
  const first = new Date(y, m, 1), out = [], n = Math.ceil((first.getDay() + new Date(y, m + 1, 0).getDate()) / 7) * 7;
  for (let i = 0; i < n; i++) { const d = new Date(y, m, 1 - first.getDay() + i); out.push({ key: dayKey(d), day: d.getDate(), in: d.getMonth() === m, at: d.getTime() }); }
  return out;
};
