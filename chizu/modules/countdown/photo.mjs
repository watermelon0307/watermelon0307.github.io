// 挑一張照片放進來：先縮到夠用的大小再存，換手機、備份時才不會很重。小應用幾個模組共用。
import { pickFiles, download, menu } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { store } from '../../core/store.mjs';
import { isOn } from '../../core/registry.mjs';

export async function decode(file) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(`「${file.name || '這張圖'}」打不開，請換成 JPG、PNG 或 WebP`); } }
export const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export const toBlob = (canvas, type = 'image/jpeg', q = 0.86) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('這台裝置存不出這張圖，把尺寸調小一點再試'))), type, q));
export async function shrink(file, max = 1600, type = 'image/jpeg') {
  const bmp = await decode(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1 && file.size < 6e5 && /jpeg|webp|png/.test(file.type)) { bmp.close?.(); return file; }
  const c = canvasOf(bmp.width * k, bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); return toBlob(c, type);
}
async function fromDevice(max, multiple) { const out = []; for (const f of await pickFiles({ accept: 'image/*', multiple })) out.push(await blobs.put(await shrink(f, max), { name: f.name })); return out; }
/** 相冊的照片沿用同一個檔案，不另外存一份 */
async function fromAlbum(multiple) {
  const [{ pickFromAlbum }, { shownOf }] = await Promise.all([import('../album/pick.mjs'), import('../album/data.mjs')]);
  return ((await pickFromAlbum({ multiple })) || []).map(shownOf).filter((id) => id && !/^(https?|data|blob):/.test(id));
}
const hasAlbum = () => isOn('album') && store.all('media').some((o) => o.mediaType === 'image' && o.blobId && !o.shot);
/** 挑照片 → [檔案編號]。at 是按下去的那顆按鈕：相冊裡有照片時，在那裡先問要從哪邊挑 */
export function pickPhotos({ max = 1600, multiple = false, at } = {}) {
  if (!at || !hasAlbum()) return fromDevice(max, multiple);
  return new Promise((ok, no) => { let picked = false; const run = (fn) => () => { picked = true; fn().then(ok, no); }; menu(at, [{ label: '從相冊挑', icon: 'images', run: run(() => fromAlbum(multiple)) }, { label: '從裝置選', icon: 'image-plus', run: run(() => fromDevice(max, multiple)) }]).then(() => setTimeout(() => picked || ok([]), 50)); });
}
export const pickPhoto = async (o) => (await pickPhotos(o))[0] || null;

// 存圖或叫出系統的分享面板（只有真的能分享檔案的裝置才有）
export const canShareFile = (file) => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };
export async function shareFile(file, data = {}) { try { await navigator.share({ files: [file], ...data }); return true; } catch (e) { if (e.name === 'AbortError') return false; download(file, file.name); return true; } }
