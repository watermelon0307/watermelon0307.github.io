// 待辦：打開就是今天要做的事。寬螢幕左邊選清單、右邊看詳細；手機用上面可以左右滑的分頁，新增列固定在下面。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store, loaded } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Icon, IconBtn, Btn, Kbd, Empty, Search, Skeleton, menu, sheet, toast, confirm, useAsync, useHotkey, hasLayer, isTouch, cx } from '../../core/ui.mjs';
import * as L from './logic.mjs';
import { TaskList, DoneList, BatchBar, askDay, check, short } from './list.mjs';
import { AddBar } from './add.mjs';
import { TaskDetail, openTask } from './detail.mjs';
import { currentGo } from './state.mjs';
import { stepOf, lastDone } from './steps.mjs';

// own：這個看法自己管要列哪些，跟左邊選的清單無關
const VIEWS = [
  { v: 'list', label: '清單', icon: 'list-checks' }, { v: 'matrix', label: '四象限', icon: 'grid-four', load: () => import('./matrix.mjs') }, { v: 'board', label: '看板', icon: 'kanban', load: () => import('./board.mjs') },
  { v: 'week', label: '這一週', icon: 'columns', own: true, load: () => import('./week.mjs') }, { v: 'five', label: '1-3-5', icon: 'list-numbers', own: true, load: () => import('./five.mjs') }, { v: 'gtd', label: '逐條整理', icon: 'funnel', own: true, load: () => import('./gtd.mjs') }
];
const KEYS = [['N', '新增'], ['J', '下一件'], ['K', '上一件'], ['X', '勾選'], ['Enter', '打開'], ['E', '改標題'], ['T', '排到今天'], ['D', '改日期'], ['/', '在這裡找']];
export const hrefOf = ({ list = 'today', as = 'list', id } = {}) => { const p = new URLSearchParams(); if (list !== 'today') p.set('list', list); if (as !== 'list') p.set('as', as); const s = p.toString(); return `#/tasks${id ? '/' + id : ''}${s ? '?' + s : ''}`; };
export function Later({ load, ...p }) { const [m, err, again] = useAsync(load, [load]); return err ? html`<${Empty} icon="warning-circle" title="這一頁沒有載入成功" text="可能是網路斷了一下。" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />` : m ? html`<${m.default} ...${p} />` : html`<div class="cz-pad"><${Skeleton} rows=${4} /></div>`; }
const loadGo = () => import('./go.mjs');

export default function TasksView({ path, query = {} }) { return path[0] === 'go' ? html`<${Later} load=${loadGo} id=${path[1]} query=${query} />` : html`<${Home} id=${path[0]} query=${query} />`; }

