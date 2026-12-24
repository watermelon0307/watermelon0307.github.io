// 主頁預設的封面：照現在的時間畫的一片天空，底下是山、水面和一間亮著燈的小屋。沒有圖片，也不問位置。
//   skyOf(時間, 不動) → 節點      hueOf(時間) → 'dawn|day|dusk|night'
import { svg } from '../social/kit.mjs';
const T = {   // 天的三段、山的兩層、水、日月、雲
  dawn: { s: ['#8DA6C8', '#C9C4D6', '#F2D9CB'], h: ['#8E98B4', '#66718F'], w: '#C4C0D0', o: '#FFF3E2', c: '#FFF6F0', at: [262, 196, 17] },
  day: { s: ['#7D9FC6', '#B2CBE0', '#E6EEF2'], h: ['#9DB4C8', '#6F8CA6'], w: '#BCD0DE', o: '#FFFFFF', c: '#FFFFFF', at: [288, 92, 15] },
  dusk: { s: ['#4C5A85', '#A68DA6', '#ECBD9C'], h: ['#6B6687', '#434664'], w: '#A48BA0', o: '#FFE7C4', c: '#F6D3C6', at: [120, 214, 20] },
  night: { s: ['#0E1629', '#1D2B4B', '#43567F'], h: ['#26365A', '#131D36'], w: '#2C3D63', o: '#F3EEDC', c: '#6E82AC', at: [96, 96, 15] }
};
export const hueOf = (t = Date.now()) => { const n = new Date(t).getHours(); return n < 5 || n >= 19 ? 'night' : n < 8 ? 'dawn' : n < 16 ? 'day' : 'dusk'; };
const rnd = (n) => { const x = Math.sin(n * 91.7) * 43758.5; return x - Math.floor(x); };
let no = 0;
export function skyOf(t, calm) {
  const k = hueOf(t), c = T[k], id = 'hs' + (++no % 1000), [x, y, r] = c.at, stars = k === 'night' ? 46 : k === 'dusk' ? 14 : k === 'dawn' ? 6 : 0;
  const cloud = (cx, cy, w, o, cls) => svg('g', { class: calm ? '' : cls, opacity: o }, [[0, 0, 1], [-.32, .3, .6], [.36, .34, .72], [.1, .5, .9]].map(([dx, dy, s], i) => svg('ellipse', { key: i, cx: cx + dx * w, cy: cy + dy * 16, rx: w * .42 * s, ry: 7.500 * s, fill: c.c, filter: `url(#${id}b)` })));
  return svg('svg.hm-sky', { key: 'sky' + k, class: k, viewBox: '0 0 390 400', preserveAspectRatio: 'xMidYMax slice', 'data-so': '' },
    svg('defs', svg('linearGradient', { id: id + 'a', x1: 0, y1: 0, x2: 0, y2: 1 }, c.s.map((v, i) => svg('stop', { key: i, offset: [0, .48, .86][i], 'stop-color': v }))), svg('radialGradient', { id: id + 'g' }, svg('stop', { offset: 0, 'stop-color': c.o, 'stop-opacity': .7 }), svg('stop', { offset: 1, 'stop-color': c.o, 'stop-opacity': 0 })), svg('filter', { id: id + 'b', x: '-60%', y: '-160%', width: '220%', height: '420%' }, svg('feGaussianBlur', { stdDeviation: 6 }))),
    svg('rect', { width: 390, height: 400, fill: `url(#${id}a)` }),
    Array.from({ length: stars }, (_, i) => svg('circle', { key: 's' + i, class: !calm && i % 4 === 0 ? 'tw' : '', cx: (rnd(i + 1) * 390).toFixed(1), cy: (rnd(i + 77) * 210).toFixed(1), r: (.5 + rnd(i + 31) * .9).toFixed(2), fill: '#FFFDF2', opacity: (.35 + rnd(i + 9) * .6).toFixed(2) })),
    svg('g', { class: 'orb' }, svg('circle', { cx: x, cy: y, r: r * 4.500, fill: `url(#${id}g)` }), svg('circle', { cx: x, cy: y, r, fill: c.o, opacity: k === 'day' ? .85 : .95 }), k === 'night' && svg('circle', { cx: x + 6, cy: y - 4, r: r - 1, fill: '#1A2744' })),
    cloud(96, 150, 92, k === 'night' ? .3 : .62, 'c1'), cloud(286, 122, 76, k === 'night' ? .24 : .5, 'c2'), cloud(210, 214, 128, k === 'night' ? .22 : .46, 'c3'),
    svg('path', { fill: c.h[0], opacity: .72, d: 'M0 296c34-10 58-34 92-34 30 0 44 20 74 22 34 2 52-32 92-32 38 0 64 32 132 34v114H0Z' }),
    svg('path', { fill: c.w, opacity: .9, d: 'M0 316h390v84H0Z' }), svg('g', { stroke: c.o, 'stroke-width': 1, opacity: k === 'night' ? .3 : .55, 'stroke-linecap': 'round' }, [[x - 14, 326, 28], [x - 22, 333, 40], [x - 9, 341, 22], [40, 330, 18], [320, 338, 24]].map(([a, b, w], i) => svg('path', { key: i, d: `M${a} ${b}h${w}` }))),
    // 小屋：煙囪、一扇亮著的窗
    svg('path', { fill: c.h[1], d: 'M390 292c-44-8-70 6-104 22-40 18-92 20-150 32-58 11-96 10-136 8v46h390Z' }),
    svg('g', { transform: 'translate(283 273)' }, svg('path', { fill: c.h[1], d: 'M4 36V17L17 6l5 4.200V6h4v7.600L30 17v19Z' }), svg('rect', { x: 12.500, y: 20, width: 7, height: 7.500, rx: .6, fill: '#FFD79A', class: calm ? '' : 'lamp' }), svg('path', { d: 'M16 20v7.500M12.500 23.700h7', stroke: c.h[1], 'stroke-width': .8 }), svg('path', { class: calm ? 'sm' : 'sm go', d: 'M24 3c-3-4 3-6 0-10s2-6 1-9', stroke: c.c, 'stroke-width': 1.600, fill: 'none', 'stroke-linecap': 'round', opacity: .5 })));
}
