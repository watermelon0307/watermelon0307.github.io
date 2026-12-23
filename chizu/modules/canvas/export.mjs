// 匯出：圖片、向量、PDF、專案檔、Mermaid。畫面上的對話框和芝芝的工具用同一套。
import { html, render, useState, useMemo } from '../../core/lib.mjs';
import { Btn, Options, Seg, Toggle, Note, Select, dialog, toast, download, copyText, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Session } from './session.mjs';
import { framesOf, subtree } from './doc.mjs';
import { readDoc, writeMermaid, isEmptyDiagram } from './diagram/index.mjs';
import { toJSONCanvas } from './convert.mjs';
import { nameOf } from './side.mjs';
import { cardName } from './nodes.mjs';

const safe = (s) => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80) || '畫布', KIND = { png: ['PNG 圖片', 'image'], svg: ['SVG 向量', 'spline'], pdf: ['PDF', 'file-text'], json: ['專案檔', 'package'], mermaid: ['Mermaid', 'code'], canvas: ['JSON Canvas', 'file-json'] };
const toDataURL = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
async function jpeg(png, w, h) { const pic = await createImageBitmap(png), c = Object.assign(document.createElement('canvas'), { width: pic.width, height: pic.height }); c.getContext('2d').drawImage(pic, 0, 0); pic.close(); const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)); c.width = 1; return { jpeg: new Uint8Array(await b.arrayBuffer()), w, h }; }

/** 專案檔：圖片包在裡面，換一台裝置也打得開。連到的筆記、待辦只留名稱，內容不會跟著出去 */
export async function projectFile(o, doc = o.doc) {
  const files = {}; for (const id of blobIdsIn(doc)) { const b = await blobs.blob(id); if (b) files[id] = await toDataURL(b); }
  return { app: 'chizu.canvas', version: 1, title: o.title, mode: o.mode, dir: o.dir, grid: o.grid, source: o.source || '', doc: { nodes: doc.nodes.map((n) => (n.type === 'ref' ? { ...n, data: { ...n.data, name: cardName(store.peek(n.ref)) || n.data.name } } : n)), edges: doc.edges }, files };
}
const outName = (ai) => (n) => (n.type === 'ref' ? cardName(store.peek(n.ref), ai) || n.data.name || '資料卡' : nameOf(n));
export function mermaidOf(o, doc = o.doc, { ai = false } = {}) { const d = readDoc(doc, { dir: o.dir || 'TB', titleOf: outName(ai) }); if (isEmptyDiagram(d)) throw Object.assign(new Error('畫布上沒有連起來的形狀，轉不成 Mermaid'), { friendly: true }); return writeMermaid(d); }

/** → { blob, name, text?, width?, height?, warnings } */
export async function makeExport(s, { format = 'png', ids = null, scale = 2, transparent = false, pages = 'all', onProgress } = {}) {
  const f = s.surface, o = s.obj, base = safe(titleOf(o)), doc = f.getDoc(), part = ids?.length ? { nodes: ids.flatMap((id) => subtree(doc, id).nodes), edges: doc.edges.filter((e) => ids.some((id) => { const t = subtree(doc, id).nodes; return t.some((n) => n.id === e.from.node) && t.some((n) => n.id === e.to.node); }) || (ids.includes(e.from.node) && ids.includes(e.to.node))) } : doc;
  if (format === 'png') { const r = await f.exportPNG({ scale, ids, transparent, onProgress }); return { ...r, name: base + '.png' }; }
  if (format === 'svg') { const r = await f.exportSVG({ ids, transparent, title: titleOf(o), onProgress }); return { ...r, name: base + '.svg' }; }
  if (format === 'pdf') {
    const { makePDF } = await import('./pdf.mjs'), frames = pages === 'frames' ? framesOf(doc) : [], list = [], warnings = [];
    for (const [i, one] of (frames.length ? frames.map((n) => [n.id]) : [ids]).entries()) { const r = await f.exportPNG({ scale: 2, ids: one, ...(frames.length ? { padding: 0 } : {}) }); warnings.push(...r.warnings); list.push(await jpeg(r.blob, r.width / r.scale, r.height / r.scale)); onProgress?.((i + 1) / (frames.length || 1)); }
    return { blob: new Blob([makePDF(list, { title: titleOf(o) })], { type: 'application/pdf' }), name: base + '.pdf', warnings: [...new Set(warnings)], count: list.length };
  }
  const text = format === 'mermaid' ? mermaidOf(o, part) : JSON.stringify(format === 'canvas' ? toJSONCanvas(part, outName(false)) : await projectFile(o, part), null, format === 'canvas' ? 2 : 0);
  return { text, blob: new Blob([text], { type: format === 'mermaid' ? 'text/plain' : 'application/json' }), name: base + { mermaid: '.mmd', canvas: '.canvas', json: '.chizu.json' }[format], warnings: [] };
}

