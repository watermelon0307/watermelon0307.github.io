// 時間膠囊的東西：信封、封蠟、麻繩、夾進信裡的葉子、一層一層的土。都是剪紙的樣子，自己畫的。
import { svg, face } from '../../social/kit.mjs';

export const PAPERS = [['kraft', '牛皮紙'], ['cream', '米白'], ['mist', '灰藍'], ['moss', '苔綠'], ['rose', '藕粉']];
export const WAXES = [['brick', '磚紅'], ['ink', '墨藍'], ['pine', '松綠'], ['gold', '金棕'], ['plum', '梅紫']];
export const SEALS = [['moon', '月亮'], ['leaf', '葉子'], ['star', '星星'], ['sea', '海浪'], ['name', '名字'], ['twine', '麻繩']];
const has = (list, k) => (list.some((x) => x[0] === k) ? k : list[0][0]);
/** 信封長什麼樣子：{ p 紙, c 蠟的顏色, s 圖案 }，不認得的用第一個 */
export const waxOf = (w) => ({ p: has(PAPERS, w?.p), c: has(WAXES, w?.c), s: has(SEALS, w?.s) });
const P = (d, o) => svg('path', { d, ...o });

const MARK = {
  moon: () => P('M3.5-9.5A9.6 9.6 0 1 0 9.5 5.5 8 8 0 0 1 3.5-9.5Z'),
  leaf: () => [P('M-8 8.5C-10-3-2-10 9-9 10 3 3 10-8 8.5Z'), P('M-9.5 10L4-4', { class: 'cut' })],
  star: () => P('M0-10.5L2.8-3.5 10.2-3 4.5 1.8 6.3 9-0 5-6.3 9-4.5 1.8-10.2-3-2.8-3.5Z'),
  sea: () => P('M-10-4.5c3.3-4 6.7-4 10 0s6.7 4 10 0M-10 1.5c3.3-4 6.7-4 10 0s6.7 4 10 0M-10 7.5c3.3-4 6.7-4 10 0s6.7 4 10 0', { class: 'line' })
};
const BLOB = 'M1-20.5C8-21.5 15-17 18.5-11.5 21-7 20-2 21 3 21.5 9 17 15 12 18 7 21.5 1 20-4 21-10 21.5-16.5 17-19 11.5-21.5 6-20-1-19.5-6.5-18-14-10-20 1-20.5Z';
/** 一塊封蠟（座標中心在 0,0，半徑 20） */
export const seal = (w, name = '') => svg('g.wax', P(BLOB, { class: 'drip', transform: 'translate(.6 1.8)' }), P(BLOB, { class: 'body' }), svg('circle', { r: 14.2, class: 'dent' }), svg('g.mark', w.s === 'name' ? svg('text', { y: .6 }, face(name || '信')) : (MARK[w.s] || MARK.moon)()));
/** 郵票上的圖：跟封口同一個 */
export const motif = (w, name) => svg('svg.cap-motif', { class: 'w-' + w.c, viewBox: '-15 -14 30 28', 'data-so': '', 'aria-hidden': 'true' }, w.s === 'name' ? svg('text', { y: .6 }, face(name || '信')) : w.s === 'twine' ? P('M0 0C-5-8-13-7-12-1-11 4-5 3 0 0 5 3 11 4 12-1 13-7 5-8 0 0C-1 4-4 7-7 11M0 0C1 4 4 7 7 11', { class: 'line' }) : MARK[w.s]());
const TWINE = () => svg('g.twine', P('M100 0V132M0 58H200', { class: 'a' }), P('M100 58c-20-20-43-17-40-5 3 11 25 11 40 5 15 6 37 6 40-5 3-12-20-15-40 5', { class: 'b' }), P('M100 58c-6 9-15 13-21 24M100 58c6 8 11 14 13 26', { class: 'b' }), svg('circle', { cx: 100, cy: 58, r: 4.2, class: 'k' }));
// 三折的信：a 往下、c 往上，都折到中間那一格上
const LETTER = () => svg('g.letter', svg('g.fb', svg('rect', { x: 14, y: -104, width: 172, height: 46 }), P('M30 -92H148M30 -80H160M30 -68H140')), svg('g.fc', svg('rect', { x: 14, y: -58, width: 172, height: 46 }), P('M30 -46H152M30 -34H96')), svg('g.fa', svg('rect', { x: 14, y: -150, width: 172, height: 46 }), P('M30 -136H84M30 -120H156')));
/** 信封背面。每一塊都能分開動：flap 蓋子（從上緣翻）、letter 三折的信、tie 封口。open＝已經拆開 */
export function envelope(wax, { name = '', open = false, letter = open, class: cls } = {}) {
  const w = waxOf(wax), twine = w.s === 'twine';
  return svg('svg.cap-env', { class: ['p-' + w.p, 'w-' + w.c, open && 'open', cls], viewBox: '0 0 200 132', 'data-so': '', 'aria-hidden': 'true' },
    svg('rect', { width: 200, height: 132, rx: 2.5, class: 'in' }), svg('g.flap.up', P('M1 0H199L111 78Q100 87 89 78Z'), P('M13 0H187L109 69Q100 77 91 69Z', { class: 'lin' })), letter && LETTER(),
    svg('g.pocket', P('M0 0L94 71 3 132H0Z', { class: 's' }), P('M200 0L106 71 197 132H200Z', { class: 's' }), P('M1.5 132L88 66Q100 57 112 66L198.5 132Z', { class: 'b' })), svg('g.flap.down', P('M1 0H199L111 78Q100 87 89 78Z', { class: 'sh' }), P('M1 0H199L111 76Q100 85 89 76Z')),
    twine ? svg('g.tie', TWINE()) : svg('g.tie', { transform: 'translate(100 74)' }, seal(w, name)));
}

