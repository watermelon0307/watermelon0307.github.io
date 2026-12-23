// 手帳頁上貼的小東西：郵票、郵戳、紙膠帶、站章、印章。全部是 SVG，存成圖片也一樣清楚。
import { svg } from '../../social/kit.mjs';
import { ICONS } from '../../social/icons.mjs';
import { scene, colors, dice } from './art.mjs';
import { kindOf } from './common.mjs';

const f1 = (n) => n.toFixed(1);
const T = (s, o) => svg('text', { 'text-anchor': 'middle', 'data-no-hans': '', ...o }, s);
/** 沿著圓弧一個字一個字放（不用 textPath，存成圖片時才不會跑掉） */
const around = (s, r, mid, step, o) => [...s].map((c, i, a) => { const q = mid + (i - (a.length - 1) / 2) * step, x = Math.cos(q) * r, y = Math.sin(q) * r, low = Math.sin(mid) > 0; return T(c, { ...o, transform: `translate(${f1(x)} ${f1(y)}) rotate(${f1(q * 180 / Math.PI + (low ? -90 : 90))})`, dy: low ? '0' : '0' }); });

/** 郵票：打過孔的邊，中間是這趟的風景 */
export function stamp(t, no, w = 58) {
  const c = colors(t.data.hue), hh = Math.round(w * 1.24), r = 2.1, step = 5.8, nx = Math.round((w - 4) / step), ny = Math.round((hh - 4) / step), dx = w / nx, dy = hh / ny; let d = 'M0 0';
  for (let i = 0; i < nx; i++) d += `h${f1(dx / 2 - r)}a${r} ${r} 0 0 0 ${2 * r} 0h${f1(dx / 2 - r)}`; for (let i = 0; i < ny; i++) d += `v${f1(dy / 2 - r)}a${r} ${r} 0 0 0 0 ${2 * r}v${f1(dy / 2 - r)}`; for (let i = 0; i < nx; i++) d += `h${f1(r - dx / 2)}a${r} ${r} 0 0 0 ${-2 * r} 0h${f1(r - dx / 2)}`; for (let i = 0; i < ny; i++) d += `v${f1(r - dy / 2)}a${r} ${r} 0 0 0 0 ${-2 * r}v${f1(r - dy / 2)}`;
  const art = scene(t.data.art, t.data.hue, { view: [70, 60, 260, 300] }); for (const [k, v] of [['x', 5], ['y', 5], ['width', w - 10], ['height', hh - 10]]) art.setAttribute(k, v);
  return svg('svg.trip-stamp', { viewBox: `0 0 ${w} ${hh}`, width: w, height: hh, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: d + 'Z', fill: '#FDFBF5' }), art, no != null && T(String(no), { x: w - 11, y: 19, fill: c.cut, style: { font: '600 15px var(--latin)' } }));
}
/** 郵戳：上面是地方、中間是日期、旁邊四道波浪 */
export function postmark(place, date, foot, color) {
  const P = (d, w = 1.3) => svg('path', { d, fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linecap': 'round' }), wave = (y) => `M34 ${y}q6 -5 12 0t12 0 12 0 12 0`, s = [...place].slice(0, 7).join('');
  return svg('svg.trip-post', { viewBox: '-36 -36 120 72', width: 120, height: 72, 'data-so': '', 'aria-hidden': 'true' }, P([-15, -5, 5, 15].map(wave).join('')), svg('circle', { r: 32.5, fill: 'none', stroke: color, 'stroke-width': 1.5 }), svg('circle', { r: 19.5, fill: 'none', stroke: color, 'stroke-width': .9 }), P('M-31 -8.500H31M-31 8.500H31', .9), svg('g', { fill: color }, around(s, 22.6, -Math.PI / 2, Math.min(.46, 2.3 / s.length), { style: { font: '600 9px var(--serif)' } }), around(foot, 29.4, Math.PI / 2, -.34, { style: { font: '600 8px var(--serif)' } }), T(date, { y: 5, style: { font: '600 15.5px var(--latin)' } })));
}
/** 站章：到過的地方蓋一個 */
export function mark(x, color, seed = x.id) {
  const d = dice(seed), s = [...x.title].slice(0, 6).join(''), r = 31, n = 26; let ring = ''; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, q = r + (d() - .5) * .9; ring += (i ? 'L' : 'M') + f1(Math.cos(a) * q) + ' ' + f1(Math.sin(a) * q); }
  return svg('svg.trip-mk', { viewBox: '-34 -34 68 68', width: 68, height: 68, 'data-so': '', 'aria-hidden': 'true', style: { transform: 'rotate(' + f1(d() * 24 - 12) + 'deg)' } }, svg('path', { d: ring + 'Z', fill: 'none', stroke: color, 'stroke-width': 2 }), svg('path', { d: ICONS[kindOf(x.data.kind)[2]], transform: 'translate(-11 -21) scale(.92)', fill: 'none', stroke: color, 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), svg('path', { d: 'M-24 5H24', stroke: color, 'stroke-width': 1.1 }), T(s, { y: 17, fill: color, style: { font: '700 ' + (s.length > 4 ? 8.6 : 10.5) + 'px var(--serif)' } }));
}
/** 印章：地名兩個字或四個字，刻壞一點點的方框 */
export function seal(text, color, paper) {
  const s = [...String(text).replace(/\s/g, '')].slice(0, 4), two = s.length > 2, z = two ? 17 : s.length === 1 ? 26 : 19, at = s.length === 1 ? [[20, 31]] : s.length === 2 ? [[20, 20], [20, 39]] : [[29, 19.5], [29, 37.5], [11.5, 19.5], [11.5, 37.5]];
  return svg('svg.trip-seal', { viewBox: '0 0 40 46', width: 40, height: 46, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M3 1.500L37 1 39.200 4 38.600 23 39.300 42 36.500 45 20 44.500 4 45.200 1 42.500 1.500 22 .8 4Z', fill: color }), s.map((c, i) => T(c, { x: at[i][0], y: at[i][1], fill: paper, style: { font: '700 ' + z + 'px var(--serif)' } })));
}
/** 紙膠帶：兩頭撕過，半透明 */
export function tape(w, color, seed = 't') {
  const d = dice(seed), hh = 17; let a = 'M0 0', b = ''; for (let i = 0; i < 5; i++) a += `L${f1(d() * 2.6)} ${f1((i + 1) * hh / 5)}`; for (let i = 5; i > 0; i--) b += `L${f1(w - d() * 2.6)} ${f1(i * hh / 5)}`;
  return svg('svg.trip-tape', { viewBox: `0 0 ${w} ${hh}`, width: w, height: hh, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: a + b + `L${w} 0Z`, fill: color, opacity: .82 }), svg('path', { d: `M6 5.500H${w - 6}M6 11.500H${w - 6}`, stroke: '#fff', 'stroke-width': 1.6, opacity: .34, 'stroke-dasharray': '5 4' }));
}
