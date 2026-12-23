// 修圖的配方：原圖不動，只記「轉幾度、裁哪裡、調多少」，要看的時候再算出來。
export const PLAIN = { turn: 0, flip: false, tilt: 0, crop: null, look: 'none', amount: 1, light: 0, contrast: 0, shade: 0, warm: 0, color: 0, fade: 0, grain: 0, edge: 0 };
// 每一種都是同一組數字，split 是暗部與亮部各偏什麼顏色
export const LOOKS = [
  { id: 'none', name: '原圖' }, { id: 'cream', name: '奶油', light: 0.07, contrast: -0.12, fade: 0.14, warm: 0.16, color: -0.06, split: [[96, 74, 58], [255, 240, 208], 0.16] }, { id: 'film', name: '底片', contrast: 0.1, fade: 0.1, color: -0.06, grain: 0.3, split: [[20, 62, 74], [255, 216, 164], 0.24] },
  { id: 'dawn', name: '清晨', light: 0.09, contrast: -0.06, warm: -0.16, color: -0.04, fade: 0.06 }, { id: 'gold', name: '午後', light: 0.04, contrast: 0.05, warm: 0.3, color: 0.06, split: [[86, 50, 34], [255, 206, 136], 0.18] }, { id: 'clear', name: '晴朗', light: 0.05, contrast: 0.13, warm: -0.05, color: 0.2 },
  { id: 'faded', name: '褪色', contrast: -0.2, fade: 0.26, warm: 0.07, color: -0.3 }, { id: 'rain', name: '雨天', light: -0.03, contrast: 0.05, warm: -0.22, color: -0.32, split: [[38, 58, 88], [226, 236, 240], 0.16] }, { id: 'mono', name: '黑白', mono: true, contrast: 0.16 }, { id: 'silver', name: '銀灰', mono: true, contrast: -0.08, fade: 0.16, warm: 0.1, grain: 0.2 }
];
export const lookOf = (id) => LOOKS.find((l) => l.id === id) || LOOKS[0];
export const isPlain = (r) => Object.keys(PLAIN).every((k) => (k === 'amount' ? true : JSON.stringify(r?.[k] ?? PLAIN[k]) === JSON.stringify(PLAIN[k])));
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

