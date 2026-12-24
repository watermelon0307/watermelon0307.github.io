// 專案。清單頁：每個做到哪裡、下一步是什麼，直接打勾。專案頁：總覽、看板、清單、甘特圖、日曆、資料。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, runTool } from '../../core/registry.mjs';
import { usePane, link } from '../../core/router.mjs';
import { today, fmtShort } from '../../core/time.mjs';
import { Page, Cols, Icon, IconBtn, Btn, Seg, Empty, Skeleton, EditText, DateField, cx, menu, popover, toast, pickIcon } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { TaskPane } from '../tasks/detail.mjs';
import { STATUS, statusOf, progressOf, leftText, spanOf, projectSource, firstViews, reportOf } from './data.mjs';
import { Card, Line, Mark, statusItems, projectMenu } from './parts.mjs';
import { openCreate, openPlan } from './create.mjs';
import { Overview, addMark, setBudget } from './overview.mjs';
import { Stuff } from './stuff.mjs';

let views = null; const load = () => (views ||= import('../../views/index.mjs')); let V = null;
function useViews() { const [, tick] = useState(0); useEffect(() => { let on = true; if (!V) load().then((m) => { V = m; if (on) tick(1); }); return () => { on = false; }; }, []); return V; }

export default function Projects({ path, query }) { return path[0] ? html`<${One} key=${path[0]} id=${path[0]} tid=${path[1]} />` : html`<${Shelf} query=${query} />`; }

