// 一筆資料的小頁：從旁邊滑出來，標題、欄位、內文、關聯都在這裡改。要寫長一點再打開整頁。
import { html, useState, useEffect, useRef } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { go } from '../core/router.mjs';
import { kindInfo, iconOf, titleOf } from '../core/registry.mjs';
import { Icon, IconBtn, sheet, menu, pickIcon, Relations, objectMenu, Img } from '../core/ui.mjs';
import { collectionSource, kindSource } from './source.mjs';
import { FieldForm } from './form.mjs';

const loadEditor = () => import('../editor/index.mjs');
function Body({ o, compact }) { const [ed, set] = useState(null), has = o.blocks?.length > 0, [on, setOn] = useState(has); useEffect(() => { if (on) loadEditor().then((m) => set(() => m.BlockEditor)); }, [on]); if (!on) return html`<button type="button" class="vw-form-m" onClick=${() => setOn(true)}><${Icon} n="text" />寫點內文</button>`; return ed ? html`<div class="vw-pk-b"><${ed} blocks=${o.blocks || []} noteId=${o.id} compact=${compact} autoFocus=${!has} placeholder="寫點什麼，打 / 看可以放什麼" onChange=${(blocks, x) => store.update(o.id, { blocks }, { label: x?.label || '編輯內文', merge: x?.merge })} /></div>` : null; }
/** 小頁的內容，要嵌在別的地方也可以。cid 沒給就照物件的種類拿欄位 */
export function Record({ id, close, compact = true, page, body = true }) {
  const o = store.get(id), source = o && (o.kind === 'record' ? collectionSource(o.collectionId, { archived: true }) : kindSource(o.kind, { archived: true })), r = useRef(), [t, set] = useState(null); useEffect(() => { if (o && !o.title && r.current && !matchMedia('(pointer: coarse)').matches) setTimeout(() => r.current?.focus(), 160); }, [id]); useEffect(() => { const el = r.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [t, o?.title]);
  if (!o || o.deletedAt || !source) return html`<p class="vw-none">這一筆不在了，可能剛刪掉。</p>`; const ro = source.readonly || !source.set, can = !ro && !o.locked;
  return html`<div class="vw-pk">${o.cover && html`<div class="vw-pk-c"><${Img} id=${o.cover} alt="" /></div>`}<div class="vw-pk-t"><button type="button" class="vw-pk-i" disabled=${!can} aria-label="換圖示" onClick=${async (e) => { const i = await pickIcon(e.currentTarget, o.icon); if (i !== undefined) store.update(id, { icon: i }, { label: '換圖示' }); }}><${Icon} n=${iconOf(o)} /></button><textarea ref=${r} rows="1" readonly=${!can} value=${t ?? o.title ?? ''} placeholder=${titleOf({ ...o, title: '' })} aria-label="標題" onInput=${(e) => { const v = e.target.value.replace(/\n/g, ' '); set(v); source.set(id, 'title', v, { merge: 'title' + id, label: '改標題' }); }} onBlur=${() => set(null)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.target.blur(); } }} /></div>
    <${FieldForm} source=${source} item=${o} />${body && html`<${Body} o=${o} compact=${compact} />`}<${Relations} id=${id} /></div>`;
}
export function peek(id) {
  const o = store.peek(id); if (!o) return null; const src = o.kind === 'record' ? collectionSource(o.collectionId, { archived: true }) : null, href = `#/database/${o.collectionId}/${id}`;
  return sheet(({ close }) => html`<${Record} id=${id} close=${close} />`, { side: true, size: 'l', title: src?.name || kindInfo(o.kind).name, cls: 'vw-pk-s', actions: ({ close }) => html`${o.kind === 'record' && html`<${IconBtn} n="maximize-2" label="在整頁打開" onClick=${() => { close(); setTimeout(() => go(href), 60); }} />`}<${IconBtn} n="ellipsis" label="更多" onClick=${(e) => { const x = store.peek(id); if (x) menu(e.currentTarget, objectMenu(x, { hide: ['open', 'split', 'tab', 'rename'] }).map((m) => (m?.danger ? { ...m, run: () => { close(); m.run(); } } : m)), { title: titleOf(x) }); }} />` });
}
