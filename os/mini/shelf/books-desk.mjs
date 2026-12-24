// 閱讀清單主畫面上的三樣東西：
//   board  在讀的那一本：封底裡，布面折進來一圈，蝴蝶頁上蓋著我讀到的頁碼，右邊是書後袋和借閱卡
//   drawer 想讀的：目錄櫃的一格抽屜，一本一張卡
//   stack  讀完的：書背朝外疊成一疊，厚度照頁數
import { h, svg, avatars } from '../../social/kit.mjs';
import { contrast, dice, seedOf } from './poster.mjs';
import { dye, shade } from './binding.mjs';
import { edge, ribbon } from './edge.mjs';
import { stamp } from './ink.mjs';
import { cm, cover, doneOn, pageText, pct, rec, slips, target, thick, today, total, wants } from './book.mjs';

const md = (k) => +k.slice(5, 7) + '.' + String(+k.slice(8)).padStart(2, '0');
/** 蓋章的墨色：深一點的書籤帶色，印在牛皮紙上才看得清楚 */
export const inkOf = (app, id) => shade(ribbon(app, id), .74);
/** 書口上的人：我、最近有動的四個；其他的只留書籤帶 */
export function readers(app, x, most = 5) {
  const l = app.room.people.map((p) => ({ p, r: rec(x, p.id) })).filter((o) => ['doing', 'done', 'off'].includes(o.r.s)).sort((a, b) => (b.p.id === app.me) - (a.p.id === app.me) || b.r.at - a.r.at);
  return l.slice(0, most).map(({ p, r }) => ({ p, n: r.n, me: p.id === app.me, r, label: r.s === 'done' ? '讀完' : pct(x) ? r.n + '%' : String(r.n) }));
}
/** 書口的尺度：不知道總頁數的書，用讀得最遠的人估 */
export const scale = (x, l) => total(x) || Math.max(100, ...l.map((o) => o.n * 1.2));

/** 借閱卡上的幾列：日期、頁碼是蓋的章，名字是打的字 */
export const slip = (app, x, q, i) => h('span.r', { key: q.p + q.d, style: { '--mo': inkOf(app, q.p) } }, h('i', stamp(md(q.d), { size: 13.5, seed: seedOf(q.p + q.d) })), h('i', stamp(pct(x) ? q.n + '%' : q.n, { size: 13.5, seed: seedOf(q.d + q.n) })), h('u', { 'data-no-hans': '' }, q.p === app.me ? '我' : app.room.nameOf(q.p)));
const HEAD = () => h('span.hd', h('i', '日期'), h('i', '讀到'), h('i', '誰'));
export const card = (app, x, l) => h('span.books-card', h('b', { 'data-no-hans': '', class: [...x.title].length > 7 && 'long' }, x.title), h('small', { 'data-no-hans': '' }, x.data.by || (total(x) && !pct(x) ? total(x) + ' 頁' : '')), HEAD(), l.map((q, i) => slip(app, x, q, i)));
/** 插借閱卡的紙袋 */
const pocket = (no) => h('span.books-pocket', svg('svg', { viewBox: '0 0 200 96', preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { class: 'p', d: 'M0 0H66C78 0 78 13 100 13S122 0 134 0H200V96H0Z' }), svg('path', { class: 'l', d: 'M0 0H66C78 0 78 13 100 13S122 0 134 0H200M6 96V4M194 96V4' })), h('i', no || ''));
/** 還沒有書的時候：一張還沒寫過的借閱卡 */
export const fresh = () => h('div.books-fresh', { 'aria-hidden': 'true' }, h('span.books-card', h('b', '\u00a0'), h('small', '\u00a0'), HEAD(), [0, 1, 2, 3].map((i) => h('span.r', { key: i }, h('i'), h('i'), h('u')))), pocket());

