// 書架：接著讀的那一本放最上面，其他照封面排。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { has } from '../../core/find.mjs';
import { usePane, go } from '../../core/router.mjs';
import { fmtAgo, fmtDate, fmtDuration } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Img, Seg, Search, Empty, Field, Input, Area, Select, TagField, Note, List, Row, menu, sheet, toast, alertBox, pickFiles, pickObject, download, usePress, useFileDrop, useMore, cx, loadCSS } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { shelfBooks, shelfNames, bookOf, bookFor, addBooks, removeBook, percent, marksOf, minutesFor, lookPdf, ACCEPT, FORMATS, STATUS } from './data.mjs';
import { spanText } from './logic.mjs';
import { oops } from './select.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const hashOf = (b) => (b.format === 'pdf' ? '#/pdf/' : '#/reader/') + b.id;
const TINTS = ['cocoa', 'matcha', 'sea', 'strawberry', 'taro', 'caramel'], tintOf = (b) => TINTS[[...String(b.title || b.id)].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7) % TINTS.length];
/** 沒有封面的書，用書名排一張 */
export const Cover = ({ b, class: c }) => html`<span class=${cx('bk-c', !b.poster && 't-' + tintOf(b), c)}>${b.poster ? html`<${Img} id=${b.poster} alt="" />` : html`<b>${titleOf(b)}</b><i>${b.author || FORMATS[b.format] || ''}</i>`}</span>`;

export async function addFiles(files, shelf = '') {
  if (!files.length) return []; const tell = files.length > 1 || files[0].size > 2e6 ? toast('正在加進書架', { icon: 'book-open', ms: 60000 }) : null, r = await addBooks(files, { shelf }); tell?.(); const all = [...r.ids, ...r.same];
  if (r.failed.length) alertBox({ title: r.failed.length === files.length ? '沒有加進去' : `有 ${r.failed.length} 個檔案沒有加進去`, text: r.failed.map((f) => `${f.name}：${f.why}`).join('\n') });
  else if (r.ids.length > 1) toast(`加好 ${r.ids.length} 本`, { icon: 'check', undo: true }); else if (r.ids.length) toast(`《${titleOf(store.peek(r.ids[0]))}》放上書架了`, { icon: 'check', undo: true, action: { label: '現在讀', run: () => go(hashOf(store.peek(r.ids[0]))) } }); else if (r.same.length) toast('這本已經在書架上了', { action: { label: '打開', run: () => go(hashOf(store.peek(r.same[0]))) } });
  return all;
}
const pick = async (shelf) => addFiles(await pickFiles({ accept: ACCEPT, multiple: true }), shelf);
/** 讀一篇筆記或存下來的網頁 */
async function other(anchor) { const { readable } = await import('./data.mjs'), kinds = [...new Set(['note', ...store.everything().filter(readable).map((o) => o.kind)])]; const o = await pickObject(anchor, { kinds, title: '讀哪一篇' }); if (o) go('#/reader/' + bookFor(o.id || o).id); }

