// 傳遞袋：牛皮紙、兩顆紙鈕、一條紅棉線。繞起來就是封好了；打幾個洞，看得出裡面有沒有東西。還有清單卡上的日期章。
import { h, svg } from '../../social/kit.mjs';

// 棉線：在兩顆鈕之間繞 8 字，最後一截垂在旁邊。沒繞的時候只掛在下面那顆，往右邊空的地方彎（不壓到印好的字）
const WOUND = 'M43 26C30 40 34 52 60 56C88 60 92 74 78 84C64 94 42 88 41 76C40 62 82 58 82 40C82 24 64 14 48 20C32 27 36 44 58 52C86 62 92 82 74 90C58 96 38 88 40 72', TAIL = 'M40 72C38 84 27 88 25 101';
const LOOSE = 'M75 82C86 90 96 96 104 88C112 79 101 70 97 79C93 90 112 99 134 90';
export const string = (tight, move) => svg('svg.swap-st', { key: 'st', viewBox: '0 0 120 124', class: [tight ? 'tight' : 'loose', move], 'aria-hidden': 'true', 'data-so': '' },
  ...(tight ? [WOUND, TAIL] : [LOOSE]).flatMap((d, i) => [svg('path.sh', { key: 's' + i, d, pathLength: 1 }), svg('path.ln', { key: 'l' + i, d, pathLength: 1 })]));
export const button = () => h('i.swap-bt', h('i'));

/** 橫的傳遞袋。to、from 寫在印好的格子裡；full：洞裡看得到紙；tight：線繞好了；up：袋蓋翻開；move：'seal' 'open' 正在動 */
export function bag({ key, to, from, note, full, tight, up, move, sheets = 1, small }) {
  return h('div.swap-bag', { key, class: [up && 'up', small && 'small', move && 'go-' + move], 'aria-hidden': 'true', data: { audit: 'off' } },
    h('i.back'), (full || up || move) && h('span.in', { key: 'in', class: full && 'has' }, Array.from({ length: Math.min(3, sheets) }, (_, i) => h('i', { key: i }))),
    h('div.ft', h('span.hl', { class: full && 'has' }, h('i'), h('i'), h('i'), h('i')), h('dl', { 'data-no-hans': '' }, h('div', h('dt', '收件'), h('dd', to || '')), h('div', h('dt', '寄件'), h('dd', from || ''))), note && h('small', note), button()),
    h('div.fp', button()), string(tight, move));
}

/** 日期章：上面一個動作，中間日期，下面是誰。轉的角度每顆不一樣 */
export function dated(verb, at, name, { fresh, seed = 0 } = {}) {
  const d = new Date(at), day = [String(d.getFullYear()).slice(2), d.getMonth() + 1, d.getDate()].join('.'), who = [...name].length > 5 ? [...name].slice(0, 4).join('') + '…' : name, wide = /[A-Za-z]/.test(who) ? 9.5 : [...who].length > 3 ? 9 : 11;
  return svg('svg.swap-seal', { key: 'seal', class: fresh && 'fresh', viewBox: '0 0 80 80', 'data-so': '', 'data-no-hans': '', role: 'img', 'aria-label': `${verb}，${d.getMonth() + 1} 月 ${d.getDate()} 日`, style: { '--a': ((seed * 47) % 23) - 13 + 'deg' } },
    svg('circle', { cx: 40, cy: 40, r: 36 }), svg('path', { d: 'M5 30h70M5 51h70' }), svg('text', { x: 40, y: 23.5, 'font-size': 13 }, verb), svg('text.d', { x: 40, y: 45.5, 'font-size': 15 }, day), svg('text', { x: 40, y: 64.5, 'font-size': wide }, who));
}
// 劃掉一行：原子筆畫過去，不是尺畫的
const LINES = ['M2 7C44 4 96 9 160 6S262 5 298 8', 'M1 6C60 9 120 4 190 7S270 9 299 5', 'M3 8C50 5 88 6 150 8S250 4 298 6'];
export const strike = (i) => svg('svg.swap-x', { key: 'x', viewBox: '0 0 300 12', preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: LINES[i % 3], 'vector-effect': 'non-scaling-stroke' }));
