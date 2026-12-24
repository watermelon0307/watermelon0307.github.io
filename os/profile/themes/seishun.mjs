// 日系青春：校園雜誌的內頁。上面一條天空（自己的背景圖也放這裡），照片斜斜貼在上面，名字直排；
// 底下留一大片白，一句話是編輯用鉛筆寫的批註，箭頭指回照片。沒有照片就只有天空、電線和一架很小的飛機。
import { h, css, time } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
import { dateOf, secs, at, art, line } from '../theme-kit.mjs';
await css(import.meta.url, './seishun.css');

const MON = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const sky = () => art('.se-sky', '0 0 360 206', line('M0 176C40 150 66 168 92 150S150 128 178 146 232 122 262 138 322 116 360 132V206H0Z', { class: 'c2' }), line('M0 206V190C30 178 48 190 72 180S120 166 146 178 190 170 214 178 270 160 296 172 340 168 360 164V206Z', { class: 'c1' }), line('M0 40C110 62 240 58 360 26M0 52C120 76 250 68 360 38'), line('M214 24l70-15M286 6.5l9 2-6 5z', { class: 'j' }));
const pen = (d, box, sel) => art('.se-pen' + sel, box, line(d));

export default {
  accent: '#4F8FB8', papers: ['#FDFDFB', '#1F242B'], fixed: true,
  base: () => [h('div.se-top', { key: 'top' }, sky()), h('i.se-fold', { key: 'fold' })],
  build(card, p) {
    const face = p.portrait(), d = dateOf(card), w = widthOf(p.name), two = w > 7, size = two ? fit(p.name, 400, 34, 20) : Math.max(30, Math.min(62, Math.floor(266 / (w + .06 * [...p.name].length)))), id = at(p), tags = p.tags('tags', { max: 5, pop: true }), framed = card.look?.frame;
    return {
      cover: [
        h('div.se-top', { key: 'top', style: { '--dim': p.dim } }, p.bg ? p.shot(p.bg, { key: 'b' + p.bg }) : sky()), h('i.se-fold', { key: 'fold' }),
        face && h('div.se-photo', { key: 'ph', class: framed && 'fr' }, h('i.tp'), face),
        h('div.se-name', { key: 'nm', class: two && 'two' }, h('b.nm', { 'data-no-hans': '', data: { k: 'name' }, style: { fontSize: size + 'px' } }, p.name), p.raw('roman', 'span.ro')),
        h('div.se-memo', { key: 'memo', class: [!face && 'solo', face && tags && 'has'] }, p.has('line') && [face && pen('M46 58C20 54 8 34 14 8M6 17l8-10 9 8', '0 0 52 64', '.up'), p.text('line', 'p.ln'), pen('M2 6C30 2 62 3 92 5S132 4 150 3', '0 0 152 9', '.ul')]),
        tags && h('div.se-tags', { key: 'tg' }, tags),
        h('p.se-folio', { key: 'fo' }, h('b', { 'data-no-hans': '' }, d ? d.t[1] + d.t[2] : '01'), h('span', d ? MON[d.m - 1] + '月號' : '創刊號'), id && p.raw('at', 'span.at', id)),
        p.pop('tags')
      ],
      inside: [secs(p, (b, i) => [h('i', { 'data-no-hans': '' }, String(i + 1).padStart(2, '0')), h('span', b.title)]), h('p.se-end', { key: 'end' }, h('span', { 'data-no-hans': '' }, p.name), card.at && h('time', time.fullDate(card.at)))]
    };
  }
};
