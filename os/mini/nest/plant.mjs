// 植物。葉子一片一片長出去（leaf.mjs），同一種每次長得都一樣；盆子可以換顏色。
import { good } from './goods.mjs';
import { leaf, stem, bush, dice, PI, tint } from './leaf.mjs';
import { lighter, darker, seedOf } from './iso.mjs';
const SOIL = '#4A3B34', TAU = PI * 2;
/** 花盆：直筒、上寬、圓肚、有腳的 */
function pot(g, x, y, r, h, c, kind = 'cup', z = 0) {
  if (kind === 'legs') { for (let i = 0; i < 3; i++) { const t = i / 3 * TAU + .5; g.tube([[x + r * .8 * Math.cos(t), y + r * .8 * Math.sin(t), z + h * .5], [x + r * 1.05 * Math.cos(t), y + r * 1.05 * Math.sin(t), z]], .26, '#845A3D'); } g.lathe(x, y, [[r * .92, z + h * .34], [r, z + h * .5], [r, z + h]], c, { open: c, fill: SOIL }); } else if (kind === 'belly') g.lathe(x, y, [[r * .62, z], [r * .98, z + h * .3], [r, z + h * .56], [r * .76, z + h * .92], [r * .8, z + h]], c, { smooth: 1, open: c, fill: SOIL });
  else if (kind === 'terra') { g.lathe(x, y, [[r * .66, z], [r * .9, z + h * .76]], c, { noTop: 1 }); g.lathe(x, y, [[r, z + h * .74], [r * 1.02, z + h]], c, { open: c, fill: SOIL }); } else g.lathe(x, y, [[r * .8, z], [r, z + h]], c, { open: c, fill: SOIL });
}
const go = (o, az, el, l) => [o[0] + Math.cos(az) * Math.cos(el) * l, o[1] + Math.sin(az) * Math.cos(el) * l, o[2] + Math.sin(el) * l];
const pots = (i, l = 0) => [['葉子', 'leaf', l], ['盆子', 'clay', i]];
const rndOf = (k) => dice(seedOf(k));

