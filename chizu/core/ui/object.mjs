// 任何物件都能用的列、標籤、情境選單與關聯。模組列出別種物件時用這些，長相和操作才會一致。
import { html } from '../lib.mjs';
import { store } from '../store.mjs';
import { kindInfo, titleOf, iconOf, routeOf } from '../registry.mjs';
import { usePane, go, openSplit } from '../router.mjs';
import { fmtAgo, fmtRelDay, dateOf, timeOf, hasTime } from '../time.mjs';
import { Icon, IconBtn, Chip } from './base.mjs';
import { menu, toast, prompt, sheet } from './overlay.mjs';
import { pickObject, TagField } from './pickers.mjs';
import { cx, copyText, usePress, isPhone, loadCSS } from './hooks.mjs';

export const whenText = (o) => { const w = kindInfo(o.kind).when?.(o); return w ? fmtRelDay(dateOf(w)) + (hasTime(w) ? ' ' + timeOf(w) : '') : ''; };
export const openObject = (o, how) => { const h = routeOf(o); if (!h) return; if (how === 'split') openSplit(h); else go(h, { tab: how === 'tab' }); };
export function removeObject(o) { store.remove(o.id, { label: `刪除「${titleOf(o)}」` }); toast(`「${titleOf(o)}」已移到垃圾桶`, { undo: true, icon: 'trash' }); }
const TPL = new Set(['note', 'project', 'task', 'event', 'habit', 'folder', 'collection', 'deck', 'journal', 'goal', 'flow', 'space', 'sticky', 'record']);
export const saveTemplate = (o) => { loadCSS(new URL('../../modules/templates/style.css', import.meta.url).href); return import('../../modules/templates/view.mjs').then((m) => m.openSave(store.peek(o.id))); };
// 通用選單。extra 放在最上面；沒有要的項目用 hide 拿掉
export function objectMenu(o, { extra = [], hide = [] } = {}) {
  const x = (id, it) => (hide.includes(id) ? null : it), h = routeOf(o);
  return [...extra, extra.length ? '-' : null,
    h && x('open', { label: '打開', icon: 'arrow-square-out', run: () => openObject(o) }), h && !isPhone.peek() && x('split', { label: '在右邊並排打開', icon: 'square-split-horizontal', run: () => openObject(o, 'split') }), h && x('tab', { label: '在新分頁打開', icon: 'tabs', run: () => openObject(o, 'tab') }), '-',
    x('rename', { label: '改名', icon: 'pencil-simple', run: async () => { const t = await prompt({ title: '改名', value: o.title }); if (t != null) store.update(o.id, { title: t.trim() }, { label: '改名' }); } }),
    x('pin', { label: o.pinned ? '取消釘選' : '釘選', icon: 'push-pin', run: () => store.update(o.id, { pinned: !o.pinned }, { label: '釘選' }) }),
    x('tags', { label: '標籤', icon: 'tag', run: () => sheet(({ close }) => html`<${TagEdit} id=${o.id} />`, { title: '標籤', center: true, size: 's' }) }),
    store.count('space') > 0 && o.kind !== 'space' && x('space', { label: o.spaceId && store.has(o.spaceId) ? '換一間房' : '放進房間', icon: 'door-open', run: () => import('../../modules/spaces/data.mjs').then((m) => m.pickRoom([o.id])) }),
    x('link', { label: '連到其他內容', icon: 'link', run: () => addLink(o.id) }),
    x('copy', { label: '複製連結文字', icon: 'copy', run: async () => { if (await copyText(`[[${titleOf(o)}]]`)) toast('已複製，可以貼進筆記裡'); } }),
    TPL.has(o.kind) && !o.secret && x('template', { label: '存成模板', icon: 'stamp', run: () => saveTemplate(o) }),
    x('dup', { label: '再製一份', icon: 'copy-simple', run: () => { const { id, createdAt, updatedAt, version, ...rest } = structuredClone(o); const n = store.create(o.kind, { ...rest, title: titleOf(o) + '（副本）', pinned: false }, { label: '再製' }); toast('已再製一份', { undo: true }); return n; } }), '-',
    x('archive', { label: o.archived ? '取消封存' : '封存', icon: 'archive', run: () => { store.update(o.id, { archived: !o.archived }, { label: o.archived ? '取消封存' : '封存' }); toast(o.archived ? '已取消封存' : '已封存', { undo: true }); } }),
    x('remove', { label: '移到垃圾桶', icon: 'trash', danger: true, run: () => removeObject(o) })
  ].filter(Boolean).filter((v, i, a) => v !== '-' || (i && a[i - 1] !== '-' && i < a.length - 1));
}
const TagEdit = ({ id }) => { const o = store.get(id); return o && html`<div class="cz-pad"><${TagField} value=${o.tags || []} onChange=${(tags) => store.update(id, { tags }, { label: '修改標籤', merge: 'tag' + id })} /></div>`; };
// 一列：圖示、標題、種類與時間。右鍵或長按開選單
export function ObjRow({ id, o = store.get(id), sub, end, onOpen, showKind = true, class: c }) {
  const pane = usePane(), press = usePress(o && ((at) => menu(at, objectMenu(o), { title: titleOf(o) }))); if (!o || o.deletedAt) return null;
  const k = kindInfo(o.kind), w = whenText(o), h = routeOf(o), s = sub ?? [showKind && k.name, k.sub?.(o) || w || fmtAgo(o.updatedAt)].filter(Boolean).join('・');
  return html`<div class=${cx('cz-row is-tap', c)} data-oid=${o.id} ...${press}><a class="cz-row-main" href=${h || undefined} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (e.altKey && h) return openSplit(h); if (onOpen) onOpen(o); else if (h) pane.go(h); }}><span class="cz-row-ic" style=${o.color ? { '--tc': o.color } : undefined}><${Icon} n=${iconOf(o)} /></span><span class="cz-row-tx"><b>${titleOf(o)}</b>${s && html`<small>${s}</small>`}</span></a>${end && html`<div class="cz-row-end">${end}</div>`}</div>`;
}
export function ObjChip({ id, onRemove }) { const o = store.get(id), pane = usePane(); return o && !o.deletedAt ? html`<${Chip} icon=${iconOf(o)} onClick=${() => routeOf(o) && pane.go(routeOf(o))} onRemove=${onRemove}>${titleOf(o)}</${Chip}>` : null; }

