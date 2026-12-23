// 十二種看法。卡片與清單在 rows.mjs；樹狀、標籤雲、圖譜要照筆記自己的資料夾與 [[連結]] 排，畫在這裡；其他交給共用的視圖引擎。
import { html, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { Icon, Options, Guard, Empty, Toggle, popover, menu, cx, usePress, useDrag, useDrop, justDragged, useAsync } from '../../../core/ui.mjs';
import { childFolders, homeOf, nameOf, iconOfNote, INBOX, typeOf, createNote, dayOf } from '../data.mjs';
import { dateOf } from '../../../core/time.mjs';
import { graphOf } from '../links.mjs';
import { noteMenu } from '../acts.mjs';
import * as ops from '../ops.mjs';

export const VIEWS = [
  { v: 'list', label: '清單', icon: 'list' }, { v: 'cards', label: '卡片', icon: 'layout-grid' }, { v: 'tree', label: '樹狀', icon: 'list-tree' },
  { v: 'table', label: '資料表', icon: 'table' }, { v: 'gallery', label: '畫廊', icon: 'images' }, { v: 'masonry', label: '瀑布流', icon: 'layout-dashboard' },
  { v: 'board', label: '看板', icon: 'square-kanban' }, { v: 'calendar', label: '日曆', icon: 'calendar-days' }, { v: 'timeline', label: '時間軸', icon: 'chart-gantt' },
  { v: 'tags', label: '標籤雲', icon: 'tags' }, { v: 'graph', label: '圖譜', icon: 'waypoints' }, { v: 'canvas', label: '畫布', icon: 'frame' }
];
export const viewInfoOf = (v) => VIEWS.find((x) => x.v === v) || VIEWS[0];
export const pickView = (anchor, value) => popover(anchor, ({ close }) => html`<div class="cz-pad nt-views"><${Options} cols=${3} label="換一種看法" value=${value} onChange=${close} options=${VIEWS} /></div>`, { width: 316 }).done;

// ---------- 樹狀目錄 ----------
function Leaf({ n, depth, on, onOpen }) {
  const ref = useRef(), press = usePress((at) => menu(at, noteMenu(n, at), { title: nameOf(n) }), (e) => { e.preventDefault(); if (!justDragged()) onOpen(n, e); });
  useDrag(ref, () => ({ type: 'object', ids: [n.id], title: nameOf(n), icon: 'file-text' }));
  return html`<a class=${cx('nt-tr', on && 'is-on')} style=${{ '--d': depth }} ref=${ref} href=${'#/notes/' + n.id} ...${press}><i /><${Icon} n=${iconOfNote(n)} /><span>${nameOf(n)}</span></a>`;
}
function Branch({ id, name, icon, depth, by, shut, toggle, openId, onOpen }) {
  const ref = useRef(), kids = id === null ? [] : childFolders(id), notes = by.get(id) || [], key = id || 'inbox', closed = shut.includes(key), any = kids.length + notes.length;
  useDrop(ref, { accept: (d) => d.type === 'object', onDrop: (d) => ops.moveTo(d.ids, id) });
  return html`<button type="button" class="nt-tr is-dir" style=${{ '--d': depth }} ref=${ref} aria-expanded=${!closed} onClick=${() => toggle(key)}><i class=${closed || !any ? '' : 'is-open'}>${any ? html`<${Icon} n="chevron-right" />` : null}</i><${Icon} n=${icon} /><span>${name}</span>${notes.length ? html`<small>${notes.length}</small>` : null}</button>
    ${!closed && html`${kids.map((f) => html`<${Branch} key=${f.id} id=${f.id} name=${f.title} icon="folder" depth=${depth + 1} ...${{ by, shut, toggle, openId, onOpen }} />`)}${notes.map((n) => html`<${Leaf} key=${n.id} n=${n} depth=${depth + 1} on=${n.id === openId} onOpen=${onOpen} />`)}`}`;
}
function Tree({ notes, openId, onOpen }) {
  const shut = settings.get('notes.tree.shut', []), toggle = (k) => settings.set('notes.tree.shut', shut.includes(k) ? shut.filter((x) => x !== k) : [...shut, k]), by = new Map();
  for (const n of notes) { const h = homeOf(n); if (!by.has(h)) by.set(h, []); by.get(h).push(n); }
  const p = { by, shut, toggle, openId, onOpen };
  return html`<div class="nt-tree"><${Branch} id=${null} name=${INBOX} icon="inbox" depth=${0} ...${p} />${childFolders(null).map((f) => html`<${Branch} key=${f.id} id=${f.id} name=${f.title} icon="folder" depth=${0} ...${p} />`)}</div>`;
}

// ---------- 標籤雲：用得越多字越大，按了看那個標籤 ----------
function Cloud({ notes }) {
  const pane = usePane(), count = new Map(); for (const n of notes) for (const t of n.tags || []) count.set(t, (count.get(t) || 0) + 1);
  const all = [...count].sort((a, b) => a[0].localeCompare(b[0], 'zh-Hant')), most = Math.max(1, ...count.values());
  if (!all.length) return html`<${Empty} icon="tags" title="還沒有標籤" text="在筆記裡打 # 或在標題下面加標籤，就會出現在這裡。" />`;
  return html`<div class="nt-cloud">${all.map(([t, n]) => html`<button type="button" key=${t} style=${{ '--k': Math.sqrt(n / most).toFixed(2) }} onClick=${() => { settings.set('notes.view', 'list'); pane.go('#/notes/tag/' + encodeURIComponent(t)); }}>#${t}<small>${n}</small></button>`)}</div>`;
}

// ---------- 知識圖譜 ----------
function Graph({ notes, onOpen }) {
  const [m, err, again] = useAsync(() => import('../../../graph/view.mjs'), []), tags = settings.get('notes.graph.tags', false), data = useMemo(() => graphOf(notes, { tags }), [notes, tags]), pane = usePane();
  if (err) return html`<${Empty} icon="wifi-off" title="圖譜沒有載入成功" text="檢查一下網路再試一次。" action=${html`<button class="cz-btn" onClick=${again}>再試一次</button>`} />`;
  const open = async (x) => { if (x.kind === 'tag') return pane.go('#/notes/tag/' + encodeURIComponent(x.title.slice(1))); if (x.kind === 'want') return pane.go('#/notes/' + (await createNote({ title: x.title })).id); const o = store.peek(x.id); if (o?.kind === 'note') onOpen(o); else if (o) (await import('../../../core/ui/object.mjs')).openObject(o); };
  return html`<div class="nt-graph">${m && html`<${m.GraphView} nodes=${data.nodes} edges=${data.edges} options=${{ colorBy: 'auto', layout: 'force' }} onOpen=${open} label="筆記的關聯圖" />`}<label class="nt-graph-t">標籤也畫出來<${Toggle} on=${tags} onChange=${(v) => settings.set('notes.graph.tags', v)} label="標籤也畫出來" /></label></div>`;
}

// ---------- 共用的視圖引擎 ----------
function Shared({ type, notes, seed, picked, onPicked, onOpen }) {
  const [m, err, again] = useAsync(() => import('../../../views/index.mjs'), []);
  if (err) return html`<${Empty} icon="wifi-off" title="這個看法沒有載入成功" text="檢查一下網路再試一次。" action=${html`<button class="cz-btn" onClick=${again}>再試一次</button>`} />`;
  return m && html`<${SharedView} key=${type} m=${m} ...${{ type, notes, seed, picked, onPicked, onOpen }} />`;
}
// 沒取標題的用第一行當名字，和清單一樣
const NAME_FIELD = { id: 'title', read: (n) => nameOf(n) };
// 日曆與時間軸照筆記自己的日期排；拖到別天就是改那個日期（每日筆記屬於那一天，不能搬）
const DAY_FIELD = { id: 'day', name: '日期', type: 'date', read: (n) => dayOf(n), write: (n, v) => (n.daily ? {} : { day: v ? dateOf(v) : null }) };
const TYPE_FIELD = { id: 'type', name: '種類', type: 'text', readonly: true, hidden: true, read: (n) => typeOf(n.type).full };
function SharedView({ m, type, notes, seed, picked, onPicked, onOpen }) {
  const source = m.kindSource('note', { items: notes, create: { type: 'block_document', tags: [], blocks: [], ...seed }, fields: [NAME_FIELD, DAY_FIELD, TYPE_FIELD] }), all = settings.get('notes.views', {});
  const [first] = useState(() => all[type] || { ...m.defaultView(source, type), ...(type === 'calendar' || type === 'timeline' ? { date: 'day', start: 'day' } : {}) }), view = all[type] || first;
  return html`<${m.DataView} source=${source} view=${view} onView=${(patch) => settings.set('notes.views', (o = {}) => ({ ...o, [type]: { ...(o[type] || first), ...patch } }))} selection=${picked || undefined} onSelection=${onPicked} onOpen=${(n) => onOpen(n)} />`;
}

export function OtherView({ type, ...p }) {
  return html`<div class=${'nt-other is-' + type}><${Guard} key=${type}>${type === 'tree' ? html`<${Tree} ...${p} />` : type === 'tags' ? html`<${Cloud} ...${p} />` : type === 'graph' ? html`<${Graph} ...${p} />` : html`<${Shared} type=${type} ...${p} />`}</${Guard}></div>`;
}