function Home({ id, query }) {
  const pane = usePane(), wide = pane.size === 'wide', narrow = pane.size === 'narrow', key = query.view === 'done' ? 'done' : L.listInfo(query.list) ? query.list : 'today', V = VIEWS.find((v) => v.v === query.as) || VIEWS[0], as = key === 'done' && !V.own ? 'list' : V.v, view = VIEWS.find((v) => v.v === as), info = L.listInfo(key);
  const [sel, setSel] = useState(new Set()), [picking, setPicking] = useState(false), [cur, setCur] = useState(null), [find, setFind] = useState(null), [fresh, setFresh] = useState([]), [kb, setKb] = useState(false), add = useRef();
  const to = (p) => pane.go(hrefOf({ list: key, as, id: wide ? id : undefined, ...p }), { replace: true }), open = (tid) => { setCur(tid); if (wide) pane.go(hrefOf({ list: key, as, id: tid }), { replace: !!id }); else openTask(tid); }, shut = () => pane.go(hrefOf({ list: key, as }), { replace: true });
  useEffect(() => { setSel(new Set()); setPicking(false); setCur(null); setFind(null); }, [key, as]);
  useEffect(() => { if (query.new) { setTimeout(() => add.current?.focus(), 120); pane.go(hrefOf({ list: key, as }), { replace: true }); } }, [query.new]);
  // 選取只算這張清單上看得到的：改到明天而離開畫面的，不能還留在選取裡被一起刪掉
  const list = as === 'list' && key !== 'done', ids = list ? L.groupsOf(key, { text: find }).flatMap((g) => g.items.map((t) => t.id)) : [], picked = ids.filter((i) => sel.has(i)), pickMode = { on: picking, ids: new Set(picked) }, onSel = (s) => { setSel(s); setPicking(true); }, endPick = () => { setSel(new Set()); setPicking(false); };
  usePlace({ title: id ? titleOf(store.peek(id)) || '待辦' : `待辦・${view.own ? view.label : info.name}`, ids: id ? [id] : ids.slice(0, 20), text: () => L.sumText(L.tasksIn(key)) });
  // ---- 鍵盤：n 新增、j k 上下、x 勾、e 打開來改、t 今天、d 改日期 ----
  const hot = (k, fn) => useHotkey(k, (e) => { if (!hasLayer()) fn(e); }), at = () => cur || id || ids[0], step = (n) => { const i = ids.indexOf(cur); setKb(true); setCur(ids[Math.max(0, Math.min(ids.length - 1, i < 0 ? (n > 0 ? 0 : ids.length - 1) : i + n))] || null); }, keep = (fn) => { const i = ids.indexOf(cur); fn(); if (cur) setCur(ids[i + 1] || ids[i - 1] || null); };
  hot('n', () => add.current?.focus()); hot('j', () => step(1)); hot('k', () => step(-1)); hot('/', () => list && setFind((v) => v ?? '')); hot('enter', () => cur && open(cur));
  hot('x', () => at() && keep(() => check(at(), store.peek(at())?.status !== 'done'))); hot('t', () => { const x = at(); if (x) { L.moveTo([x], today()); toast('排到今天', { undo: true }); } }); hot('d', () => { const x = at(); if (x) askDay(document.querySelector(`.tk-app [data-id="${x}"]`), [x]); }); hot('e', () => { const x = at(); if (!x) return; if (wide) { open(x); setTimeout(() => document.querySelector('.tk-side .tk-dt-title')?.focus(), 160); } else openTask(x, { focus: 'title' }); }); hot('escape', () => { if (picking) endPick(); else if (find != null) setFind(null); else if (id && wide) shut(); });
  const added = (l) => { setFresh(l); setTimeout(() => setFresh([]), 1800); const t = store.peek(l[0]), seen = new Set(L.tasksIn(key).map((x) => x.id)); if (l.length !== 1 || !t || (!view.own && seen.has(t.id))) return null; const d = L.dueText(t); return { text: `加好了${d ? `，${d.text}` : ''}`, run: () => open(t.id) }; };

  if (id && !wide) return html`<${Page} title="" back=${() => pane.go('#/tasks', { replace: true })} class="tk-page is-one" flush><${TaskDetail} id=${id} page onOpen=${(x) => pane.go('#/tasks/' + x)} /></${Page}>`;
  const bar = html`<${AddBar} key="add" list=${view.own ? 'today' : key} inputRef=${add} onAdded=${added} placeholder=${narrow ? '新增待辦' : '新增待辦，例如：明天下午三點前交報告'} />`, canAdd = as === 'list' && key !== 'done' || as === 'matrix' || as === 'board' || as === 'week';
  const late = L.tasksIn('today').some((t) => L.isLate(t)), more = () => [
    list && { label: '選取好幾件', icon: 'checks', run: () => setPicking(true) }, as === 'list' && { label: '在這裡找', icon: 'magnifying-glass', keys: '/', run: () => setFind('') }, list && { label: '排序', icon: 'sort-ascending', sub: L.SORTS.map((s) => ({ label: s.label, checked: settings.peek('tasks.sort', 'smart') === s.v, run: () => settings.set('tasks.sort', s.v) })) }, '-',
    { label: '今天很累，少做一點', icon: 'battery-low', run: () => import('./light.mjs').then((m) => m.openLight()) }, late && { label: '重新排過期的', icon: 'calendar-check', run: () => import('./light.mjs').then((m) => m.openOverdue()) }, '-',
    info.project && { label: '打開專案', icon: 'kanban', run: () => pane.go('#/projects/' + info.project) }, info.filter ? { label: '改這個篩選', icon: 'funnel', run: () => editFilter(info.filter) } : { label: '新的篩選', icon: 'funnel', run: () => editFilter() }, info.filter && { label: '刪除這個篩選', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: `刪除「${info.name}」這個篩選？`, text: '只是拿掉這個看法，待辦都還在。', ok: '刪除', danger: true })) { settings.set('tasks.filters', L.filters().filter((f) => f.id !== info.filter.id)); to({ list: 'today' }); } } },
    list && !isTouch.value && { label: '快捷鍵', icon: 'keyboard', run: () => sheet(() => html`<div class="tk-keys">${KEYS.map(([k, l]) => html`<div key=${k}><span>${l}</span><${Kbd}>${k}</${Kbd}></div>`)}</div>`, { title: '快捷鍵', center: true, size: 's' }) }
  ].filter(Boolean).filter((x, i, l) => x !== '-' || (i && i < l.length - 1 && l[i - 1] !== '-'));
  const editFilter = (f) => import('./filters.mjs').then((m) => m.editFilter(f)).then((fid) => fid && to({ list: 'f:' + fid, as: 'list' }));
  const pickView = (e) => menu(e.currentTarget, VIEWS.map((v) => ({ label: v.label, icon: v.icon, checked: v.v === as, run: () => to({ as: v.v, id: undefined, ...(key === 'done' && { list: 'today' }) }) })), { title: '怎麼看' });
  const actions = html`<button type="button" class="tk-as" aria-haspopup="menu" aria-label=${`怎麼看：${view.label}`} onClick=${pickView}><${Icon} n=${view.icon} /><span>${view.label}</span><${Icon} n="caret-down" class="tk-as-c" /></button>${wide && !id && html`<${Btn} kind="primary" icon="footprints" onClick=${() => pane.go('#/tasks/go')}>${currentGo() ? '接著做' : '開始做'}</${Btn}>`}`;
  const title = view.own && as !== 'list' ? view.label : wide ? info.name : '待辦', open2 = L.tasksIn(key), note = as === 'list' && wide ? (key === 'today' ? fmtDate(today()).replace('・', ' ') : '') : '';
  const body = !loaded.value ? html`<${Skeleton} rows=${5} />` : as !== 'list' ? html`<${Later} load=${view.load} list=${key} openId=${id} onOpen=${open} pane=${pane} fresh=${fresh} />` : html`<div class="tk-main">
    ${key === 'today' && find == null && html`<${GoLine} quiet=${wide} go=${pane.go} has=${ids.length > 0} />`}${find != null && html`<${Search} auto value=${find} onInput=${setFind} placeholder=${`在「${info.name}」裡找`} onKeyDown=${(e) => { if (e.key === 'Escape') { e.preventDefault(); setFind(null); } }} />`}
    ${!narrow && canAdd && bar}${key === 'done' ? (L.doneEntries({ text: find }).length ? html`<${DoneList} text=${find} onOpen=${open} />` : html`<${Empty} icon="check-circle" title=${find ? '沒有找到' : '還沒有做完的'} text=${find ? '換個字試試。' : '打勾之後會收在這裡。'} />`) : html`${!ids.length && html`<${Nothing} list=${key} find=${find} info=${info} to=${to} focus=${() => add.current?.focus()} />`}<${TaskList} list=${key} text=${find} onOpen=${open} openId=${id} cur=${kb ? cur : null} sel=${pickMode} onSel=${onSel} fresh=${fresh} />`}</div>`;
  const side = html`<aside class="tk-side" aria-label="詳細"><${TaskDetail} key=${id} id=${id} onClose=${shut} onOpen=${open} /></aside>`;
  const page = html`<${Page} title=${title} note=${note} actions=${actions} more=${more} wide=${as !== 'list' && as !== 'gtd'} class=${cx('tk-page', 'as-' + as, as === 'week' || as === 'board' ? 'is-fill' : '')} tabs=${(!wide || as === 'week') && html`<${Tabs} cur=${key} as=${as} to=${to} own=${view.own} />`} foot=${picking ? html`<${BatchBar} ids=${picked} all=${ids.length} onDone=${endPick} onAll=${() => setSel(picked.length === ids.length ? new Set() : new Set(ids))} />` : narrow && canAdd ? bar : null}>${body}</${Page}>`;
  const mouse = () => { if (kb) setKb(false); };
  if (!wide || as === 'week') return html`<div onPointerDown=${mouse} class=${cx('tk-app', wide && id && 'is-wide has-side is-week')}>${page}${wide && id && side}</div>`;
  return html`<div onPointerDown=${mouse} class=${cx('tk-app is-wide', id && 'has-side')}><${Nav} cur=${view.own ? null : key} to=${to} addFilter=${() => editFilter()} />${page}${id && side}</div>`;
}

