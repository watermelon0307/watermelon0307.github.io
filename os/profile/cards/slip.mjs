// 借書證：橫線紙、左邊兩條紅線、貼上去的證件照、蓋一個日期章。進度直接畫在橫線上。
import { h } from '../../social/kit.mjs';
import { title, alt, line, photo, field, stamp } from './parts.mjs';
import { spaced } from './words.mjs';
export default {
  id: 'slip', name: '借書證',
  sizes: [[480, 15.5], [480, 14.5], [520, 14], [560, 13.5], [600, 13], [640, 12.5], [700, 12]],
  tune: (f) => ({ lh: Math.round(f * 1.86) }),   // 行高一定是整數，每一條橫線才一樣粗
  inks: {
    manila: ['牛皮', { p: '#EADFC6', i: '#33291D', s: '#6B593F', a: '#A8392B', r: '#CDBB97' }],
    green: ['淺綠', { p: '#DCE5D5', i: '#22302A', s: '#4A5E53', a: '#A33B2E', r: '#B4C6B2' }],
    blue: ['灰藍', { p: '#DAE2EA', i: '#1F2A3A', s: '#475970', a: '#A83A3A', r: '#B3C2D2' }],
    pink: ['櫻紙', { p: '#F1DEDA', i: '#3A2226', s: '#744B51', a: '#A02D45', r: '#DBBDB9' }],
    cream: ['米白', { p: '#F5F0E4', i: '#2B2822', s: '#665E4E', a: '#2F5D8A', r: '#DAD0B9' }],
    yellow: ['便條黃', { p: '#F3E3A4', i: '#33290F', s: '#67551F', a: '#A33A1E', r: '#DCC67C' }],
    navy: ['夜讀', { p: '#27344B', i: '#F0E8D4', s: '#B9C1CF', a: '#F0A08C', r: '#43536F' }],
    pine: ['松綠', { p: '#2B4238', i: '#EFEBDA', s: '#B8C8BA', a: '#F0B36A', r: '#46604F' }]
  },
  draw: (k) => [
    h('div.pc-sl-top', h('span.pc-sl-h', '借閱證'), k.photo && stamp(k, 66, -8)),
    h('div.pc-sl-page', { 'data-fit': '' }, h('div.pc-sl-rows',
      k.photo ? photo(k, 'pc-sl-photo') : h('div.pc-sl-mark', stamp(k, 88, -11)),
      h('div.pc-sl-row.pc-sl-name', h('div.pc-l', '姓名'), h('div.pc-v', title(k, 'pc-sl-t', [40, 20, 3]), alt(k, 'pc-sl-alt'))),
      k.line && h('div.pc-sl-row', h('div.pc-l', '自述'), line(k, 'pc-v')),
      k.fields.map((f) => field(f, 'pc-sl-row'))), h('div.pc-sl-rest')),
    h('div.pc-sl-foot', h('span', k.kind), h('span', { 'data-part': 'code' }, spaced(k.code)))]
};
