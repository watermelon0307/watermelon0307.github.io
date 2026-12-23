// 排日期：開始、截止、提醒、負責人、重要、進度。變成待辦或日程之後，這裡改了那邊也會改。
import { html } from '../../core/lib.mjs';
import { sheet, Field, DateField, TimeField, ReminderField, Seg, Slider, Btn, Icon, Chip, pickObject, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today, addDays, weekday, fmtRelDay } from '../../core/time.mjs';
import { toEvent, toTask, taskOf, eventOf } from './data.mjs';
import { checksOf } from './text.mjs';

const PRI = [{ v: 'low', label: '有空再說' }, { v: 'normal', label: '普通' }, { v: 'high', label: '重要' }];
const shared = (notes, k) => (notes.every((o) => (o[k] ?? null) === (notes[0][k] ?? null)) ? notes[0][k] ?? null : null);
export const openPlan = (ids) => sheet(({ close }) => html`<${Plan} ids=${ids} close=${close} />`, { title: ids.length > 1 ? `排 ${ids.length} 張的日期` : '排日期', size: 'm' });
function Plan({ ids, close }) {
  const notes = ids.map((id) => store.get(id)).filter((o) => o && !o.deletedAt); if (!notes.length) return html`<p class="cz-dim">這張便利貼已經不在了。</p>`;
  const one = notes.length === 1 ? notes[0] : null, val = (k) => shared(notes, k), set = (up, label = '排日期') => store.updateMany(ids, up, { label }), T = today(), due = val('due'), start = val('start'), task = one && taskOf(one), ev = one && eventOf(one), checks = one ? checksOf(one.content) : { all: 0 };
  const quick = [['今天', T], ['明天', addDays(T, 1)], ['這星期五', addDays(T, (5 - weekday(T) + 7) % 7)], ['下星期一', addDays(T, 8 - weekday(T))]].filter(([, d], i, l) => l.findIndex((x) => x[1] === d) === i), who = val('assignee');
  const pick = async (e) => { const id = await pickObject(e.currentTarget, { kinds: ['person'], title: '誰負責' }); if (id) set({ assignee: typeof id === 'string' ? id : id.id }, '指定負責人'); };
  return html`<div class="sw-plan">${one && html`<p class="sw-plan-t">${titleOf(one)}</p>`}
    <${Field} label="截止"><div class="sw-quick">${quick.map(([n, d]) => html`<button type="button" key=${n} class=${due === d ? 'is-on' : ''} onClick=${() => set({ due: due === d ? null : d, ...(start && start > d && { start: d }) })}>${n}</button>`)}</div><div class="sw-two"><${DateField} value=${due} label="截止日期" placeholder="自己選日期" onChange=${(d) => set({ due: d || null, ...(!d && { dueTime: null }), ...(d && start && start > d && { start: d }) })} /><${TimeField} value=${val('dueTime')} label="截止時間" placeholder="整天" onChange=${(t) => set({ dueTime: t || null, ...(!due && t && { due: T }) })} /></div></${Field}>
    <${Field} label="開始"><div class="sw-two"><${DateField} value=${start} label="開始日期" placeholder="不指定" onChange=${(d) => { if (d && due && d > due) { set({ start: d, due: d }); toast(`截止也移到 ${fmtRelDay(d)}`); } else set({ start: d || null, ...(!d && { startTime: null }) }); }} /><${TimeField} value=${val('startTime')} label="開始時間" placeholder="整天" onChange=${(t) => set({ startTime: t || null, ...(!start && t && { start: due || T }) })} /></div></${Field}>
    <${Field} label="提醒"><${ReminderField} value=${notes[0].reminders || []} onChange=${(v) => set({ reminders: v, ...(!due && !start && v.length && { due: T }) }, '改提醒')} /></${Field}>
    <${Field} label="負責人"><div class="sw-quick">${who ? html`<${Chip} icon="user" onRemove=${() => set({ assignee: null }, '拿掉負責人')}>${titleOf(store.get(who) || { title: String(who) })}</${Chip}>` : html`<button type="button" onClick=${pick}><${Icon} n="user-plus" size=${16} />選一個人</button>`}</div></${Field}>
    <${Field} label="重要程度"><${Seg} block value=${val('priority') === 'critical' ? 'high' : val('priority') || 'normal'} label="重要程度" options=${PRI} onChange=${(v) => set({ priority: v }, '改重要程度')} /></${Field}>
    <${Field} label="進度">${checks.all ? html`<p class="cz-dim">勾了 ${checks.done}／${checks.all} 項</p>` : html`<${Slider} value=${val('progress') || 0} step=${10} label="進度" format=${(v) => v + '%'} onChange=${() => {}} onDone=${(v) => set({ progress: v || null, ...(v === 100 ? { done: true } : { done: false }) }, '改進度')} />`}</${Field}>
    ${one && html`<div class="sw-linked">${task ? html`<button type="button" onClick=${() => { close(); go(routeOf(task)); }}><${Icon} n="check-circle" /><span><b>已經在待辦裡</b><small>兩邊會一起更新</small></span><${Icon} n="chevron-right" size=${18} /></button>` : html`<button type="button" onClick=${async () => { await toTask(one.id); toast('也放進待辦了', { undo: true, icon: 'check-circle' }); }}><${Icon} n="check-circle" /><span><b>也放進待辦</b><small>勾完成時一起完成</small></span><${Icon} n="plus" size=${18} /></button>`}${ev ? html`<button type="button" onClick=${() => { close(); go(routeOf(ev)); }}><${Icon} n="calendar-blank" /><span><b>已經在日曆上</b><small>兩邊會一起更新</small></span><${Icon} n="chevron-right" size=${18} /></button>` : html`<button type="button" onClick=${() => { toEvent(one.id); toast('放到日曆上了', { undo: true, icon: 'calendar-check' }); }}><${Icon} n="calendar-blank" /><span><b>也放到日曆上</b><small>沒選日期就放今天</small></span><${Icon} n="plus" size=${18} /></button>`}</div>`}
    ${(due || start) && html`<${Btn} block onClick=${() => { set({ due: null, start: null, dueTime: null, startTime: null, reminders: [] }, '清掉日期'); close(); }}>清掉日期</${Btn}>`}</div>`;
}
