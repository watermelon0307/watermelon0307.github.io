// 活字版名片：厚棉紙、一種墨、大片留白。名字的第一個字不上墨，只壓出凹痕；紙邊染一道顏色。
import { h } from '../../social/kit.mjs';
import { title, alt, line, photo, field, big } from './parts.mjs';
import { spaced } from './words.mjs';
export default {
  id: 'press', name: '活字版名片',
  sizes: [[480, 13.5], [480, 13], [520, 13], [560, 12.5], [620, 12], [680, 12]],
  inks: {
    cotton: ['棉白', { p: '#F5F2EA', i: '#1F2428', s: '#5F6365', a: '#C8452D', hi: '#FFFFFF', lo: '#D9D4C7' }],
    dove: ['鴿灰', { p: '#DEDFDB', i: '#1F3A33', s: '#4C625B', a: '#1F6A55', hi: '#F3F4F0', lo: '#BEC0BB' }],
    blush: ['淡粉', { p: '#F3E0DB', i: '#5A1A2A', s: '#855058', a: '#B0274A', hi: '#FFF3EF', lo: '#DBBFB9' }],
    kraft: ['牛皮', { p: '#D2B48C', i: '#241A10', s: '#4E3B24', a: '#241A10', hi: '#E5CDAA', lo: '#B39468' }],
    butter: ['奶油', { p: '#F5E9BE', i: '#27305C', s: '#565B78', a: '#27305C', hi: '#FFF8DC', lo: '#DDCD97' }],
    mint: ['薄荷', { p: '#D5E5DB', i: '#163F37', s: '#456860', a: '#D7663F', hi: '#ECF6EF', lo: '#B4CBBE' }],
    navy: ['墨藍', { p: '#26334A', i: '#EDE6D3', s: '#B7BECB', a: '#D9A441', hi: '#3A4A66', lo: '#172133' }],
    black: ['墨黑', { p: '#212223', i: '#EAE4D6', s: '#ABA79C', a: '#C8452D', hi: '#38393B', lo: '#0F1011' }]
  },
  draw: (k) => [
    h('div.pc-pr-card', { 'data-fit': '' },
      h('div.pc-pr-top', h('div.pc-pr-clip', { class: k.photo && 'ph', 'aria-hidden': 'true', 'data-audit': 'off', 'data-no-hans': '' }, h('span.pc-pr-blind', big(k.name))), h('div.pc-pr-who', title(k, 'pc-pr-t', [30, 17, 2]), alt(k, 'pc-pr-alt')), photo(k, 'pc-pr-photo')),
      h('div.pc-pr-low', line(k, 'pc-pr-line'), h('div.pc-pr-list', k.fields.map((f) => field(f, '', { meter: false }))), h('div.pc-pr-foot', h('span', k.kind), k.code && h('span', { 'data-part': 'code' }, spaced(k.code))))),
    h('i.pc-pr-edge')]
};
