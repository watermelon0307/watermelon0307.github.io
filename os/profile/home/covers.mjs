// 主頁封面的十種安靜圖樣，全部用線和色塊畫，顏色從主頁自己的色調算（--g0 貼著紙、--g4 跟紙差最多；--g5 是光，--gd 是最近的影子），六種色調都成立。
//   art('hills')      一張會填滿外框的 SVG（400×500，超出的裁掉）
// 山、海、枝葉這些看起來像手畫的不規則都用固定的亂數，同一張圖每次長得一樣。
import { h, svg } from '../../social/kit.mjs';

const rnd = (n) => () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const f = (x) => Math.round(x * 10) / 10, W = 400, H = 500;
let ids = 0; const uid = () => 'pfa' + (++ids);
const p = (d, o) => svg('path', { d, ...o }), g = (o, ...k) => svg('g', o, ...k);
const fill = (n, opacity) => ({ style: { fill: `var(--g${n})`, opacity } }), line = (n, w = 1, o) => ({ style: { fill: 'none', stroke: `var(--g${n})`, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o } });
const base = (n) => svg('rect', { width: W, height: H, ...fill(n) });
/** 往下變淡的一段：山腳的霧、海面的光 */
const fade = (id, n, a, b, o = {}) => svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1, ...o }, svg('stop', { offset: a, style: { 'stop-color': `var(--g${n})`, 'stop-opacity': 1 } }), svg('stop', { offset: b, style: { 'stop-color': `var(--g${n})`, 'stop-opacity': 0 } }));

