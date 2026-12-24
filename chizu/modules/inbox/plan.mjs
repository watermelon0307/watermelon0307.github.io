// 「變成什麼」：一排選項格，下面是那一種需要的欄位。單則整理、整批整理、腦袋清空都用這一份。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, dateOf, timeOf, hasTime, atISO, addMinutes, fmtRelDay, startOfWeek } from '../../core/time.mjs';
import { calTz } from '../../core/agenda.mjs';
import { shortId } from '../../core/id.mjs';
import { describe } from '../../cal/recur.mjs';
import { Options, Field, Input, Chip, TagField, DateField, TimeField, Select, ColorDots, Check, Btn, Icon, pickObject, pickDate, remindText, DOTS } from '../../core/ui.mjs';

const KINDS = [['task', '待辦', 'check-circle'], ['event', '日程', 'calendar-plus'], ['note', '筆記', 'note'], ['sticky', '便利貼', 'sticker'], ['append', '併入筆記', 'file-plus'], ['later', '晚點再看', 'clock']];
// 從建議開始：日期、標題都先填好，按一下就完成
export function start(item, s) { return { to: s.to, title: s.title || '', tags: [], drafts: s.drafts || [], folderId: s.folderId || null, extra: s.extra, args: s.extra?.args, suggest: s.tags || [], why: s.why, noteId: null, color: '#FFD66B', until: null }; }
export const ready = (p) => (p.to === 'event' ? !!p.drafts[0]?.data.startAt && !!(p.drafts[0].data.title || p.title) : p.to === 'append' ? !!p.noteId : p.to === 'later' ? !!p.until : p.to === 'split' ? p.drafts.some((d) => !d.off) : true);

const data = (p) => p.drafts[0]?.data || {}, put = (p, kind, d) => ({ drafts: [{ ...(p.drafts[0]?.kind === kind ? p.drafts[0] : {}), kind, data: d }] });
export const dayIn = ({ kind, data: d }) => (kind === 'event' ? d.startAt && dateOf(d.startAt) : d.due || d.start) || null;
// 好幾件事收成一件待辦：每一件是一個小步驟，期限用最早的那天
function asOne(p, drafts) { const days = drafts.map(dayIn).filter(Boolean).sort(); return { title: p.title || drafts[0].data.title, due: days[0] || null, dueTime: null, start: null, checklist: drafts.map((d) => ({ id: shortId(6), title: d.data.title + whenOf(d).replace('・', '，'), completed: false })), reminders: [], repeat: null }; }
/** 換一種時，把已經知道的名稱、日期、時間帶過去。base 是一開始的建議，拆好的幾件要從那裡拿回來 */
export function turn(p, to, base) {
  const all = base?.drafts || p.drafts || [], many = all.length > 1;
  if (to === 'split') return { to, drafts: all };
  if (to === 'task' && many) return p.to === 'task' ? { to } : { to, drafts: [{ kind: 'task', data: asOne(p, all) }] };
  if (to === 'event' && many) { const e = all.find((d) => d.kind === 'event') || all.find(dayIn) || all[0]; return p.to === 'event' ? { to } : e.kind === 'event' ? { to, drafts: [e] } : turn({ ...p, drafts: [e] }, 'event'); }
  const d = data(p); if (to === 'task') { if (p.drafts[0]?.kind === 'task') return { to }; const day = d.startAt && dateOf(d.startAt); return { to, ...put(p, 'task', { title: d.title || p.title, due: null, dueTime: null, start: day || null, category: d.category, checklist: d.checklist || [], reminders: d.reminders || [], repeat: d.recurrence || null }) }; }
  if (to === 'event') { if (p.drafts[0]?.kind === 'event') return { to }; const day = d.due || d.start, t = d.dueTime || (d.plannedAt && timeOf(d.plannedAt)); return { to, ...put(p, 'event', when({ title: d.title || p.title, category: d.category, checklist: d.checklist || [], reminders: d.reminders || [], recurrence: d.repeat || null, timezone: calTz() }, day, t)) }; }
  return { to };
}
function when(d, day, t, end) { if (!day) return { ...d, startAt: null, endAt: null }; if (!t) return { ...d, allDay: true, busy: 'free', startAt: day, endAt: day }; const s = atISO(day, t); return { ...d, allDay: false, busy: 'busy', startAt: s, endAt: end && end > t ? atISO(day, end) : addMinutes(s, 60) }; }

