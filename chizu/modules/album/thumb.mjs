// 牆上用的小圖。原圖一張好幾 MB，一面牆直接放原圖手機會當掉；做過的存起來（和檔案櫃同一份），下次馬上有。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';
import { keepThumb, thumbOf } from '../files/about.mjs';
import { shownOf } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SIDE = 520, KEEP = 600, urls = new Map(), waiting = new Map(), queue = [];
let busy = 0;

/** 把圖縮成短邊夠用的小圖；打不開的回 null */
export async function shrinkTo(blob, side = SIDE, q = 0.82) {
  let bmp; try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { return null; }
  const k = Math.min(1, side / Math.min(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); const w = bmp.width, h = bmp.height; bmp.close?.();
  const small = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); return small && { blob: small, canvas: c, w, h };
}
function next() {
  while (busy < 3 && queue.length) { const job = queue.pop(); busy++; job().finally(() => { busy--; next(); }); }              // 最後要的先做：捲過去的不急
}
async function make(id) {
  const old = await thumbOf(id).catch(() => null); if (old) return old;
  const b = await blobs.blob(id); if (!b) return null; if (b.size < 60000) return b;
  const s = await shrinkTo(b); if (!s) return b; keepThumb(id, s.blob); return s.blob;
}
export function thumbUrl(id) {
  if (!id) return Promise.resolve(null); if (!String(id).startsWith('blob_')) return Promise.resolve(id);
  if (urls.has(id)) { const u = urls.get(id); urls.delete(id); urls.set(id, u); return Promise.resolve(u); }
  if (!waiting.has(id)) waiting.set(id, new Promise((ok) => { queue.push(async () => { let u = null; try { const b = await make(id); u = b && URL.createObjectURL(b); } catch (e) { console.warn(e); } waiting.delete(id); if (u) { urls.set(id, u); if (urls.size > KEEP) { const [k, old] = urls.entries().next().value; urls.delete(k); setTimeout(() => URL.revokeObjectURL(old), 4000); } } ok(u); }); next(); }));
  return waiting.get(id);
}
/** 一張小圖。還沒載到先放照片的主色，捲得很快也不會一片白 */
export function Thumb({ o, id = shownOf(o), alt = '', class: c, style }) {
  const [u, set] = useState(() => urls.get(id) || null);
  useEffect(() => { let live = true; if (urls.has(id)) set(urls.get(id)); else { set(null); thumbUrl(id).then((x) => live && set(x)); } return () => { live = false; }; }, [id]);
  return html`<span class=${cx('al-th', c)} style=${{ background: o?.pal?.[0] || undefined, ...style }}>${u && html`<img src=${u} alt=${alt} draggable=${false} decoding="async" />`}</span>`;
}
