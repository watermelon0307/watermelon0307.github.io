// 日記本的樣子：十種封面、五種內頁、五種字、天氣、剪紙貼紙、印章。都是自己畫的，不用圖檔。
import { h, svg, icon, tone, time } from '../../social/kit.mjs';

export const COVERS = [['indigo', '靛布'], ['linen', '麻線裝'], ['brick', '磚紅布脊'], ['pine', '松綠皮面'], ['grid', '方格紙'], ['wave', '青海波'], ['kraft', '牛皮麻繩'], ['fern', '押葉'], ['ribbon', '白封緞帶'], ['black', '黑鬆緊帶']];
export const PAPERS = [['line', '橫線'], ['grid', '方格'], ['dot', '點點'], ['leaf', '活頁'], ['plain', '空白']];
export const FACES = [['song', '宋體'], ['hei', '黑體'], ['kai', '楷體'], ['yuan', '圓體'], ['hand', '手寫']];
export const SKY = [['sun', '晴', 'sun'], ['half', '多雲', 'cloud-sun'], ['cloud', '陰', 'cloud'], ['rain', '雨', 'rain'], ['wind', '風', 'wind'], ['snow', '雪', 'snowflake'], ['night', '夜裡', 'moon']];
const has = (list, k, or) => (list.some((x) => x[0] === k) ? k : or);
export const coverOf = (k) => has(COVERS, k, 'indigo'), paperOf = (k) => has(PAPERS, k, 'line'), faceOf = (k) => has(FACES, k, 'song');

// ---------- 封面 ----------
const P = (d, o) => svg('path', { d, ...o });
// 青海波：一排一排的半圓，後一排蓋住前一排的下半
const waves = () => { const out = []; for (let y = 0; y < 15; y++) for (let x = -1; x < 6; x++) { const cx = x * 60 + (y % 2 ? 30 : 0) + 30, cy = y * 30 + 30; for (const r of [30, 22, 14, 6]) out.push(svg('circle', { cx, cy, r, class: r === 30 ? 'a' : 'b' })); } return out; };
const leaf = (x, y, a, k) => P('M0 0C6-9 17-11 27-6 20 3 9 6 0 0Z', { transform: `translate(${x} ${y}) rotate(${a}) scale(${k})` });
const sprig = () => [P('M150 352C148 280 156 210 146 138c-3-22 2-40 8-58', { class: 'stem' }), ...[[150, 318, -28, 1.7], [149, 318, 208, 1.6], [151, 276, -32, 1.7], [150, 270, 212, 1.6], [151, 234, -36, 1.55], [150, 226, 216, 1.5], [149, 194, -42, 1.35], [148, 186, 222, 1.3], [147, 158, -50, 1.1], [146, 150, 230, 1.05], [147, 124, -58, .85], [147, 116, 236, .8], [152, 84, -76, .9]].map((a) => leaf(...a))];
const ART = {
  linen: () => [P('M34 0V400', { class: 'thread' }), [40, 120, 200, 280, 360].map((y) => P(`M0 ${y}H34`, { class: 'thread' }))],
  pine: () => [svg('rect', { x: 16, y: 16, width: 268, height: 368, rx: 3 }), svg('rect', { x: 23, y: 23, width: 254, height: 354, rx: 2, class: 'thin' }), P('M150 262l7 11-7 11-7-11Z', { class: 'dot' })],
  wave: waves, fern: sprig,
  kraft: () => [P('M92 0V400M97 0V400M0 246H300M0 251H300', { class: 'twine' }), P('M94 248c-24-30-52-26-50-9 2 15 30 15 50 9 22-28 54-28 54-10 0 16-32 18-54 10-4 20-14 32-24 40M94 248c8 18 18 28 30 34', { class: 'twine bow' })],
  black: () => [svg('rect', { x: 244, y: 0, width: 13, height: 400, class: 'band' }), P('M247 0V400M254 0V400', { class: 'weft' })],
  ribbon: () => [svg('rect', { x: 214, y: 0, width: 26, height: 400, class: 'silk' }), P('M227 196c-34-34-66-30-64-8 2 20 38 22 64 8 26 14 62 12 64-8 2-22-30-26-64 8Z', { class: 'silk bow' }), P('M223 198l-30 66 20-6 6 18 14-74M231 198l26 60-18-4-7 16-9-68', { class: 'silk tail' }), svg('rect', { x: 217, y: 186, width: 20, height: 20, rx: 5, class: 'silk knot' })]
};
const UP = new Set(['linen', 'wave']), HAN = /[\u3400-\u9fff]/;
/** 一本的封面：cover('indigo', '我們的日子')。大小跟著容器走，字也是 */
export function cover(kind, title, o = {}) {
  const k = coverOf(kind), t = title || '交換日記', cs = [...t], up = UP.has(k) && cs.length < 12 && cs.filter((c) => HAN.test(c)).length > cs.length / 2;
  return h('span.dia-cover', { key: 'cover' + k, class: 'c-' + k, 'aria-hidden': 'true' }, h('i.skin'), ART[k] && svg('svg.art', { viewBox: '0 0 300 400', preserveAspectRatio: 'xMidYMid slice', 'data-so': '' }, ART[k]()), o.bare ? null : h('span.lb', { class: up && 'up', style: { '--n': cs.length } }, h('b', { 'data-no-hans': '' }, up ? cs.map((c, i) => h('i', { key: i }, c)) : t)));
}

