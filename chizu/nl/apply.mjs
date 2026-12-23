// 把問題的答案、「改到後天三點」這種修改，套到草稿（Draft）或已經建立的日程、待辦上。
// 時間的欄位互相牽動（結束時刻、結束日、提醒、重複的星期幾），集中在這裡一起重算，免得只改了一半。
import { zonedToISO, isoToZoned } from '../cal/tz.mjs';
import { fold } from './fold.mjs';
import { makeEnv, addDays, diffDays, weekday, toMin, clockText, isDate } from './env.mjs';
import { firstDate } from './repeat.mjs';
import { guessCategory } from './title.mjs';
import { missing } from './ask.mjs';

const DAY = 1440;
const withoutStart = (list) => (list ?? []).filter((f) => f.field !== 'start');

// ---- 時間欄位 ----
/** 提醒說的是「前一天晚上八點」這種時刻時（at），開始時間變了就要重算提前多久。 */
function syncReminders(d) {
  const start = d.start ? toMin(d.start) : 0;
  d.reminders = (d.reminders ?? []).map((r) => (r.at ? { ...r, offsetMinutes: start - r.at.dayOffset * DAY - toMin(r.at.time) } : r));
}
function setLength(d, min) {
  d.durationMin = Math.max(1, Math.round(min));
  if (!d.start) return;
  const end = toMin(d.start) + d.durationMin;
  d.end = clockText(end); d.endDate = d.date ? addDays(d.date, Math.floor(end / DAY)) : null;
}
function setStart(d, time, env) {
  // 「今晚加班到九點」先知道結束：補上開始時，結束不能被預設長度蓋掉
  const until = !d.start && !d.allDay && d.end ? { end: d.end, endDate: d.endDate } : null;
  d.fuzzy = withoutStart(d.fuzzy);
  if (d.kind === 'task') { d.dueTime = time; return; }
  d.start = time;
  if (d.allDay) { d.allDay = false; d.durationMin = null; }
  // 「提醒我倒垃圾」還沒說哪天：今天還來得及就今天，過了就明天
  if (!d.date && !d.recurrence && d.kind === 'reminder') d.date = addDays(env.today, toMin(time) > env.now ? 0 : 1);
  if (d.kind === 'event' && !(until && keepEnd(d, until))) setLength(d, d.durationMin ?? env.prefs.defaultDuration);
  syncReminders(d);
}
function keepEnd(d, { end, endDate }) {
  const min = toMin(end) - toMin(d.start) + (endDate && d.date && endDate > d.date ? diffDays(d.date, endDate) * DAY : 0);
  if (min > 0) setLength(d, min);
  return min > 0;
}
function setEnd(d, time, endDate) {
  if (!d.start) { d.end = null; return; }
  const days = endDate && d.date && endDate > d.date ? diffDays(d.date, endDate) : 0, min = toMin(time) - toMin(d.start) + days * DAY;
  setLength(d, min > 0 ? min : min + DAY);
}
function setAllDay(d) {
  d.fuzzy = withoutStart(d.fuzzy);
  Object.assign(d, { allDay: true, start: null, end: null, durationMin: null, endDate: d.endDate && d.date && d.endDate > d.date && !d.start ? d.endDate : d.date });
  syncReminders(d);
}
function setDate(d, date, { series = true } = {}) {
  const old = d.date, days = old && d.endDate ? diffDays(old, d.endDate) : 0;
  d.date = date; d.fuzzy = (d.fuzzy ?? []).filter((f) => f.field !== 'date');
  if (d.kind === 'task') d.due = date;
  if (d.endDate || d.start || d.allDay) d.endDate = addDays(date, d.start && d.durationMin ? Math.floor((toMin(d.start) + d.durationMin) / DAY) : days);
  if (series && old && d.recurrence) d.recurrence = moveRule(d.recurrence, old, date);
}
// 每週三的課整個移到週四：規則裡的星期幾、幾號也要跟著換，不然下一次又跑回週三
function moveRule(rule, from, to) {
  const swap = (list, a, b) => (list?.includes(a) ? [...new Set(list.map((x) => (x === a ? b : x)))].sort((x, y) => x - y) : list), out = { ...rule };
  if (rule.freq === 'weekly' && rule.byWeekday) out.byWeekday = rule.byWeekday.length === 1 ? [weekday(to)] : swap(rule.byWeekday, weekday(from), weekday(to));
  if ((rule.freq === 'monthly' || rule.freq === 'yearly') && rule.byMonthDay) out.byMonthDay = swap(rule.byMonthDay, +from.slice(8), +to.slice(8));
  if (rule.freq === 'yearly' && rule.byMonth?.length === 1) out.byMonth = [+to.slice(5, 7)];
  return out;
}
// 「改成每兩週一次」沒說星期幾：沿用原本的，原本沒有就用那一天
function fillRule(rule, d) {
  if (!d.date || rule.byWeekday?.length || rule.byMonthDay?.length) return rule;
  if (rule.freq === 'weekly') return { ...rule, byWeekday: d.recurrence?.freq === 'weekly' && d.recurrence.byWeekday?.length ? d.recurrence.byWeekday : [weekday(d.date)] };
  return rule.freq === 'monthly' ? { ...rule, byMonthDay: [+d.date.slice(8)] } : rule;
}
function setRule(d, rule, env) {
  d.recurrence = rule ? { until: null, count: null, ...fillRule(rule, d) } : null;
  if (!rule) return;
  // 從原本那一週開始找第一次；沒有日期就從今天
  const week = d.date ? addDays(d.date, 1 - weekday(d.date)) : env.today, first = firstDate(d.recurrence, week > env.today ? week : env.today, env);
  if (first) setDate(d, first, { series: false });
}
function shift(d, { days = 0, minutes = 0 }) {
  if (!d.start || d.allDay || d.kind === 'task') { moveUntimed(d, days, minutes); return; }
  const at = toMin(d.start) + minutes, date = d.date && addDays(d.date, days + Math.floor(at / DAY));
  d.start = clockText(at);
  if (date) setDate(d, date);
  if (d.durationMin) setLength(d, d.durationMin);
}
function moveUntimed(d, days, minutes) {
  const at = d.kind === 'task' && d.dueTime ? toMin(d.dueTime) + minutes : null;
  if (at !== null) d.dueTime = clockText(at);
  if (d.date) setDate(d, addDays(d.date, days + (at === null ? 0 : Math.floor(at / DAY))));
}

