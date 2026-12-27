// 圖片進站前先轉正、縮到夠用的大小：一百張手機原圖放進同一頁，手機會直接把分頁關掉。
import { blobs } from './blobs.mjs';

/** @returns {{ blob, w, h }} 本來就不大的不重新壓 */
export async function shrink(file, max = 1600) {
  try {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, max / Math.max(b.width, b.height)), size = { w: b.width, h: b.height };
    if (k === 1 && file.size < 1.2e6) { b.close?.(); return { blob: file, ...size }; }
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close?.();
    const type = file.type === 'image/png' || file.type === 'image/webp' ? 'image/webp' : 'image/jpeg', blob = await new Promise((ok) => c.toBlob(ok, type, 0.88)); return { blob: blob && blob.size < file.size ? blob : file, ...size };
  } catch { throw new Error('這張圖打不開，換 JPG 或 PNG 試試'); }
}
export async function saveImage(file,max,{private:restricted=false}={}) { const r = await shrink(file, max); return { blobId: await blobs.put(r.blob,{name:file.name||'圖片',private:restricted}), ratio: r.w / r.h || 1, w: r.w, h: r.h, name: file.name || '' }; }
/** 拖進來、貼上的東西裡的圖片；網頁拖來的只有網址，抓得到才算 */
export async function imagesFrom(dt) {
  const files = [...(dt?.files || [])].filter((f) => f.type.startsWith('image/')); if (files.length) return files;
  const html = dt?.getData?.('text/html') || '', src = /<img[^>]+src="([^"]+)"/i.exec(html)?.[1]?.replace(/&amp;/g, '&'); if (!src || !/^(https?:|data:image)/.test(src)) return [];
  try { const b = await (await fetch(src)).blob(); return b.type.startsWith('image/') ? [new File([b], '拖進來的圖片', { type: b.type })] : []; } catch { throw new Error('那個網站不讓別人拿圖片，先存下來再放進來'); }
}
