// 房間的畫法：等角 2:1 的像素圖。每件家具只寫幾個立體零件（方塊、圓柱、橢圓球、橫木），這裡對每個像素算一次光線碰到哪一面，
// 所以每件都能轉四面、前後關係逐像素都對、夜裡的燈真的照得到旁邊的東西。算過的圖會記著，平常只是把圖疊上去。
//
// 座標：x 往右下、y 往左下、z 往上。畫面 sx ＝ x − y，sy ＝ (x + y)/2 − z；同一個像素上的點差一個 t（往鏡頭的方向是 (1,1,1)），t 大的在前面。
import { hex, mix, ramp, step } from './pix.mjs';

// ---------- 材質 ----------
/** mat('#D9A06B')；f(x, y, z, n) 回傳要換的材質（或 null）當花紋；lit＝會發亮，晚上不變暗；2 是照片（真的照片另外疊上去） */
export const mat = (c, f = null, lit = false) => { const r = ramp(typeof c === 'string' ? hex(c) : c); return { t: [r.l, r.b, r.s, r.d], k: r.k, f, lit }; };
// ---------- 零件：hit(o, d) → 離鏡頭最近的那一點 { t, n } 或 null ----------
const E = 1e-6;
/** 方塊；cut 是多出來的斜面 [a,b,c,k]：只留 ax+by+cz ≤ k 的部分 */
export const B = (m, x, y, z, w, d, h, cut = []) => ({ m, hit(o, v) {
  let hi = Infinity, lo = -Infinity, n = null; const lim = [[x, x + w], [y, y + d], [z, z + h]];
  for (let i = 0; i < 3; i++) { const a = (lim[i][0] - o[i]) / v[i], b = (lim[i][1] - o[i]) / v[i], t1 = Math.max(a, b), t0 = Math.min(a, b); if (t1 < hi) { hi = t1; n = [0, 0, 0]; n[i] = v[i] > 0 ? 1 : -1; } if (t0 > lo) lo = t0; }
  for (const [a, b, c, k] of cut) { const s = a * o[0] + b * o[1] + c * o[2], g = a * v[0] + b * v[1] + c * v[2]; if (Math.abs(g) < E) { if (s > k) return null; continue; } const t = (k - s) / g; if (g > 0) { if (t < hi) { hi = t; const l = Math.hypot(a, b, c); n = [a / l, b / l, c / l]; } } else if (t > lo) lo = t; }
  return hi > lo + E ? { t: hi, n } : null;
} });
/** 直立的圓柱或圓台：底半徑 r、頂半徑 q */
export const Y = (m, cx, cy, z, r, h, q = r) => ({ m, hit(o, v) {
  const px = o[0] - cx, py = o[1] - cy, k = (q - r) / h, g = r + (o[2] - z) * k, A = v[0] ** 2 + v[1] ** 2 - (k * v[2]) ** 2, b = px * v[0] + py * v[1] - g * k * v[2], c = px * px + py * py - g * g, D = b * b - A * c; let best = null;
  if (D >= 0 && Math.abs(A) > E) for (const s of [1, -1]) { const t = (-b + s * Math.sqrt(D)) / A, Z = o[2] + t * v[2]; if (Z >= z && Z <= z + h && (!best || t > best.t)) { const X = px + t * v[0], W = py + t * v[1], l = Math.hypot(X, W, Math.hypot(X, W) * k) || 1; best = { t, n: [X / l, W / l, -k * Math.hypot(X, W) / l] }; } }
  const t = (z + h - o[2]) / v[2], X = px + t * v[0], W = py + t * v[1]; if (X * X + W * W <= q * q && (!best || t > best.t)) best = { t, n: [0, 0, 1] }; return best;
} });
/** 橢圓球 */
export const O = (m, cx, cy, cz, rx, ry = rx, rz = rx) => ({ m, hit(o, v) {
  const p = [(o[0] - cx) / rx, (o[1] - cy) / ry, (o[2] - cz) / rz], u = [v[0] / rx, v[1] / ry, v[2] / rz], a = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, b = p[0] * u[0] + p[1] * u[1] + p[2] * u[2], c = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - 1, D = b * b - a * c; if (D < 0) return null;
  const t = (-b + Math.sqrt(D)) / a, n = [(p[0] + t * u[0]) / rx, (p[1] + t * u[1]) / ry, (p[2] + t * u[2]) / rz], l = Math.hypot(...n); return { t, n: n.map((q) => q / l) };
} });
/** 橫著的圓木：沿 x（ax=0）或 y（ax=1），從 s 開始長 len */
export const L = (m, ax, s, len, c1, cz, r) => ({ m, hit(o, v) {
  const j = 1 - ax, p = o[j] - c1, q = o[2] - cz, a = v[j] ** 2 + v[2] ** 2, b = p * v[j] + q * v[2], c = p * p + q * q - r * r, D = b * b - a * c; let best = null;
  if (D >= 0) { const t = (-b + Math.sqrt(D)) / a, X = o[ax] + t * v[ax]; if (X >= s && X <= s + len) { const n = [0, 0, (q + t * v[2]) / r]; n[j] = (p + t * v[j]) / r; best = { t, n }; } }
  const e = v[ax] > 0 ? s + len : s, t = (e - o[ax]) / v[ax], P = p + t * v[j], Q = q + t * v[2]; if (P * P + Q * Q <= r * r && (!best || t > best.t)) { const n = [0, 0, 0]; n[ax] = v[ax] > 0 ? 1 : -1; best = { t, n }; } return best;
} });