// ---- 關聯 ----
export const RELS = ['相關', '來源', '屬於', '支持', '反對', '延伸', '前置', '參考', '靈感來自'];
export async function addLink(id, rel = '相關') { const t = await pickObject(null, { not: [id], title: '連到哪裡', create: true }); if (!t) return null; store.link(id, t.id, rel); toast(`已連到「${titleOf(t)}」`, { undo: true }); return t; }
// 一個物件的所有關聯（出去的和進來的），可以命名、移除、新增
export function Relations({ id, title = '關聯', kinds: only }) {
  const list = store.linksOf(id).filter((l) => !only || only.includes(store.peek(l.id)?.kind));
  const rename = (l) => { const from = l.dir === 'out' ? id : l.id, to = l.dir === 'out' ? l.id : id, set = (rel) => rel && store.update(from, (d) => { const x = d.links.find((k) => k.to === to && k.rel === l.rel); if (x) x.rel = rel; }, { label: '修改關聯' }); return [...RELS.map((r) => ({ label: r, checked: r === l.rel, run: () => set(r) })), '-', { label: '自己命名', icon: 'pencil-simple', run: async () => set((await prompt({ title: '這兩個是什麼關係', value: l.rel, ok: '好' }))?.trim()) }, { label: '移除關聯', icon: 'link-break', danger: true, run: () => { store.unlink(id, l.id, l.rel); toast('已移除關聯', { undo: true }); } }]; };
  return html`<section class="cz-rel"><header><h4>${title}</h4>${list.length ? html`<small>${list.length}</small>` : null}<span class="sp" /><${IconBtn} n="plus" size="s" label="連到其他內容" onClick=${() => addLink(id)} /></header>${list.length ? html`<div class="cz-list">${list.map((l) => html`<${ObjRow} key=${l.id + l.rel} id=${l.id} end=${html`<button type="button" class="cz-rel-n" onClick=${(e) => menu(e, rename(l), { title: '關聯名稱' })}>${l.dir === 'in' ? '← ' : ''}${l.rel}</button>`} />`)}</div>` : html`<p class="cz-dim">還沒有連到其他內容。</p>`}</section>`;
}
