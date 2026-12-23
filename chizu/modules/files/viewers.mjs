// 每一種檔案怎麼看。元件都吃 { blob, r }；讀不了就說明原因和下一步。
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Btn, IconBtn, Icon, Seg, Search, Input, Skeleton, Spinner, Md, Note, Row, List, lightbox, download, toast, sheet, useAsync, useSize, usePress, menu, cx } from '../../core/ui.mjs';
import { has } from '../../core/find.mjs';
import { typeOf, viewFor, extFor, splitName, sizeText } from './types.mjs';
import { Cannot, InfoView } from './cannot.mjs';

export const tempRow = (f) => { const type = typeOf(f.name, f.type); return { id: 'temp:' + f.name + f.size, temp: true, blob: f, name: f.name, title: f.name, base: splitName(f.name)[0], ext: extFor(f.name, f.type), type, mime: f.type, size: f.size, at: f.lastModified ? new Date(f.lastModified).toISOString() : '', owners: [], tags: [], boxes: [], note: '' }; };
export function useURL(blob) { const u = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]); useEffect(() => () => { if (u) URL.revokeObjectURL(u); }, [u]); return u; }
const Wait = () => html`<div class="fx-wait"><${Spinner} /></div>`;
const Load = ({ q, title, icon = 'file', children }) => { const [data, error] = q; return error ? html`<${Cannot} icon=${icon} title=${title || '打不開這個檔案'} text=${/[\u4e00-\u9fff]/.test(error.message) ? error.message : '檔案可能壞了，或不是這種格式。'} />` : data ? children(data) : html`<${Wait} />`; };

