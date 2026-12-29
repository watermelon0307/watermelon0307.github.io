// 一段時間裡有什麼：日程（重複的已經展開）、待辦、留給自己的時間。
// 今日、日曆、提醒、芝芝、自動化都看這一份，數字才會對得起來。
//
// occurrences(from, to)      這段日期裡的每一次日程（引擎的格式，見 cal/recur.mjs：{ event, date, startAt, endAt, key, allDay, originalDate }）
// tasksOn(date)              { late, due, plan, doing, done }；openTasks(date) 是前四種排在一起
// protects() gapsOn(date)    留給自己的時間、還空著的時間
// 改日程用 editEvent／dropEvent／setEventStatus（會問清楚「只改這次、之後、全部」的 scope），完成待辦用 setTaskDone。
import { store } from './store.mjs';
import { completedIn as doneOn, reopenTask } from './activity-days.mjs';
import { settings } from './settings.mjs';
import { today, localTz, ymd, addDays, nowISO, atISO, toDate, hm } from './time.mjs';
import { isoToZoned, toMs } from '../cal/tz.mjs';
import { expandAll, editSeries, removeFromSeries, nextOccurrence, occurrenceDays, taskAsEvent } from '../cal/recur.mjs';
import { freeGaps, capacity } from '../cal/schedule.mjs';

export const calTz = () => settings.get('cal.tz') || localTz();

// ---------- 日程 ----------
const memo = new WeakMap();
// 圖層：kind 'calendar' 的物件，hidden 的不顯示；沒有對應圖層的日程算「我的日程」
export const inMain = e => !e.calendarId || e.calendarId === 'main' || !store.has(e.calendarId);
export const hiddenCalendars = () => store.all('calendar').filter((c) => c.hidden).map((c) => c.id);
export function occurrences(from, to = from, { all = false, tz = calTz() } = {}) {
  const events = store.all('event', { archived: false }), off = all ? [] : hiddenCalendars(), key = `${from}|${to}|${tz}|${off.join()}|${all}`;
  let m = memo.get(events); if (!m) memo.set(events, m = new Map());
  let r = m.get(key); if (r) return r;
  const list = off.length ? events.filter((e) => !off.includes(e.calendarId)) : events;
  r = expandAll(list, { from, to, tz }).filter((o) => all || o.event.status !== 'cancelled'); if (m.size > 60) m.clear(); m.set(key, r); return r;
}
export const occurrencesOn = (date, opts) => occurrences(date, date, opts);
export const daysOfOccurrence = (o, opts) => occurrenceDays(o, { tz: calTz(), ...opts });
// 某一次：key＝日程 id@原本的日期
export function occurrenceByKey(key) { const [id, date] = String(key).split('@'), ev = store.get(id); if (!ev || ev.deletedAt) return null; if (!date) return occurrences(ev.startAt.slice(0, 10), ev.startAt.slice(0, 10), { all: true }).find((o) => o.event.id === id) || null; const span = Object.keys(ev.overrides || {}).length ? 400 : 2; return expandAll([ev], { from: addDays(date, -span), to: addDays(date, span), tz: calTz() }).find((o) => o.key === key) || null; }
export const nextOf = (event, after = nowISO()) => nextOccurrence(event, after, { tz: calTz() });

const asOcc = (o) => (o?.event ? o : { event: o, originalDate: ymd(toDate(o.startAt)) });
// scope：'one' 只改這次、'following' 這次與之後、'all' 全部。不重複的日程不用管 scope
export function editEvent(o, changes, { scope = 'one', label = '修改日程', ...opts } = {}) {
  const { event, originalDate } = asOcc(o), ev = store.peek(event.id); if (!ev) return null;
  if (!ev.recurrence) return store.update(ev.id, changes, { label, ...opts });
  const r = editSeries(ev, originalDate, changes, scope); if (!r) return null;
  return store.tx(label, () => { const { id, createdAt, version, updatedAt, ...up } = r.update; const u = store.update(ev.id, { ...up, overrides: r.update.overrides || {}, extraDates: r.update.extraDates || [] }); if (!r.create) return u; const { id: _, createdAt: _c, updatedAt: _u, version: _v, ...fresh } = r.create; return store.create('event', fresh); }, opts);
}
export function dropEvent(o, { scope = 'one', label = '刪除日程', ...opts } = {}) {
  const { event, originalDate } = asOcc(o), ev = store.peek(event.id); if (!ev) return null;
  if (!ev.recurrence || scope === 'all') return store.remove(ev.id, { label, ...opts });
  const r = removeFromSeries(ev, originalDate, scope); if (!r.update) return store.remove(ev.id, { label, ...opts });
  return store.update(ev.id, { recurrence: r.update.recurrence, exceptionDates: r.update.exceptionDates || [], overrides: r.update.overrides || {}, extraDates: r.update.extraDates || [] }, { label, ...opts });
}
// scheduled 還沒開始、started 進行中、done 完成、cancelled 取消這次
export function setEventStatus(o, status, { label, ...opts } = {}) {
  const extra = status === 'started' ? { startedAt: nowISO() } : status === 'done' ? { doneAt: nowISO() } : {};
  return editEvent(o, { status, ...extra }, { scope: 'one', label: label || { started: '開始日程', done: '完成日程', cancelled: '取消這次日程', scheduled: '恢復日程' }[status], ...opts });
}