// ---------- 選清單 ----------
function lists() {
  const all = L.live(), n = new Map(L.LISTS.map((l) => [l.key, l.key === 'done' ? null : L.countOf(l.key, all)])), tags = new Map(); for (const t of all) if (L.isOpen(t)) for (const g of t.tags || []) tags.set(g, (tags.get(g) || 0) + 1);
  return { base: L.LISTS.filter((l) => l.key !== 'someday' || n.get('someday')).map((l) => ({ ...l, n: n.get(l.key) })), projects: L.projects().map((p) => ({ key: 'p:' + p.id, name: titleOf(p), color: p.color || 'var(--caramel)', n: L.countOf('p:' + p.id, all) })), tags: [...tags].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, c]) => ({ key: 't:' + t, name: t, icon: 'hash', n: c })), filters: L.filters().map((f) => ({ key: 'f:' + f.id, name: f.name, icon: 'funnel', n: L.countOf('f:' + f.id, all) })) };
}
function Nav({ cur, to, addFilter }) {
  const g = lists(), item = (l) => html`<a key=${l.key} href=${hrefOf({ list: l.key })} class=${cur === l.key ? 'is-on' : ''} aria-current=${cur === l.key ? 'page' : undefined} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); to({ list: l.key, as: 'list', id: undefined }); }}>${l.color ? html`<i class="cz-dot" style=${{ background: l.color }} />` : html`<${Icon} n=${l.icon} />`}<span>${l.name}</span>${l.n ? html`<small>${l.n}</small>` : null}</a>`;
  return html`<nav class="tk-nav" aria-label="待辦清單">${g.base.map(item)}${g.projects.length > 0 && html`<h2>專案</h2>${g.projects.map(item)}`}${g.tags.length > 0 && html`<h2>標籤</h2>${g.tags.map(item)}`}<h2>篩選<${IconBtn} n="plus" size="s" label="新的篩選" onClick=${addFilter} /></h2>${g.filters.map(item)}</nav>`;
}
function Tabs({ cur, as, to, own }) {
  const g = lists(), r = useRef(), all = [...g.base.filter((l) => l.key !== 'waiting' || l.n || cur === 'waiting'), ...g.projects.filter((p) => p.n || cur === p.key), ...g.filters, ...g.tags.slice(0, 5)];
  useEffect(() => { const el = r.current?.querySelector('.is-on'), w = r.current; if (el) w.scrollTo({ left: el.offsetLeft - w.clientWidth / 2 + el.offsetWidth / 2, behavior: w.dataset.r ? 'smooth' : 'auto' }); if (w) w.dataset.r = 1; }, [cur, own]);
  if (own) return html`<button type="button" class="tk-back" onClick=${() => to({ as: 'list' })}><${Icon} n="caret-left" />回清單</button>`;
  return html`<div class="tk-tabs" role="tablist" aria-label="待辦清單" ref=${r}>${all.map((l) => html`<button type="button" role="tab" key=${l.key} aria-selected=${cur === l.key} class=${cur === l.key ? 'is-on' : ''} onClick=${() => to({ list: l.key, ...(l.key === 'done' && { as: 'list' }) })}>${l.color && html`<i class="cz-dot" style=${{ background: l.color }} />`}<span>${l.key.startsWith('t:') ? '#' : ''}${l.short || l.name}</span>${l.n ? html`<small>${l.n}</small>` : null}</button>`)}</div>`;
}

