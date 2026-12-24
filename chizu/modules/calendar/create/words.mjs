// 日程的說法：什麼時候、多久、重複、提醒。卡片、提示、確認都用同一套，讀起來才像同一個人在說話。
import { dateOf, timeOf, fmtRelDay, fmtDuration, diffMinutes, diffDays, addDays, weekday, today, WEEK, toDate } from '../../../core/time.mjs';
import { isoToZoned } from '../../../cal/tz.mjs';
import { describe } from '../../../cal/recur.mjs';
import { isDayOff } from '../../../nl/holiday.mjs';
import { calTz } from '../../../core/agenda.mjs';

// 日程存的是它自己時區的時間；畫面一律換成現在看的時區再說
export const localDay = (iso, tz = calTz()) => (String(iso).length === 10 ? iso : isoToZoned(iso, tz)?.date || dateOf(iso));
export const localTime = (iso, tz = calTz()) => (String(iso).length === 10 ? null : isoToZoned(iso, tz)?.time || timeOf(iso));

export const daysBetween = (a, b) => Array.from({ length: Math.max(0, diffDays(a, b)) + 1 }, (_, i) => addDays(a, i));
export const md = (d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
export const weekName = (d) => '週' + WEEK[toDate(d).getDay()];
// 近的說「明天 12/24」，遠的說「1/5 週二」
export function sayDay(d, { plain = false } = {}) {
  const near = Math.abs(diffDays(today(), d)) < 3, year = d.slice(0, 4) === today().slice(0, 4) ? '' : d.slice(0, 4) + '/';
  return plain || !near ? `${year}${md(d)} ${weekName(d)}` : `${fmtRelDay(d)} ${md(d)}`;
}
export function saySpan(a, b, tz = calTz()) {
  const d1 = localDay(a, tz), d2 = localDay(b, tz), t1 = localTime(a, tz), t2 = localTime(b, tz);
  if (!t1) return d1 === d2 || !d2 ? '整天' : `到 ${sayDay(d2)}，共 ${diffDays(d1, d2) + 1} 天`;
  if (d1 === d2 || (t2 === '00:00' && diffDays(d1, d2) === 1)) return `${t1} – ${t2 === '00:00' ? '24:00' : t2}`;
  return `${t1} – ${sayDay(d2)} ${t2}`;
}
// 一句話說完什麼時候：「明天 12/24 16:00 – 17:00」
export const sayWhen = (o, tz) => `${sayDay(localDay(o.startAt, tz))} ${saySpan(o.startAt, o.endAt, tz)}`;
export const sayStart = (iso, tz) => { const t = localTime(iso, tz); return sayDay(localDay(iso, tz)) + (t ? ' ' + t : ''); };
export const sayLength = (o) => (String(o.startAt).length === 10 ? '' : fmtDuration(diffMinutes(o.startAt, o.endAt)));
// 自己挑的例外；「國定假日跳過」算出來的那些不用一天一天念
export const skippedDays = (f) => (f.exceptionDates || []).filter((d) => !f.skipHolidays || !isDayOff(d));
export const sayExcept = (f) => { const l = skippedDays(f); return [f.skipHolidays && '國定假日跳過', l.length > 2 ? `有 ${l.length} 天不用` : l.length && `${l.map(md).join('、')} 不用`].filter(Boolean).join('，'); };
/** 重複的完整說法：「每個平日，國定假日跳過」。 */
export const sayRule = (f) => (f.recurrence ? [sayRepeat(f.recurrence), sayExcept(f)].filter(Boolean).join('，') : '');
export const sayRepeat = (rule) => { if (!rule) return ''; try { return describe(rule); } catch { return '重複'; } };
export const sayRemind = (m) => (m === 0 ? '開始時' : m < 0 ? `開始後 ${fmtDuration(-m)}` : m % 1440 === 0 ? `提前 ${m / 1440} 天` : m % 60 === 0 ? `提前 ${m / 60} 小時` : `提前 ${m} 分鐘`);
export const isWorkday = (d) => weekday(d) < 6;
export const STATUS = { scheduled: '還沒開始', started: '進行中', done: '已完成', cancelled: '已取消' };
export const FLEX = { fixed: '固定', flexible: '彈性', tentative: '暫定' };
export const BUSY = { busy: '忙碌', free: '有空', tentative: '暫定' };
export const PRIO = { low: '低', normal: '普通', high: '高', critical: '重要' };
export const SHARE = { private: '只有我', people: '指定的人', shared: '可以分享' };
