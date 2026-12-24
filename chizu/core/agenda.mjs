// 一段時間裡有什麼：日程（重複的已經展開）、待辦、留給自己的時間。
// 今日、日曆、提醒、芝芝、自動化都看這一份，數字才會對得起來。
//
// occurrences(from, to)      這段日期裡的每一次日程（引擎的格式，見 cal/recur.mjs：{ event, date, startAt, endAt, key, allDay, originalDate }）
// tasksOn(date)              { late, due, plan, doing, done }；openTasks(date) 是前四種排在一起
// protects() gapsOn(date)    留給自己的時間、還空著的時間
// taskBlocks(from, to)       排進日曆的待辦（plannedAt＋estimate），格式和 occurrences 一樣，event 就是那個 task
// fromDraft(draft)          一句話解析出來的草稿（nl/ 的 Draft）→ { kind, data }，可以直接 store.create
// 改日程用 editEvent／dropEvent／setEventStatus（會問清楚「只改這次、之後、全部」的 scope），完成待辦用 setTaskDone。
import { store } from './store.mjs';
import { settings } from './settings.mjs';
import { today, localTz, ymd, addDays, addMinutes, nowISO, atISO, toDate, dateOf } from './time.mjs';
import { expandAll, editSeries, removeFromSeries, nextOccurrence, occurrenceDays, taskAsEvent, taskBlock } from '../cal/recur.mjs';
import { freeGaps, capacity } from '../cal/gaps.mjs';
import { zonedToISO } from '../cal/tz.mjs';

export const calTz = () => settings.get('cal.tz') || localTz();

// ---------- 日程 ----------
const memo = new WeakMap();
// 圖層：kind 'calendar' 的物件，hidden 的不顯示；沒有對應圖層的日程算「我的日程」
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

// 不重複的日程才能直接改整筆；別家匯入的可能沒有規則、只有 extraDates，也算一串
const single = (ev) => !ev.recurrence && !ev.extraDates?.length;
const asOcc = (o) => (o?.event ? o : { event: o, originalDate: ymd(toDate(o.startAt)) });
// scope：'one' 只改這次、'following' 這次與之後、'all' 全部。不重複的日程不用管 scope
export function editEvent(o, changes, { scope = 'one', label = '修改日程', ...opts } = {}) {
  const { event, originalDate } = asOcc(o), ev = store.peek(event.id); if (!ev) return null;
  if (single(ev)) return store.update(ev.id, changes, { label, ...opts });
  const r = editSeries(ev, originalDate, changes, scope, { tz: calTz() }); if (!r) return null;
  return store.tx(label, () => { const { id, createdAt, version, updatedAt, ...up } = r.update; const u = store.update(ev.id, { ...up, overrides: r.update.overrides || {}, extraDates: r.update.extraDates || [] }); if (!r.create) return u; const { id: _, createdAt: _c, updatedAt: _u, version: _v, ...fresh } = r.create; return store.create('event', fresh); }, opts);
}
export function dropEvent(o, { scope = 'one', label = '刪除日程', ...opts } = {}) {
  const { event, originalDate } = asOcc(o), ev = store.peek(event.id); if (!ev) return null;
  if (single(ev) || scope === 'all') return store.remove(ev.id, { label, ...opts });
  const r = removeFromSeries(ev, originalDate, scope, { tz: calTz() }); if (!r?.update) return store.remove(ev.id, { label, ...opts });
  return store.update(ev.id, { recurrence: r.update.recurrence, exceptionDates: r.update.exceptionDates || [], overrides: r.update.overrides || {}, extraDates: r.update.extraDates || [] }, { label, ...opts });
}
// scheduled 還沒開始、started 進行中、done 完成、cancelled 取消這次
export function setEventStatus(o, status, { label, ...opts } = {}) {
  const extra = status === 'started' ? { startedAt: nowISO() } : status === 'done' ? { doneAt: nowISO() } : {};
  return editEvent(o, { status, ...extra }, { scope: 'one', label: label || { started: '開始日程', done: '完成日程', cancelled: '取消這次日程', scheduled: '恢復日程' }[status], ...opts });
}

