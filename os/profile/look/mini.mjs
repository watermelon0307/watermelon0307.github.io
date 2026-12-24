// 身上的每一樣東西縮成一小個：層板上放的就是這些。look 沒有那一樣的時候畫一個空位。
//   mini.bubble(look, me) → 節點
import { h, avatar, icon, nameOf } from '../../social/kit.mjs';
import { mediaURL } from '../../social/media.mjs';
import { dress, tint } from './bubbles.mjs';
import { enterOf, mark } from './enters.mjs';
import { paperOf, thumb } from './papers.mjs';
import { wornBy } from './frames.mjs';
import { PLAIN } from './scene.mjs';

/** 一張還沒抓到的照片：抓到了自己填進去；key 一樣就不重抓 */
export const shot = (x) => h('img', { alt: '', key: x.m || x.src, ref: (el) => { const of = x.m || x.src; if (el.dataset.of === of) return; el.dataset.of = of; Promise.resolve(x.src || mediaURL(x.m)).then((u) => { if (el.dataset.of === of) el.src = u; }, () => {}); } });
export const mini = {
  frame: (look, me) => { const a = avatar(me, 38, { plain: true }), f = look.frame; if (f) a.append(wornBy(me, f, 38, { src: f.src })); return a; },
  bubble: (look, me) => h('span.lo-bub', { ref: (el) => dress(el, look.bubble || PLAIN, { mine: true, seal: [...nameOf(me)].at(-1) }) }, '嗨'),
  bg: (look) => { const b = look.bg; return h('span.p', b?.k === 'photo' ? shot(b) : b && paperOf(b.k) ? thumb({ k: b.k, c: b.c }, 34, 44) : null); },
  enter: (look) => (enterOf(look.enter?.k) ? mark(look.enter.k) : h('i.no')),
  acc: (look) => h('span.lo-acc', { ref: (el) => tint(el, look.acc) }, icon('arrow-up'))
};
