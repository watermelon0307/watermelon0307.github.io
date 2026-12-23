// 輪班表：點一下換班別。只有自己時是一張月曆，有別人時是「人 × 日期」的表；也能反過來看每個班有誰。
// 每一班就是一筆日程（event.shift = { type, who }）。自己的班會出現在日曆上；別人的放在「輪班」行事曆，平常不顯示。
import { html, useRef, useState, useLayoutEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { occurrences, calTz } from '../../../core/agenda.mjs';
import { today, addDays, daysOf, monthGrid, startOfMonth, endOfMonth, weekday, mins, diffDays } from '../../../core/time.mjs';
import { Btn, IconBtn, Icon, Seg, Field, Input, Select, Toggle, TimeField, DateField, ColorDots, Note, sheet, menu, prompt, confirm, toast, cx } from '../../../core/ui.mjs';
import { zonedToISO } from '../../../cal/tz.mjs';
import { WeekHead, WEEK_ZH, monthOf } from '../mini.mjs';
import { DayNote, weekName, md } from './parts.mjs';

const TYPES = [{ id: 'early', name: '早', full: '早班', start: '08:00', end: '16:00', color: '#FFD66B' }, { id: 'late', name: '晚', full: '晚班', start: '16:00', end: '00:00', color: '#A9CBE0' }, { id: 'night', name: '夜', full: '大夜班', start: '00:00', end: '08:00', color: '#B8B0DF' }, { id: 'off', name: '休', full: '休假', start: null, end: null, color: '#B5CC95' }];
const ME = { id: 'me', name: '我' }, OTHERS = 'calendar_shifts';
export const shiftSetup = () => { const s = settings.get('cal.shifts', null); return { types: s?.types?.length ? s.types : TYPES, people: s?.people?.length ? s.people : [ME] }; };
const save = (patch) => settings.set('cal.shifts', { ...shiftSetup(), ...patch });
const newId = () => Math.random().toString(36).slice(2, 8);

/** { 'who|日期': 那一班 } */
export function shiftMap(from, to) { const m = new Map(); for (const o of occurrences(from, to, { all: true })) if (o.event.shift && o.event.status !== 'cancelled') m.set(`${o.event.shift.who}|${o.startAt.slice(0, 10)}`, o); return m; }
function fields(type, who, date, name) {
  const tz = calTz(), next = type.start && mins(type.end) <= mins(type.start) ? addDays(date, 1) : date;
  return { title: who === 'me' ? type.full : `${name}・${type.full}`, allDay: !type.start, startAt: type.start ? zonedToISO(date, type.start, tz) : date, endAt: type.start ? zonedToISO(next, type.end, tz) : date, timezone: tz, category: 'work', color: type.color, busy: who === 'me' && type.start ? 'busy' : 'free', calendarId: who === 'me' ? settings.peek('cal.main', 'main') : OTHERS, shift: { type: type.id, who }, reminders: [] };
}
/** 排一班；typeId 是 null 就清掉 */
export function setShift(who, date, typeId, { map = shiftMap(date, date), label = '排班' } = {}) {
  const { types, people } = shiftSetup(), old = map.get(`${who}|${date}`)?.event, type = types.find((t) => t.id === typeId), person = people.find((p) => p.id === who) || ME; if (!type) return old ? store.remove(old.id, { label: '清掉這一班' }) : null;
  if (who !== 'me' && !store.peek(OTHERS)) store.create('calendar', { id: OTHERS, title: '輪班（其他人）', color: '#B8B0DF', hidden: true }, { undo: false });
  const data = fields(type, who, date, person.name); return old ? store.update(old.id, data, { label, merge: 'shift' + who + date }) : store.create('event', data, { label });
}
/** 照固定的順序一直排下去，例如 早早晚晚休休 */
export function fillShifts(who, pattern, from, to, over) { const days = daysOf(from, to), map = shiftMap(from, to); let n = 0; store.tx(`排 ${days.length} 天的班`, () => days.forEach((d, i) => { if (!over && map.has(`${who}|${d}`)) return; setShift(who, d, pattern[i % pattern.length], { map }); n++; })); return n; }

// ---------- 設定 ----------
const Badge = ({ t }) => html`<span class="cv-sh cv-own" style=${{ '--own': t.color }}>${t.name}</span>`;
function openTypes() {
  const Body = ({ close }) => {
    const [list, set] = useState(shiftSetup().types.map((t) => ({ ...t }))), [open, setOpen] = useState(null), edit = (id, p) => set(list.map((t) => (t.id === id ? { ...t, ...p } : t))), bad = list.some((t) => !t.name.trim());
    const done = () => {
      const clean = list.map((t) => ({ ...t, name: [...t.name.trim()].slice(0, 2).join(''), full: t.full.trim() || t.name.trim() })), old = shiftSetup().types, changed = clean.filter((t) => { const o = old.find((x) => x.id === t.id); return o && JSON.stringify(o) !== JSON.stringify(t); }), { people } = shiftSetup(); save({ types: clean });
      const later = changed.length ? store.where('event', (e) => e.shift && changed.some((t) => t.id === e.shift.type) && e.startAt.slice(0, 10) >= today()) : [];
      if (later.length) { store.tx('更新之後的班', () => later.forEach((e) => { const t = changed.find((x) => x.id === e.shift.type); store.update(e.id, fields(t, e.shift.who, e.startAt.slice(0, 10), people.find((p) => p.id === e.shift.who)?.name || '')); })); toast(`之後的 ${later.length} 班一起改了`, { undo: true }); } close();
    };
    return html`<div class="cv-opt">${list.map((t) => html`<section key=${t.id} class="cv-st"><button type="button" aria-expanded=${open === t.id} onClick=${() => setOpen(open === t.id ? null : t.id)}><${Badge} t=${t} /><b>${t.full}</b><small>${t.start ? `${t.start}–${t.end}` : '整天'}</small><${Icon} n=${open === t.id ? 'chevron-up' : 'chevron-down'} /></button>${open === t.id && html`<div><${Field} label="名稱"><${Input} value=${t.full} onInput=${(v) => edit(t.id, { full: v })} label="班別名稱" /></${Field}><${Field} label="表上寫什麼" hint="一個字最清楚"><${Input} value=${t.name} onInput=${(v) => edit(t.id, { name: v })} label="表上寫什麼" /></${Field}>
      <label class="cv-lay-s"><span>有上班時間</span><${Toggle} on=${!!t.start} label="有上班時間" onChange=${(v) => edit(t.id, v ? { start: '09:00', end: '18:00' } : { start: null, end: null })} /></label>${t.start && html`<div class="cv-opt-h"><${TimeField} value=${t.start} label="上班" onChange=${(v) => v && edit(t.id, { start: v })} /><span>到</span><${TimeField} value=${t.end} label="下班" onChange=${(v) => v && edit(t.id, { end: v })} /></div>`}<${ColorDots} value=${t.color} onChange=${(v) => v && edit(t.id, { color: v })} />${list.length > 1 && html`<${Btn} kind="danger" size="s" icon="trash-2" onClick=${() => set(list.filter((x) => x.id !== t.id))}>刪除這個班別</${Btn}>`}</div>`}</section>`)}
      <${Btn} kind="plain" icon="plus" onClick=${() => { const id = newId(); set([...list, { id, name: '班', full: '新的班別', start: '09:00', end: '18:00', color: '#F2B5BC' }]); setOpen(id); }}>加一個班別</${Btn}>${bad && html`<${Note} tone="warn">每個班別都要有一個字。</${Note}>`}<${Btn} kind="primary" block disabled=${bad} onClick=${done}>存好</${Btn}></div>`;
  };
  return sheet(({ close }) => html`<${Body} close=${close} />`, { title: '班別', size: 's' });
}
function openFill(date) {
  const Body = ({ close }) => {
    const { types, people } = shiftSetup(), [who, setWho] = useState(people[0].id), [seq, setSeq] = useState(settings.peek('cal.shiftSeq', ['early', 'early', 'late', 'late', 'off', 'off']).filter((x) => types.some((t) => t.id === x))), [from, setFrom] = useState(date), [to, setTo] = useState(endOfMonth(date)), [over, setOver] = useState(false), n = from && to ? diffDays(from, to) + 1 : 0, ok = seq.length > 0 && n > 0 && n <= 400;
    const go = () => { settings.set('cal.shiftSeq', seq); const k = fillShifts(who, seq, from, to, over); close(); toast(k ? `排好 ${k} 天` : '這幾天都排過了', { undo: k > 0, icon: 'calendar-check' }); };
    return html`<div class="cv-opt">${people.length > 1 && html`<${Field} label="誰的班"><${Select} label="誰的班" value=${who} options=${people.map((p) => ({ v: p.id, label: p.name }))} onChange=${setWho} /></${Field}>`}<${Field} label="照這個順序輪" hint="點下面的班別接在後面"><div class="cv-seq">${seq.map((id, i) => { const t = types.find((x) => x.id === id); return t && html`<button type="button" key=${i} aria-label=${`拿掉第 ${i + 1} 天的${t.full}`} onClick=${() => setSeq(seq.filter((_, k) => k !== i))}><${Badge} t=${t} /></button>`; })}${!seq.length && html`<small>還沒有選</small>`}</div></${Field}><div class="cv-pickt">${types.map((t) => html`<button type="button" key=${t.id} onClick=${() => seq.length < 60 && setSeq([...seq, t.id])}><${Icon} n="plus" />${t.full}</button>`)}</div>
      <div class="cv-print-r"><${Field} label="從"><${DateField} value=${from} onChange=${setFrom} clear=${false} /></${Field}><${Field} label="到"><${DateField} value=${to} onChange=${setTo} clear=${false} /></${Field}></div>${n < 1 && html`<${Note} tone="warn">結束的日期要在開始之後。</${Note}>`}${n > 400 && html`<${Note} tone="warn">一次最多排 400 天。</${Note}>`}<label class="cv-lay-s"><span>已經排過的也換掉</span><${Toggle} on=${over} label="已經排過的也換掉" onChange=${setOver} /></label><${Btn} kind="primary" block disabled=${!ok} onClick=${go}>排進去</${Btn}></div>`;
  };
  return sheet(({ close }) => html`<${Body} close=${close} />`, { title: '排一輪', sub: '固定輪替的班，一次排好', size: 's' });
}
const addPerson = async () => { const v = (await prompt({ title: '加一個人', placeholder: '名字', ok: '加入' }))?.trim(); if (v) save({ people: [...shiftSetup().people, { id: newId(), name: v }] }); };
function personMenu(e, p) {
  const { people } = shiftSetup(), gone = async () => { const list = store.where('event', (x) => x.shift?.who === p.id); if (!(await confirm({ title: `不再排「${p.name}」的班？`, text: list.length ? `已經排好的 ${list.length} 班會移到垃圾桶。` : '', ok: '移除', danger: true }))) return; save({ people: people.filter((x) => x.id !== p.id) }); if (list.length) { store.remove(list.map((x) => x.id), { label: `移除「${p.name}」的班` }); toast('已移到垃圾桶', { undo: true }); } };
  menu(e.currentTarget, [{ label: '改名', icon: 'pencil', run: async () => { const v = (await prompt({ title: '名字', value: p.name }))?.trim(); if (v) save({ people: people.map((x) => (x.id === p.id ? { ...x, name: v } : x)) }); } }, p.id !== 'me' && { label: '移除', icon: 'trash-2', danger: true, run: gone }], { title: p.name });
}

// ---------- 畫面 ----------
function useCell(map, types) {
  const next = (who, d) => { const cur = map.get(`${who}|${d}`)?.event.shift.type, i = types.findIndex((t) => t.id === cur); setShift(who, d, types[i + 1]?.id || null, { map }); };
  const pick = (e, who, d) => { e.preventDefault(); const cur = map.get(`${who}|${d}`)?.event.shift.type; menu(e.currentTarget, [...types.map((t) => ({ label: `${t.full}${t.start ? `　${t.start}–${t.end}` : ''}`, icon: cur === t.id ? 'check' : 'clock', checked: cur === t.id, run: () => setShift(who, d, t.id, { map }) })), cur && '-', cur && { label: '清掉', icon: 'x', run: () => setShift(who, d, null, { map }) }].filter(Boolean), { title: `${md(d)} ${weekName(d)}` }); };
  return (who, d, more) => { const t = types.find((x) => x.id === map.get(`${who}|${d}`)?.event.shift.type); return { type: 'button', 'data-date': d, class: cx('cv-shc', t && 'cv-own', d === today() && 'is-today', weekday(d) > 5 && 'is-we', more), style: t ? { '--own': t.color } : undefined, 'aria-label': `${md(d)} ${weekName(d)}，${t ? t.full : '沒有排班'}，點一下換班別`, onClick: () => next(who, d), onContextMenu: (e) => pick(e, who, d), t }; };
}
function Sum({ map, who, days, types }) {
  const n = {}; let min = 0; for (const d of days) { const t = types.find((x) => x.id === map.get(`${who}|${d}`)?.event.shift.type); if (!t) continue; n[t.id] = (n[t.id] || 0) + 1; if (t.start) min += (mins(t.end) - mins(t.start) + 1440) % 1440 || 1440; }
  return html`<p class="cv-shs">${types.filter((t) => n[t.id]).map((t) => html`<span key=${t.id}><${Badge} t=${t} />${n[t.id]} 天</span>`)}${min > 0 ? html`<b>共 ${+(min / 60).toFixed(1)} 小時</b>` : html`<small>點日期排班，再點一下換下一種。</small>`}</p>`;
}
export function ShiftsView({ ctx }) {
  const month = monthOf(ctx.date), grid = monthGrid(month + '-01', ctx.first), days = daysOf(startOfMonth(ctx.date), endOfMonth(ctx.date)), { types, people } = shiftSetup(), map = shiftMap(grid[0], grid.at(-1)), cell = useCell(map, types), by = settings.get('cal.shiftBy', 'people'), solo = people.length === 1, box = useRef();
  useLayoutEffect(() => { const el = box.current?.querySelector('.is-today'); if (el) box.current.scrollLeft = Math.max(0, el.offsetLeft - box.current.clientWidth / 2); }, [month, by, solo]);
  const tools = html`<div class="cv-bar1">${!solo && html`<${Seg} size="s" label="怎麼看" value=${by} options=${[{ v: 'people', label: '看人' }, { v: 'type', label: '看班別' }]} onChange=${(v) => settings.set('cal.shiftBy', v)} />`}<${Btn} size="s" icon="repeat" onClick=${() => openFill(month === monthOf(today()) ? today() : month + '-01')}>排一輪</${Btn}><${Btn} size="s" kind="plain" icon="clock" onClick=${openTypes}>班別</${Btn}><${Btn} size="s" kind="plain" icon="plus" onClick=${addPerson}>加人</${Btn}></div>`;
  if (solo) return html`<div class="cv-scroll cv-shw">${tools}<${WeekHead} first=${ctx.first} long=${ctx.size !== 'narrow'} /><div class="cv-shm">${grid.map((d) => { const { t, ...p } = cell('me', d, monthOf(d) !== month && 'is-off'); return html`<button key=${d} ...${p}><b>${+d.slice(8)}</b>${ctx.size !== 'narrow' && html`<${DayNote} date=${d} />`}<span>${t ? t.name : ''}</span></button>`; })}</div><${Sum} map=${map} who="me" days=${days} types=${types} /></div>`;
  const head = html`<tr><th scope="col" />${days.map((d) => html`<th key=${d} scope="col" class=${cx(d === today() && 'is-today', weekday(d) > 5 && 'is-we')}><small>${WEEK_ZH[weekday(d)]}</small><b>${+d.slice(8)}</b></th>`)}</tr>`;
  return html`<div class="cv-scroll cv-shw">${tools}<div class="cv-sht" ref=${box} data-noswipe><table><thead>${head}</thead><tbody>${by === 'people' ? people.map((p) => html`<tr key=${p.id}><th scope="row"><button type="button" onClick=${(e) => personMenu(e, p)}>${p.name}<${Icon} n="chevron-down" /></button></th>${days.map((d) => { const { t, ...q } = cell(p.id, d); return html`<td key=${d}><button ...${q}>${t ? t.name : ''}</button></td>`; })}</tr>`) : types.map((t) => html`<tr key=${t.id}><th scope="row"><${Badge} t=${t} />${t.full}</th>${days.map((d) => { const who = people.filter((p) => map.get(`${p.id}|${d}`)?.event.shift.type === t.id); return html`<td key=${d} class="cv-who" title=${who.map((p) => p.name).join('、')}>${who.map((p) => html`<span key=${p.id}>${[...p.name].slice(-2).join('')}</span>`)}</td>`; })}</tr>`)}</tbody></table></div>${by === 'people' && people.map((p) => html`<div key=${p.id} class="cv-shp"><h3>${p.name}</h3><${Sum} map=${map} who=${p.id} days=${days} types=${types} /></div>`)}</div>`;
}
