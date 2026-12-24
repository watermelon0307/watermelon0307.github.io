// 問答本的樣子：兩色套印。一個人一種墨，疊在一起的地方變成第三種顏色，重疊多少就是答得多像。
import { h, svg } from '../../social/kit.mjs';

const PI = Math.PI, f = (n) => +n.toFixed(2);
/** 兩個半徑 1 的圓，疊到面積剛好是 k（0–1）時，圓心要離多遠 */
export function gap(k) { if (k <= 0) return 2.06; if (k >= 1) return 0; let a = 0, b = 2; for (let i = 0; i < 30; i++) { const d = (a + b) / 2, s = (2 * Math.acos(d / 2) - d / 2 * Math.sqrt(4 - d * d)) / PI; if (s > k) a = d; else b = d; } return (a + b) / 2; }
const lens = (x0, x1, y, r) => { const d = x1 - x0; if (d >= 2 * r) return ''; if (d < .01) return `M${f(x0 - r)} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`; const m = (x0 + x1) / 2, v = Math.sqrt(r * r - d * d / 4); return `M${f(m)} ${f(y - v)}A${r} ${r} 0 0 1 ${f(m)} ${f(y + v)}A${r} ${r} 0 0 1 ${f(m)} ${f(y - v)}z`; };
let n = 0;
/** 兩個圓。k 重疊多少（null＝還不知道，只畫輪廓）、a／b 有沒有印上去、text 疊的地方寫什麼、grain 要不要印刷的網點 */
export function eclipse(k, o = {}) {
  const r = 50, d = gap(k ?? .34) * r, w = 2 * r + d, cx = r + 2, y = r + 2, id = 'tc' + (++n), on = [o.a ?? true, o.b ?? true], disc = (x, i) => svg('circle', { cx: f(x), cy: y, r: on[i] ? r : r - 1, class: 'tacit-' + 'ab'[i] + (on[i] ? '' : ' off') }), both = on[0] && on[1] && k != null;
  return svg('svg.tacit-ec', { viewBox: `0 0 ${f(w + 4)} ${2 * r + 4}`, 'aria-hidden': 'true', 'data-so': '', class: o.class, style: o.style },
    o.grain && svg('defs', svg('pattern', { id, width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(22)' }, svg('circle', { cx: 2.5, cy: 2.5, r: .62, class: 'tacit-dot' }))),
    disc(cx, 0), disc(cx + d, 1), both && svg('path', { d: lens(cx, cx + d, y, r), class: 'tacit-ab' }), o.grain && [0, 1].map((i) => on[i] && svg('circle', { cx: f(cx + i * d), cy: y, r, fill: `url(#${id})` })),
    o.text != null && svg('text', { x: f(cx + d / 2), y: y + (o.size || 34) * .36, 'text-anchor': 'middle', 'font-size': o.size || 34, class: 'tacit-n' + (both && k > .16 ? '' : ' out') }, String(o.text)));
}
/** 主角在中間，其他人依照猜中多少靠過來。list＝[{ k, label }] */
export function orbit(list, label) {
  const R = 40, r = Math.min(24, 74 / Math.max(3, list.length)), at = (i) => -PI / 2 + i / list.length * 2 * PI;
  return svg('svg.tacit-ec', { viewBox: '-100 -100 200 200', 'aria-hidden': 'true', 'data-so': '' }, svg('circle', { r: R, class: 'tacit-a' }), list.map((x, i) => { const d = R + r * (1 - 2 * x.k) + 3 * (x.k ? 0 : 1), t = at(i), px = d * Math.cos(t), py = d * Math.sin(t); return svg('g', svg('circle', { cx: f(px), cy: f(py), r, class: 'tacit-b' }), svg('text', { x: f((R + r + 13) * Math.cos(t)), y: f((R + r + 13) * Math.sin(t) + 4), 'text-anchor': 'middle', 'font-size': 11, class: 'tacit-n out', 'data-no-hans': '' }, x.label)); }), svg('text', { y: 7, 'text-anchor': 'middle', 'font-size': label.length > 2 ? 17 : 22, class: 'tacit-n', 'data-no-hans': '' }, label));
}

// ---------- 封面：每本一張抽象的版畫（內容美術，不跟主題色走） ----------
const RED = '#E4573D', BLUE = '#2D6BB3', P = { cream: '#F4ECDC', rose: '#F3DDD3', sky: '#DCE6EA', lemon: '#F3E6B8', grey: '#E4E2DC', mint: '#DDE8DA', white: '#F8F5EE' };
const c = (x, y, r, ink) => ['circle', { cx: x, cy: y, r, fill: ink }], b = (x, y, w, hh, ink, rx) => ['rect', { x, y, width: w, height: hh, rx, fill: ink }], p = (d, ink) => ['path', { d, fill: ink }], l = (d, ink, w = 3) => ['path', { d, fill: 'none', stroke: ink, 'stroke-width': w }];
const half = (x, y, r, side, ink) => p(`M${x} ${y - r}A${r} ${r} 0 0 ${side} ${x} ${y + r}z`, ink);
const ART = {
  eyes: ['cream', [c(46, 58, 34, RED), c(76, 58, 34, BLUE), c(61, 58, 9, '#F4ECDC')]],
  pick: ['sky', [half(58, 50, 38, 0, RED), half(62, 66, 38, 1, BLUE)]],
  if: ['lemon', [c(78, 46, 27, RED), p('M22 100V58a22 22 0 0 1 44 0v42z', BLUE), p('M36 100V62a8 8 0 0 1 16 0v38z', '#F3E6B8')]],
  kid: ['white', [b(20, 66, 36, 36, BLUE), c(74, 84, 18, RED), p('M38 24l24 42H14z', RED), b(62, 40, 26, 26, BLUE)]],
  food: ['rose', [c(60, 56, 38, RED), c(60, 56, 26, '#F3DDD3'), p('M22 62h76a38 38 0 0 1-76 0z', BLUE), l('M48 34q-5-7 0-13t0-13M62 34q-5-7 0-13t0-13', BLUE, 2.6)]],
  love: ['rose', [p('M18 102V54a24 24 0 0 1 48 0v48z', RED), p('M46 102V42a24 24 0 0 1 48 0v60z', BLUE)]],
  pals: ['mint', [...[24, 46, 68, 90].map((y) => b(0, y, 76, 10, RED, 5)), ...[35, 57, 79].map((y) => b(44, y, 76, 10, BLUE, 5))]],
  night: ['grey', [c(60, 58, 38, BLUE), c(76, 46, 30, '#E4E2DC'), ...[[24, 26], [98, 92], [86, 58], [100, 34], [72, 34]].map(([x, y], i) => c(x, y, i === 2 ? 5 : 2.4, RED))]],
  trip: ['sky', [c(80, 40, 20, RED), p('M8 102l34-56 22 34 12-18 36 40z', BLUE), p('M42 46l9 14-8 7-9-7z', '#DCE6EA'), l('M8 110h104', RED, 3)]],
  future: ['lemon', [...[88, 66, 44, 22].map((r, i) => p(`M16 104V${104 - r}A${r} ${r} 0 0 1 ${16 + r} 104z`, ['#2D6BB3', '#F3E6B8', '#E4573D', '#F3E6B8'][i]))]],
  trivia: ['cream', [...Array(25)].map((_, i) => { const x = 24 + (i % 5) * 18, y = 22 + ((i / 5) | 0) * 18; return [6, 12, 13, 19].includes(i) ? b(x - 7, y - 7, 14, 14, BLUE) : c(x, y, 5.6, RED); })],
  own: ['white', [...[34, 50, 66, 82, 98].map((y) => l(`M22 ${y}h76`, BLUE, 1.6)), c(82, 36, 20, RED)]],
  one: ['white', [c(60, 56, 34, RED), p('M72 84l22 18-30-8z', RED)]]
};
/** 封面。title 印在下面，no 右上角的小字 */
export function cover(key, title, no) {
  const [paper, art] = ART[key] || ART.own, id = 'tk' + (++n);
  return h('span.tacit-cover', { style: { '--paper': P[paper] } }, svg('svg', { viewBox: '0 0 120 160', 'aria-hidden': 'true', 'data-so': '' }, svg('defs', svg('pattern', { id, width: 3.1, height: 3.1, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(18)' }, svg('circle', { cx: 1.5, cy: 1.5, r: .34, fill: P[paper], opacity: .5 }))), svg('g', { style: { isolation: 'isolate' } }, svg('rect', { width: 120, height: 160, fill: P[paper] }), art.map(([t, a]) => svg(t, { ...a, style: a.fill === RED || a.fill === BLUE || a.stroke ? { 'mix-blend-mode': 'multiply' } : null }))), svg('rect', { width: 120, height: 116, fill: `url(#${id})` })), h('b', { 'data-no-hans': key === 'own' ? '' : undefined }, title), no != null && h('small', String(no)));
}
/** 小封面：清單左邊那一張，只有圖 */
export const chipCover = (key) => { const [paper, art] = ART[key] || ART.own; return h('span.tacit-mini', { style: { '--paper': P[paper] } }, svg('svg', { viewBox: '0 0 120 116', 'aria-hidden': 'true', 'data-so': '' }, svg('g', { style: { isolation: 'isolate' } }, svg('rect', { width: 120, height: 116, fill: P[paper] }), art.map(([t, a]) => svg(t, { ...a, style: a.fill === RED || a.fill === BLUE || a.stroke ? { 'mix-blend-mode': 'multiply' } : null }))))); };
export const PRINT = { RED, BLUE, paper: P };
