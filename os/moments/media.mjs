// 發布用的檔案：照片縮圖、影片檢查與封面、上傳。照片在手機上先縮小再送出；影片不壓縮（瀏覽器做不好），太長太大就說清楚。
import { pick, shrink, putMedia } from '../social/media.mjs';
const no = (m) => Object.assign(new Error(m), { code: 'BAD' });
/** 平均色：圖還沒讀到時先墊著 */
async function tint(data) { try { const im = new Image(); im.src = data; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 1, 1); const [r, gg, b] = g.getImageData(0, 0, 1, 1).data; return '#' + [r, gg, b].map((x) => x.toString(16).padStart(2, '0')).join(''); } catch { return null; } }
/** File 或 data URL → { src, mime, w, h, tint }（還沒上傳，src 是 data URL） */
export async function photo(file, side = 1440) { const p = await shrink(file, { side, bytes: 720000 }); return { src: p.data, mime: 'image/jpeg', w: p.w, h: p.h, tint: await tint(p.data), key: 'p' + Math.random().toString(36).slice(2) }; }
export async function photos(max, camera) { const fs = (await pick({ accept: 'image/*', multi: max > 1, camera })).slice(0, max), out = []; let bad = null; for (const f of fs) { try { out.push(await photo(f)); } catch (e) { bad = e; } } if (!out.length && bad) throw bad; return out; }
/** 挑一段影片：≤60 秒、≤20 MB。回傳 [影片, 封面]，取消是 null */
export async function film() {
  const [f] = await pick({ accept: 'video/*' }); if (!f) return null;
  if (f.size > 20 * 1048576) throw no('影片需小於 20 MB，可先在相簿裁短');
  const url = URL.createObjectURL(f), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  await new Promise((ok, bad) => { v.onloadeddata = ok; v.onerror = () => bad(no('這段影片無法讀取，請換一段')); setTimeout(() => bad(no('這段影片無法讀取，請換一段')), 12000); });
  if (v.duration > 61) throw no('影片最長 60 秒，可先在相簿裁短');
  if (Number.isFinite(v.duration)) { v.currentTime = Math.min(.6, v.duration / 3); await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 1500); }); }
  const w = v.videoWidth || 16, h = v.videoHeight || 9, k = Math.min(1, 960 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  return [{ src: url, file: f, mime: f.type || 'video/mp4', w, h, secs: Math.max(1, Math.round(v.duration || 1)), key: 'v' + f.size }, { src: c.toDataURL('image/jpeg', .82), mime: 'image/jpeg', w: c.width, h: c.height, key: 'c' + f.size }];
}
/** 把還沒上傳的都送出去 → 編號們。step(0–1) 全部的進度。已經上傳的（有 id）直接用 */
export async function upload(files, step) {
  const ids = []; let i = 0;
  for (const f of files) { if (!f.id) f.id = await putMedia(f.file || f.src, { w: f.w, h: f.h, secs: f.secs }, (p) => step?.((i + p) / files.length)); ids.push(f.id); i++; step?.(i / files.length); }
  return ids;
}
/** 兩張以上：時間線先讀的小圖 */
export async function small(files) { const out = []; for (const f of files) { if (!f.th) { if (!f.src) return null; const p = await shrink(f.src, { side: 420, bytes: 90000 }); f.th = await putMedia(p.data, { w: p.w, h: p.h }); } out.push(f.th); } return out; }
/** 給 AI 角色看的小圖：最多三張，留在這台裝置 */
export async function forAI(files) { const out = []; for (const f of files.filter((x) => x.mime?.startsWith('image/') && x.src).slice(0, 3)) { try { out.push((await shrink(f.src, { side: 720, bytes: 160000 })).data); } catch { /* 少一張沒關係 */ } } return out; }
