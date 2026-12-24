// 時間類的觸發器：哪些時刻該執行。純函式，不碰計時器。
//   once｜repeat（每天、每週、每月，可以隔幾次）｜schedule（cron）
//   task.due｜event.start｜event.end：跟著待辦與日程走，另外用 dataTimes 算
//   chosenTimes：日程自己選了「開始時、結束時跑這條流程」的（event.flows）
import { store } from '../../core/store.mjs';
import { nowISO, localTz, addDays, dateOf } from '../../core/time.mjs';
import { occurrences, isTaskOpen, calTz } from '../../core/agenda.mjs';
import { has } from '../../core/find.mjs';
import { nextRuns as cronTimes } from '../../calc/cron.mjs';
import { isoToZoned, zonedToISO } from '../../cal/tz.mjs';

export const TIMED = new Set(['once', 'repeat', 'schedule']), FOLLOW = new Set(['task.due', 'event.start', 'event.end']);
const MORNING = '08:00', EVENING = '21:00';                                         // 沒寫幾點的待辦、整天的日程，用這兩個時間算
const ms = (iso) => Date.parse(iso), num = (v, def) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? def : Number(v));

/** 觸發器 → cron 文字；不是週期性的回 null */
export function cronOf(t = {}) {
  if (t.type === 'schedule') return t.cron || null; if (t.type !== 'repeat') return null;
  const [h, m] = String(t.time || '07:00').split(':').map(Number), at = `${m || 0} ${h || 0}`;
  if (t.every === 'week') { const days = [...new Set((t.days?.length ? t.days : [1]).map((d) => Number(d) % 7))].sort(); return `${at} * * ${days.join(',')}`; }
  if (t.every === 'month') return `${at} ${Number(t.monthDay) === -1 ? 'L' : t.monthDay || 1} * *`;
  return `${at} * * *`;
}
const dayNo = (date) => Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000);
// 第幾天、第幾週（週一開始）、第幾個月：用來算「隔幾次」
const unitOf = (every, date) => (every === 'week' ? Math.floor((dayNo(date) + 3) / 7) : every === 'month' ? +date.slice(0, 4) * 12 + +date.slice(5, 7) : dayNo(date));

/** 日期要不要跳過：有效期間以外、例外日期 */
export function dayAllowed(flow, iso) {
  const g = flow.trigger?.guard || {}, d = isoToZoned(iso, flow.timezone || localTz()).date;
  return !(g.from && d < String(g.from).slice(0, 10)) && !(g.until && d > String(g.until).slice(0, 10)) && !(g.exceptDates || []).some((x) => String(x?.date || x).slice(0, 10) === d);
}
/** from 之後、until 以前（含）的執行時刻，最多 count 個 */
export function timesOf(flow, { from = nowISO(), until = null, count = 5 } = {}) {
  const t = flow.trigger || {}, tz = flow.timezone || localTz(), end = until ? ms(until) : Infinity;
  if (t.type === 'once') return t.at && ms(t.at) > ms(from) && ms(t.at) <= end && dayAllowed(flow, t.at) ? [t.at] : [];
  if (FOLLOW.has(t.type)) return [...new Set(dataTimes(flow, from, until || addDays(dateOf(from), 31) + 'T00:00:00Z').map((x) => x.at))].slice(0, count);
  const cron = cronOf(t); if (!cron) return []; const every = t.type === 'repeat' ? Math.max(1, Math.floor(num(t.interval, 1))) : 1;
  const first = every > 1 ? cronTimes(cron, { from: flow.createdAt || from, tz, count: 1 })[0] : null, base = first ? unitOf(t.every, isoToZoned(first, tz).date) : 0, out = [];
  const start = t.guard?.from && ms(zonedToISO(String(t.guard.from).slice(0, 10), '00:00', tz)) > ms(from) ? new Date(ms(zonedToISO(String(t.guard.from).slice(0, 10), '00:00', tz)) - 1000).toISOString() : from;
  // 隔幾次、例外日期都會濾掉一些，不夠就往後再找；找十批還不夠，代表後面沒有了
  for (let after = start, i = 0; i < 10 && out.length < count; i++) {
    const list = cronTimes(cron, { from: after, tz, count: Math.max(8, count * every), until: Number.isFinite(end) ? until : null }); if (!list.length) break;
    for (const at of list) { if (ms(at) > end || out.length >= count) return out; if (dayAllowed(flow, at) && (every === 1 || (((unitOf(t.every, isoToZoned(at, tz).date) - base) % every) + every) % every === 0)) out.push(at); }
    after = list.at(-1); if (t.guard?.until && isoToZoned(after, tz).date > String(t.guard.until).slice(0, 10)) break;
  }
  return out;
}

// 一次日程幾點開始、幾點結束；整天的用早上八點和晚上九點
function edgesOf(o, tz) { const e = o.event || o, all = !!(o.allDay ?? e.allDay); return { start: all ? zonedToISO(o.date || dateOf(o.startAt), MORNING, tz) : o.startAt, end: all ? zonedToISO(dateOf(o.endAt || o.startAt), EVENING, tz) : o.endAt || o.startAt }; }
/** (from, to] 之間，日程自己選的流程該開始的 → [{ flowId, trigger, at, key, id, occurrence }] */
export function chosenTimes(from, to) {
  if (!store.where('event', (e) => e.flows?.length).length) return []; const a = ms(from), b = ms(to), tz = calTz(), day = (n) => isoToZoned(new Date(n).toISOString(), tz).date, out = [];
  for (const o of occurrences(addDays(day(a), -1), addDays(day(b), 1))) if (o.event.flows?.length && o.event.status !== 'cancelled') { const edge = edgesOf(o, tz); for (const x of o.event.flows) { const at = edge[x.when]; if (at && ms(at) > a && ms(at) <= b) out.push({ flowId: x.id, trigger: { type: 'event.' + x.when }, at: new Date(ms(at)).toISOString(), key: `${o.key}@${at}`, id: o.event.id, occurrence: o }); } }
  return out;
}

const fits = (t, e) => (!t.category || (e.category || 'other') === t.category) && (!t.query || has(e.title, t.query));
/** 待辦到期、日程開始與結束：(from, to] 之間該觸發的 → [{ at, key, id, occurrence }] */
export function dataTimes(flow, from, to) {
  const t = flow.trigger || {}, a = ms(from), b = ms(to), out = [], tz = calTz();
  const add = (iso, minutes, more) => { const at = ms(iso) - minutes * 60000; if (at > a && at <= b) out.push({ at: new Date(at).toISOString(), ...more }); };
  if (t.type === 'task.due') { const before = num(t.beforeMinutes, 1440); for (const x of store.all('task')) if (x.due && isTaskOpen(x) && (!t.projectId || x.projectId === t.projectId)) { const due = zonedToISO(x.due, x.dueTime || MORNING, tz); add(due, before, { key: `${x.id}@${x.due}${x.dueTime || ''}`, id: x.id }); } }
  else {
    const before = t.type === 'event.start' ? num(t.beforeMinutes, 10) : 0, day = (n) => isoToZoned(new Date(n).toISOString(), tz).date;
    for (const o of occurrences(addDays(day(a), -1), addDays(day(b + before * 60000), 1))) { const e = o.event || o; if (e.status === 'cancelled' || !fits(t, e)) continue; const { start, end } = edgesOf(o, tz); add(t.type === 'event.start' ? start : end, before, { key: `${o.key || e.id}@${t.type === 'event.start' ? start : end}`, id: e.id, occurrence: o }); }
  }
  return out.sort((x, y) => x.at.localeCompare(y.at)).filter((x) => dayAllowed(flow, x.at));
}
