// 興趣星圖：一張深藍的星盤。每一項興趣是一顆星，數值越高離中心越遠、越亮，連起來就是自己的星座；中心是頭像。
// 興趣屬性不到三項時不硬畫圖，只留星盤，讓頭像大一點。
import { h, css } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
import { starChart, place } from '../radar-art.mjs';
import { secs, at } from '../theme-kit.mjs';
await css(import.meta.url, './radar.css');

const CX = 180, CY = 182, R = 102;
export default {
  accent: '#A9C3E8', papers: ['#0F1729', '#0F1729'], fixed: true,
  base: () => [h('div.rd-rim', { key: 'rim' })],
  build(card, p) {
    const l = p.list('bars').slice(0, 8), n = l.length >= 3 ? l.length : 0, face = p.portrait(), size = fit(p.name, 304, 40, 20), id = at(p), tags = p.tags('tags', { max: 5, pop: true });
    const lab = (x, i) => { const [a, b] = place(i, n, R + 17), side = Math.abs(a) < 12 ? 0 : Math.sign(a), room = side ? Math.max(40, CX - 18 - Math.abs(a)) : 120, lines = widthOf(x.t) * 12.5 > room ? 2 : 1; return h('p.rd-lab', { key: i, class: side < 0 && 'l', style: { left: (side < 0 ? CX + a - room : side ? CX + a : CX - 60) + 'px', top: CY + b - (side ? 8 + lines * 9 : b < 0 ? 19 : 1) + 'px', width: room + 'px', textAlign: side ? (side < 0 ? 'right' : 'left') : 'center' } }, h('span', x.t), side ? h('i', Math.round(+x.v || 0)) : h('i.in', Math.round(+x.v || 0))); };
    return {
      cover: [
        p.bg && h('div.rd-bg', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })), this.base(),
        h('div.rd-map', { key: 'map', data: { k: 'bars' }, style: { left: CX - R - 12 + 'px', top: CY - R - 12 + 'px', width: (R + 12) * 2 + 'px', height: (R + 12) * 2 + 'px' } }, starChart(n ? l : [], { r: R, seed: card.id, hole: n ? 28 : 0 })),
        h('div.rd-sun', { key: 'sun', class: [!n && 'big', card.look?.frame && 'fr'], style: { left: CX + 'px', top: CY + 'px' } }, face || h('span.none', { 'aria-hidden': 'true', 'data-no-hans': '' }, [...p.name][0])),
        n > 0 && h('div', { key: 'lab', data: { k: 'bars' } }, l.map(lab)),
        h('div.rd-low', { key: 'lo' }, h('div.t', h('b.nm', { 'data-no-hans': '', data: { k: 'name' }, style: { fontSize: size + 'px' } }, p.name), widthOf(p.name) * size < 180 && p.raw('roman', 'span.ro')), p.text('line', 'p.ln'), h('div.b', tags, id && p.raw('at', 'span.at', id))),
        p.pop('tags')
      ],
      inside: [secs(p, (b) => [h('span', b.title), h('i')])]
    };
  }
};