export function board(app, x, open) {
  const c = dye(x), r = rec(x, app.me), l = readers(app, x), T = total(x), day = today(app), plan = target(x, day), on = ['doing', 'off', 'done'].includes(r.s), rows = slips(x).slice(0, 3), said = l.map((o) => (o.me ? '我' : app.room.nameOf(o.p.id)) + (o.r.s === 'done' ? '讀完了' : '讀到' + pageText(x, o.n))).join('，');
  return h('section.books-hero', { key: x.id, style: { '--cloth': c.cloth, '--deep': c.deep, '--end': c.end, '--night': shade(c.cloth, .42) } },
    h('button.books-board', { onclick: open, 'aria-label': '《' + x.title + '》' + (said ? '，' + said : '') }, h('span.end',
      h('span.at', { style: { '--mo': inkOf(app, app.me) } }, on && r.s !== 'done' ? [h('small', '我讀到'), h('span.n', stamp(pct(x) ? r.n + '%' : r.n, { size: r.n > 999 ? 32 : 39, seed: seedOf(x.id + r.n) }), T && !pct(x) ? h('em', '／' + T) : null)] : h('small', r.s === 'done' ? '我讀完了' : '我還沒開始')),
      h('span.cvr', cover(x)), card(app, x, rows),
      pocket(x.data.no))),
    edge(app, x, { h: 40, most: scale(x, l), ribbons: l, goal: plan && T && l.some((o) => o.n < T) ? plan : 0 }));
}
/** 另外在讀的：封面、書名、一條小書口 */
export const also = (app, x, open) => { const l = readers(app, x, 8), r = rec(x, app.me); return h('button.books-also', { key: x.id, onclick: open }, cover(x, 46), h('span.t', h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small', ['doing', 'off'].includes(r.s) ? '我讀到' + pageText(x, r.n) : r.s === 'done' ? '我讀完了' : l.length ? l.length + ' 個人在讀' : '還沒開始')), edge(app, x, { h: 14, small: true, most: scale(x, l), ribbons: l })); };

// ---------- 想讀的抽屜 ----------
/** 面板的木紋：幾條長長的、不太直的線 */
const GRAIN = (() => { const R = dice(23); let d = ''; for (let y = 6; y < 92; y += 5 + R() * 9) { const a = () => (R() - .5) * 7; d += `M0 ${y.toFixed(1)}C90 ${(y + a()).toFixed(1)} 170 ${(y + a()).toFixed(1)} 350 ${(y + a()).toFixed(1)}`; } return d; })();
export const drawer = (app, l, { open, all }) => h('div.books-drawer', { key: 'drawer' }, h('div.cards', l.slice(0, 5).reverse().map((x, i) => { const w = wants(x); return h('button.c', { key: x.id, onclick: () => open(x), style: { '--tab': [8, 34, 60, 21, 47][(seedOf(x.id) >>> 2) % 5] + '%' } }, h('i', (x.data.no || '').slice(5) || String(i + 1)), h('span', h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small.so-clip', { 'data-no-hans': '' }, x.data.by || '')), w.length ? avatars(w.map((p) => app.room.person(p)), 28, 3) : null); })),
  h('button.front', { onclick: all, 'aria-label': '想讀的書，全部 ' + l.length + ' 本' }, svg('svg.gr', { viewBox: '0 0 350 92', preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: GRAIN })), h('span', '想讀 ' + l.length + ' 本'), h('i', { 'aria-hidden': 'true' })));

// ---------- 讀完的一疊 ----------
const tall = (x) => Math.round(Math.max(44, Math.min(92, 22 + thick(x) * 15)));
export function spine(app, x, open) {
  const c = dye(x), sd = seedOf(x.title), paper = sd % 5 < 3, r = rec(x, app.me), INK = '#2B2622', PALE = '#FFF9EC', say = contrast(c.cloth, c.foil) >= 4.6 ? c.foil : contrast(c.cloth, INK) > contrast(c.cloth, PALE) ? INK : PALE;   /* lint-ok 內容美術 */
  return h('button.books-spine', { key: x.id, onclick: () => open(x), class: paper && 'paper', style: { '--cloth': c.cloth, '--foil': c.foil, '--say': say, height: tall(x) + 'px', width: 86 + (sd >>> 4) % 13 + '%', marginLeft: (sd >>> 9) % 5 / 2 + '%' }, 'aria-label': '《' + x.title + '》' + (r.d ? '，我 ' + +r.d.slice(5, 7) + ' 月 ' + +r.d.slice(8) + ' 日讀完' : '') }, h('i', { 'aria-hidden': 'true' }), h('b', { 'data-no-hans': '' }, x.title), h('small', { 'data-no-hans': '' }, (x.data.by || '').split(/[、,，/／]/)[0]), h('i', { 'aria-hidden': 'true' }));
}
/** 一疊書，旁邊量高度。l 新讀完的在前，最新的在最上面 */
export const stack = (app, l, open, o = {}) => h('div.books-stack', { key: o.key || 'stack' }, h('div.in', (o.most ? l.slice(0, o.most) : l).map((x) => spine(app, x, open))), h('span.rule', { 'aria-hidden': 'true' }), h('span.cm', '疊起來', h('b', cm(l.reduce((n, x) => n + thick(x), 0))), '公分'));
/** 照讀完的年份分堆：[[年, [書…]]…] */
export function years(l) { const m = new Map(); for (const x of [...l].sort((a, b) => (doneOn(a) < doneOn(b) ? 1 : -1))) { const y = doneOn(x).slice(0, 4) || '以前'; m.set(y, [...(m.get(y) || []), x]); } return [...m]; }