export function Plan({ plan, base, onChange, why, action, compact }) {
  const tiles = [base?.drafts?.length > 1 && ['split', '拆開', 'arrows-out'], base?.extra && ['tool:' + base.extra.tool.name, base.extra.tool.inbox.label, base.extra.tool.inbox.icon || base.extra.tool.icon], ...KINDS].filter(Boolean);
  return html`<section class=${`ib-to${tiles.length === 7 ? ' is-lead' : ''}`}><h3>變成什麼${why && html`<small>${why}</small>`}${action}</h3><${Options} label="變成什麼" cols=${tiles.length > 7 ? 4 : 3} value=${plan.to} onChange=${(to) => onChange(turn(plan, to, base))} options=${tiles.map(([v, label, icon]) => ({ v, label, icon }))} />${!compact && html`<div class="ib-f">${fields(plan, onChange, base)}</div>`}</section>`;
}
const Title = ({ plan, onChange, kind }) => { const d = data(plan), v = kind ? d.title ?? plan.title : plan.title; return html`<${Field} label="標題"><${Input} value=${v} placeholder="沒有標題" onInput=${(title) => onChange(kind ? put(plan, kind, { ...d, title }) : { title })} /></${Field}>`; };
const Tags = ({ plan, onChange }) => html`<${Field} label="標籤"><${TagField} value=${plan.tags} suggest=${(plan.suggest || []).slice(0, 4)} onChange=${(tags) => onChange({ tags })} /></${Field}>`;
// 句子裡已經說好的事（重複、提醒、要帶的東西、地點、誰）用小標籤列出來，不用再打一次
const Known = ({ d }) => { const l = [d.recurrence || d.repeat ? ['repeat', describe(d.recurrence || d.repeat)] : null, ...(d.reminders || []).map((r) => ['bell', remindText(r.offsetMinutes)]), d.location && ['map-pin', d.location], d.participants?.length && ['users', d.participants.map((p) => p.name || p).join('、')], d.checklist?.length && ['list-checks', d.checklist.map((c) => c.title).join('、')], d.estimate && ['timer', `約 ${d.estimate} 分鐘`]].filter(Boolean); return l.length ? html`<div class="cz-chips ib-known">${l.map(([ic, t]) => html`<${Chip} key=${ic + t} icon=${ic}>${t}</${Chip}>`)}</div>` : null; };

