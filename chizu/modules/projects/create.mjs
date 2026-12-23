// 建立專案、改專案資訊、加任務、套範本：都是「填好就按底下那顆」的小表單。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Input, Area, Field, Options, DateField, ColorDots, Icon, sheet, toast, pickIcon } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { iconOf, titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { parseMany, parseLine } from '../tasks/quick.mjs';
import { TEMPLATES, planOf, applyTemplate, createProject, addTasks, templateOf } from './templates.mjs';

const COLORS = [['#FFD983', '起司'], ['#DDB48A', '焦糖'], ['#B8B0DF', '芋頭'], ['#B5CC95', '抹茶'], ['#E9A9A0', '草莓'], ['#A9CBE0', '海鹽'], ['#C9B8A6', '可可']];
const planText = (id, start, due) => { const n = planOf(id, { start, due }); return `會放進 ${n.tasks} 件任務和 ${n.milestones} 個里程碑，做到${fmtDate(n.end, { week: false })}。`; };

export const openCreate = (preset = {}) => sheet(({ close }) => html`<${ProjectForm} preset=${preset} close=${close} />`, { title: '建立專案', size: 'm', center: true, cls: 'pj-form-s' });
export const openInfo = (p) => sheet(({ close }) => html`<${ProjectForm} p=${p} close=${close} />`, { title: '專案資訊', size: 'm', center: true, cls: 'pj-form-s' });
function ProjectForm({ p, preset = {}, close }) {
  const [f, set] = useState({ title: p?.title || preset.title || '', desc: p?.desc || '', icon: p?.icon || null, color: p?.color || COLORS[0][0], start: p?.start || today(), due: p?.due || null, template: preset.template || '' }), put = (patch) => set({ ...f, ...patch }), bad = f.due && f.start && f.due < f.start, ok = f.title.trim() && !bad;
  const pick = (id) => { const t = templateOf(id); put({ template: id, icon: null, color: t?.color || COLORS[0][0] }); }, icon = f.icon || templateOf(f.template)?.icon || (p ? iconOf(p) : 'kanban');
  const save = () => { if (!ok) return; const title = f.title.trim(); if (p) { store.update(p.id, { title, desc: f.desc.trim(), icon: f.icon, color: f.color, start: f.start, due: f.due }, { label: '修改專案' }); close(); return; } const made = createProject({ ...f, title, desc: f.desc.trim(), template: f.template || null }); close(); go('#/projects/' + made.project.id); toast(made.ids.length ? `建好了，放進 ${made.ids.length} 件` : '建好了', { undo: true }); };
  return html`<form class="pj-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <${Field} label="名稱"><div class="pj-name"><button type="button" class="pj-pick" aria-label="換圖示" onClick=${async (e) => { const n = await pickIcon(e.currentTarget, icon); if (n) put({ icon: n }); }}><${Icon} n=${icon} /></button><${Input} value=${f.title} onInput=${(title) => put({ title })} placeholder="例如 秋天的展覽" auto=${!p} maxlength="120" aria-label="名稱" /></div></${Field}>
    ${!p && html`<${Field} label="從哪裡開始" hint=${f.template ? planText(f.template, f.start || today(), f.due) : ''}><${Options} cols=${4} label="從哪裡開始" value=${f.template} onChange=${pick} options=${[{ v: '', label: '空白', icon: 'plus' }, ...TEMPLATES.map((t) => ({ v: t.id, label: t.name, icon: t.icon }))]} /></${Field}>`}
    <div class="pj-two"><${Field} label="開始"><${DateField} value=${f.start} onChange=${(start) => put({ start })} label="開始" /></${Field}><${Field} label="期限" error=${bad ? '期限要在開始之後' : ''}><${DateField} value=${f.due} onChange=${(due) => put({ due })} placeholder="還不確定" label="期限" /></${Field}></div>
    <${Field} label="想做到什麼"><${Area} value=${f.desc} rows=${2} max=${160} onInput=${(desc) => put({ desc })} placeholder="可以不寫" aria-label="想做到什麼" /></${Field}>
    <${Field} label="顏色"><${ColorDots} value=${f.color} colors=${COLORS} custom=${false} onChange=${(color) => put({ color })} /></${Field}>
    <div class="pj-foot"><${Btn} kind="primary" size="l" block type="submit" disabled=${!ok} onClick=${save}>${p ? '儲存' : '建立專案'}</${Btn}></div></form>`;
}