// ---------- 一件家具 → 一張有深度的圖 ----------
const turn = [(x, y) => [x, y], (x, y, w, d) => [y, d - x], (x, y, w, d) => [w - x, d - y], (x, y, w) => [w - y, x]];     // 世界 → 家具自己的座標
const dir = [[1, 1, 1], [1, -1, 1], [-1, -1, 1], [-1, 1, 1]], back = [([a, b]) => [a, b], ([a, b]) => [-b, a], ([a, b]) => [-a, -b], ([a, b]) => [b, -a]];
const tone = (n) => { const v = .45 + n[2] * .55 + n[1] * .1 - n[0] * .3; return v > .8 ? 0 : v > .4 ? 1 : v > .06 ? 2 : 3; };
/** parts：零件；size＝[寬, 深, 高]；r 轉幾次。回傳 { w, h, ox, oy, c 顏色, t 深度, e 會發亮 }；ox、oy 是 (0,0,0) 在圖上的位置 */
export function sculpt(parts, [w, d, hh], r = 0, { line = true } = {}) {
  const [W, D] = r % 2 ? [d, w] : [w, d], ox = Math.ceil(D) + 2, oy = Math.ceil(hh) + 2, pw = Math.ceil(W + D) + 4, ph = Math.ceil((W + D) / 2 + hh) + 5, n = pw * ph, c = new Uint32Array(n), t = new Float32Array(n).fill(-1e9), e = new Uint8Array(n), K = new Uint32Array(n), v = dir[r];
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const sx = x - ox + .5, sy = y - oy + .5, [ix, iy] = turn[r](sx / 2, -sx / 2, w, d), o = [ix + 1e-4, iy + 2e-4, -sy + 1e-4]; let best = null, p = null;
    for (const q of parts) { const g = q.hit(o, v); if (g && (!best || g.t > best.t + 1e-3)) { best = g; p = q; } }
    if (!best) continue; let m = p.m; const at = [o[0] + v[0] * best.t, o[1] + v[1] * best.t, o[2] + best.t], N = best.n; if (m.f) m = m.f(at[0], at[1], at[2], N) || m;
    const [nx, ny] = back[r](N), i = y * pw + x; c[i] = m.t[m.lit ? Math.min(1, tone([nx, ny, N[2]])) : tone([nx, ny, N[2]])]; K[i] = m.k; t[i] = best.t; e[i] = +m.lit || 0;
  }
  if (line) {
    const src = c.slice(), T = t.slice();
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { const i = y * pw + x; for (const [a, b] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) { const X = x + a, Yy = y + b; if (X < 0 || Yy < 0 || X >= pw || Yy >= ph) continue; const j = Yy * pw + X; if (!src[j]) continue; if (!src[i]) { c[i] = K[j]; t[i] = T[j] - .6; break; } if (T[j] - T[i] > 3.2 && !e[i]) { c[i] = mix(c[i], K[i], .5); break; } } }
  }
  return { w: pw, h: ph, ox, oy, c, t, e };
}

// ---------- 疊起來 ----------
export class Layer {
  constructor(w, h, ox, oy) { this.w = w; this.h = h; this.ox = ox; this.oy = oy; const n = w * h; this.c = new Uint32Array(n); this.t = new Float32Array(n).fill(-1e9); this.e = new Uint8Array(n); this.id = new Uint8Array(n); }
  from(o) { this.c.set(o.c); this.t.set(o.t); this.e.set(o.e); this.id.set(o.id); return this; }
  clear() { this.c.fill(0); this.t.fill(-1e9); this.e.fill(0); this.id.fill(0); return this; }
  /** 把一張圖放在世界座標 (x,y,z)。id 1–254 給點選用；ghost＝0～1 變淡 */
  put(s, x, y, z = 0, id = 0, { color, bias = 0 } = {}) {
    const X0 = this.ox + Math.round(x - y) - s.ox, Y0 = this.oy + Math.round((x + y) / 2 - z) - s.oy, dt = (x + y) / 2 + bias;
    for (let j = Math.max(0, -Y0); j < s.h && Y0 + j < this.h; j++) for (let i = Math.max(0, -X0); i < s.w && X0 + i < this.w; i++) { const a = j * s.w + i, q = s.c[a]; if (!q) continue; const b = (Y0 + j) * this.w + X0 + i, T = s.t[a] + dt; if (T <= this.t[b]) continue; this.c[b] = color ? color(q) : q; this.t[b] = T; this.e[b] = s.e[a]; this.id[b] = id; }
  }
  /** 夜裡：先整個變暗，再讓每一盞燈把附近照亮。lights＝[[x,y,z,半徑,顏色]…] */
  dusk(lights) {
    const N = [.52, .56, .74], by = (q, a, w) => { let o = 0xFF000000; for (let i = 0; i < 3; i++) o |= Math.min(255, Math.round((q >> i * 8 & 255) * a[i] + w[i])) << i * 8; return o >>> 0; };
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const i = y * this.w + x, q = this.c[i]; if (!q) continue; if (this.e[i]) continue; const T = this.t[i], sx = x - this.ox, sy = y - this.oy, X = sx / 2 + T, Yy = T - sx / 2, Z = T - sy; let g = 0, warm = 0;
      for (const [a, b, c, R, col] of lights) { const D = ((X - a) ** 2 + (Yy - b) ** 2 + (Z - c) ** 2) / (R * R); if (D < 1) { const f = (1 - D) ** 1.4; if (f > g) warm = col; g = Math.min(1, g + f); } }
      const s = Math.round(g * 6) / 6; const W = [0, 1, 2].map((n) => .72 + .28 * (warm >> n * 8 & 255) / 255); const o = by(q, N.map((n, j) => n + (W[j] - n) * s), [6 * (1 - s), 9 * (1 - s), 14 * (1 - s)]); this.c[i] = o; }
  }
}
export const shade = (c, d) => step(c, d);
