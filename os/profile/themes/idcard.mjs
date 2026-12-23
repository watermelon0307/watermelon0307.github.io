// 像素身分證：一張有防偽底紋的證件。照片是自己拼的像素人（沒拼過就把頭像變成像素），證號是 UID，右下角有手寫簽名與淡淡的第二張照片。
import { h, svg, css } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
import { birthText } from '../fields.mjs';
import { pxPhoto, pxPix } from '../pxkit.mjs';
import { pixelPix, DEFAULT } from '../pixel.mjs';
import { dateOf, digits, secs, at, art, line } from '../theme-kit.mjs';
await css(import.meta.url, './idcard.css');

const f = (x) => Math.round(x * 10) / 10;
/** 防偽底紋：幾圈轉來轉去的細線 */
const rosette = (cx, cy, r, k, a) => { let d = ''; for (let i = 0; i <= 360; i += 2) { const t = i * Math.PI / 180, q = r * (1 + a * Math.sin(k * t)); d += (i ? 'L' : 'M') + f(cx + Math.cos(t) * q) + ' ' + f(cy + Math.sin(t) * q); } return d + 'Z'; };
const waves = () => { let d = ''; for (let n = 0; n < 22; n++) { d += 'M0 ' + f(66 + n * 17); for (let x = 0; x <= 360; x += 12) d += 'L' + x + ' ' + f(66 + n * 17 + Math.sin(x / 27 + n * .5) * (8 + 5 * Math.sin(n / 3)) + Math.sin(x / 71) * 9); } return d; };
let PAT = ''; const pattern = () => { PAT ||= [0, 1, 2, 3, 4, 5, 6].map((i) => rosette(262, 330, 34 + i * 9, 8, .16) + rosette(262, 330, 34 + i * 9, 8, -.16)).join(''); return art('.id-pat', '0 0 360 480', line(waves()), line(PAT, { class: 'ro' })); };
const SIG = /^[\d ,;]{5,1200}$/;
/** 手寫簽名：存成「x,y x,y;x,y…」（120×48 的格子），只收數字 */
export const signature = (s) => { if (typeof s !== 'string' || !SIG.test(s)) return null; const d = s.split(';').map((k) => k.trim().split(/\s+/).map((q) => q.split(',').map(Number)).filter((q) => q.length === 2 && q.every((n) => n >= 0 && n <= 400))).filter((k) => k.length > 1).map((k) => 'M' + k.map((q) => q.join(' ')).join('L')).join(''); return d ? svg('svg.id-sig', { viewBox: '0 0 240 96', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d })) : null; };

export default {
  accent: '#6E9AA8', papers: ['#F1F4F2', '#1E2628'], fixed: true,
  base: () => [pattern(), h('header.id-top', { key: 'top' }, h('b', '像素身分證'), h('span', { 'data-no-hans': '' }, 'WARMTH'))],
  build(card, p) {
    const spec = p.v('pix'), own = spec && typeof spec === 'object', d = dateOf(card), uid = !card.alias && card.owner?.uid ? String(card.owner.uid) : digits(card.id, 9), size = fit(p.name, widthOf(p.name) > 5 ? 290 : 146, 30, 15), sig = signature(own ? spec.sg : '');
    const shot = (unit, key, cls) => { if (!own && p.hasFace && !card.look?.frame) { const x = pxPhoto(p.faceURL(), 68, { hh: 84, unit: unit / 2, levels: 8, key: key + (p.v('avatar')?.img || 'o'), cls }); p.hold(x.wait); return x.el; } return pxPix(pixelPix(own ? spec : DEFAULT, 'bust'), unit, cls, key + JSON.stringify(own ? { ...spec, sg: 0 } : 0)); };
    const rows = [['生日', p.has('birthday') && birthText(p.v('birthday')), 'birthday'], ['職業', p.v('job'), 'job'], ['類型', p.v('mbti'), 'mbti'], ['稱呼', p.v('call'), 'call']].filter((x) => x[1]).slice(0, widthOf(p.name) > 5 ? 0 : 1), tags = p.tags('tags', { max: 4, pop: true }), id = at(p);
    const mrz = (t, n) => (String(t).toUpperCase().replace(/[^A-Z0-9]+/g, '<') + '<'.repeat(n)).slice(0, n), latin = [p.v('roman'), p.v('at'), p.name].find((x) => /[a-z]{2}/i.test(x)) || 'TRAVELER';
    return {
      cover: [
        this.base(), p.bg && h('div.id-bg', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })),
        h('div.id-photo', { key: 'ph', data: { k: 'pix' } }, shot(4, 'a', '')), h('div.id-ghost', { key: 'gh', 'aria-hidden': 'true' }, shot(2, 'g', '')),
        h('dl.id-rows', { key: 'rw' }, h('div', h('dt', '姓名'), h('dd.nm', { 'data-no-hans': '', data: { k: 'name' }, style: { fontSize: size + 'px' } }, p.name)), h('div', h('dt', '證號'), h('dd.no', { 'data-no-hans': '' }, uid.replace(/(\d{3})(?=\d)/g, '$1 '))), h('div', h('dt', '簽發日'), h('dd', { 'data-no-hans': '' }, d ? d.t.join('.') : '—')), rows.map(([t, v, k]) => h('div', { key: k, data: { k } }, h('dt', t), h('dd', v)))),
        h('div.id-more', { key: 'mo' }, p.has('line') && h('div', h('small', '備註'), p.text('line', 'p.ln')), tags && h('div', h('small', '特徵'), tags)),
        h('div.id-sign', { key: 'sg', data: { k: 'pix' } }, sig || h('b', { 'data-no-hans': '', style: { fontSize: fit(p.name, 160, 26, 9) + 'px' } }, p.name), h('small', '簽名')),
        h('div.id-mrz', { key: 'mz', 'aria-hidden': 'true', 'data-no-hans': '' }, h('p', mrz('ID WMH ' + latin, 34)), h('p', mrz(uid + ' ' + (d ? d.t.join('') : '') + ' ' + digits(card.id, 6), 34))),
        p.pop('tags')
      ],
      inside: [id && h('p.id-at', { key: 'at' }, h('span', '帳號'), p.raw('at', 'b', id)), secs(p, (b) => b.title)]
    };
  }
};