/** 已經有的專案再套一個範本 */
export const openTemplates = (p) => sheet(({ close }) => html`<${ApplyForm} p=${p} close=${close} />`, { title: '套用範本', size: 'm', center: true, cls: 'pj-form-s' });
function ApplyForm({ p, close }) {
  const [id, set] = useState(''), [start, setStart] = useState(p.start && p.start > today() ? p.start : today()), [due, setDue] = useState(p.due && p.due > today() ? p.due : null), bad = due && due < start;
  return html`<div class="pj-form"><${Field} label="哪一種"><${Options} cols=${4} label="範本" value=${id} onChange=${set} options=${TEMPLATES.map((t) => ({ v: t.id, label: t.name, icon: t.icon }))} /></${Field}><div class="pj-two"><${Field} label="開始"><${DateField} value=${start} onChange=${(v) => setStart(v || today())} clear=${false} label="開始" /></${Field}><${Field} label="做到" error=${bad ? '要在開始之後' : ''}><${DateField} value=${due} onChange=${setDue} placeholder="照範本的長度" label="做到" /></${Field}></div>
    ${id && html`<ul class="pj-peek">${planOf(id, { start, due: bad ? null : due }).rows.map((r) => html`<li key=${r.key} class=${r.milestone ? 'is-mile' : ''}><span>${r.title}</span><small>${fmtDate(r.due, { week: false })}</small></li>`)}</ul>`}
    <div class="pj-foot"><${Btn} kind="primary" size="l" block disabled=${!id || bad} onClick=${() => { const ids = applyTemplate(p.id, id, { start, due }); close(); toast(`放進 ${ids.length} 件`, { undo: true }); }}>放進「${titleOf(p)}」</${Btn}></div></div>`;
}

/** 快速加任務：一行一件，看得懂「週五前」「30 分鐘」「@小安」 */
export const openAdd = (p) => sheet(({ close }) => html`<${AddForm} p=${p} close=${close} />`, { title: '新增任務', size: 's', center: true, cls: 'pj-form-s' });
function AddForm({ p, close }) {
  const [v, set] = useState(''), many = v.includes('\n') ? parseMany(v) || [] : v.trim() ? [parseLine(v)] : [], rows = many.filter((x) => x.title), send = () => { if (!rows.length) return; addTasks(p.id, rows.map((x) => ({ ...clean(x.data), title: x.title }))); close(); toast(rows.length > 1 ? `加了 ${rows.length} 件` : `加了「${rows[0].title}」`, { undo: true }); };
  const seen = rows.length === 1 && rows[0].data.due;
  return html`<div class="pj-form"><${Field} hint=${seen ? `期限 ${fmtDate(seen)}` : '貼上好幾行，就會變成好幾件'}><${Area} value=${v} rows=${2} max=${280} auto onInput=${set} placeholder="要做什麼？例如：週五前 交初稿" aria-label="要做什麼" onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }} /></${Field}><div class="pj-foot"><${Btn} kind="primary" size="l" block disabled=${!rows.length} onClick=${send}>${rows.length > 1 ? `新增 ${rows.length} 件` : '新增'}</${Btn}></div></div>`;
}
const clean = (d) => Object.fromEntries(Object.entries(d || {}).filter(([k, v]) => v != null && !['title', 'projectId', 'columnId', 'status'].includes(k) && !(Array.isArray(v) && !v.length)));
