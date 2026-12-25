// 像素畫的底：一格一格上色，沒有抗鋸齒、沒有半透明，放大只用整數倍。寵物屋、習慣島、專注小島共用。
// 規格（每一張都照這個，放在一起才像同一個世界）：光從左上來；描邊用那塊顏色自己的深色，不用黑線；一個材質四階：描邊、暗、主、亮。
//   const g = new Pix(48, 48); const fur = g.mat('#E8C08A');
//   g.part(rows(24, 10, [7, 9, 10]), fur, { rim: true });  g.px(20, 18, eye);  g.outline();  paint(ctx, g, x, y, k)
// 純函式，不碰 DOM（除了 paint 收到的 ctx），Node 也能跑。

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function hsl(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255, a = Math.max(r, g, b), i = Math.min(r, g, b), l = (a + i) / 2, d = a - i;
  if (!d) return [30, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)), h = a === r ? ((g - b) / d) % 6 : a === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, s, l];
}
export function hex(h, s, l) { const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); }
// 往暗走就往紫偏、往亮走就往黃偏：同一個顏色的影子和亮面才不會灰灰的
const toward = (h, to, by) => { const d = ((to - h + 540) % 360) - 180; return (h + clamp(d, -by, by) + 360) % 360; };
const cache = new Map();
/** 一個顏色 → [描邊, 暗, 主, 亮] */
export function ramp(c) {
  if (cache.has(c)) return cache.get(c); const [h, s, l] = hsl(c), dark = l < 0.28;
  const r = [hex(toward(h, 285, h > 20 && h < 200 ? 10 : 18), clamp(s * 0.34 + 0.1, 0, 0.42), dark ? l * 0.42 : clamp(l * 0.5, 0.14, 0.46)), hex(toward(h, 285, 12), clamp(s * 0.95 + 0.02, 0, 1), dark ? l * 0.72 : l - 0.045 - l * 0.09), c, hex(toward(h, 50, 10), clamp(s * 1.05, 0, 1), dark ? l + 0.09 : clamp(l + (1 - l) * 0.42, 0, 0.985))];
  cache.set(c, r); return r;
}

/** 左右對稱的形狀：cx 是中線（落在兩格之間），每列給半寬 */
export const rows = (cx, y, list) => list.map((n, i) => [y + i, cx - n, cx + n - 1]);
/** 每列自己給左右：[[x0, x1], …] */
export const spans = (y, list) => list.map(([a, b], i) => [y + i, a, b]);
export const box = (x, y, w, h) => Array.from({ length: h }, (_, i) => [y + i, x, x + w - 1]);
/** 圓角的塊：四個角各削掉幾格 */
export const pad = (x, y, w, h, c = 1) => box(x, y, w, h).map(([yy, a, b], i) => { const k = Math.max(0, c - Math.min(i, h - 1 - i)); return [yy, a + k, b - k]; });
/** 橢圓，一格一格的邊 */
export const oval = (cx, cy, rx, ry) => { const out = []; for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) { const k = 1 - ((y - cy) / ry) ** 2; if (k < 0) continue; const w = rx * Math.sqrt(k); out.push([y, Math.round(cx - w), Math.round(cx + w) - (Number.isInteger(cx) ? 1 : 0)]); } return out; };
/** 沿著點畫粗線（尾巴、耳朵、樹枝）：pts [[x, y, 粗], …] */
export function path(pts) { const out = []; for (let i = 0; i < pts.length - 1; i++) { const [x0, y0, a = 2] = pts[i], [x1, y1, b = a] = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) * 1.5)); for (let k = 0; k <= n; k++) { const t = k / n, r = a + (b - a) * t, x = Math.round(x0 + (x1 - x0) * t - r / 2), y = Math.round(y0 + (y1 - y0) * t - r / 2); for (let j = 0; j < Math.round(r); j++) { const c = r >= 4 && (j === 0 || j === Math.round(r) - 1) ? 1 : 0; out.push([y + j, x + c, x + Math.round(r) - 1 - c]); } } } return out; }
export const shift = (s, dx, dy) => s.map(([y, a, b]) => [y + dy, a + dx, b + dx]);
export const flip = (s, cx) => s.map(([y, a, b]) => [y, 2 * cx - 1 - b, 2 * cx - 1 - a]);