// ── 圖片 ──
const NOPE = { heic: ['這個瀏覽器打不開 HEIC', 'iPhone、iPad、Mac 的 Safari 打得開。想到處都能看，在相機設定選「最相容」再拍，或用電腦轉成 JPEG。'], tif: ['這個瀏覽器打不開 TIFF', '用電腦轉成 PNG 或 JPEG 就能看。'] }; NOPE.heif = NOPE.heic; NOPE.tiff = NOPE.tif;
function ImageView({ blob, r }) {
  const url = useURL(blob), [bad, setBad] = useState(false); if (bad) { const [title, text] = NOPE[r.ext] || ['這張圖打不開', '檔案可能壞了，或副檔名和內容對不上。']; return html`<${Cannot} icon="image-off" title=${title} text=${text} />`; }
  return html`<button type="button" class=${cx('fx-img', /^(png|webp|svg|gif|avif|ico)$/.test(r.ext) && 'is-alpha')} aria-label=${`放大看 ${r.name}`} onClick=${() => lightbox([{ url, caption: r.name }])}><img src=${url} alt=${r.note || r.name} onError=${() => setBad(true)} /></button>`;
}
// ── 影音 ──
function AvView({ blob, r }) {
  const url = useURL(blob), [bad, setBad] = useState(false), audio = r.type === 'audio'; if (bad) return html`<${Cannot} icon=${audio ? 'audio-lines' : 'video-off'} title=${`這個瀏覽器播不了${r.ext ? ' ' + r.ext.toUpperCase() : '這個檔案'}`} text="可以存出去用別的播放程式開，或轉成 MP4、MP3 再放進來。" />`;
  return audio ? html`<div class="fx-au"><${Icon} n="audio-lines" size=${40} /><audio controls preload="metadata" src=${url} onError=${() => setBad(true)} /></div>` : html`<video class="fx-vd" controls playsinline preload="metadata" src=${url} onError=${() => setBad(true)} />`;
}
// ── PDF ──
function PdfPage({ doc, n, width, ratio, onSee }) {
  const box = useRef(), cv = useRef(), [k, setK] = useState(ratio), [near, setNear] = useState(false);
  useEffect(() => { const io = new IntersectionObserver((e) => setNear(e[e.length - 1].isIntersecting), { rootMargin: '900px' }), mid = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) onSee(n); }, { threshold: 0.4 }); io.observe(box.current); mid.observe(box.current); return () => { io.disconnect(); mid.disconnect(); }; }, []);
  useEffect(() => { if (!near || !width) return undefined; let job, live = true; import('./pdf.mjs').then((m) => live && m.paint(doc, n, cv.current, width)).then((j) => { job = j; if (j && live) setK(j.ratio); }).catch(() => {}); return () => { live = false; job?.stop(); if (cv.current) cv.current.width = cv.current.height = 0; }; }, [near, width, doc]);
  return html`<div class="fx-pg" ref=${box} style=${{ width: width + 'px', height: Math.round(width * k) + 'px' }}>${near && html`<canvas ref=${cv} aria-label=${`第 ${n} 頁`} role="img" />`}</div>`;
}
function PdfView({ blob, r }) {
  const wrap = useRef(), dim = useSize(wrap), [got, setGot] = useState(null), [err, setErr] = useState(null), [pw, setPw] = useState(''), [use, setUse] = useState(), [at, setAt] = useState(1), [zoom, setZoom] = useState(1);
  useEffect(() => { let live = true, open; setErr(null); import('./pdf.mjs').then(async (m) => { open = await m.openPdf(blob, { password: use }); if (!live) return open.close(); const p = await open.doc.getPage(1), v = p.getViewport({ scale: 1 }); return setGot({ ...open, ratio: v.height / v.width }); }).catch((e) => live && setErr(e)); return () => { live = false; open?.close(); setGot(null); }; }, [blob, use]);
  if (err?.code === 'password' || err?.code === 'wrong') return html`<${Cannot} icon="lock" title=${err.message}><form class="fx-pw" onSubmit=${(e) => { e.preventDefault(); setUse(pw); }}><${Input} type="password" value=${pw} onInput=${setPw} placeholder="打開用的密碼" aria-label="PDF 密碼" auto autocomplete="off" /><${Btn} type="submit" disabled=${!pw}>打開</${Btn}></form></${Cannot}>`;
  if (err) return html`<${Cannot} icon="file-text" title="打不開這份 PDF" text=${err.message} />`;
  const width = Math.round(Math.min((dim?.w || 0) - 24, 1100) * zoom);
  return html`<div class="fx-pdf" ref=${wrap} tabindex="0" aria-label=${`PDF ${r.name}`}>${got && width > 40 ? Array.from({ length: got.pages }, (_, i) => html`<${PdfPage} key=${i} doc=${got.doc} n=${i + 1} width=${width} ratio=${got.ratio} onSee=${setAt} />`) : html`<${Wait} />`}
    ${got && html`<div class="fx-bar"><span>${at} / ${got.pages}</span><${IconBtn} n="zoom-out" size="s" label="縮小" disabled=${zoom <= 0.6} onClick=${() => setZoom((z) => Math.max(0.6, z - 0.2))} /><${IconBtn} n="zoom-in" size="s" label="放大" disabled=${zoom >= 3} onClick=${() => setZoom((z) => Math.min(3, z + 0.2))} /></div>`}</div>`;
}
// ── 文字、程式碼、Markdown ──
const HEAD = 400000;
const Cut = ({ blob }) => (blob.size > HEAD ? html`<p class="fx-cut">檔案有 ${sizeText(blob.size)}，這裡先顯示前面 ${sizeText(HEAD)}。</p>` : null);
function TextView({ blob, r }) {
  const [wrap, setWrap] = useState(r.type !== 'code'), q = useAsync(async () => { const { plainText } = await import('./read-text.mjs'), { highlight, linesHtml } = await import('../../editor/blocks/tokens.mjs'); let t = await plainText(blob, HEAD); if (r.ext === 'json' && t.length < 200000) try { t = JSON.stringify(JSON.parse(t), null, 2); } catch { /* 不是完整的 JSON 就照原樣 */ } return { html: linesHtml(highlight(t, r.type === 'code' ? r.ext : '')), empty: !t.trim(), code: r.type === 'code' }; }, [blob]);
  return html`<${Load} q=${q}>${(d) => (d.empty ? html`<${Cannot} icon="file-text" title="這是一個空的檔案" />` : html`<div class="fx-txt"><pre class=${cx('fx-pre', wrap && 'is-wrap', d.code && 'is-code')} dangerouslySetInnerHTML=${{ __html: d.html }} /><${Cut} blob=${blob} />${d.code && html`<${IconBtn} n="text-wrap" size="s" label="自動換行" on=${wrap} onClick=${() => setWrap(!wrap)} class="fx-wrap" />`}</div>`)}</${Load}>`;
}
function MdView({ blob }) { const q = useAsync(async () => ({ text: (await (await import('./read-text.mjs')).plainText(blob, HEAD)).replace(/^---\n[\s\S]*?\n---\n/, '') }), [blob]); return html`<${Load} q=${q}>${(d) => html`<div class="fx-paper"><${Md} text=${d.text} /><${Cut} blob=${blob} /></div>`}</${Load}>`; }
// ── 表格 ──
function TableView({ blob, r }) {
  const q = useAsync(() => import('./read-text.mjs').then((m) => m.sheetsOf(blob, r.ext)), [blob]), [at, setAt] = useState(0), [max, setMax] = useState(200);
  return html`<${Load} q=${q} icon="file-spreadsheet">${(book) => {
    const s = book.sheets[at] || book.sheets[0], u = s?.used || { rows: 0, cols: 0 }, rows = Math.min(u.rows, max), cols = Math.min(u.cols, 60); if (!u.rows) return html`<${Cannot} icon="file-spreadsheet" title="這張表是空的" />`;
    return html`<div class="fx-tb">${book.sheets.length > 1 && html`<div class="fx-tb-s"><${Seg} size="s" label="工作表" value=${at} onChange=${(v) => { setAt(v); setMax(200); }} options=${book.sheets.map((x, i) => ({ v: i, label: x.name }))} /></div>`}<div class="fx-tb-x"><table><tbody>${Array.from({ length: rows }, (_, y) => html`<tr key=${y}><th>${y + 1}</th>${Array.from({ length: cols }, (_, x) => { const v = s.typed(y, x); return html`<td key=${x} class=${typeof v === 'number' ? 'is-n' : ''}>${s.textAt(y, x)}</td>`; })}</tr>`)}</tbody></table></div>
      ${(u.rows > rows || u.cols > cols) && html`<p class="fx-cut">共 ${u.rows.toLocaleString()} 列、${u.cols} 欄，先顯示 ${rows} 列。${u.rows > rows && html`<${Btn} size="s" kind="plain" onClick=${() => setMax(max + 500)}>再多看一些</${Btn}>`}</p>`}</div>`;
  }}</${Load}>`;
}
// ── Word、簡報 ──
function DocxView({ blob }) {
  const urls = useRef([]); useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const q = useAsync(async () => {
    const [{ docxToBlocks }, { BlockView }] = await Promise.all([import('../../fmt/docx.mjs'), import('../../editor/index.mjs')]), d = docxToBlocks(new Uint8Array(await blob.arrayBuffer())), at = new Map(d.images.map((x) => { const u = URL.createObjectURL(new Blob([x.bytes], { type: x.mime })); urls.current.push(u); return [x.id, u]; }));
    const fix = (b) => ({ ...b, ...(at.has(b.blobId) && { blobId: undefined, url: at.get(b.blobId) }), ...(Array.isArray(b.images) && { images: b.images.map(fix) }) }); return { View: BlockView, title: d.title, blocks: d.blocks.map(fix) };
  }, [blob]);
  return html`<${Load} q=${q} icon="file-text">${(d) => html`<div class="fx-paper">${d.title && html`<h1>${d.title}</h1>`}<${d.View} blocks=${d.blocks} /></div>`}</${Load}>`;
}
function SlidesView({ blob }) { const q = useAsync(() => import('./read-text.mjs').then((m) => m.slidesOf(blob)), [blob]); return html`<${Load} q=${q} icon="presentation">${(list) => html`<div class="fx-sl"><p class="fx-cut">這裡看得到每一頁的文字。版面和圖片請用簡報軟體打開。</p>${list.map((lines, i) => html`<section key=${i}><i>${i + 1}</i><div>${lines.length ? lines.map((t, k) => html`<p key=${k} class=${k === 0 ? 'is-h' : ''}>${t}</p>`) : html`<p class="is-e">這一頁沒有文字</p>`}</div></section>`)}</div>`}</${Load}>`; }
// ── 壓縮檔 ──
function ZipView({ blob, r }) {
  const q = useAsync(async () => { const { openZip } = await import('./zipread.mjs'); return (await openZip(blob)).filter((e) => !e.dir && !/(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$)/.test(e.name)); }, [blob]), [find, setFind] = useState(''), [n, setN] = useState(100), [busy, setBusy] = useState('');
  const take = async (e) => { setBusy(e.name); try { return await (await import('./zipread.mjs')).takeOut(blob, e); } catch (x) { toast(x.message, { tone: 'bad' }); return null; } finally { setBusy(''); } };
  const look = async (e) => { const f = await take(e); if (f) openTemp(f); }, keep = async (e) => { const f = await take(e); if (f) (await import('./acts.mjs')).addAndTell([f]); }, save = async (e) => { const f = await take(e); if (f) download(f, f.name); };
  const unpack = async (list) => (await import('./acts.mjs')).unpack(blob, list, splitName(r.name)[0]);
  return html`<${Load} q=${q} icon="file-archive">${(all) => {
    const k = find.trim(), list = k ? all.filter((e) => has([e.name], k)) : all, big = all.reduce((s, e) => s + e.size, 0); if (!all.length) return html`<${Cannot} icon="file-archive" title="這個壓縮檔是空的" />`;
    return html`<div class="fx-zip"><div class="fx-zip-h"><p class="fx-cut">${all.length} 個檔案，解開後 ${sizeText(big)}</p><${Btn} size="s" icon="folder-open" onClick=${() => unpack(list)}>${k ? `解開這 ${list.length} 個` : '全部解開'}</${Btn}></div>${all.length > 12 && html`<${Search} value=${find} onInput=${setFind} placeholder="找裡面的檔案" />`}<${List}>${list.slice(0, n).map((e) => { const parts = e.name.split('/'), name = parts.pop(), t = tempRow({ name, size: e.size, type: '' }); return html`<${Row} key=${e.name} icon=${iconOf(t)} title=${name} sub=${parts.join(' / ')} meta=${busy === e.name ? '取出中' : sizeText(e.size)} onClick=${() => look(e)} end=${html`<${IconBtn} n="dots-three" size="s" label=${`「${name}」的更多選項`} onClick=${(ev) => menu(ev.currentTarget, [{ label: '看看', icon: 'eye', run: () => look(e) }, { label: '收進檔案櫃', icon: 'folder-plus', run: () => keep(e) }, { label: '存到這台裝置', icon: 'download', run: () => save(e) }], { title: name })} />`} />`; })}</${List}>
      ${list.length > n && html`<${Btn} kind="plain" onClick=${() => setN(n + 300)}>再列 ${Math.min(300, list.length - n)} 個</${Btn}>`}${!list.length && html`<p class="fx-cut">沒有符合的檔案</p>`}</div>`;
  }}</${Load}>`;
}
const iconOf = (r) => ({ image: 'image', design: 'layers', video: 'clapperboard', audio: 'audio-lines', sheet: 'file-spreadsheet', slide: 'presentation', book: 'book-open', code: 'file-code', archive: 'file-archive', model: 'box', font: 'type', other: 'file' }[r.type] || 'file-text');
// ── 電子書 ──
function EpubView({ blob }) {
  const q = useAsync(async () => { const { readEpub } = await import('../../fmt/epub.mjs'), b = await readEpub(new Uint8Array(await blob.arrayBuffer())), c = b.images.find((x) => x.id === b.meta.cover); return { ...b, coverBlob: c ? new Blob([c.bytes], { type: c.mime }) : null }; }, [blob]);
  return html`<${Load} q=${q} icon="book-open">${(b) => html`<${Epub} b=${b} />`}</${Load}>`;
}
function Epub({ b }) {
  const cover = useURL(b.coverBlob), [n, setN] = useState(null), ch = n === null ? null : b.chapters[n];
  if (ch) return html`<div class="fx-paper"><div class="fx-ep-n"><${Btn} size="s" kind="plain" icon="list" onClick=${() => setN(null)}>目錄</${Btn}><span class="sp" /><${IconBtn} n="caret-left" size="s" label="上一章" disabled=${n === 0} onClick=${() => setN(n - 1)} /><${IconBtn} n="caret-right" size="s" label="下一章" disabled=${n >= b.chapters.length - 1} onClick=${() => setN(n + 1)} /></div><h1>${ch.title}</h1>${ch.text.split(/\n+/).filter((t) => t.trim()).map((t, i) => html`<p key=${i}>${t}</p>`)}</div>`;
  return html`<div class="fx-ep"><header>${cover && html`<img src=${cover} alt="封面" />`}<div><h2>${b.meta.title || '沒有書名'}</h2><p>${[b.meta.authors?.join('、') || b.meta.author, b.meta.publisher].filter(Boolean).join('・')}</p><p>${b.chapters.length} 章</p></div></header><${List}>${b.chapters.slice(0, 300).map((c, i) => html`<${Row} key=${c.id} title=${c.title || `第 ${i + 1} 章`} onClick=${() => setN(i)} />`)}</${List}></div>`;
}
// ── PSD ──
function PsdView({ blob, r }) {
  const cv = useRef(), [full, setFull] = useState(false), q = useAsync(() => import('./bits.mjs').then((m) => m.readPsd(blob)), [blob]), info = q[0], thumb = useURL(info?.thumb);
  useEffect(() => { if (!info) return undefined; let live = true; import('./bits.mjs').then((m) => m.psdPixels(blob, info, 1800)).then((p) => { if (!live || !p || !cv.current) return; cv.current.width = p.w; cv.current.height = p.h; cv.current.getContext('2d').putImageData(new ImageData(p.data, p.w, p.h), 0, 0); setFull(true); }).catch(() => {}); return () => { live = false; }; }, [info]);
  return html`<${Load} q=${q} icon="layers">${(d) => html`<div class="fx-psd"><div class="fx-psd-p">${thumb && !full && html`<img src=${thumb} alt=${r.name} />`}<canvas ref=${cv} hidden=${!full} role="img" aria-label=${r.name} />${!thumb && !full && html`<${Cannot} icon="layers" title="沒有存預覽圖" text="在 Photoshop 存檔時勾選「最大化相容性」，這裡就看得到畫面。" />`}</div>
    <h4>圖層<small>${d.layers.filter((l) => !l.group).length || ''}</small></h4>${d.layers.length ? html`<ul class="fx-lay">${d.layers.slice(0, 500).map((l, i) => html`<li key=${i} class=${l.hidden ? 'is-off' : ''} style=${{ paddingLeft: 8 + l.depth * 18 + 'px' }}><${Icon} n=${l.group ? 'folder' : 'image'} /><span>${l.name}</span>${l.hidden && html`<${Icon} n="eye-off" />`}</li>`)}</ul>` : html`<p class="fx-cut">只有一層，或讀不出圖層名稱。</p>`}</div>`}</${Load}>`;
}
// ── 字型 ──
function FontView({ blob }) {
  const q = useAsync(async () => { const name = 'fx-' + Math.random().toString(36).slice(2), f = new FontFace(name, await blob.arrayBuffer()); try { await f.load(); } catch { throw new Error('這個字型檔瀏覽器讀不了。'); } document.fonts.add(f); return { name, f }; }, [blob]); useEffect(() => () => { if (q[0]) document.fonts.delete(q[0].f); }, [q[0]]);
  return html`<${Load} q=${q} icon="type">${(d) => html`<div class="fx-font" style=${{ fontFamily: `'${d.name}', var(--f-ui)` }}><b>早安，起司</b><p>永和的豆漿店，清晨五點就亮著燈。</p><p>The quick brown fox jumps over the lazy dog.</p><p>ABCDEFGHIJKLM abcdefghijklm 0123456789</p></div>`}</${Load}>`;
}
// ── 日曆檔 ──
function IcsView({ blob }) { const q = useAsync(async () => { const { readICS } = await import('../calendar/sync/ics.mjs'), { plainText } = await import('./read-text.mjs'); return readICS(await plainText(blob, 8e6)); }, [blob]); return html`<${Load} q=${q} icon="calendar">${(d) => html`<div class="fx-zip"><p class="fx-cut">${d.rows.length} 個日程${d.rows.some((x) => x.kind === 'same') ? `，其中 ${d.rows.filter((x) => x.kind === 'same').length} 個日曆上已經有了` : ''}</p><${List}>${d.rows.slice(0, 200).map((x, i) => html`<${Row} key=${i} icon="calendar" title=${x.event.title || '沒有標題'} sub=${when(x.event)} meta=${{ same: '已經有了', changed: '有更新' }[x.kind] || ''} />`)}</${List}></div>`}</${Load}>`; }
const when = (e) => { const d = new Date(e.startAt); return Number.isNaN(+d) ? '' : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}${e.allDay ? ' 整天' : ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`}${e.location ? '・' + e.location : ''}`; };