// ---------- 待辦 ----------
const open = (t) => t.status !== 'done' && t.status !== 'cancelled';
const RANK = { critical: 0, high: 1, normal: 2, low: 3 };
// 排進日曆的時間和期限分開保存。依日曆的顯示時區取日期，拖曳後所有入口一起更新。
const slotCache = new WeakMap();
export function taskSlot(t) {
  const at = t?.plannedAt;
  if (typeof at !== 'string' || !at.includes('T')) return null;
  const zone = settings.get('cal.tz');
  const cached = slotCache.get(t);
  const length = +(t.estimate ?? t.estimateMinutes) || 30;
  if (cached?.at === at && cached.zone === zone && cached.length === length) return cached.slot;
  const start = zone ? toMs(at,zone) : Date.parse(at), end = start + length * 60000;
  if (!Number.isFinite(start) || !(end > start) || end > 8.64e15) return null;
  const local = ms => {
    if (zone) return isoToZoned(ms,zone);
    const d = new Date(ms);
    return { date:ymd(d), time:hm(d) };
  };
  const a = local(start), b = local(end);
  if (!a || !b) return null;
  // 結束端不包含在時段內。剛好在午夜收尾，不會在隔天另畫一格。
  const last = b.time === '00:00' && end % 60000 === 0 ? addDays(b.date,-1) : b.date;
  const slot = { date:a.date, time:a.time, endDate:b.date, endTime:b.time, last, start, end };
  slotCache.set(t, { at, zone, length, slot });
  return slot;
}
export function plannedDuring(t, from, to = from) {
  const span = taskSlot(t);
  return !!span && span.date <= to && span.last >= from;
}

// 到期日如果不在預定時段內，另外標出期限。期限本身不佔用空檔。
export function deadlineOn(t, date) {
  return !!date && t.due === date && !plannedDuring(t,date) && (open(t) || doneOn(t,date));
}

// 提早完成時只保留實際用過的時段，後面的空檔可以再排。
// 舊紀錄沒有完成時刻，仍保留已經結束的日程，不虛構未來的忙碌時間。
function occupiedSlot(o, now) {
  if (o.event.status !== 'done') return o;
  const originalEnd = toMs(o.endAt,calTz());
  if (o.allDay) return o.endAt < isoToZoned(now,calTz()).date ? o : null;
  const done = Date.parse(o.event.doneAt);
  if (!Number.isFinite(done)) return originalEnd <= now ? o : null;
  if (done >= originalEnd) return o;
  return done > toMs(o.startAt,calTz()) ? { ...o,endAt:new Date(done).toISOString() } : null;
}
// 已排時段的待辦也佔用時間。先套用呼叫端的範圍，再只傳起訖，不附待辦的標題或備註。
export function busyBetween(from, to = from, { visible = false, accepts } = {}) {
  const off = settings.get('modules.off', []);
  let slots = visible && off.includes('calendar') ? [] : occurrences(from,to);
  if (visible && !settings.get('cal.show.main', true)) slots = slots.filter(o => !inMain(o.event));
  if (accepts) slots = slots.filter(o => accepts(o.event));
  if (slots.some(o => o.event.status === 'done')) {
    const now = Date.now();
    slots = slots.map(o => occupiedSlot(o,now)).filter(Boolean);
  }
  if (off.includes('tasks') || !settings.get('cal.show.tasks', true)) return slots;
  const tasks = store.all('task', { archived:false });
  const blocks = [];
  for (const t of tasks) {
    if (!open(t) || !plannedDuring(t,from,to) || accepts && !accepts(t)) continue;
    const slot = taskSlot(t);
    const event = { id:t.id, title:'已排定的待辦', busy:'busy', status:'scheduled' };
    blocks.push({ key:t.id, event, allDay:false, startAt:new Date(slot.start).toISOString(), endAt:new Date(slot.end).toISOString() });
  }
  return blocks.length ? slots.concat(blocks) : slots;
}
export function compareTaskTime(a,b) {
  const x = taskSlot(a), y = taskSlot(b);
  const ax = x && (!a.due || x.date < a.due || x.date === a.due && x.time < (a.dueTime || '99'));
  const by = y && (!b.due || y.date < b.due || y.date === b.due && y.time < (b.dueTime || '99'));
  return (ax ? x.date : a.due || '9').localeCompare(by ? y.date : b.due || '9') ||
    (ax ? x.time : a.dueTime || '99').localeCompare(by ? y.time : b.dueTime || '99');
}
export const byUrgency = (a, b) => compareTaskTime(a,b) || (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2) || (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt);
// late 過期、due 當天到期、plan 排在這天做（start 或 plannedAt）、doing 進行中、done 這天完成的。late 與 doing 只有「今天」才列
export function tasksOn(date = today(), {slotDate = date} = {}) {
  const isToday = date === today(), out = { late: [], due: [], plan: [], doing: [], done: [] };
  for (const t of store.all('task', { archived: false })) {
    if (doneOn(t, date)) { out.done.push(t); if (!open(t) || !t.repeat) continue; }
    if (!open(t)) continue;
    if (t.due === date) out.due.push(t); else if (isToday && t.due && t.due < date) out.late.push(t); else if (t.start === date || plannedDuring(t,slotDate)) out.plan.push(t); else if (isToday && (t.status === 'doing' || (t.start && t.start < date && !t.due))) out.doing.push(t);
  }
  for (const k of ['late', 'due', 'plan', 'doing']) out[k].sort(byUrgency); return out;
}
export const openTasks = (date) => { const t = tasksOn(date); return [...t.late, ...t.due, ...t.plan, ...t.doing]; };
export const isLate = (t, d = today()) => open(t) && !!t.due && t.due < d;
export const childrenOf = (id) => store.all('task').filter((t) => t.parentId === id).sort((a, b) => (a.order || 0) - (b.order || 0));

