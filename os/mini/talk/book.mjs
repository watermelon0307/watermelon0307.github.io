// 書的樣子：布面封面、從上面看下去的整本書（裁到哪裡、誰的書籤夾在哪裡）、鉛筆圈起來的字、印章、迴紋針。
import { h, svg, pic, avatars } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { total } from './words.mjs';

const seed = (s) => { let n = 7; for (const c of String(s)) n = (n * 33 + c.codePointAt(0)) >>> 0; return n; };
export const CLOTHS = 8, PLATES = 6;
export const cloth = (t) => t.data.cl ?? seed(t.id) % CLOTHS;
const latin = (s) => long(s) < [...s].length * .8;
export const plate = (t) => t.data.pl ?? (seed(t.id) >>> 6) % PLATES;
/** 直排：一個字一格自己疊，標點換成直的。不用 writing-mode：有的字型在直排的時候字會疊在一起 */
const TURN = { '：': '︰', '（': '︵', '）': '︶', '「': '﹁', '」': '﹂', '…': '︙', '—': '︱', '、': '︑', '，': '︐' };
const stacked = (name, per) => { const c = [...name], out = []; for (let i = 0; i < c.length; i += per) out.push(h('span', c.slice(i, i + per).map((x) => h('u', TURN[x] || (x === ' ' ? '\u3000' : x))))); return out; };

// ---------- 封面 ----------
function long(s) { return [...s].reduce((a, c) => a + (/[\u2e80-\uffef]/.test(c) ? 1 : .56), 0); }
const SIZES = [.17, .15, .132, .116, .102, .09, .08, .07, .06];
// 書名放得下的最大字：along 一行多長、across 可以疊多高（都以封面寬為 1）。回傳字級和一行幾個字，折行的時候每行差不多長
const fit = (n, along, across) => { const f = SIZES.find((f) => Math.ceil(n / Math.max(1, Math.floor(along / f + .02))) * f * 1.34 <= across) || .054, per = Math.max(1, Math.floor(along / f + .02)), rows = Math.ceil(n / per); return [f, Math.min(per, Math.ceil(n / rows + (n % 1 ? .4 : 0)))]; };
const ROOM = [[.5, .46], [.96, .34], [1.04, .4], [.54, .66], [.72, .3], [.74, .34]];
/** 封面：有圖就是書衣，沒有就是布面精裝，書名六種排法 */
export function jacket(t, w = 72) {
  const name = t.title.trim() || '書名', p0 = plate(t), p = latin(name) ? { 1: 3, 2: 0 }[p0] ?? p0 : p0, img = t.data.c, up = p === 1 || p === 2, [k, per] = fit(up ? [...name].length : long(name), ...ROOM[p]);   // 英文書名不直排
  return h('span.talk-jk', { key: 'jk', class: ['talk-c' + cloth(t), img ? 'photo' : 'p' + p], style: { '--w': w + 'px', '--k': k, '--per': per }, 'aria-hidden': 'true', data: { audit: 'off', noHans: '' } },
    img ? pic(() => blobURL(img), { key: img }) : [p === 4 && h('em', [...name][0]), h('b', up ? stacked(name, per) : h('span', name)), h('i')]);
}

