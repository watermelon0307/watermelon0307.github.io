// 輪班表的小視窗：班別、排一輪、加人與改名。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, endOfMonth, diffDays } from '../../../core/time.mjs';
import { Btn, Icon, Field, Input, Select, Toggle, TimeField, DateField, ColorDots, Note, sheet, menu, prompt, confirm, toast, loadCSS } from '../../../core/ui.mjs';
import { shiftSetup, saveSetup, newId, shiftEvent, fillShifts } from './shift-data.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
export const Badge = ({ t }) => html`<span class="cv-sh cv-own" style=${{ '--own': t.color }}>${t.name}</span>`;

// ---------- 班別 ----------
function TypeRow({ t, open, toggle, edit, drop }) {
  const timed = !!t.start;
  return html`<section class="cv-st"><button type="button" aria-expanded=${open} onClick=${toggle}><${Badge} t=${t} /><b>${t.full}</b><small>${timed ? `${t.start}–${t.end}` : '整天'}</small><${Icon} n=${open ? 'chevron-up' : 'chevron-down'} /></button>
    ${open && html`<div><${Field} label="名稱"><${Input} value=${t.full} onInput=${(v) => edit({ full: v })} label="班別名稱" /></${Field}>
      <${Field} label="表上寫什麼" hint="一個字最清楚"><${Input} value=${t.name} onInput=${(v) => edit({ name: v })} label="表上寫什麼" /></${Field}>
      <label class="cv-lay-s"><span>有上班時間</span><${Toggle} on=${timed} label="有上班時間" onChange=${(v) => edit(v ? { start: '09:00', end: '18:00' } : { start: null, end: null })} /></label>
      ${timed && html`<div class="cv-opt-h"><${TimeField} value=${t.start} label="上班" onChange=${(v) => v && edit({ start: v })} /><span>到</span><${TimeField} value=${t.end} label="下班" onChange=${(v) => v && edit({ end: v })} /></div>`}
      <${ColorDots} value=${t.color} onChange=${(v) => v && edit({ color: v })} />${drop && html`<${Btn} kind="danger" size="s" icon="trash-2" onClick=${drop}>刪除這個班別</${Btn}>`}</div>`}</section>`;
}
/** 改了名稱或時間，今天以後已經排好的班也一起改 */
function saveTypes(list) {
  const { types: old, people } = shiftSetup(), clean = list.map((t) => ({ ...t, name: [...t.name.trim()].slice(0, 2).join(''), full: t.full.trim() || t.name.trim() }));
  const changed = clean.filter((t) => { const o = old.find((x) => x.id === t.id); return o && JSON.stringify(o) !== JSON.stringify(t); }); saveSetup({ types: clean });
  const later = changed.length ? store.where('event', (e) => e.shift && e.startAt.slice(0, 10) >= today() && changed.some((t) => t.id === e.shift.type)) : []; if (!later.length) return;
  store.tx('更新之後的班', () => later.forEach((e) => {
    const type = changed.find((t) => t.id === e.shift.type), name = people.find((p) => p.id === e.shift.who)?.name || ''; store.update(e.id, shiftEvent(type, e.shift.who, e.startAt.slice(0, 10), name));
  }));
  toast(`之後的 ${later.length} 班一起改了`, { undo: true });
}
function Types({ close }) {
  const [list, set] = useState(shiftSetup().types.map((t) => ({ ...t }))), [open, setOpen] = useState(null), bad = list.some((t) => !t.name.trim());
  const add = () => { const id = newId(); set([...list, { id, name: '班', full: '新的班別', start: '09:00', end: '18:00', color: '#F2B5BC' }]); setOpen(id); };
  return html`<div class="cv-opt">${list.map((t) => html`<${TypeRow} key=${t.id} t=${t} open=${open === t.id} toggle=${() => setOpen(open === t.id ? null : t.id)}
      edit=${(p) => set(list.map((x) => (x.id === t.id ? { ...x, ...p } : x)))} drop=${list.length > 1 && (() => set(list.filter((x) => x.id !== t.id)))} />`)}
    <${Btn} kind="plain" icon="plus" onClick=${add}>加一個班別</${Btn}>${bad && html`<${Note} tone="warn">每個班別都要有一個字。</${Note}>`}
    <${Btn} kind="primary" block disabled=${bad} onClick=${() => { saveTypes(list); close(); }}>存好</${Btn}></div>`;
}
export const openTypes = () => sheet(({ close }) => html`<${Types} close=${close} />`, { title: '班別', size: 's' });

