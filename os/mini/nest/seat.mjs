// 坐的：沙發、椅子、長凳、墊子。
import { good, legs, line, grain } from './goods.mjs';
import { lighter, darker, round } from './iso.mjs';
const PI = Math.PI;

function sofa(n, w) {
  return (g, [a, b]) => {
    const u = (w - 3.8) / n; legs(g, w, 9, 1.7, .36, b, { i: 1.2, splay: .25 });
    g.box(.2, .3, 1.5, w - .2, 8.6, 2.8, darker(a, .06), { r: .7 });
    g.box(0, 0, 1.5, w, 2.1, 7.3, a, { r: .9, b: .7 }); g.box(0, .3, 1.5, 1.9, 8.9, 5.7, a, { r: .85, b: .75 }); g.box(w - 1.9, .3, 1.5, w, 8.9, 5.7, a, { r: .85, b: .75 });
    for (let i = 0; i < n; i++) { g.box(1.9 + u * i, 2, 2.8, 1.9 + u * (i + 1) - .06, 8.9, 4.7, lighter(a, .05), { r: .6, b: .6 }); g.box(2 + u * i, 1.9, 4.6, 1.9 + u * (i + 1) - .12, 3.9, 8, lighter(a, .03), { r: .8, b: .8 }); }
  };
}
good('sofa3', '三人沙發', 'seat', [20, 9, 8], [['布面', 'cloth', 6], ['椅腳', 'wood', 2]], sofa(3, 20));
good('sofa2', '雙人沙發', 'seat', [14.6, 9, 8], [['布面', 'cloth', 1], ['椅腳', 'wood', 1]], sofa(2, 14.6));
// 轉角沙發：兩塊，凹進去的地方可以放茶几
good('corner', '轉角沙發', 'seat', [24, 17, 7.4], [['布面', 'cloth', 0], ['抱枕', 'cloth', 5], ['椅腳', 'wood', 2]], (g, [a, p, b]) => {
  const low = darker(a, .06), up = lighter(a, .05), bk = lighter(a, .03);
  for (const [x, y] of [[1, 1], [1, 8], [14, 8]]) g.leg(x, y, 0, 1.3, .34, b); g.box(0, 0, 1.2, 15, 9, 2.8, low, { r: .6 }); g.box(0, 0, 1.2, 15, 2, 6.8, a, { r: .8, b: .7 }); g.box(0, 2, 1.2, 2, 9, 5.6, a, { r: .8, b: .7 });
  for (let i = 0; i < 2; i++) { g.box(2 + i * 6.5, 2, 2.8, 8.44 + i * 6.5, 9, 4.5, up, { r: .5, b: .55 }); g.box(2.2 + i * 6.5, 1.8, 4.4, 8.2 + i * 6.5, 3.6, 7.4, bk, { r: .7, b: .75 }); } g.pillow([3, 4, 4.6], [3.4, .3, 0], [-.1, -.9, 3.2], 1, p);
  g.home = 1; for (const [x, y] of [[23, 1], [16, 16], [23, 16]]) g.leg(x, y, 0, 1.3, .34, b); g.box(15, 0, 1.2, 24, 17, 2.8, low, { r: .6 }); g.box(15, 0, 1.2, 24, 2, 6.8, a, { r: .8, b: .7 }); g.box(22, 2, 1.2, 24, 17, 6.8, a, { r: .8, b: .7 });
  g.box(15, 2, 2.8, 22, 9.4, 4.5, up, { r: .5, b: .55 }); g.box(15, 9.46, 2.8, 22, 17, 4.5, up, { r: .5, b: .55 }); g.box(20.2, 3.8, 4.4, 22.1, 9.2, 7.4, bk, { r: .7, b: .75 }); g.box(20.2, 10, 4.4, 22.1, 15.6, 7.4, bk, { r: .7, b: .75 }); g.pillow([19.6, 14.4, 4.6], [0, -3.3, 0], [.9, 0, 3.1], 1, lighter(p, .35));
}, { solid: [[0, 0, 15, 9], [15, 0, 24, 17]] });
good('chaise', '躺椅', 'seat', [17, 7.6, 7.4], [['布面', 'cloth', 12], ['椅腳', 'metal', 1]], (g, [a, b]) => {
  legs(g, 17, 7.6, 1.8, .22, b, { i: 1, splay: .1, r0: .16 }); g.box(0, .2, 1.8, 17, 7.6, 3, darker(a, .06), { r: 1 }); g.box(.1, .3, 3, 17, 7.5, 4.6, a, { r: 1, b: .7 });
  g.box(0, 0, 3.6, 2, 7.6, 7.2, a, { r: .9, b: .9 }); g.box(1.6, 0, 3.6, 10, 1.7, 5.9, a, { r: .8, b: .75 }); g.pillow([2.6, 6.6, 4.8], [0, -4.6, 0], [-.9, 0, 3], 1.1, lighter(a, .3));
});
// 弧形椅背
const barrel = (g, a, b, o) => { legs(g, 9, 9, 1.6, .32, b, { i: 1.9, splay: .5 }); g.ext(round(4.5, 4.5, 4.2, 4.2), 1.5, 2.9, a, { edge: 0 }); g.curve(4.5, 4.5, 3, 4.4, PI * .9, PI * 2.1, 2.5, o.top, a, { inner: lighter(a, .05), top: lighter(a, .1), n: 22 }); g.ext(round(4.5, 5, 3.1, 3.2), 2.9, 4.5, lighter(a, .06), { b: .55 }); };
good('lounge', '圓背沙發', 'seat', [9, 9, 7.6], [['布面', 'cloth', 3], ['椅腳', 'wood', 2]], (g, [a, b]) => barrel(g, a, b, { top: (t) => 5.2 + 2.4 * Math.max(0, Math.sin(t - PI)) ** .7 }));
good('wing', '高背椅', 'seat', [8.6, 9, 11], [['布面', 'cloth', 10], ['椅腳', 'wood', 3]], (g, [a, b]) => {
  legs(g, 8.6, 9, 2, .3, b, { i: 1, splay: .2 }); g.box(.4, .8, 2, 8.2, 8.6, 3.4, darker(a, .06), { r: .7 }); g.skew([.9, 1.9, 3], [6.8, 0, 0], [0, -1.5, 7.8], [0, 1.1, .2], a, { r: .4 });
  for (const x of [.1, 7]) { g.box(x, .9, 2.4, x + 1.5, 8.6, 5.8, a, { r: .7, b: .6 }); g.box(x + .1, .2, 5.6, x + 1.4, 3.8, 10.2, a, { r: .6, b: .6 }); }
  g.box(1.6, 2.2, 3.4, 7, 8.8, 5, lighter(a, .06), { r: .6, b: .6 }); g.pillow([2.2, 4, 5], [4.2, 0, 0], [0, -1, 3], 1, lighter(a, .45));
});
// 木椅
good('wish', '編繩木椅', 'seat', [5.6, 5.4, 7.6], [['木頭', 'wood', 1], ['坐面', 'cloth', 1]], (g, [a, b]) => {
  g.leg(.9, 4.9, 0, 4.4, .3, a, { to: [.7, 5.1] }); g.leg(4.7, 4.9, 0, 4.4, .3, a, { to: [4.9, 5.1] }); g.tube([[1, .9, 0], [1, 1.1, 4.4], [.5, .7, 6.9]], .46, a, { curve: 1 }); g.tube([[4.6, .9, 0], [4.6, 1.1, 4.4], [5.1, .7, 6.9]], .46, a, { curve: 1 });
  g.box(.7, 1, 4.1, 4.9, 5, 4.6, a, { r: .3, edge: 0 }); g.box(1, 1.2, 4.5, 4.6, 4.8, 4.75, b, { r: .2, edge: 0, on: { top: (w, h, k) => [...Array(6)].flatMap((_, i) => [line(w / 2 - (i + 1) * .28, h / 2 - (i + 1) * .28, w / 2 + (i + 1) * .28, h / 2 - (i + 1) * .28, k(darker(b, .3)), .07, .6), line(w / 2 - (i + 1) * .28, h / 2 + (i + 1) * .28, w / 2 + (i + 1) * .28, h / 2 + (i + 1) * .28, k(darker(b, .3)), .07, .6), line(w / 2 - (i + 1) * .28, h / 2 - (i + 1) * .28, w / 2 - (i + 1) * .28, h / 2 + (i + 1) * .28, k(darker(b, .3)), .07, .4), line(w / 2 + (i + 1) * .28, h / 2 - (i + 1) * .28, w / 2 + (i + 1) * .28, h / 2 + (i + 1) * .28, k(darker(b, .3)), .07, .4)]) } });
  g.tube([[2.8, 1.1, 4.6], [2.8, .8, 5.6], [2.2, .4, 7]], .34, a, { curve: 1 }); g.tube([[2.8, .8, 5.6], [3.4, .4, 7]], .34, a);
  const arc = [...Array(9)].map((_, i) => { const t = PI * (1.02 + .96 * i / 8); return [2.8 + 2.7 * Math.cos(t), 3.1 + 2.9 * Math.sin(t) * .95, 7.1 + .15 * Math.sin(t)]; }); g.tube([[.1, 4, 6.8], ...arc, [5.5, 4, 6.8]], .52, a, { curve: 1 });
}, { see: 3 });
good('cane', '藤背椅', 'seat', [5, 5.4, 8], [['木框', 'wood', 4], ['鋼管', 'metal', 2], ['藤', 'wood', 0]], (g, [a, m, c]) => {
  for (const x of [.4, 4.6]) g.tube([[x, .8, .25], [x, 5, .25], [x, 5.1, 4], [x, 4.9, 4.3], [x, 1.3, 4.3], [x, .7, 7.6]], .3, m); g.tube([[.4, .8, .25], [4.6, .8, .25]], .3, m);
  g.box(.3, 1, 4.3, 4.7, 5.2, 4.8, a, { r: .3 }); g.box(.8, 1.5, 4.76, 4.2, 4.7, 4.82, c, { edge: 0, on: { top: mesh(c) } });
  g.skew([.4, 1, 5.2], [4.2, 0, 0], [0, -.6, 2.5], [0, .32, .08], a); g.also(g.plane([.9, 1.34, 5.62], [3.2, 0, 0], [0, -.42, 1.74], (g.sees([0, 1, .2]) ? [['rect', { width: 1, height: 1, fill: g.c(c, [0, 1, .2]) }], ...weave(g.c(darker(c, .3), [0, 1, .2]))] : [])));
}, { see: 3 });
const weave = (c) => [...Array(7)].flatMap((_, i) => [['path', { d: 'M' + (i + .5) / 7 + ' 0V1', stroke: c, 'stroke-width': .022, opacity: .6 }], ['path', { d: 'M0 ' + (i + .5) / 7 + 'H1', stroke: c, 'stroke-width': .022, opacity: .6 }]]);
const mesh = (c) => (w, h, k) => [['g', { transform: 'scale(' + w + ' ' + h + ')' }, weave(k(darker(c, .3)))]];
good('shell', '殼椅', 'seat', [5.4, 5.4, 8], [['椅殼', 'cloth', 5], ['椅腳', 'wood', 0]], (g, [a, b]) => {
  for (const [x, y, u, v] of [[1.7, 1.7, .6, .6], [3.7, 1.7, 4.8, .6], [1.7, 3.7, .6, 4.8], [3.7, 3.7, 4.8, 4.8]]) g.leg(x, y, 0, 4.2, .26, b, { to: [u, v] }); g.tube([[1.2, 1.2, 2], [4.2, 4.2, 2]], .12, '#33363B'); g.tube([[4.2, 1.2, 2], [1.2, 4.2, 2]], .12, '#33363B');
  g.ext(round(2.7, 3, 2.5, 2.3), 4.1, 4.8, a, { b: .3 }); g.curve(2.7, 3, 2.2, 2.55, PI * 1.03, PI * 1.97, 4.4, (t) => 4.9 + 3.1 * Math.max(0, Math.sin(t - PI)) ** .6, a, { inner: lighter(a, .08), n: 18, ky: .98, lean: .06 });
}, { see: 3 });
good('bench', '長凳', 'seat', [13, 4, 4.4], [['木頭', 'wood', 1]], (g, [a]) => { legs(g, 13, 4, 3.8, .36, a, { i: .9, splay: .35 }); g.box(0, 0, 3.8, 13, 4, 4.4, a, { r: .5, on: { top: grain(a, 5), py: grain(a, 1), px: grain(a, 1) } }); });
good('stool', '圓凳', 'seat', [4, 4, 4.6], [['木頭', 'wood', 0]], (g, [a]) => { for (const [x, y] of [[-1, -.3], [1, -.3], [0, 1.1]]) g.leg(2 + x * .9, 2 + y * .9, 0, 4, .32, a, { to: [2 + x * 1.5, 2 + y * 1.5] }); g.cyl(2, 2, 1.95, 4, 4.6, a); }, { tops: [[.6, .6, 3.4, 3.4, 4.6]] });
good('barstool', '高腳椅', 'seat', [4, 4, 8.4], [['坐面', 'hide', 0], ['腳架', 'metal', 0]], (g, [a, m]) => { for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.tube([[2 + x * .9, 2 + y * .9, 6.8], [2 + x * 1.6, 2 + y * 1.6, 0]], .24, m); g.tube([...Array(13)].map((_, i) => [2 + 1.5 * Math.cos(i / 6 * PI), 2 + 1.5 * Math.sin(i / 6 * PI), 2.2]), .2, m); g.ext(round(2, 2, 1.8), 6.8, 7.6, a, { b: .4 }); g.curve(2, 2, 1.6, 1.9, PI * 1.15, PI * 1.85, 7.2, 8.4, a, { n: 10 }); });
good('bean', '懶骨頭', 'seat', [8.4, 8.4, 6.6], [['布面', 'cloth', 9]], (g, [a]) => {
  const P = [[3.1, 0], [4.1, .7], [4.2, 1.9], [3.5, 3.2], [2.3, 4.5], [1.15, 5.5], [.5, 6.1]], cr = (i, t, j) => { const [p, q, r, s] = [P[i - 1] || P[i], P[i], P[i + 1], P[i + 2] || P[i + 1]].map((x) => x[j]); return .5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t); };
  g.lathe(4.2, 4.2, P, a, { smooth: 1, top: darker(a, .2) }); const run = [...Array(25)].map((_, k) => { const u = k / 24 * (P.length - 1), i = Math.min(P.length - 2, Math.floor(u)); return [cr(i, u - i, 0), cr(i, u - i, 1)]; });
  for (let k = 0; k < 6; k++) { const t = k / 6 * 2 * Math.PI + .26, n = [Math.cos(t), Math.sin(t), .2]; if (!g.sees(n)) continue; const d = (e) => 'M' + run.map(([r, z]) => { const q = g.p(4.2 + r * Math.cos(t + e), 4.2 + r * Math.sin(t + e), z); return q[0].toFixed(2) + ' ' + q[1].toFixed(2); }).join('L'); g.also(['path', { d: d(0), fill: 'none', stroke: g.c(darker(a, .3), n), 'stroke-width': .16, 'stroke-linecap': 'round' }], ['path', { d: d(.07), fill: 'none', stroke: g.c(lighter(a, .3), n), 'stroke-width': .12, 'stroke-linecap': 'round', opacity: .7 }]); }
  const c = g.p(4.2, 4.2, 3.4); g.also(['path', { d: `M${(c[0] - 2.5).toFixed(2)} ${(c[1] - .5).toFixed(2)}q1.1 1.300 2.700 1.200t2.500-1.300`, fill: 'none', stroke: g.c(darker(a, .26)), 'stroke-width': .15, 'stroke-linecap': 'round', opacity: .55 }]);
});
good('rocker', '搖椅', 'seat', [6.4, 9.6, 9.6], [['木頭', 'wood', 2], ['坐墊', 'cloth', 0]], (g, [a, b]) => {
  for (const x of [.6, 5.8]) { g.tube([[x, .3, 1], [x, 2.6, .25], [x, 6.4, .25], [x, 9.4, 1.1]], .42, a, { curve: 1 }); g.tube([[x, 7.2, .4], [x, 7, 5.8]], .38, a); g.tube([[x, 2.4, .4], [x, 1.4, 9.2]], .42, a); g.tube([[x, 7.4, 5.9], [x, 1.6, 5.9]], .5, a); }
  g.box(.6, 2, 3.7, 5.8, 7.4, 4.1, a, { edge: 0 }); g.box(.8, 2.1, 4.1, 5.6, 7.6, 5, b, { r: .5, b: .45 }); for (let i = 0; i < 5; i++) g.tube([[1.5 + i * .85, 2.2, 4.2], [1.5 + i * .85, 1.35, 9]], .22, a); g.skew([.5, 1.2, 8.7], [5.4, 0, 0], [0, -.12, 1], [0, .4, 0], a, { r: .12 });
}, { see: 3 });
good('office', '工作椅', 'seat', [6.4, 6.4, 10], [['布面', 'cloth', 15], ['底座', 'metal', 2]], (g, [a, m]) => {
  for (let i = 0; i < 5; i++) { const t = i / 5 * 2 * PI + .3; g.tube([[3.2, 3.2, 1.1], [3.2 + 2.6 * Math.cos(t), 3.2 + 2.6 * Math.sin(t), .7]], .4, m); g.ball(3.2 + 2.6 * Math.cos(t), 3.2 + 2.6 * Math.sin(t), .32, .32, '#33363B'); }
  g.cyl(3.2, 3.2, .3, 1, 4, m); g.box(.8, 1.1, 4, 5.6, 6, 5, a, { r: 1.1, b: .5 }); g.tube([[3.2, 1.4, 4.4], [3.2, .6, 5.4], [3.2, .6, 6.8]], .5, '#33363B'); g.skew([1, .9, 5.9], [4.4, 0, 0], [0, -.5, 3.9], [0, .7, .1], a, { r: .4 });
  for (const x of [.4, 6]) { g.tube([[x, 2.6, 4.6], [x, 2.6, 6.5]], .26, '#33363B'); g.box(x - .35, 1.8, 6.5, x + .35, 4.6, 6.9, '#33363B', { r: .3 }); }
}, { see: 3 });
good('egg', '吊籃椅', 'seat', [10, 10, 19], [['藤', 'wood', 1], ['坐墊', 'cloth', 0], ['吊架', 'metal', 0]], (g, [a, b, m]) => {
  g.ext(round(5, 5, 4.6), 0, .35, m); g.tube([[5, .8, .3], [5, .6, 9], [5, .9, 16.4], [5, 2.6, 18.4], [5, 5, 18.6], [5, 5, 17.4]], .5, m, { curve: 1 }); g.tube([[5, 5, 17.4], [5, 5, 14.6]], .14, m);
  const prof = (z) => 3.9 * Math.sin(PI * Math.min(1, Math.max(0, (z - 2.6) / 12.4)) ** .8) ** .62; const rib = (t) => [...Array(11)].map((_, i) => { const z = 3 + 11.6 * i / 10, r = prof(z); return [5 + r * Math.cos(t), 4.6 + r * Math.sin(t) * .9, z]; });
  for (let i = 0; i <= 12; i++) g.tube(rib(PI * (.94 + 1.12 * i / 12)), .2, a, { curve: 1 }); for (const z of [3.8, 5.2, 6.8, 8.6, 10.4, 12, 13.4]) { const r = prof(z); g.tube([...Array(11)].map((_, i) => { const t = PI * (.94 + 1.12 * i / 10); return [5 + r * Math.cos(t), 4.6 + r * Math.sin(t) * .9, z]; }), .17, a, { curve: 1, quiet: 1 }); }
  g.ext(round(5, 5, 2.9, 2.7), 3.6, 5.2, b, { b: .7 }); g.pillow([3.2, 3.8, 5], [3.6, 0, 0], [0, -1.1, 3.4], 1.1, lighter(b, .2)); for (const t of [PI * .94, PI * 2.06]) g.tube(rib(t), .46, a, { curve: 1 });
}, { see: 0 });
good('zabuton', '坐墊', 'seat', [5.6, 5.6, 1], [['布面', 'cloth', 11]], (g, [a]) => { g.box(.1, .1, 0, 5.5, 5.5, 1, a, { r: .5, b: .5, on: { top: (w, h, k) => [line(.8, .8, w - .8, h - .8, k(darker(a, .2)), .08, .4), line(w - .8, .8, .8, h - .8, k(darker(a, .2)), .08, .4), line(w / 2 - .4, h / 2, w / 2 + .4, h / 2, k(lighter(a, .5)), .16)] } }); });
good('pouf', '摩洛哥腳凳', 'seat', [5.6, 5.6, 3.6], [['皮面', 'hide', 0]], (g, [a]) => {
  g.lathe(2.8, 2.8, [[2, 0], [2.75, .8], [2.8, 1.8], [2.5, 2.8], [1.6, 3.5]], a, { smooth: 1 }); const o = []; for (let i = 0; i < 12; i++) { const t = i / 12 * 2 * PI; const P = (r, z) => g.p(2.8 + r * Math.cos(t), 2.8 + r * Math.sin(t), z); if (i % 12 < 12) { const [x0, y0] = P(.3, 3.5), [x1, y1] = P(1.6, 3.48), [x2, y2] = P(2.5, 2.8); o.push(['path', { d: 'M' + [x0, y0, x1, y1, x2, y2].map((v) => v.toFixed(2)).join(' '), fill: 'none', stroke: g.c(lighter(a, .4)), 'stroke-width': .1, opacity: .75 }]); } } g.also(...o); const [cx, cy] = g.p(2.8, 2.8, 3.5); g.also(['ellipse', { cx: cx.toFixed(2), cy: cy.toFixed(2), rx: .5, ry: .29, fill: g.c(lighter(a, .3)) }]);
}, { tops: [[1.2, 1.2, 4.4, 4.4, 3.5]] });
good('director', '摺疊椅', 'seat', [6, 5, 8.4], [['帆布', 'cloth', 7], ['木架', 'wood', 1]], (g, [a, b]) => {
  for (const y of [.7, 4.3]) { g.tube([[.6, y, .2], [5.4, y, 4.2]], .34, b); g.tube([[5.4, y, .2], [.6, y, 4.2]], .34, b); } for (const x of [.6, 5.4]) { g.tube([[x, .4, .2], [x, 4.6, .2]], .34, b); g.tube([[x, 4.3, 4.2], [x, 4.3, 6]], .3, b); g.tube([[x, .7, 4.2], [x, .5, 8.3]], .32, b); g.box(x - .4, .6, 6, x + .4, 4.8, 6.3, b, { r: .2 }); }
  g.sheet([[.6, .6, 4.3], [5.4, .6, 4.3], [5.4, 4.4, 4.3], [.6, 4.4, 4.3]], a); g.sheet([[.6, .55, 6.6], [5.4, .55, 6.6], [5.4, .5, 8.3], [.6, .5, 8.3]], a);
}, { see: 3 });
