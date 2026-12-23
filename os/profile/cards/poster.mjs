// 海報：照片印成兩色鋪滿，底下一整塊色面，名字大到壓在交界上。沒有照片就用一個大圓。
import { h } from '../../social/kit.mjs';
import { title, alt, line, inked, field } from './parts.mjs';
import { spaced } from './words.mjs';
export default {
  id: 'poster', name: '海報',
  sizes: [[600, 14.5], [600, 13.5], [640, 13.5], [680, 13], [720, 12.5], [780, 12]],
  inks: {
    ultra: ['群青橘', { p: '#1E2A78', i: '#FFF3E0', s: '#C9CFEE', a: '#FF7A3D', q: '#F6C9A8', d: '#1E2A78' }],
    tomato: ['番茄', { p: '#C5311C', i: '#FFF5E6', s: '#FFE6D8', a: '#1C0F0C', q: '#FFD9C2', d: '#7F180B' }],
    forest: ['森林', { p: '#17483A', i: '#F6F1DC', s: '#BFD5C6', a: '#F0B63A', q: '#E9E3BE', d: '#0F3329' }],
    mustard: ['芥末', { p: '#EBB52C', i: '#1E1705', s: '#4A390C', a: '#B3281B', q: '#FBE6A6', d: '#4A2F07' }],
    grape: ['葡萄', { p: '#4A2A6B', i: '#F8EDF6', s: '#D6C1E0', a: '#F29CB7', q: '#F3C9D6', d: '#33194F' }],
    sky: ['湖水', { p: '#8EC6D8', i: '#0E2530', s: '#234654', a: '#AE2318', q: '#E8F3F2', d: '#14475B' }],
    paper: ['黑白', { p: '#EFEDE7', i: '#121212', s: '#55534E', a: '#D2321E', q: '#EFEDE7', d: '#121212' }],
    ink: ['墨夜', { p: '#131416', i: '#F3F1EA', s: '#A9AAAC', a: '#F3F1EA', q: '#D8D6D0', d: '#131416' }]
  },
  draw: (k) => [
    k.photo ? inked(k, 'pc-po-photo', { mode: 'duo', dark: '--d', light: '--q', fade: .4, to: '--p' }) : h('div.pc-po-photo.no', h('i')),
    h('div.pc-po-block', { 'data-fit': '' }, title(k, 'pc-po-t' + (k.photo ? '' : ' no'), [112, 40, 2]), alt(k, 'pc-po-alt', [22, 13, 2]), line(k, 'pc-po-line'),
      h('div.pc-po-cols', k.fields.map((f) => field(f, '', { meter: false }))), h('div.pc-po-foot', h('span', k.kind + ' ' + k.y), k.code && h('span', { 'data-part': 'code' }, spaced(k.code))))]
};
