// 筆記連著的待辦：起訖、期限、優先、負責人、提醒、進度都存在那一件待辦（note.taskId），所以在待辦或月曆改了，筆記這裡就是新的。
import { store } from '../../core/store.mjs';
import { fmtRelDay, today } from '../../core/time.mjs';
import { setTaskDone } from '../../core/agenda.mjs';
import { nameOf } from './data.mjs';

export const planOf = (o, peek) => { const t = o?.taskId && (peek ? store.peek(o.taskId) : store.get(o.taskId)); return t && !t.deletedAt ? t : null; };
/** 筆記或便利貼的排程寫進待辦；還沒有就建一件，兩邊互相連著 */
export function savePlan(id, patch) {
  const o = store.peek(id), had = planOf(o, true), { status, ...rest } = patch;
  return store.tx(had ? '改待辦的安排' : '變成待辦', () => {
    const t = had ? store.update(had.id, rest) : store.create('task', { title: nameOf(o), ...rest, links: [{ to: id, rel: '來自' }], source: { kind: o.kind, id } });
    if (!had) store.update(id, { taskId: t.id }, { keepTime: true });
    if (status && status !== store.peek(t.id).status) { if (status === 'done' || had?.status === 'done') setTaskDone(t.id, status === 'done'); if (status !== 'done') store.update(t.id, { status }); }
    return store.peek(t.id);
  });
}
export const dropPlan = (id) => store.tx('拿掉連著的待辦', () => { const o = store.peek(id), t = planOf(o, true); store.update(id, { taskId: null }, { keepTime: true }); if (t) store.remove(t.id); });
export const isLate = (t) => !!t?.due && t.due < today() && t.status !== 'done';
export function planText(t) {
  if (!t) return ''; if (t.status === 'done') return '完成了';
  const when = t.due ? `${isLate(t) ? '過期・' : ''}${fmtRelDay(t.due)}${t.dueTime ? ' ' + t.dueTime : ''}到期` : t.start ? `${fmtRelDay(t.start)}開始` : t.status === 'doing' ? '進行中' : '在待辦裡';
  return [when, t.assignee].filter(Boolean).join('・');
}
/** 筆記改了名字，待辦跟著改（待辦那邊自己改過就不動） */
export function followName(id, was) { const o = store.peek(id), t = planOf(o, true), now = nameOf(o); if (t && was && t.title === was && now !== was) store.update(t.id, { title: now }); }
