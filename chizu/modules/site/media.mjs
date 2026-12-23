// 匯出用的圖片：重新存成網頁用的大小。重存一次，照片裡的拍攝地點和機型就不會跟著公開
import { blobs } from '../../core/blobs.mjs';
import { canvasOf, decode, toBlob } from '../countdown/photo.mjs';

const BIG = 1800, SMALL = 800, MAX_FILE = 40 * 1024 * 1024;
const short = (id) => id.slice(-12).toLowerCase(), bytesOf = async (b) => new Uint8Array(await b.arrayBuffer());
/** 能畫到畫布上的圖。SVG 只有 <img> 打得開 */
export async function bitmapOf(f) {
  if (f.mime !== 'image/svg+xml') return decode(f.blob);
  const url = URL.createObjectURL(f.blob), img = new Image();
  try { img.src = url; await img.decode(); const w = img.naturalWidth || 1200, h = img.naturalHeight || w, k = Math.max(1, 1200 / w), c = canvasOf(w * k, h * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(url); }
}
const scaled = (bmp, max) => { const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = canvasOf(bmp.width * k, bmp.height * k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); return c; };
const seeThrough = (bmp) => { const c = scaled(bmp, 64), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false; };

/** 附件 id → 路徑，連同要寫出去的檔案。打不開或太大的列在 skipped，不讓整個匯出失敗 */
export async function exportMedia(ids, { onProgress, signal } = {}) {
  const media = new Map(), files = new Map(), skipped = [];
  for (const [i, id] of ids.entries()) {
    signal?.throwIfAborted?.(); const f = await blobs.get(id); onProgress?.(i / ids.length);
    if (!f) { skipped.push('一個找不到的附件'); continue; }
    if (!f.mime?.startsWith('image/')) {
      if (f.size > MAX_FILE) { skipped.push(`${f.name || '附件'}（太大）`); continue; }
      const path = `file/${short(id)}-${(f.name || 'file').replace(/[^\w.\u4e00-\u9fff-]+/g, '-').slice(-60)}`; files.set(path, await bytesOf(f.blob)); media.set(id, { src: path }); continue;
    }
    try {
      const bmp = await bitmapOf(f), base = 'img/' + short(id), gif = f.mime === 'image/gif', png = !gif && f.mime !== 'image/jpeg' && seeThrough(bmp), ext = gif ? '.gif' : png ? '.png' : '.jpg', type = png ? 'image/png' : 'image/jpeg';
      const big = scaled(bmp, BIG), m = { image: true, src: base + ext, w: big.width, h: big.height }; files.set(m.src, await bytesOf(gif ? f.blob : await toBlob(big, type, 0.84)));
      if (!gif && big.width > SMALL * 1.2) { m.small = `${base}-s${ext}`; files.set(m.small, await bytesOf(await toBlob(scaled(bmp, SMALL * Math.max(1, bmp.height / bmp.width)), type, 0.8))); }
      media.set(id, m); bmp.close?.();
    } catch { skipped.push(f.name || '一張打不開的圖'); }
  }
  return { media, files, skipped };
}
