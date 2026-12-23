// 唱片：一張透明的光碟。薄薄的虹彩、溝紋和反光不動，圓標和繞著它的歌名在轉。每首歌的圓標是照編號畫出來的幾筆線。
import { h, svg } from '../social/kit.mjs';

const rand = (seed) => { let a = 2166136261; for (const c of String(seed)) a = Math.imul(a ^ c.codePointAt(0), 16777619); return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const f = (n) => n.toFixed(1);
/** 圓標的圖：五種畫法，線的位置照編號。100×100，圓在正中 */
const ART = [
  (r) => { let d = ''; for (let k = 0; k < 5; k++) { const y = 34 + k * 9, a = 3 + r() * 5; d += `M8 ${f(y)}q10.500 ${f(-a)} 21 0t21 0 21 0 21 0`; } return [d, `M${f(60 + r() * 14)} 22a7 7 0 1 0 .1 0`]; },   // 海面與月亮
  (r) => { let d = 'M6 74'; for (let x = 6; x < 94; x += 14) d += `L${f(x + 7)} ${f(40 + r() * 18)}L${f(x + 14)} ${f(66 + r() * 10)}`; return [d, `M${f(24 + r() * 40)} 24l0 8M${f(20 + r() * 40)} 30l8 0`]; },   // 遠山與星
  (r) => { const p = Array.from({ length: 6 }, (_, i) => [16 + i * 13.500 + r() * 6, 26 + r() * 48]); return ['M' + p.map((q) => f(q[0]) + ' ' + f(q[1])).join('L'), p.map((q) => `M${f(q[0] - 2.4)} ${f(q[1])}a2.400 2.400 0 1 0 4.800 0a2.400 2.400 0 1 0 -4.800 0`).join('')]; },   // 星座
  (r) => { let d = ''; for (let k = 0; k < 6; k++) { const x = 22 + k * 11, y = 78 - k * 2; d += `M${x} 88C${f(x - 8 + r() * 16)} ${f(y - 20)} ${f(x + 6 - r() * 12)} ${f(y - 34)} ${f(x + r() * 10)} ${f(26 + r() * 20)}`; } return [d, `M20 88h60`]; },   // 草
  (r) => { let d = ''; for (let k = 1; k < 6; k++) { const a = r() * 6.28, R = 9 + k * 7, b = a + 3.6 + r() * 1.8; d += `M${f(50 + R * Math.cos(a))} ${f(50 + R * Math.sin(a))}A${R} ${R} 0 1 1 ${f(50 + R * Math.cos(b))} ${f(50 + R * Math.sin(b))}`; } return [d, 'M50 47v6M47 50h6']; }   // 軌道
];
let ids = 0;
export function label(seed) { const r = rand(seed || 'empty'), [a, b] = ART[Math.floor(r() * ART.length)](r); return svg('svg', { viewBox: '0 0 100 100', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: a }), svg('path', { d: b, opacity: .7 })); }
export const toneOf = (seed) => 't' + Math.floor(rand('c' + seed)() * 7);
const seedOf = (x) => (x?.data?.ref ? x.data.ref : x?.id);
/** 清單裡的小圓片 */
export const dot = (x, on) => h('span.mu-dot', { class: [toneOf(seedOf(x)), on && 'on'], 'aria-hidden': 'true' }, label(seedOf(x)));
/** 大唱片。turning 才轉 */
export function disc(x, turning) {
  const id = 'mu-ring' + ++ids, text = x ? x.title + (x.data.by ? '　' + x.data.by : '') : '';
  return h('div.mu-disc', { key: 'disc' + (x?.id || ''), class: [x ? toneOf(seedOf(x)) : 't7', turning && 'turn', !x && 'none'], 'aria-hidden': 'true' }, h('i.sheen'), h('i.lines'),
    h('div.spin', text && svg('svg.ring', { viewBox: '0 0 240 240', 'data-so': '' }, svg('defs', svg('path', { id, d: 'M120 120m-62 0a62 62 0 1 1 124 0a62 62 0 1 1 -124 0' })), svg('text', { 'data-no-hans': '' }, svg('textPath', { href: '#' + id }, text.slice(0, 26)))), h('span.lab', label(seedOf(x)))), h('i.hole'));
}
/** 還沒有歌：手畫的唱臂和幾個音符 */
export const doodle = () => svg('svg.mu-doodle', { viewBox: '0 0 390 300', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M318 40c10 2 15 10 13 20-3 24-12 52-27 78l-13 20M286 152l12 8-6 12-13-7z' }), svg('path', { d: 'M58 96c-1 12-2 20-4 28M58 96c8-2 14-5 18-9-1 12-2 20-4 28M50 127a5 4 0 1 0 5-3M68 118a5 4 0 1 0 5-3', opacity: .8 }), svg('path', { d: 'M44 214l5 5M49 214l-5 5M340 232c4-3 8-3 11 0s7 3 11 0', opacity: .7 }));
