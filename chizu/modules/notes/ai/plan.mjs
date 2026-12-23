// 把筆記排進日程：起訖、期限、優先、負責人、提醒、進度。真正的資料是一件待辦（note.taskId），所以在待辦或月曆改了，這裡就是新的。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { fmtRelDay, today, dateOf, timeOf, localTz, nowISO } from '../../../core/time.mjs';
import { setTaskDone } from '../../../core/agenda.mjs';
import { go } from '../../../core/router.mjs';
import { sheet, toast, Field, DateField, TimeField, ReminderField, Seg, Input, Btn, Chip, cx, Icon } from '../../../core/ui.mjs';
import { nameOf } from '../data.mjs';

const PRI = [{ v: 'low', label: '低' }, { v: 'normal', label: '一般' }, { v: 'high', label: '重要' }, { v: 'urgent', label: '緊急' }], STATE = [{ v: 'todo', label: '還沒開始' }, { v: 'doing', label: '進行中' }, { v: 'done', label: '完成' }];
export const planOf = (o, peek) => { const t = o?.taskId && (peek ? store.peek(o.taskId) : store.get(o.taskId)); return t && !t.deletedAt ? t : null; };
/** 筆記或便利貼的排程寫進待辦；還沒有就建一件，兩邊互相連著 */
export function savePlan(id, patch) {
  const o = store.peek(id), had = planOf(o, true), { status, ...rest } = patch;
  return store.tx('排進日程', () => {
    const t = had ? store.update(had.id, { ...rest, title: nameOf(o) || had.title }) : store.create('task', { title: nameOf(o), ...rest, links: [{ to: id, rel: '來自' }], source: { kind: o.kind, id } });
    if (!had) store.update(id, { taskId: t.id });
    if (status && status !== store.peek(t.id).status) { if (status === 'done' || had?.status === 'done') setTaskDone(t.id, status === 'done'); if (status !== 'done') store.update(t.id, { status }); }
    return store.peek(t.id);
  });
}
export const dropPlan = (id) => store.tx('不排日程了', () => { const o = store.peek(id), t = planOf(o, true); store.update(id, { taskId: null }); if (t) store.remove(t.id); });
export function planText(t) {
  if (!t) return ''; if (t.status === 'done') return '完成了';
  const late = t.due && t.due < today(), when = t.due ? `${late ? '過期・' : ''}${fmtRelDay(t.due)}${t.dueTime ? ' ' + t.dueTime : ''}到期` : t.start ? `${fmtRelDay(t.start)}開始` : t.status === 'doing' ? '進行中' : '有排程';
  return [when, t.assignee].filter(Boolean).join('・');
}
/** 小小一顆：有排程就說什麼時候，點了改 */
export function PlanChip({ id }) { const o = store.get(id), t = planOf(o); return html`<${Chip} icon="calendar-clock" tone=${t?.due && t.due < today() && t.status !== 'done' ? 'bad' : undefined} onClick=${() => openPlan(id)}>${t ? planText(t) : '排進日程'}</${Chip}>`; }
function Plan({ id, close }) {
  const o = store.get(id), t = planOf(o) || {}, [v, set] = useState({ start: t.start || null, startTime: t.plannedAt ? timeOf(t.plannedAt) : null, due: t.due || null, dueTime: t.dueTime || null, priority: t.priority || 'normal', assignee: t.assignee || '', reminders: t.reminders || [], status: t.status || 'todo' }), [bad, setBad] = useState(''), put = (p) => { setBad(''); set((x) => ({ ...x, ...p })); };
  const people = store.all('person').map(titleOf).slice(0, 4);
  const save = async () => {
    if (v.start && v.due && v.due < v.start) return setBad('結束比開始早，換一下日期。');
    const { zonedToISO } = await import('../../../cal/index.mjs'), at = v.start && v.startTime ? zonedToISO(v.start, v.startTime, localTz()) : null, span = at && v.due && v.dueTime ? (Date.parse(zonedToISO(v.due, v.dueTime, localTz())) - Date.parse(at)) / 60000 : null;
    savePlan(id, { start: v.start, plannedAt: at, due: v.due, dueTime: v.due ? v.dueTime : null, priority: v.priority, assignee: v.assignee.trim() || null, reminders: v.reminders, status: v.status, ...(span > 0 && span <= 1440 && { estimate: span }) });
    toast('排好了', { icon: 'calendar-clock', undo: true, action: undefined }); close(true);
  };
  return html`<div class="ntai-plan"><div class="ntai-2"><${Field} label="開始"><div class="ntai-dt"><${DateField} value=${v.start} onChange=${(start) => put({ start })} /><${TimeField} value=${v.startTime} onChange=${(startTime) => put({ startTime, start: v.start || today() })} /></div></${Field}>
      <${Field} label="結束或期限" error=${bad}><div class="ntai-dt"><${DateField} value=${v.due} onChange=${(due) => put({ due })} /><${TimeField} value=${v.dueTime} onChange=${(dueTime) => put({ dueTime, due: v.due || v.start || today() })} /></div></${Field}></div>
    <${Field} label="優先"><${Seg} block value=${v.priority} onChange=${(priority) => put({ priority })} options=${PRI} /></${Field}><${Field} label="進度"><${Seg} block value=${v.status} onChange=${(status) => put({ status })} options=${STATE} /></${Field}>
    <${Field} label="誰負責"><${Input} value=${v.assignee} onInput=${(assignee) => put({ assignee })} placeholder="沒有就空著" aria-label="誰負責" />${people.length > 0 && html`<div class="ntai-tips">${people.map((p) => html`<${Chip} key=${p} on=${v.assignee === p} onClick=${() => put({ assignee: p })}>${p}</${Chip}>`)}</div>`}</${Field}>
    <${Field} label="提醒"><${ReminderField} value=${v.reminders} onChange=${(reminders) => put({ reminders })} /></${Field}>
    <footer class="ntai-ft">${t.id && html`<${Btn} kind="plain" onClick=${() => { dropPlan(id); toast('已從待辦拿掉', { undo: true }); close(); }}>不排了</${Btn}><${Btn} kind="plain" onClick=${() => { close(); go('#/tasks/' + t.id); }}>看待辦</${Btn}>`}<${Btn} kind="primary" onClick=${save}>存起來</${Btn}></footer></div>`;
}
export const openPlan = (id) => sheet(({ close }) => html`<${Plan} id=${id} close=${close} />`, { title: '排進日程', sub: nameOf(store.peek(id)), size: 's' }).done;
/** 筆記改了名字，待辦跟著改（待辦那邊自己改過就不動） */
export function followName(note, was) { const t = planOf(note, true); if (t && was && t.title === was && nameOf(note) !== was) store.update(t.id, { title: nameOf(note) }, { undo: false }); }
export { cx, Icon, dateOf, nowISO };
