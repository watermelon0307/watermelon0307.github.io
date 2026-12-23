// 衣服照片去背：從四邊往裡面淹，顏色和背景像的就變透明。平鋪在素色地板、床單或白牆上拍效果最好；
// 背景太花、衣服和背景太像時會說做不好，讓使用者留原圖，不硬做。
import { canvasOf, openImage, toBlob } from '../home/life/photo.mjs';

const MAX = 900, NEAR = 30, FAR = 58, STEP = 11;
const dist = (r1, g1, b1, r2, g2, b2) => { const m = (r1 + r2) / 2, r = r1 - r2, g = g1 - g2, b = b1 - b2; return Math.sqrt((2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * b * b) / 2; };

/** 四邊的顏色分成幾群：木地板、床單的明暗不會被當成別的東西 */
function backdrop(d, w, h) {
  const groups = [], add = (x, y) => { const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2]; let best = null, bd = 34; for (const q of groups) { const e = dist(q.r / q.n, q.g / q.n, q.b / q.n, r, g, b); if (e < bd) { bd = e; best = q; } } if (best) { best.r += r; best.g += g; best.b += b; best.n++; } else groups.push({ r, g, b, n: 1 }); };
  for (let x = 0; x < w; x += 3) { add(x, 1); add(x, h - 2); } for (let y = 0; y < h; y += 3) { add(1, y); add(w - 2, y); }
  const all = groups.reduce((n, q) => n + q.n, 0); return groups.filter((q) => q.n > all * 0.05).sort((a, b) => b.n - a.n).slice(0, 5).map((q) => [q.r / q.n, q.g / q.n, q.b / q.n, q.n / all]);
}
/** 直接改 ImageData 的透明度。回傳 { gone: 去掉的比例, box } */
export function cut(img) {
  const { data: d, width: w, height: h } = img, bg = backdrop(d, w, h), n = w * h, out = new Uint8Array(n), queue = new Int32Array(n); let head = 0, tail = 0;
  const far = (i) => { let best = 999; for (const q of bg) { const e = dist(q[0], q[1], q[2], d[i], d[i + 1], d[i + 2]); if (e < best) best = e; } return best; };
  const push = (p) => { if (!out[p]) { out[p] = 1; queue[tail++] = p; } };
  for (let x = 0; x < w; x++) { if (far(x * 4) < FAR) push(x); const p = (h - 1) * w + x; if (far(p * 4) < FAR) push(p); } for (let y = 0; y < h; y++) { const a = y * w, b = a + w - 1; if (far(a * 4) < FAR) push(a); if (far(b * 4) < FAR) push(b); }
  while (head < tail) {
    const p = queue[head++], x = p % w, i = p * 4, y = (p - x) / w;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) { if (q < 0 || out[q]) continue; const j = q * 4, e = far(j); if (e < NEAR || (e < FAR && dist(d[i], d[i + 1], d[i + 2], d[j], d[j + 1], d[j + 2]) < STEP)) push(q); }   // 慢慢變暗的影子也跟著走，遇到衣服的邊就停
  }
  let x0 = w, y0 = h, x1 = 0, y1 = 0, kept = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; if (out[p]) { d[p * 4 + 3] = 0; continue; } let edge = 0; if (x && out[p - 1]) edge++; if (x < w - 1 && out[p + 1]) edge++; if (y && out[p - w]) edge++; if (y < h - 1 && out[p + w]) edge++; if (edge) { d[p * 4 + 3] = edge > 2 ? 40 : 150; continue; } kept++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { gone: 1 - kept / n, box: kept ? [x0, y0, x1, y1] : null, bg };
}
/** 照片 → { blob, ok, why, hex } */
export async function cutOut(file) {
  const bmp = await openImage(file), k = Math.min(1, MAX / Math.max(bmp.width, bmp.height)), c = canvasOf(bmp.width * k, bmp.height * k), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  const img = g.getImageData(0, 0, c.width, c.height), r = cut(img), area = r.box ? (r.box[2] - r.box[0]) * (r.box[3] - r.box[1]) / (c.width * c.height) : 0;
  if (r.gone > 0.95 || area < 0.06) return { ok: false, why: '衣服和背景的顏色太像，分不出來。放在顏色不一樣的地方再拍一張。' };
  if (r.gone < 0.12) return { ok: false, why: '背景太花，去不乾淨。平鋪在素色的地板或床單上拍會比較好。' };
  g.putImageData(img, 0, 0); const [x0, y0, x1, y1] = r.box, pad = 6, w = Math.min(c.width, x1 + pad) - Math.max(0, x0 - pad), h = Math.min(c.height, y1 + pad) - Math.max(0, y0 - pad), out = canvasOf(w, h); out.getContext('2d').drawImage(c, Math.max(0, x0 - pad), Math.max(0, y0 - pad), w, h, 0, 0, w, h);
  return { ok: true, blob: await toBlob(out, 'image/png'), hex: mainHex(img, r.box) };
}
/** 衣服最主要的顏色：留下來的像素分成 16 階，挑最多的那一階平均 */
export function mainHex({ data: d, width: w }, [x0, y0, x1, y1]) {
  const bins = new Map(); for (let y = y0; y <= y1; y += 3) for (let x = x0; x <= x1; x += 3) { const i = (y * w + x) * 4; if (d[i + 3] < 255) continue; const k = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | d[i + 2] >> 5, b = bins.get(k) || [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3]++; bins.set(k, b); }
  const best = [...bins.values()].sort((a, b) => b[3] - a[3])[0]; return best ? '#' + best.slice(0, 3).map((v) => Math.round(v / best[3]).toString(16).padStart(2, '0')).join('') : null;
}