// ---------- 剪紙貼紙 ----------
const c = (cx, cy, r, f) => svg('circle', { cx, cy, r, class: f }), petals = (n, r, d) => Array.from({ length: n }, (_, i) => svg('ellipse', { cx: 32, cy: 32 - d, rx: r, ry: r * 1.35, transform: `rotate(${i * 360 / n} 32 32)`, class: 'a' }));
const CUT = {
  moon: ['月亮', () => P('M41 10C28 11 18 21 18 34s10 22 23 21c4 0 8-2 11-4-13 1-22-7-23-18-1-10 4-19 12-23Z', { class: 'a' })],
  star: ['星星', () => P('M32 8l7 15 16 2-12 11 3 17-14-8-14 8 3-17L9 25l16-2Z', { class: 'a' })],
  leaf: ['葉子', () => [P('M12 50C10 28 24 12 52 12c1 26-13 42-40 38Z', { class: 'b' }), P('M10 54C20 42 30 32 44 21', { class: 'ln' })]],
  flower: ['花', () => [petals(5, 9.5, 14), c(32, 32, 7, 'b')]],
  cup: ['茶', () => [P('M12 26h32v14c0 9-6 14-16 14s-16-5-16-14Z', { class: 'a' }), P('M44 30h4c8 0 8 13-2 13h-3', { class: 'ln wide' }), P('M22 20c-3-4 3-6 0-10M32 20c-3-4 3-6 0-10', { class: 'ln' })]],
  rain: ['下雨', () => [P('M18 38c-8 0-12-5-12-10 0-6 5-10 11-9 2-7 8-11 15-11 8 0 14 5 15 12 7 0 11 4 11 9s-5 9-11 9Z', { class: 'a' }), P('M20 45l-4 9M32 45l-4 9M44 45l-4 9', { class: 'ln wide' })]],
  hill: ['山', () => [P('M6 52L26 16l12 20 6-9 14 25Z', { class: 'b' }), P('M26 16l-7 13 5-2 4 3 5-2Z', { class: 'c' })]],
  ticket: ['車票', () => [P('M8 20h48v8a5 5 0 0 0 0 10v8H8v-8a5 5 0 0 0 0-10Z', { class: 'a' }), P('M42 22v22', { class: 'ln dash' }), P('M16 28h18M16 36h12', { class: 'ln' })]],
  fish: ['魚', () => [P('M8 32c8-14 26-16 38-3l10-9c-3 8-3 16 0 24l-10-9C34 48 16 46 8 32Z', { class: 'b' }), c(19, 29, 2.4, 'c'), P('M30 24c4 5 4 11 0 16', { class: 'ln' })]],
  lemon: ['檸檬', () => [c(32, 32, 23, 'a'), c(32, 32, 18.5, 'c'), Array.from({ length: 8 }, (_, i) => P('M32 30L27.500 17.500Q32 14.500 36.500 17.500Z', { class: 'a', transform: `rotate(${i * 45} 32 32)` }))]],
  mail: ['信', () => [P('M8 16h48v34H8Z', { class: 'c' }), P('M8 16l24 19 24-19', { class: 'ln' }), P('M8 50l18-18M56 50L38 32', { class: 'ln' }), c(32, 36, 5, 'a')]],
  boat: ['紙船', () => [P('M6 36h52L48 52H16Z', { class: 'b' }), P('M32 12L18 36h28Z', { class: 'c' }), P('M32 12v24', { class: 'ln' })]]
};
export const STICKERS = Object.entries(CUT).map(([k, [name]]) => [k, name]);
/** 剪下來的一張貼紙：底下是同一個形狀的白邊 */
export const sticker = (k, size = 64) => { const make = (CUT[k] || CUT.star)[1]; return svg('svg.dia-cut', { class: 'k-' + (CUT[k] ? k : 'star'), viewBox: '-4 -4 72 72', width: size, height: size, 'data-so': '', role: 'img', 'aria-label': (CUT[k] || CUT.star)[0] }, svg('g.sh', make()), svg('g.rim', make()), svg('g.ink', make())); };