// 完成／取消完成。重複的待辦：記一筆完成紀錄，期限跳到下一次；做完母項時，底下還沒做的一起完成
export function setTaskDone(id, on = true, { label, ...opts } = {}) {
  const t = store.peek(id); if (!t) return null; const at = nowISO();
  if (on && t.status === 'done') return t;
  const log = Array.isArray(t.doneLog) ? t.doneLog : [];
  if (on && t.repeat) {
    // 有期限的待辦照期限推算，純日曆時段保留當地時刻和長度，不另造期限。
    const tz = calTz(), slot = !t.due && taskSlot(t), current = slot ? isoToZoned(at,tz).date : today();
    const base = t.due || slot?.date || current, from = addDays(base > current ? base : current, 1);
    const ev = taskAsEvent({ ...t, due:base, dueTime:slot?.time || t.dueTime },tz);
    const next = nextOccurrence(ev, from, { tz });
    const entry = slot ? { plannedAt:t.plannedAt, at } : { due:base, at };
    const patch = { doneLog:[...log,entry].slice(-400), checklist:(t.checklist || []).map(c => ({...c,completed:false})), spentMinutes:0 };
    const move = !next ? {status:'done',doneAt:at}
      : slot ? {status:'todo',plannedAt:next.startAt} : {status:'todo',due:next.date};
    return store.update(id, { ...patch, ...move }, { label: label || `完成「${t.title}」`, ...opts });
  }
  return store.tx(label || (on ? `完成「${t.title}」` : `取消完成「${t.title}」`), () => {
    if (on) for (const c of childrenOf(id)) if (open(c)) setTaskDone(c.id, true);
    if (!on && t.repeat && t.status !== 'done') {
      const previous = log.at(-1);
      const time = previous?.plannedAt ? {plannedAt:previous.plannedAt} : {due:previous?.due || t.due};
      return store.update(id, { ...time, doneLog:log.slice(0,-1) });
    }
    return store.update(id, on ? { status: 'done', doneAt: at } : reopenTask(t));
  }, opts);
}
export const isTaskOpen = open;
export const wasDoneOn = doneOn;

// ---------- 留給自己的時間 ----------
export const DEFAULT_PROTECT = [{ id: 'lunch', label: '吃飯、發呆', start: '12:00', end: '13:00' }, { id: 'evening', label: '自己的晚上', start: '21:00', end: '23:00' }, { id: 'sleep', label: '睡覺', start: '23:00', end: '07:30' }];
export const protects = () => settings.get('cal.protect', DEFAULT_PROTECT);
export const workHours = () => settings.get('cal.hours', { start: '08:00', end: '21:00' });
// 某一天留給自己的時段（不含睡覺）：[{ id, label, startAt, endAt, minutes }]
export function restOn(date) { const wd = ((toDate(date).getDay() + 6) % 7) + 1; return protects().filter((p) => p.id !== 'sleep' && p.end > p.start && (!p.weekdays?.length || p.weekdays.includes(wd))).map((p) => ({ ...p, startAt: atISO(date, p.start), endAt: atISO(date, p.end), minutes: (Date.parse(atISO(date, p.end)) - Date.parse(atISO(date, p.start))) / 60000 })); }
export const scheduleOpts = (o = {}) => ({ tz: calTz(), workHours: workHours(), protect: protects(), buffer: settings.get('cal.buffer', 0), step: settings.get('cal.step', 15), ...o });
export const gapsOn = (date, { min = 45 } = {}) => freeGaps(busyBetween(date), scheduleOpts({ from: date, to: date, minMinutes: min }));
export const loadOn = (from, to = from) => capacity(busyBetween(from, to), scheduleOpts({ from, to, tasks: store.all('task',{archived:false}) }));

// ---------- 專注與工時紀錄（kind 'session'）----------
export const sessionsOn = (date = today()) => store.all('session').filter((s) => ymd(toDate(s.startAt)) === date);
export const minutesOn = (date = today()) => Math.round(sessionsOn(date).reduce((n, s) => n + (s.minutes || 0), 0));