/* 遠山：六層稜線，越近越深，山腳留霧 */
function hills() {
  const r = rnd(41), layers = [[212, 34, 1], [262, 40, 1], [306, 46, 2], [352, 40, 2], [402, 36, 3], [452, 26, 'd']], defs = [], out = [];
  layers.forEach(([y, amp, n], i) => {
    const a = r() * 9, b = r() * 9, c = r() * 9; let d = `M-10 ${H + 10}`;
    for (let x = -10; x <= W + 10; x += 5) {
      const u = x / W, ridge = Math.abs(Math.sin(u * 3.1 + a)) ** 1.5 * amp * 1.5 + Math.sin(u * 8.3 + b) * amp * .26 + Math.sin(u * 23 + c) * amp * .1 + (r() - .5) * amp * .05;
      d += `L${x} ${f(y - ridge + amp * .4)}`;
    }
    const id = uid(); defs.push(fade(id, n, .1, i < 5 ? .95 : 1.6)); out.push(p(d + `L${W + 10} ${H + 10}Z`, { style: { fill: `url(#${id})`, opacity: i < 2 ? .75 : 1 } }));
  });
  return [svg('defs', defs), base(0), svg('circle', { cx: 286, cy: 118, r: 38, ...fill(5) }), out,
    p('M92 150q7-7 14 0q7-7 14 0M118 168q5-5 10 0q5-5 10 0M70 172q4-4 8 0q4-4 8 0', line(3, 1.4))];
}
/* 海面：一條地平線，浪越近越寬，月亮下面有一道碎光 */
function sea() {
  const r = rnd(7), top = 196, near = [], glint = [];
  for (let i = 0, y = top + 7; y < H + 10; i++, y += 4 + i * .62) for (let k = 0, x = -30 + r() * 40; x < W; k++) { const w = (12 + i * 3.1) * (.5 + r()), hh = 1 + i * .12, mid = Math.abs(x + w / 2 - 262) < 26 + i * 1.5; if (r() > (mid ? .12 : .42)) (mid ? glint : near).push(`M${f(x)} ${f(y)}q${f(w / 2)} ${f(-hh)} ${f(w)} 0`); x += w + (8 + i * 2.4) * (.4 + r() * 1.6); }
  const id = uid();
  return [svg('defs', fade(id, 2, 0, 1)), base(0), svg('circle', { cx: 262, cy: 104, r: 44, ...fill(5) }), svg('rect', { y: top, width: W, height: H - top, ...fill(1) }), svg('rect', { y: top, width: W, height: 150, style: { fill: `url(#${id})`, opacity: .8 } }),
    p(near.join(''), line(3, 1.5, { opacity: .62 })), p(glint.join(''), line(5, 2.2)), p(`M0 ${top}H${W}`, line(3, 1, { opacity: .5 }))];
}
/* 麻布：經緯線交織，右邊一道縫線 */
function linen() {
  const id = uid(), r = rnd(3), slub = []; for (let i = 0; i < 46; i++) { const x = f(r() * W), y = f(r() * H), l = f(14 + r() * 40); slub.push(r() > .5 ? `M${x} ${y}h${l}` : `M${x} ${y}v${l}`); }
  return [svg('defs', svg('pattern', { id, width: 6, height: 6, patternUnits: 'userSpaceOnUse' }, svg('rect', { width: 6, height: 6, ...fill(1) }), p('M0 1.5h3M3 4.5h3', line(0, 2.1, { 'stroke-linecap': 'butt' })), p('M4.5 0v3M1.5 3v3', line(2, 2.1, { 'stroke-linecap': 'butt', opacity: .55 })))),
    svg('rect', { width: W, height: H, style: { fill: `url(#${id})` } }), p(slub.join(''), line(5, 1.3, { opacity: .55 })), p(slub.map((s) => s.replace(/M([\d.]+) ([\d.]+)/, (_, x, y) => `M${f(W - x)} ${f(H - y)}`)).join(''), line(3, 1, { opacity: .3 })),
    svg('rect', { x: 318, width: 82, height: H, style: { fill: 'var(--g3)', opacity: .5 } }), p(`M318 0V${H}`, line(4, 1, { opacity: .35 })), p(`M308 -4V${H}`, line(4, 2, { 'stroke-dasharray': '11 8', opacity: .75 })), p(`M328 5V${H}`, line(5, 2, { 'stroke-dasharray': '11 8' }))];
}
/* 格子布：寬窄不同的帶子交疊 */
function plaid() {
  const bands = [[0, 46, 2, .42], [62, 5, 4, .5], [84, 26, 3, .34], [126, 3, 4, .55]], id = uid(), S = 148;
  return [svg('defs', svg('pattern', { id, width: S, height: S, patternUnits: 'userSpaceOnUse', x: 34, y: 20 }, svg('rect', { width: S, height: S, ...fill(0) }), bands.map(([at, w, n, o]) => [svg('rect', { y: at, width: S, height: w, style: { fill: `var(--g${n})`, opacity: o } }), svg('rect', { x: at, width: w, height: S, style: { fill: `var(--g${n})`, opacity: o } })]), p(Array.from({ length: 50 }, (_, i) => `M${i * 3 - 1} 0l0 ${S}`).join(''), line(0, .7, { opacity: .35 })))),
    svg('rect', { width: W, height: H, style: { fill: `url(#${id})` } })];
}
/* 青海波：一片疊一片的半圓 */
function waves() {
  const id = uid(), R = 40, ring = (cx, cy) => [[R, 1], [31, 0], [24, 2], [15, 0], [8, 3]].map(([rr, n]) => svg('circle', { cx, cy, r: rr, ...fill(n) }));
  return [svg('defs', svg('pattern', { id, width: R * 2, height: R, patternUnits: 'userSpaceOnUse' }, [-1, 0, 1, 2, 3].flatMap((k) => (Math.abs(k) % 2 ? [0, 1] : [0, 1, 2]).map((i) => ring((Math.abs(k) % 2 ? R : 0) + i * R * 2, k * (R / 2) + R / 2))))), svg('rect', { width: W, height: H, style: { fill: `url(#${id})` } })];
}
const leaf = (x, y, a, l, w) => { const c = Math.cos(a), s = Math.sin(a), P = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`; return [`M${P(0, 0)}C${P(l * .22, -w)} ${P(l * .7, -w * .86)} ${P(l, 0)}C${P(l * .7, w * .86)} ${P(l * .22, w)} ${P(0, 0)}Z`, `M${P(0, 0)}L${P(l * .9, 0)}`, `M${P(0, 0)}C${P(l * .22, -w)} ${P(l * .7, -w * .86)} ${P(l, 0)}L${P(0, 0)}Z`]; };
/* 枝葉：從左下伸上來的一枝，葉子一面亮一面暗 */
function branch(shade) {
  const r = rnd(12), at = (t) => [40 + 250 * t + 44 * t * t, 530 - 390 * t - 90 * t * t * t], light = [], dark = [], vein = []; let stem = 'M' + at(0).join(' ');
  for (let t = 0; t <= 1.0001; t += .05) stem += 'L' + at(t).map(f).join(' ');
  for (let i = 1; i < 17; i++) { const t = .06 + i * .056, [x, y] = at(t), [x2, y2] = at(t + .01), dir = Math.atan2(y2 - y, x2 - x), side = i % 2 ? -1 : 1, l = (104 - i * 3.4) * (.86 + r() * .28), q = leaf(x, y, dir + side * (.98 - t * .34 + (r() - .5) * .2), l, l * .23); light.push(q[0]); dark.push(q[2]); vein.push(q[1]); }
  const [tx, ty] = at(1), q = leaf(tx, ty, -1.05, 70, 15); light.push(q[0]); dark.push(q[2]); vein.push(q[1]);
  if (shade) return [...light, stem];
  return [base(0), g(null, p(light.join(''), fill(2)), p(dark.join(''), fill(3)), p(vein.join(''), line(0, 1, { opacity: .8 })), p(stem, line(4, 2.6)))];
}
/* 窗影：下午斜進來的光，葉子的影子落在牆上 */
function sill() {
  const id = uid(), [a, b] = [uid(), uid()], pane = (x, y, w, hh) => `M${f(x + y * -.34)} ${f(y + x * .16)}L${f(x + w + y * -.34)} ${f(y + (x + w) * .16)}L${f(x + w + (y + hh) * -.34)} ${f(y + hh + (x + w) * .16)}L${f(x + (y + hh) * -.34)} ${f(y + hh + x * .16)}Z`;
  const panes = [[186, 34, 92, 112], [288, 34, 92, 112], [186, 156, 92, 112], [288, 156, 92, 112], [186, 278, 92, 112], [288, 278, 92, 112]].map((q) => pane(...q)).join(''), leaves = branch(true);
  return [svg('defs', svg('clipPath', { id }, p(panes)), fade(a, 5, .2, 1.15), fade(b, 1, 0, 1)), base(2), svg('rect', { width: W, height: H, style: { fill: `url(#${b})` } }), p(panes, { style: { fill: `url(#${a})`, opacity: 'var(--go, 1)' } }),
    svg('g', { 'clip-path': `url(#${id})` }, g({ transform: 'translate(330 -10) scale(-.92 .92) rotate(4)' }, p(leaves.slice(0, -1).join(''), { style: { fill: 'var(--g2)', opacity: .72 } }), p(leaves.at(-1), line(2, 5, { opacity: .8 })))), p(`M0 452H${W}`, line(3, 1.4, { opacity: .5 })), svg('rect', { y: 452, width: W, height: 48, style: { fill: 'var(--g3)', opacity: .28 } })];
}
/* 剪紙：剪刀剪出來的海藻、葉和圓 */
function cutout() {
  const weed = (x, y, a, s, n) => { const seg = []; const lobes = 6; let up = '', down = ''; for (let i = 0; i < lobes; i++) { const u = i * 24, l = 34 - Math.abs(i - 2.2) * 4.6; up += `C${u + 2} ${-l} ${u + 20} ${-l - 5} ${u + 17} -7L${u + 24} -7`; down = `C${u + 20} ${l + 5} ${u + 2} ${l} ${u} 7` + (i ? `L${u} 7` : '') + down.replace(/^/, ''); } seg.push(`M0 -7${up}C${lobes * 24 + 30} -9 ${lobes * 24 + 30} 9 ${lobes * 24} 7`); let back = ''; for (let i = lobes - 1; i >= 0; i--) { const u = i * 24, l = 34 - Math.abs(i - 2.2) * 4.6; back += `L${u + 17} 7C${u + 20} ${l + 5} ${u + 2} ${l} ${u} 7`; } return p(seg[0] + back + 'Z', { transform: `translate(${x} ${y}) rotate(${a}) scale(${s})`, ...fill(n) }); };
  return [base(0), svg('rect', { x: 0, y: 0, width: 190, height: 268, ...fill(1) }), svg('rect', { x: 212, y: 300, width: 188, height: 200, ...fill(2) }), svg('circle', { cx: 300, cy: 140, r: 66, ...fill(3) }), p('M300 74a66 66 0 0 1 0 132a92 92 0 0 0 0-132z', fill(5)),
    weed(96, 236, -84, 1.12, 4), weed(292, 486, -96, 1.02, 5), p('M28 330c40-34 96-30 128 8c-34 34-88 36-128-8zM42 402c34-22 84-18 108 14c-30 26-76 24-108-14z', fill(3)), p('M20 452c36-14 70-6 92 22c-30 16-68 8-92-22z', fill(4))];
}
/* 星圖：同心圓的刻度、星星和幾條連線 */
function stars() {
  const r = rnd(88), cx = 236, cy = 214, dots = [], tick = [];
  for (let i = 0; i < 120; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 420, s = r() ** 3 * 2.6 + .7; dots.push(svg('circle', { cx: f(cx + Math.cos(a) * d), cy: f(cy + Math.sin(a) * d), r: f(s), ...fill(r() > .3 ? 4 : 3) })); }
  for (let i = 0; i < 72; i++) { const a = i / 72 * 6.283, l = i % 6 ? 5 : 11; tick.push(`M${f(cx + Math.cos(a) * 170)} ${f(cy + Math.sin(a) * 170)}L${f(cx + Math.cos(a) * (170 + l))} ${f(cy + Math.sin(a) * (170 + l))}`); }
  const A = [[132, 118], [170, 152], [214, 158], [252, 140], [292, 176], [276, 220], [230, 214]], B = [[118, 300], [150, 326], [196, 316], [226, 350], [270, 342]], C = [[306, 72], [340, 102], [330, 144]], path = (q) => 'M' + q.map((x) => x.join(' ')).join('L');
  return [base(1), [60, 115, 170, 176, 250, 330].map((rr) => svg('circle', { cx, cy, r: rr, ...line(3, rr === 170 ? 1.2 : .8, { opacity: rr === 176 ? .9 : .55 }) })), p(Array.from({ length: 6 }, (_, i) => { const a = i / 6 * 3.1416; return `M${f(cx - Math.cos(a) * 520)} ${f(cy - Math.sin(a) * 520)}L${f(cx + Math.cos(a) * 520)} ${f(cy + Math.sin(a) * 520)}`; }).join(''), line(3, .7, { opacity: .4 })), p(tick.join(''), line(3, 1, { opacity: .8 })),
    dots, p(path(A) + 'L252 140' + path(B) + path(C), line(4, 1.2)), [...A, ...B, ...C].map(([x, y], i) => svg('circle', { cx: x, cy: y, r: i % 3 ? 3.4 : 5, ...fill(4) }))];
}
/* 等高線：真的從一片高低起伏的地形算出來 */
function contour() {
  const S = 10, nx = W / S + 1, ny = H / S + 1, bump = [[96, 120, 96, 1], [300, 176, 118, 1.25], [172, 372, 124, 1.1], [356, 430, 90, .8], [40, 300, 70, -.5], [214, 250, 66, -.55]];
  const z = Array.from({ length: ny }, (_, j) => Array.from({ length: nx }, (_, i) => bump.reduce((s, [x, y, w, k]) => s + k * Math.exp(-((i * S - x) ** 2 + (j * S - y) ** 2) / (2 * w * w * .42)), 0) + Math.sin(i * .5 + j * .22) * .03 + Math.sin(j * .47) * .03));
  const ring = (lv) => { let d = ''; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = [z[j][i], z[j][i + 1], z[j + 1][i + 1], z[j + 1][i]], P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], cut = []; for (let e = 0; e < 4; e++) { const a = q[e], b = q[(e + 1) % 4]; if ((a < lv) !== (b < lv)) { const t = (lv - a) / (b - a), A = P[e], B = P[(e + 1) % 4]; cut.push([f((A[0] + (B[0] - A[0]) * t) * S), f((A[1] + (B[1] - A[1]) * t) * S)]); } } for (let k = 0; k + 1 < cut.length; k += 2) d += `M${cut[k]}L${cut[k + 1]}`; } return d; };
  return [base(0), Array.from({ length: 15 }, (_, i) => p(ring(-.28 + i * .11), line(i % 4 ? 3 : 4, i % 4 ? .9 : 1.7, { opacity: i % 4 ? .7 : .85 }))), p('M300 166l7 14h-14zM172 362l7 14h-14z', fill(4))];
}
export const ARTS = { hills: ['遠山', hills], sea: ['海面', sea], sill: ['窗影', sill], branch: ['枝葉', () => branch()], contour: ['等高線', contour], stars: ['星圖', stars], cutout: ['剪紙', cutout], waves: ['青海波', waves], plaid: ['格子布', plaid], linen: ['麻布', linen] };
export const art = (n) => h('span.pf-art', { 'aria-hidden': 'true' }, svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid slice', 'data-so': '' }, (ARTS[n] || ARTS.hills)[1]()));
