// 專案總覽：一眼看出哪個專案需要看一下。每一列：做到哪裡、下一個期限、卡住的事。
import { html, useState } from '../../core/lib.mjs';
import { Page, Icon, IconBtn, Btn, Empty, Seg, menu, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { go, usePane } from '../../core/router.mjs';
import { today, fmtRelDay } from '../../core/time.mjs';
import { tasksByProject, statsOf, healthOf, needsLook, leftText } from './data.mjs';
import { Track, Health, stateItems } from './parts.mjs';
import { openCreate, openInfo } from './create.mjs';
import { TEMPLATES } from './templates.mjs';

const SORTS = [['care', '需要注意的在前'], ['due', '期限近的在前'], ['progress', '進度高的在前'], ['recent', '最近動過的在前'], ['name', '名稱']], byName = (a, b) => titleOf(a.p).localeCompare(titleOf(b.p), 'zh-Hant'), byDue = (a, b) => (a.p.due || '9').localeCompare(b.p.due || '9');
const ORDER = { care: (a, b) => a.h.rank - b.h.rank || byDue(a, b), due: byDue, progress: (a, b) => b.s.percent - a.s.percent || byDue(a, b), recent: (a, b) => (a.s.last < b.s.last ? 1 : -1), name: byName };
const SHELVES = [{ v: 'active', label: '進行中', has: (p) => !p.archived && !['paused', 'done'].includes(p.status) }, { v: 'paused', label: '先擱著', has: (p) => !p.archived && p.status === 'paused' }, { v: 'done', label: '做完了', has: (p) => !p.archived && p.status === 'done' }, { v: 'archived', label: '封存', has: (p) => p.archived }];

export default function Home() {
  const all = store.all('project'), shelves = SHELVES.map((s) => ({ ...s, list: all.filter(s.has) })), used = shelves.filter((s) => s.list.length || s.v === 'active'), [pick, setPick] = useState('active'), now = used.find((s) => s.v === pick) || used[0], sort = settings.get('projects.sort', 'care'), narrow = usePane().size === 'narrow', T = today(), tasks = tasksByProject();
  const rows = now.list.map((p) => { const s = statsOf(p, tasks.get(p.id) || [], T); return { p, s, h: healthOf(p, s) }; }).sort((a, b) => (b.p.pinned ? 1 : 0) - (a.p.pinned ? 1 : 0) || (ORDER[sort] || ORDER.care)(a, b));
  const care = sort === 'care' && now.v === 'active' ? rows.filter((r) => needsLook(r.h)) : [], rest = care.length ? rows.filter((r) => !needsLook(r.h)) : rows, sortMenu = (e) => menu(e.currentTarget, SORTS.map(([v, label]) => ({ label, checked: sort === v, run: () => settings.set('projects.sort', v) })), { title: '排序' });
  return html`<${Page} title="專案" class="pj-home" actions=${html`${rows.length > 1 && html`<${IconBtn} n="chart-gantt" label="甘特圖" onClick=${() => go('#/projects/gantt')} />`}${rows.length > 1 && html`<${IconBtn} n="arrow-up-narrow-wide" label="排序" onClick=${sortMenu} />`}${narrow ? html`<${IconBtn} n="plus" label="建立專案" onClick=${() => openCreate()} />` : html`<${Btn} kind="primary" icon="plus" onClick=${() => openCreate()}>建立專案</${Btn}>`}`}
    tabs=${used.length > 1 && html`<${Seg} value=${now.v} onChange=${setPick} label="哪些專案" options=${used.map((s) => ({ v: s.v, label: s.label, count: s.list.length }))} />`}>
    ${!all.length ? html`<${Start} />` : !rows.length ? html`<${Empty} icon="kanban" title="沒有進行中的專案" action=${html`<${Btn} onClick=${() => openCreate()}>建立專案</${Btn}>`} />` : html`${care.length > 0 && html`<${Group} title="需要看一下" rows=${care} />`}${rest.length > 0 && html`<${Group} title=${care.length ? '其他' : ''} rows=${rest} />`}`}</${Page}>`;
}
const Group = ({ title, rows }) => html`<section class="pj-group">${title && html`<h2>${title}<small>${rows.length}</small></h2>`}<div class="pj-list">${rows.map((r) => html`<${ProjectRow} key=${r.p.id} ...${r} />`)}</div></section>`;
function ProjectRow({ p, s, h }) {
  const pane = usePane(), next = s.late[0] || s.next, open = (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go('#/projects/' + p.id); };
  return html`<article class=${cx('pj-row', p.status === 'paused' && 'is-off')}><a href=${'#/projects/' + p.id} onClick=${open}><span class="pj-row-i" style=${p.color ? { '--tc': p.color } : undefined}><${Icon} n=${iconOf(p)} /></span><span class="pj-row-t"><b>${titleOf(p)}</b><${Health} h=${h} /></span>
    <span class="pj-row-p"><${Track} s=${s} label=${`「${titleOf(p)}」的進度`} /><small>${s.total ? `${s.done}/${s.total}` : '0 件'}</small></span>
    <span class="pj-row-n">${next ? html`<small class=${s.late.length ? 'is-bad' : ''}>${fmtRelDay(next.due)}</small><span>${titleOf(next)}</span>` : html`<span class="is-none">${s.open ? '沒有排期限' : ''}</span>`}</span><small class="pj-row-d">${p.status === 'done' || !h.rank ? '' : leftText(s.left)}</small></a>
    <${IconBtn} n="dots-three" label=${`「${titleOf(p)}」的選項`} onClick=${(e) => menu(e.currentTarget, [{ label: '專案資訊', icon: 'pencil-simple', run: () => openInfo(p) }, ...stateItems(p)], { title: titleOf(p) })} /></article>`;
}
const Start = () => html`<div class="pj-start"><h2>要開始做什麼？</h2><div class="pj-starts">${[{ id: '', name: '空白', icon: 'plus' }, ...TEMPLATES].map((t) => html`<button type="button" key=${t.id} onClick=${() => openCreate({ template: t.id })}><${Icon} n=${t.icon} /><span>${t.name}</span></button>`)}</div></div>`;
