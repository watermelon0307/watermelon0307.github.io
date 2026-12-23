// 地雷系：一張點滴標籤。照片裝在點滴袋裡，管子一路垂到卡片底下；左邊是字很小、填得很滿的處方箋。
// 沒有照片的時候，袋子裡是半滿的粉色藥水。蕾絲只用細線畫，蝴蝶結只有一個，綁在袋子的吊環上。
import { h, css } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
import { dateOf, digits, secs, at, art, line } from '../theme-kit.mjs';
await css(import.meta.url, './jirai.css');

const lace = () => { let a = '', b = '', c = ''; for (let x = -12; x < 372; x += 24) { a += `M${x} 15a12 11 0 0 0 24 0`; b += `M${x + 5} 15a7 6.5 0 0 0 14 0`; c += `M${x + 12} 19.6v0M${x + 24} 11v0`; } return art('.ji-lace', '0 0 360 30', line('M0 7H360M0 15H360'), line(a), line(b), line(c, { class: 'dot' })); };
const bow = () => art('.ji-bow', '0 0 64 48', line('M32 18C24 6 8 4 5 9c-3 6-2 14 1 18 4 4 18 0 26-9zM32 18c8-12 24-14 27-9 3 6 2 14-1 18-4 4-18 0-26-9z', { class: 'f' }), line('M29 22c-3 9-8 16-15 22l1-7-7 1c8-5 13-10 17-17zM35 22c3 9 8 16 15 22l-1-7 7 1c-8-5-13-10-17-17z', { class: 'f' }), line('M27.5 14.5h9v8h-9z', { class: 'f k' }), line('M12 13c4 0 9 2 13 4M12 20c5 0 9-1 13-2M52 13c-4 0-9 2-13 4M52 20c-5 0-9-1-13-2'));
const BAG = 'M10 18Q10 6 22 6H50Q54 6 54 2H78Q78 6 82 6H110Q122 6 122 18V150Q122 170 104 180Q80 190 76 200H56Q52 190 28 180Q10 170 10 150Z';
const bag = (full) => art('.ji-bag', '0 0 132 214', !full && line('M12 92C34 80 50 102 72 92S108 82 120 90V150Q120 169 103 178.5Q79 188 75 199H57Q53 188 29 178.5Q12 169 12 150Z', { class: 'liq' }), line(BAG), line('M56 200v9h20v-9M61 209v5M71 209v5'), line([34, 56, 78, 100, 122, 144].map((y, i) => `M122 ${y}h${i % 2 ? -9 : -15}`).join(''), { class: 'tick' }));
const tube = () => art('.ji-tube', '0 0 360 200', line('M264 0v26M256 26h16v7q0 5-3 8v12q0 6-5 6t-5-6V41q-3-3-3-8zM264 38v4'), line('M264 59V84C264 128 316 120 316 160V200'));
const DOSE = [['體質', 'mbti'], ['時段', 'hours'], ['狀態', 'status'], ['回覆', 'pace'], ['語音', 'voice'], ['稱呼', 'call']];

export default {
  accent: '#D27493', papers: ['#FCF4F6', '#1D171A'], fixed: true,
  base: () => [h('div.ji-frame', { key: 'fr' }), lace()],
  build(card, p) {
    const face = p.portrait(), d = dateOf(card), size = fit(p.name, widthOf(p.name) > 5 ? 290 : 146, 46, 19), id = at(p), tags = p.tags('tags', { max: 6, pop: true });
    const rows = DOSE.filter(([, k]) => p.has(k)).slice(0, tags ? 1 : 3);
    return {
      cover: [
        ...this.base(), tube(), h('div.ji-iv', { key: 'iv' }, face && h('div.ph', { class: card.look?.frame && 'fr' }, face), bag(!!face), bow()), p.bg && h('div.ji-bg', { key: 'bg' }, p.shot(p.bg, { key: 'b' + p.bg })),
        h('p.ji-no', { key: 'no' }, h('b', '處方箋'), h('span', { 'data-no-hans': '' }, 'No.' + digits(card.id, 6))),
        h('div.ji-to', { key: 'to', class: widthOf(p.name) <= 5 && 'one' }, h('b.nm', { 'data-no-hans': '', data: { k: 'name' }, style: { fontSize: size + 'px' } }, p.name), h('i', '樣'), p.raw('roman', 'span.ro')),
        h('div.ji-form', { key: 'form' },
          p.has('line') && h('div.r', h('small', '用法'), p.text('line', 'p.ln')), tags && h('div.r', h('small', '成分'), tags),
          rows.map(([t, k]) => h('div.r', { key: k }, h('small', t), h('p', { data: { k }, 'data-no-hans': k === 'mbti' ? '' : null }, p.v(k)))), !p.has('line') && !tags && !rows.length && h('div.r', h('small', '用法'), h('p', '慢慢認識')),
          h('div.r.end', h('small', '開立'), h('p', { 'data-no-hans': '' }, d ? d.t.join('.') : '—'), id && p.raw('at', 'p.at', id))),
        p.pop('tags')
      ],
      inside: [secs(p, (b) => [h('i', { 'aria-hidden': 'true' }), h('span', b.title)]), h('p.ji-end', { key: 'end' }, h('span', '請依個人體質斟酌相處'), h('b', { 'data-no-hans': '' }, 'No.' + digits(card.id, 6)))]
    };
  }
};
