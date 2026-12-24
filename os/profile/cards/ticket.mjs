// 票根：整張上色的紙，只印一種深色墨；短的欄位排成一格一格，撕線下面是存根和真的掃得出來的條碼。
import { h } from '../../social/kit.mjs';
import { title, alt, line, inked, field, brief, pack, bars } from './parts.mjs';
import { spaced } from './words.mjs';
const span = (f) => (brief(f, 6) ? 1 : f.k === 'when' || brief(f, 12) ? 2 : 3);
export default {
  id: 'ticket', name: '票根',
  sizes: [[560, 15.5], [560, 14.5], [600, 14], [640, 13.5], [680, 13], [720, 12.5], [760, 12]],
  inks: {
    red: ['朱紅', { p: '#E4573A', i: '#24100B', s: '#24100B' }],
    yellow: ['芥黃', { p: '#EDB93F', i: '#2A1C06', s: '#2A1C06' }],
    mint: ['薄荷', { p: '#A5D3BF', i: '#0F2E27', s: '#0F2E27' }],
    pink: ['桃粉', { p: '#F3AFB9', i: '#3B0E1C', s: '#3B0E1C' }],
    sky: ['天青', { p: '#9CC4DE', i: '#0E2438', s: '#0E2438' }],
    grey: ['水泥', { p: '#C8CAC5', i: '#1B1D1C', s: '#1B1D1C' }],
    cobalt: ['鈷藍', { p: '#2746B0', i: '#F5EFDF', s: '#F5EFDF' }],
    black: ['墨黑', { p: '#1B1C1E', i: '#F0E6CF', s: '#F0E6CF' }]
  },
  draw: (k) => [
    h('div.pc-tk-main', { 'data-fit': '' },
      h('div.pc-tk-top', h('span', k.kind), h('span', k.dot)),
      title(k, 'pc-tk-t', [k.photo ? 66 : k.fields.length < 4 ? 156 : 92, 34, 2]), alt(k, 'pc-tk-alt', [26, 14, 2]),
      inked(k, 'pc-tk-photo', { mode: 'duo', dark: '--i', light: '--p', mid: .5 }),
      line(k, 'pc-tk-line'),
      h('div.pc-tk-grid', { class: k.fields.length > 8 && 'many' }, pack(k.fields, span).map((r) => h('div.pc-tk-r', { class: r.length === 1 && 'one' }, r.map((f) => field(f, 'w' + span(f))))))),
    h('div.pc-tk-stub', { 'data-part': 'code' },
      h('div.pc-tk-d', h('b', k.m), h('i'), h('b', k.d)),
      k.code ? h('div.pc-tk-c', bars(k.code, 'pc-tk-bars'), h('span', spaced(k.code))) : h('div.pc-tk-c', h('span', k.kind)))]
};
