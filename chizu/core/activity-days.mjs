// 今日、清單、待辦歷史和習慣島都按本機日期讀取。舊備份可用純日期或 {date}，不回寫原始紀錄。
import { today, toDate, ymd, hm, hasTime } from './time.mjs';
import { isDate } from '../cal/day.mjs';

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value) || !isDate(value.slice(0, 10))) return null;
  return toDate(value)?.getTime() ?? null;
}
const loggedValue = item => typeof item === 'string' ? item : item?.at ?? item?.date;
const loggedAt = item => timestamp(loggedValue(item));
export const completedAt = task => task.status === 'done' ? timestamp(task.doneAt) : null;
const history = task => Array.isArray(task.doneLog) ? task.doneLog : [];

// 最後一次完成會同時寫入 doneAt 和 doneLog。取消時只移除該次的紀錄。
export function reopenTask(task, status = 'todo') {
  const patch = { status, doneAt: null }, last = completedAt(task);
  if (task.repeat && last !== null && Array.isArray(task.doneLog)) {
    const index = task.doneLog.findLastIndex(item => loggedAt(item) === last);
    patch.doneLog = index < 0 ? task.doneLog : task.doneLog.filter((_,i) => i !== index);
  }
  return patch;
}

// 今日與區間只需要知道是否做過，不用先整理整份歷史。
export function completedIn(task, from, to = from) {
  if (!task.doneAt && !task.doneLog?.length) return false;
  const inside = at => {
    if (at === null) return false;
    const date = ymd(new Date(at));
    return date >= from && date <= to;
  };
  return inside(completedAt(task)) || history(task).some(item => inside(loggedAt(item)));
}

// 完成紀錄保留同日不同次的操作，連結習慣則每件事每天只算一次。
export function loggedTimes(task, { includeFinal = false } = {}) {
  const times = new Map();
  const entries = includeFinal && task.status === 'done' && task.doneAt ? [...history(task),task.doneAt] : history(task);
  for (const item of entries) {
    const at = loggedAt(item);
    if (at === null) continue;
    // 純日期沒有確切時刻。如果同一筆也有 ISO 時間，以有時刻的那筆為準。
    const timed = hasTime(loggedValue(item));
    if (timed || !times.has(at)) times.set(at, { at, time: timed ? hm(new Date(at)) : '' });
  }
  return [...times.values()].sort((a, b) => a.at - b.at);
}
export function completedDays(task) {
  const days = new Set(), last = completedAt(task);
  if (last !== null) days.add(ymd(new Date(last)));
  for (const item of history(task)) {
    const at = loggedAt(item);
    if (at !== null) days.add(ymd(new Date(at)));
  }
  return days;
}

const SOURCE = { session: 'focus', task: 'tasks', journal: 'journal', petlog: 'pet', petplan: 'pet' };
const HEALTH = new Set(['water', 'sleep', 'steps', 'move']);
export const sourceOf = o => o.kind === 'health' ? (HEALTH.has(o.type) ? o.type : null) : (Object.hasOwn(SOURCE, o.kind) ? SOURCE[o.kind] : null);

export function activityDate(value) {
  const at = timestamp(value);
  return at === null ? null : ymd(new Date(at));
}

export function rememberDays(queue, changes) {
  if (!changes?.length) return;
  const now = today();
  let changed = false;
  const mark = (source, day) => {
    if (!isDate(day) || day > now) return;
    if (!queue.has(source)) queue.set(source, new Set());
    queue.get(source).add(day);
    changed = true;
  };
  for (const change of changes) {
    for (const o of [change.before, change.after]) {
      if (!o) continue;
      const source = sourceOf(o);
      if (!source) continue;
      if (source === 'tasks') {
        for (const d of completedDays(o)) mark(source, d);
      } else {
        mark(source, source === 'focus' ? activityDate(o.startAt) : o.date || now);
        if (source === 'pet') mark(source, now);
      }
    }
  }
  return changed;
}

// 資料一就緒就接收變更，只存來源和受影響的日期。對應工具載入前也不會漏掉補登。
const queues = new WeakMap();
export function activityDays(store, changed) {
  let queue = queues.get(store);
  if (!queue) {
    queue = { days: new Map() };
    queues.set(store, queue);
    store.on(e => { if (rememberDays(queue.days, e.changes)) queue.changed?.(); });
  }
  if (changed) queue.changed = changed;
  return queue.days;
}
