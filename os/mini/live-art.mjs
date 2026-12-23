// 還沒有直播時的小圖：一張桌子、一盞燈、畫到一半的紙。
import { h, svg } from '../social/kit.mjs';
export const still = () => h('div.lv-art', { key: 'art', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 260 170', 'data-so': '' },
  svg('path', { d: 'M14 142h232M40 142v20M220 142v20' }), svg('path', { d: 'M96 134l14-52 72 8-10 48z' }), svg('path', { d: 'M118 118c8-16 16-22 24-14s4 14 12 12 8-14 14-16', opacity: .7 }), svg('path', { d: 'M172 92l22-34 7 4-22 35-8 4z' }),
  svg('path', { d: 'M52 142c-2-26 2-44 10-58l-16-20 26-18 18 26c-10 2-18 6-28 12M46 64c-10-2-14-12-8-20M90 72c10 8 22 24 26 34', opacity: .9 }), svg('path', { d: 'M214 142v-18h20v18M218 124c-2-10 2-14 0-22M226 124c2-12-2-14 2-24M230 124c4-8 4-12 8-16', opacity: .7 }), svg('path', { d: 'M150 26a13 13 0 0 1 18 0M144 19a22 22 0 0 1 30 0M159 35h.1', opacity: .8 }), svg('path', { d: 'M204 30v8M200 34h8M116 40l3 3M119 40l-3 3', opacity: .6 })));
