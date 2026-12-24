// 雜誌內頁：照片出血到邊，名字直排在旁邊，底下兩欄小字。沒有照片的時候，名字的第一個字放到比頁面還大。
import { h } from '../../social/kit.mjs';
import { tallTitle, alt, line, photo, field, big } from './parts.mjs';
import { spaced } from './words.mjs';
export default {
  id: 'mag', name: '雜誌內頁',
  sizes: [[560, 14.5], [560, 13.5], [600, 13.5], [640, 13], [680, 12.5], [740, 12]],
  inks: {
    white: ['紙白', { p: '#FBFAF6', i: '#17160F', s: '#6A675E', a: '#B8301F' }],
    grey: ['新聞灰', { p: '#E5E4DF', i: '#191A1B', s: '#5D5F60', a: '#1F3F8F' }],
    blush: ['脂粉', { p: '#F5E2DC', i: '#2B1517', s: '#7A5251', a: '#8D2338' }],
    mint: ['水綠', { p: '#DDE9E1', i: '#14251F', s: '#4F655B', a: '#1C6A50' }],
    lemon: ['檸檬', { p: '#F4E65F', i: '#1C1A08', s: '#5D5715', a: '#1C1A08' }],
    sky: ['晴空', { p: '#DCE6F1', i: '#121D2E', s: '#4D5E75', a: '#1F4BA3' }],
    clay: ['磚紅', { p: '#AE4129', i: '#FFF6EA', s: '#FFE6D4', a: '#FFE6D4' }],
    black: ['夜刊', { p: '#161616', i: '#F3F0E8', s: '#A8A59C', a: '#E4C16B' }]
  },
  draw: (k) => { const tall = [...k.alt].length < 14; return [
    h('div.pc-mg-top', photo(k, 'pc-mg-photo') || h('div.pc-mg-clip', { 'aria-hidden': 'true' }, h('span.pc-mg-glyph', { 'data-no-hans': '' }, big(k.name))),
      h('div.pc-mg-side', tallTitle(k, 'pc-mg-t', [54, 24, 2]), tall && alt(k, 'pc-mg-alt'))),
    h('div.pc-mg-body', { 'data-fit': '' }, !tall && alt(k, 'pc-mg-by'), line(k, 'pc-mg-line'), h('div.pc-mg-cols', { class: k.fields.length < 3 && 'one' }, k.fields.map((f) => field(f)))),
    h('div.pc-mg-foot', h('span', k.kind), h('span', { 'data-part': 'code' }, spaced(k.code)), h('span', k.dot))];
  }
};