function fields(p, on, base) {
  const d = data(p);
  if (p.to === 'task') { const day = d.due || d.start; return html`<${Title} plan=${p} onChange=${on} kind="task" /><${Field} label="哪一天"><div class="ib-when"><${DateField} value=${day} placeholder="不急" onChange=${(v) => on(put(p, 'task', { ...d, due: d.due && v ? v : null, start: d.due ? null : v, ...(!v && { dueTime: null }) }))} />${day && html`<${TimeField} value=${d.dueTime} placeholder="幾點前" onChange=${(t) => on(put(p, 'task', { ...d, due: t ? day : d.due, start: t ? null : d.start, dueTime: t }))} /><label class="ib-due"><${Check} on=${!!d.due} label="這天是期限" onChange=${(v) => on(put(p, 'task', { ...d, due: v ? day : null, start: v ? null : day, dueTime: v ? d.dueTime : null }))} />這天是期限</label>`}</div></${Field}><${Known} d=${d} /><${Tags} plan=${p} onChange=${on} />`; }
  if (p.to === 'event') {
    const day = d.startAt && dateOf(d.startAt), t = d.startAt && hasTime(d.startAt) ? timeOf(d.startAt) : null, e = t && timeOf(d.endAt), qs = (p.drafts[0]?.ask || []).filter((q) => q.options?.length && !(q.field === 'start' && t));
    return html`<${Title} plan=${p} onChange=${on} kind="event" /><${Field} label="什麼時候"><div class="ib-when"><${DateField} value=${day} clear=${false} onChange=${(v) => on(put(p, 'event', when(d, v, t, e)))} />${day && html`<span class="ib-pair"><${TimeField} value=${t} placeholder="整天" onChange=${(v) => on(put(p, 'event', when(d, day, v)))} />${t && html`<i>到</i><${TimeField} value=${e} clear=${false} label="結束時間" onChange=${(v) => on(put(p, 'event', when(d, day, t, v)))} />`}</span>`}</div></${Field}>
      ${qs.map((q) => html`<div class="ib-q" key=${q.field}><span>${q.text}</span><div class="cz-chips">${q.options.map((o) => html`<${Chip} key=${o.label} onClick=${() => on(put(p, 'event', q.field === 'date' ? when(d, o.value, t, e) : when(d, day || today(), o.value)))}>${o.label}</${Chip}>`)}</div></div>`)}<${Known} d=${d} /><${Tags} plan=${p} onChange=${on} />`;
  }
  if (p.to === 'split') return html`<div class="ib-split">${p.drafts.map((x, i) => html`<label key=${i} class=${x.off ? 'is-off' : ''}><${Check} on=${!x.off} label=${x.off ? '加回來' : '不要這件'} onChange=${(v) => on({ drafts: p.drafts.map((y, k) => (k === i ? { ...y, off: !v } : y)) })} /><${Input} value=${x.data.title} aria-label="標題" onInput=${(title) => on({ drafts: p.drafts.map((y, k) => (k === i ? { ...y, data: { ...y.data, title } } : y)) })} /><small>${x.kind === 'event' ? '日程' : '待辦'}${whenOf(x)}</small></label>`)}</div>`;
  if (p.to === 'note') { const fs = store.all('folder'); return html`<${Title} plan=${p} onChange=${on} />${fs.length > 0 && html`<${Field} label="放在哪裡"><${Select} label="資料夾" value=${p.folderId} onChange=${(folderId) => on({ folderId })} options=${[{ v: null, label: '不放資料夾', icon: 'note' }, ...fs.map((f) => ({ v: f.id, label: titleOf(f), icon: 'folder' }))]} /></${Field}>`}<${Tags} plan=${p} onChange=${on} />`; }
  if (p.to === 'sticky') return html`<${Field} label="顏色"><${ColorDots} value=${p.color} colors=${DOTS} custom=${false} onChange=${(color) => on({ color })} /></${Field}><${Tags} plan=${p} onChange=${on} />`;
  if (p.to === 'append') { const n = p.noteId && store.get(p.noteId); return html`<${Field} label="接到哪一篇"><${Btn} icon=${n ? 'note' : 'magnifying-glass'} class="ib-pickn" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['note'], title: '找一篇筆記' }); if (o) on({ noteId: o.id }); }}>${n ? titleOf(n) : '選一篇筆記'}</${Btn}></${Field}>`; }
  if (p.to === 'later') { const sat = addDays(startOfWeek(today()), 5), opts = [new Date().getHours() < 18 && ['今天晚上', atISO(today(), '20:00')], ['明天早上', atISO(addDays(today(), 1), '09:00')], sat > today() && ['這週末', atISO(sat, '10:00')], ['下週一', atISO(addDays(startOfWeek(today()), 7), '09:00')]].filter(Boolean), other = p.until && !opts.some((o) => o[1] === p.until); return html`<${Field} label="什麼時候再拿出來"><div class="cz-chips">${opts.map(([l, v]) => html`<${Chip} key=${l} on=${p.until === v} onClick=${() => on({ until: v })}>${l}</${Chip}>`)}<${Chip} icon="calendar-blank" on=${other} onClick=${async (e) => { const v = await pickDate(e.currentTarget, p.until && dateOf(p.until), { clear: false }); if (v) on({ until: atISO(v, '09:00') }); }}>${other ? fmtRelDay(dateOf(p.until)) : '選日期'}</${Chip}></div></${Field}>`; }
  return p.extra?.brief ? html`<p class="ib-say">${p.extra.brief}</p>` : null;
}
export const whenOf = (x) => { const d = x.data, w = x.kind === 'event' ? d.startAt : d.due || d.start; return w ? '・' + fmtRelDay(dateOf(w)) + (hasTime(w) ? ' ' + timeOf(w) : d.dueTime ? ' ' + d.dueTime : '') : ''; };
export { Icon };