// ---- 回答問題 ----
const ANSWER = {
  date: (d, v) => { if (isDate(v)) setDate(d, v, { series: false }); },
  start: (d, v, env) => (v === 'allDay' ? setAllDay(d) : setStart(d, v, env)),
  end: (d, v) => setEnd(d, v), durationMin: (d, v) => setLength(d, v), recurrence: (d, v, env) => setRule(d, v, env),
  title: (d, v) => { d.title = String(v).trim(); if (d.category === 'other') d.category = guessCategory(fold(d.title)); }
};
/**
 * 把一題的答案填進草稿，回新的草稿（不改原本的）。
 * value 可以是選項的 value，也可以直接丟整個選項 { label, value }。
 */
export function applyAnswer(draft, field, value, ctx) {
  const d = structuredClone(draft), v = value && typeof value === 'object' && 'label' in value && 'value' in value ? value.value : value;
  if (ANSWER[field]) ANSWER[field](d, v, makeEnv(ctx)); else d[field] = v;
  return d;
}
/** 這份草稿還要問什麼（回答一題之後重問一次）。 */
export const questionsFor = (draft, ctx) => missing({ fuzzy: [], ...draft }, makeEnv(ctx));

// ---- 套用修改 ----
const listed = (names) => names.map((x) => (typeof x === 'string' ? { title: x, completed: false } : x));
function applyList(d, c) {
  if (c.reminders) d.reminders = c.reminders;
  if (c.addReminders) d.reminders = [...(d.reminders ?? []), ...c.addReminders.filter((r) => !(d.reminders ?? []).some((x) => x.offsetMinutes === r.offsetMinutes))];
  if (c.checklist) d.checklist = c.checklist;
  if (c.addChecklist) d.checklist = [...(d.checklist ?? []), ...listed(c.addChecklist).filter((x) => !(d.checklist ?? []).some((y) => y.title === x.title))];
  if (c.removeChecklist) d.checklist = (d.checklist ?? []).filter((x) => !c.removeChecklist.some((name) => fold(x.title).includes(fold(name))));
  if (c.participants) d.participants = c.participants;
  if (c.addParticipants) d.participants = [...(d.participants ?? []), ...c.addParticipants.filter((x) => !(d.participants ?? []).some((y) => y.name === x.name))];
  if (c.removeParticipants) d.participants = (d.participants ?? []).filter((x) => !c.removeParticipants.includes(x.name));
  // 備註是補充，不蓋掉原本寫的
  if (c.note === '') d.note = '';
  if (c.note) d.note = [d.note, c.note].filter(Boolean).join('\n');
}
function applyChanges(d, c, env, { series, stored }) {
  for (const k of ['title', 'location', 'url', 'priority', 'category', 'flexibility']) if (c[k] !== undefined) d[k] = c[k];
  if (c.recurrence !== undefined) setRule(d, c.recurrence, env);
  if (c.until && d.recurrence) d.recurrence = { ...d.recurrence, until: c.until, count: null };
  if (c.date) setDate(d, c.date, { series });
  if (c.start) setStart(d, c.start, env);
  if (c.end) setEnd(d, c.end, c.endDate);
  else if (c.endDate && d.allDay) d.endDate = c.endDate;
  if (c.durationMin) setLength(d, c.durationMin);
  if (c.extendMin && d.kind !== 'task') setLength(d, Math.max(5, (d.durationMin ?? env.prefs.defaultDuration) + c.extendMin));
  if (c.shift) shift(d, c.shift);
  if (c.allDay) setAllDay(d);
  // 只說「改到下午」：草稿先留空、等使用者挑；已經排好的先維持原本的時刻，不替他決定
  if (c.fuzzy?.length && !stored) { d.fuzzy = [...withoutStart(d.fuzzy), ...c.fuzzy]; if (c.fuzzy.some((f) => f.field === 'start') && d.kind !== 'task') Object.assign(d, { start: null, end: null, allDay: false }); }
  applyList(d, c);
  syncReminders(d);
}