good('monstera', '龜背芋', 'plant', [8, 8, 12], pots(0, 1), (g, [a, c]) => {
  const q = rndOf('monstera'), L = [], o = [4, 4, 3.2]; pot(g, 4, 4, 1.7, 3.4, c);
  for (let i = 0; i < 13; i++) { const az = i * 2.4 + q() * .5, el = 1.35 - i * .075 + q() * .2, l = 3.4 + (i % 4) * 1 + q() * 1.6, tip = go(o, az, el, l), mid = go(o, az, el + .16, l * .55); L.push(stem(g, [o, mid, tip], .16, tint(a, .1)), leaf(g, tip, az + (q() - .5) * .6, -.15 - q() * .5, 2.7 + q() * 1, 3.1 + q() * .8, 'monstera', tint(a, (q() - .4) * .22), { fold: .22, curl: .12 })); }
  bush(g, L, [4, 4, 3, 4, 12]);
});
good('fiddle', '琴葉榕', 'plant', [7, 7, 17], pots(1, 0), (g, [a, c]) => {
  const q = rndOf('fiddle'), L = []; pot(g, 3.5, 3.5, 1.8, 3.4, c, 'legs'); g.tube([[3.5, 3.5, 3], [3.6, 3.4, 8], [3.4, 3.6, 13.6]], .42, '#7A5B45', { curve: 1 });
  for (let i = 0; i < 26; i++) { const z = 7.2 + i * .32, az = i * 2.4, el = .25 + (z - 7) * .1 + q() * .25; L.push(leaf(g, [3.5, 3.5, z], az, el, 2.5 + q() * .8 + (i < 16 ? .5 : 0), 1.9 + q() * .4, 'fiddle', tint(a, (q() - .45) * .3), { fold: .28, curl: .16 })); }
  bush(g, L, [3.5, 3.5, 7.2, 3.4, 17]);
});
good('snake', '虎尾蘭', 'plant', [4, 4, 9], pots(3, 1), (g, [a, c]) => {
  const q = rndOf('snake'), L = []; pot(g, 2, 2, 1.5, 2.6, c, 'cup');
  for (let i = 0; i < 11; i++) { const az = i * 2.4, r = .2 + (i % 3) * .34, o = [2 + r * Math.cos(az), 2 + r * Math.sin(az), 2.3], l = 6.4 - (i % 4) * 1 - q() * .8; L.push(leaf(g, o, az, 1.32 - r * .22, l, .95, 'blade', a, { fold: .7, rib: 0, roll: q() * 1.4 }), leaf(g, go(o, az, 1.32 - r * .22, .02), az, 1.32 - r * .22, l * .97, .5, 'blade', tint(a, .32), { fold: .7, rib: 0, sh: false })); }
  bush(g, L, [2, 2, 2.4, 1.4, 9]);
});
good('olive', '橄欖樹', 'plant', [8, 8, 18], pots(2, 3), (g, [a, c]) => {
  const q = rndOf('olive'), L = []; pot(g, 4, 4, 1.8, 3.2, c, 'terra'); g.tube([[4, 4, 2.8], [3.7, 4.2, 7], [4.1, 3.9, 10.4]], .4, '#8B7A66', { curve: 1 });
  for (let i = 0; i < 15; i++) { const az = i * 2.4, el = .5 + q() * .7, z = 9 + (i % 5) * .7, o = [4, 4, z], l = 2.4 + q() * 2.4, tip = go(o, az, el, l), mid = go(o, az, el + .2, l * .5); L.push(stem(g, [o, mid, tip], .14, '#8B7A66')); for (let j = 0; j < 9; j++) { const t = .25 + j * .09, p = go(o, az, el + .2 * (1 - t), l * t); L.push(leaf(g, p, az + (j % 2 ? 1.1 : -1.1) + (q() - .5) * .5, el * .4 + (q() - .4) * .8, 1.05 + q() * .35, .34, 'lance', tint(a, (q() - .5) * .4), { one: true, rib: 0, sh: j % 3 === 0 })); } }
  bush(g, L, [4, 4, 9, 3.8, 18]);
});
good('cactus', '仙人掌', 'plant', [4.4, 4.4, 10], pots(2, 1), (g, [a, c]) => {
  pot(g, 2.2, 2.2, 1.5, 2.6, c, 'terra'); const arm = (ps, r) => { g.tube(ps, r * 2, a, { curve: 1, shine: 0 }); const lo = g.c(darker(a, .3)), hi = g.c(lighter(a, .35)); g.also(...[-.5, 0, .5].map((k) => ['path', { d: 'M' + ps.map(([x, y, z]) => g.p(x, y, z)).map(([x, y]) => (x + k * r * 1.1).toFixed(2) + ' ' + y.toFixed(2)).join('L'), fill: 'none', stroke: k < 0 ? hi : lo, 'stroke-width': .09, 'stroke-dasharray': '.16 .3', opacity: .8, 'stroke-linecap': 'round' }])); };
  arm([[2.2, 2.2, 2.6], [2.2, 2.2, 9]], .95); arm([[3, 2.2, 5], [3.9, 2.2, 5.2], [4, 2.2, 7.4]], .5); arm([[1.4, 2.2, 4], [.6, 2.3, 4.2], [.5, 2.3, 5.8]], .46); g.ball(2.2, 2.2, 10, .34, '#E8A79B');
});
good('succulent', '多肉盆', 'plant', [4, 4, 2.4], pots(1, 3), (g, [a, c]) => {
  const q = rndOf('succulent'), L = []; g.lathe(2, 2, [[1.6, 0], [1.9, .5], [1.9, 1.2]], c, { open: c, fill: SOIL, sink: .1 });
  for (const [x, y, s, t] of [[1.25, 1.45, 1.25, .1], [2.85, 1.5, 1.1, -.2], [2, 2.85, 1.4, .25], [.95, 2.6, .7, -.1]]) for (let j = 0; j < 14; j++) L.push(leaf(g, [x, y, 1.2 + (13 - j) * .03 * s], j * 2.4, .15 + (13 - j) * -.02 + j * .085, .85 * s * (1 - j * .042), .5 * s, 'drop', tint(j > 9 ? '#C99A97' : a, t + (q() - .5) * .2), { fold: .5, rib: 0, sh: false }));
  bush(g, L, [2, 2, 1.2, 1.9, 2.4]);
}, { small: true });
good('eucalyptus', '尤加利瓶', 'plant', [4, 4, 8.4], [['葉子', 'leaf', 3], ['瓶子', 'clay', 6]], (g, [a, c]) => {
  const q = rndOf('euca'), L = []; g.lathe(2, 2, [[.7, 0], [1.05, .8], [1, 1.7], [.42, 2.5], [.5, 3]], c, { smooth: 1, open: c });
  for (let i = 0; i < 7; i++) { const az = i * 2.4, el = 1.32 - q() * .55, l = 4 + q() * 1.6, o = [2, 2, 2.9]; const tip = go(o, az, el, l); L.push(stem(g, [o, go(o, az, el + .1, l / 2), tip], .1, '#8A6A4A')); for (let j = 0; j < 9; j++) { const p = go(o, az, el + .1 * (1 - j / 9), l * (.3 + j * .08)); L.push(leaf(g, p, az + (j % 2 ? 1.4 : -1.4), .3 + q() * .5, .72 - j * .03, .68 - j * .03, 'round', tint(a, (q() - .45) * .35), { one: true, rib: 0, sh: j % 2 === 0 })); } }
  bush(g, L, [2, 2, 2.8, 1.9, 8.4]);
}, { small: true });
good('pothos', '黃金葛', 'plant', [4, 4, 3.6], pots(0, 2), (g, [a, c]) => {
  const q = rndOf('pothos'), L = []; pot(g, 2, 2, 1.15, 1.7, c, 'belly');
  for (let i = 0; i < 18; i++) { const az = i * 2.4, el = 1.1 - i * .05, l = .5 + i * .07, p = go([2, 2, 1.7], az, el, l); L.push(leaf(g, p, az, .2 - i * .03, 1 + q() * .3, .95, 'drop', tint(a, (q() - .5) * .4), { fold: .25, curl: .2, sh: i % 2 === 0 })); }
  bush(g, L, [2, 2, 1.7, 1.9, 3.6]); const T = []; for (const [x, y, n] of [[3.2, 2.9, 7], [2.5, 3.3, 5]]) for (let j = 0; j < n; j++) { const z = 1.6 - j * .75; T.push(leaf(g, [x + .1 * Math.sin(j * 2), y + .15, z], j % 2 ? 0 : PI / 2, -.7, .95, .85, 'drop', tint(a, (q() - .5) * .4), { fold: .25, sh: false })); if (j) T.push(stem(g, [[x, y, z + .8], [x, y + .05, z + .4], [x, y + .1, z]], .09, a)); }
  g.add([2.4, 2.8, -4, 4, 4, 1.6], ...T.map((x) => x.t));
}, { small: true, drape: true });
good('hangfern', '吊蕨', 'plant', [6, 6, 8], pots(5, 0), (g, [a, c]) => {
  const q = rndOf('fern'), L = [], o = [3, 3, 2.6]; g.tube([[3, 3, 10], [3, 3, 7]], .1, '#D6C8B1'); for (let i = 0; i < 3; i++) { const t = i / 3 * TAU + .4; g.tube([[3, 3, 7], [3 + 1.15 * Math.cos(t), 3 + 1.15 * Math.sin(t), 2.7]], .09, '#D6C8B1'); } g.lathe(3, 3, [[.4, .8], [1, 1.2], [1.25, 2], [1.2, 2.7]], c, { smooth: 1, open: c });
  for (let i = 0; i < 20; i++) { const az = i * 2.4, el = .9 - (i % 5) * .14, l = 2.6 + q() * .9, pt = (t) => { const p = go(o, az, el, l * t); p[2] -= t * t * (1.6 + (i % 5) * .3); return p; }; L.push(stem(g, [o, pt(.5), pt(1)], .07, a)); for (let j = 2; j < 11; j++) for (const s of [1, -1]) L.push(leaf(g, pt(j / 11), az + s * 1.25, -.3, .78 * (1.15 - j / 12), .24, 'lance', tint(a, (q() - .5) * .3 + (i % 3) * .06), { one: true, rib: 0, sh: false })); }
  bush(g, L, [3, 3, .6, 3, 4]);
}, { hang: true });
good('palm', '散尾葵', 'plant', [9, 9, 17], pots(1, 2), (g, [a, c]) => {
  const q = rndOf('palm'), L = [], o = [4.5, 4.5, 3]; pot(g, 4.5, 4.5, 1.9, 3.2, c, 'belly');
  for (let i = 0; i < 12; i++) { const az = i * 2.4 + q() * .3, el = 1.36 - (i % 4) * .13, l = 9 + q() * 4, pt = (t) => { const p = go(o, az, el, l * t); const bow = t * t * (1.2 + (i % 4) * .9); p[0] += Math.cos(az) * bow; p[1] += Math.sin(az) * bow; p[2] -= t * t * t * 2.6; return p; }; L.push(stem(g, [o, pt(.5), pt(1)], .15, tint(a, .2))); for (let j = 5; j < 17; j++) for (const s of [1, -1]) L.push(leaf(g, pt(j / 17), az + s * .75, .25 - j * .05, 2.2 * Math.sin(PI * (j - 3) / 15) + .5, .34, 'lance', tint(a, (q() - .5) * .3), { one: true, rib: 0, sh: j % 2 === 0 })); }
  bush(g, L, [4.5, 4.5, 3, 4.4, 17]);
});
good('strelitzia', '天堂鳥', 'plant', [9, 9, 18], pots(9, 0), (g, [a, c]) => {
  const q = rndOf('bird'), L = [], o = [4.5, 4.5, 3]; pot(g, 4.5, 4.5, 1.9, 3.3, c, 'cup');
  for (let i = 0; i < 11; i++) { const az = i * 2.4 + .4, el = 1.42 - (i % 4) * .12, l = 5.4 + (i % 5) * 1.6, tip = go(o, az, el, l); L.push(stem(g, [o, go(o, az, el + .03, l / 2), tip], .22, tint(a, .16)), leaf(g, tip, az, el - .35 - q() * .3, 4.6 + q(), 1.9, 'oval', tint(a, (q() - .45) * .25), { fold: .35, curl: .18 })); }
  bush(g, L, [4.5, 4.5, 3, 4.4, 18]);
});
good('rubber', '橡皮樹', 'plant', [6, 6, 13], pots(7, 4), (g, [a, c]) => {
  const q = rndOf('rubber'), L = []; pot(g, 3, 3, 1.6, 2.9, c, 'terra'); for (const [x, y, h] of [[2.8, 3, 11.4], [3.3, 3.2, 8.6]]) { g.tube([[x, y, 2.6], [x, y, h]], .26, '#6E4B3E'); for (let i = 0; i < 12; i++) { const z = 4.4 + (h - 4) * i / 12; L.push(leaf(g, [x, y, z], i * 2.4 + x, .55 + i * .05, 2 + q() * .5, 1.1, 'oval', tint(i % 3 ? darker(a, .25) : a, (q() - .5) * .2), { fold: .35, curl: .06 })); } }
  bush(g, L, [3, 3, 4, 2.9, 13]);
});
good('banana', '芭蕉', 'plant', [10, 10, 20], pots(0, 2), (g, [a, c]) => {
  const L = [], o = [5, 5, 9]; pot(g, 5, 5, 2, 3.4, c, 'legs'); g.lathe(5, 5, [[.62, 3], [.5, 6], [.38, 9.6]], tint(a, .3)); for (let i = 0; i < 8; i++) { const az = i * 2.4, el = 1.15 - i * .09; L.push(leaf(g, [5, 5, 9 - i * .35], az, el, 7.4 - i * .3, 2.4, 'strap', tint(a, i % 2 ? .1 : -.08), { fold: .22, curl: .42 })); } void o;
  bush(g, L, [5, 5, 6, 4.8, 20]);
});
good('herbs', '一排香草', 'plant', [7, 2.4, 3], pots(2, 2), (g, [a, c]) => { const q = rndOf('herb'); [1.2, 3.5, 5.8].forEach((x, i) => { const L = []; pot(g, x, 1.2, .8, 1.3, c, 'terra'); for (let j = 0; j < 22; j++) { const az = j * 2.4, el = 1.4 - j * .05, p = go([x, 1.2, 1.2], az, el, .4 + q() * .9); L.push(leaf(g, p, az, .3 + q() * .6, i === 1 ? .8 : .45, i === 1 ? .12 : .36, i === 1 ? 'lance' : 'oval', tint(a, (q() - .5) * .4 + (i - 1) * .08), { one: true, rib: 0, sh: j % 4 === 0 })); } bush(g, L, [x, 1.2, 1.2, 1, 3]); }); }, { small: true });
good('tulips', '鬱金香', 'plant', [4, 4, 6.6], [['花', 'bloom', 0], ['瓶子', 'clay', 4]], (g, [a, c]) => {
  const q = rndOf('tulip'), L = []; g.lathe(2, 2, [[.8, 0], [1, .8], [.72, 2], [.85, 2.7]], c, { smooth: 1, open: c });
  for (let i = 0; i < 9; i++) { const az = i * 2.4, el = 1.42 - (i % 4) * .14, l = 2.6 + q() * 1.2, o = [2, 2, 2.4], tip = go(o, az, el, l); L.push(stem(g, [o, go(o, az, el + .1, l / 2), tip], .12, '#7E9A5B')); for (let j = 0; j < 5; j++) L.push(leaf(g, tip, az + j * TAU / 5, 1.1, .95, .62, 'oval', tint(a, (j % 3 - 1) * .14), { fold: .5, rib: 0, sh: j < 2 })); if (i % 2) L.push(leaf(g, go(o, az + .6, 1, .4), az + .6, .95, 2.4, .5, 'lance', '#7E9A5B', { curl: .2, rib: 0 })); }
  bush(g, L, [2, 2, 2.4, 1.9, 6.6]);
}, { small: true });
good('pampas', '蒲葦', 'plant', [5, 5, 12], [['花穗', 'paper', 1], ['瓶子', 'clay', 9]], (g, [a, c]) => {
  const q = rndOf('pampas'), L = []; g.lathe(2.5, 2.5, [[.9, 0], [1.4, 1.2], [1.2, 2.8], [.5, 3.8], [.6, 4.3]], c, { smooth: 1, open: c });
  for (let i = 0; i < 8; i++) { const az = i * 2.4, el = 1.42 - (i % 4) * .1, l = 4.4 + q() * 1.6, o = [2.5, 2.5, 4.2], tip = go(o, az, el, l); L.push(stem(g, [o, go(o, az, el + .04, l / 2), tip], .09, '#B9A88F')); for (let j = 0; j < 16; j++) L.push(leaf(g, go(o, az, el, l * (.55 + j * .035)), az + (j % 2 ? .7 : -.7), el - .3 - j * .02, 1.25 - j * .04, .34, 'lance', tint(a, (q() - .5) * .3), { one: true, rib: 0, sh: j % 5 === 0 })); }
  bush(g, L, [2.5, 2.5, 4, 2.4, 12]);
});
good('bonsai', '松樹盆栽', 'plant', [5, 4, 5.4], pots(4, 1), (g, [a, c]) => {
  const L = [], q = rndOf('bonsai'); g.box(.6, .8, 0, 4.4, 3.2, 1, c, { r: .3 }); g.box(.9, 1.1, .9, 4.1, 2.9, 1.05, '#7D8A63', { edge: 0, r: .3 }); g.tube([[2, 2, 1], [1.6, 2, 2.2], [2.8, 2, 3], [2.4, 2, 4.2]], .42, '#6E5341', { curve: 1 }); g.tube([[2.4, 2, 2.8], [3.8, 2.2, 3.2]], .26, '#6E5341');
  for (const [x, y, z, r] of [[2.3, 2, 4.4, 1.3], [3.9, 2.2, 3.4, .95], [1.1, 1.9, 3, .8]]) for (let j = 0; j < 30; j++) { const t = q() * TAU, d = Math.sqrt(q()) * r; L.push(leaf(g, [x + d * Math.cos(t), y + d * Math.sin(t), z + (r - d) * .32], t, .7 + q() * .5, .5, .3, 'lance', tint(a, (q() - .5) * .4), { one: true, rib: 0, sh: j % 5 === 0 })); }
  bush(g, L, [2.5, 2, 2.8, 2.3, 5.4]);
}, { small: true });
good('plum', '一枝梅', 'plant', [4, 4, 8], [['花', 'bloom', 0], ['瓶子', 'clay', 9]], (g, [a, c]) => {
  const L = [], q = rndOf('plum'); g.lathe(2, 2, [[.8, 0], [1.1, .7], [1, 1.5], [.34, 2.3], [.34, 3], [.46, 3.2]], c, { smooth: 1, open: c }); const br = [[[2, 2, 3], [1.4, 2, 5], [2.2, 2, 7.8]], [[1.7, 2, 4.6], [3, 2.4, 5.6], [3.8, 2.6, 6.8]], [[1.6, 2, 5.4], [.8, 1.6, 6.2], [.4, 1.6, 7.2]]];
  for (const b of br) { g.tube(b, .16, '#5A4334', { curve: 1 }); for (let i = 0; i < 6; i++) { const t = .25 + i * .15, s = t < .5 ? 0 : 1, u = (t - s * .5) * 2, p = [0, 1, 2].map((k) => b[s][k] + (b[s + 1][k] - b[s][k]) * u); for (let j = 0; j < 5; j++) L.push(leaf(g, p, j * TAU / 5 + q(), .35, .42, .4, 'round', tint(a, (q() - .5) * .2), { one: true, rib: 0, sh: j === 0 })); } }
  bush(g, L, [2, 2, 3.2, 1.9, 8]);
}, { small: true });
good('fir', '小冷杉', 'plant', [7, 7, 15], [['葉子', 'leaf', 1], ['盆子', 'wood', 1]], (g, [a, c]) => {
  const L = [], q = rndOf('fir'); g.lathe(3.5, 3.5, [[1.5, 0], [1.7, 2]], c, { open: c, fill: SOIL }); g.also(...[.5, 1.4].map((z) => { const [x, y] = g.p(3.5, 3.5, z); return ['path', { d: `M${(x - 1.58).toFixed(2)} ${y.toFixed(2)}a1.58 .91 0 0 0 3.16 0`, fill: 'none', stroke: g.c('#33363B'), 'stroke-width': .16 }]; })); g.tube([[3.5, 3.5, 2], [3.5, 3.5, 14.4]], .34, '#6E5341');
  for (let i = 0; i < 13; i++) { const z = 2.9 + i * .88, r = 3.4 * (1 - i / 13.4); for (let j = 0; j < 11 - i * .4; j++) { const az = j * TAU / (11 - i * .4) + i * .5; L.push(leaf(g, [3.5, 3.5, z + .5], az, -.32, r + q() * .3, .95, [[0, .1], [.2, .34], [.3, .2], [.45, .4], [.55, .22], [.7, .32], [.78, .16], [1, 0]], tint(a, (q() - .5) * .22 + i * .012), { fold: .1, rib: .1, sh: i % 2 === 0 })); } }
  bush(g, L, [3.5, 3.5, 2.6, 3.4, 15]);
});
good('sprout', '小盆栽', 'plant', [2.4, 2.4, 3.4], pots(3, 0), (g, [a, c]) => { const q = rndOf('sprout'), L = []; pot(g, 1.2, 1.2, .85, 1.3, c); for (let i = 0; i < 9; i++) L.push(leaf(g, go([1.2, 1.2, 1.2], i * 2.4, 1.2, .3 + i * .06), i * 2.4, .9 - i * .06, 1.3 + q() * .4, .6, 'oval', tint(a, (q() - .5) * .3), { curl: .25 })); bush(g, L, [1.2, 1.2, 1.2, 1.1, 3.4]); }, { small: true });