function ExportForm({ s, close, only }) {
  const doc = s.surface.getDoc(), frames = framesOf(doc), sel = only || s.sel.peek().ids, [o, set] = useState({ format: 'png', area: only ? 'sel' : 'all', scale: 2, transparent: false, pages: frames.length > 1 ? 'frames' : 'all' }), [busy, setBusy] = useState(''), put = (v) => set((w) => ({ ...w, ...v })), pic = o.format === 'png' || o.format === 'svg', at = frames.find((n) => n.id === o.area);
  const box = useMemo(() => s.surface.contentBox(o.area === 'sel' ? sel : at ? [at.id] : undefined), [o.area]), ids = o.area === 'sel' ? sel : at ? [at.id] : null;
  const run = async (use, label) => { setBusy(label); try { const r = await makeExport(s, { ...o, ids }); await use(r); if (r.warnings?.length) toast(r.warnings[0], { tone: 'warn' }); return true; } catch (e) { console.error(e); toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : '這次沒有匯出成功，再試一次', { tone: 'bad' }); return false; } finally { setBusy(''); } };
  const canCopy = o.format === 'mermaid' || (o.format === 'png' && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write), canShare = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File(['a'], 'a.png', { type: 'image/png' })] });
  const copy = async () => { if (o.format === 'mermaid') return run(async (r) => { await copyText(r.text); toast('複製好了', { icon: 'check' }); }, 'copy'); setBusy('copy'); try { const made = makeExport(s, { ...o, ids }); await navigator.clipboard.write([new ClipboardItem({ 'image/png': made.then((r) => r.blob) })]); toast('圖片複製好了', { icon: 'check' }); } catch (e) { console.error(e); toast('這個瀏覽器不給複製圖片，改用下載', { tone: 'warn' }); } finally { setBusy(''); } };
  if (!doc.nodes.length && !doc.edges.length) return html`<div class="cnv-ex"><${Note} icon="image">畫布還是空的，先畫一點東西再匯出</${Note}></div>`;
  return html`<div class="cnv-ex"><${Options} label="存成哪一種" cols=${3} value=${o.format} onChange=${(format) => put({ format })} options=${Object.entries(KIND).map(([v, [label, icon]]) => ({ v, label, icon }))} />
    ${o.format !== 'pdf' && (sel.length > 0 || frames.length > 0) && html`<div class="cnv-line"><span>範圍</span><${Select} label="範圍" value=${o.area} onChange=${(area) => put({ area })} options=${[{ v: 'all', label: '整張畫布' }, ...(sel.length ? [{ v: 'sel', label: `選到的 ${sel.length} 個` }] : []), ...frames.map((n) => ({ v: n.id, label: n.data.title || '外框' }))]} /></div>`}
    ${o.format === 'pdf' && frames.length > 1 && html`<div class="cnv-line"><span>頁面</span><${Seg} size="s" label="頁面" value=${o.pages} onChange=${(pages) => put({ pages })} options=${[{ v: 'frames', label: `每個外框一頁（${frames.length} 頁）` }, { v: 'all', label: '全部一頁' }]} /></div>`}
    ${o.format === 'png' && html`<div class="cnv-line"><span>清晰度</span><${Seg} size="s" label="清晰度" value=${o.scale} onChange=${(scale) => put({ scale })} options=${[1, 2, 3, 4].map((v) => ({ v, label: v + ' 倍' }))} /></div>`}
    ${pic && html`<div class="cnv-line"><span>透明背景</span><${Toggle} on=${o.transparent} label="透明背景" onChange=${(transparent) => put({ transparent })} /></div>`}
    <p class="cnv-hint">${o.format === 'png' && box ? `大約 ${Math.round((box.w + 64) * o.scale)} × ${Math.round((box.h + 64) * o.scale)} 像素` : o.format === 'json' ? '圖片會一起包進去，之後可以再匯入繼續改。連到的筆記、待辦只留名稱。' : o.format === 'mermaid' ? '只有形狀和連線會變成文字，顏色和位置不會。' : o.format === 'canvas' ? '可以用 Obsidian 打開。手繪和圖片不會帶過去。' : o.format === 'svg' ? '放多大都清楚；別台電腦沒有同樣的字型時會換成別的字型。' : ''}</p>
    <footer>${canCopy && html`<${Btn} icon="copy" busy=${busy === 'copy'} onClick=${copy}>複製</${Btn}>`}${canShare && html`<${Btn} icon="share" busy=${busy === 'share'} onClick=${() => run(async (r) => { try { await navigator.share({ files: [new File([r.blob], r.name, { type: r.blob.type })], title: titleOf(s.obj) }); } catch (e) { if (e.name !== 'AbortError') download(r.blob, r.name); } }, 'share')}>分享</${Btn}>`}<${Btn} kind="primary" icon="download" busy=${busy === 'save'} onClick=${async () => { if (await run((r) => download(r.blob, r.name), 'save')) close(); }}>下載</${Btn}></footer></div>`;
}
export const openExport = (s, { ids } = {}) => dialog(({ close }) => html`<${ExportForm} s=${s} close=${close} only=${ids} />`, { title: '分享、匯出', size: 'm' }).done;

/** 沒有打開的畫布：在畫面外開一張只能看的，用完就關 */
export async function withCanvas(id, fn) {
  const o = store.peek(id); if (!o || o.kind !== 'canvas') throw new Error('找不到這張畫布');
  await loadCSS(new URL('./style.css', import.meta.url).href);
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-4000px;top:0;width:1000px;height:700px;contain:strict'; host.inert = true; document.body.append(host);
  const s = new Session(id, { readOnly: true }); s.mount(host, { alone: true, fit: true });
  try { return await fn(s); } finally { s.destroy(); render(null, host); host.remove(); }
}
export const exportStored = (id) => withCanvas(id, (s) => openExport(s));
