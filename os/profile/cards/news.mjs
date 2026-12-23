// 分類廣告：每個欄位是一則小廣告，粗細線隔開；中間最大的一則是本人，照片印成網點。
import { h } from '../../social/kit.mjs';
import { title, alt, line, inked, field } from './parts.mjs';
import { spaced } from './words.mjs';
export default {
  id: 'news', name: '分類廣告',
  sizes: [[540, 14], [540, 13.5], [580, 13], [620, 13], [660, 12.5], [720, 12]],
  inks: {
    grey: ['報紙灰', { p: '#E4E0D5', i: '#1B1917', s: '#4B4740' }],
    salmon: ['財經粉', { p: '#F5D5C0', i: '#2A1912', s: '#5F4335' }],
    yellow: ['黃頁', { p: '#F4D64E', i: '#1D1804', s: '#4D4210' }],
    green: ['晚報綠', { p: '#D6E2CC', i: '#17231A', s: '#42533F' }],
    blue: ['號外藍', { p: '#CEDCE8', i: '#122031', s: '#3C4F64' }],
    white: ['銅版白', { p: '#F7F5F0', i: '#B32418', s: '#7F2A20' }],
    night: ['夜刊', { p: '#1E2023', i: '#ECE7DA', s: '#B5B1A6' }]
  },
  draw: (k) => { const big = k.fields.length < 4; return [   // 欄位少：本人這一則登大版面
    h('div.pc-nw-head', h('span.pc-nw-m', '分類廣告'), h('span', k.y + ' 年 ' + +k.m + ' 月 ' + +k.d + ' 日')),
    h('div.pc-nw-body', { 'data-fit': '' },
      h('div.pc-nw-main', { class: big && 'big n' + [...k.purpose.seek].length },
        inked(k, 'pc-nw-photo', { mode: 'dots', dark: '--i', light: '--p', pitch: 2.4, mid: .56 }),
        h('div.pc-nw-lead', h('div.pc-nw-seek', [...k.purpose.seek].map((c) => h('i', c))), title(k, 'pc-nw-t', [big ? 104 : k.photo ? 42 : 58, 20, 3]), alt(k, 'pc-nw-alt'), line(k, 'pc-nw-line'))),
      h('div.pc-nw-ads', { class: big && 'end' }, k.fields.map((f) => field(f, 'pc-nw-ad', { meter: false })), k.code && h('div.pc-nw-ad.pc-nw-tel', { 'data-part': 'code' }, h('div.pc-l', '洽'), h('div.pc-v', spaced(k.code)))))];
  }
};
