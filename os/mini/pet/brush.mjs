// 畫動物的筆。每個部位是一條骨架加上兩側的厚度，毛、花紋和光影都在骨架自己的座標（u 沿著骨架、v 從上緣到下緣）裡算，
// 所以姿勢怎麼動，斑紋和毛都會跟著走，不用一張一張畫。
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, soft = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** 同一個種子每次都擲出一樣的數字：毛的位置不會每一格亂跳 */
export function dice(seed) { let a = (seed * 2654435761) >>> 0 || 1; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; r.in = (x, y) => x + r() * (y - x); return r; }
export function seedOf(text) { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; }

// ---------- 顏色 ----------
const hex = new Map();
export const rgb = (c) => { if (typeof c !== 'string') return c; let v = hex.get(c); if (!v) { const n = parseInt(c.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; hex.set(c, v); } return v; };
export const blend = (a, b, t) => { a = rgb(a); b = rgb(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
export const css = (c, a = 1) => { c = rgb(c); return a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; };
/** 亮處偏暖、暗處偏冷，不是只加白加黑 */
export const tint = (c, k) => (k >= 0 ? blend(c, [255, 246, 226], k) : blend(c, [44, 38, 62], -k));

// ---------- 骨架 ----------
/** 骨架：控制點 [x, y, 上緣厚度, 下緣厚度]，中間用曲線補滿 */
export class Limb {
  constructor(points, { n = 26, cap = .9 } = {}) {
    this.n = n; this.cap = cap; const P = points.map((p) => (p.length > 3 ? p : [p[0], p[1], p[2], p[2]])), m = P.length - 1, S = (this.s = []);
    for (let i = 0; i <= n; i++) {
      const t = i / n * m, k = Math.min(m - 1, Math.floor(t)), f = t - k, a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(m, k + 2)], o = [];
      for (let j = 0; j < 4; j++) { const v = .5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f); o.push(j < 2 ? v : Math.max(.3, v)); }
      S.push(o);
    }
    for (let i = 0; i <= n; i++) { const a = S[Math.max(0, i - 1)], b = S[Math.min(n, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; S[i].push(x / l, y / l); }
  }
  /** u 0–1 沿著骨架，v −1（上緣）到 1（下緣） */
  at(u, v) { const q = clamp(u) * this.n, i = Math.min(this.n - 1, Math.floor(q)), f = q - i, a = this.s[i], b = this.s[i + 1], g = (j) => a[j] + (b[j] - a[j]) * f, w = v < 0 ? g(2) * -v : -g(3) * v; return [g(0) + g(5) * w, g(1) - g(4) * w]; }
  dir(u) { const s = this.s[Math.round(clamp(u) * this.n)]; return Math.atan2(s[5], s[4]); }
  get path() {
    const p = new Path2D(), { s, n, cap } = this, edge = (i, k) => { const a = s[i]; return [a[0] + a[5] * k, a[1] - a[4] * k]; }, end = (i, way) => { const a = s[i], c = (a[2] - a[3]) / 2, r = (a[2] + a[3]) / 2, x = a[0] + a[5] * c, y = a[1] - a[4] * c; for (let q = 1; q < 6; q++) { const t = q / 6 * Math.PI, o = Math.cos(t) * r * way, l = Math.sin(t) * r * cap * way; p.lineTo(x + a[5] * o + a[4] * l, y - a[4] * o + a[5] * l); } };
    p.moveTo(...edge(0, s[0][2])); for (let i = 1; i <= n; i++) p.lineTo(...edge(i, s[i][2])); end(n, 1); for (let i = n; i >= 0; i--) p.lineTo(...edge(i, -s[i][3])); end(0, -1); p.closePath(); return p;
  }
}
/** 兩段骨頭：從 a 到 b，長度 l1、l2，膝蓋往哪一邊彎（1 或 −1） */
export function bend(a, b, l1, l2, way) { const x = b[0] - a[0], y = b[1] - a[1], d = clamp(Math.hypot(x, y), Math.abs(l1 - l2) + .5, l1 + l2 - .5), c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), t = Math.atan2(y, x) + Math.acos(clamp(c, -1, 1)) * way; return [a[0] + Math.cos(t) * l1, a[1] + Math.sin(t) * l1]; }
/** 圓滑的封閉形狀：照順序經過這些點 */
export function blob(points, k = 1) { const p = new Path2D(), n = points.length, at = (i) => points[(i + n) % n]; p.moveTo(...at(0)); for (let i = 0; i < n; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), q = k / 6; p.bezierCurveTo(b[0] + (c[0] - a[0]) * q, b[1] + (c[1] - a[1]) * q, c[0] - (d[0] - b[0]) * q, c[1] - (d[1] - b[1]) * q, c[0], c[1]); } p.closePath(); return p; }
/** 圓滑的一條線 */
export function curve(points, k = 1) { const p = new Path2D(), n = points.length, at = (i) => points[clamp(i, 0, n - 1)]; p.moveTo(...at(0)); for (let i = 0; i < n - 1; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), q = k / 6; p.bezierCurveTo(b[0] + (c[0] - a[0]) * q, b[1] + (c[1] - a[1]) * q, c[0] - (d[0] - b[0]) * q, c[1] - (d[1] - b[1]) * q, c[0], c[1]); } return p; }