// ---------- 待辦 ----------
const blockMemo = new WeakMap();
export function taskBlocks(from, to = from) {
  const tasks = store.all('task', { archived: false }), tz = calTz(), k = `${from}|${to}|${tz}`; let m = blockMemo.get(tasks); if (!m) blockMemo.set(tasks, m = new Map());
  let r = m.get(k); if (!r) { r = tasks.filter((t) => t.plannedAt && t.status !== 'cancelled').map((t) => { const b = taskBlock(t, tz), date = b && ymd(toDate(b.startAt)); return b && date >= from && date <= to ? { ...b, event: t, date, key: `${t.id}@${date}`, allDay: false, originalDate: date, task: true } : null; }).filter(Boolean); if (m.size > 60) m.clear(); m.set(k, r); } return r;
}
const open = (t) => t.status !== 'done' && t.status !== 'cancelled';
const doneOn = (t, d) => (t.status === 'done' && t.doneAt && dateOf(t.doneAt) === d) || (t.doneLog || []).some((l) => dateOf(l.at) === d);
const RANK = { critical: 0, high: 1, normal: 2, low: 3 };
export const byUrgency = (a, b) => (a.due || '9') .localeCompare(b.due || '9') || (a.dueTime || '99').localeCompare(b.dueTime || '99') || (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2) || (a.order || 0) - (b.order || 0) || a.createdAt.localeCompare(b.createdAt);
// late 過期、due 當天到期、plan 排在這天做（start）、doing 進行中、done 這天完成的。late 與 doing 只有「今天」才列
export function tasksOn(date = today()) {
  const isToday = date === today(), out = { late: [], due: [], plan: [], doing: [], done: [] };
  for (const t of store.all('task', { archived: false })) {
    if (doneOn(t, date)) { out.done.push(t); if (!open(t) || !t.repeat) continue; }
    if (!open(t)) continue;
    if (t.due === date) out.due.push(t); else if (isToday && t.due && t.due < date) out.late.push(t); else if (t.start === date) out.plan.push(t); else if (isToday && (t.status === 'doing' || (t.start && t.start < date && !t.due))) out.doing.push(t);
  }
  for (const k of ['late', 'due', 'plan', 'doing']) out[k].sort(byUrgency); return out;
}
export const openTasks = (date) => { const t = tasksOn(date); return [...t.late, ...t.due, ...t.plan, ...t.doing].filter((x) => !x.someday); };   // 「將來也許」的不算在今天
export const isLate = (t, d = today()) => open(t) && !!t.due && t.due < d;
export const childrenOf = (id) => store.all('task').filter((t) => t.parentId === id).sort((a, b) => (a.order || 0) - (b.order || 0));

// 完成／取消完成。重複的待辦：記一筆完成紀錄，期限跳到下一次；做完母項時，底下還沒做的一起完成
export function setTaskDone(id, on = true, { label, ...opts } = {}) {
  const t = store.peek(id); if (!t) return null; const at = nowISO();
  if (on && t.repeat) {
    const base = t.due || today(), from = addDays(base > today() ? base : today(), 1), ev = taskAsEvent({ ...t, due: base }, calTz()), next = nextOccurrence(ev, from, { tz: calTz() });
    const patch = { doneLog: [...(t.doneLog || []), { due: base, at }].slice(-400), checklist: (t.checklist || []).map((c) => ({ ...c, completed: false })), spentMinutes: 0 };
    return store.update(id, next ? { ...patch, due: ymd(toDate(next.startAt)), status: 'todo' } : { ...patch, status: 'done', doneAt: at }, { label: label || `完成「${t.title}」`, ...opts });
  }
  return store.tx(label || (on ? `完成「${t.title}」` : `取消完成「${t.title}」`), () => {
    if (on) for (const c of childrenOf(id)) if (open(c)) setTaskDone(c.id, true);
    if (!on && t.repeat && t.status !== 'done') { const last = t.doneLog?.at(-1); return store.update(id, { due: last?.due || t.due, doneLog: (t.doneLog || []).slice(0, -1) }); }
    return store.update(id, on ? { status: 'done', doneAt: at } : { status: 'todo', doneAt: null });
  }, opts);
}
// 收件箱裡現在該看的（說了「晚點再看」而時間還沒到的不算）
export const inboxNow = (now = Date.now()) => store.where('inbox', (o) => o.state === 'new' && !(o.remindAt && toDate(o.remindAt) > now), { archived: false }).slice();
export const isTaskOpen = open;
export const wasDoneOn = doneOn;