/** 風格＋自己調的，加成一組要用的數字 */
export function sumOf(r) { const l = lookOf(r.look), a = l.id === 'none' ? 0 : r.amount ?? 1, k = (n) => (l[n] || 0) * a + (r[n] || 0); return { light: k('light'), contrast: k('contrast'), shade: k('shade'), warm: k('warm'), color: k('color'), fade: k('fade'), grain: k('grain'), edge: k('edge'), mono: l.mono ? a : 0, split: l.split && a ? [l.split[0], l.split[1], l.split[2] * a] : null }; }
/** 明暗曲線：256 格的對照表 */
export function curveOf({ light, contrast, shade, fade }) {
  const t = new Float32Array(256); for (let i = 0; i < 256; i++) {
    let v = i / 255; if (light) v = light > 0 ? 1 - (1 - v) ** (1 + light * 1.5) : v ** (1 - light * 1.5); if (shade) { const w = (1 - v) ** 3; v += shade * w * 0.42 * (shade > 0 ? 1 : v * 2); }
    if (contrast) { const s = v * v * (3 - 2 * v); v = contrast > 0 ? v + (s - v) * contrast * 1.5 : v + (0.5 - v) * -contrast * 0.62; } if (fade) v = v * (1 - fade * 0.26) + fade * 0.17; t[i] = clamp(v);
  } return t;
}
/** 直接改 ImageData 的顏色 */
export function tint(img, r) {
  const s = sumOf(r); if (!Object.entries(s).some(([, v]) => (Array.isArray(v) ? v[2] : v))) return img; const { data: d, width: w, height: h } = img, cv = curveOf(s), sat = clamp(1 + s.color, 0, 2.4), wr = 1 + s.warm * 0.17, wb = 1 - s.warm * 0.19, sp = s.split, cx = w / 2, cy = h / 2, far = cx * cx + cy * cy; let seed = 48271;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    let a = cv[d[i]] * wr, b = cv[d[i + 1]], c = cv[d[i + 2]] * wb; const y = a * 0.299 + b * 0.587 + c * 0.114, k = s.mono ? sat * (1 - s.mono) : sat; a = y + (a - y) * k; b = y + (b - y) * k; c = y + (c - y) * k;
    if (s.mono && s.warm) { a += s.warm * 0.12 * s.mono; c -= s.warm * 0.12 * s.mono; }
    if (sp) { const hi = y > 1 ? 1 : y, lo = 1 - hi, q = sp[2]; a += ((sp[0][0] * lo + sp[1][0] * hi) / 255 - y) * q; b += ((sp[0][1] * lo + sp[1][1] * hi) / 255 - y) * q; c += ((sp[0][2] * lo + sp[1][2] * hi) / 255 - y) * q; }
    if (s.edge) { const dx = (p % w) - cx, dy = ((p / w) | 0) - cy, z = 1 - s.edge * 0.75 * ((dx * dx + dy * dy) / far) ** 1.4; a *= z; b *= z; c *= z; } if (s.grain) { seed = (seed * 16807) % 2147483647; const n = (seed / 2147483647 - 0.5) * s.grain * 0.16; a += n; b += n; c += n; }
    d[i] = a * 255; d[i + 1] = b * 255; d[i + 2] = c * 255;
  } return img;
}
/** 轉正之後的寬高（還沒裁） */
export const frameOf = (w, h, r) => (r.turn % 2 ? [h, w] : [w, h]);
/** 斜著轉的時候要放大多少，四個角才不會露出空白 */
export const coverOf = (w, h, deg) => { const a = (Math.abs(deg) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return Math.max((w * c + h * s) / w, (w * s + h * c) / h); };
/** 裁出指定比例、最大、置中的一塊 → [x, y, w, h]（0～1） */
export function cropTo(W, H, ratio) { if (!ratio) return null; const k = W / H, w = k > ratio ? ratio / k : 1, h = k > ratio ? 1 : k / ratio; return [(1 - w) / 2, (1 - h) / 2, w, h]; }
/** 拖裁切框：part 是 'move' 或角落 'nw' 'ne' 'sw' 'se'，ratio 是畫面上的寬高比（null＝自由） */
export function dragCrop([x, y, w, h], part, dx, dy, ratio, min = 0.08) {
  if (part === 'move') return [clamp(x + dx, 0, 1 - w), clamp(y + dy, 0, 1 - h), w, h];
  const left = part[1] === 'w', top = part[0] === 'n', fx = left ? x + w : x, fy = top ? y + h : y; let nw = clamp(w + (left ? -dx : dx), min, left ? fx : 1 - fx), nh = clamp(h + (top ? -dy : dy), min, top ? fy : 1 - fy);
  if (ratio) { nh = nw / ratio; const room = top ? fy : 1 - fy; if (nh > room) { nh = room; nw = nh * ratio; } } return [left ? fx - nw : fx, top ? fy - nh : fy, nw, nh];
}
/** 依配方畫出來 → canvas。whole：不裁，裁切畫面用 */
export function render(bmp, r, { max = Infinity, whole = false, color = true } = {}) {
  const [W, H] = frameOf(bmp.width, bmp.height, r), [cx, cy, cw, ch] = whole || !r.crop ? [0, 0, 1, 1] : r.crop, k = Math.min(1, max / Math.max(W * cw, H * ch), Math.sqrt(16.6e6 / (W * cw * H * ch)));            // iPhone 的畫布最多一千六百多萬像素
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(W * cw * k)), height: Math.max(1, Math.round(H * ch * k)) }), g = c.getContext('2d', { willReadFrequently: true }), z = coverOf(W, H, r.tilt || 0); g.imageSmoothingQuality = 'high';
  g.setTransform(k, 0, 0, k, -cx * W * k, -cy * H * k); g.translate(W / 2, H / 2); g.rotate(((r.tilt || 0) * Math.PI) / 180); g.scale(z, z); g.rotate((r.turn * Math.PI) / 2); g.scale(r.flip ? -1 : 1, 1); g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2); g.setTransform(1, 0, 0, 1, 0, 0);
  if (color) g.putImageData(tint(g.getImageData(0, 0, c.width, c.height), r), 0, 0); return c;
}