// ── 清單頁 ──
const LOOKS = [{ v: 'cards', label: '卡片', icon: 'squares-four' }, { v: 'time', label: '時間軸', icon: 'chart-gantt' }, { v: 'table', label: '表格', icon: 'table' }];
const soon = (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (a.due || '9').localeCompare(b.due || '9') || a.createdAt.localeCompare(b.createdAt);
function Shelf({ query }) {
  const pane = usePane(), look = settings.get('projects.look', 'cards'), all = store.all('project', { archived: false }), by = Object.fromEntries(STATUS.map((s) => [s.id, all.filter((p) => statusOf(p).id === s.id).sort(s.id === 'done' ? (a, b) => Date.parse(b.doneAt || b.updatedAt) - Date.parse(a.doneAt || a.updatedAt) : soon)])), narrow = pane.size === 'narrow', open = (p) => pane.go('#/projects/' + p.id), create = async (first) => { const p = await openCreate(first); if (p) open(p); }, [more, setMore] = useState(false);
  useEffect(() => { if (query.new != null) { pane.go('#/projects', { replace: true }); create({ title: query.new || '' }); } }, [query.new]); usePlace({ title: '專案', ids: by.active.slice(0, 8).map((p) => p.id) });
  const pick = html`<${Seg} size="s" value=${look} options=${LOOKS} label="怎麼看" onChange=${(v) => settings.set('projects.look', v)} />`, rows = [['someday', '以後再說'], ['paused', '先放著'], ['done', '完成的']].filter(([k]) => by[k].length);
  return html`<${Page} class="pr" wide=${look !== 'cards'} title="專案" actions=${all.length > 0 && html`${!narrow && pick}${narrow ? html`<${IconBtn} n="plus" label="開新專案" onClick=${() => create()} />` : html`<${Btn} kind="primary" icon="plus" onClick=${() => create()}>開新專案</${Btn}>`}`} tabs=${narrow && all.length > 0 && pick}>
    ${!all.length ? html`<${Empty} icon="kanban" title="把一件大事放進來" text="報告、活動、旅行、作品：要分很多步才做得完的事，開一個專案，每次只看下一步。" action=${html`<${Btn} kind="primary" onClick=${() => create()}>開第一個專案</${Btn}>`} />` : look !== 'cards' ? html`<${Table} look=${look} open=${open} />` : html`
      ${by.active.length > 0 ? html`<div class="pr-grid">${by.active.map((p) => html`<${Card} key=${p.id} p=${p} open=${open} go=${pane.go} plan=${(x) => openPlan(x.id)} />`)}</div>` : html`<p class="cz-dim pr-none">現在沒有進行中的專案。</p>`}
      ${rows.map(([k, name]) => { const l = k === 'done' && !more ? by[k].slice(0, 5) : by[k]; return html`<section class="pr-sec" key=${k}><header><h3>${name}</h3><small>${by[k].length}</small></header><div class="pr-lines" role="list">${l.map((p) => html`<${Line} key=${p.id} p=${p} open=${open} go=${pane.go} />`)}</div>${l.length < by[k].length && html`<button type="button" class="pr-more" onClick=${() => setMore(true)}>再看 ${by[k].length - l.length} 個</button>`}</section>`; })}`}
  </${Page}>`;
}
const LOOK = { time: { id: 'time', type: 'gantt', date: 'span', show: ['due', 'progress'], opts: { zoom: 'month' } }, table: { id: 'table', type: 'table', show: ['status', 'span', 'progress', 'budget', 'desc'], opts: {} } };
function Table({ look, open }) {
  const V = useViews(), saved = settings.get('projects.views', {})[look]; if (!V) return html`<${Skeleton} lines=${6} />`;
  const view = { sort: [], filter: { op: 'and', rules: [] }, ...LOOK[look], ...saved }; return html`<${V.DataView} key=${look} source=${look === 'time' ? V.kindSource('project', { id: 'project-open', key: 'open', filter: (p) => p.status !== 'done' }) : V.kindSource('project')} view=${view} onView=${(p) => settings.set('projects.views', { ...settings.peek('projects.views', {}), [look]: { ...view, ...p } })} toolbar=${look === 'time' ? false : 'compact'} onOpen=${open} />`;
}

// ── 一個專案 ──
const tabOf = (id) => settings.get('projects.on', {})[id], setTab = (id, v) => { const all = Object.entries({ ...settings.peek('projects.on', {}), [id]: v }); settings.set('projects.on', Object.fromEntries(all.slice(-60))); };
function One({ id, tid }) {
  const pane = usePane(), V = useViews(), p = store.get(id), list = p?.views?.length ? p.views : firstViews(), on = [...list.map((v) => v.id), 'home', 'stuff'].includes(tabOf(id)) ? tabOf(id) : 'home', now = list.find((v) => v.id === on), narrow = pane.size === 'narrow';
  usePlace(p ? { title: `專案「${titleOf(p)}」`, ids: [id], text: () => reportOf(store.peek(id)) } : { title: '專案', ids: [] });
  if (!p || p.deletedAt) return html`<${Page} class="pr" title="" back=${() => pane.go('#/projects')}><${Empty} icon="kanban" title="這個專案已經不在了" text="可能刪掉了，到垃圾桶找得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/projects', { replace: true })}>回到專案</${Btn}>`} /></${Page}>`;
  const openTask = (t) => pane.go(link('projects', [id, t.id]), { replace: !!tid }), shut = () => pane.go(link('projects', [id]), { replace: true }), source = projectSource(id, { kids: /gantt|tree|mindmap|graph/.test(now?.type), open: openTask });
  const report = async () => { const r = await runTool('project_report', { id, save: true }, { source: 'user' }); pane.go(r.open); };
  const more = (a) => [{ label: '寫進度報告', icon: 'file-text', hint: '存成一篇筆記', run: report }, { label: '幫我排步驟', icon: 'magic-wand', run: () => openPlan(id) }, { label: '加里程碑', icon: 'flag', run: () => addMark(p, a) }, { label: p.budget ? '改預算' : '設預算', icon: 'wallet', run: () => setBudget(p) }, '-', ...projectMenu(p, { go: pane.go, here: true, at: a })];
  const extra = [{ id: 'home', name: '總覽', icon: 'compass', render: (size) => html`<${Overview} p=${p} size=${size} openId=${tid} openTask=${openTask} toList=${() => setTab(id, (list.find((v) => v.type === 'table') || list[0]).id)} />` }, { id: 'stuff', name: '資料', icon: 'folder-open', end: true, render: () => html`<${Stuff} p=${p} go=${pane.go} />` }];
  return html`<${Cols} id="projects" detail=${tid && html`<${TaskPane} key=${tid} id=${tid} close=${narrow ? null : shut} back=${narrow ? shut : null} open=${openTask} />`}>${() => html`<${Page} class="pr pr-one" wide back=${() => pane.go('#/projects')} end=${!tid || narrow} title=${html`<${Head} p=${p} narrow=${narrow} home=${on === 'home'} />`} actions=${html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => { const a = e.currentTarget; menu(a, more(a), { title: titleOf(p) }); }} />`}>
    ${!V ? html`<${Skeleton} lines=${6} />` : html`<${V.ViewHost} source=${source} views=${list} activeId=${on} extra=${extra} onViews=${(l, label) => store.update(id, { views: l }, { label: label || '改視圖', merge: 'pv' + id, keepTime: true })} onActive=${(v) => setTab(id, v)} onOpen=${openTask} empty=${html`<${Empty} small icon="check-circle" title="還沒有要做的事" action=${html`<${Btn} size="s" icon="magic-wand" onClick=${() => openPlan(id)}>幫我排步驟</${Btn}>`} />`} />`}
  </${Page}>`}</${Cols}>`;
}
function Head({ p, narrow, home }) {
  const r = progressOf(p), s = statusOf(p), left = leftText(p), put = (patch, label) => store.update(p.id, patch, { label });
  return html`<div class="pr-h">${!narrow && html`<${Mark} p=${p} size=${44} label="換圖示" onClick=${async (e) => { const i = await pickIcon(e.currentTarget, p.icon); if (i !== undefined) put({ icon: i }, '換圖示'); }} />`}<div><${EditText} tag="h1" value=${p.title} placeholder="沒有名稱的專案" onSave=${(title) => title && put({ title }, '專案改名')} />
    <p class="pr-meta"><button type="button" onClick=${(e) => menu(e.currentTarget, statusItems(p))}><i class=${'cz-dot t-' + s.color} />${s.name}</button><button type="button" onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<${Dates} id=${p.id} close=${close} />`, { width: 300 })}><${Icon} n="calendar-blank" />${(narrow && p.due ? fmtShort(p.due) : spanOf(p)) || '設期限'}</button>${left && html`<span class=${cx(p.due < today() && 'is-late')}>${left}</span>`}${r.total > 0 && !home && !narrow && html`<span>${r.done}/${r.total} 件</span>`}</p></div></div>`;
}
function Dates({ id, close }) {
  const p = store.get(id), put = (patch) => { const n = { start: p.start, due: p.due, ...patch }; if (n.start && n.due && n.start > n.due) { if (patch.due) n.start = null; else n.due = null; toast(patch.due ? '期限比開始還早，先把開始拿掉' : '開始比期限還晚，先把期限拿掉'); } store.update(id, { start: n.start, due: n.due }, { label: '改專案日期', merge: 'pdt' + id }); };
  return html`<div class="pr-dates"><label><span>開始</span><${DateField} value=${p.start} onChange=${(start) => put({ start })} placeholder="還沒定" label="開始" /></label><label><span>期限</span><${DateField} value=${p.due} onChange=${(due) => put({ due })} placeholder="沒有期限" label="期限" /></label><footer><span class="sp" /><${Btn} size="s" onClick=${() => close()}>好了</${Btn}></footer></div>`;
}
