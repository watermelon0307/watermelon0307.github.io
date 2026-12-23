// 把筆記變成待辦：起訖、期限、優先、負責人、提醒、進度的面板。資料與規則在 ../todo.mjs
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { today, timeOf, localTz } from '../../../core/time.mjs';
import { go } from '../../../core/router.mjs';
import { sheet, toast, Field, DateField, TimeField, ReminderField, Seg, Input, Btn, Chip, loadCSS } from '../../../core/ui.mjs';
import { nameOf } from '../data.mjs';
import { dropPlan, isLate, planOf, planText, savePlan } from '../todo.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export { dropPlan, followName, planOf, planText, savePlan } from '../todo.mjs';

const PRI = [{ v: 'low', label: '低' }, { v: 'normal', label: '一般' }, { v: 'high', label: '重要' }, { v: 'urgent', label: '緊急' }], STATE = [{ v: 'todo', label: '還沒開始' }, { v: 'doing', label: '進行中' }, { v: 'done', label: '完成' }];
/** 小小一顆：有排程就說什麼時候，點了改 */
export function PlanChip({ id }) { const o = store.get(id), t = planOf(o); return html`<${Chip} icon="calendar-clock" tone=${isLate(t) ? 'bad' : undefined} onClick=${() => openPlan(id)}>${t ? planText(t) : '變成待辦'}</${Chip}>`; }
function Plan({ id, close }) {
  const o = store.get(id), t = planOf(o) || {}, [v, set] = useState({ start: t.start || null, startTime: t.plannedAt ? timeOf(t.plannedAt) : null, due: t.due || null, dueTime: t.dueTime || null, priority: t.priority || 'normal', assignee: t.assignee || '', reminders: t.reminders || [], status: t.status || 'todo' }), [bad, setBad] = useState(''), put = (p) => { setBad(''); set((x) => ({ ...x, ...p })); };
  const people = store.all('person').map(titleOf).slice(0, 4);
  const save = async () => {
    if (v.start && v.due && v.due < v.start) return setBad('結束比開始早，換一下日期。');
    const { zonedToISO } = await import('../../../cal/index.mjs'), at = v.start && v.startTime ? zonedToISO(v.start, v.startTime, localTz()) : null, span = at && v.due && v.dueTime ? (Date.parse(zonedToISO(v.due, v.dueTime, localTz())) - Date.parse(at)) / 60000 : null;
    savePlan(id, { start: v.start, plannedAt: at, due: v.due, dueTime: v.due ? v.dueTime : null, priority: v.priority, assignee: v.assignee.trim() || null, reminders: v.reminders, status: v.status, ...(span > 0 && span <= 1440 && { estimate: span }) });
    toast(t.id ? '改好了' : '變成待辦了', { icon: 'circle-check', undo: true }); close(true);
  };
  return html`<div class="ntai-plan"><div class="ntai-2"><${Field} label="開始"><div class="ntai-dt"><${DateField} value=${v.start} onChange=${(start) => put({ start })} /><${TimeField} value=${v.startTime} onChange=${(startTime) => put({ startTime, start: v.start || today() })} /></div></${Field}>
      <${Field} label="結束或期限" error=${bad}><div class="ntai-dt"><${DateField} value=${v.due} onChange=${(due) => put({ due })} /><${TimeField} value=${v.dueTime} onChange=${(dueTime) => put({ dueTime, due: v.due || v.start || today() })} /></div></${Field}></div>
    <${Field} label="優先"><${Seg} block value=${v.priority} onChange=${(priority) => put({ priority })} options=${PRI} /></${Field}><${Field} label="進度"><${Seg} block value=${v.status} onChange=${(status) => put({ status })} options=${STATE} /></${Field}>
    <${Field} label="誰負責"><${Input} value=${v.assignee} onInput=${(assignee) => put({ assignee })} placeholder="沒有就空著" aria-label="誰負責" />${people.length > 0 && html`<div class="ntai-tips">${people.map((p) => html`<${Chip} key=${p} on=${v.assignee === p} onClick=${() => put({ assignee: p })}>${p}</${Chip}>`)}</div>`}</${Field}>
    <${Field} label="提醒"><${ReminderField} value=${v.reminders} onChange=${(reminders) => put({ reminders })} /></${Field}>
    <footer class="ntai-ft">${t.id && html`<${Btn} kind="plain" onClick=${() => { dropPlan(id); toast('待辦拿掉了，筆記還在', { undo: true }); close(); }}>拿掉待辦</${Btn}><${Btn} kind="plain" onClick=${() => { close(); go('#/tasks/' + t.id); }}>看待辦</${Btn}>`}<${Btn} kind="primary" onClick=${save}>${t.id ? '存起來' : '變成待辦'}</${Btn}></footer></div>`;
}
export const openPlan = (id) => sheet(({ close }) => html`<${Plan} id=${id} close=${close} />`, { title: planOf(store.peek(id), true) ? '這則筆記的待辦' : '變成待辦', sub: nameOf(store.peek(id)), size: 's' }).done;
