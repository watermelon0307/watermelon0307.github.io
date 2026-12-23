// 一格長什麼樣子。表格、卡片、看板、登記卡都用同一套，換檢視不會換一種講法。
import { h, icon, avatar, name, pic } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { number, dateText, TYPES } from './model.mjs';

export const glyph = (t) => (t === 'title' ? 'text-quote' : TYPES[t]?.i || 'type');
/** 選項：一個小色塊加字，不做成一顆一顆的膠囊 */
export const mark = (o, key) => h('span.tbl-o', { key, class: 't' + ((o.c ?? 7) % 8) }, h('i'), h('span.so-clip', { 'data-no-hans': '' }, o.n));
export const stars = (n, size = 14) => h('span.tbl-st', { role: 'img', 'aria-label': n + ' 顆星' }, [1, 2, 3, 4, 5].map((i) => icon('star', { style: { '--i': size + 'px' }, class: i <= n && 'fill' })));
export const thumb = (b, key) => pic(() => blobURL(b.b), { key: key || b.b, class: 'tbl-th' });
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
/** big：卡片和登記卡用，空間夠、帶單位 */
export function face(sh, row, c, big = false) {
  const v = sh.raw(row, c); if (v == null || v === '') return null;
  switch (c.t) {
    case 'title': return h('b', { 'data-no-hans': '' }, v);
    case 'num': case 'calc': case 'tally': return Number.isNaN(v) ? h('span.tbl-no', '算不出來') : h('span.tbl-n', number(v, big ? c : { ...c, u: '' }));
    case 'one': { const o = sh.opt(c, v); return o && mark(o); }
    case 'many': return h('span.tbl-os', v.map((x) => sh.opt(c, x)).filter(Boolean).map((o) => mark(o, o.id)));
    case 'date': return h('time', dateText(v)); case 'check': return icon('check', { class: 'tbl-ck', style: { '--i': '17px' } }); case 'star': return stars(v);
    case 'who': return h('span.tbl-w', v.map((p) => avatar(sh.app.room.person(p), 28)), (v.length === 1 || big) && h('span.so-clip', v.map((p, i) => [i ? '、' : '', name(sh.app.room.nameOf(p))])));
    case 'link': return h('span.tbl-l.so-clip', { 'data-no-hans': '' }, v.n || host(v.u));
    case 'pic': return h('span.tbl-ths', v.slice(0, 2).map((b) => thumb(b)), v.length > 2 && h('small', '+' + (v.length - 2)));
    default: return h('span', { 'data-no-hans': '' }, v);
  }
}
export const isLink = (u) => /^https?:\/\//i.test(u || '');
export const openLink = (u) => { if (isLink(u)) { const a = h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }); document.body.append(a); a.click(); a.remove(); } };
