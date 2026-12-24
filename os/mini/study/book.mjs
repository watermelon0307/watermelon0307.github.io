// 桌上那本書，也就是大家共用的鐘。三個樣子：合著（還沒開始）、攤開（專注，左頁分鐘、右頁秒）、倒扣在桌上（休息）。
// 書用 SVG 畫，數字是疊在上面的字：每秒只改數字那幾個字，不重畫整頁。
import { h, svg } from '../../social/kit.mjs';

let made = 0;
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const two = (n) => String(n).padStart(2, '0');
/** 一頁的外形：上下兩條邊一樣彎，靠近書縫鼓起來再收進去。x 是外側那條邊，左頁右頁鏡射 */
const leaf = (x, side, top = 14, bot = 222) => { const m = (v) => (side < 0 ? v : 350 - v), e = side < 0 ? x : 350 - x; return `M${m(e)} ${top + 3}C${m(e + 62)} ${top + 3} ${m(136)} ${top - 11} ${m(175)} ${top + 6}V${bot + 4}C${m(136)} ${bot - 13} ${m(e + 62)} ${bot + 1} ${m(e)} ${bot + 1}Z`; };
const shade = (id, x1, x2, ...stops) => svg('linearGradient', { id, x1, x2, y1: 0, y2: 0, gradientUnits: 'userSpaceOnUse' }, stops.map(([o, c]) => svg('stop', { offset: o, class: c })));

/** 攤開的書。part：這一段過了幾成，左邊的書頁會慢慢變厚 */
function spread(part) {
  const id = 'stb' + (++made), many = 9, l = 1 + Math.round(part * (many - 1)), r = many + 1 - l, out = [];
  for (let i = l; i > 0; i--) out.push(svg('path.edge', { d: leaf(22 - i * 1.7, -1, 14 + i * .35, 222 + i * .35) }));
  for (let i = r; i > 0; i--) out.push(svg('path.edge', { d: leaf(328 + i * 1.7, 1, 14 + i * .35, 222 + i * .35) }));
  return svg('svg.study-ink', { viewBox: '0 0 350 236', 'data-so': '', 'aria-hidden': 'true' },
    svg('defs', shade(id + 'l', 22, 175, [0, 's0'], [.62, 's0'], [.84, 's1'], [1, 's3']), shade(id + 'r', 175, 328, [0, 's3'], [.1, 's2'], [.3, 's0'], [1, 's0'])),
    svg('rect.cloth', { x: 1.5, y: 6, width: 347, height: 227, rx: 6 }), svg('rect.turnin', { x: 1.5, y: 6, width: 347, height: 227, rx: 6 }), out,
    svg('path.paper', { d: leaf(22, -1) }), svg('path.paper', { d: leaf(328, 1) }), svg('path', { d: leaf(22, -1), fill: `url(#${id}l)` }), svg('path', { d: leaf(328, 1), fill: `url(#${id}r)` }));
}
/** 倒扣的書：看到的是封底、書背、封面，書口露出一點紙 */
function tent() {
  const id = 'stt' + (++made), pages = Array.from({ length: 5 }, (_, i) => svg('path.edge', { d: `M${16 + i * 2} ${232 - i * 1.6}H${334 - i * 2}` }));
  return svg('svg.study-ink', { viewBox: '0 0 350 236', 'data-so': '', 'aria-hidden': 'true' },
    svg('defs', shade(id, 2, 348, [0, 's0'], [.4, 's0'], [.462, 'c1'], [.476, 's3'], [.5, 'c1'], [.524, 's3'], [.538, 'c1'], [.6, 's0'], [1, 's2'])),
    svg('rect.paper', { x: 12, y: 10, width: 326, height: 223, rx: 2 }), pages,
    svg('path.cloth', { d: 'M8 8H342Q347 8 347 13V221Q347 226 342 226H8Q3 226 3 221V13Q3 8 8 8Z' }), svg('path', { d: 'M8 8H342Q347 8 347 13V221Q347 226 342 226H8Q3 226 3 221V13Q3 8 8 8Z', fill: `url(#${id})` }),
    svg('rect.blind', { x: 15, y: 20, width: 138, height: 194, rx: 2 }), svg('rect.blind', { x: 197, y: 20, width: 138, height: 194, rx: 2 }));
}
const digits = (key, n) => h('span.study-no', { key, 'data-no-hans': '' }, [...two(n)].map((c, i) => h('i', { key: i }, c)));

