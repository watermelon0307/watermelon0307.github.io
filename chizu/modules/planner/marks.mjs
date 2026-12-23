// 年、季、月要標出來的重要日子：專案期限、里程碑、重要的行程、連著目標的期限。
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { occurrences } from '../../core/agenda.mjs';
import { dateOf } from '../../core/time.mjs';

const big = (o) => ['high', 'critical'].includes(o.priority);
/** → [{ id, date, title, to, done, kind }]，照日期排 */
export function marksIn(from, to) {
  const inside = (d) => d && d >= from && d <= to, out = [];
  for (const p of store.all('project', { archived: false })) if (inside(p.due)) out.push({ id: p.id, date: p.due, title: titleOf(p), to: routeOf(p), done: p.status === 'done', kind: 'project' });
  for (const t of store.all('task', { archived: false })) if (inside(t.due) && t.status !== 'cancelled' && (t.milestone || big(t) || t.goalId)) out.push({ id: t.id, date: t.due, title: titleOf(t), to: routeOf(t), done: t.status === 'done', kind: 'task' });
  const seen = new Set();
  for (const o of occurrences(from, to)) { const e = o.event; if (seen.has(e.id) || e.recurrence || e.status === 'cancelled' || !(big(e) || e.template === 'exam' || o.allDay)) continue; seen.add(e.id); const d = o.date < from ? from : o.date; out.push({ id: e.id, date: d, title: titleOf(e), to: `#/calendar/${dateOf(o.startAt)}/${e.id}`, done: e.status === 'done', kind: 'event' }); }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