// ---------- 毛 ----------
const LIGHT = [-.52, -.854];   // 光從左上的窗戶來
/** 一個部位的毛：先把每一根的位置和顏色算好（同一隻永遠一樣），畫的時候只要照骨架放上去 */
export function grow({ n, len = 7, seed = 1, coat, spread = .5, from = 0, to = 1, out = 1 }) {
  const r = dice(seed), list = []; for (let i = 0; i < n; i++) { const u = from + (to - from) * r(), v = (r() * 2 - 1) * out, k = r(); list.push({ u, v, len: len * (.65 + r() * .7), skew: (r() - .5) * .5 + v * spread, k, c: coat(u + (r() - .5) * .03, v + (r() - .5) * .1) }); } return list;
}
/** 把毛放到骨架上。far 是離我們遠的那一側，暗一點；flow −1 毛往骨架的起點倒 */
export function fur(g, limb, hairs, { far = 0, width = 1.7, flow = -1, light = 1 } = {}) {
  const sets = new Map(), sx = LIGHT[0], sy = LIGHT[1];
  for (const h of hairs) {
    const [x, y] = limb.at(h.u, h.v), d = limb.dir(h.u), nx = Math.sin(d) * -h.v, ny = -Math.cos(d) * -h.v, l = (nx * sx + ny * sy) * light, k = Math.round(((l > 0 ? l * .2 : l * .34) + (h.k - .5) * .13 - far) * 14) / 14, key = h.c + '|' + k, a = (flow < 0 ? d + Math.PI : d) + (flow < 0 ? h.skew : -h.skew);
    let p = sets.get(key); if (!p) sets.set(key, (p = [h.c, k, new Path2D()])); p[2].moveTo(x, y); const q = a + h.skew * .3; p[2].quadraticCurveTo(x + Math.cos(a) * h.len * .55, y + Math.sin(a) * h.len * .55, x + Math.cos(q) * h.len, y + Math.sin(q) * h.len);
  }
  g.lineWidth = width; g.lineCap = 'round'; for (const [c, k, p] of sets.values()) { g.strokeStyle = css(tint(c, k)); g.stroke(p); }
}
/** 地上的影子：軟的橢圓 */
export function shade(g, x, y, rx, ry, a = .3) { g.save(); g.translate(x, y); g.scale(rx, ry); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(40,32,48,${a})`); f.addColorStop(.55, `rgba(40,32,48,${a * .55})`); f.addColorStop(1, 'rgba(40,32,48,0)'); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
