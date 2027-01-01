// 筆記：左邊選資料夾，中間是清單，右邊直接寫。
// 網址：#/notes、#/notes/<id>、#/notes/folder/<id>、?view=daily|pinned|loose|secret|archived、?tag=<標籤>；打開一篇時清單留在原地（網址後面帶著那一類）
import { html, signal, useRef, useState, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, tools, runTool } from '../../core/registry.mjs';
import { usePane, link, go } from '../../core/router.mjs';
import { Cols, Rail, Btn, Empty, Skeleton, IconBtn, Icon, popover, prompt, confirm, toast, pickColor, saveTemplate, loadCSS } from '../../core/ui.mjs';
import { folders, isUnder, dropFolder, tagsOf, daily, makeNote, keepFresh } from './data.mjs';
import { NOTE_TYPES } from './types.mjs';
import { moveTo } from './folders.mjs';
import { host, memos, watchMemos } from './memo.mjs';
import { MemoPage } from './memo-view.mjs';

// 餘溫的備忘錄捷徑只需側欄與 MemoPage。進入一般清單或開啟某篇筆記時
// 才載入該頁的編輯工具。分割畫面共享載入狀態，不持有已關閉頁面的筆記或草稿。
function deferredView(path, name) {
  const component = signal(null), failed = signal(false);
  let loading = false, attempt = 0;
  function load() {
    if (loading || component.peek()) return;
    loading = true;
    failed.value = false;
    const url = new URL(path, import.meta.url);
    if (attempt) url.searchParams.set('retry', attempt);
    import(url.href).then(mod => {
      if (typeof mod[name] !== 'function') throw Error('沒有找到筆記元件');
      component.value = mod[name];
    }).catch(() => {
      attempt++;
      failed.value = true;
    }).finally(() => { loading = false; });
  }
  return function Deferred(props) {
    useLayoutEffect(load, []);
    const View = component.value;
    if (View) return html`<${View} ...${props} />`;
    if (failed.value) return html`<div class="cz-page"><${Empty} icon="cloud-slash" title="筆記沒有載入成功"
      text="請確認連線後再試。" action=${html`<${Btn} onClick=${load}>再試一次</${Btn}>
        ${(props.back || props.close) && html`<${Btn} onClick=${props.back || props.close}>返回</${Btn}>`}`} /></div>`;
    return html`<div class="cz-page sh-wait" role="status" aria-label="正在載入筆記"><${Skeleton} lines=${4} /></div>`;
  };
}
const ListPage = deferredView('./list.mjs', 'ListPage');
const NotePage = deferredView('./page.mjs', 'NotePage');

const SCOPES = { all: ['全部', 'note'], daily: ['每日筆記', 'calendar-days'], pinned: ['釘選', 'pin'], loose: ['沒放進資料夾', 'inbox'], secret: ['上鎖的', 'lock'], archived: ['封存', 'archive'], memo: ['備忘錄', 'notepad'] };
const toQuery = (k) => (k.startsWith('f:') ? { folder: k.slice(2) } : k.startsWith('t:') ? { tag: k.slice(2) } : k === 'all' ? {} : { view: k }), ofQuery = (q) => (q.folder ? 'f:' + q.folder : q.tag ? 't:' + q.tag : SCOPES[q.view] ? q.view : null);
const inScope = (n, k) => !n || k === 'all' || (k === 'daily' ? n.type === 'journal' : k === 'pinned' ? n.pinned : k === 'loose' ? !n.folderId : k === 'secret' ? n.secret : k === 'archived' ? n.archived : k === 'memo' ? !host() && n.quickMemo : k.startsWith('t:') ? n.tags?.includes(k.slice(2)) : n.folderId && isUnder(n.folderId, k.slice(2)));

