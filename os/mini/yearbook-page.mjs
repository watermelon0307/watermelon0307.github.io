// 回憶冊的每一頁長什麼樣子：翻頁、縮圖、匯出都用同一支（一頁固定 900×1200）。
//
// 一本（store 的 book）：title 書名 · data { sub, cover:{ look, c, b, w, h }, from, to, names:[…], who:[寫了這些事的人，群組要等他們同意], order:[頁編號], p_<編號>:{…} }
// 一頁 { t, … }：open 扉頁 { text } · ch 章名 { title, when, quote, by } · pic 一張 { pics:[{b,w,h,c}], look } · pics 二到四張 { pics, say }
//               span 跨頁 { pics:[一張], say } · text 文章 { title, text, by, at, pics } · list 清單 { title, rows:[[日期, 一句]] } · end 結語 { text }
//   p_open、p_end 固定在最前最後，不在 order 裡。每頁一個鍵：兩個人同時改不同頁會自動合在一起。
import { h, svg, css } from '../social/kit.mjs';
import { source } from './collage-page.mjs';
import { dot } from './collage-layouts.mjs';
await Promise.all([css(import.meta.url, './collage.css'), css(import.meta.url, './yearbook.css')]);   // 襯線數字的字型在 collage.css
export const W = 900, H = 1200;
export const COVERS = [['cloth', '布面'], ['photo', '滿版'], ['type', '直書'], ['band', '書腰']];
export const CLOTHS = ['#3E5873', '#6E3F45', '#4F6A5A', '#C9B48F', '#2B2F3A', '#8FA6B8', '#B98A86', '#E9E3D6'];
const px = (n) => n + 'px', light = (c) => { const n = parseInt(String(c || '#3E5873').slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) > 160; };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII'];
const img = (p, o, cls) => { const i = h('img', { key: p.b, keep: true }); source(i, p.b, { ...o, big: o.big }); return h('span.yb-im', { class: cls, style: { '--r': String((p.w || 1) / (p.h || 1)) } }, i); };
const len = (s) => [...String(s || '')].reduce((n, c) => n + (c === '\n' ? 10 : c > '\u2e80' ? 1 : .55), 0);
/** 字多就小一點，永遠放得進一頁 */
const size = (n, steps) => { for (const [max, fs] of steps) if (n <= max) return fs; return steps[steps.length - 1][1]; };
export const TEXT_MAX = 330;

/** 整本攤開成一頁一頁：[{ k, t, no, … }]。封面和封底也算一頁 */
export function leaves(x) {
  const d = x.data || {}, out = [{ k: 'cover', t: 'cover' }]; let ch = 0, no = 0;
  for (const k of ['open', ...(d.order || []), 'end']) { const p = d['p_' + k]; if (!p?.t) continue; out.push({ ...p, k, no: ++no, ...(p.t === 'ch' ? { ch: ++ch } : {}) }); }
  out.push({ k: 'back', t: 'back' }); return out;
}

