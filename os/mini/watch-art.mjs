// 觀影清單的票面：沒有封面照片時，用片名排版的一張小海報。幾何構圖由編號決定，同一部片永遠是同一張；顏色走 --tone。
import { h, svg, tone } from '../social/kit.mjs';
import { see } from './album-photos.mjs';

const dice = (s) => { let a = 2166136261; for (const c of String(s)) a = Math.imul(a ^ c.codePointAt(0), 16777619); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const f = (x) => Math.round(x * 10) / 10, P = (d, c) => svg('path', { d, class: c }), C = (x, y, r, c) => svg('circle', { cx: f(x), cy: f(y), r: f(r), class: c });
// 120×160，字放在上半，圖放在下半
const ART = [
  (r) => { const x = 34 + r() * 52, out = []; for (let i = 4; i > 0; i--) out.push(C(x, 160, i * 21, i % 2 ? 'b' : 'c')); out.push(C(x, 160 - 92, 5, 'd')); return out; },                                   // 一圈一圈的日出
  (r) => { const x = r() < .5 ? 0 : 120, k = x ? -1 : 1; return [P(`M${x} 160L${x + k * 126} 84V160Z`, 'b'), P(`M${x} 160L${x + k * 126} 112V146Z`, 'c'), C(x + k * 98, 112, 15, 'd')]; },                 // 放映機的光
  (r) => { const n = 7, off = r() * 3; return Array.from({ length: n }, (_, i) => P(`M${f(i * 17.2 + 1)} 160V${f(96 + Math.sin(i * .9 + off) * 20)}h14.200V160Z`, i % 3 === 1 ? 'd' : i % 2 ? 'b' : 'c')); },   // 一格一格的幕
  (r) => { const y = 112 + r() * 8; return [C(38 + r() * 44, y - 8, 20, 'd'), P(`M0 ${f(y)}q30 -14 60 0t60 0V160H0Z`, 'b'), P(`M0 ${f(y + 18)}q30 -14 60 0t60 0V160H0Z`, 'c')]; },                        // 海面
  (r) => { const a = 26 + r() * 20; return [P(`M${f(60 - a)} 160V122a${f(a)} ${f(a)} 0 0 1 ${f(a * 2)} 0V160Z`, 'b'), P(`M${f(60 - a * .56)} 160V126a${f(a * .56)} ${f(a * .56)} 0 0 1 ${f(a * 1.12)} 0V160Z`, 'd'), P('M0 154H120V160H0Z', 'c')]; },   // 拱門
  (r) => { const x = 20 + r() * 26; return [P(`M${f(x)} 160L${f(x + 40)} 92L${f(x + 80)} 160Z`, 'b'), P(`M${f(x - 34)} 160L${f(x + 4)} 116L${f(x + 42)} 160Z`, 'c'), C(x > 32 ? 24 : 98, 96, 9, 'd')]; }        // 山
];
export const toneOf = (x) => tone(x.id);
const big = (t) => { const n = [...t].reduce((k, c) => k + (/[\u2e80-\uffef]/.test(c) ? 1 : .56), 0); return n > 14 ? 's4' : n > 9 ? 's3' : n > 6 ? 's2' : n > 3 ? 's1' : ''; };
/** 一張票面。eye＝album-photos 的 see()；o.full 用原圖 */
export function poster(x, { eye, full = false, name = true } = {}) {
  const c = x.data.cover, r = dice(x.id); let art;
  if (c) { art = h('img', { key: c, alt: '' }); eye?.put(art, c, full); } else art = svg('svg', { key: 'art', viewBox: '0 0 120 160', 'aria-hidden': 'true', 'data-so': '', preserveAspectRatio: 'xMidYMax slice' }, ART[Math.floor(r() * ART.length)](r));
  return h('span.wt-poster', { key: 'p' + (c || ''), class: [toneOf(x), c && 'photo'] }, art, name && !c && h('b', { class: big(x.title), 'data-no-hans': '' }, x.title), name && !c && x.data.year ? h('small', String(x.data.year)) : null);
}
export { see };