// ── 資料夾的動作 ──
async function newFolder(parentId = null) { const t = (await prompt({ title: parentId ? `在「${titleOf(store.peek(parentId))}」裡開一個資料夾` : '新的資料夾', placeholder: '資料夾名稱', ok: '建立' }))?.trim(); if (!t) return; const f = store.create('folder', { title: t, parentId, order: Date.now() }, { label: `新增資料夾「${t}」` }); if (parentId) openFolder(parentId, true); return f; }
const shutSet = () => settings.get('notes.shut', []), openFolder = (id, on) => settings.set('notes.shut', (l = []) => (on ? l.filter((x) => x !== id) : [...new Set([...l, id])]));
function folderMenu(f) {
  const inside = store.all('note').filter((n) => n.folderId === f.id).length, targets = folders.peek().list.filter((x) => x.f.id !== f.id && !isUnder(x.f.id, f.id));
  return [{ label: '改名', icon: 'pencil', run: async () => { const t = (await prompt({ title: '資料夾名稱', value: f.title }))?.trim(); if (t) store.update(f.id, { title: t }, { label: '改名' }); } }, { label: '裡面再開一個', icon: 'folder-plus', run: () => newFolder(f.id) }, { label: '換顏色', icon: 'palette', run: async () => { const c = await pickColor(document.querySelector(`[data-rail="f:${f.id}"]`), f.color); if (c !== undefined) store.update(f.id, { color: c }, { label: '換顏色' }); } },
    { label: '存成模板', icon: 'stamp', run: () => saveTemplate(f) }, { label: '放進別的資料夾', icon: 'folder-input', sub: [...targets.map(({ f: x }) => ({ label: titleOf(x), icon: 'folder', checked: x.id === f.parentId, run: () => store.update(f.id, { parentId: x.id }, { label: '移動資料夾' }) })), targets.length > 0 && '-', { label: '放到最外面', icon: 'folder-output', disabled: !f.parentId, run: () => store.update(f.id, { parentId: null }, { label: '移動資料夾' }) }].filter(Boolean) }, '-',
    { label: '刪除資料夾', icon: 'trash', danger: true, run: async () => { if (inside && !(await confirm({ title: `刪除「${titleOf(f)}」？`, text: `裡面的 ${inside} 篇筆記不會刪掉，會移到上一層。`, ok: '刪除資料夾', danger: true }))) return; dropFolder(f.id); toast('資料夾刪掉了，筆記都還在', { undo: true }); } }];
}
function railItems() {
  const all = store.all('note', { archived: false }), { list, kids } = folders.value, shut = new Set(shutSet()), hidden = new Set(); const hide = (id) => { for (const k of kids(id)) { hidden.add(k.id); hide(k.id); } }; for (const { f } of list) if (shut.has(f.id)) hide(f.id);
  const notes = (d) => d.type === 'object' && d.ids.every((i) => store.peek(i)?.kind === 'note'), sum = (id) => list.filter((x) => x.f.id === id || isUnder(x.f.id, id)).reduce((s, x) => s + x.count, 0), n = (f) => all.filter(f).length, pinned = n((x) => x.pinned), secret = n((x) => x.secret), old = store.all('note').filter((x) => x.archived).length;
  const it = (id, more) => ({ id, label: SCOPES[id][0], icon: SCOPES[id][1], ...more });
  return [it('all', { count: all.length }), it('daily'), it('memo', { count: (host() ? memos.value.list.length : n(x=>x.quickMemo)) || undefined }), pinned > 0 && it('pinned', { count: pinned }), list.length > 0 && it('loose', { count: n((x) => !x.folderId && x.type !== 'journal'), drop: { accept: notes, onDrop: (d) => moveTo(d.ids, null) } }), secret > 0 && it('secret', { count: secret, sub: true }), old > 0 && it('archived', { count: old, sub: true }),
    { head: '資料夾', action: html`<${IconBtn} n="plus" size="s" label="新的資料夾" onClick=${() => newFolder()} />` },
    ...list.filter((x) => !hidden.has(x.f.id)).map(({ f, depth, kids: k }) => ({ id: 'f:' + f.id, label: titleOf(f), icon: f.icon || 'folder', dot: f.color || undefined, depth, sub: true, count: sum(f.id), menu: () => folderMenu(f), ...(k ? { open: !shut.has(f.id), onOpen: (v) => openFolder(f.id, v) } : {}), drop: { accept: (d) => notes(d) || (d.type === 'object' && d.ids.length === 1 && store.peek(d.ids[0])?.kind === 'folder' && d.ids[0] !== f.id && !isUnder(f.id, d.ids[0])), onDrop: (d) => (notes(d) ? moveTo(d.ids, f.id) : store.update(d.ids[0], { parentId: f.id }, { label: '移動資料夾' })) } })),
    tagsOf.value.length > 0 && { head: '標籤' }, ...tagsOf.value.slice(0, 14).map(([t, c]) => ({ id: 't:' + t, label: t, icon: 'hash', sub: true, count: c, drop: { accept: notes, onDrop: (d) => { store.tx(`加上 #${t}`, () => d.ids.forEach((i) => store.update(i, { tags: [...new Set([...(store.peek(i).tags || []), t])] }, { keepTime: true }))); toast(`加上 #${t}`, { undo: true }); } } }))];
}

