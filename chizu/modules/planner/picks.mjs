// 計畫本左頁上的空格：這週三件重要的、今天的 1-3-5。空的格子點一下就能寫，或從該做的事裡挑。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { setTaskDone, wasDoneOn } from '../../core/agenda.mjs';
import { today, fmtDuration } from '../../core/time.mjs';
import { Check, IconBtn, Input, Btn, popover, toast, cx } from '../../core/ui.mjs';
import { has } from '../../core/find.mjs';
import { putSlot, dropSlot, candidates } from '../tasks/plan.mjs';
import { setWeek, weekNote, focusOf, pool, whenText } from './week.mjs';
import { SIZES, slotsOf, placed } from './day.mjs';
import { rangeOf } from './periods.mjs';
import { Go, KindChip } from './parts.mjs';

/** 挑一件待辦：打字會篩選，沒有的按 Enter 就新增 */
export const pickTask = (anchor, { list, seed = {}, title = '放哪一件' }) => popover(anchor, ({ close }) => html`<${TaskPicker} list=${list} seed=${seed} title=${title} close=${close} />`, { width: 340 }).done;
function TaskPicker({ list, seed, title, close }) {
  const [q, set] = useState(''), hits = (typeof list === 'function' ? list() : list).filter((x) => has(titleOf(x.t), q)).slice(0, 8), make = () => { const t = q.trim(); if (t) close(store.create('task', { title: t, ...seed }, { label: '新增待辦' }).id); };
  return html`<div class="pl-pick"><${Input} auto value=${q} onInput=${set} onEnter=${make} placeholder="寫一件事" aria-label=${title} enterkeyhint="done" end=${q.trim() && html`<${Btn} size="s" kind="plain" onClick=${make}>新增</${Btn}>`} />
    ${hits.length > 0 && html`<div role="listbox" aria-label="該做的事">${hits.map(({ t, why }) => html`<button type="button" role="option" key=${t.id} onClick=${() => close(t.id)}><b>${titleOf(t)}</b><small>${why || whenText(t)}</small></button>`)}</div>`}${!hits.length && !q && html`<p class="pl-quiet">目前沒有等著做的事，直接寫一件。</p>`}</div>`;
}
const finish = (t, v) => { setTaskDone(t.id, v); if (v) toast(`完成「${titleOf(t)}」`, { undo: true, tone: 'ok' }); };
function Line({ t, done, meta, onDrop, drop }) {
  return html`<div class=${cx('pl-t', done && 'is-done')}><${Check} on=${!!done} label=${`完成「${titleOf(t)}」`} onChange=${(v) => finish(t, v)} /><${Go} to=${'#/tasks/' + t.id}><b>${titleOf(t)}</b></${Go}>${meta && html`<small class="num">${meta}</small>`}<${IconBtn} n="x" size="s" label=${`${drop}「${titleOf(t)}」`} onClick=${onDrop} /></div>`;
}
const Hole = ({ label, onClick }) => html`<button type="button" class="pl-hole" onClick=${onClick}><i />${label}</button>`;

export function WeekFocus({ week }) {
  const list = focusOf(week), r = rangeOf('week', week), ids = weekNote(week).focus, put = (l) => setWeek(week, { focus: l }), past = r.to < today();
  const add = async (e) => { const id = await pickTask(e.currentTarget, { list: () => pool(week).filter((x) => !ids.includes(x.t.id)), seed: { due: null, start: r.from > today() ? r.from : today() }, title: '這週重要的一件' }); if (id) put([...weekNote(week).focus, id].slice(0, 3)); };
  const drop = (t) => { put(ids.filter((x) => x !== t.id)); toast(`拿掉「${titleOf(t)}」`, { undo: store.addUndo('拿掉一件', () => put(ids)) }); };
  if (past && !list.length) return null;
  return html`<div class="pl-focus"><header><h2>三件重要的</h2></header>${list.map((t) => html`<${Line} key=${t.id} t=${t} done=${t.status === 'done'} meta=${t.status === 'done' ? '' : placed(t, today()) || ''} drop="拿掉" onDrop=${() => drop(t)} />`)}${!past && Array.from({ length: 3 - list.length }, (_, i) => html`<${Hole} key=${'h' + i} label=${['第一件', '第二件', '第三件'][list.length + i]} onClick=${add} />`)}</div>`;
}
const HOLE = { big: '最想做成的一件', mid: '加一件中的', small: '加一件小的' };
export function DayPicks({ date }) {
  const slots = slotsOf(date), all = SIZES.flatMap((s) => slots[s.id]), left = all.filter((t) => !(t.status === 'done' || wasDoneOn(t, date))).length, isToday = date === today(), past = date < today();
  const add = (size) => async (e) => { const id = await pickTask(e.currentTarget, { list: () => candidates(date).map((t) => ({ t })), seed: { start: date }, title: '放哪一件' }); if (id) putSlot(id, size, date); };
  const meta = (t) => placed(t, date) || (t.estimate ? fmtDuration(t.estimate) : '');
  return html`<div class="pl-135"><header><h2>${isToday ? '今天要做的' : '這天要做的'}</h2><${KindChip} date=${date} /></header>
    ${SIZES.map((s) => html`<div key=${s.id} class=${'pl-size is-' + s.id}><h3>${s.name}</h3>${slots[s.id].map((t) => html`<${Line} key=${t.id} t=${t} done=${t.status === 'done' || wasDoneOn(t, date)} meta=${meta(t)} drop="拿出" onDrop=${() => { dropSlot(t.id); toast(`「${titleOf(t)}」拿出來了`, { undo: true }); }} />`)}${!past && slots[s.id].length < s.max && html`<${Hole} label=${HOLE[s.id]} onClick=${add(s.id)} />`}</div>`)}
    ${isToday && html`<div class="pl-ease">${left > 0 && html`<${Btn} size="s" icon="calendar-arrow-down" onClick=${() => import('./moves.mjs').then((m) => m.openOverflow(date))}>今天做不完</${Btn}>`}<${Btn} size="s" icon="feather" onClick=${() => import('./moves.mjs').then((m) => m.openEasy(date))}>今天很累</${Btn}></div>`}</div>`;
}
