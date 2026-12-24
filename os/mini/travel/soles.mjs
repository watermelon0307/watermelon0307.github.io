// 腳印。八種鞋底，全部照同一個腳型的輪廓算出來：左腳畫一次，右腳鏡射。
import { svg } from '../../social/kit.mjs';
import { dice } from './art.mjs';

const f1 = (n) => +n.toFixed(1), FOOT = 'M23 2C32 2 37 12 36.500 24C36 34 30 41 29.500 51C29.200 58 32.500 62 32.500 71C32.500 82 27 90 19.500 90C11.500 90 7 82 7.200 71C7.400 62 9.600 58 9 50C8.400 42 3.600 35 3.600 23C3.600 11 13 2 23 2Z';
/** 每一個高度，鞋底左邊、右邊在哪 */
const EDGE = (() => {
  const n = FOOT.match(/-?[\d.]+/g).map(Number), pts = []; let x = n[0], y = n[1];
  for (let i = 2; i + 5 < n.length; i += 6) { const [a, b, c, d, e, g] = n.slice(i, i + 6); for (let k = 0; k <= 40; k++) { const t = k / 40, u = 1 - t; pts.push([u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * e, u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * g]); } x = e; y = g; }
  const out = []; for (let h = 0; h <= 92; h++) { const near = pts.filter((p) => Math.abs(p[1] - h) < 1.2).map((p) => p[0]); out.push(near.length ? [Math.min(...near), Math.max(...near)] : null); } return out;
})();
const L = (y) => (EDGE[Math.round(Math.max(3, Math.min(89, y)))] || [20, 20])[0], R = (y) => (EDGE[Math.round(Math.max(3, Math.min(89, y)))] || [20, 20])[1];
const line = (d, w) => svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), fill = (d, o) => svg('path', { d, fill: 'currentColor', ...o }), rim = (w = 1.1) => line(FOOT, w);
/** 從 a 到 b 每隔 s 一道，f(y) 給那一道的線 */
const rows = (a, b, s, f) => { let d = ''; for (let y = a; y <= b; y += s) d += f(y); return d; };
const wave = (y) => { const l = L(y) + 3.4, r = R(y) - 3.4, n = 4, w = (r - l) / n; let d = `M${f1(l)} ${y}`; for (let i = 0; i < n; i++) d += `q${f1(w / 4)} -2.600 ${f1(w / 2)} 0t${f1(w / 2)} 0`; return d; };
const vee = (y, k = 5) => { const l = L(y) + 3.2, r = R(y) - 3.2, m = (l + r) / 2; return `M${f1(l)} ${y}L${f1(m - 1.6)} ${f1(y + k)}M${f1(m + 1.6)} ${f1(y + k)}L${f1(r)} ${y}`; };
/** 兩塊實心：前掌和鞋跟。小的腳印都用這個，縮小了還認得出來 */
const BLOCKS = (() => { const side = (a, b, i, inset) => { const p = []; for (let y = a; y <= b; y += 3) p.push([EDGE[y][i] + (i ? -inset : inset), y]); return p; }, poly = (p) => 'M' + p.map(([x, y]) => f1(x) + ' ' + f1(y)).join('L') + 'Z'; return poly([...side(4, 49, 0, .6), ...side(4, 49, 1, .6).reverse()]).replace('Z', 'Z') + poly([...side(61, 88, 0, .6), ...side(61, 88, 1, .6).reverse()]); })();
const paw = (x, y, s, a) => svg('g', { transform: `translate(${x} ${y}) rotate(${a}) scale(${s})` }, fill('M0 1C6 1 10 6 10 11C10 16 5 16 0 14C-5 16 -10 16 -10 11C-10 6 -6 1 0 1Z'), [[-10.5, -2, -24], [-4.2, -8.5, -8], [4.2, -8.5, 8], [10.5, -2, 24]].map(([a1, b, r]) => svg('ellipse', { cx: a1, cy: b, rx: 3.3, ry: 4.6, fill: 'currentColor', transform: `rotate(${r} ${a1} ${b})` })));