// 「想記什麼」：十八種
function Kinds({ close, pick }) {
  const groups = [...new Set(NOTE_TYPES.map((t) => t.group))]; const own = store.all('template').filter((t) => t.of === 'note'), useOwn = async (t) => { close(); const [m] = await Promise.all([import('../templates/view.mjs'), loadCSS(new URL('../templates/style.css', import.meta.url).href)]); m.openUse(t, { go }); };
  return html`<div class="nt-kinds">${own.length > 0 && html`<section><h4>自己的模板</h4><div>${own.map((t) => html`<button type="button" key=${t.id} onClick=${() => useOwn(t)}><${Icon} n=${t.icon || 'stamp'} /><span><b>${t.title}</b><small>${t.desc || (t.uses ? `用過 ${t.uses} 次` : '還沒用過')}</small></span></button>`)}</div></section>`}${groups.map((g) => html`<section key=${g}><h4>${g}</h4><div>${NOTE_TYPES.filter((t) => t.group === g && (!t.module || tools.has('create_' + t.module))).map((t) => html`<button type="button" key=${t.id} onClick=${() => { close(); pick(t); }}><${Icon} n=${t.icon} /><span><b>${t.name}</b><small>${t.desc}</small></span></button>`)}</div></section>`)}</div>`;
}

export default function Notes({ path, query }) {
  useLayoutEffect(watchMemos, []);
  const pane = usePane(), folder = path[0] === 'folder' ? path[1] : null, id = folder ? null : path[0], n = id && store.peek(id), last = useRef(null), [, redraw] = useState(0);
  const asked = folder ? 'f:' + folder : ofQuery(query), key = asked || (id ? (last.current && inScope(n, last.current) ? last.current : 'all') : 'all'), scopeOk = !key.startsWith('f:') || store.has(key.slice(2)), k = scopeOk ? key : 'all'; last.current = k;
  const to = (x, i) => (i ? link('notes', [i], toQuery(x)) : x.startsWith('f:') ? link('notes', ['folder', x.slice(2)]) : link('notes', [], toQuery(x))), pick = (x) => pane.go(to(x)), open = (o) => pane.go(to(inScope(o, k) ? k : 'all', o.id), { replace: !!id && pane.size !== 'narrow' }), shut = () => pane.go(to(k), { replace: true }), back = () => (pane.size === 'narrow' && history.length > 1 ? pane.back() : shut());
  const look = settings.get('notes.look', 'list'), solo = pane.size !== 'narrow' && (settings.get('notes.solo', false) || look !== 'list');
  const base = () => (k.startsWith('f:') ? { folderId: k.slice(2) } : k.startsWith('t:') ? { tags: [k.slice(2)] } : k === 'pinned' ? { pinned: true } : k === 'memo' && !host() ? { quickMemo: true } : {});
  const add = async (more = {}) => { if (more.module) { try { const r = await runTool('create_' + more.module, {}, { source: 'user' }); if (r.open) pane.go(r.open); } catch (e) { toast(e.message, { tone: 'bad' }); } return; } open((k === 'daily' && !more.type) || more.type === 'journal' ? daily(undefined, { create: true }) : (more.title ? (o) => o : keepFresh)(makeNote({ ...base(), ...more }))); };
  const addMenu = (at) => popover(at, ({ close }) => html`<${Kinds} close=${close} pick=${(t) => add(t.module ? { module: t.module } : { type: t.id })} />`, { width: 560, cls: 'is-kinds' });
  const f = k.startsWith('f:') && store.get(k.slice(2)), scope = { key: k, name: f ? titleOf(f) : k.startsWith('t:') ? '#' + k.slice(2) : k === 'all' ? '筆記' : SCOPES[k][0], menu: f ? () => [...folderMenu(f), '-'] : null };
  const items = railItems(), rail = html`<${Rail} items=${items} value=${k} onPick=${pick} label="筆記的分類" />`;
  const detail = id && html`<${NotePage} key="note" id=${id} query=${query} open=${open} close=${shut} back=${pane.size === 'narrow' ? back : solo ? shut : null} solo=${solo} flipSolo=${pane.size !== 'narrow' && look === 'list' ? () => { settings.set('notes.solo', !solo); redraw((x) => x + 1); } : null} />`;
  if (host() && k === 'memo' && !detail) return html`<${Cols} id="notes" railOpen rail=${rail}>${(side) => html`<${MemoPage} open=${open} end tabs=${!side && html`<${Rail} row items=${items} value=${k} onPick=${pick} label="筆記的分類" />`} />`}</${Cols}>`;
  return html`<${Cols} id="notes" lead=${look === 'list'} solo=${solo} railOpen rail=${rail} detail=${detail}>${(side) => html`<${ListPage} scope=${scope} id=${id} open=${open} add=${add} addMenu=${addMenu} side=${!!detail && !solo && pane.size !== 'narrow'} tabs=${!side && html`<${Rail} row items=${items} value=${k} onPick=${pick} label="筆記的分類" />`} end=${!detail || pane.size === 'narrow'} />`}</${Cols}>`;
}
