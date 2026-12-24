// 卡帶和標籤上的圖。一個小程式一張卡帶：塑膠殼、頂上防滑的橫紋、標籤、底下插進去的方向。
// 標籤的圖是手畫的（十個現成的各一張）；自己做的從八種圖樣裡挑一種，配上卡帶的顏色。
// 顏色：--lb 標籤底色、--lb2 深一點、--lb3 淡一點，都從 --tone 來；k 是墨、c 是紙、r 是紅，印刷的顏色，日夜一樣。
import { h, svg } from '../../social/kit.mjs';

const P = (d, c, o) => svg('path.' + c, { d, ...o }), C = (cx, cy, r, c) => svg('circle.' + c, { cx, cy, r }), R = (x, y, width, height, c, o) => svg('rect.' + c, { x, y, width, height, ...o }), T = (x, y, t, c, o) => svg('text.' + c, { x, y, ...o }, t);
const polar = (cx, cy, r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)].map((n) => +n.toFixed(2)), range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const wedge = (cx, cy, r, a, b) => { const [x, y] = polar(cx, cy, r, a), [u, v] = polar(cx, cy, r, b); return `M${cx} ${cy}L${x} ${y}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${u} ${v}Z`; };
/** 一顆骰子（三個面），點子跟著面斜 */
const die = (x, y, s, [a, b, c]) => {
  const w = s * .866, dots = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] }, face = (n, m, k) => dots[n].map(([u, v]) => svg('circle.' + k, { cx: u * .27, cy: v * .27, r: .095, transform: `matrix(${m.join(' ')})` }));
  return [P(`M${x} ${y - s}L${x + w} ${y - s / 2}L${x} ${y}L${x - w} ${y - s / 2}Z`, 'c'), P(`M${x - w} ${y - s / 2}L${x} ${y}V${y + s}L${x - w} ${y + s / 2}Z`, 'c2'), P(`M${x + w} ${y - s / 2}L${x} ${y}V${y + s}L${x + w} ${y + s / 2}Z`, 'c3'),
    face(a, [w, s / 2, -w, s / 2, x, y - s / 2], a === 1 ? 'r' : 'k'), face(b, [w, s / 2, 0, s, x - w / 2, y + s / 4], b === 1 ? 'r' : 'k'), face(c, [w, -s / 2, 0, s, x + w / 2, y + s / 4], c === 1 ? 'r' : 'k')];
};
/** 每一張都畫在 128×84 的格子裡 */
const ART = {
  lots: () => [R(0, 62, 128, 22, 'lb2'), [-25, -12, 14, 27].map((a) => svg('g', { transform: `rotate(${a} 64 74)` }, R(61, 16, 6, 56, 'c'), R(61, 16, 6, 9, 'r'))), svg('g', { transform: 'rotate(2 64 74)' }, R(60.5, 5, 7, 62, 'c'), R(60.5, 5, 7, 10, 'r'), P('M64 20v3M64 26v3M64 32v3', 'kl')), P('M43 40h42l-3 40q-18 5-36 0Z', 'w1'), P('M43 40h42l-.5 6.5h-41ZM45 62h38l-.5 6h-37Z', 'w2')],
  split: () => [R(0, 0, 64, 84, 'lb2'), C(27, 60, 13, 'g1'), C(27, 60, 9, 'g2'), C(103, 32, 13, 'g1'), C(103, 32, 9, 'g2'), P('M45 6h38v68l-3.2-4-3.1 4-3.2-4-3.2 4-3.1-4-3.2 4-3.2-4-3.1 4-3.2-4-3.2 4-3.1-4Z', 'c'), P('M51 15h13M51 24h26M51 31h26M51 38h20', 'kl'), P('M45 47h38', 'kd'), P('M51 56h10M69 56h8', 'kb')],
  days: () => [P('M0 84V52L128 20V84Z', 'lb2'), svg('g', { transform: 'rotate(-5 64 42)' }, R(39, 12, 52, 62, 'c3'), R(37, 9, 52, 62, 'c'), P('M37 9h52v14H37Z', 'r'), C(49, 9, 2.2, 'k'), C(77, 9, 2.2, 'k'), T(63, 60, '12', 'n', { 'font-size': 40, 'text-anchor': 'middle' }), P('M89 60v11H76Z', 'c3'))],
  duty: () => [C(64, 46, 46, 'lb2'), C(64, 44, 31, 'c'), C(64, 44, 21.5, 'c2'), C(64, 44, 20, 'c'), P('M52 35a15 15 0 0 1 14-7', 'wl'), P('M20 58A46 46 0 0 1 22 26M22 26l-7.5 2.5M22 26l3 7.6M108 30a46 46 0 0 1-2 32M106 62l7.6-2.4M106 62l-3-7.6', 'rl'), C(94, 14, 5, 'o'), C(104, 22, 3, 'o'), C(88, 22, 2.4, 'o')],
  dice: () => [P('M0 58L128 40V84H0Z', 'lb2'), svg('g', { transform: 'rotate(-7 44 46)' }, die(44, 46, 22, [5, 1, 3])), svg('g', { transform: 'rotate(9 89 42)' }, die(89, 44, 17, [2, 6, 4]))],
  wheel: () => [C(64, 50, 43, 'k'), range(8, (i) => P(wedge(64, 50, 40, i * Math.PI / 4 - Math.PI / 8, (i + 1) * Math.PI / 4 - Math.PI / 8), ['r', 'c', 'lb3', 'g2'][i % 4])), C(64, 50, 9, 'k'), C(64, 50, 5, 'g2'), P('M57 1h14l-7 15Z', 'c'), range(16, (i) => { const [x, y] = polar(64, 50, 41.6, i * Math.PI / 8); return C(x, y, 1.2, 'c'); })],
  digits: () => [P('M0 0H128V34H0Z', 'lb2'), ['7', '2', '?', '5'].map((t, i) => [R(11 + i * 27, 17, 24, 31, i === 2 ? 'lb' : 'c', { rx: 2 }), i === 2 && R(11.6 + i * 27, 17.6, 22.8, 29.8, 'cl', { rx: 2 }), T(23 + i * 27, 42, t, i === 2 ? 'nc' : 'n', { 'font-size': 28, 'text-anchor': 'middle' })]), T(64, 75, '1A2B', 'nc', { 'font-size': 21, 'text-anchor': 'middle', 'letter-spacing': 5 })],
  stamps: () => [svg('g', { transform: 'rotate(-4 64 42)' }, R(9, 11, 110, 64, 'c', { rx: 3 }), range(10, (i) => { const x = 25 + (i % 5) * 19.6, y = 31 + (i / 5 | 0) * 25; return i < 6 ? svg('g', { transform: `rotate(${[-12, 8, -5, 14, -9, 4][i]} ${x} ${y})` }, C(x, y, 8.6, 'r'), P(`M${x - 4} ${y + 1}l3 3 5.4-7`, 'wl')) : i === 9 ? [C(x, y, 8, 'dash'), P(`M${x} ${y - 5}l1.6 3.4 3.7.4-2.8 2.5.8 3.7-3.3-1.9-3.3 1.9.8-3.7-2.8-2.5 3.7-.4Z`, 'g1')] : C(x, y, 8, 'dash'); }))],
  drinks: () => [P('M0 66H128V84H0Z', 'lb2'), svg('g', { transform: 'rotate(6 64 46)' }, P('M68 2l5 1-5 22h-5Z', 'r'), P('M44 21h40l-1 6H45Z', 'c'), P('M46 27h36l-5 51H51Z', 't1'), P('M46 27h36l-1.7 17H47.7Z', 'c2'), range(11, (i) => C([54, 60, 66, 72, 57, 63, 69, 75, 55.5, 62, 68][i], [73, 74.5, 74.5, 72, 67, 68.5, 68, 66, 60.5, 62, 61.5][i], 2.9, 'k')))],
  where: () => [P('M0 84V60Q34 40 64 56T128 44V84Z', 'lb2'), P('M22 66C52 66 36 38 62 40S78 62 104 26', 'road'), P('M22 66C52 66 36 38 62 40S78 62 104 26', 'mid'), P('M13 60l9-8 9 8v11H13Z', 'c'), P('M20 71v-6h4v6Z', 'k'), P('M104 28c-6-7-9-10-9-15a9 9 0 0 1 18 0c0 5-3 8-9 15Z', 'r'), C(104, 13, 3.4, 'c'), C(60, 40, 4.6, 'g2')],
  // ── 自己做的：八種圖樣 ──
  p0: () => [range(9, (i) => P(wedge(64, 84, 130, (i - 4.5) * .36, (i - 4.5) * .36 + .18), 'lb2')), C(64, 84, 34, 'r'), C(64, 84, 26, 'g2')],
  p1: () => [C(92, 28, 15, 'g2'), P('M0 62Q30 34 62 56T128 46V84H0Z', 'lb2'), P('M0 74Q40 52 76 70T128 64V84H0Z', 'k')],
  p2: () => range(5, (i) => P(`M-4 ${20 + i * 15}q8.5-11 17 0t17 0 17 0 17 0 17 0 17 0 17 0 17 0`, i === 2 ? 'wr' : i % 2 ? 'wc' : 'wd')),
  p3: () => range(40, (i) => C(12 + (i % 8) * 15, 12 + (i / 8 | 0) * 15, i === 19 ? 6 : 1.6 + ((i % 8) + (i / 8 | 0)) * .32, i === 19 ? 'r' : 'c')),
  p4: () => [range(6, (i) => R(8 + i * 19, 66 - i * 11, 19, 84, i % 2 ? 'lb2' : 'lb3')), C(112, 12, 7, 'r')],
  p5: () => [[44, 34, 24, 14].map((r, i) => C(28, 84, r * 1.5, ['lb2', 'c', 'r', 'k'][i])), [36, 26, 16].map((r, i) => C(112, 0, r, ['lb3', 'k', 'g2'][i]))],
  p6: () => [R(0, 0, 64, 42, 'lb2'), R(64, 42, 64, 42, 'lb2'), C(32, 21, 13, 'c'), P('M83 50h26v26H83Z', 'r'), P('M96 6l15 28H81Z', 'g2'), P('M20 51l24 24M44 51L20 75', 'xl')],
  p7: () => [P('M64 80V22', 'kl2'), range(4, (i) => [P(`M64 ${72 - i * 14}c-6-16-20-18-30-16 2 12 14 20 30 16Z`, i % 2 ? 'g2' : 'c'), P(`M64 ${66 - i * 14}c6-16 20-18 30-16-2 12-14 20-30 16Z`, i % 2 ? 'c' : 'g2')]), C(64, 14, 6, 'r')]
};
export const PATTERNS = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
export const label = (art) => svg('svg.forge-art', { viewBox: '0 0 128 84', preserveAspectRatio: 'xMidYMid slice', 'data-so': '', 'aria-hidden': 'true' }, (ART[art] || ART.p0)());

const SHELL = 'M10 3H132V14H157V158a7 7 0 0 1-7 7H10a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7Z', GRIP = range(5, (i) => `M11 ${8.5 + i * 3.6}H${i < 2 ? 126 : 149}`).join('');
/** 一張卡帶。o：tone、art、title、off（停用）、blank（空白的，還沒寫）*/
export const cart = (o) => h('span.forge-cart', { class: [o.tone || 't0', o.off && 'off', o.blank && 'blank'], 'aria-hidden': 'true' },
  svg('svg.shell', { viewBox: '0 0 160 168', 'data-so': '' }, P(SHELL, 'body'), P('M4.2 158V10.2A6 6 0 0 1 10.2 4.2H131', 'lit'), P(GRIP, 'grip'), P(GRIP, 'grip2', { transform: 'translate(0 1.1)' }), R(14.5, 31.5, 131, 116, 'sink', { rx: 6 }), P('M74 153.5h12l-6 6.5Z', 'way')),
  h('span.lab', o.blank ? h('i.lines') : label(o.art), h('b', { 'data-no-hans': '' }, h('span', o.title || '還沒有名字')), o.off && h('i.stop', '停用')));