// 行動模式的入口：做到一半就說做到哪裡，沒有就輕輕問一句
function GoLine({ quiet, go, has }) {
  const g = currentGo(), t = g && store.get(g.taskId); if (!t && (quiet || !has)) return null; const n = t && stepOf(t), last = t && lastDone(t);
  return html`<button type="button" class=${cx('tk-goline', t && 'is-lit')} onClick=${() => go('#/tasks/go' + (t ? '/' + t.id : ''))}><${Icon} n="footprints" />${t ? html`<span><b>${t.title}</b><small>${last ? `你上次做到「${short(last.title, 16)}」` : n ? `第一步：${short(n.title, 20)}` : '做到一半'}</small></span><em>接著做</em>` : html`<span><b>不知道從哪裡開始？</b><small>先做一小步就好</small></span>`}<${Icon} n="caret-right" /></button>`;
}
function Nothing({ list, find, info, to, focus }) {
  if (find) return html`<${Empty} icon="magnifying-glass" title=${`沒有「${find}」`} text="換個字，或到「全部」再找一次。" action=${list !== 'all' && html`<${Btn} onClick=${() => to({ list: 'all' })}>看全部</${Btn}>`} />`;
  const done = list === 'today' ? L.doneEntries({ from: today() }).length : 0, week = L.countOf('week'), addBtn = html`<${Btn} icon="plus" onClick=${focus}>加一件</${Btn}>`;
  if (list === 'today') return html`<${Empty} icon=${done ? 'check-circle' : 'sun'} title=${done ? '今天的都做完了' : '今天沒有要做的事'} text=${done ? `做完 ${done} 件，可以休息了。` : week ? `接下來 7 天還有 ${week} 件。` : '想到什麼就加一件。'} action=${week ? html`<${Btn} onClick=${() => to({ list: 'week' })}>看接下來 7 天</${Btn}>` : addBtn} />`;
  const [icon, title, text] = { week: ['calendar-dots', '這 7 天沒有排事情', ''], all: ['list-checks', '還沒有待辦', '想到什麼就加一件，之後再整理。'], waiting: ['hourglass', '沒有在等誰', '交給別人的事會放在這裡。'], loose: ['tray', '都整理好了', '沒有日期、也沒有專案的會先放在這裡。'], someday: ['cloud', '沒有放著的念頭', '現在不做、又捨不得丟的放這裡。'] }[list] || [info.icon, info.filter ? '沒有符合的待辦' : `「${info.name}」還沒有待辦`, ''];
  return html`<${Empty} icon=${icon} title=${title} text=${text} action=${list !== 'loose' && list !== 'waiting' && addBtn} />`;
}