// ---------- 從上面看下去的書 ----------
/** 這本有幾話。還在連載的先畫到有人看到的地方再多幾話，書口不收邊 */
export function extent(t, view, people) { const n = total(t); return n ? { n, open: false } : { n: Math.max(12, Math.ceil(Math.max(view.top, ...people.map((x) => x.u)) * 1.12) + 3), open: true }; }
/** 兩片書板夾著一疊紙：裁開的是一頁一頁，還沒裁的底下還連著。有人寫過字的那幾頁，書口沾了一點墨 */
export function plan({ n, open, pass, count, cl, most = 56 }) {
  if (n === 1) { return plan({ n: 26, open, pass: pass ? 26 : 0, count: () => 0, cl, most }); }   // 電影：一整疊，不是裁開就是沒裁
  const per = Math.max(1, Math.ceil(n / most)), cells = Math.ceil(n / per), out = [];
  for (let i = 0; i < cells; i++) {
    const a = i * per + 1, b = Math.min(n, a + per - 1); let c = 0; for (let u = a; u <= b; u++) c += count(u);
    out.push(h('i', { key: i, class: [a <= pass && 'cut', a <= pass && b > pass - per && 'end', open && i > cells - 4 && 'far' + (cells - i)] }, c > 0 && h('b', { style: { '--k': Math.min(6, 2.6 + Math.log2(c + 1) * .7).toFixed(1) + 'px' } })));
  }
  return h('span.talk-bk', { key: 'bk', class: ['talk-c' + cl, open && 'open', cells < 20 && 'few'], 'aria-hidden': 'true' }, h('s'), h('span', out), !open && h('s'));
}
/** 每個人的書籤。people：[{ p: 人, u: 第幾話 }]；擠在一起的疊成一疊。w＝大約多寬（只用來判斷會不會疊到） */
export function ribs(people, n, { w = 330, size = 28, me } = {}) {
  const px = (u) => Math.min(1, u / n) * w, groups = [];
  for (const x of [...people].sort((a, b) => a.u - b.u || (b.p.id === me) - (a.p.id === me))) { const g = groups.at(-1), room = size + (Math.min(3, g?.list.length || 1) - 1) * size * .72 + 5; if (g && px(x.u) - g.px < room) g.list.push(x); else groups.push({ px: px(x.u), list: [x] }); }
  return h('span.talk-ribs', { key: 'ribs' }, people.map((x) => h('i', { key: x.p.id, class: x.p.id === me ? 'me' : null, style: { left: Math.min(1, x.u / n) * 100 + '%' } })),
    groups.map((g, i) => h('span', { key: 'g' + i, style: { '--x': g.px / w * 100 + '%', '--n': Math.min(3, g.list.length), '--d': size + 'px' } }, avatars(g.list.map((x) => x.p), size, 3))));
}

// ---------- 小零件 ----------
const LOOPS = ['M22 4C10 5 2 11 3 20c1 10 17 15 47 15 31 0 47-7 47-17C97 8 78 2 48 3 30 3 14 7 8 14', 'M70 3C40 0 6 6 3 18c-2 11 22 18 50 17 28 0 45-8 44-18C96 6 70 2 40 5', 'M12 8C28 1 70 1 88 8c14 7 11 20-6 25-20 5-52 5-68-1C-1 26 0 14 16 7'];
/** 鉛筆圈起來的字：圈了就畫一圈，不是框 */
export const ring = (i, fresh) => svg('svg.talk-ring', { key: 'ring', viewBox: '0 0 100 38', preserveAspectRatio: 'none', class: fresh && 'fresh', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: LOOPS[i % 3], pathLength: 1, 'vector-effect': 'non-scaling-stroke' }));
export const clip = () => svg('svg.talk-clip', { viewBox: '0 0 18 46', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M13.500 12v22a4.500 4.500 0 0 1-9 0V9.500a6 6 0 0 1 12 0V33' }));
/** 對過答案的章 */
export const stamp = (v, text, fresh) => h('span.talk-stamp', { key: 'stamp', class: [v, fresh && 'fresh'] }, h('b', text));
/** 裁紙刀：平常擱在書縫上，按「看完」的時候劃過去 */
export const knife = () => svg('svg.talk-knife', { viewBox: '0 0 86 16', 'aria-hidden': 'true', 'data-so': '' }, svg('path.bl', { d: 'M2 9.500C14 3.500 34 2 58 2.800v10.400C36 14.200 15 14 2 9.500Z' }), svg('path.hi', { d: 'M8 8.700C20 5.200 36 4.200 57 4.600' }), svg('path.hd', { d: 'M58 2.300h22.500a5.700 5.700 0 0 1 0 11.400H58Z' }), svg('circle.rv', { cx: 66, cy: 8, r: 1.3 }), svg('circle.rv', { cx: 76, cy: 8, r: 1.3 }));
