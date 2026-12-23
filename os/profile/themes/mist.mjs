// 霧頁：一本薄薄的文庫本。封面是直排的名字、一小張口繪、底下一條書腰；裡面是照著段落排的內頁，最後一行奧付。
// 沒有照片的時候，口繪的位置換成一輪淡淡的月亮。
import { h, svg, css, time } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
await css(import.meta.url, './mist.css');

const moon = () => svg('svg.mi-moon', { viewBox: '0 0 160 208', 'data-so': '', 'aria-hidden': 'true' }, svg('circle', { cx: 78, cy: 92, r: 62 }), svg('path', { d: 'M0 112H128M22 126H160M4 140H104M44 154H146' }));

/** 直排的名字：八個字以內一行，再長就分成兩行，永遠停在書腰上面 */
const nameSize = (t) => (widthOf(t) <= 8 ? fit(t, 238, 64, 28) : fit(t, 440, 32, 20));

export default {
  accent: '#6B7FA3', papers: ['#F6F4EE', '#25262C'],
  build(card, p) {
    const face = p.portrait(), line = p.text('line', 'p.ln'), tags = p.tags('tags', { max: 6 }), at = p.v('at');
    return {
      cover: [
        p.bg && h('div.mi-bg', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })),
        !p.bg && !face && h('div.mi-art', { key: 'moon' }, moon()), face && h('div.mi-art', { key: 'face' }, face),
        h('div.mi-head', { key: 'head' }, h('b.nm', { 'data-no-hans': '', data: { k: 'name' }, style: { fontSize: nameSize(p.name) + 'px' } }, p.name), p.raw('roman', 'span.ro')),
        h('div.mi-obi', { key: 'obi', class: [!line && !tags && 'thin', widthOf(p.v('line')) > 14 && 'long'] }, h('i.mi-seal', { 'aria-hidden': 'true', 'data-no-hans': '' }, [...p.name][0]), line, tags, at && p.raw('at', 'p.at', /^[@＠]/.test(at) ? at : '@' + at))
      ],
      inside: [
        p.blocks().map((b) => h('section.pc-b', { key: b.key, data: { b: b.key } }, b.title && h('h3', b.title), b.body)),
        card.at && h('p.mi-end', { key: 'end' }, h('span', { 'data-no-hans': '' }, p.name), h('time', time.fullDate(card.at)))
      ]
    };
  }
};
