// 印刷的零件：節目單封面、紅色的圈選章、信封、撐滿整行的字。
import { h, svg } from '../../social/kit.mjs';
import { INKS, lines, wide } from './words.mjs';

/** 選墨色：四個色樣 */
export const inks = (now, pick) => h('div.ranking-ik', { key: 'ik', role: 'radiogroup', 'aria-label': '墨色' }, INKS.map(([k, label]) => h('button', { key: k, role: 'radio', 'aria-checked': now === k, class: 'ranking-i-' + k, onclick: () => pick(k) }, h('span', label))));

const seed = (s) => { let n = 7; for (const c of String(s)) n = (n * 33 + c.codePointAt(0)) >>> 0; return n; };
export const ink = (y) => (INKS.some(([k]) => k === y.data.cw) ? y.data.cw : INKS[seed(y.id) % INKS.length][0]);
/** 標題不重複寫年份：封面上年份已經很大了 */
export const name = (y) => y.title.replace(/^\d{4}\s*/, '').trim() || '年度榜單';
export const yearOf = (y) => String(y.data.y || new Date(y.made).getFullYear());
const digits = (s) => [...s].map((c, i) => h('i', { key: i }, c));
const EM = [.62, .4, .57, .55, .6, .54, .6, .52, .6, .6];   // WarmthDidone 等高數字每個多寬（em）
/** 年份撐滿 width 要多大的字 */
export const number = (s, width) => width / [...s].reduce((n, c) => n + EM[c], 0);

/** 節目單封面：兩位兩位疊起來的年份，右邊直著印題目 */
export function cover(y, { w = 350, top = '', foot = [], key = 'cv' } = {}) {
  const yy = yearOf(y), t = [...name(y)].slice(0, 16), per = t.length > 8 ? Math.ceil(t.length / 2) : t.length;
  return h('div.ranking-cv', { key, class: ['ranking-i-' + ink(y), w < 200 && 'small'], style: { '--w': w + 'px' }, 'data-no-hans': '' },
    h('header', h('span', top)), h('div.yy', { 'data-audit': 'off', 'aria-label': yy + ' ' + name(y), role: 'img' }, h('b', digits(yy.slice(0, 2))), h('b', digits(yy.slice(2))), h('em', { style: { '--n': per } }, Array.from({ length: Math.ceil(t.length / per) }, (_, i) => h('span', { key: i }, t.slice(i * per, i * per + per).map((c, j) => h('u', { key: j }, c)))))),
    foot.length ? h('footer', foot.map((x, i) => h('span', { key: i }, x))) : null);
}

/** 圈選章：圓圈裡是名次（或一個字）。墨沒有完全沾勻，每次蓋的角度都不太一樣 */
export const chop = (n, { fresh, seed: s = 0 } = {}) => svg('svg.ranking-chop', { key: 'chop' + n, class: [fresh && 'fresh', +n || 'han'], viewBox: '0 0 48 48', 'data-so': '', 'aria-hidden': 'true', style: { '--a': ((s * 53 + (+n || 0) * 31) % 25) - 12 + 'deg' } },
  svg('circle', { cx: 24, cy: 24, r: 20 }), svg('text', { x: 24, y: +n ? 33.2 : 31.4 }, String(n)), svg('path.hole', { d: 'M9 17l3-2M37 36l2-3M20 6l2 1M41 20l1 3' }));

