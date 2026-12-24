// 唱片側標：左邊一條側標直排名字，右邊是封面，下面把欄位排成曲目。
import { h } from '../../social/kit.mjs';
import { tallTitle, tate, alt, line, photo, field, bars, big } from './parts.mjs';
import { spaced } from './words.mjs';
export default {
  id: 'obi', name: '唱片側標',
  sizes: [[540, 14.5], [540, 13.5], [580, 13.5], [620, 13], [660, 12.5], [720, 12]],
  inks: {
    red: ['紅白', { p: '#F6F4EE', i: '#1C1A19', s: '#66605A', a: '#D2321E', ai: '#FFF8EC', b: '#D2321E' }],
    yellow: ['黃黑', { p: '#F3F1EA', i: '#1A1A18', s: '#605E58', a: '#F2C71B', ai: '#1D1903', b: '#1A1A18' }],
    teal: ['青', { p: '#EDF1EE', i: '#12282A', s: '#4D6263', a: '#0E6E73', ai: '#F2F7EF', b: '#0E6E73' }],
    pink: ['桃紅', { p: '#F7EEEC', i: '#2B1620', s: '#745561', a: '#E0547C', ai: '#260812', b: '#E0547C' }],
    green: ['草綠', { p: '#F2F1E3', i: '#1D2412', s: '#5A6149', a: '#5C8A2E', ai: '#0E1605', b: '#5C8A2E' }],
    silver: ['銀灰', { p: '#E6E8EA', i: '#17191C', s: '#565B62', a: '#24439C', ai: '#F1F4FA', b: '#24439C' }],
    night: ['夜曲', { p: '#17191F', i: '#EDEBE4', s: '#A3A6AE', a: '#C9A15A', ai: '#1B1408', b: '#2A2E39', g: '#C9A15A' }]
  },
  draw: (k, c = big(k.alt || k.name)) => [
    h('div.pc-ob-strip', h('div.pc-ob-s1.pc-tall', { 'aria-label': k.kind }, tate(k.kind)), tallTitle(k, 'pc-ob-t', [58, 18, 1]), h('div.pc-ob-s2', k.dot)),
    h('div.pc-ob-main', k.photo ? photo(k, 'pc-ob-photo') : h('div.pc-ob-photo.no', { 'data-no-hans': '' }, h('span.pc-ob-gl', { class: c > '\u2e80' && 'cj', 'aria-hidden': 'true' }, c)),
      h('div.pc-ob-body', { 'data-fit': '' }, alt(k, 'pc-ob-alt', [25, 13, 2]), line(k, 'pc-ob-line'), h('div.pc-ob-list', k.fields.map((f, i) => h('div.pc-ob-i', h('span.pc-ob-n', String(i + 1).padStart(2, '0')), field(f, '', { meter: false })))), k.code && h('div.pc-ob-foot', { 'data-part': 'code' }, bars(k.code, 'pc-ob-bars'), h('span', spaced(k.code)))))]
};
