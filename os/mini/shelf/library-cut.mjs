// 共同坑單的剖面圖：在補的作品一部一個坑，誰看到哪裡，就吊在多深的地方；大家都補完的填平了，長出草木。
import { h, avatar } from '../../social/kit.mjs';
import { at, depth, frame, ground, heap, plant, shaft, spade } from './pit.mjs';
import { seedOf } from './poster.mjs';
import { cover, rec, unitOf } from './work.mjs';

const PITCH = 132, TOP = 138, MOST = 210, HIGH = TOP + MOST + 36, PIT = 64;
const lands = new Map(), land = (W, top, H) => { const k = [W, top, H].join(); if (!lands.has(k)) { if (lands.size > 12) lands.clear(); lands.set(k, ground(W, top, H, 7)); } return h('span.library-land', { key: 'land' + k, keep: true }, lands.get(k).cloneNode(true)); };
export { land };
/** 這部作品每個人吊在哪裡：[{ p, n, end 看完了 }]，深的在前 */
export function depths(app, x) {
  const total = +x.data.total || 0, out = []; for (const p of app.room.people) { const r = rec(x, p.id); if (['doing', 'hold', 'done', 'drop'].includes(r.s)) out.push({ p, n: r.s === 'done' ? total || r.p || 1 : r.p, s: r.s }); }
  return out.sort((a, b) => b.n - a.n);
}
/** 坑裡最深的地方；沒寫總數的，至少比現在最深的人再深一點 */
export const floor = (x, list) => +x.data.total || Math.max(12, Math.ceil(Math.max(0, ...list.map((o) => o.n)) * 1.25));

function pit(app, x, i, open) {
  const all = depths(app, x), me = all.find((o) => o.p.id === app.me), rest = all.filter((o) => o !== me), it = rest[0], total = +x.data.total || 0, max = floor(x, all), deep = depth(total || max, MOST), far = Math.max(0, ...all.map((o) => o.n)), y = (n) => Math.max(30, at(n, max, deep)), dug = Math.max(34, at(far, max, deep)), sd = seedOf(x.title), u = unitOf(x);
  const hang = (o, side, more) => [h('span.library-rope', { key: 'r' + side, style: { left: `calc(50% ${side === 'l' ? '-' : '+'} 15px)`, height: y(o.n) - 14 + 'px' } }), h('span.library-man', { key: 'm' + side, style: { left: `calc(50% ${side === 'l' ? '-' : '+'} 15px)`, top: TOP + y(o.n) - 1 + 'px' } }, avatar(o.p, 28), more > 1 && h('i', String(more))), h('span.library-n.' + side, { key: 'n' + side, style: { top: TOP + y(o.n) - 15 + 'px' } }, String(o.n))];
  return h('button.library-pit', { key: x.id, style: { left: 12 + i * PITCH + 'px', width: PITCH + 'px' }, onclick: () => open(x), 'aria-label': [x.title, ...all.slice(0, 4).map((o) => (o === me ? '我' : app.room.nameOf(o.p.id)) + ' ' + o.n + ' ' + u), total ? '共 ' + total + ' ' + u : ''].filter(Boolean).join('，') },
    h('span.t.so-clip2', { 'data-no-hans': '' }, x.title), h('span.sign', cover(x, 50)), heap(Math.min(1, at(far, max, deep) / MOST), sd % 97), shaft({ w: PIT, deep, dug, seed: sd % 89, open: !total }), frame(PIT), me && hang(me, 'l'), it && hang(it, 'r', rest.length),
    h('span.library-end', { style: { top: TOP + deep + 6 + 'px' } }, h('i', total ? total + ' ' + u : '還沒完')));
}
/** 整張剖面圖。dig 在挖的（最多 12 部）、done 大家都補完的 */
export function cut(app, dig, done, { open, finished }) {
  const list = dig.slice(0, 12), green = done.slice(0, 16), wide = 12 + list.length * PITCH + (green.length ? 26 + green.length * 26 + 20 : 12), W = Math.max(wide, 700);
  return h('div.library-cut', { key: 'cut', role: 'group', 'aria-label': '在補的作品' }, h('div.library-cut-in', { style: { width: `max(100%, ${wide}px)`, height: HIGH + 'px', '--top': TOP + 'px' } }, land(W, TOP, HIGH), list.map((x, i) => pit(app, x, i, open)),
    green.length ? h('button.library-green', { key: 'green', style: { left: 12 + list.length * PITCH + 14 + 'px', width: Math.max(96, green.length * 26 + 16) + 'px', height: TOP + 40 + 'px' }, onclick: finished }, h('b', '補完 ' + done.length + ' 部'), h('span.g', { 'aria-hidden': 'true' }, green.map((x) => plant(seedOf(x.title), .86)))) : null));
}
/** 一個坑都沒有：平平的地，插著一把鏟子 */
export const flat = () => h('div.library-cut.flat', { key: 'flat', 'aria-hidden': 'true' }, h('div.library-cut-in', { style: { width: '100%', height: '250px', '--top': '150px' } }, land(700, 150, 250), h('span.library-stand', spade())));
