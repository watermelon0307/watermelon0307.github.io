// 挑一張照片放進來：先縮到夠用的大小再存，換手機、備份時才不會很重。小應用幾個模組共用。
import { pickFiles, download } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';

export async function decode(file) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(`「${file.name || '這張圖'}」打不開，請換成 JPG、PNG 或 WebP`); } }
export const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export const toBlob = (canvas, type = 'image/jpeg', q = 0.86) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('這台裝置存不出這張圖，把尺寸調小一點再試'))), type, q));
export async function shrink(file, max = 1600, type = 'image/jpeg') {
  const bmp = await decode(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 6e5 && /jpeg|webp|png/.test(file.type)) { bmp.close?.(); return file; }
  const c = canvasOf(bmp.width * k, bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); return toBlob(c, type);
}
export async function pickPhotos({ max = 1600, multiple = false } = {}) { const out = []; for (const f of await pickFiles({ accept: 'image/*', multiple })) out.push(await blobs.put(await shrink(f, max), { name: f.name })); return out; }
export const pickPhoto = async (o) => (await pickPhotos(o))[0] || null;

// 存圖或叫出系統的分享面板（只有真的能分享檔案的裝置才有）
export const canShareFile = (file) => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };
export async function shareFile(file, data = {}) { try { await navigator.share({ files: [file], ...data }); return true; } catch (e) { if (e.name === 'AbortError') return false; download(file, file.name); return true; } }
