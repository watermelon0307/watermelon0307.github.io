// 照片與檔案：存之前先縮小（手機一張 4 MB，縮到 1600px 看起來一樣、只要 300 KB）。
// 欄位的值照視圖的約定：[{ blobId, name, size, mime }]
import { html, useRef, useState } from '../../../core/lib.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { Icon, IconBtn, Img, Spinner, cx, download, lightbox, menu, pickFiles, toast, useFileDrop, loadCSS } from '../../../core/ui.mjs';

loadCSS(new URL('./life.css', import.meta.url).href);
const MB = 1024 * 1024;
export const photoOf = (x, key = 'photo') => { const p = x?.[key]?.[0]; return p?.blobId || p?.url || null; };
export const photosOf = (x, key = 'photo') => (x?.[key] || []).map((p) => p.blobId || p.url).filter(Boolean);

export async function openImage(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(`「${file.name || '這張圖'}」打不開，請換成 JPG 或 PNG。`); }
}
export const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export const toBlob = (canvas, type = 'image/jpeg', q = 0.86) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('這張圖存不下來，換一張試試。'))), type, q));

export async function keep(blob, name) { const blobId = await blobs.put(blob, { name }); return { blobId, name, size: blob.size, mime: blob.type }; }
/** 縮小後存起來。向量圖、動圖原樣存 */
export async function savePhoto(file, { max = 1600 } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('這不是圖片，換一張試試。');
  if (/svg|gif/.test(file.type)) return keep(file, file.name);
  const bmp = await openImage(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < MB) { bmp.close?.(); return keep(file, file.name); }
  const c = canvasOf(bmp.width * k, bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  return keep(await toBlob(c, file.type === 'image/png' ? 'image/png' : 'image/jpeg'), file.name);
}
export async function saveFile(file) { if (file.size > 60 * MB) throw new Error(`「${file.name}」超過 60 MB，先壓小一點再放。`); return file.type.startsWith('image/') ? savePhoto(file) : keep(file, file.name); }

function useAdd(onAdd, { multiple, accept = 'image/*', save = savePhoto } = {}) {
  const [busy, set] = useState(false);
  const put = async (files) => { if (!files?.length) return; set(true); try { const out = []; for (const f of multiple ? files : files.slice(0, 1)) out.push(await save(f)); onAdd(out); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { set(false); } };
  return { busy, put, pick: async () => put(await pickFiles({ accept, multiple })) };
}
/** 一張照片：點一下選圖，有圖時點一下可以換、看大圖、拿掉 */
export function PhotoField({ value, onChange, icon = 'camera', label = '照片', ratio = '4/3', onFile }) {
  const box = useRef(), id = value?.[0]?.blobId || value?.[0]?.url, add = useAdd(onChange, { save: onFile || savePhoto });
  useFileDrop(box, (d) => add.put(d.files));
  const tap = (e) => (id ? menu(e.currentTarget, [{ label: '換一張', icon: 'image', run: add.pick }, { label: '看大圖', icon: 'eye', run: () => lightbox([{ blobId: id }]) }, { label: '拿掉', icon: 'trash-2', danger: true, run: () => onChange([]) }]) : add.pick());
  return html`<button type="button" ref=${box} class=${cx('lf-photo', !id && 'is-empty')} style=${{ aspectRatio: ratio }} aria-label=${id ? `${label}：換一張` : `加${label}`} onClick=${tap}>${add.busy ? html`<${Spinner} />` : id ? html`<${Img} id=${id} alt=${label} />` : html`<${Icon} n=${icon} size=${24} /><span>${label}</span>`}</button>`;
}
/** 好幾張照片 */
export function PhotosField({ value = [], onChange }) {
  const add = useAdd((l) => onChange([...value, ...l]), { multiple: true }), show = value.map((p) => ({ blobId: p.blobId, url: p.url, caption: p.caption }));
  return html`<div class="lf-photos">${value.map((p, i) => html`<div key=${p.blobId || p.url}><button type="button" aria-label=${`看第 ${i + 1} 張`} onClick=${() => lightbox(show, i)}><${Img} id=${p.blobId || p.url} /></button><${IconBtn} n="x" size="s" kind="glass" label=${`拿掉第 ${i + 1} 張`} onClick=${() => onChange(value.filter((_, k) => k !== i))} /></div>`)}<button type="button" class="lf-photos-add" onClick=${add.pick} aria-label="加照片">${add.busy ? html`<${Spinner} />` : html`<${Icon} n="plus" size=${20} />`}</button></div>`;
}
const kb = (n) => (n > MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
export async function openFile(f) {
  if (f.url && !f.blobId) { open(f.url, '_blank', 'noopener'); return; }
  if ((f.mime || '').startsWith('image/')) { lightbox([{ blobId: f.blobId, caption: f.name }]); return; }
  const b = await blobs.blob(f.blobId); if (!b) { toast('這台裝置上沒有這個檔案，等同步完再打開', { tone: 'warn' }); return; }
  if (/pdf|text|html/.test(b.type)) open(URL.createObjectURL(b), '_blank'); else download(b, f.name);
}
/** 檔案（說明書、收據、票券）：圖片與 PDF 直接看 */
export function FilesField({ value = [], onChange, accept = 'image/*,application/pdf,.pdf,.doc,.docx,.txt', label = '加檔案或照片' }) {
  const add = useAdd((l) => onChange([...value, ...l]), { multiple: true, accept, save: saveFile });
  return html`<div class="lf-files">${value.map((f, i) => html`<div key=${f.blobId || f.url}><button type="button" onClick=${() => openFile(f)}><${Icon} n=${(f.mime || '').startsWith('image/') ? 'image' : f.url && !f.blobId ? 'link' : 'file-text'} /><span>${f.name}</span>${f.size ? html`<small>${kb(f.size)}</small>` : null}</button>${onChange && html`<${IconBtn} n="x" size="s" label=${`拿掉 ${f.name}`} onClick=${() => onChange(value.filter((_, k) => k !== i))} />`}</div>`)}${onChange && html`<button type="button" class="lf-files-add" onClick=${add.pick}>${add.busy ? html`<${Spinner} />` : html`<${Icon} n="paperclip" />`}<span>${label}</span></button>`}</div>`;
}
