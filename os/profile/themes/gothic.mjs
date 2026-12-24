// 暗黑哥德：一本古書的扉頁。左邊是藏書票一樣的尖拱窗，照片關在裡面；書名首字放得很大，底下是羅馬數字的年份。
// 沒有照片的時候，窗子裡是一扇玫瑰窗的線稿。全部只用一種舊金色的細線，不發光。
import { h, css } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
import { dateOf, roman, secs, at, art, line } from '../theme-kit.mjs';
await css(import.meta.url, './gothic.css');

const VINE = 'M8 74C6 40 40 6 74 8M8 74c10-4 16-14 14-24-8 2-14 10-14 24zM74 8c-4 10-14 16-24 14 2-8 10-14 24-14zM22 50c-2-8 2-16 10-18M50 22c-8-2-16 2-18 10M32 32c-8 0-14-6-14-14 8 0 14 6 14 14zM18 18l-10-10';
const frame = () => art('.go-frame', '0 0 360 480', line('M14 92V388M20 92V388M346 92V388M340 92V388M92 14H268M92 20H268M92 466H268M92 460H268'), ...[['', 0, 0], ['scale(-1,1)', -360, 0], ['scale(1,-1)', 0, -480], ['scale(-1,-1)', -360, -480]].map(([t, x, y]) => line(VINE, { transform: t + ' translate(' + (x + 10) + ' ' + (y + 10) + ')' })));
const ARCH = 'M0 236V96C0 46 34 14 74 0C114 14 148 46 148 96V236Z';
const windowLine = (rose) => art('.go-win', '-8 -10 164 256', line('M-6 242V96C-6 42 30 8 74 -7C118 8 154 42 154 96V242Z'), line(ARCH), rose && [line('M74 0V236M0 96H148M37 236V130a18.5 26 0 0 1 37 0a18.5 26 0 0 1 37 0V236M0 130a18.5 26 0 0 1 37 0M111 130a18.5 26 0 0 1 37 0'), ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => line('M74 66c-9-8-9-22 0-31 9 9 9 23 0 31z', { transform: `rotate(${a} 74 66)` })), line('M74 28a38 38 0 1 0 .01 0zM74 58a8 8 0 1 0 .01 0z')]);
const rule = () => art('.go-rule', '0 0 200 14', line('M0 7H84M116 7H200M100 1l6 6-6 6-6-6zM88 7l4-3 4 3-4 3zM104 7l4-3 4 3-4 3z'));

export default {
  accent: '#B89B62', papers: ['#131114', '#131114'], fixed: true,
  base: () => [frame()],
  build(card, p) {
    const face = p.portrait(), d = dateOf(card), all = [...p.name], head = all[0], rest = all.slice(1).join(''), w = widthOf(p.name), id = at(p), tags = p.tags('tags', { max: 5, pop: true });
    const long = w > 5, size = long ? Math.max(17, Math.min(26, Math.round(300 / w))) : Math.min(40, Math.floor(110 / Math.max(1, widthOf(rest) + .08 * [...rest].length)));   // .08 是字距，要算進去才不會多出一行
    return {
      cover: [
        p.bg && h('div.go-bg', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })), frame(),
        h('div.go-plate', { key: 'pl', class: card.look?.frame && 'fr' }, face && h('div.ph', face), windowLine(!face)),
        h('div.go-title', { key: 'ti', class: long && 'long', data: { k: 'name' }, 'data-no-hans': '', 'aria-label': p.name }, h('b.cap', { 'aria-hidden': 'true' }, head), h('span.nm', { 'aria-hidden': 'true', style: { fontSize: size + 'px' } }, rest)),
        h('div.go-side', { key: 'sd' }, p.has('roman') && h('p.ro', { 'data-no-hans': '', data: { k: 'roman' }, style: { fontSize: fit(p.v('roman'), 118, 19, 12) + 'px' } }, p.v('roman')), id && p.raw('at', 'p.at', id)),
        h('div.go-low', { key: 'lo' }, rule(), p.text('line', 'p.ln'), tags, h('p.yr', { 'data-no-hans': '' }, d ? roman(d.y) + ' · ' + roman(d.m) + ' · ' + roman(d.d) : 'MMXXVI')),
        p.pop('tags')
      ],
      inside: [secs(p, (b, i) => [h('i', { 'data-no-hans': '' }, roman(i + 1)), h('span', b.title)]), h('p.go-end', { key: 'end' }, rule())]
    };
  }
};
