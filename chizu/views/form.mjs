// 一筆資料的完整樣子：標題、欄位一行一行、關聯、內文。openRecord() 用側邊面板打開（手機是底部面板），<RecordPage/> 是整頁。
import { html, useState, useEffect, useRef } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Area, Img, Relations, addLink, Empty, sheet, menu, toast, pickIcon, pickFiles, openObject } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { titleOf } from '../core/registry.mjs';
import { fmtAgo } from '../core/time.mjs';
import { iconFor, isEmpty, isReadonly } from './fields.mjs';
import { Cell, keepFiles } from './cell.mjs';
import { editField, dropField } from './fieldedit.mjs';

const fresh = (source) => source.again?.() || source;
const QUIET = ['created', 'updated'];
/** 哪些欄位先列出來：資料庫是全部；待辦這種欄位很多的，先列常用的和有填的。 */
function split(source, item, all) {
  const list = source.fields.filter((f) => !f.main && !f.hidden && !(source.kind !== 'record' && QUIET.includes(f.type))); if (all || source.kind === 'record' || !source.show || list.length < 9) return [list, []];
  const first = list.filter((f) => source.show.includes(f.id) || f.id.startsWith('f_') || (!isEmpty(source.get(item, f.id)) && !['steps', 'pinned'].includes(f.id))); return [first, list.filter((f) => !first.includes(f))];
}
export function FieldForm({ source: given, item, full, readonly, children }) {
  const source = fresh(given), o = store.get(item.id), [all, setAll] = useState(false); if (!o || o.deletedAt) return html`<${Empty} small icon="trash" title="這一筆已經刪除了" action=${o && html`<${Btn} onClick=${() => store.restore(o.id)}>救回來</${Btn}>`} />`;
  const ro = readonly || source.readonly, links = store.linksOf(o.id).length, [first, rest] = split(source, o, all), set = (f, v) => { try { source.set([o.id], f.id, v); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  const name = html`<div class="vw-fh">${o.icon && html`<button type="button" class="vw-fh-i" aria-label="換圖示" disabled=${ro} onClick=${(e) => changeIcon(o, e.currentTarget)}><${Icon} n=${o.icon} /></button>`}<${TitleInput} o=${o} ro=${ro} placeholder=${source.kind === 'record' ? '未命名' : source.fields[0].name} /></div>`;
  const fields = html`<div class="vw-ff" role="list">${first.map((f) => html`<${FormRow} key=${f.id} f=${f} o=${o} source=${source} ro=${ro} set=${set} />`)}
    ${(rest.length > 0 || !ro) && html`<div class="vw-ff-a">${!ro && source.addField && html`<${Btn} kind="plain" size="s" icon="plus" onClick=${() => editField(source, null)}>加欄位</${Btn}>`}${rest.length > 0 && html`<${Btn} kind="plain" size="s" icon="caret-down" onClick=${() => setAll(true)}>更多欄位</${Btn}>`}${!ro && !links && html`<${Btn} kind="plain" size="s" icon="link" onClick=${() => addLink(o.id)}>連到其他內容</${Btn}>`}</div>`}</div>`;
  const body = (source.kind === 'record' || Array.isArray(o.blocks)) && html`<${Body} o=${o} ro=${ro} />`, meta = html`<p class="vw-stamp">建立於 ${fmtAgo(o.createdAt)}${o.updatedAt !== o.createdAt ? `，${fmtAgo(o.updatedAt)}改過` : ''}</p>`;
  return html`<div class=${cx('vw-form', full && 'is-full')}>${o.cover && html`<${Cover} o=${o} ro=${ro} />`}${name}${fields}${children}${links > 0 && html`<${Relations} id=${o.id} />`}${body}${meta}</div>`;
}
function FormRow({ f, o, source, ro, set }) {
  const own = !ro && source.editable?.(f), v = source.get(o, f.id), lack = f.required && isEmpty(v), more = (e) => menu(e.currentTarget, [{ label: '欄位設定與型別', icon: 'sliders-horizontal', run: () => editField(source, f.id) }, { label: '刪除欄位', icon: 'trash', danger: true, run: () => dropField(source, f) }], { title: f.name, width: 200 }), label = html`<${Icon} n=${iconFor(f)} /><span>${f.name}</span>`;
  return html`<div class=${cx('vw-fr', 'k-' + f.type, lack && 'is-lack')} role="listitem">${own ? html`<button type="button" class="vw-fl" title=${f.desc || f.name} onClick=${more}>${label}</button>` : html`<span class="vw-fl" title=${f.desc || f.name}>${label}</span>`}<${Cell} field=${f} value=${v} item=${o} source=${source} onChange=${ro || isReadonly(f) ? undefined : (x) => set(f, x)} placeholder=${lack ? '必填' : '空白'} /></div>`;
}
function TitleInput({ o, ro, placeholder }) {
  const [t, set] = useState(o.title || ''), ref = useRef(), typing = useRef(false); useEffect(() => { if (!typing.current) set(o.title || ''); }, [o.title]);
  if (ro) return html`<h1 class="vw-title">${titleOf(o)}</h1>`;
  return html`<${Area} class="vw-title" areaRef=${ref} rows=${1} max=${400} value=${t} placeholder=${placeholder} aria-label="標題" auto=${!o.title} onInput=${(x) => { const s = x.replace(/\n/g, ' '); typing.current = true; set(s); store.update(o.id, { title: s }, { label: '改名', merge: 'title' + o.id }); }} onBlur=${() => { typing.current = false; }} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.target.blur(); } }} />`;
}
const Cover = ({ o, ro }) => html`<div class="vw-cover"><${Img} id=${o.cover} />${!ro && html`<${IconBtn} n="x" label="拿掉封面" kind="glass" onClick=${() => store.update(o.id, { cover: null }, { label: '拿掉封面' })} />`}</div>`;
export async function pickCover(o) { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; const [made] = await keepFiles([f]); if (made) store.update(o.id, { cover: made.blobId }, { label: '換封面' }); }

// 內文用區塊編輯器；載入前先佔位
let Editor = null;
function Body({ o, ro }) {
  const [E, set] = useState(() => Editor), [failed, fail] = useState(false); useEffect(() => { if (!E) import('../editor/index.mjs').then((m) => { Editor = m.BlockEditor; set(() => Editor); }).catch(() => fail(true)); }, []);
  if (ro && !o.blocks?.length) return null; if (failed) return html`<${Area} class="vw-body" value=${(o.blocks || []).map((b) => b.text || '').join('\n')} rows=${4} max=${900} placeholder="寫點什麼" onInput=${(t) => store.update(o.id, { blocks: t.split('\n').map((text, i) => ({ id: o.blocks?.[i]?.id || 'b' + i, type: 'paragraph', text })) }, { label: '編輯內文', merge: 'body' + o.id })} />`;
  return html`<div class="vw-body">${E && html`<${E} blocks=${o.blocks || []} readOnly=${ro} noteId=${o.id} placeholder="寫點什麼" onChange=${(blocks, { merge, label } = {}) => store.update(o.id, { blocks }, { label: label || '編輯內文', merge: merge ? 'body' + o.id + merge : undefined })} />`}</div>`;
}

/** 側邊面板打開一筆（手機是底部面板） */
export function openRecord(source, item, opts = {}) {
  return sheet(({ close }) => html`<${FieldForm} source=${source} item=${item} ...${opts} close=${close} />`, { title: source.name, side: true, size: 'l', cls: 'vw-sheet', actions: ({ close }) => html`<${IconBtn} n="arrows-out" label="打開完整的一頁" onClick=${() => { close(); setTimeout(() => openObject(store.peek(item.id) || item), 60); }} /><${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, recordMenu(source, store.peek(item.id) || item, { after: close }))} />` });
}
const changeIcon = async (o, at) => { const icon = await pickIcon(at, o.icon); if (icon !== undefined) store.update(o.id, { icon }, { label: '換圖示' }); };
export function recordMenu(source, o, { after } = {}) {
  const s = fresh(source), base = s.menu(o).filter((x) => x?.label !== '在旁邊打開' || !after);
  return [!s.readonly && { label: o.cover ? '換封面' : '加封面', icon: 'image', run: () => pickCover(o) }, !s.readonly && { label: o.icon ? '換圖示' : '加圖示', icon: 'smile', run: () => changeIcon(o) }, s.duplicate && !s.readonly && { label: '複製一筆', icon: 'copy-simple', run: () => { s.duplicate([o.id]); toast('已複製一筆', { undo: true }); } }, ...base.map((x) => (x && x.danger && after ? { ...x, run: () => { after(); x.run(); } } : x))].filter(Boolean);
}
