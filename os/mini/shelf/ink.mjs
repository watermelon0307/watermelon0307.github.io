// 橡皮章：日期、頁碼是用轉輪章蓋的，每個數字高高低低、墨有深有淺；讀完的那天蓋一顆圓章。
//   stamp('12.23', { size, seed })     → <svg>，顏色跟著 currentColor
//   seal('讀完', '2026.12.23', seed)   → <svg> 圓章
// 數字是自己畫的筆畫，不靠手機上有什麼字型。讀螢幕的人聽到的字由外面給 aria-label。
import { svg } from '../../social/kit.mjs';
import { dice } from './poster.mjs';

// 每個字畫在 10 寬、16 高的格子裡：[寬, 筆畫]
const GLYPH = {
  0: [10, 'M5 1.5C7.9 1.5 8.6 3.8 8.6 8S7.9 14.5 5 14.5 1.4 12.2 1.4 8 2.1 1.5 5 1.5Z'], 1: [7.4, 'M1.4 4.4 4.6 1.7V14.7'],
  2: [10, 'M1.6 4.8C1.6 2.6 3 1.5 5 1.5 7.2 1.5 8.5 2.8 8.5 4.8 8.5 7.4 5.4 9.4 3.4 11.4 2.3 12.5 1.7 13.5 1.6 14.5H8.7'], 3: [10, 'M1.6 3.9C2.1 2.3 3.3 1.5 5 1.5 7 1.5 8.3 2.7 8.3 4.4 8.3 6.3 6.9 7.4 4.5 7.4 7.1 7.4 8.6 8.7 8.6 10.9 8.6 13.2 7 14.5 4.9 14.5 3 14.5 1.8 13.6 1.3 12'],
  4: [10.4, 'M6.9 14.7V1.7L1.3 10.7H9.4'], 5: [10, 'M8.1 1.7H2.8L2.2 7.2C2.9 6.5 3.8 6.1 5 6.1 7.2 6.1 8.6 7.7 8.6 10.2 8.6 12.9 7.1 14.5 4.8 14.5 3 14.5 1.8 13.6 1.3 12.1'],
  6: [10, 'M8.2 3.5C7.7 2.2 6.7 1.5 5.3 1.5 2.7 1.5 1.4 4 1.4 8.4 1.4 12.6 2.6 14.5 5.1 14.5 7.3 14.5 8.6 12.9 8.6 10.6 8.6 8.3 7.3 6.9 5.2 6.9 3.4 6.9 2 8 1.5 9.8'], 7: [9.6, 'M1.2 1.7H8.4C6.2 5 4.5 9.4 4.1 14.7'],
  8: [10, 'M5 1.5C7 1.5 8.2 2.7 8.2 4.3S6.9 7.4 5 7.4 1.8 6 1.8 4.3 3 1.5 5 1.5ZM5 7.4C7.3 7.4 8.7 8.9 8.7 11S7.3 14.5 5 14.5 1.3 13.1 1.3 11 2.7 7.4 5 7.4Z'], 9: [10, 'M1.8 12.5C2.3 13.8 3.3 14.5 4.7 14.5 7.3 14.5 8.6 12 8.6 7.6 8.6 3.4 7.4 1.5 4.9 1.5 2.7 1.5 1.4 3.1 1.4 5.4S2.7 9.1 4.8 9.1C6.6 9.1 8 8 8.5 6.2'],
  '.': [4.4, 'M2.2 13.4V14.6'], '-': [7, 'M1.4 8.2H5.6'], '%': [13, 'M3.6 1.6C5 1.6 5.6 2.7 5.6 4.5S5 7.4 3.6 7.4 1.6 6.3 1.6 4.5 2.2 1.6 3.6 1.6ZM9.4 8.6C10.8 8.6 11.4 9.7 11.4 11.5S10.8 14.4 9.4 14.4 7.4 13.3 7.4 11.5 8 8.6 9.4 8.6ZM10.2 1.6 2.8 14.4'], ' ': [5, '']
};
export function stamp(text, { size = 15, seed = 1, plain } = {}) {
  const R = dice(seed), k = size / 16; let x = 0; const out = [];
  for (const [i, c] of [...String(text)].entries()) { const g = GLYPH[c]; if (!g) continue; const dy = plain ? 0 : (R() - .5) * 1.7, t = plain ? 0 : (R() - .5) * 3.4, o = plain ? 1 : .7 + R() * .3; out.push(svg('path', { key: i, d: g[1], transform: `translate(${x.toFixed(1)} ${dy.toFixed(2)}) rotate(${t.toFixed(1)} 5 8)`, opacity: o.toFixed(2) })); x += g[0] + .9; }
  const w = Math.max(1, x - .9); return svg('svg', { class: 'books-ink', viewBox: `-1 -1.4 ${(w + 2).toFixed(1)} 18.8`, width: ((w + 2) * k).toFixed(1), height: (18.8 * k).toFixed(1), fill: 'none', stroke: 'currentColor', 'stroke-width': 2.3, 'stroke-linecap': 'square', 'stroke-linejoin': 'round', 'aria-hidden': 'true', 'data-so': '' }, out);
}
/** 圓章：外圈有缺口，中間一行字一行日期 */
export function seal(word, date, seed = 1, size = 84) {
  const R = dice(seed), C = 2 * Math.PI * 38, gaps = []; for (let left = C; left > 0;) { const a = 12 + R() * 34, b = R() * 2.2; gaps.push(a.toFixed(1), b.toFixed(1)); left -= a + b; }
  const k = [...date].reduce((n, c) => n + (GLYPH[c]?.[0] || 0) + .9, 0), s = 52 / k; let x = 50 - 26;
  return svg('svg', { class: 'books-seal', viewBox: '0 0 100 100', width: size, height: size, fill: 'none', stroke: 'currentColor', 'aria-hidden': 'true', 'data-so': '', style: { transform: `rotate(${((R() - .5) * 26).toFixed(1)}deg)` } },
    svg('circle', { cx: 50, cy: 50, r: 45.5, 'stroke-width': 2.6 }), svg('circle', { cx: 50, cy: 50, r: 38, 'stroke-width': 1.1, 'stroke-dasharray': gaps.join(' ') }), svg('text', { x: 50, y: 49, 'text-anchor': 'middle', 'font-size': 23, 'font-weight': 700, 'letter-spacing': 2, 'font-family': '"Songti TC", "Noto Serif TC", serif', fill: 'currentColor', stroke: 'none' }, word),
    svg('path', { d: 'M22 57.5H78', 'stroke-width': 1 }), [...date].map((c, i) => { const g = GLYPH[c]; if (!g) return null; const p = svg('path', { key: i, d: g[1], 'stroke-width': 2.2, transform: `translate(${x.toFixed(1)} 62) scale(${s.toFixed(3)})` }); x += (g[0] + .9) * s; return p; }));
}
