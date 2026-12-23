// 調整過的圖在畫面上怎麼呈現。一般的亮度、對比、色階用瀏覽器的濾鏡；
// 模糊自己算：濾鏡會把邊緣糊成透明，看大關係時反而干擾，手機上放很大時也很慢。
import { blobs } from '../../core/blobs.mjs';
import { cssOf, adjOf, plain, bake } from './adjust.mjs';
import { thumbOf } from '../sticky/paper.mjs';

const FAR = 160;                      // 遠看時的小圖
const sources = new Map();            // 檔案 → 已經解好的小圖，滑桿在動的時候不能每次重讀

export const screenFilter = (n) => (adjOf(n).blur ? '' : cssOf(n));

async function decode(blobId) {
  const url = await thumbOf(blobId, 640), img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
function sourceOf(blobId, ready) {
  const got = sources.get(blobId);
  if (got?.img) return got.img;
  if (!got) {
    if (sources.size > 80) sources.delete(sources.keys().next().value);
    const entry = { waiting: [ready] };
    sources.set(blobId, entry);
    decode(blobId).then((img) => { entry.img = img; entry.waiting.splice(0).forEach((f) => f()); }, () => { entry.waiting = []; });
  } else got.waiting.push(ready);
  return null;
}
/** 越糊需要的像素越少；有分階時邊界要清楚，多留一點 */
function sideFor(a, sliding) {
  const enough = (a.steps ? 14 : 6) / (a.blur * 0.00075);
  return Math.max(120, Math.min(sliding ? 320 : 640, enough));
}

/** 有模糊的圖：在原圖上面蓋一張算好的。el 是引擎給的節點內容 */
export function paintSoft(n, el, sliding) {
  const old = el.querySelector(':scope > .cv-image-clip > .rb-soft');
  if (!adjOf(n).blur || !n.data.blobId) { old?.remove(); el.classList.toggle('is-soft', false); return; }
  const img = sourceOf(n.data.blobId, () => paintSoft(n, el, sliding));
  if (img) requestAnimationFrame(() => putSoft(n, el, img, sliding));       // 引擎先把自己的框畫好，才有地方放
}
function putSoft(n, el, img, sliding) {
  const clip = el.querySelector(':scope > .cv-image-clip');
  if (!clip) return;
  const c = n.data.crop || { x: 0, y: 0, w: 1, h: 1 }, a = adjOf(n), side = sideFor(a, sliding);
  const key = JSON.stringify([n.data.blobId, a, c, Math.round(n.w / n.h * 100), side]);
  let canvas = clip.querySelector('.rb-soft');
  if (!canvas) { canvas = document.createElement('canvas'); canvas.className = 'rb-soft'; clip.append(canvas); }
  Object.assign(canvas.style, { width: n.w / c.w + 'px', height: n.h / c.h + 'px', left: (-c.x * n.w) / c.w + 'px', top: (-c.y * n.h) / c.h + 'px', filter: n.data.gray ? 'grayscale(1)' : '' });
  if (canvas.rbKey === key) return;
  canvas.rbKey = key;
  const made = bake(img, n, side / Math.max(n.w / c.w, n.h / c.h));
  Object.assign(canvas, { width: made.w, height: made.h });
  canvas.getContext('2d').drawImage(made.img, 0, 0);
  el.classList.add('is-soft');
}

// ── 遠看 ──
const far = new WeakMap();            // 節點改了就是新的物件，舊的自己消失
/** 縮到很小時引擎直接畫小圖，灰階和調整要先烤進去，不然遠看又變回彩色 */
export function farThumb(n, ready) {
  if (!n.data.gray && plain(n)) return undefined;
  if (far.has(n)) return far.get(n) || undefined;
  far.set(n, null);
  const img = sourceOf(n.data.blobId, () => { far.set(n, { image: small(n, sources.get(n.data.blobId).img) }); ready(); });
  if (img) far.set(n, { image: small(n, img) });
  return far.get(n) || undefined;
}
function small(n, img) {
  const c = n.data.crop || { w: 1, h: 1 }, made = bake(img, n, FAR / Math.max(n.w / c.w, n.h / c.h));
  if (n.data.gray) grayOut(made.img);
  return made.img;
}
export function grayOut(canvas) {
  const g = canvas.getContext('2d'), d = g.getImageData(0, 0, canvas.width, canvas.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2];
  g.putImageData(d, 0, 0);
}

/** 圖片裁切後留下的那一塊，照原本的顏色（取主色用） */
export async function cropped(n, side = 240) {
  const blob = await blobs.blob(n.data.blobId);
  if (!blob) throw new Error('這張圖不在這台裝置上');
  const img = await decode(n.data.blobId), c = n.data.crop || { x: 0, y: 0, w: 1, h: 1 };
  const w = img.naturalWidth * c.w, h = img.naturalHeight * c.h, k = Math.min(1, side / Math.max(w, h));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
  canvas.getContext('2d').drawImage(img, img.naturalWidth * c.x, img.naturalHeight * c.y, w, h, 0, 0, canvas.width, canvas.height);
  return canvas;
}
