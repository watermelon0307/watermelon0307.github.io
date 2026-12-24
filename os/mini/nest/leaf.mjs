// 植物的葉子：每一片都是真的有方向、對折的一片，跟著光變深淺，影子也是葉子的形狀。
import { cross, poly, at, lighter, darker, dice } from './iso.mjs';
const PI = Math.PI, mir = (up) => [...up, ...up.slice(1, -1).reverse().map(([u, v]) => [u, -v])];
const prof = (fn, n = 9) => Array.from({ length: n + 1 }, (_, i) => [i / n, fn(i / n)]);
/** 葉形：上半邊的輪廓（u 沿著葉脈 0–1，v 往外 0–0.5） */
export const SHAPE = {
  oval: prof((t) => .5 * Math.sin(PI * t ** .85)), lance: prof((t) => .5 * Math.sin(PI * t ** .7) ** 1.1), drop: prof((t) => .5 * Math.sin(PI * t ** 1.5) ** .9),
  fiddle: prof((t) => .5 * (Math.sin(PI * t ** 1.35) ** .7) * (1 - .2 * Math.exp(-(((t - .38) / .1) ** 2))), 12),
  blade: [[0, .34], [.3, .5], [.7, .4], [.9, .2], [1, 0]], strap: [[0, .2], [.25, .46], [.6, .5], [.85, .3], [1, 0]],
  monstera: [[0, 0], [-.1, .2], [-.04, .4], [.1, .49], [.2, .5], [.24, .2], [.31, .49], [.42, .47], [.44, .17], [.53, .43], [.64, .38], [.65, .14], [.74, .32], [.84, .22], [.86, .1], [.93, .11], [1, 0]],
  round: prof((t) => .5 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), 10), maple: [[0, 0], [.1, .16], [.02, .42], [.28, .3], [.34, .5], [.5, .3], [.62, .34], [.68, .16], [1, 0]]
};
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** 一片葉子：從 o 長出去，az 方位、el 仰角（弧度）。回傳 { k 遠近, t 樹 }，影子順便記到 g 裡 */
export function leaf(g, o, az, el, len, wid, shape, base, { fold = .3, rib = .3, roll = 0, sh = true, curl = 0, one = false } = {}) {
  const s = SHAPE[shape] || shape, u = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)], h0 = [-Math.sin(az), Math.cos(az), 0], n0 = unit(cross(u, h0)).map((x, i, a) => (a[2] < 0 ? -x : x));
  const h = h0.map((x, i) => x * Math.cos(roll) + n0[i] * Math.sin(roll)), n = n0.map((x, i) => x * Math.cos(roll) - h0[i] * Math.sin(roll)), out = [], all = [];
  for (const side of [1, -1]) {
    const v = h.map((x, i) => x * side * Math.cos(fold) + n[i] * Math.sin(fold)), nn = unit(cross(u, v)).map((x, i, a) => (g.N(a)[0] + g.N(a)[1] + g.N(a)[2] < 0 ? -x : x)), P = ([a, b]) => { const dz = curl * a * a * len; return [0, 1, 2].map((i) => o[i] + u[i] * a * len + v[i] * b * wid - (i === 2 ? dz : 0)); };
    const ps = s.map(P); all.push(...(side > 0 ? ps : [...ps].reverse())); if (!one) out.push(['path', { d: poly(ps.map((p) => g.p(...p))), fill: g.c(base, nn) }]);
  }
  if (one) out.push(['path', { d: poly(all.map((p) => g.p(...p))), fill: g.c(base, g.N(n)[0] + g.N(n)[1] + g.N(n)[2] < 0 ? n.map((x) => -x) : n) }]);   // 很小的葉子一整片畫，節點少一半
  if (rib) { const a = g.p(...o), m = g.p(...[0, 1, 2].map((i) => o[i] + u[i] * len * .5 - (i === 2 ? curl * .25 * len : 0))), b = g.p(...[0, 1, 2].map((i) => o[i] + u[i] * len * .94 - (i === 2 ? curl * .88 * len : 0))); out.push(['path', { d: 'M' + at(a) + 'Q' + at([2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2]) + ' ' + at(b), fill: 'none', stroke: g.c(lighter(base, .4)), 'stroke-width': Math.min(.16, len * .03), 'stroke-linecap': 'round', opacity: rib + .25 }]); }
  if (sh) g.sh.push(Object.assign(all.map(([x, y, z]) => [...g.T(x, y), z]), { exact: true }));
  const c = [0, 1, 2].map((i) => o[i] + u[i] * len * .6), w = g.T(c[0], c[1]); return { k: w[0] + w[1] + c[2] * .8, t: out, z: c[2] };
}
export const stem = (g, ps, w, base) => { const q = ps.map((p) => g.p(...p)), m = ps[ps.length >> 1], t = g.T(m[0], m[1]); return { k: t[0] + t[1] + m[2] * .8 - 1.2, t: ['path', { d: q.length === 3 ? 'M' + at(q[0]) + 'Q' + at([2 * q[1][0] - (q[0][0] + q[2][0]) / 2, 2 * q[1][1] - (q[0][1] + q[2][1]) / 2]) + ' ' + at(q[2]) : poly(q, true), fill: 'none', stroke: g.c(base, [0, .6, .8]), 'stroke-width': w, 'stroke-linecap': 'round' }] }; };
/** 把葉子和莖照遠近疊成一塊 */
export function bush(g, list, b) { const t = list.flat(9).sort((x, y) => x.k - y.k).map((x) => x.t); const [x, y] = g.T(b[0], b[1]); return g.add([x - b[3], y - b[3], b[2], x + b[3], y + b[3], b[4]], ...t); }
export const tint = (c, t) => (t > 0 ? lighter(c, t) : darker(c, -t));
export { dice, PI };
