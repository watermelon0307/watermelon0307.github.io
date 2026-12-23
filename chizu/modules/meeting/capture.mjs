// 隨手記：打一句、按 Enter。先記成什麼都行，之後一按就能變成決定或要做的事。
import { html, useRef, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Check, EditText, Input, Empty, menu, toast, usePane, cx, isTouch } from './kit.mjs';
import { useTalk } from '../../core/ui.mjs';
import { pickDate } from '../../core/ui/pickers.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { setTaskDone } from '../../core/agenda.mjs';
import { live } from '../recorder/engine.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { actionOf, addEntry, change, drop, setAction, toTasks } from './data.mjs';
import { agendaOf, entriesOf, peopleOf } from './logic.mjs';
import { readAction } from './read.mjs';
import { whoMenu } from './people.mjs';

export const KINDS = { note: { label: '筆記', icon: 'text', hint: '記一件事' }, decision: { label: '決定', icon: 'gavel', hint: '決定了什麼' }, action: { label: '要做的事', icon: 'circle-check', hint: '小美 週五前 報價單' } };
const namesIn = (m) => ['我', ...peopleOf(m).map((p) => p.name)];

export function Capture({ m }) {
  const [type, setType] = useState('note'), [text, set] = useState(''), [fresh, setFresh] = useState(null), box = useRef(), talk = useTalk({ value: text, set, who: 'meeting' }), read = type === 'action' && text.trim() ? readAction(text, { names: namesIn(m), ctx: nlContext() }) : null;
  const put = () => { if (!text.trim()) return; const e = addEntry(m.id, type === 'action' ? { type, ...read } : { type, text }); set(''); talk.done?.(); setFresh(type === 'decision' ? e.id : null); if (type !== 'decision' || isTouch) box.current?.focus(); };
  return html`<div class="mt-cap"><div class=${cx('mt-cap-in', 'is-' + type)}><div class="mt-cap-k" role="radiogroup" aria-label="記成什麼">${Object.entries(KINDS).map(([k, v]) => html`<button type="button" key=${k} role="radio" aria-checked=${type === k} class=${type === k ? 'is-on' : ''} onClick=${() => { setType(k); box.current?.focus(); }}><${Icon} n=${v.icon} />${v.label}</button>`)}</div>
      <${Input} inputRef=${box} value=${text} onInput=${set} onEnter=${put} placeholder=${KINDS[type].hint} aria-label=${KINDS[type].hint} enterkeyhint="done" autocomplete="off" end=${html`${!live.value && talk.can && !text && html`<${IconBtn} n="mic" size="s" label=${talk.on ? '停止聽寫' : '用說的'} on=${talk.on} onClick=${talk.toggle} />`}${text.trim() && html`<${Btn} size="s" onClick=${put}>記下</${Btn}>`}`} />
      ${read && (read.who || read.due) && html`<p class="mt-read">${[read.who && `交給${read.who}`, read.due && `${fmtRelDay(read.due)}前`, read.text].filter(Boolean).join('・')}</p>`}</div>
    <${Entries} m=${m} fresh=${fresh} newest /></div>`;
}

/** 新的在最上面（開會中）；開完之後照順序看 */
export function Entries({ m, only, newest, fresh, empty = true }) {
  const list = entriesOf(m).filter((e) => !only || only.includes(e.type)), show = newest ? [...list].reverse() : list, title = (id) => agendaOf(m).find((a) => a.id === id)?.title; let last;
  if (!show.length) return empty ? html`<${Empty} small icon="notebook-pen" title="還沒記下什麼" text="說好的事當場記，散會就不用再補。" />` : null;
  return html`<div class="mt-ens">${show.map((e) => { const head = !only && e.item !== last && title(e.item); last = e.item; return html`${head && html`<h4 key=${'h' + e.id}>${head}</h4>`}<${Entry} key=${e.id} m=${m} e=${e} fresh=${fresh === e.id} />`; })}</div>`;
}
function Entry({ m, e, fresh }) {
  const pane = usePane(), a = e.type === 'action' ? actionOf(e) : null, set = (p, label) => change(m.id, 'entries', e.id, p, label);
  const more = (ev) => menu(ev.currentTarget, [...Object.entries(KINDS).filter(([k]) => k !== e.type && !a?.task).map(([k, v]) => ({ label: `變成${v.label}`, icon: v.icon, run: () => set(k === 'action' ? { type: k, ...readAction(e.text, { names: namesIn(m), ctx: nlContext() }) } : { type: k }, `變成${v.label}`) })), a && !a.task && { label: '加進待辦', icon: 'list-plus', run: () => { toTasks(m.id, [e.id]); toast('加進待辦了', { undo: true }); } }, a?.task && { label: '打開待辦', icon: 'arrow-square-out', run: () => pane.go('#/tasks/' + a.task.id) }, '-', { label: '刪掉', icon: 'trash', danger: true, run: () => { drop(m.id, 'entries', e.id, '刪掉一筆'); toast('刪掉了', { undo: true }); } }]);
  return html`<div class=${cx('mt-en is-' + e.type, a?.done && 'is-done')}><span class="mt-en-i">${a ? html`<${Check} on=${a.done} label=${a.text} onChange=${(on) => (a.task ? setTaskDone(a.task.id, on) : set({ done: on }, on ? '做完了' : '還沒做完'))} />` : e.type === 'decision' ? html`<${Icon} n="gavel" />` : html`<i />`}</span>
    <div class="mt-en-b"><${EditText} tag="p" multiline value=${a ? a.text : e.text} onSave=${(text) => { if (!text) return; a ? setAction(m.id, e, { text }) : set({ text }, '改紀錄'); }} />
      ${e.type === 'decision' && html`<${Why} value=${e.why} open=${fresh} onSave=${(why) => set({ why }, '改原因')} />`}
      ${a && html`<div class="mt-en-m"><button type="button" class=${a.who ? '' : 'is-none'} onClick=${(ev) => whoMenu(ev.currentTarget, m, a.who, (who) => setAction(m.id, e, { who }))}><${Icon} n="user" />${a.who || '交給誰'}</button><button type="button" class=${a.due ? '' : 'is-none'} onClick=${async (ev) => { const d = await pickDate(ev.currentTarget, a.due, { clear: true }); if (d !== undefined) setAction(m.id, e, { due: d || null }); }}><${Icon} n="calendar" />${a.due ? `${fmtRelDay(a.due)}前` : '什麼時候前'}</button>${a.task && html`<a href=${'#/tasks/' + a.task.id}>在待辦裡</a>`}</div>`}</div>
    <${IconBtn} n="dots-three" size="s" label="更多" onClick=${more} /></div>`;
}
/** 決定的原因：剛記下決定時直接打開讓人接著寫，之後點一下就能補 */
function Why({ value, open, onSave }) {
  const [ed, set] = useState(!!open && !value), [v, setV] = useState(value || ''), done = () => { set(false); if (v.trim() !== (value || '')) onSave(v.trim()); };
  if (!ed) return html`<button type="button" class=${cx('mt-why', !value && 'is-none')} onClick=${() => { setV(value || ''); set(true); }}>${value || '寫下原因'}</button>`;
  return html`<${Input} class="mt-why-in" auto value=${v} onInput=${setV} onEnter=${done} onBlur=${done} placeholder="為什麼這樣決定" aria-label="為什麼這樣決定" enterkeyhint="done" />`;
}