// 已經建立的日程（startAt／endAt）、待辦（due／dueTime）→ 草稿的樣子，改完再換回去
function fromObject(o, tz) {
  if (!('startAt' in o)) return { ...o, kind: 'task', date: o.due ?? null, recurrence: o.repeat ?? null, fuzzy: [], start: null, end: null };
  const a = o.allDay ? { date: o.startAt, time: null } : isoToZoned(o.startAt, tz), b = !o.endAt ? a : o.allDay ? { date: o.endAt, time: null } : isoToZoned(o.endAt, tz);
  const minutes = a.time ? diffDays(a.date, b.date) * DAY + toMin(b.time ?? a.time) - toMin(a.time) : null;
  return { ...o, kind: 'event', date: a.date, start: a.time, endDate: b.date, end: b.time, durationMin: minutes, fuzzy: [] };
}
const DRAFT_ONLY = ['date', 'start', 'endDate', 'end', 'durationMin', 'fuzzy'];
function toObject(d, o, tz) {
  const out = { ...d, kind: o.kind };
  for (const k of DRAFT_ONLY) if (!(k in o)) delete out[k];
  if (!('startAt' in o)) { out.due = d.due ?? null; out.start = o.start ?? null; out.repeat = d.recurrence; if (!('recurrence' in o)) delete out.recurrence; return out; }
  out.startAt = d.allDay ? d.date : zonedToISO(d.date, d.start ?? '09:00', tz); out.endAt = d.allDay ? d.endDate ?? d.date : zonedToISO(d.endDate ?? d.date, d.end ?? d.start ?? '10:00', tz);
  return out;
}
/**
 * 把 parseEdit 的結果套到草稿、日程或待辦上，回同樣形狀的新物件；op 是 cancel 時回 null（要刪除或標記取消由呼叫端決定）。
 * 只改一次的重複日程：scope 是 'one' 時不動重複規則，回來的 startAt／endAt 就是那一次的新時間。
 */
export function applyEdit(item, edit, ctx) {
  if (!item || !edit || edit.op === 'cancel') return null;
  const env = makeEnv(ctx), stored = 'startAt' in item || (item.kind === 'task' && !('date' in item)), tz = item.timezone || env.tz;
  const d = stored ? fromObject(structuredClone(item), tz) : structuredClone(item);
  applyChanges(d, structuredClone(edit.changes ?? {}), env, { series: !stored || edit.scope !== 'one', stored });
  return stored ? toObject(d, item, tz) : d;
}