/** 一行字撐滿整個寬：每行自己的大小，差一點點的把字平均分開。same：每一行一樣大；tall：全部加起來最多多高 */
export function fit(text, { width, max = 96, min = 20, rows = 7, same = false, tall = 1e4 }) {
  const list = lines(text, rows), of = (s) => Math.max(min, Math.min(max, width / Math.max(1, wide(s)) * .985)), one = same && Math.min(tall / list.length / 1.12, ...list.map(of));
  return list.map((s, i) => { const size = one || of(s), han = /^[\u2e80-\uffef]+$/.test(s), full = wide(s) * size / width; return h('span.ln', { key: i, class: !same && han && full < .97 && full > .7 && s.length > 1 && 'even', style: { fontSize: size.toFixed(1) + 'px' } }, han ? [...s].map((c, j) => h('i', { key: j }, c)) : s); });
}
/** 得獎的卡片：凸版印的，只有名字 */
export const winner = (win, { width }) => h('div.cd', { key: 'cd' }, h('div.in', h('small', win.length > 1 ? '並列首獎' : '首獎'), win.slice(0, 3).map((x) => h('b', { key: x.id, 'data-no-hans': '' }, fit(x.t, { width, max: win.length > 1 ? 34 : 64, min: win.length > 1 ? 18 : 22, rows: win.length > 1 ? 14 : 8, same: true, tall: 140 / Math.min(3, win.length) - (win.length > 1 ? 8 : 0) })))));
/** 頒獎的信封：背面朝上，封口蓋著一顆火漆。打開的時候封口往上翻，露出印了斜線的內襯，卡片從裡面抽出來 */
const art = (cls, ...kids) => svg('svg.' + cls, { key: cls, viewBox: '0 0 344 226', 'data-so': '', 'aria-hidden': 'true' }, ...kids), p = (cls, d) => svg('path.' + cls, { d });
/** 內襯的斜線，只畫在這個（凸的、順時針）多邊形裡面 */
function hatch(poly) {
  const out = [];
  for (let k = -14; k < 40; k++) {
    let a = 0, b = 1; const x0 = k * 22 - 200, y0 = 240, dx = 390, dy = -390;
    poly.forEach(([x, y], i) => { const [u, w] = poly[(i + 1) % poly.length], ex = u - x, ey = w - y, d = ex * dy - ey * dx, s = ex * (y0 - y) - ey * (x0 - x); if (!d) { if (s < 0) b = -1; return; } const t = -s / d; if (d > 0) a = Math.max(a, t); else b = Math.min(b, t); });
    if (b - a > .01) out.push(`M${(x0 + dx * a).toFixed(1)} ${(y0 + dy * a).toFixed(1)}L${(x0 + dx * b).toFixed(1)} ${(y0 + dy * b).toFixed(1)}`);
  }
  return out.join('');
}
const INSIDE = hatch([[3, 3], [341, 3], [341, 223], [3, 223]]), LINING = hatch([[17, 0], [165, -122], [179, -122], [327, 0]]);
export const envelope = (card = null) => h('div.ranking-env', { key: 'env' },
  art('bk', p('bg', 'M3 0H341Q344 0 344 3V223Q344 226 341 226H3Q0 226 0 223V3Q0 0 3 0Z'), p('hatch', INSIDE)),
  art('fi', p('low', 'M0 1L158 -132Q172 -143 186 -132L344 1Z'), p('bg', 'M17 1L163 -121Q172 -128 181 -121L327 1Z'), p('hatch', LINING)), card,
  art('fr', p('side', 'M0 2L172 130L0 226Z'), p('side', 'M344 2L172 130L344 226Z'), p('low', 'M2 226L158 113Q172 103 186 113L342 226Z'), p('fold', 'M2 226L158 113Q172 103 186 113L342 226')),
  art('fl', p('top', 'M0 3Q0 0 3 0H341Q344 0 344 3L186 134Q172 145 158 134Z'), p('fold', 'M0 3L158 134Q172 145 186 134L344 3')),
  svg('svg.sl', { key: 'sl', viewBox: '0 0 60 60', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M30 3c5 0 7 3 11 4s8 2 10 6 1 8 3 12 4 7 2 12-6 6-8 10-4 8-9 9-8-1-13 0-9 2-13-1-4-8-7-11-6-7-4-12 4-7 5-12 1-9 5-12 8-1 11-2 4-3 7-3z' }), svg('circle', { cx: 30, cy: 30, r: 17 }), svg('text', { x: 30, y: 37.4 }, '獎')));

/** 底下還疊著幾個信封 */
export const pile = (n) => Array.from({ length: Math.max(0, Math.min(5, n)) }, (_, k) => h('i.ranking-under', { key: 'm' + k, style: { '--k': k + 1 } })).reverse();

/** 投票箱：上面一道縫，對折的選票掉進去；正面貼著榜單的名字，扣著一把小鎖 */
export const box = (label, done) => h('div.ranking-box', { key: 'box', class: done && 'done', 'aria-hidden': 'true', 'data-no-hans': '' }, svg('svg', { viewBox: '0 0 240 186', 'data-so': '' }, p('lid', 'M24 22H216L240 50H0Z'), p('slot', 'M80 31H160L164 39H76Z'), p('edge', 'M0 50H240V57H0Z'), p('body', 'M3 57H237V182Q237 186 233 186H7Q3 186 3 182Z'), p('tag', 'M36 82H204V168H36Z'), p('rule', 'M41 87H199V163H41Z'), p('rule', 'M43.5 89.5H196.5V160.5H43.5Z'), p('ring', 'M114.5 64V58.5Q114.5 53 120 53Q125.5 53 125.5 58.5V64'), p('lock', 'M111 63H129V74.5Q129 77 126.5 77H113.5Q111 77 111 74.5Z')), h('i.pp', { key: 'pp' }), h('b', '投票箱'), h('span', label));