// ---------- 草稿變成資料 ----------
// 有日期的活動→日程；要做的事→待辦；「提醒我十點吃藥」也是待辦，時間到就提醒。
// 「明天前交」是期限（due）；只說「明天買牛奶」是打算那天做（start），沒做也不算遲到。缺日期的活動先當待辦，不擅自填一天。
export function fromDraft(d, extra = {}) {
  const tz = d.timezone || calTz(), base = { title: d.title || '', category: d.category || 'other', priority: d.priority || 'normal', checklist: d.checklist || [], reminders: d.reminders || [] };
  if (d.kind === 'event' && d.date) {
    const allDay = !!d.allDay || !d.start, end = d.end || null, last = d.endDate || d.date, startAt = allDay ? d.date : zonedToISO(d.date, d.start, tz);
    const endAt = allDay ? last : end ? zonedToISO(last, end, tz) : addMinutes(startAt, d.durationMin || settings.peek('nl.prefs', {}).defaultDuration || 60);
    return { kind: 'event', data: { ...base, description: d.note || '', startAt, endAt, allDay, busy: allDay ? 'free' : 'busy', timezone: tz, flexibility: d.flexibility || 'fixed', recurrence: d.recurrence || null, exceptionDates: d.exceptionDates || [], ...(d.skipHolidays && { skipHolidays: true }), location: d.location || null, url: d.url || null, participants: d.participants || [], ...extra } };
  }
  const remind = d.kind === 'reminder', due = d.due || (remind ? d.date : null), dueTime = d.due ? d.dueTime || null : remind ? d.start || null : null;
  return { kind: 'task', data: { ...base, note: d.note || '', due, dueTime, start: due ? null : d.date || null, plannedAt: !due && d.date && d.start ? zonedToISO(d.date, d.start, tz) : null, estimate: d.durationMin || null, repeat: d.recurrence || null, ...(d.assignee && { assignee: d.assignee }), ...extra } };
}

// ---------- 留給自己的時間 ----------
export const DEFAULT_PROTECT = [{ id: 'lunch', label: '吃飯、發呆', start: '12:00', end: '13:00' }, { id: 'evening', label: '自己的晚上', start: '21:00', end: '23:00' }, { id: 'sleep', label: '睡覺', start: '23:00', end: '07:30' }];
export const protects = () => settings.get('cal.protect', DEFAULT_PROTECT);
export const workHours = () => settings.get('cal.hours', { start: '08:00', end: '21:00' });
// 某一天留給自己的時段（不含睡覺）：[{ id, label, startAt, endAt, minutes }]
export function restOn(date) { const wd = ((toDate(date).getDay() + 6) % 7) + 1; return protects().filter((p) => p.id !== 'sleep' && p.end > p.start && (!p.weekdays?.length || p.weekdays.includes(wd))).map((p) => ({ ...p, startAt: atISO(date, p.start), endAt: atISO(date, p.end), minutes: (Date.parse(atISO(date, p.end)) - Date.parse(atISO(date, p.start))) / 60000 })); }
// 暫定的還不一定會去，不擋別的安排
export const scheduleOpts = (o = {}) => ({ tz: calTz(), workHours: workHours(), protect: protects(), buffer: settings.get('cal.buffer', 0), step: settings.get('cal.step', 15), tentative: 'free', ...o });
export const gapsOn = (date, { min = 45 } = {}) => freeGaps([...occurrencesOn(date), ...taskBlocks(date).filter((b) => open(b.event))], scheduleOpts({ from: date, to: date, minMinutes: min }));
export const loadOn = (from, to = from) => capacity(occurrences(from, to), scheduleOpts({ from, to, now: nowISO(), tasks: store.all('task') }));

// ---------- 專注與工時紀錄（kind 'session'）----------
export const sessionsOn = (date = today()) => store.all('session').filter((s) => ymd(toDate(s.startAt)) === date);
// 專注了幾分鐘。手動計時和補記的不算專注；要看全部的時間用 modules/time/logic.mjs 的 dayLedger
export const minutesOn = (date = today()) => Math.round(sessionsOn(date).reduce((n, s) => n + ((s.type || 'focus') === 'focus' ? s.minutes || 0 : 0), 0));