/** 攤開或倒扣的樣子。r 是 clock.read() 的結果；at 是這一段結束的時刻（字） */
export function openBook(r, { at, tap, label }) {
  const s = Math.max(0, Math.ceil(r.left / 1000)), rest = r.kind === 'rest';
  return h('button.study-book', { key: rest ? 'rest' : 'open', class: rest ? 'rest' : 'open', onclick: tap, 'aria-label': label },
    rest ? tent() : spread(r.part),
    h('span.pg.l', h('small.hd', r.paused ? '停在這裡' : rest ? '休息' : '專注'), digits('m', Math.floor(s / 60)), h('small.ft', '第 ' + r.round + ' 輪')),
    h('span.pg.r', h('small.hd', r.paused ? '' : (rest ? '下一輪 ' : '到 ') + at), digits('s', s % 60), h('small.ft', '共 ' + r.n + ' 輪')));
}
/** 每秒：只改數字。分鐘變了就翻一頁 */
export function tick(root, left) {
  const s = Math.max(0, Math.ceil(left / 1000)), box = root.querySelector('.study-book'); if (!box) return;
  const put = (part, text) => { const el = box.querySelector('.pg.' + part + ' .study-no'); if (!el) return false; let moved = false; [...el.children].forEach((d, i) => { if (d.textContent !== text[i]) { d.firstChild.nodeValue = d.firstChild.__t = text[i]; moved = true; } }); return moved; };
  put('r', two(s % 60)); if (put('l', two(Math.floor(s / 60))) && !still() && box.classList.contains('open')) turn(box);
}
function turn(box) { box.querySelector('.study-turn')?.remove(); const p = h('span.study-turn', h('i'), h('i')); p.addEventListener('animationend', () => p.remove()); box.append(p); }

/** 合著的書：封面上貼一張標籤，底下燙一個落到地平線的太陽 */
const sun = () => svg('svg.stamp', { viewBox: '0 0 48 32', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M3 20H45M14 20a10 10 0 0 1 20 0M24 6V2.5M14.4 9.8 12 7.2M33.6 9.8 36 7.2M9.6 16.4 6.3 15.2M38.4 16.4l3.3-1.2M10 24.5H38M17 29H31' }));
export const shutBook = (name, big, ...small) => h('span.study-cover', { 'aria-hidden': 'true' }, h('i.groove'), h('span.plate', h('b', name), h('i', big), small.map((t, i) => h('small', { key: i }, t))), sun());

/** 直排：一個字一格，排滿了往左換行。不用 writing-mode 排整句，因為沒有直排字距的字型會把字疊在一起 */
export function tall(text, per = 7, lines = 3) {
  const cols = [[]]; let used = 0;
  for (const c of String(text).match(/[\x21-\x7e]{1,11}|\s+|./gu) || []) {
    const gap = /^\s/.test(c), lay = c.length > 2 && /^[\x21-\x7e]/.test(c), n = gap ? .4 : lay ? c.length * .56 + .2 : 1;
    if (used + n > per && used) { cols.push([]); used = 0; } if (gap && !used) continue;
    cols.at(-1).push([gap ? 'sp' : lay || /^[（）「」『』《》〈〉【】…—～：；]$/.test(c) ? 'lay' : /^[\x21-\x7e]{2}$/.test(c) ? 'two' : '', gap ? '' : c]); used += n;
  }
  if (cols.length > lines) { cols.length = lines; cols[lines - 1].splice(per - 1, 99, ['lay', '…']); }
  return cols.map((l, i) => h('span', { key: i }, l.map(([k, c], j) => h('i', { key: j, class: k }, c))));
}
