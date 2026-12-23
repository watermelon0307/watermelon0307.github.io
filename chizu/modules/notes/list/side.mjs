// 左邊那一欄：智能分類、資料夾、標籤。手機上是單獨一頁，平板上和清單換著看。
import { html, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { usePane } from '../../../core/router.mjs';
import { Btn, Icon, IconBtn, Page, menu, toast, prompt, cx, usePress, useDrag, useDrop, justDragged } from '../../../core/ui.mjs';
import { dragging } from '../../../core/ui/sort.mjs';
import { runTool, tools } from '../../../core/registry.mjs';
import { INBOX, childFolders, insideOf, makeFolder, homeOf, nameOf } from '../data.mjs';
import * as ops from '../ops.mjs';
import { renameFolder, dropFolder, pickFolder } from '../acts.mjs';
import { SMART, ARCHIVE, notesIn, hrefOf, usePaced } from './scope.mjs';
import { useExt } from '../ext.mjs';

const isNotes = (d) => d.type === 'object' && d.ids?.some((id) => store.peek(id)?.kind === 'note');
// 一次算好每個地方有幾則
function countAll() {
  const all = store.all('note', { archived: false }), folder = new Map(), tag = new Map();
  for (const n of all) { const home = homeOf(n); if (home) folder.set(home, (folder.get(home) || 0) + 1); for (const t of n.tags || []) tag.set(t, (tag.get(t) || 0) + 1); }
  return { all: all.length, folder, tags: [...tag].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')), pinned: all.filter((n) => n.pinned).length, unsorted: notesIn('unsorted').length, todo: notesIn('todo').length, orphan: notesIn('orphan').length };
}

function Item({ icon, name, count, on, href, depth = 0, open, onOpen, onDrop, menuOf, drag, color }) {
  const pane = usePane(), ref = useRef(), press = usePress(menuOf && ((at) => menu(at, menuOf(), { title: name })), (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (!justDragged()) pane.go(href); });
  useDrop(ref, { accept: (d) => !!onDrop && onDrop.ok(d), onDrop: (d) => onDrop.run(d) });
  useDrag(ref, () => drag, { disabled: !drag });
  return html`<div class=${cx('nt-si', on && 'is-on')} ref=${ref} style=${depth ? { '--d': depth } : undefined}>
    ${onOpen && html`<button type="button" class=${cx('nt-si-x', open && 'is-open')} aria-label=${open ? '收起' : '展開'} aria-expanded=${open} onClick=${(e) => { e.stopPropagation(); onOpen(); }}><${Icon} n="chevron-right" /></button>`}
    <a href=${href} aria-current=${on ? 'page' : undefined} ...${press}><${Icon} n=${icon} style=${color ? { color } : undefined} /><span>${name}</span>${count ? html`<small>${count}</small>` : null}</a></div>`;
}

function Folder({ f, depth, scope, counts }) {
  const kids = childFolders(f.id), openIds = settings.get('notes.side.open', []), open = openIds.includes(f.id), id = 'folder:' + f.id, pane = usePane();
  const toggle = () => settings.set('notes.side.open', open ? openIds.filter((x) => x !== f.id) : [...openIds, f.id]);
  const total = [...insideOf(f.id)].reduce((n, x) => n + (counts.folder.get(x) || 0), 0);
  const items = () => [
    { label: '在這裡寫一則', icon: 'square-pen', run: () => pane.go('#/notes?new=1&folder=' + f.id) },
    { label: '新增子資料夾', icon: 'folder-plus', run: async () => { const v = await prompt({ title: `「${f.title}」裡的新資料夾`, ok: '新增' }); if (v?.trim()) { makeFolder(v, f.id); if (!open) toggle(); } } },
    { label: '改名', icon: 'pencil', run: () => renameFolder(f) },
    { label: '移到別的資料夾裡', icon: 'folder-input', run: async () => { const to = await pickFolder(null, { value: f.parentId || null, title: '放進哪個資料夾', not: insideOf(f.id) }); if (to !== undefined) { store.update(f.id, { parentId: to }, { label: '移動資料夾' }); toast('搬好了', { undo: true }); } } }, '-',
    { label: '刪除資料夾', icon: 'trash-2', danger: true, hint: '裡面的筆記會留著', run: () => dropFolder(f) }
  ];
  const drop = {
    ok: (d) => isNotes(d) || (d.type === 'folder' && !insideOf(d.id).has(f.id)),
    run: (d) => { if (d.type === 'folder') { store.update(d.id, { parentId: f.id }, { label: '移動資料夾' }); if (!open) toggle(); } else ops.moveTo(d.ids, f.id); toast(`移到「${f.title}」了`, { undo: true }); }
  };
  return html`<${Item} icon=${f.icon || (open && kids.length ? 'folder-open' : 'folder')} color=${f.color} name=${f.title || '未命名'} count=${total} on=${scope === id} href=${hrefOf(id)} depth=${depth} open=${open} onOpen=${kids.length ? toggle : null} onDrop=${drop} menuOf=${items} drag=${{ type: 'folder', id: f.id, title: f.title, icon: 'folder' }} />
    ${open && kids.map((k) => html`<${Folder} key=${k.id} f=${k} depth=${depth + 1} scope=${scope} counts=${counts} />`)}`;
}

// 拖著筆記時才出現：放上去就變成日程或待辦
function Turn({ icon, label, tool, args }) {
  const ref = useRef(), pane = usePane();
  useDrop(ref, { accept: isNotes, onDrop: async (d) => { for (const id of d.ids) { const n = store.peek(id); if (n?.kind !== 'note') continue; try { const r = await runTool(tool, args(nameOf(n)), { source: 'user' }), made = r.ids?.[0]; if (made) store.link(made, n.id, '來自筆記', { undo: false }); toast(r.message, { undo: r.undoId || true, action: r.open && { label: '看看', run: () => pane.go(r.open) } }); } catch (e) { toast(e.message, { tone: 'warn' }); } } } });
  return html`<div class="nt-turn-i" ref=${ref}><${Icon} n=${icon} /><span>${label}</span></div>`;
}
const DropZone = () => {
  const d = dragging.value?.data; if (!d || !isNotes(d)) return null; const day = new Date(), at = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  return html`<div class="nt-turn">${tools.has('create_event') && html`<${Turn} icon="calendar-plus" label="變成日程" tool="create_event" args=${(title) => ({ title, startAt: at, allDay: true })} />`}${tools.has('create_task') && html`<${Turn} icon="circle-check" label="變成待辦" tool="create_task" args=${(title) => ({ title, parsed: true })} />`}</div>`;
};

export function Side({ scope, page, onHide }) {
  const pane = usePane(), counts = usePaced(countAll, [], 300), [allTags, setAll] = useState(false), templates = useExt('templates'), top = childFolders(null), tags = allTags ? counts.tags : counts.tags.slice(0, 8);
  const add = async () => { const v = await prompt({ title: '新資料夾', placeholder: '例如：工作、讀書', ok: '新增' }); if (v?.trim()) pane.go('#/notes/folder/' + makeFolder(v).id); };
  const toInbox = { ok: isNotes, run: (d) => { ops.moveTo(d.ids, null); toast(`移到${INBOX}了`, { undo: true }); } }, toTop = { ok: (d) => d.type === 'folder' && !!store.peek(d.id)?.parentId, run: (d) => { store.update(d.id, { parentId: null }, { label: '移動資料夾' }); toast('搬到最外層了', { undo: true }); } }, head = useRef();
  useDrop(head, { accept: toTop.ok, onDrop: toTop.run });
  const body = html`<nav class="nt-side-b" aria-label="筆記分類">
    ${SMART.map((s) => html`<${Item} key=${s.id} icon=${s.icon} name=${s.name} count=${counts[s.id]} on=${scope === s.id} href=${s.id === 'daily' ? '#/notes/daily' : hrefOf(s.id)} onDrop=${s.id === 'unsorted' ? toInbox : s.id === 'pinned' ? { ok: isNotes, run: (d) => { ops.pin(d.ids, true); toast('釘選了', { undo: true }); } } : null} />`)}
    <header ref=${head}><h2>資料夾</h2><${IconBtn} n="plus" size="s" label="新增資料夾" onClick=${add} /></header>
    ${top.map((f) => html`<${Folder} key=${f.id} f=${f} depth=${0} scope=${scope} counts=${counts} />`)}
    ${!top.length && html`<p class="nt-side-n">要分類的時候再建就好</p>`}
    ${counts.tags.length > 0 && html`<header><h2>標籤</h2></header>${tags.map(([t, n]) => html`<${Item} key=${t} icon="hash" name=${t} count=${n} on=${scope === 'tag:' + t} href=${hrefOf('tag:' + t)} onDrop=${{ ok: isNotes, run: (d) => { ops.addTags(d.ids, [t]); toast(`加上 #${t} 了`, { undo: true }); } }} />`)}
      ${counts.tags.length > 8 && html`<button type="button" class="nt-link nt-side-m" onClick=${() => setAll(!allTags)}>${allTags ? '收起' : `還有 ${counts.tags.length - 8} 個`}</button>`}`}
    <hr />
    ${templates.pickTemplate && html`<${Item} icon="layout-template" name="模板" href="#/notes/templates" />`}
    <${Item} icon=${ARCHIVE.icon} name=${ARCHIVE.name} on=${scope === 'archive'} href=${hrefOf('archive')} onDrop=${{ ok: isNotes, run: (d) => { ops.archive(d.ids); toast('收進封存了', { undo: true }); } }} />
    <${Item} icon="trash-2" name="垃圾桶" href="#/trash" onDrop=${{ ok: isNotes, run: (d) => { ops.trash(d.ids); toast('移到垃圾桶了', { undo: true }); } }} />
  </nav><${DropZone} />`;
  if (page) return html`<${Page} title="筆記" class="nt-side is-page">${body}</${Page}>`;
  return html`<aside class="nt-side"><div class="nt-side-h"><h1>筆記</h1><${IconBtn} n="panel-left-close" size="s" label="收起這一欄" onClick=${onHide} /></div><div class="nt-side-new"><${Btn} kind="primary" block icon="plus" onClick=${() => pane.go(newHref(scope))}>新筆記</${Btn}></div>${body}</aside>`;
}
export const newHref = (scope = '') => '#/notes/new' + (scope.startsWith('folder:') ? '?folder=' + scope.slice(7) : scope.startsWith('tag:') ? '?tag=' + encodeURIComponent(scope.slice(4)) : '');
