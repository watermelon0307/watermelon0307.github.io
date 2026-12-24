// 鬧鐘和提醒 → .ics 的文字。只算內容，不碰畫面和資料庫（測試在 Node 直接跑這一份）；存檔與選項的畫面在 export-view.mjs。
import { addMinutes, localTz, toISO } from '../../core/time.mjs';
import { toICS } from '../../cal/index.mjs';
import { nameOf, nextRing } from './logic.mjs';

const event = (id, title, t, more) => { const startAt = toISO(new Date(t)); return { id, kind: 'event', title, startAt, endAt: addMinutes(startAt, 5), allDay: false, timezone: localTz(), status: 'planned', reminders: [{ offsetMinutes: 0, channel: 'notification' }], ...more }; };
/** 開著的鬧鐘（重複的照樣每週響）和這七天的提醒 → 行事曆檔的文字 */
export function icsOf({ alarms: list = [], reminders = [] }, now = Date.now()) {
  const a = list.map((x) => ({ x, n: nextRing(x, now) })).filter((y) => y.n).map(({ x, n }) => event('alarm-' + x.id, nameOf(x), n.t, { updatedAt: x.updatedAt, ...(x.days?.length && { recurrence: { freq: 'weekly', interval: 1, byWeekday: x.days, until: null, count: null } }) }));
  const r = reminders.map((x) => event('remind-' + x.key.replace(/[^\w-]/g, '-'), x.title, x.t, { description: x.body || '' }));
  return { count: a.length + r.length, text: a.length + r.length ? toICS([...a, ...r], { name: '芝芝的提醒', tz: localTz() }) : '' };
}
