// 冒險者卡：公會發的登錄證。中間是六角的肖像，六項屬性從邊上長出去（越高越長）；底下是職業、技能，最後一排是裝備欄＝在坑的作品。
// 沒填屬性就只有肖像與刻度；沒有照片就用自己的像素人，再沒有就是一面盾。
import { h, svg, css, icon } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
import { pxPix } from '../pxkit.mjs';
import { pixelPix } from '../pixel.mjs';
import { dateOf, secs, at, art, line, digits } from '../theme-kit.mjs';
await css(import.meta.url, './rpg.css');

const CX = 180, CY = 164, IN = 70, OUT = 104, pt = (i, r) => { const a = i * Math.PI / 3 - Math.PI / 2; return [Math.round((CX + Math.cos(a) * r) * 10) / 10, Math.round((CY + Math.sin(a) * r) * 10) / 10]; }, hexa = (r) => 'M' + [0, 1, 2, 3, 4, 5].map((i) => pt(i, r).join(' ')).join('L') + 'Z';
const corners = () => art('.rp-frame', '0 0 360 480', line('M34 14H326M34 466H326M14 34V446M346 34V446M14 34h12V22h8v-8M346 34h-12V22h-8v-8M14 446h12v12h8v8M346 446h-12v12h-8v8'), line('M22 42V438M338 42V438', { class: 'in' }));
const shield = () => art('.rp-shield', '0 0 80 92', line('M40 3l34 11v30c0 22-14 36-34 45C20 80 6 66 6 44V14z'), line('M40 12l26 8.5V44c0 17-10 28-26 35.5C24 72 14 61 14 44V20.5z'), line('M40 24v40M28 34h24M40 24l-6 7h12z'));
const GEAR = ['book', 'film', 'headphones', 'compass', 'feather'];

export default {
  accent: '#A2573A', papers: ['#E9ECE2', '#1D2522'], fixed: true,
  base: () => [corners()],
  build(card, p) {
    const st = p.list('stats').slice(0, 6), v = (i) => Math.max(0, Math.min(100, +st[i]?.v || 0)), frame = card.look?.frame, face = p.portrait(), pix = p.v('pix'), size = fit(p.name, 296, 31, 17), id = at(p), d = dateOf(card), skills = p.tags('skills', { max: 4, pop: true }) || p.tags('tags', { max: 4, pop: true }), sk = p.has('skills') ? 'skills' : 'tags', works = p.list('works').slice(0, 4);
    const blade = (i) => { const a = i * Math.PI / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), at = (r, w) => (CX + c * r - s * w).toFixed(1) + ' ' + (CY + s * r + c * w).toFixed(1), r0 = IN + 9; return `M${at(r0 + 2 + (OUT - r0 - 2) * (.2 + v(i) / 100 * .8), 0)}L${at(r0, 5.5)}L${at(r0 + 3, 0)}L${at(r0, -5.5)}Z`; };
    const title = [p.v('job'), p.v('rank')].filter(Boolean);
    return {
      cover: [
        p.bg && h('div.rp-bg', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })), corners(),
        h('p.rp-top', { key: 'top' }, h('b', '冒險者登錄'), h('span', { 'data-no-hans': '' }, 'No.' + digits(card.id, 5))),
        h('div.rp-face', { key: 'fc', class: frame && 'fr', style: { left: CX - 64 + 'px', top: CY - 64 + 'px' } }, face || (pix && typeof pix === 'object' ? h('span.px', pxPix(pixelPix(pix, 'bust'), 4, '', 'px' + JSON.stringify(pix))) : shield())),
        svg('svg.rp-hex', { key: 'hx', viewBox: '0 0 360 320', 'data-so': '', role: st.length ? 'img' : null, 'aria-label': st.map((x) => x.t + ' ' + x.v).join('、') || null, data: { k: 'stats' } }, !frame && svg('path', { d: hexa(IN) }), !frame && svg('path.t', { d: hexa(IN + 5) }), svg('path.o', { d: hexa(OUT) }), st.length > 0 && st.map((_, i) => svg('path.b', { key: i, d: blade(i) })), [0, 1, 2, 3, 4, 5].map((i) => { const [x, y] = pt(i, OUT); return svg('circle.v', { key: 'c' + i, cx: x, cy: y, r: 2 }); })),
        st.map((x, i) => { const [a, b] = pt(i, OUT + (i % 3 ? 10 : 6)), s = i % 3 === 0 ? 0 : i < 3 ? 1 : -1; return h('p.rp-stat', { key: 's' + i, data: { k: 'stats' }, class: s < 0 ? 'l' : s ? 'r' : i ? 'c dn' : 'c', style: { left: a + 'px', top: b + 'px' } }, h('span', x.t), h('i', Math.round(v(i)))); }),
        h('div.rp-name', { key: 'nm' }, h('b.nm', { 'data-no-hans': '', data: { k: 'name' }, style: { fontSize: size + 'px' } }, p.name), title.length ? h('p', title.map((t, i) => h('span', { key: i, data: { k: i || !p.v('job') ? 'rank' : 'job' } }, t))) : p.text('line', 'p.ln')),
        h('div.rp-low', { key: 'lo', class: !works.length && 'no' }, skills, works.length > 0 && h('div.gear', { data: { k: 'works' } }, [0, 1, 2, 3].map((i) => h('span', { key: i, class: !works[i] && 'nil' }, h('i', works[i] ? (works[i].img ? p.shot(works[i].img, { r: 1 }) : icon(GEAR[i], 20)) : null), h('small', works[i]?.t || '')))), !works.length && h('p.sig', h('span', { 'data-no-hans': '' }, d ? d.t.join('.') : ''), id && p.raw('at', 'span', id))),
        p.pop(sk)
      ],
      inside: [title.length > 0 && p.has('line') && h('p.rp-say', { key: 'say', data: { k: 'line' } }, p.v('line')), secs(p, (b) => [h('i'), h('span', b.key === 'works' ? '裝備' : b.title), h('i')])]
    };
  }
};
