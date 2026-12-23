// 匯出簡報：PowerPoint、PDF、圖片、單一網頁檔、Markdown。
import { html, useState } from '../../core/lib.mjs';
import { sheet, toast, download, Btn, Field, Options, Seg, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { deckToMd } from './outline.mjs';
import { ratioOf } from './model.mjs';
import { blobOf } from './ready.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const safe = (o) => titleOf(o).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80) || '簡報', PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
/** .pptx 只吃 PNG、JPEG、GIF，其他的先轉成 PNG */
export async function officeAsset(src) {
  const b = await blobOf(src); if (!b) return null; const type = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif' }[b.type], url = URL.createObjectURL(b);
  try { const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }), w = img.naturalWidth || 800, h = img.naturalHeight || 600; if (type) return { bytes: new Uint8Array(await b.arrayBuffer()), type, w, h }; const k = Math.min(3, Math.max(1, 1600 / w)), c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) }); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); const png = await new Promise((ok) => c.toBlob(ok, 'image/png')); return png && { bytes: new Uint8Array(await png.arrayBuffer()), type: 'png', w, h }; } catch { return null; } finally { URL.revokeObjectURL(url); }
}
export async function exportDeck(id, { format, pages = 'slides', only, scale = 2 } = {}) {
  const o = store.peek(id), name = safe(o);
  if (format === 'pptx') { const [{ deckToPptx }, { fontOf }] = await Promise.all([import('./pptx-write.mjs'), import('../../core/fonts.mjs')]); const bytes = await deckToPptx(o, { asset: officeAsset, fontName: (f) => fontOf(f).name }); await download(bytes, name + '.pptx', PPTX); return { message: `存成「${name}.pptx」` }; }
  if (format === 'pdf') { const [{ deckToPrint }, { printHTML }] = await Promise.all([import('./print.mjs'), import('../../fmt/print.mjs')]), p = await deckToPrint(o, pages); await printHTML(p.html, name, p.opts); return { message: '列印視窗打開了，選「另存為 PDF」' }; }
  if (format === 'html') { const { deckToHtml } = await import('./html-file.mjs'); await download(await deckToHtml(o), name + '.html', 'text/html'); return { message: `存成「${name}.html」` }; }
  if (format === 'png') { const { slidePng } = await import('./image.mjs'); if (only !== undefined || o.slides.length === 1) { await download(await slidePng(o, only || 0, { scale }), `${name} ${(only || 0) + 1}.png`, 'image/png'); return { message: '圖片存好了' }; } const { zip } = await import('../../fmt/zip.mjs'), files = {}; for (let i = 0; i < o.slides.length; i++) files[`${String(i + 1).padStart(2, '0')}.png`] = new Uint8Array(await (await slidePng(o, i, { scale })).arrayBuffer()); await download(zip(files, { level: 0 }), name + ' 圖片.zip', 'application/zip'); return { message: `${o.slides.length} 張圖片包成一個 ZIP` }; }
  if (format === 'md') { await download(deckToMd(o), name + '.md', 'text/markdown'); return { message: `存成「${name}.md」` }; } throw new Error('不認得這種格式');
}
const KINDS = [{ v: 'pptx', label: 'PowerPoint', icon: 'presentation-chart', sub: '還能繼續改' }, { v: 'pdf', label: 'PDF', icon: 'file-text', sub: '傳閱、列印' }, { v: 'png', label: '圖片', icon: 'image', sub: 'PNG' }, { v: 'html', label: '網頁檔', icon: 'globe', sub: '打開就能播' }, { v: 'md', label: 'Markdown', icon: 'hash', sub: '只有文字' }];
function Export({ id, i, close }) {
  const o = store.get(id), [format, set] = useState('pptx'), [pages, setPages] = useState('slides'), [which, setWhich] = useState('one'), [busy, setBusy] = useState(false), builds = o.slides.some((s) => s.build === 'each');
  const run = async () => { setBusy(true); try { const r = await exportDeck(id, { format, pages, ...(which === 'one' ? { only: i } : {}) }); toast(r.message, { icon: 'check' }); close(); } catch (e) { console.warn(e); toast(e.message || '沒有匯出成功，再試一次', { tone: 'bad' }); setBusy(false); } };
  const hint = { pptx: `文字、圖、表格、圖表和備註都還能改。${builds ? '逐項出現的動畫不會帶過去。' : ''}`, pdf: '會打開列印視窗，把印表機改成「另存為 PDF」。', html: '一個檔案，圖片和字體都在裡面，沒有網路也能播。備註不會放進去。', md: '標題、重點和備註，之後可以再貼回來。', png: `每張 ${ratioOf(o.ratio).w * 2} × ${ratioOf(o.ratio).h * 2}。` }[format];
  return html`<div class="sl-ex"><${Field} label="檔案"><${Options} cols=${3} value=${format} onChange=${set} options=${KINDS} /></${Field}>${format === 'pdf' && html`<${Field} label="一頁放什麼"><${Seg} block value=${pages} onChange=${setPages} options=${[{ v: 'slides', label: '一張' }, { v: 'notes', label: '一張和備註' }, { v: 'six', label: '六張' }]} /></${Field}>`}${format === 'png' && o.slides.length > 1 && html`<${Field} label="哪幾張"><${Seg} block value=${which} onChange=${setWhich} options=${[{ v: 'one', label: `第 ${i + 1} 張` }, { v: 'all', label: `全部 ${o.slides.length} 張` }]} /></${Field}>`}<p class="sl-hint">${hint}</p><${Btn} kind="primary" size="l" block busy=${busy} onClick=${run}>匯出</${Btn}></div>`;
}
export const exportSheet = (id, i = 0) => sheet(({ close }) => html`<${Export} id=${id} i=${i} close=${close} />`, { title: '匯出', size: 's' });
