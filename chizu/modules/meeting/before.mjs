// 開會前：先想清楚要得到什麼，再排議程。上一次留下來的事會自己出現在這裡。
import { html, useState } from '../../core/lib.mjs';
import { Section, Field, Area, Input, Check, Btn, IconBtn, DateField, TimeField, DurationField, EditText, Icon, toast, usePane, takeOut } from './kit.mjs';
import { shortId } from '../../core/id.mjs';
import { dateOf, timeOf, diffMinutes, fmtRelDay } from '../../core/time.mjs';
import { setTaskDone } from '../../core/agenda.mjs';
import { AgendaEdit } from './agenda.mjs';
import { PeopleInput } from './people.mjs';
import { change, edit, leftFrom, newAgenda, nextSlot, setWhen, span, toCalendar, whenOf } from './data.mjs';
import { agendaOf, peopleOf, prepOf } from './logic.mjs';
import { personJoined } from './talk.mjs';

export function Before({ m }) {
  const pane = usePane(), wide = pane.size === 'wide';
  return html`<div class=${wide ? 'mt-two' : 'mt-col'}><div><${Goal} m=${m} /><${Section} title="議程"><${AgendaEdit} m=${m} /></${Section}><${Left} m=${m} /></div>
    <div><${When} m=${m} /><${Prep} m=${m} /></div></div>`;
}
function Goal({ m }) {
  const [v, set] = useState(null), save = () => { if (v !== null && v.trim() !== (m.goal || '')) edit(m.id, { goal: v.trim() }, '改目的'); set(null); };
  return html`<section class="mt-goal"><label for=${'goal' + m.id}>開完之後，要得到什麼</label><${Area} id=${'goal' + m.id} value=${v ?? (m.goal || '')} onInput=${set} onBlur=${save} rows=${1} placeholder="選出四月活動的場地" /></section>`;
}
function When({ m }) {
  const w = whenOf(m), [place, setPlace] = useState(null), slot = nextSlot(), date = w.startAt ? dateOf(w.startAt) : '', start = (w.startAt && timeOf(w.startAt)) || '', len = w.startAt && w.endAt ? diffMinutes(w.startAt, w.endAt) : 60;
  const move = (d, s, n) => setWhen(m, span(d || slot.date, s || slot.start, n)), link = w.url || (/^https?:\/\//.test(w.place) ? w.place : '');
  return html`<${Section} title="時間和人"><div class="mt-form cz-form"><${Field} label=${w.occ ? '什麼時候（跟著日曆）' : '什麼時候'}><div class="mt-when"><${DateField} value=${date} clear=${false} onChange=${(d) => move(d, start, len)} /><${TimeField} value=${start} clear=${false} onChange=${(s) => move(date, s, len)} /><${DurationField} value=${len} onChange=${(n) => move(date, start, n)} /></div></${Field}>
    <${Field} label="地點或連結"><${Input} value=${place ?? w.place} onInput=${setPlace} onBlur=${() => { if (place !== null && place.trim() !== w.place) setWhen(m, { place: place.trim() }); setPlace(null); }} placeholder="三樓會議室" aria-label="地點或連結" end=${link && html`<${IconBtn} n="arrow-square-out" size="s" label="打開連結" onClick=${() => window.open(link, '_blank', 'noopener')} />`} /></${Field}>
    <${Field} label="參加的人"><${PeopleInput} value=${peopleOf(m)} onChange=${(people) => edit(m.id, { people }, '改參加的人')} onAdd=${(l) => { edit(m.id, (x) => ({ people: [...peopleOf(x), ...l] }), '加參加的人'); personJoined(m.id, l); }} /></${Field}>
    ${!w.occ && w.startAt && html`<${Btn} icon="calendar-plus" onClick=${() => { if (toCalendar(m)) toast('放進日曆了', { undo: true }); }}>放進日曆</${Btn}>`}</div></${Section}>`;
}
/** 要準備的東西：有人負責就寫在後面 */
function Prep({ m }) {
  const [t, set] = useState(''), list = prepOf(m), add = () => { const v = t.trim(); set(''); if (v) edit(m.id, (x) => ({ prep: [...prepOf(x), { id: shortId(), text: v, done: false }] }), '加要準備的'); };
  return html`<${Section} title="要準備的" note=${list.length ? `${list.filter((p) => p.done).length}／${list.length}` : ''}><div class="mt-prep">${list.map((p) => html`<div key=${p.id} class=${p.done ? 'is-done' : ''}><${Check} on=${p.done} label=${p.text} onChange=${(done) => change(m.id, 'prep', p.id, { done }, done ? '準備好了' : '還沒準備好')} /><${EditText} value=${p.text} onSave=${(text) => (text ? change(m.id, 'prep', p.id, { text }, '改要準備的') : takeOut(m.id, 'prep', p.id))} /><${IconBtn} n="x" size="s" label=${`拿掉「${p.text}」`} onClick=${() => takeOut(m.id, 'prep', p.id)} /></div>`)}
    <${Input} value=${t} onInput=${set} onEnter=${add} icon="plus" placeholder="報價單、投影機" aria-label="加一樣要準備的" enterkeyhint="done" /></div></${Section}>`;
}
/** 上一次說好的：做完打勾；沒回答的問題一按就排進這次的議程 */
function Left({ m }) {
  const l = leftFrom(m), pane = usePane(); if (!l || (!l.actions.length && !l.asks.length)) return null; const inAgenda = (t) => agendaOf(m).some((a) => a.title === t);
  return html`<${Section} title="上次留下的" action=${html`<${Btn} size="s" kind="plain" onClick=${() => pane.go('#/meeting/' + l.from.id)}>${fmtRelDay(l.from.startAt || l.from.startedAt)}那場</${Btn}>`}><div class="mt-left">${l.actions.map((a) => html`<div key=${a.id}><${Check} on=${false} label=${a.text} onChange=${() => (a.task ? setTaskDone(a.task.id, true) : change(l.from.id, 'entries', a.id, { done: true }, '做完了'))} /><span>${a.who ? `${a.who}：` : ''}${a.text}</span>${a.due && html`<small>${fmtRelDay(a.due)}前</small>`}</div>`)}
    ${l.asks.map((a) => html`<div key=${a.id}><${Icon} n="circle-help" /><span>${a.text}</span>${inAgenda(a.text) ? html`<small>在議程裡</small>` : html`<${Btn} size="s" kind="plain" onClick=${() => edit(m.id, (x) => ({ agenda: [...agendaOf(x), ...newAgenda([{ title: a.text, minutes: 10 }])] }), '排進議程')}>排進議程</${Btn}>`}</div>`)}</div></${Section}>`;
}
