// 只暫存哪些來源、哪幾天有異動，不保留原始紀錄。即使島嶼仍在載入，也能接到剛匯入的資料。
import { dateOf, today } from '../../core/time.mjs';

const SOURCE = { session: 'focus', task: 'tasks', journal: 'journal', petlog: 'pet', petplan: 'pet' };
const HEALTH = new Set(['water', 'sleep', 'steps', 'move']);
export const sourceOf = o => o.kind === 'health' ? (HEALTH.has(o.type) ? o.type : null) : (Object.hasOwn(SOURCE, o.kind) ? SOURCE[o.kind] : null);

export function completedDays(task) {
  const days = new Set();
  if (task.doneAt) days.add(dateOf(task.doneAt));
  // 一件重複待辦的 doneAt 和 doneLog 可能同時指向同一天。
  for (const item of Array.isArray(task.doneLog) ? task.doneLog : []) {
    const when = typeof item === 'string' ? item : item?.at || item?.date;
    if (when) days.add(dateOf(when));
  }
  return days;
}

export function rememberDays(queue, changes) {
  if (!changes?.length) return;
  const now = today();
  const mark = (source, day) => {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day > now) return;
    if (!queue.has(source)) queue.set(source, new Set());
    queue.get(source).add(day);
  };
  for (const change of changes) {
    for (const o of [change.before, change.after]) {
      if (!o) continue;
      const source = sourceOf(o);
      if (!source) continue;
      if (source === 'tasks') {
        for (const d of completedDays(o)) mark(source, d);
      } else {
        mark(source, source === 'focus' && o.startAt ? dateOf(o.startAt) : o.date || now);
        if (source === 'pet') mark(source, now);
      }
    }
  }
}