export default function Shelf({ tabs }) {
  const pane = usePane(), all = shelfBooks(), sort = settings.get('reader.sort', 'read'), [want, setWant] = useState('all'), [q, setQ] = useState(''), [open, setOpen] = useState(false), root = useRef(), names = shelfNames(), f = want.startsWith('s:') && !names.includes(want.slice(2)) ? 'all' : want;
  useFileDrop(root, (d) => d.files.length && addFiles(d.files).catch(oops));
  const now = [...all].filter((b) => b.readAt && b.status !== 'done').sort((a, b) => (a.readAt < b.readAt ? 1 : -1))[0], byName = (a, b) => titleOf(a).localeCompare(titleOf(b), 'zh-Hant', { numeric: true }), order = { read: (a, b) => ((b.readAt || b.createdAt || '') > (a.readAt || a.createdAt || '') ? 1 : -1), add: (a, b) => (b.createdAt > a.createdAt ? 1 : -1), name: byName, author: (a, b) => String(a.author || '\uffff').localeCompare(String(b.author || '\uffff'), 'zh-Hant') || byName(a, b) }[sort] || byName;
  const list = all.filter((b) => (f === 'all' || (f.startsWith('s:') ? b.shelf === f.slice(2) : (b.status || 'want') === f)) && has([titleOf(b), b.author, b.shelf, ...(b.tags || [])], q)).sort(order), [n, mark] = useMore(list.length, 48);
  const count = (s) => all.filter((b) => (b.status || 'want') === s).length, tabsOf = [{ v: 'all', label: '全部' }, ...['reading', 'want', 'done'].filter(count).map((v) => ({ v, label: STATUS[v] })), ...names.map((x) => ({ v: 's:' + x, label: x }))];
  const more = (e) => menu(e, [{ label: '讀一篇筆記或網頁', icon: 'notebook-text', run: () => other(e.currentTarget || { x: innerWidth - 40, y: 80 }).catch(oops) }, { label: '閱讀燈', icon: 'lamp', run: () => go('#/lamp') }, '-', ...[['read', '最近讀的在前'], ['add', '最近加的在前'], ['name', '照書名'], ['author', '照作者']].map(([v, label]) => ({ label, checked: sort === v, run: () => settings.set('reader.sort', v) }))]);
  const actions = html`${all.length > 11 && html`<${IconBtn} n="search" label="找書" on=${open} onClick=${() => { setOpen(!open); setQ(''); }} />`}<${IconBtn} n="ellipsis" label="更多" onClick=${more} />${all.length > 0 && html`<${Btn} icon="plus" kind=${now ? 'soft' : 'primary'} size="s" onClick=${() => pick(f.startsWith('s:') ? f.slice(2) : '').catch(oops)}>加書</${Btn}>`}`;
  return html`<${Page} title="閱讀" actions=${actions} tabs=${tabs}><div class="bk" ref=${root}>
    ${!all.length ? html`<${Empty} art=${html`<${Chizu} state="read" size=${132} label="" />`} title="書架還是空的" text="EPUB、TXT、PDF、Markdown 和網頁檔都能讀，檔案只留在這台裝置。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => pick().catch(oops)}>加第一本書</${Btn}>`} />` : html`
    ${now && !q && f === 'all' && html`<section class="bk-now"><a href=${hashOf(now)} tabindex="-1" aria-hidden="true"><${Cover} b=${now} /></a><div><small>${fmtAgo(now.readAt)}</small><h2>${titleOf(now)}</h2>${now.author && html`<p>${now.author}</p>`}<${Bar} b=${now} /><${Btn} kind="primary" onClick=${() => pane.go(hashOf(now))}>繼續讀</${Btn}></div></section>`}
    ${open && html`<div class="bk-q"><${Search} value=${q} onInput=${setQ} placeholder="書名、作者、分類" /></div>`}
    ${tabsOf.length > 2 && html`<div class="bk-f"><${Seg} size="s" label="分類" value=${f} onChange=${setWant} options=${tabsOf} /></div>`}
    ${list.length ? html`<div class="bk-g">${list.slice(0, n).map((b) => html`<${Book} key=${b.id} b=${b} />`)}</div>${mark}` : html`<${Empty} small icon="book-open" title=${q ? `沒有找到「${q}」` : '這裡還沒有書'} />`}`}</div></${Page}>`;
}
const Bar = ({ b }) => { const p = percent(b), rest = b.chars ? minutesFor(b, b.chars * (1 - (b.pct || 0))) : 0; return html`<div class="bk-p" role="img" aria-label=${`讀到 ${p}%`}><i style=${{ '--p': p + '%' }} /><span>${p}%</span>${rest > 1 && p < 100 && html`<span>還要${spanText(rest)}</span>`}</div>`; };
function Book({ b }) {
  const p = percent(b), open = (e) => bookMenu(e, b), press = usePress(open, () => go(hashOf(b)));
  return html`<article class="bk-i"><a href=${hashOf(b)} ...${press}><${Cover} b=${b} /></a><div><a href=${hashOf(b)} class="bk-t">${titleOf(b)}</a><div class="bk-m"><span>${b.status === 'done' ? '讀完' : p > 0 ? p + '%' : '還沒開始'}</span><${IconBtn} n="ellipsis" size="s" label=${`《${titleOf(b)}》的選項`} onClick=${open} /></div></div></article>`;
}
export function bookMenu(e, b) {
  const set = (patch, label) => store.update(b.id, patch, { label });
  menu(e, [{ label: '書的資料', icon: 'info', run: () => openBook(b.id) }, { label: '分類', icon: 'folder', sub: [...shelfNames().map((s) => ({ label: s, checked: b.shelf === s, run: () => set({ shelf: b.shelf === s ? '' : s }, '換分類') })), { label: '新的分類', icon: 'plus', run: async () => { const { prompt } = await import('../../core/ui.mjs'), v = await prompt({ title: '分類叫什麼', placeholder: '小說、工作、還沒看的' }); if (v?.trim()) set({ shelf: v.trim() }, '換分類'); } }] }, ...Object.entries(STATUS).filter(([k]) => k !== (b.status || 'want')).map(([k, label]) => ({ label: '改成「' + label + '」', icon: { want: 'bookmark', reading: 'book-open', done: 'circle-check' }[k], run: () => set({ status: k, ...(k === 'done' && { finishedAt: new Date().toLocaleDateString('sv') }) }, '換狀態') })), { label: '閱讀實驗室', icon: 'flask-conical', run: () => go('#/reader/lab/' + b.id) }, '-', { label: '從書架拿掉', icon: 'trash-2', danger: true, run: () => { removeBook(b); toast('放進垃圾桶了', { undo: true }); } }], { title: titleOf(b) });
}
export const openBook = (id) => sheet(({ close }) => html`<${BookForm} id=${id} close=${close} />`, { title: '書的資料', size: 'm', side: true });
function BookForm({ id, close }) {
  const b = bookOf(id), up = (patch, label = '改書的資料') => store.update(id, patch, { label, merge: 'book:' + id + Object.keys(patch)[0] }); if (!b) return null; const names = shelfNames(), seconds = b.seconds || 0, marks = marksOf(id).length;
  const cover = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (f) up({ poster: await blobs.put(f, { name: f.name }) }, '換封面'); };
  const save = async () => { const x = await blobs.get(b.blobId); x ? download(x.blob, b.fileName || x.name) : oops(new Error('原本的檔案不在這台裝置上。')); };
  const again = async () => { try { if (b.format === 'pdf') { const p = await lookPdf(await blobs.blob(b.blobId)); up({ pages: p.pages || b.pages, ...(p.cover && { poster: await blobs.put(p.cover, { name: '封面.jpg' }) }) }); } else { const { buildPack, keepPack } = await import('./data.mjs'), p = await buildPack(await blobs.blob(b.blobId), b.format, b.fileName); await keepPack(id, p); up({ chars: p.chapters.reduce((n, c) => n + c.len, 0) }); } toast('重新整理好了', { icon: 'check' }); } catch (e) { oops(e); } };
  return html`<div class="bk-form"><div class="bk-form-h"><button type="button" aria-label="換封面" onClick=${cover}><${Cover} b=${b} /><${Icon} n="camera" /></button><div><${Field} label="書名"><${Input} value=${b.title} onInput=${(title) => up({ title })} maxlength=${200} /></${Field}><${Field} label="作者"><${Input} value=${b.author || ''} onInput=${(author) => up({ author })} maxlength=${120} /></${Field}></div></div>
    <${Field} label="狀態"><${Seg} block value=${b.status || 'want'} onChange=${(status) => up({ status })} options=${Object.entries(STATUS).map(([v, label]) => ({ v, label }))} label="狀態" /></${Field}>
    <${Field} label="分類"><${Input} value=${b.shelf || ''} onInput=${(shelf) => up({ shelf })} list="bk-names" placeholder="小說、工作、還沒看的" maxlength=${40} /><datalist id="bk-names">${names.map((n) => html`<option key=${n} value=${n} />`)}</datalist></${Field}>
    <${Field} label="標籤"><${TagField} value=${b.tags || []} onChange=${(tags) => up({ tags })} /></${Field}>
    <${Field} label="一句心得"><${Area} rows=${2} auto value=${b.review || ''} onInput=${(review) => up({ review })} placeholder="讀完再寫也可以" /></${Field}>
    <${List}><${Row} title="格式" meta=${[FORMATS[b.format], b.pages ? b.pages + ' 頁' : b.chars ? (b.chars > 9999 ? Math.round(b.chars / 1000) / 10 + ' 萬字' : b.chars + ' 字') : ''].filter(Boolean).join('・')} /><${Row} title="讀了多久" meta=${seconds >= 60 ? fmtDuration(seconds / 60) : '還沒開始'} />${marks > 0 && html`<${Row} title="畫線與書籤" meta=${marks + ' 處'} />`}${b.finishedAt && html`<${Row} title="讀完的日子" meta=${fmtDate(b.finishedAt, { week: false })} />`}</${List}>
    <div class="bk-form-f">${b.blobId && html`<${Btn} size="s" icon="download" onClick=${() => save().catch(oops)}>下載原檔</${Btn}><${Btn} size="s" icon="refresh-cw" onClick=${again}>重新整理章節</${Btn}>`}<${Btn} size="s" kind="danger" icon="trash-2" onClick=${() => { close(); removeBook(b); toast('放進垃圾桶了', { undo: true }); go('#/reader'); }}>刪掉</${Btn}></div></div>`;
}
