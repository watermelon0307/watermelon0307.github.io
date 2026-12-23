// 展覽標籤：上了漆的牆、裱好的照片、旁邊一小塊說明牌。沒有照片的時候，字直接貼在牆上，像展場入口的那面牆。
import { h } from '../../social/kit.mjs';
import { title, alt, line, photo, value } from './parts.mjs';
import { spaced } from './words.mjs';
const run = (f) => h('p.pc-wa-f', { class: 'k-' + f.k, 'data-part': 'f:' + f.i, 'data-no-hans': '' }, h('span.pc-l', f.l), value(f, { meter: false }));
export default {
  id: 'wall', name: '展覽標籤',
  sizes: [[540, 14.5], [540, 13.5], [580, 13.5], [620, 13], [660, 12.5], [720, 12]],
  inks: {
    green: ['深綠', { p: '#2F4439', i: '#EEF0E6', s: '#BECABD', g: '#A9A08F', fr: '#1C1712', c: '#F7F5EF', ci: '#1E211F', cs: '#5C625D' }],
    oxblood: ['牛血紅', { p: '#6B2C2A', i: '#F6ECE2', s: '#DDBDB0', g: '#A79A87', fr: '#1E1512', c: '#F8F4EC', ci: '#241B19', cs: '#6A5A55' }],
    navy: ['普魯士藍', { p: '#273A52', i: '#EDF1F3', s: '#B6C4D0', g: '#9B9A93', fr: '#C9A45C', c: '#F6F6F2', ci: '#1C222A', cs: '#59626D' }],
    white: ['美術館白', { p: '#EAE8E2', i: '#232323', s: '#5E5C57', g: '#B9B2A5', fr: '#1B1A18', c: '#FFFFFF', ci: '#232323', cs: '#63605A' }],
    grey: ['鴿灰', { p: '#BFC1BE', i: '#1D201F', s: '#44494A', g: '#8F877A', fr: '#F4F2EC', c: '#FBFAF6', ci: '#1D201F', cs: '#585D5D' }],
    ochre: ['赭黃', { p: '#C39A58', i: '#2A1C08', s: '#4A3412', g: '#8A7A63', fr: '#241A0D', c: '#FAF5E9', ci: '#2A2011', cs: '#6B5B42' }],
    rose: ['灰粉', { p: '#D9B2A8', i: '#33191A', s: '#5E3B39', g: '#A3968B', fr: '#2B1B18', c: '#FBF6F1', ci: '#2B1D1C', cs: '#6C5653' }],
    black: ['炭黑', { p: '#232527', i: '#F0EEE8', s: '#A9ACAC', g: '#4B4844', fr: '#C8A968', c: '#F4F2EB', ci: '#1C1D1E', cs: '#5D5F60' }]
  },
  draw: (k) => [
    h('div.pc-wa-floor'),
    k.photo ? h('div.pc-wa-hang', { 'data-fit': '' },
      h('div.pc-wa-top', h('div.pc-wa-frame', photo(k, 'pc-wa-photo')), h('div.pc-wa-side', title(k, 'pc-wa-t', [46, 19, 3]), alt(k, 'pc-wa-alt'))),
      h('div.pc-wa-plate', line(k, 'pc-wa-line'), h('div.pc-wa-text', k.fields.map(run)), h('div.pc-wa-no', k.dot, k.code && h('span', { 'data-part': 'code' }, spaced(k.code)))))
      : h('div.pc-wa-intro', { 'data-fit': '' }, title(k, 'pc-wa-big', [76, 32, 2]), alt(k, 'pc-wa-alt'), line(k, 'pc-wa-line'), h('div.pc-wa-text', k.fields.map(run)), h('div.pc-wa-no', k.dot, k.code && h('span', { 'data-part': 'code' }, spaced(k.code))))]
};
