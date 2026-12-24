// 提醒中心的算法：鬧鐘哪幾天會響、接下來的提醒怎麼分組。只算時間，不碰畫面和資料庫。
// 鬧鐘 { title, time:'07:00', days:[1–7]（空的＝只響一次）, date（只響一次的是哪一天）, on, sound, snooze }
import { DAY, WEEK, addDays, at, fmtDuration, fmtRelDay, fmtShort, hm, weekday, ymd } from '../../core/time.mjs';

export const EVERYDAY = [1, 2, 3, 4, 5, 6, 7], WORKDAYS = [1, 2, 3, 4, 5], WEEKEND = [6, 7];
const equal = (a, b) => a.length === b.length && a.every((d, i) => d === b[i]);
export const tidyDays = (days) => [...new Set([].concat(days || []).map(Number).filter((d) => d >= 1 && d <= 7))].sort((a, b) => a - b);
/** 每天、平日、週末、每週一三五；不重複就是空字串 */
export function daysText(days) { const d = tidyDays(days); return !d.length ? '' : d.length === 7 ? '每天' : equal(d, WORKDAYS) ? '平日' : equal(d, WEEKEND) ? '週末' : `每週${d.map((n) => WEEK[n % 7]).join(d.length > 1 ? '、' : '')}`; }
/** 早上 7:00、晚上 10:30 */
export function sayTime(time) { const [h, m] = String(time).split(':').map(Number), part = h < 5 ? '凌晨' : h < 11 ? '早上' : h < 13 ? '中午' : h < 18 ? '下午' : '晚上'; return `${part} ${h > 12 ? h - 12 : h || 12}:${String(m || 0).padStart(2, '0')}`; }

/** 只響一次的：這個時刻下一次是哪一天 */
export const nextDay = (time, now = new Date()) => { const d = ymd(now); return +at(d, time) > +now ? d : addDays(d, 1); };
export const keyOf = (a, date) => `alarm:${a.id}:${date}`;
/** from 到 to（毫秒）之間會響的每一次 → [{ date, t }] */
export function ringsIn(a, from, to) {
  const once = !a.days?.length, out = []; if (!a.time || (once && !a.date)) return out;
  if (once) { const t = +at(a.date, a.time); return t >= from && t <= to ? [{ date: a.date, t }] : out; }
  for (let d = ymd(new Date(from)); +at(d, '00:00') <= to; d = addDays(d, 1)) { const t = +at(d, a.time); if (a.days.includes(weekday(d)) && t >= from && t <= to) out.push({ date: d, t }); }
  return out;
}
/** 下一次會響是什麼時候 → { date, t }｜null（關著的、已經響過的） */
export function nextRing(a, now = Date.now(), skipped = () => false) { return a.on === false ? null : ringsIn(a, now + 1, a.days?.length ? now + 15 * DAY : Infinity).find((r) => !skipped(keyOf(a, r.date))) || null; }
export const isLive = (a, now) => !!nextRing(a, now);
/** 「平日」「明天」「響過了」 */
export function whenText(a, now = Date.now()) { return daysText(a.days) || (!a.date ? '只響一次' : +at(a.date, a.time) <= now ? '響過了' : fmtRelDay(a.date)); }
export const nameOf = (a) => (a.title || '').trim() || '鬧鐘';
/** 照時刻排；同一個時刻，開著的在前 */
export const byTime = (a, b) => a.time.localeCompare(b.time) || (isLive(b) ? 1 : 0) - (isLive(a) ? 1 : 0) || a.createdAt.localeCompare(b.createdAt);
/** 清單上的一小段：35 分鐘後、18 小時後、2 天後 */
export function soonText(t, now = Date.now()) { const min = Math.max(1, Math.round((t - now) / 60000)); return min < 60 ? `${min} 分鐘後` : min < 1440 ? `${Math.round(min / 60)} 小時後` : `${Math.round(min / 1440)} 天後`; }
/** 還有多久：一天以內說幾小時幾分，超過就說幾天 */
export function leftText(t, now = Date.now()) { const min = Math.max(1, Math.round((t - now) / 60000)); return min < 1440 ? fmtDuration(min) : `${Math.round(min / 1440)} 天`; }

const LATE = 15 * 60000;
/** 給 core/remind.mjs 的提醒。nap(提醒, 分鐘)：等一下再響 */
export function alarmReminders(alarms, { from, to }, nap) {
  return alarms.filter((a) => a.on !== false).flatMap((a) => ringsIn(a, from, to).map(({ date, t }) => {
    const missed = Date.now() - t > LATE, snooze = a.snooze || 10, r = { key: keyOf(a, date), at: t, title: nameOf(a), body: missed ? '那時候芝芝沒有開著，所以沒有響。' : [sayTime(a.time), daysText(a.days)].filter(Boolean).join('・'), icon: 'alarm-clock', open: '#/remind/' + a.id, urgent: true, channel: 'alarm', sound: a.sound };
    return missed ? r : { ...r, actions: [{ id: 'nap', label: `${snooze} 分鐘後再響`, run: () => nap?.({ key: r.key, t, source: 'remind' }, snooze) }] };
  }));
}

// ---------- 接下來的提醒 ----------
/** 哪一個功能的提醒；延後過的看它原本是誰的 */
export const sourceOf = (r) => String(r.again?.from || r.source || '').split('.')[0];
/** 照今天、明天、這七天分組。同一場日程的好幾次提醒、或同一件事三次以上（喝水）收成一列，rest 是其他幾次 */
export function groupsOf(list, now = Date.now()) {
  const T = ymd(new Date(now)), next = addDays(T, 1), groups = [{ id: 'today', title: '今天', rows: [] }, { id: 'tomorrow', title: '明天', rows: [] }, { id: 'week', title: '這七天', rows: [] }];
  for (const r of list) { const d = ymd(new Date(r.t)); groups[d === T ? 0 : d === next ? 1 : 2].rows.push(r); }
  return groups.filter((g) => g.rows.length).map((g) => ({ ...g, rows: fold(g.rows) }));
}
function fold(rows) {
  const by = new Map(), id = (r) => sourceOf(r) + '|' + (r.event || r.title); for (const r of rows) by.set(id(r), [...(by.get(id(r)) || []), r]);
  const loose = (r) => by.get(id(r)).length < (r.event ? 2 : 3); return rows.filter((r) => loose(r) || by.get(id(r))[0] === r).map((r) => (loose(r) ? r : { ...r, rest: by.get(id(r)).slice(1) }));
}
/** 今天只寫時刻，別天前面加日子 */
export const clockOf = (t, now = Date.now()) => { const d = new Date(t), day = ymd(d); return day === ymd(new Date(now)) ? hm(d) : `${fmtRelDay(day)} ${hm(d)}`; };
/** 那一刻是哪一天：今天、明天、週六、1月20日 */
export const dayOf = (t) => fmtRelDay(ymd(new Date(t)));
/** 「到明天早上 7:30」「到 12/26 早上 7:30」；今天之內只寫時刻 */
export function tillText(until, now = Date.now()) { const d = new Date(until), T = ymd(new Date(now)); return `到${ymd(d) === T ? '' : ymd(d) === addDays(T, 1) ? '明天' : ` ${fmtShort(ymd(d))} `}${sayTime(hm(d))}`; }