const FACE = {
  cover(p, x, o) {
    const c = x.data.cover || {}, look = c.look || 'cloth', title = x.title || '回憶冊', names = (x.data.names || []).slice(0, 6).join('　'), when = span(x), n = len(title);
    if (look === 'photo') return h('div.yb-cv.photo', { style: { '--c': c.c || CLOTHS[4] } }, c.b && img(c, o, 'fill'), h('div', h('h1', { style: { fontSize: px(size(n, [[6, 104], [9, 80], [14, 62], [60, 48]])) } }, title), x.data.sub && h('p', x.data.sub), h('small', when)));
    if (look === 'type') return h('div.yb-cv.type', { class: [light(c.c) && 'li'], style: { '--c': c.c || CLOTHS[7] } }, h('h1', { style: { fontSize: px(size(n, [[5, 150], [7, 122], [10, 88], [60, 58]])) } }, title), x.data.sub && h('p', x.data.sub), h('small', when), h('b', { 'data-no-hans': '' }, names));
    if (look === 'band') return h('div.yb-cv.band', { style: { '--c': c.c || CLOTHS[1] } }, c.b ? img(c, o, 'fill') : null, h('div', h('small', when), h('h1', { style: { fontSize: px(size(n, [[8, 72], [12, 56], [60, 42]])) } }, title), h('p', x.data.sub || ''), h('b', { 'data-no-hans': '' }, names)));
    return h('div.yb-cv.cloth', { class: [light(c.c) && 'li'], style: { '--c': c.c || CLOTHS[0] } }, c.b ? img(c, o, 'plate') : h('i.plate.none'), h('h1', { style: { fontSize: px(size(n, [[8, 66], [12, 54], [60, 42]])) } }, title), x.data.sub && h('p', x.data.sub), h('small', when), h('b', { 'data-no-hans': '' }, names));
  },
  back: (p, x) => { const c = x.data.cover || {}; return h('div.yb-cv.back', { class: [light(c.c) && 'li'], style: { '--c': c.c || CLOTHS[0] } }, h('i')); },
  open: (p, x) => h('div.yb-open', h('h2', x.title || '回憶冊'), x.data.sub && h('small', x.data.sub), h('i'), h('p', { style: { fontSize: px(size(len(p.text), [[120, 34], [240, 31], [400, 27]])) } }, p.text || '')),
  ch: (p) => h('div.yb-ch', h('em', ROMAN[p.ch] || String(p.ch)), h('h2', { style: { fontSize: px(size(len(p.title), [[5, 104], [8, 82], [24, 58]])) } }, p.title), p.when && h('small', p.when), p.quote && h('blockquote', { style: { fontSize: px(size(len(p.quote), [[40, 36], [80, 31], [200, 27]])) } }, p.quote, p.by && h('cite', { 'data-no-hans': '' }, p.by))),
  pic: (p, x, o) => { const a = p.pics?.[0]; if (!a) return blank(o); const r = (a.w || 1) / (a.h || 1), look = p.look || (r < .95 ? 'full' : 'frame'); return look === 'full' ? h('div.yb-pic.full', img(a, o, 'fill'), a.c && h('p', a.c)) : h('div.yb-pic', { class: look }, h('div', { style: { aspectRatio: String(Math.max(.62, Math.min(1.9, r))) } }, img(a, o, 'fill')), a.c && h('p', a.c)); },
  pics: (p, x, o) => { const ps = (p.pics || []).slice(0, 4), wide = ps.map((a) => (a.w || 1) / (a.h || 1) > 1.1), n = ps.length, look = n === 2 ? (wide[0] && wide[1] ? 'v2' : !wide[0] && !wide[1] ? 'h2' : 'd2') : n === 3 ? (wide[0] ? 't3' : 'l3') : 'g4'; return h('div.yb-pics', { class: look }, ps.map((a) => h('figure', { key: a.b }, img(a, o, 'fill'), a.c && n < 4 && look !== 'l3' && h('figcaption', a.c))), p.say && h('p', p.say)); },
  span: (p, x, o) => { const a = p.pics?.[0]; if (!a) return blank(o); return o.half ? h('div.yb-half', { class: o.half }, img(a, o, 'fill')) : h('div.yb-span', img(a, o, 'fill'), h('p', p.say || a.c || '')); },
  text: (p, x, o) => { const a = p.pics?.[0], n = len(p.text) + (a ? 190 : 0); return h('div.yb-text', a && img(a, o, 'top'), p.title && h('h3', p.title), h('p', { style: { fontSize: px(size(n, [[150, 36], [220, 33], [300, 30], [350, 28], [410, 26], [480, 24], [700, 21]])) } }, p.text || ''), (p.by || p.at) && h('small', p.by && h('bdi', { 'data-no-hans': '' }, p.by), p.at && h('span', dot(p.at)))); },
  list: (p) => h('div.yb-list', h('h3', p.title || '一起做過的事'), h('dl', (p.rows || []).slice(0, 9).map(([d, t]) => [h('dt', d), h('dd', t)]))),
  end: (p, x, o) => h('div.yb-end', p.text && h('p', { style: { fontSize: px(size(len(p.text), [[80, 36], [200, 31], [400, 27]])) } }, p.text), h('div', h('b', x.title || '回憶冊'), h('span', span(x)), x.data.ai && h('span.ai', '初稿由 AI 產生，每個人看過並同意'), (o.signed || []).length ? h('ul', o.signed.map((s) => h('li', { key: s.name }, h('bdi', { 'data-no-hans': '' }, s.name), h('span', '同意於 ' + dot(s.at))))) : null))
};
const blank = () => h('div.yb-blank');
export const span = (x) => (x.data.from && x.data.to ? dot(x.data.from) + ' – ' + dot(x.data.to) : '');
/** 一頁。o：{ k 縮放, big 用原圖, eye, wait, half:'l'|'r' 跨頁的一半, signed:[{name,at}], side:'l'|'r' 書溝在哪邊 } */
export function face(p, x, o = {}) {
  const k = o.k || 1, bare = ['cover', 'back'].includes(p.t), dark = p.t === 'span' && !o.half;
  return h('div.yb-box', { key: o.key, class: o.class, style: { width: px(W * k), height: px(H * k) } }, h('div.yb-page', { class: ['is-' + p.t, dark && 'wide', o.side && 'in-' + o.side], style: { width: px(W), height: px(H), transform: k === 1 ? null : `scale(${k})` } },
    (FACE[p.t] || blank)(p, x, o), !bare && p.no && !['open', 'end', 'ch', 'span'].includes(p.t) && !(p.t === 'pic' && (p.look || ((p.pics?.[0]?.w || 1) / (p.pics?.[0]?.h || 1) < .95 ? 'full' : 'frame')) === 'full') ? h('i.yb-no', String(p.no)) : null));
}