export class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.m = new Uint8Array(w * h); this.t = new Uint8Array(w * h); this.id = new Uint8Array(w * h); this.mats = [null]; this.by = new Map(); this.ids = 0; }
  mat(c) { const k = Array.isArray(c) ? c.join() : c; if (!this.by.has(k)) { this.by.set(k, this.mats.length); this.mats.push(Array.isArray(c) ? c : ramp(c)); } return this.by.get(k); }
  has(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.m[y * this.w + x] > 0; }
  px(x, y, m, t = 2) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = y * this.w + x; this.m[i] = m; this.t[i] = t; }
  /** 用字畫一小塊：key 是 { 字: [材質, 階] } */
  stamp(x, y, map, key) { map.forEach((r, j) => [...r].forEach((c, i) => { const k = key[c]; if (k) this.px(x + i, y + j, k[0], k[1] ?? 2); })); }
  /** 放一塊有明暗的形狀。flat 不打光；rim 蓋在別的東西上時，下緣壓一條深色；soft 只留暗面；keep 只畫在已經有東西的地方 */
  part(shape, m, { flat, rim, soft, keep, light = 2, dark = 2 } = {}) {
    const { w, h } = this, on = new Uint8Array(w * h), id = ++this.ids; for (const [y, a, b] of shape) if (y >= 0 && y < h) for (let x = Math.max(0, a); x <= Math.min(w - 1, b); x++) if (!keep || this.m[y * w + x]) on[y * w + x] = 1;
    const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && on[y * w + x];
    if (rim) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!on[i] && this.m[i] && (at(x, y - 1) || (at(x - 1, y) && !at(x, y + 1)))) this.t[i] = 0; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!on[i]) continue; let t = 2;
      if (!flat) { let u = 0, d = 0; while (u < 4 && at(x - (u + 1 >> 1), y - u - 1)) u++; while (d < 4 && at(x + (d + 1 >> 1), y + d + 1)) d++; if (d < dark) t = 1; else if (!soft && u < light) t = 3; }
      this.m[i] = m; this.t[i] = t; this.id[i] = id;
    }
    return id;
  }
  /** 換材質不換明暗：花紋。only 限定哪幾塊 */
  dye(m, fn, only) { const { w, h } = this; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (this.m[i] && (!only || only.includes(this.id[i])) && fn(x, y, this.id[i])) this.m[i] = m; } }
  /** 外框：空著、旁邊有東西的格子，用鄰居自己的深色 */
  outline(m) { const { w, h } = this, add = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (this.m[i]) continue; for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (this.has(x + dx, y + dy) && this.t[(y + dy) * w + x + dx] !== 9) { add.push([i, m || this.m[(y + dy) * w + x + dx]]); break; } } for (const [i, k] of add) { this.m[i] = k; this.t[i] = 0; } return this; }
  color(x, y) { const i = y * this.w + x; return this.m[i] ? this.mats[this.m[i]][this.t[i] === 9 ? 2 : this.t[i]] : null; }
  /** 併上另一張 */
  draw(o, dx = 0, dy = 0, mirror) { for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const i = y * o.w + (mirror ? o.w - 1 - x : x); if (o.m[i]) this.px(x + dx, y + dy, this.mat(o.mats[o.m[i]]), o.t[i]); } return this; }
}
/** 同一列同顏色一次畫完，比一格一格快 */
export function paint(ctx, g, x = 0, y = 0, k = 1, mirror) {
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w;) { const c = g.color(i, j); let n = 1; while (i + n < g.w && g.color(i + n, j) === c) n++; if (c) { ctx.fillStyle = c; ctx.fillRect(x + (mirror ? g.w - i - n : i) * k, y + j * k, n * k, k); } i += n; }
}
/** 固定的亂數：同一個種子永遠同一種花色 */
export const rand = (seed) => { let n = 2166136261; for (const c of String(seed)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return () => { n = (n + 0x6D2B79F5) >>> 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** 一塊一塊的花斑：低頻雜訊，0–1 */
export function noise(seed, size = 6) { const r = rand(seed), G = 16, a = Array.from({ length: G * G }, r), at = (x, y) => a[((y % G + G) % G) * G + ((x % G + G) % G)], s = (t) => t * t * (3 - 2 * t); return (x, y) => { const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v), f = s(u - i), g = s(v - j); return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; }; }