// ---------- 排一輪 ----------
const SEQ = ['early', 'early', 'late', 'late', 'off', 'off'], MOST = 400;
function Fill({ date, close }) {
  const { types, people } = shiftSetup(), known = (id) => types.find((t) => t.id === id);
  const [who, setWho] = useState(people[0].id), [seq, setSeq] = useState(settings.peek('cal.shiftSeq', SEQ).filter(known)), [from, setFrom] = useState(date), [to, setTo] = useState(endOfMonth(date)), [over, setOver] = useState(false);
  const days = from && to ? diffDays(from, to) + 1 : 0, wrong = days < 1 ? '結束的日期要在開始之後。' : days > MOST ? `一次最多排 ${MOST} 天。` : '';
  const go = () => { settings.set('cal.shiftSeq', seq); const n = fillShifts(who, seq, from, to, over); close(); toast(n ? `排好 ${n} 天` : '這幾天都排過了', { undo: n > 0, icon: 'calendar-check' }); };
  const step = (id, i) => { const t = known(id); return t && html`<button type="button" key=${i} aria-label=${`拿掉第 ${i + 1} 天的${t.full}`} onClick=${() => setSeq(seq.filter((_, k) => k !== i))}><${Badge} t=${t} /></button>`; };
  return html`<div class="cv-opt">${people.length > 1 && html`<${Field} label="誰的班"><${Select} label="誰的班" value=${who} options=${people.map((p) => ({ v: p.id, label: p.name }))} onChange=${setWho} /></${Field}>`}
    <${Field} label="照這個順序輪" hint="點下面的班別接在後面"><div class="cv-seq">${seq.map(step)}${!seq.length && html`<small>還沒有選</small>`}</div></${Field}>
    <div class="cv-pickt">${types.map((t) => html`<button type="button" key=${t.id} onClick=${() => seq.length < 60 && setSeq([...seq, t.id])}><${Icon} n="plus" />${t.full}</button>`)}</div>
    <div class="cv-print-r"><${Field} label="從"><${DateField} value=${from} onChange=${setFrom} clear=${false} /></${Field}><${Field} label="到"><${DateField} value=${to} onChange=${setTo} clear=${false} /></${Field}></div>${wrong && html`<${Note} tone="warn">${wrong}</${Note}>`}
    <label class="cv-lay-s"><span>已經排過的也換掉</span><${Toggle} on=${over} label="已經排過的也換掉" onChange=${setOver} /></label><${Btn} kind="primary" block disabled=${!seq.length || !!wrong} onClick=${go}>排進去</${Btn}></div>`;
}
export const openFill = (date) => sheet(({ close }) => html`<${Fill} date=${date} close=${close} />`, { title: '排一輪', sub: '固定輪替的班，一次排好', size: 's' });

// ---------- 人 ----------
export async function addPerson() { const name = (await prompt({ title: '加一個人', placeholder: '名字', ok: '加入' }))?.trim(); if (name) saveSetup({ people: [...shiftSetup().people, { id: newId(), name }] }); }
async function rename(p) { const name = (await prompt({ title: '名字', value: p.name }))?.trim(); if (name) saveSetup({ people: shiftSetup().people.map((x) => (x.id === p.id ? { ...x, name } : x)) }); }
async function removePerson(p) {
  const list = store.where('event', (e) => e.shift?.who === p.id), sure = await confirm({ title: `不再排「${p.name}」的班？`, text: list.length ? `已經排好的 ${list.length} 班會移到垃圾桶。` : '', ok: '移除', danger: true }); if (!sure) return;
  saveSetup({ people: shiftSetup().people.filter((x) => x.id !== p.id) }); if (!list.length) return;
  store.remove(list.map((e) => e.id), { label: `移除「${p.name}」的班` }); toast('已移到垃圾桶', { undo: true });
}
export const personMenu = (e, p) => menu(e.currentTarget, [{ label: '改名', icon: 'pencil', run: () => rename(p) }, p.id !== 'me' && { label: '移除', icon: 'trash-2', danger: true, run: () => removePerson(p) }], { title: p.name });
