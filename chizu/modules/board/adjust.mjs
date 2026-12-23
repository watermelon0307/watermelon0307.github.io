// 圖片的調整：畫面上用濾鏡（原圖不動），匯出時照同一套算式烤進去。
export const STEPS = [0, 2, 3, 4, 5, 7];
export const GRIDS = [{ v: '', label: '沒有' }, { v: 'thirds', label: '三分' }, { v: 'nine', label: '九宮' }, { v: 'own', label: '自訂' }];
export const adjOf = (n) => ({ light: 0, contrast: 0, blur: 0, steps: 0, ...(n.data.adj || {}) });
export const plain = (n) => { const a = adjOf(n); return !a.light && !a.contrast && !a.blur && !a.steps; };
const blurPx = (a, n) => (a.blur / 100) * Math.min(n.w, n.h) * 0.075;
/** 畫面上的 CSS 濾鏡。順序是先糊再分階，才會是大塊面而不是雜點 */
export function cssOf(n) { const a = adjOf(n); return [a.light && `brightness(${1 + a.light / 100})`, a.contrast && `contrast(${1 + a.contrast / 100})`, a.blur && `blur(${blurPx(a, n).toFixed(2)}px)`, a.steps && `url(#rb-steps-${a.steps})`].filter(Boolean).join(' '); }
export function gridOf(n) { const g = n.data.grid; return !g ? null : g === 'thirds' ? { cols: 3, rows: 3 } : g === 'nine' ? { cols: 9, rows: 9, main: 3 } : { cols: Math.max(1, Math.min(40, g.cols || 4)), rows: Math.max(1, Math.min(40, g.rows || 4)) }; }

function blurOnce(src, dst, w, h, r) { const k = 1 / (r * 2 + 1); for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) { let s = 0; const at = (x) => src[(y * w + Math.max(0, Math.min(w - 1, x))) * 4 + c]; for (let x = -r; x <= r; x++) s += at(x); for (let x = 0; x < w; x++) { dst[(x * h + y) * 4 + c] = s * k; s += at(x + r + 1) - at(x - r); } } for (let i = 0; i < w * h; i++) dst[((i % w) * h + Math.floor(i / w)) * 4 + 3] = src[i * 4 + 3]; }
/** 直接改像素。r：模糊半徑（像素） */
export function bakePixels(px, w, h, a, r = 0) {
  const light = 1 + a.light / 100, con = 1 + a.contrast / 100, table = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) table[i] = ((Math.min(255, i * light) / 255 - 0.5) * con + 0.5) * 255; if (light !== 1 || con !== 1) for (let i = 0; i < px.length; i += 4) { px[i] = table[px[i]]; px[i + 1] = table[px[i + 1]]; px[i + 2] = table[px[i + 2]]; }
  if (r >= 0.5) { const R = Math.max(1, Math.round(r * 0.9)), t = new Uint8ClampedArray(px.length); for (let i = 0; i < 3; i++) { blurOnce(px, t, w, h, R); blurOnce(t, px, h, w, R); } }
  if (a.steps) { const n = a.steps; for (let i = 0; i < px.length; i += 4) { const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2], v = Math.round((Math.min(n - 1, Math.floor((l / 255) * n)) / (n - 1)) * 255); px[i] = px[i + 1] = px[i + 2] = v; } } return px;
}
/** 匯出用：調整過的圖烤成一張新的 */
export function bake(img, n, scale) { const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height, crop = n.data.crop || { w: 1, h: 1 }, k = Math.min(1, Math.max((n.w * scale) / (nw * crop.w), 0.05)), w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k)), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h); bakePixels(d.data, w, h, adjOf(n), blurPx(adjOf(n), n) * ((w * crop.w) / n.w)); g.putImageData(d, 0, 0); return { img: c, w, h }; }