const Model = (p) => { const [m] = useAsync(() => import('./model.mjs'), []); return m ? html`<${m.ModelView} ...${p} />` : html`<${Wait} />`; };
const VIEWS = { image: ImageView, video: AvView, audio: AvView, pdf: PdfView, text: TextView, md: MdView, table: TableView, docx: DocxView, zip: ZipView, epub: EpubView, psd: PsdView, model: Model, font: FontView };
const pick = (r) => (r.ext === 'ics' ? IcsView : r.ext === 'pptx' ? SlidesView : VIEWS[viewFor(r.name, r.mime)] || InfoView);
/** 看一個檔案。r 是 data.mjs 的一列，或 tempRow(file) */
export function Viewer({ r }) {
  const [blob, err, , loading] = useAsync(async () => r.blob || (await blobs.blob(r.id)) || false, [r.id]), V = pick(r);
  if (err || blob === false) return html`<${Cannot} icon="cloud-off" title="這個檔案不在這台裝置上" text="在原本的裝置同步一次，或重新放進來。" />`; if (!blob || loading) return html`<${Wait} />`;
  if (!blob.size) return html`<${Cannot} title="這是一個空的檔案" />`; return html`<${V} key=${r.id} blob=${blob} r=${r} />`;
}
/** 還沒收進來的檔案（壓縮檔裡的、電腦上的）：在面板裡看，喜歡再收 */
export function openTemp(file, { from = '' } = {}) {
  const r = tempRow(file); return sheet(({ close }) => html`<div class="fx-tmp"><div class="fx-d-v"><${Viewer} r=${r} /></div><footer><${Btn} icon="download" onClick=${() => download(file, file.name)}>存到這台裝置</${Btn}><${Btn} kind="primary" icon="folder-plus" onClick=${async () => { close(); (await import('./acts.mjs')).addAndTell([file], { from }); }}>收進檔案櫃</${Btn}></footer></div>`, { title: file.name, sub: sizeText(file.size), size: 'l', center: true });
}
