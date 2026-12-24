// 片尾名單：黑底，照片裁成寬銀幕，底下照著中線一左一右排，像電影結束之後慢慢往上走的那一段。
import { h } from '../../social/kit.mjs';
import { title, alt, line, photo, field, roman } from './parts.mjs';
import { spaced } from './words.mjs';
export default {
  id: 'credits', name: '片尾名單',
  sizes: [[560, 14.5], [560, 13.5], [600, 13.5], [640, 13], [680, 12.5], [740, 12]],
  inks: {
    black: ['黑幕', { p: '#0C0C0D', i: '#F2EFE8', s: '#A3A09A' }],
    navy: ['深夜場', { p: '#0E1729', i: '#EDF0F7', s: '#98A5BD' }],
    wine: ['酒紅', { p: '#2B0F15', i: '#F6E6DE', s: '#C39A98' }],
    forest: ['墨綠', { p: '#0F211B', i: '#E6EEE4', s: '#93AB9C' }],
    amber: ['字幕黃', { p: '#141210', i: '#F3CB5E', s: '#A8956A' }],
    plum: ['茄紫', { p: '#211628', i: '#F0E7F1', s: '#AD9AB6' }],
    slate: ['灰階', { p: '#3A3D40', i: '#F4F3F0', s: '#BEC1C2' }],
    white: ['白幕', { p: '#F2F0EA', i: '#161616', s: '#66635D' }]
  },
  draw: (k) => [
    photo(k, 'pc-cr-photo'),
    h('div.pc-cr-body', { 'data-fit': '', class: (!k.photo || k.fields.length < 4) && 'mid' },
      h('div.pc-cr-head', title(k, 'pc-cr-t', [k.photo ? 30 : 46, 18, 2]), alt(k, 'pc-cr-alt')),
      line(k, 'pc-cr-line'),
      h('div.pc-cr-list', k.fields.map((f) => field(f, '', { sep: '', meter: false })))),
    h('div.pc-cr-foot', h('span', roman(+k.y)), k.code && h('span', { 'data-part': 'code' }, spaced(k.code)))]
};
