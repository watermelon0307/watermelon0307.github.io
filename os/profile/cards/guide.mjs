// 圖鑑條目：照片像標本，旁邊拉線編號，下面照號碼說明。沒有照片就拿名字的第一個字當標本。
import { h, svg } from '../../social/kit.mjs';
import { title, alt, line, inked, field, big } from './parts.mjs';
import { spaced } from './words.mjs';
// 標本（寬 150 高 190）上的點 → 往左或往右拉出來的號碼位置
const PINS = [[34, 30, -52, 18], [118, 52, 58, 34], [26, 92, -58, 88], [126, 108, 52, 104], [40, 152, -50, 156], [104, 164, 62, 168]];
export default {
  id: 'guide', name: '圖鑑條目',
  sizes: [[540, 14.5], [540, 13.5], [580, 13.5], [620, 13], [660, 12.5], [720, 12]],
  inks: {
    blue: ['藍曬', { p: '#1F4470', i: '#F1F3EC', s: '#BCD0E2', a: '#F1F3EC', l: '#5F83AB', q: '#F1F3EC', d: '#163356' }],
    sepia: ['紙白', { p: '#F6F1E3', i: '#2F261A', s: '#6D5D46', a: '#9A4A22', l: '#B4A282', q: '#F6F1E3', d: '#3B2A1B' }],
    green: ['淡綠', { p: '#E3EBDC', i: '#1E2C22', s: '#4C6250', a: '#2D6A3E', l: '#9DB59A', q: '#EDF3E6', d: '#1C3525' }],
    grey: ['灰紙', { p: '#DEDDD8', i: '#212223', s: '#5A5B5A', a: '#A03A24', l: '#A6A49C', q: '#EDECE7', d: '#25272A' }],
    rose: ['褪紅', { p: '#F2DFD8', i: '#331C1B', s: '#77504C', a: '#9C2F35', l: '#CBA49B', q: '#FAEDE7', d: '#4A1D22' }],
    sky: ['水色', { p: '#DCE7EC', i: '#17262F', s: '#48606D', a: '#1F5C86', l: '#9DB7C3', q: '#EAF2F5', d: '#17394E' }],
    board: ['黑板', { p: '#22312B', i: '#EFF1E8', s: '#B2C2B6', a: '#F0D27A', l: '#5B7065', q: '#E6EBDD', d: '#1A2721' }]
  },
  draw: (k) => { const n = Math.min(6, k.fields.length); return [
    h('div.pc-gu-fig', { class: k.fields.length < 4 && 'big' }, h('div.pc-gu-in', h('div.pc-gu-spec', { class: !k.photo && 'no' }, inked(k, 'pc-gu-photo', { mode: 'duo', dark: '--d', light: '--q' }) || h('div.pc-gu-glyph', { 'aria-hidden': 'true', 'data-no-hans': '' }, h('span', big(k.name)))),
      svg('svg.pc-gu-pins', { viewBox: '0 0 360 230', 'data-so': '', 'aria-hidden': 'true' }, PINS.slice(0, n).map(([x, y, dx, ny], i) => [svg('path', { d: `M${105 + x} ${22 + y}L${dx < 0 ? 105 + dx + 20 : 255 + dx - 20} ${22 + ny}h${dx < 0 ? -12 : 12}`, fill: 'none', stroke: 'currentColor', 'stroke-width': .8 }), svg('circle', { cx: 105 + x, cy: 22 + y, r: 2.4, fill: 'currentColor' }), svg('text', { x: dx < 0 ? 105 + dx + 1 : 255 + dx - 1, y: 22 + ny + 5, 'text-anchor': dx < 0 ? 'end' : 'start', 'font-size': 15, fill: 'currentColor' }, String(i + 1))])))),
    h('div.pc-gu-body', { 'data-fit': '' }, h('div.pc-gu-cap', title(k, 'pc-gu-t', [30, 18, 2]), alt(k, 'pc-gu-alt'), line(k, 'pc-gu-line')), h('div.pc-gu-list', k.fields.map((f, i) => h('div.pc-gu-i', h('span.pc-gu-n', String(i + 1)), field(f, '', { meter: false }))))),
    h('div.pc-gu-foot', h('span', '採集於 ' + k.dot), h('span', { 'data-part': 'code' }, spaced(k.code)))];
  }
};
