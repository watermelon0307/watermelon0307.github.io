// 圖片處理：讀圖、縮小、裁切、轉檔、拼貼、加邊框。都在這台裝置上做，不上傳。
import { readExif, stripJpeg, isJpeg } from './photo.mjs';
const MAX_AREA = 16.7e6;                                                                // iOS 的畫布上限，超過會變一片空白
export const TYPES = [{ v: 'image/jpeg', label: 'JPG', ext: 'jpg' }, { v: 'image/webp', label: 'WebP', ext: 'webp' }, { v: 'image/png', label: 'PNG', ext: 'png' }];
export async function readImage(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error(/heic|heif/i.test(file.type + file.name) ? '這個瀏覽器打不開 HEIC。用 iPhone 的 Safari 開，或在相機設定改成「最相容」。' : `「${file.name}」打不開，可能不是圖片或已經壞掉。`); }
  const head = new Uint8Array(await file.slice(0, 262144).arrayBuffer());
  return { id: Math.random().toString(36).slice(2), file, name: file.name, size: file.size, type: file.type, url, img, w: img.naturalWidth, h: img.naturalHeight, exif: isJpeg(head) ? readExif(head) : { any: false, gps: false, orientation: 1 } };
}
export const freeImage = (p) => URL.revokeObjectURL(p.url);
/** 建一張畫布；太大就等比縮到裝置畫得出來的大小 */
export function canvasOf(w, h, fill) { const k = Math.min(1, Math.sqrt(MAX_AREA / (w * h))), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.scale(k, k); g.imageSmoothingQuality = 'high'; if (fill) { g.fillStyle = fill; g.fillRect(0, 0, w, h); } return { c, g, k }; }
export const toFile = (c, type, quality) => new Promise((ok, no) => c.toBlob((b) => (!b ? no(new Error('這張圖太大，畫不出來。縮小一點再試。')) : b.type !== type ? no(new Error(`這個瀏覽器不會存 ${type.split('/')[1].toUpperCase()}，換一種格式。`)) : ok(b)), type, quality));
/** 縮小與轉檔。max 是最長邊，0 表示不縮 */
export async function shrink(p, { type, quality = .8, max = 0 }) {
  const as = type === 'same' ? (TYPES.some((t) => t.v === p.type) ? p.type : 'image/jpeg') : type, k = max ? Math.min(1, max / Math.max(p.w, p.h)) : 1, { c, g } = canvasOf(p.w * k, p.h * k, as === 'image/jpeg' ? '#ffffff' : null); g.drawImage(p.img, 0, 0, p.w * k, p.h * k);
  const blob = await toFile(c, as, quality); return { blob, w: c.width, h: c.height, type: as };
}
export async function cut(p, box, { type = 'image/png', turn = 0, quality = .92 } = {}) { const w = box.w * p.w, h = box.h * p.h, side = turn % 180 !== 0, { c, g } = canvasOf(side ? h : w, side ? w : h, type === 'image/jpeg' ? '#ffffff' : null); g.translate((side ? h : w) / 2, (side ? w : h) / 2); g.rotate((turn * Math.PI) / 180); g.drawImage(p.img, box.x * p.w, box.y * p.h, w, h, -w / 2, -h / 2, w, h); return { blob: await toFile(c, type, quality), w: c.width, h: c.height }; }
/** 拿掉藏在照片裡的位置與相機資料。JPG 不用重新壓縮，畫質不變；方向靠 EXIF 記的才要重畫 */
export async function clean(p) { const b = new Uint8Array(await p.file.arrayBuffer()); if (isJpeg(b) && (p.exif.orientation || 1) === 1) return { blob: new Blob([stripJpeg(b)], { type: 'image/jpeg' }), w: p.w, h: p.h, exact: true }; return shrink(p, { type: 'same', quality: .95 }); }
function cover(g, img, x, y, w, h, r) { const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / k, sh = h / k; g.save(); g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.clip(); g.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h); g.restore(); }
/** 拼貼：way 'grid' 格子、'row' 排一列、'column' 接成長圖 */
export function collage(list, { way = 'grid', gap = 16, radius = 0, bg = '#ffffff', edge = 1600, cols = 0 }) {
  if (way === 'column') { const w = Math.min(edge, Math.max(...list.map((p) => p.w))), hs = list.map((p) => (p.h * (w - gap * 2)) / p.w), H = hs.reduce((a, b) => a + b, 0) + gap * (list.length + 1), { c, g } = canvasOf(w, H, bg); let y = gap; list.forEach((p, i) => { cover(g, p.img, gap, y, w - gap * 2, hs[i], radius); y += hs[i] + gap; }); return c; }
  if (way === 'row') { const h = Math.min(edge * .6, Math.max(...list.map((p) => p.h))), ws = list.map((p) => (p.w * (h - gap * 2)) / p.h), W = ws.reduce((a, b) => a + b, 0) + gap * (list.length + 1), { c, g } = canvasOf(W, h, bg); let x = gap; list.forEach((p, i) => { cover(g, p.img, x, gap, ws[i], h - gap * 2, radius); x += ws[i] + gap; }); return c; }
  const n = cols || Math.ceil(Math.sqrt(list.length)), rows = Math.ceil(list.length / n), cell = (edge - gap * (n + 1)) / n, { c, g } = canvasOf(edge, rows * cell + gap * (rows + 1), bg);
  list.forEach((p, i) => { const r = Math.floor(i / n), last = r === rows - 1 ? list.length - r * n : n, w = (edge - gap * (last + 1)) / last; cover(g, p.img, gap + (i - r * n) * (w + gap), gap + r * (cell + gap), w, cell, radius); }); return c;
}
/** 邊框：ratio 給 '1:1' 會補成那個比例；拍立得下面留寬一點 */
export function framed(p, { color = '#ffffff', size = 6, radius = 0, ratio = '', polaroid = false }) {
  const m = (Math.max(p.w, p.h) * size) / 100, foot = polaroid ? m * 3 : m; let W = p.w + m * 2, H = p.h + m + foot; if (ratio) { const [a, b] = ratio.split(':').map(Number), want = a / b; if (W / H < want) W = H * want; else H = W / want; }
  const { c, g } = canvasOf(W, H, color), top = polaroid && !ratio ? m : (H - p.h - foot + m) / 2; cover(g, p.img, (W - p.w) / 2, top, p.w, p.h, (Math.min(p.w, p.h) * radius) / 100); return c;
}