// ---------- 印章 ----------
const short = (t) => { const s = [...String(t)]; return /[\u3400-\u9fff]/.test(t) ? s.slice(-3).join('') : s.slice(0, 6).join(''); };
/** 日付印：寫的人在頁尾蓋的，中間是寫好的日子 */
export function dateStamp(who, name, at, o = {}) {
  const d = new Date(at), t = String(d.getFullYear()).slice(2) + '.' + (d.getMonth() + 1) + '.' + d.getDate();
  return svg('svg.dia-date', { class: [tone(who), o.fresh && 'fresh'], viewBox: '0 0 80 80', 'data-so': '', role: 'img', 'aria-label': name + '，' + time.fullDate(at) + '寫的' }, svg('circle', { cx: 40, cy: 40, r: 36 }), P('M5.500 30.500H74.500M5.500 50H74.500'),
    svg('text', { x: 40, y: 20.500, class: 's' }, time.clock(at)), svg('text', { x: 40, y: 41, class: 'd' }, t), svg('text', { x: 40, y: 60.500, class: 's' }, short(name)));
}
export const STAMPS = { read: '看過了', good: '真好', hug: '抱一下', laugh: '笑出來', go: '加油' };
const flowerPath = (n, R, r) => { let d = ''; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI - Math.PI / 2, b = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2, m = (a + b) / 2, x = (q, k) => (40 + Math.cos(q) * k).toFixed(1) + ' ' + (40 + Math.sin(q) * k).toFixed(1); d += (i ? '' : 'M' + x(a, r)) + 'Q' + x(m, R) + ' ' + x(b, r); } return d + 'Z'; };
const RIM = {
  read: () => [svg('ellipse', { cx: 40, cy: 40, rx: 37, ry: 25 }), svg('ellipse', { cx: 40, cy: 40, rx: 33, ry: 21, class: 'thin' })],
  good: () => [P(flowerPath(9, 47, 30)), svg('circle', { cx: 40, cy: 40, r: 25, class: 'thin' })],
  hug: () => P('M40 72C18 56 5 44 5 28 5 15 14 7 24 7c7 0 13 4 16 10C43 11 49 7 56 7c10 0 19 8 19 21 0 16-13 28-35 44Z'),
  laugh: () => P(flowerPath(14, 43, 34)),
  go: () => [svg('rect', { x: 5, y: 15, width: 70, height: 50, rx: 6 }), svg('rect', { x: 9, y: 19, width: 62, height: 42, rx: 3, class: 'thin' })]
};
/** 看完蓋的章：stamp('good', 誰, { size, fresh }) */
export const stamp = (k, who, o = {}) => { const key = RIM[k] ? k : 'read', t = STAMPS[key]; return svg('svg.dia-seen', { class: [tone(who), 'z-' + key, o.fresh && 'fresh'], viewBox: '0 0 80 80', style: { '--s': (o.size || 76) + 'px' }, 'data-so': '', role: 'img', 'aria-label': (o.name ? o.name + '蓋了' : '') + '「' + t + '」' }, RIM[key](), svg('text', { x: 40, y: key === 'hug' ? 37 : 40.500 }, t)); };
export const sky = (k) => { const s = SKY.find((x) => x[0] === k); return s ? h('span.dia-sky', icon(s[2]), s[1]) : null; };
