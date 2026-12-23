// 照片：存一份夠清楚的（長邊 2000），再存一份小的給月曆和書架用。欄位叫 poster，檔案櫃才知道那是程式自己做的縮圖。
import { blobs } from '../../core/blobs.mjs';
import { dateOf } from '../../core/time.mjs';
import { exifDate, nameDate, readAt } from '../files/bits.mjs';
import { elId } from './layouts/kit.mjs';
import { styleOf } from './styles.mjs';
import { roughLines } from './data.mjs';
import { arrange } from './collage.mjs';

const BIG = 2000, SMALL = 320;
async function decode(blob) {
  const url = URL.createObjectURL(blob), im = new Image(); im.src = url;
  try { await im.decode(); return im; } catch { throw new Error('這張照片的格式打不開，換成 JPG 或 PNG 再試一次。'); } finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
}
function shrink(im, max) { const w = im.naturalWidth || 800, h = im.naturalHeight || 800, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; }
const bake = (c, type) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('這張照片太大，這台裝置存不下來。'))), type, 0.86));
const seeThrough = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true; return false; };
/** 這張是哪一天拍的：先看照片自己的紀錄，再看檔名，都沒有就不知道 */
export async function takenOn(file) { try { const t = (await exifDate(await readAt(file, 0, 131072))) || nameDate(file.name); return t ? dateOf(t) : null; } catch { return null; } }

/** 存一張照片，回傳元素要用的欄位 */
export async function keepPhoto(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error(`「${file.name || '這個檔案'}」不是照片。`);
  const im = await decode(file), small = shrink(im, SMALL), big = shrink(im, BIG), type = !/jpe?g/.test(file.type) && seeThrough(small) ? 'image/png' : 'image/jpeg', base = (file.name || '照片').replace(/\.\w+$/, '');
  const [blob, poster, taken] = await Promise.all([bake(big, type).then((b) => blobs.put(b, { name: base + (type === 'image/png' ? '.png' : '.jpg') })), bake(small, type).then((b) => blobs.put(b, { name: base + ' 縮圖' })), takenOn(file)]);
  return { blob, poster, iw: big.width, ih: big.height, taken };
}
/** 一次存好幾張。打不開的跳過，最後一起說 */
export async function keepPhotos(files, onStep) { const ok = [], bad = []; for (const f of files) { try { ok.push(await keepPhoto(f)); } catch (e) { bad.push(e.message); } onStep?.(ok.length + bad.length, files.length); } return { ok, bad }; }
/** 已經在芝芝裡的照片（檔案櫃、筆記）：檔案不用再存一份，只補一張縮圖 */
export async function borrowPhoto(id) { const b = await blobs.blob(id); if (!b) throw new Error('這張照片不在這台裝置上，先在原本的裝置同步一次。'); const im = await decode(b), c = shrink(im, SMALL); return { blob: id, poster: await blobs.put(await bake(c, seeThrough(c) ? 'image/png' : 'image/jpeg'), { name: '縮圖' }), iw: im.naturalWidth, ih: im.naturalHeight }; }

// ---------- 放到頁面上 ----------
const HEAVY = { text: 3, photo: 2.4, cal: 3, table: 3, track: 2, stamp: 1.4, sticker: 1.2, pad: 2, ink: 1.2 };
/** 寫字的格子通常比寫的字高很多，只避開真的有字的那幾行 */
const deep = (e) => (e.t === 'text' && e.text && !e.bg && !e.vert ? Math.min(e.h, roughLines(e.text, e.w - 2 * (e.px || 0) - (e.mark ? 23 : 0), e.size) * e.lh + 6) : e.h);
/** 找一塊比較空的地方：越少蓋到別的越好，一樣空的話靠近中間 */
export function freeSpot(page, w, h) {
  const list = (page.elements || []).filter((e) => !e.hide && HEAVY[e.t]).map((e) => [e.x, e.y, e.x + e.w, e.y + deep(e), e.t === 'text' && !e.text && !e.auto ? 0.5 : HEAVY[e.t]]); let best = null;
  for (let y = 18; y <= Math.max(18, 546 - h); y += 14) for (let x = 18; x <= Math.max(18, 382 - w); x += 14) {
    let cost = Math.hypot(x + w / 2 - 200, y + h / 2 - 290) * 0.6; for (const [a, b, c, d, k] of list) cost += Math.max(0, Math.min(x + w, c) - Math.max(x, a)) * Math.max(0, Math.min(y + h, d) - Math.max(y, b)) * k * 0.05;
    if (!best || cost < best[0]) best = [cost, x, y];
  }
  return { x: best[1], y: best[2] };
}
/** 新貼上的一張照片：照那個風格的相框，微微歪一點 */
export function photoEl(page, p, i = 0, at) {
  const st = styleOf(page.style), frame = st.frames[i % st.frames.length] === 'none' ? 'white' : st.frames[i % st.frames.length], ratio = Math.min(1.5, Math.max(0.66, (p.iw || 4) / (p.ih || 3))), w = ratio >= 1 ? 168 : 132, h = Math.round((w - 12) / ratio) + (frame === 'polaroid' ? 40 : 12);
  const pos = at ? { x: Math.max(4, Math.min(396 - w, at.x - w / 2)), y: Math.max(4, Math.min(556 - h, at.y - h / 2)) } : freeSpot(page, w, h);
  return { id: elId(), t: 'photo', ...pos, w, h, r: [-2.2, 1.8, -1.2, 2.6][i % 4], frame, blob: p.blob, poster: p.poster, iw: p.iw, ih: p.ih };
}
/** 頁面上最高的一段空白（整頁寬）。寫字的格子只算真的有字的部分 */
function freeBand(page) {
  const busy = (page.elements || []).filter((e) => !e.hide && HEAVY[e.t] && !(e.t === 'text' && !e.text && !e.auto)).map((e) => [e.y, e.y + deep(e)]).sort((a, b) => a[0] - b[0]); let y = 24, best = null;
  for (const [a, b] of [...busy, [540, 540]]) { if (a - y > (best?.[3] || 0)) best = [30, y + 10, 340, a - y - 20]; y = Math.max(y, b); } return best;
}
/** 先填滿版型上空著的照片位置，剩下的貼在空的地方；好幾張一起放時排成一組 */
export function placePhotos(page, photos, { slot, at } = {}) {
  const rest = photos.slice(); let list = page.elements.map((e) => { const mine = slot ? e.id === slot : e.t === 'photo' && !e.blob && !e.hide; if (!mine || !rest.length) return e; const { taken, ...p } = rest.shift(); return { ...e, ...p, fit: undefined }; });
  if (slot) list = list.map((e) => { if (e.t !== 'photo' || e.blob || e.hide || !rest.length) return e; const { taken, ...p } = rest.shift(); return { ...e, ...p }; });
  const band = rest.length > 1 && !at && freeBand({ ...page, elements: list });
  if (band && band[3] > 120) { const st = styleOf(page.style), frame = st.frames.find((x) => x !== 'none' && x !== 'circle') || 'white'; arrange(rest.length > 3 ? 'rows' : 'columns', rest.slice(0, 9), band, { gap: 8, seed: list.length }).forEach((b, i) => { const { taken, ...p } = rest[i]; list = [...list, { id: elId(), t: 'photo', ...b, frame: b.frame && b.frame !== 'none' ? b.frame : frame, ...p }]; }); rest.splice(0, 9); }
  rest.forEach((p, i) => { list = [...list, photoEl({ ...page, elements: list }, p, i, i ? null : at)]; }); return list;
}
