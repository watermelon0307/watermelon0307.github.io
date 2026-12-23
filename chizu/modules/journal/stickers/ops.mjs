// 貼紙的畫法：每張是一串筆畫。A＝填色加咖啡色外線、L＝只有線、B＝只有填色、G＝整組轉動或移動。
// 有外線的貼紙會自動在外面多一圈白邊，像沿著形狀切下來的貼紙；壓花和手繪記號沒有。
import { f, circ } from '../draw.mjs';
export const INK = '#55443A';
export const C = { white: '#FFFFFF', cream: '#FFF4DC', butter: '#F5CD6E', gold: '#E2A93F', caramel: '#D9A066', brown: '#9B6B47', dark: '#6B4A35', pink: '#F5BFC3', rose: '#E88F97', red: '#D9695F', green: '#A5BC82', deep: '#6E8C57', blue: '#B3D5E6', sea: '#6FA5C3', navy: '#4A6A86', lilac: '#C6BAE6', grape: '#8E80C2', gray: '#D8D3CA', stone: '#A49C91', skin: '#FBE3CC' };
export const A = (d, fill, w = 1.7) => ({ d, fill, line: INK, w });
export const L = (d, line = INK, w = 1.7) => ({ d, line, w });
export const B = (d, fill, o) => ({ d, fill, o });
export const G = (t, ...ops) => ({ t, ops: ops.flat() });
export const O = (x, y, r, fill, w) => A(circ(x, y, r), fill, w);
export const D = (x, y, r, fill, o) => B(circ(x, y, r), fill, o);
export const oval = (x, y, a, b) => `M${f(x - a)} ${f(y)}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0Z`;
export const turn = (n, x, y, ops, from = 0, sweep = 360) => Array.from({ length: n }, (_, i) => G(`rotate(${f(from + (i * sweep) / n)} ${x} ${y})`, ops));
const flat = (ops, one) => ops.map((o) => (o.ops ? `<g transform="${o.t}">${flat(o.ops, one)}</g>` : one(o))).join('');
const paint = (o) => `<path d="${o.d}"${o.fill ? ` fill="${o.fill}"` : ''}${o.line ? ` stroke="${o.line}" stroke-width="${o.w}"` : ''}${o.o ? ` opacity="${o.o}"` : ''}/>`;
const cut = (o) => `<path d="${o.d}"${o.fill ? ' fill="#fff"' : ''} stroke="#fff" stroke-width="${f((o.w || 0) + 5.6)}"/>`;
/** 筆畫 → SVG 內容。color 有給的時候，線條全部換成那個顏色（手繪記號用） */
export function drawOps(ops, { border = false, color } = {}) { const p = color ? (o) => paint({ ...o, line: o.line && color, fill: o.fill && o.fill !== 'none' ? color : o.fill }) : paint; return `<g stroke-linecap="round" stroke-linejoin="round">${border ? flat(ops, cut) : ''}${flat(ops, p)}</g>`; }
/** 沿著一條彎彎的莖長東西：fn(點的 x, y, 角度, 第幾個, 0~1) */
export function along([a, b, c, d], n, fn, from = 0, to = 1) { const out = []; for (let i = 0; i < n; i++) { const t = from + ((to - from) * i) / Math.max(1, n - 1), u = 1 - t, q = (k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k], dq = (k) => 3 * u * u * (b[k] - a[k]) + 6 * u * t * (c[k] - b[k]) + 3 * t * t * (d[k] - c[k]); out.push(fn(q(0), q(1), (Math.atan2(dq(1), dq(0)) * 180) / Math.PI, i, t)); } return out.flat(); }
export const stem = ([a, b, c, d]) => `M${a.join(' ')}C${b.join(' ')} ${c.join(' ')} ${d.join(' ')}`;
