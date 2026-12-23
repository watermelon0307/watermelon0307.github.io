// 匯出：PNG、PDF、專案檔（含原圖）；打開專案檔。
import { toast, download } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { zip, unzip, toText } from '../../fmt/zip.mjs';
import { makePDF } from '../canvas/pdf.mjs';
import { kids, picsOf } from './data.mjs';

const clean = (t) => String(t || '參考板').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || '參考板', extOf = (type) => ({ 'image/jpeg': 'jpg', 'image/svg+xml': 'svg', 'video/quicktime': 'mov' }[type] || (type || '').split('/')[1] || 'bin');
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
async function redraw(blob, { gray, type }) { const bmp = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height }), g = c.getContext('2d'); g.drawImage(bmp, 0, 0); if (gray) { const d = g.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2]; g.putImageData(d, 0, 0); } const out = await new Promise((ok) => c.toBlob(ok, type, 0.92)); return { blob: out, w: c.width, h: c.height }; }
/** 看到什麼就存什麼：整板灰階打開時，存出來也是灰的 */
async function picture(session, scale = 2) { const r = await session.surface.exportPNG({ scale, background: session.back, padding: 32, onProgress: (p) => { session.busy.value = `正在畫 ${Math.round((typeof p === 'number' ? p : p?.done / p?.total || 0) * 100)}%`; } }); return { ...r, gray: !!session.obj?.gray }; }
async function doing(session, fn) { session.busy.value = '正在存…'; try { await fn(); } catch (e) { console.error(e); toast(e.message || '這次沒存成，縮小範圍再試一次', { tone: 'bad' }); } finally { session.busy.value = ''; } }
export const savePNG = (session) => doing(session, async () => { const r = await picture(session), b = r.gray ? (await redraw(r.blob, { gray: true, type: 'image/png' })).blob : r.blob; download(b, clean(session.obj?.title) + '.png'); toast(r.warnings[0] || `存好了，${r.width}×${r.height}`, { icon: 'download' }); });
export const savePDF = (session) => doing(session, async () => { const r = await picture(session), j = await redraw(r.blob, { gray: r.gray, type: 'image/jpeg' }), k = Math.min(1, 1191 / Math.max(j.w, j.h)); download(new Blob([makePDF([{ jpeg: await bytesOf(j.blob), w: j.w * k, h: j.h * k }], { title: titleOf(session.obj) })], { type: 'application/pdf' }), clean(session.obj?.title) + '.pdf'); toast('存好了', { icon: 'download' }); });

/** 專案檔就是一包 ZIP：board.json 加上每一張原圖 */
export async function packProject(board) {
  const files = {}, map = {}, ids = new Set(picsOf(board.doc).flatMap((n) => [n.data.blobId, n.data.media?.blobId]).filter(Boolean)); let i = 0, lost = 0; for (const id of ids) { const r = await blobs.get(id); if (!r) { lost++; continue; } const path = `images/${String(++i).padStart(3, '0')}.${extOf(r.mime)}`; map[id] = { path, name: r.name, mime: r.mime }; files[path] = await bytesOf(r.blob); }
  files['board.json'] = JSON.stringify({ app: 'chizu', kind: 'board', version: 1, savedAt: today(), title: board.title, group: board.group || '', back: board.back || null, gray: !!board.gray, doc: kids(board.doc), files: map }, null, 1); return { bytes: zip(files, { level: 0, now: Date.now() }), lost };
}
export const saveProject = (session) => doing(session, async () => { session.flush(); const { bytes, lost } = await packProject(session.obj); download(new Blob([bytes], { type: 'application/zip' }), clean(session.obj.title) + '.chizuref'); toast(lost ? `存好了，但有 ${lost} 張原圖不在這台裝置上` : '存好了，原圖都在裡面', { icon: 'download', tone: lost ? 'warn' : undefined }); });
/** 讀專案檔 → 一塊新的板子 */
export async function readProject(bytes) {
  let files, o; try { files = unzip(bytes); o = JSON.parse(toText(files['board.json'])); } catch { throw new Error('這不是參考板的專案檔，或檔案壞了'); } if (o?.kind !== 'board' || !Array.isArray(o.doc?.nodes)) throw new Error('這個檔案裡沒有參考板'); if (o.version > 1) throw new Error('這是比較新的版本存的，更新芝芝之後再打開');
  const ids = new Map(); for (const [old, f] of Object.entries(o.files || {})) if (files[f.path]) ids.set(old, await blobs.put(new Blob([files[f.path]], { type: /^(image|video)\//.test(f.mime) ? f.mime : 'image/png' }), { name: String(f.name || '圖片').slice(0, 120) }));
  // 外面來的檔案：只收認得的種類，圖只能指到包裡的檔案
  const nodes = o.doc.nodes.filter((n) => n && ['image', 'swatch', 'text', 'ink', 'frame', 'group', 'shape', 'sticky'].includes(n.type)).map((n) => (n.type === 'image' ? { ...n, data: { ...n.data, src: undefined, blobId: ids.get(n.data?.blobId) || null, ...(n.data?.media && { media: { ...n.data.media, blobId: ids.get(n.data.media.blobId) || undefined } }) } } : n)); return store.create('board', { title: String(o.title || '參考板').slice(0, 120), group: String(o.group || '').slice(0, 20), back: /^#[0-9a-f]{6}$/i.test(o.back || '') ? o.back : null, gray: !!o.gray, doc: { nodes, edges: Array.isArray(o.doc.edges) ? o.doc.edges : [] }, count: nodes.length }, { label: '打開專案檔' });
}
export async function openProject(file) { const t = toast('正在打開…', { ms: 60000 }); try { const o = await readProject(await bytesOf(file)); toast(`打開了「${titleOf(o)}」`, { icon: 'folder-open' }); go('#/board/' + o.id); return o; } catch (e) { console.warn(e); toast(e.message, { tone: 'bad', ms: 7000 }); return null; } finally { t(); } }
export async function saveOriginal(n) { const r = await blobs.get(n.data.media?.blobId || n.data.blobId); if (!r) { toast('原檔不在這台裝置上', { tone: 'warn' }); return; } download(r.blob, /\.\w{2,5}$/.test(r.name) ? r.name : `${clean(n.data.alt || r.name)}.${extOf(r.mime)}`); }
