// 像素畫的紙和筆：圖都是在這裡一點一點算出來的，不載圖檔。除了 canvas() 之外不碰 DOM，所以測試和預覽在 Node 也能畫。
// 顏色是 Uint32（ABGR，跟 ImageData 的記憶體一樣）；一組色由暗到亮排成陣列，光一律從左上來。
const memo = new Map();
/** '#8FB573' → 數字；第二個參數是透明度 0–255 */
export function col(s, a = 255) {
  if (typeof s === 'number') return s; const k = s + a; let c = memo.get(k);
  if (c === undefined) { const n = parseInt(s.slice(1), 16); c = ((a << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; memo.set(k, c); }
  return c;
}
/** 一組色：ramp('#暗', …, '#亮') */
export const ramp = (...list) => list.map((c) => col(c));
export function mix(a, b, t) {
  const f = (s) => { const x = (a >>> s) & 255, y = (b >>> s) & 255; return Math.round(x + (y - x) * t); };
  return (((f(24) << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0);
}
/** 整組色往某個顏色靠 */
export const lean = (r, to, t) => r.map((c) => mix(c, col(to), t));

/** 可以重來的亂數：同一個種子永遠同一串 */
export function dice(seed) {
  let s = typeof seed === 'number' ? seed >>> 0 : hashOf(seed);
  const next = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.int = (a, b) => a + Math.floor(next() * (b - a + 1)); next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}
export function hashOf(text) { let h = 0x811C9DC5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); } h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); return (h ^ (h >>> 13)) >>> 0; }
export function at2(x, y, seed = 0) { let h = Math.imul(x | 0, 0x1F1F1F1F) ^ Math.imul(y | 0, 0x3C6EF372) ^ seed; h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D); h = Math.imul(h ^ (h >>> 12), 0x297A2D39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
/** 平滑的雜訊 0–1：地面的明暗、池子的邊、樹冠的形狀都靠它，所以看不出重複 */
export function noise(x, y, seed = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = at2(x0, y0, seed), b = at2(x0 + 1, y0, seed), c = at2(x0, y0 + 1, seed), d = at2(x0 + 1, y0 + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const B8 = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
/** 網點的門檻 0–1：漸層用疏密表示，不用半透明 */
export const bayer = (x, y) => (B8[(y & 7) * 8 + (x & 7)] + .5) / 64;

const LX = -.5, LY = -.64, LZ = .58;
/** 照受光多少挑一組色裡的哪一個 */
const pick = (r, d, lift = 0) => r[Math.max(0, Math.min(r.length - 1, Math.floor((d + .42 + lift) / 1.36 * r.length)))];

export class Px {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  set(x, y, c) { x |= 0; y |= 0; if (c && x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c); return this; }
  row(x0, x1, y, c) { for (let i = x0; i <= x1; i++) this.set(i, y, c); return this; }
  column(x, y0, y1, c) { for (let j = y0; j <= y1; j++) this.set(x, j, c); return this; }
  /** 對每一點算一次：fn(x, y, 現在的顏色) → 新的顏色（0 不動） */
  each(fn, x0 = 0, y0 = 0, x1 = this.w, y1 = this.h) { for (let y = Math.max(0, y0); y < Math.min(this.h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(this.w, x1); x++) { const c = fn(x, y, this.d[y * this.w + x]); if (c) this.d[y * this.w + x] = c; } return this; }
  line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) { this.set(x0, y0, c); if (x0 === x1 && y0 === y1) return this; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  /** 折線；c 可以是陣列（從頭到尾分段換色） */
  path(points, c) { const n = points.length - 1; for (let i = 0; i < n; i++) this.line(...points[i], ...points[i + 1], Array.isArray(c) ? c[Math.min(c.length - 1, Math.floor(i / n * c.length))] : c); return this; }
  /** 實心橢圓，圓心是連續座標（像素中心在 .5） */
  ell(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const u = (x + .5 - cx) / rx, v = (y + .5 - cy) / ry; if (u * u + v * v <= 1) this.set(x, y, typeof c === 'function' ? c(x, y, u, v) : c); }
    return this;
  }
  /** 有立體感的球：r 由暗到亮。rough＝邊緣的毛躁（樹冠、菜球用） */
  ball(cx, cy, rx, ry, r, { lift = 0, rough = 0, seed = 0, grain = 0 } = {}) {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
      const u = (x + .5 - cx) / rx, v = (y + .5 - cy) / ry, q = u * u + v * v, lim = 1 + (rough ? (at2(x, y, seed) - .5) * rough : 0);
      if (q > lim) continue; const z = Math.sqrt(Math.max(0, 1 - q)); this.set(x, y, pick(r, u * LX + v * LY + z * LZ + (grain ? (at2(x >> 1, y, seed + 7) - .5) * grain : 0), lift));
    }
    return this;
  }
  /** 多邊形填色 */
  poly(pts, c) {
    let a = Infinity, b = -Infinity; for (const p of pts) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); }
    for (let y = Math.floor(a); y <= Math.ceil(b); y++) { const xs = [], m = y + .5; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; if ((y0 <= m && y1 > m) || (y1 <= m && y0 > m)) xs.push(x0 + (m - y0) / (y1 - y0) * (x1 - x0)); } xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) this.set(x, y, typeof c === 'function' ? c(x, y) : c); }
    return this;
  }
  /** 一片葉子：從柄 (x0,y0) 到尖 (x1,y1)，最寬 w。左上半邊亮、右下半邊暗，中間一條脈。
      fat＝最寬的地方在哪（0 靠柄、1 靠尖）；cut＝壓在別的葉子上時，沿著邊留一道暗縫，葉子才一片一片分得開 */
  leaf(x0, y0, x1, y1, w, r, { fat = .45, vein = true, lift = 0, cut = false } = {}) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, px = -uy, py = ux, up = px * LX + py * LY > 0 ? 1 : -1, n = r.length, k = Math.log(.5) / Math.log(Math.max(.05, fat));
    const R = w + 1; for (let y = Math.floor(Math.min(y0, y1) - R); y <= Math.max(y0, y1) + R; y++) for (let x = Math.floor(Math.min(x0, x1) - R); x <= Math.max(x0, x1) + R; x++) {
      const qx = x + .5 - x0, qy = y + .5 - y0, t = (qx * ux + qy * uy) / L; if (t < 0 || t > 1) continue; const d = qx * px + qy * py, hw = w / 2 * Math.sin(Math.PI * Math.pow(t, k)); if (Math.abs(d) > hw + .25) { if (cut && Math.abs(d) < hw + 1.2 && this.get(x, y)) this.set(x, y, r[0]); continue; }
      let i = d * up > .35 ? n - 2 : d * up < -.35 ? 1 : Math.max(1, n - 3); if (d * up > hw * .55 && t > .2 && t < .85) i = n - 1; if (d * up < -hw * .6) i = 0; if (vein && w > 3 && Math.abs(d) < .5 && t < .8) i = Math.max(0, n - 4);
      this.set(x, y, r[Math.max(0, Math.min(n - 1, i + lift))]);
    }
    return this;
  }
  /** 字畫成的小圖：rows 每個字元查 map 的顏色，空白與 . 不畫 */
  stamp(x, y, rows, map, { flip = false } = {}) { rows.forEach((s, j) => { for (let i = 0; i < s.length; i++) { const c = map[s[i]]; if (c) this.set(x + (flip ? s.length - 1 - i : i), y + j, c); } }); return this; }
  /** 蓋上另一張；flip 左右翻；swap(顏色)→新顏色 */
  put(src, x, y, { flip = false, swap = null } = {}) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < src.h; j++) { const ty = y + j; if (ty < 0 || ty >= this.h) continue; for (let i = 0; i < src.w; i++) { const c = src.d[j * src.w + (flip ? src.w - 1 - i : i)]; if (!c) continue; const tx = x + i; if (tx < 0 || tx >= this.w) continue; const k = ty * this.w + tx, a = c >>> 24, v = swap ? swap(c) : c; this.d[k] = a === 255 ? v : over(this.d[k], v, a / 255); } }
    return this;
  }
  /** 沿著外圍描一圈：在透明、緊鄰有顏色的點上色。fn(鄰居的顏色) → 線的顏色 */
  edge(fn, { diag = false } = {}) {
    const src = this.d.slice(), w = this.w, g = (x, y) => (x >= 0 && y >= 0 && x < w && y < this.h ? src[y * w + x] : 0);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < w; x++) { if (src[y * w + x]) continue; const c = g(x, y - 1) || g(x - 1, y) || g(x + 1, y) || g(x, y + 1) || (diag && (g(x - 1, y - 1) || g(x + 1, y - 1) || g(x - 1, y + 1) || g(x + 1, y + 1))); if (c) this.d[y * w + x] = typeof fn === 'function' ? fn(c, x, y) : fn; }
    return this;
  }
  /** 最外圈的點換成深一點的同色系：圖才不會糊在草地上，又沒有死黑的框 */
  rim(to = '#33364E', t = .42) {
    const src = this.d.slice(), w = this.w, h = this.h, empty = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !(src[y * w + x] >>> 24);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = src[y * w + x]; if (!c) continue; const low = empty(x, y + 1) || empty(x + 1, y); if (low) this.d[y * w + x] = mix(c, col(to), t); else if (empty(x, y - 1) || empty(x - 1, y)) this.d[y * w + x] = mix(c, col(to), t * .38); }
    return this;
  }
  crop(x, y, w, h) { const o = new Px(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o.d[j * w + i] = this.get(x + i, y + j); return o; }
  copy() { const o = new Px(this.w, this.h); o.d.set(this.d); return o; }
  /** 有顏色的範圍 [x0, y0, x1, y1]（含） */
  bounds() { let a = this.w, b = this.h, c = -1, d = -1; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.d[y * this.w + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; }
  canvas() {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h; const x = c.getContext('2d'), im = x.createImageData(this.w, this.h);
    new Uint32Array(im.data.buffer).set(this.d); x.putImageData(im, 0, 0); return c;
  }
}
/** 半透明疊上去 */
function over(b, c, t) {
  const ba = b >>> 24; if (!ba) return c; const out = mix(b | 0xff000000, c | 0xff000000, t) & 0xffffff, a = Math.min(255, Math.round((c >>> 24) + ba * (1 - t)));
  return ((a << 24) | out) >>> 0;
}