export const SOLES = [['wave', '帆布鞋'], ['run', '慢跑鞋'], ['lug', '登山鞋'], ['dress', '皮鞋'], ['dots', '拖鞋'], ['geta', '木屐'], ['bare', '光腳'], ['paw', '貓']];
const DRAW = {
  wave: () => [rim(), line(rows(9, 45, 5.2, wave), 2.7), line(rows(65, 85, 5.2, wave), 2.7)],
  run: () => [line(rows(8, 42, 6.4, (y) => vee(y)), 3.5), line(rows(62, 80, 6.4, (y) => vee(y)), 3.5), line(`M19.500 48V57`, 2.4)],
  lug: () => [rim(), fill(rows(12, 46, 7.4, (y) => { const l = L(y) + 2.6, r = R(y) - 2.6; return `M${f1(l)} ${y - 2.4}h6.400l1.600 4.800h-8ZM${f1(r)} ${y - 2.4}h-6.400l-1.600 4.800h8Z`; }) + rows(66, 82, 7.4, (y) => { const l = L(y) + 2.6, r = R(y) - 2.6; return `M${f1(l)} ${y - 2.4}h6.400l1.600 4.800h-8ZM${f1(r)} ${y - 2.4}h-6.400l-1.600 4.800h8Z`; })), fill(rows(15.7, 42, 7.4, (y) => { const m = (L(y) + R(y)) / 2; return `M${f1(m - 3)} ${y}l3-2.800 3 2.800-3 2.800Z`; }))],
  dress: () => [fill(BLOCKS), svg('g', { fill: 'none', stroke: 'var(--sole-gap, #fff)', 'stroke-width': 1.1, 'stroke-dasharray': '.1 3.300', 'stroke-linecap': 'round' }, svg('path', { d: 'M' + [8, 14, 20, 26, 32, 38, 44].map((y) => f1(L(y) + 3.6) + ' ' + y).join('L') }), svg('path', { d: 'M' + [8, 14, 20, 26, 32, 38, 44].map((y) => f1(R(y) - 3.6) + ' ' + y).join('L') }), svg('path', { d: 'M11 70C11.500 80 14 86 19.500 86S28 80 28.500 70' }))],
  dots: () => { let d = ''; for (let y = 8, k = 0; y < 88; y += 5.3, k++) for (let x = L(y) + 4 + (k % 2) * 2.9; x < R(y) - 3; x += 5.8) d += `M${f1(x - 1.6)} ${f1(y)}a1.600 1.600 0 1 0 3.200 0a1.600 1.600 0 1 0 -3.200 0`; return [rim(1.3), fill(d)]; },
  geta: () => [svg('rect', { x: 7.5, y: 4, width: 25, height: 84, rx: 7.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2 }), fill('M7 24h26v8.500H7ZM7 59.500h26v8.500H7Z'), svg('g', { fill: 'currentColor' }, [[20, 13], [12.5, 44], [27.5, 44]].map(([cx, cy]) => svg('circle', { cx, cy, r: 1.9 })))],
  bare: () => [fill('M31 21C35 27 34.500 36 30.500 42C27.500 47 26 52 26.800 60C27.500 67 29 72 28 79C27 87 22.500 90 18 90C11.500 90 8.800 84.500 9.300 77C9.800 68 9.200 60 7.200 50C5.200 41 3 34 5 27C8 17 25 13 31 21Z'), svg('g', { fill: 'currentColor' }, [[29.8, 9.2, 5, 6.2], [20.4, 6.4, 3.3, 4.2], [13.7, 8.6, 2.9, 3.6], [8.1, 12.8, 2.6, 3.2], [4, 18.6, 2.3, 2.9]].map(([cx, cy, rx, ry]) => svg('ellipse', { cx, cy, rx, ry })))],
  paw: () => [paw(26, 27, .92, 8), paw(13.5, 69, .92, -6)]
};
/** 這個人沒選過的時候穿哪一雙 */
export const shoeOf = (pid) => SOLES[Math.floor(dice('sole' + pid)() * 6)][0];
const G = (right, ...n) => svg('g', { transform: right ? 'translate(40 0) scale(-1 1)' : null }, n);
/** 一個腳印。kind 'none'＝還沒踩，只有虛線；mini＝很小的時候 */
export const sole = (kind, { right = false, h = 72, mini = false, cls } = {}) => svg('svg.sole', { viewBox: '0 0 40 92', width: f1(h * 40 / 92), height: h, class: cls, 'data-so': '', 'aria-hidden': 'true' }, G(right, kind === 'none' ? svg('path', { d: FOOT, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-dasharray': '3.600 4', 'stroke-linecap': 'round' }) : mini ? fill(BLOCKS) : (DRAW[kind] || DRAW.wave)()));
/** 直接畫進別的 SVG：中心在 (x, y)，高 h，轉 a 度 */
export const step = (x, y, h, a, right, o) => svg('path', { d: BLOCKS, fill: 'currentColor', transform: `translate(${f1(x)} ${f1(y)}) rotate(${f1(a)}) scale(${f1(h / 92 * 100) / 100}) translate(${right ? 20 : -20} -46)${right ? ' scale(-1 1)' : ''}`, ...o });
