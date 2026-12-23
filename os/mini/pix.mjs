// 像素畫的底子：一塊像素（Pix）、調色、外框、整數倍放大。共同寵物、像素農場、共享空間共用，不碰網路也不碰資料。
//
//   const p = sprite(['.kk.', 'kook', '.kk.'], { k: hex('#5b4636'), o: hex('#f0a860') });
//   show(canvas, p, { css: 6 });     // 一格像素＝6 CSS px，依螢幕密度用整數倍放大，邊緣不會糊
//
// 顏色一律是 Uint32（ABGR，跟 ImageData 同一個排法），0 ＝ 透明。這個檔在 Node 也能跑（看圖、測試用）。

export const hex = (s) => { const n = parseInt(s.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0; };
export const rgb = (c) => [c & 255, c >> 8 & 255, c >> 16 & 255];
export const pack = (r, g, b, a = 255) => (a << 24 | b << 16 | g << 8 | r) >>> 0;
const clamp = (x, a = 0, b = 255) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return pack(...p.map((v, i) => Math.round(v + (q[i] - v) * t))); };
export const alpha = (c, a) => (c & 0xFFFFFF | Math.round(a * 255) << 24) >>> 0;

// ---------- OKLCH：調亮調暗才不會變髒 ----------
const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const gam = (v) => clamp(Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)));
export function toLch(c) {
  const [r, g, b] = rgb(c).map(lin);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A) * 180 / Math.PI];
}
export function lch(L, C, H) {
  const h = H * Math.PI / 180;
  for (let i = 0; ; i++, C *= .92) {
    const A = C * Math.cos(h), B = C * Math.sin(h), l = (L + .3963377774 * A + .2158037573 * B) ** 3, m = (L - .1055613458 * A - .0638541728 * B) ** 3, s = (L - .0894841775 * A - 1.291485548 * B) ** 3;
    const r = 4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, g = -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, b = -.0041960863 * l - .7034186147 * m + 1.707614701 * s;
    if (i > 20 || (Math.min(r, g, b) > -.002 && Math.max(r, g, b) < 1.002)) return pack(gam(r), gam(g), gam(b));
  }
}
const near = (h, to, by) => { const d = ((to - h + 540) % 360) - 180; return h + clamp(d, -by, by); };
/** 同一個顏色往亮（正）或往暗（負）走一階：亮的偏暖黃、暗的偏藍紫，像真的光 */
export function step(c, d, bend = 14) { const [L, C, H] = toLch(c); return lch(clamp(L + d, .08, .995), C * (d > 0 ? 1 - d * .9 : 1 + Math.min(.25, -d * .7)), C < .012 ? H : near(H, d > 0 ? 95 : 290, bend * Math.min(1, Math.abs(d) * 8))); }
/** 一組顏色：l 亮、b 底、s 暗、d 裡面的線、k 外框 */
export const ramp = (b, o = {}) => { const [L] = toLch(b); return { l: step(b, o.l ?? Math.min(.055, .99 - L)), b, s: step(b, -(o.s ?? .075)), d: step(b, -(o.d ?? .2), 22), k: step(b, -(o.k ?? Math.max(.34, L - .42)), 30) }; };

// ---------- 一塊像素 ----------
export class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[y * this.w + x]; }
  set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  clear() { this.d.fill(0); return this; }
  copy() { const p = new Pix(this.w, this.h); p.d.set(this.d); return p; }
  /** 疊上另一塊。flip 左右翻；map(顏色) 換色；半透明的會混色 */
  blit(src, x0, y0, { flip = false, map, under = false } = {}) {
    x0 |= 0; y0 |= 0;
    for (let y = 0; y < src.h; y++) { const Y = y0 + y; if (Y < 0 || Y >= this.h) continue;
      for (let x = 0; x < src.w; x++) { const X = x0 + (flip ? src.w - 1 - x : x); if (X < 0 || X >= this.w) continue;
        let c = src.d[y * src.w + x]; if (!(c >>> 24)) continue; if (map) c = map(c); const at = Y * this.w + X, o = this.d[at], a = c >>> 24;
        if (under && o >>> 24) continue; this.d[at] = a === 255 || !(o >>> 24) ? c : mix(o, c, a / 255) & 0xFFFFFF | o & 0xFF000000; this.d[at] >>>= 0; } }
    return this;
  }
  /** 外面描一圈：color 給顏色，或 (裡面那一點的顏色) => 顏色 */
  outline(color, diagonal = false) {
    const { w, h, d } = this, src = d.slice(), D = diagonal ? [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, 1], [-1, 0], [1, 0], [0, -1]];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (src[y * w + x] >>> 24) continue; for (const [i, j] of D) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const c = src[Y * w + X]; if (c >>> 24) { d[y * w + x] = typeof color === 'function' ? color(c) : color; break; } } }
    return this;
  }
  /** 有顏色的範圍 { x, y, w, h } */
  box() { let a = this.w, b = this.h, c = -1, e = -1; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.d[y * this.w + x] >>> 24) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } return c < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: a, y: b, w: c - a + 1, h: e - b + 1 }; }
  crop(x, y, w, h) { const p = new Pix(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.d[j * w + i] = this.get(x + i, y + j); return p; }
  tint(fn) { const p = new Pix(this.w, this.h); for (let i = 0; i < p.d.length; i++) if (this.d[i] >>> 24) p.d[i] = fn(this.d[i]); return p; }
}
/** 用字排出來的圖：每個字查 pal；'.' 和空白是透明 */
export function sprite(rows, pal) { const p = new Pix(Math.max(...rows.map((r) => r.length)), rows.length); rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.' && ch !== ' ' && pal[ch]) p.d[y * p.w + x] = pal[ch]; })); return p; }

// ---------- 放到畫面上 ----------
const pads = new WeakMap();
/** 畫進 canvas。css：一格像素幾 CSS px；會挑螢幕像素的整數倍，回傳實際用的 CSS px */
export function show(canvas, pix, { css = 4, dpr = globalThis.devicePixelRatio || 1, fill } = {}) {
  const k = Math.max(1, Math.round(css * dpr)), W = pix.w, H = pix.h;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const w = W * k / dpr + 'px', h = H * k / dpr + 'px'; if (canvas.style.width !== w) canvas.style.width = w; if (canvas.style.height !== h) canvas.style.height = h;
  let im = pads.get(canvas); if (!im || im.width !== W || im.height !== H) { im = new ImageData(W, H); im.u = new Uint32Array(im.data.buffer); pads.set(canvas, im); }
  im.u.set(pix.d); const g = canvas.getContext('2d'); if (fill) { g.fillStyle = fill; g.fillRect(0, 0, W, H); } g.putImageData(im, 0, 0); return k / dpr;
}
/** 變成一張離屏 canvas（要畫很多次、要疊在別的 canvas 上的時候用） */
export function bake(pix) { const c = document.createElement('canvas'); c.width = pix.w; c.height = pix.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pix.d.buffer.slice(0)), pix.w, pix.h), 0, 0); return c; }
/** 固定的亂數：同一個種子永遠一樣 */
export const seeded = (s) => { let a = 0; for (const c of String(s)) a = Math.imul(a ^ c.codePointAt(0), 0x5bd1e995) + 0x3c6ef372 | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