// ---------- 夾進信裡的 ----------
const PETAL = 'M24 22C13 17 14 5 20 6c3 .5 4 3 4 5 0-2 1-4.5 4-5 6-1 7 11-4 16Z';
const PRESS = {
  ginkgo: ['銀杏', () => [P('M24.5 45C23.6 38 23.4 33 23.3 29.5 14 31 6 26 3.5 15.5 10 8 18 7.5 23.6 12.5 23.8 9.5 24.6 9.5 24.8 12.5 30.4 7.5 38.4 8 44.9 15.5 42.4 26 34.4 31 25.2 29.5 25.3 33 25.5 38 26.3 45Z', { class: 'a' }), P('M24 27L12 14M24 27l-5-15M24.5 27L36.5 14M24.5 27l5-15', { class: 'v' })]],
  maple: ['楓葉', () => [P('M24 3l3.4 9.5 6.8-3.2-1.8 8.3 11-1-5.2 6.8 4.3 5-11.3 1.9 1 5.2-7-1.8V45h-2.4V33.7l-7 1.8 1-5.2L5.5 28.4l4.3-5L4.6 16.6l11 1-1.8-8.3 6.8 3.2Z', { class: 'a' }), P('M24 32V11M24 29L11 19.5M24 29l13-9.5', { class: 'v' })]],
  clover: ['三葉草', () => [P('M24 23c0 9 2 16 6 22', { class: 's' }), [0, 118, 242].map((r) => P(PETAL, { class: 'a', transform: `rotate(${r} 24 23)` })), [0, 118, 242].map((r) => P('M24 21V12', { class: 'v', transform: `rotate(${r} 24 23)` }))]],
  daisy: ['雛菊', () => [Array.from({ length: 13 }, (_, i) => svg('ellipse', { cx: 24, cy: 11, rx: 3, ry: 9, class: 'a', transform: `rotate(${i * 27.7} 24 24)` })), svg('circle', { cx: 24, cy: 24, r: 5.6, class: 'b' })]],
  fern: ['蕨葉', () => [P('M14 46C16 32 22 16 38 4', { class: 's' }), Array.from({ length: 9 }, (_, i) => { const t = i / 9, x = 14.6 + t * t * 21 + t * 2, y = 41 - t * 34, k = 1.05 - t * .72; return [-1, 1].map((d) => P('M0 0C3-4 9-5 13-2 9 2 4 3 0 0Z', { class: 'a', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${d < 0 ? 196 + t * 30 : -4 + t * 6}) scale(${k.toFixed(2)})` })); })]]
};
export const LEAVES = Object.entries(PRESS).map(([k, [label]]) => [k, label]);
export const leafName = (k) => (PRESS[k] || PRESS.ginkgo)[0];
export const pressed = (k, size = 48, turn = 0) => svg('svg.cap-leaf', { class: 'l-' + (PRESS[k] ? k : 'ginkgo'), viewBox: '0 0 48 48', width: size, height: size, style: { '--r': turn + 'deg' }, 'data-so': '', role: 'img', 'aria-label': leafName(k) }, (PRESS[k] || PRESS.ginkgo)[1]());

// ---------- 土 ----------
const seeded = (n) => { let s = (n * 7919 + 13) % 2147483647; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** 一層土的上緣：手撕的邊。n 換一個就是另一種起伏 */
export function edge(n) {
  const r = seeded(n + 3); let x = 0, y = 12 + r() * 8, d = `M0 40V${y.toFixed(1)}`;
  while (x < 400) { const to = x + 24 + r() * 34, nx = to > 374 ? 400 : to, ny = 5 + r() * 20; d += `Q${(x + (nx - x) * .5).toFixed(1)} ${(y + (r() - .5) * 9).toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)}`; x = nx; y = ny; }
  return svg('svg.cap-edge', { viewBox: '0 0 400 40', preserveAspectRatio: 'none', 'data-so': '', 'aria-hidden': 'true' }, P(d + 'V40Z', { class: 'sh', transform: 'translate(0 -3.4)' }), P(d + 'V40Z', { class: 'hi', transform: 'translate(0 -1.1)' }), P(d + 'V40Z'));
}
// 地面上下的東西照一樣的大小畫，平板畫寬一點，不是放大。W 是畫布多寬
const strip = (cls, W, y, H, ...kids) => svg('svg.' + cls, { viewBox: `0 ${y} ${W} ${H}`, style: { aspectRatio: W + '/' + H }, 'data-so': '', 'aria-hidden': 'true' }, kids);
/** 地面上的草：一叢一叢，不是一整排 */
export function grass(W = 400) {
  const r = seeded(5), out = [], blade = (x, k, b, w) => out.push(`M${(x - w).toFixed(1)} 52Q${(x + b * .2).toFixed(1)} ${(52 - k * .62).toFixed(1)} ${(x + b).toFixed(1)} ${(52 - k).toFixed(1)}Q${(x + w * .8 + b * .28).toFixed(1)} ${(52 - k * .5).toFixed(1)} ${(x + w).toFixed(1)} 52Z`);
  for (const [at, n, tall] of [[14, 4, 20], [52, 8, 30], [118, 3, 16], [196, 5, 22], [262, 3, 17], [318, 10, 34], [382, 5, 24], [446, 3, 15], [506, 9, 31], [571, 4, 18], [640, 7, 27], [688, 4, 20]]) if (at < W) for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 3.4; blade(at + o + (r() - .5) * 3, 24 + tall * (.55 + r() * .45) * (1 - Math.abs(o) / (n * 4.4)), o * .9 + (r() - .5) * 9, 1.3 + r() * .9); }
  return strip('cap-grass', W, -14, 68, P(out.join('')));
}
/** 土裡的石頭：越深越少、越老 */
export function bits(n, W = 400) {
  const r = seeded(n * 5 + 2), stone = () => { const x = 30 + r() * (W - 50), y = 14 + r() * 24, w = 4 + r() * 10, q = w * (.55 + r() * .3); return P(`M${(x - w).toFixed(1)} ${y.toFixed(1)}Q${(x - w * .8).toFixed(1)} ${(y - q).toFixed(1)} ${x.toFixed(1)} ${(y - q * .9).toFixed(1)}T${(x + w).toFixed(1)} ${(y + q * .1).toFixed(1)}Q${(x + w * .7).toFixed(1)} ${(y + q * .8).toFixed(1)} ${(x - w * .1).toFixed(1)} ${(y + q * .8).toFixed(1)}T${(x - w).toFixed(1)} ${y.toFixed(1)}Z`); };
  return strip('cap-bits', W, 0, 52, Array.from({ length: Math.round(([5, 6, 5, 4, 0][n] || 0) * W / 400) }, stone));
}
/** 草的根：從草叢底下長出來，越往下越細 */
export const roots = (W = 400) => strip('cap-roots', W, -12, 52, P('M316-12c2 12-3 18-1 28 1 7-3 11-4 17M196-12c-1 9 3 13 1 22M384-12c-2 9 3 13 1 22' + (W > 400 ? 'M506-12c-3 11 3 17 1 27-1 7 3 11 2 18M640-12c2 10-3 14-1 24' : '')), P('M315 2c6 3 12 3 15 10 2 5 1 8 5 12M316 12c-7 1-13 3-16 11M328 9c4-1 8 0 11 4M197 2c5 1 7 4 8 9M118-12c1 8-2 11 0 18M262-12c-1 7 2 10 1 16M385 0c-5 2-7 5-8 10' + (W > 400 ? 'M506 2c-7 2-11 4-13 12M507 13c6 1 11 3 13 9M640 0c6 1 9 4 11 10M446-12c1 8-2 10 0 17M571-12c-1 8 2 11 1 18' : ''), { class: 'thin' }));
/** 最底下的菊石：很久以前就在那裡的東西 */
export function fossil() {
  const R = (a) => 3.1 * Math.exp(.158 * a), at = (a, k = 1) => [(Math.cos(a) * R(a) * k).toFixed(1), (Math.sin(a) * R(a) * k).toFixed(1)], turn = 6.283, end = turn * 2.55; let d = 'M' + at(0).join(' '); for (let a = .2; a <= end; a += .2) d += 'L' + at(a).join(' ');
  const ribs = []; for (let a = turn * .7; a < end - .15; a += .26) { const [x1, y1] = at(a), [x2, y2] = at(a - .14, .42 + .1), q = at(a - .02, .78); ribs.push(`M${x1} ${y1}Q${q.join(' ')} ${x2} ${y2}`); }
  return svg('svg.cap-fossil', { viewBox: '-42 -44 84 84', 'data-so': '', 'aria-hidden': 'true' }, P(d), P(ribs.join(''), { class: 'rib' }));
}
/** 蓋住信封下緣的土，看起來才是埋著的。n 換一個就是另一種堆法 */
export function clods(n) {
  const r = seeded(n * 3 + 11); let x = -8, y = 112 + r() * 10, d = `M-8 146V${y.toFixed(1)}`; while (x < 208) { const nx = Math.min(208, x + 16 + r() * 30), ny = 104 + r() * 22; d += `Q${((x + nx) / 2).toFixed(1)} ${(Math.min(y, ny) - r() * 6).toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)}`; x = nx; y = ny; }
  return svg('svg.cap-clods', { viewBox: '0 0 200 132', 'data-so': '', 'aria-hidden': 'true' }, P(d + 'V146Z'), Array.from({ length: 4 }, () => svg('circle', { cx: (r() * 196).toFixed(1), cy: (99 + r() * 6).toFixed(1), r: (.8 + r() * 1.1).toFixed(1) })));
}
/** 曬衣繩：中間往下垂 */
export const rope = () => svg('svg.cap-rope', { viewBox: '0 0 100 30', preserveAspectRatio: 'none', 'data-so': '', 'aria-hidden': 'true' }, P('M0 2Q50 50 100 2'));
/** 還沒埋東西：土裡先挖好一個信封大小的位置 */
export const hole = () => svg('svg.cap-holes', { viewBox: '0 0 200 132', 'data-so': '', 'aria-hidden': 'true' }, P('M4 5C40 1 158 0 196 4 200 34 199 96 197 127 150 131 46 132 3 128 0 92 1 40 4 5Z', { class: 'dug' }), P('M12 12H188V120H12ZM12 12L92 68Q100 74 108 68L188 12', { class: 'line' }));
