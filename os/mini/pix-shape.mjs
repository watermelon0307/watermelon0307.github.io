// 像素零件：圓團、線條、手排的小圖，疊成有明暗、有外框的小人物和小東西。寵物、作物、收藏的小東西都用這一套，看起來才像同一個人畫的。
// 一個零件先只記「第幾階明暗、哪一種材質」，疊上去的時候才換成顏色；後疊的壓在前面的上面，交界自動畫一條同色系的線。
import { Pix } from './pix.mjs';
export const W = 56, H = 56;                    // 畫布固定 56×56；小東西畫完再裁
const N = W * H, NONE = 9;

// ---------- 身體的零件 ----------
/** 一個零件：每一點有色階（0 亮 1 底 2 暗 3 線）和材質編號，最後才換成顏色 */
export class Part {
  constructor(cx = 0, cy = 0, rx = 1, ry = 1) { this.t = new Uint8Array(N).fill(NONE); this.m = new Uint8Array(N); this.b = { cx, cy, rx, ry }; }
  put(x, y, t = 1, m = 0) { if (x >= 0 && y >= 0 && x < W && y < H) { this.t[y * W + x] = t; this.m[y * W + x] = m; } return this; }
  each(fn) { const b = this.b; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (this.t[i] !== NONE) fn(i, (x + .5 - b.cx) / b.rx, (y + .5 - b.cy) / b.ry, x, y); } return this; }
  /** 花色：fn(u, v, x, y) 回傳材質編號就換掉；u、v 是 -1～1 的位置 */
  mark(fn) { return this.each((i, u, v, x, y) => { const m = fn(u, v, x, y); if (m >= 0) this.m[i] = m; }); }
  cut(fn) { return this.each((i, u, v, x, y) => { if (fn(u, v, x, y)) this.t[i] = NONE; }); }
}
// 光從左上來：右下留一道月牙形的暗面，左上一小塊亮
export const lit = (u, v, shine = true) => (((u + .2) / 1.04) ** 2 + ((v + .24) / 1.04) ** 2 > 1 ? 2 : shine && ((u + .44) / .3) ** 2 + ((v + .64) / .2) ** 2 < 1 ? 0 : 1);
/** 圓團。p 越大越方（2＝橢圓）；top、bot 讓上面或下面收窄 */
export function blob(cx, cy, rx, ry, m = 0, { p = 2.3, top = 0, bot = 0, shine = true } = {}) {
  const q = new Part(cx, cy, rx, ry);
  for (let y = Math.floor(cy - ry); y < cy + ry; y++) {
    const v = (y + .5 - cy) / ry; if (Math.abs(v) >= 1) continue;
    const w = Math.round(rx * (v < 0 ? 1 + top * v : 1 - bot * v) * (1 - Math.abs(v) ** p) ** (1 / p));
    for (let x = Math.round(cx) - w; x < Math.round(cx) + w; x++) q.put(x, y, lit((x + .5 - cx) / rx, v, shine), m);
  }
  return q;
}
/** 一列一列給半寬（身體） */
export function lathe(rows, cx, y0, m = 0) {
  const rx = Math.max(...rows), ry = rows.length / 2, q = new Part(cx, y0 + ry, rx, ry);
  rows.forEach((w, i) => { for (let x = cx - w; x < cx + w; x++) q.put(x, y0 + i, lit((x + .5 - cx) / rx, (i + .5 - ry) / ry, false), m); });
  return q;
}
/** 沿著幾個點畫一條有粗細的線（尾巴、手）。wide(0～1) 回傳那一段的半徑；q.s 記住每一點在第幾成 */
export function limb(pts, wide, m = 0) {
  const n = pts.length - 1, at = (i, j) => pts[Math.max(0, Math.min(n, i))][j], q = new Part(); let a = W, b = H, c = 0, d = 0; q.s = new Float32Array(N);
  for (let s = 0; s <= 1.0001; s += .015) {
    const k = Math.min(n - 1, Math.floor(s * n)), f = s * n - k, go = (j) => { const p0 = at(k - 1, j), p1 = at(k, j), p2 = at(k + 1, j), p3 = at(k + 2, j); return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3); };
    const x = go(0), y = go(1), r = typeof wide === 'function' ? wide(s) : wide;
    for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { const u = (i + .5 - x) / r, v = (j + .5 - y) / r; if (u * u + v * v > 1 || i < 0 || j < 0 || i >= W || j >= H) continue; q.put(i, j, u * .6 + v * .8 > .5 ? 2 : 1, m); q.s[j * W + i] = s; a = Math.min(a, i); b = Math.min(b, j); c = Math.max(c, i + 1); d = Math.max(d, j + 1); }
  }
  q.b = { cx: (a + c) / 2, cy: (b + d) / 2, rx: Math.max(1, (c - a) / 2), ry: Math.max(1, (d - b) / 2) }; return q;
}
/** 手排的小圖：數字＝色階，字母查 key → [材質, 色階] */
export function bit(rows, x0, y0, m = 0, { flip = false, key = {} } = {}) {
  const w = Math.max(...rows.map((r) => r.length)), q = new Part(x0 + w / 2, y0 + rows.length / 2, w / 2, rows.length / 2);
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '.' || c === ' ') return; const X = x0 + (flip ? w - 1 - x : x); if (key[c]) q.put(X, y0 + y, key[c][1], key[c][0]); else q.put(X, y0 + y, +c, m); }));
  return q;
}
/** 一層一層疊起來。後疊的零件壓在前面的上面時，交界畫一條同色系的線 */
export class Figure {
  constructor(mats, k) { this.mats = mats; this.k = k; this.p = new Pix(W, H); }
  add(part, line = 'd') {
    const d = this.p.d, T = ['l', 'b', 's', 'd'];
    if (line) { const old = d.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (part.t[i] === NONE) continue; for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) { const X = x + a, Y = y + b, j = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && part.t[j] === NONE && old[j]) d[j] = this.mats[part.m[i]][line]; } } }
    for (let i = 0; i < N; i++) if (part.t[i] !== NONE) d[i] = this.mats[part.m[i]][T[part.t[i]]];
    return this;
  }
  draw(rows, x0, y0, pal, flip = false) { const w = Math.max(...rows.map((r) => r.length)); rows.forEach((r, y) => [...r].forEach((c, x) => { if (pal[c]) this.p.set(x0 + (flip ? w - 1 - x : x), y0 + y, pal[c]); })); return this; }
  done() { return this.p.outline(this.k); }
}
