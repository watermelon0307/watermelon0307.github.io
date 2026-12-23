// 坑單封面的「東西」：每一種坑單在書架上是一件不同的物件（單行本、卡帶、唱片、城堡屏風、明信片…），不是同一張卡換顏色。
//   thing('music', { tone: 3, n: 24, img: 編號, size: 96 }) → 節點；n 印在物件上，就是那份坑單的數量
//   spine(item, { h })   一部作品的書背（書架用）；face(item, { ratio })  一部作品的封面：有圖用圖，沒有就用字排一張
import { h, svg, pic } from '../social/kit.mjs';
import { den } from './store.mjs';
import { catTone, catName } from './kinds.mjs';

// 物件的顏色是內容，不跟主題換；深淺從同一個色調出來
export const TONES = [['#8AA6C6', '霧藍'], ['#CDB079', '麥黃'], ['#8FB19C', '苔綠'], ['#CB98A6', '煙粉'], ['#A299C9', '藤紫'], ['#CC9780', '陶土'], ['#79ABB0', '湖水'], ['#98A2B0', '石灰']];
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const DEF = { anime: 0, manga: 1, game: 2, music: 3, movie: 7, series: 5, seiyuu: 4, vocaloid: 6, vtuber: 3, novel: 5, trpg: 4, stage: 3, artist: 1, doujin: 6, oshi: 3, cosplay: 4, goods: 5, event: 2, cafe: 1, place: 0, custom: 7 };
export const toneOf = (list) => (TONES[list.cover?.tone] ? list.cover.tone : DEF[list.kind] ?? 7);

const r = (x, y, w, hh, rx, fill, o) => svg('rect', { x, y, width: w, height: hh, rx, fill, ...o }), c = (cx, cy, rad, fill, o) => svg('circle', { cx, cy, r: rad, fill, ...o }), p = (d, fill, o) => svg('path', { d, fill: fill || 'none', ...o });
const ln = (d, color, w = 1.4, o) => p(d, 'none', { stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o });
// 每件東西畫在 120×120，底邊是 y=112（站在層板上）。a 主色、b 暗、l 亮、w 紙、k 墨；num(x, y, 字級, 顏色) 印數字
const DRAW = {
  anime: ({ a, b, l, w, k, num }) => [c(80, 66, 34, '#DDE3EA'), c(80, 66, 33, 'none', { stroke: '#fff', 'stroke-width': 1.5, opacity: .8 }), c(80, 66, 10, l), c(80, 66, 4, '#fff'), r(20, 20, 62, 92, 4, a), r(20, 20, 8, 92, 3, b), r(34, 30, 42, 52, 2, w), num(55, 64, 24, k), ln('M34 92h42M34 99h26', l, 2)],
  manga: ({ a, b, l, w, k, num }) => [r(84, 22, 8, 88, 1, '#EFEADF'), ln('M86.5 24v84M89 24v84', '#D8D1C2', .8), r(28, 20, 60, 92, 3, a), r(28, 20, 7, 92, 2, b), c(61, 50, 17, l), ln('M50 50a11 11 0 0 1 22 0', w, 2), r(28, 80, 60, 24, 0, w), num(61, 98, 17, k)],
  game: ({ a, b, l, w, k, num }) => [p('M26 30q0-8 8-8h52q8 0 8 8v74q0 8-8 8h-6v-6H40v6h-6q-8 0-8-8z', a), ln('M36 22v10M44 22v10M52 22v10M68 22v10M76 22v10M84 22v10', b, 3), r(34, 42, 52, 46, 5, w), num(60, 72, 24, k), p('M60 104l-6-7h12z', b), r(26, 100, 8, 4, 2, l)],
  music: ({ a, b, l, w, k, num }) => [c(80, 74, 35.6, '#2E333B', { stroke: '#5C6573', 'stroke-width': .8 }), c(80, 74, 30, 'none', { stroke: '#4A515C', 'stroke-width': .8 }), c(80, 74, 24, 'none', { stroke: '#4A515C', 'stroke-width': .8 }), c(80, 74, 12, a), c(80, 74, 2.5, w), r(12, 36, 76, 76, 2, a), r(12, 36, 76, 76, 2, 'none', { stroke: b, 'stroke-width': .8 }), c(50, 74, 25, l), r(18, 42, 22, 3, 1, w), num(50, 82, 23, k)],
  movie: ({ a, b, l, w, k, num }) => [r(16, 56, 88, 56, 5, '#3B424D'), p('M16 42l86-16 2.4 13L18.4 55z', a), p('M30 39.400l12 13 14-2.600-12-13zM58 34.200l12 13 14-2.600-12-13z', w), r(16, 54, 88, 12, 0, a), p('M30 54l-8 12h15l8-12zM60 54l-8 12h15l8-12zM90 54l-8 12h15l7-10.500V54z', w), num(60, 96, 23, '#F2F0EA')],
  series: ({ a, b, l, w, k, num }) => [ln('M60 38L42 16M60 38l20-18', '#7A8492', 2), c(42, 16, 3, a), c(80, 20, 3, a), ln('M34 104l-6 8M86 104l6 8', b, 4), r(14, 36, 92, 70, 12, a), r(22, 44, 62, 54, 9, w), num(53, 79, 24, k), c(95, 56, 4.5, w), c(95, 70, 4.5, w), ln('M91 84h8M91 90h8', b, 2)],
  seiyuu: ({ a, b, l, w, k, num }) => [ln('M60 78v26', '#7A8492', 4), p('M34 112q0-10 14-10h24q14 0 14 10z', b), ln('M38 52v6a22 22 0 0 0 44 0v-6', '#7A8492', 3.500), r(43, 14, 34, 58, 17, a), r(43, 14, 34, 34, 17, l), ln('M44 26h32M43 33h34M43 40h34M52 15v32M60 14v34M68 15v32', b, .8), r(43, 47, 34, 4, 0, w), num(60, 65, 13, w)],
  vocaloid: ({ a, b, l, w, k, num }) => [r(12, 46, 96, 66, 7, a), r(20, 53, 80, 40, 4, w), r(20, 53, 80, 13, 4, l), num(60, 89, 17, k), c(38, 82, 8.500, b), c(38, 82, 3.500, w), c(82, 82, 8.500, b), c(82, 82, 3.500, w), p('M32 112l4-13h48l4 13z', b), c(44, 106, 1.800, w), c(76, 106, 1.800, w)],
  vtuber: ({ a, b, l, w, k, num }) => [p('M38 112l8-18h28l8 18z', b), r(32, 12, 56, 90, 9, '#3B424D'), r(36, 17, 48, 80, 6, l), c(60, 44, 13, w), p('M40 78q2-17 20-17t20 17v19H40z', a), p('M47 40q2-11 13-11t13 11q-7-5-13-5t-13 5z', a), r(41, 22, 16, 7, 3.500, '#C9675F'), num(60, 91, 14, w)],
  novel: ({ a, b, l, w, k, num }) => [p('M72 96v18l-4-4-4 4V96z', '#B9655D'), p('M88 24l6 4v80l-6 4z', '#EFEADF'), r(34, 20, 56, 92, 2, w), r(34, 20, 56, 92, 2, 'none', { stroke: '#D8D1C2', 'stroke-width': .8 }), r(34, 20, 5, 92, 2, a), r(47, 30, 35, 50, 1, a), ln('M64.500 38v34', w, 1), num(64.500, 101, 15, k)],
  trpg: ({ a, b, l, w, k, num }) => [p('M12 50l26-8v70l-26-6zM108 50l-26-8v70l26-6z', mix(a, '#2B3440', .16)), p('M12 50l26-8v5l-26 8zM108 50l-26-8v5l26 8z', b), p('M20 70q0-4 3.500-5t3.500 3v11l-7 1.500zM100 70q0-4-3.500-5t-3.500 3v11l7 1.500z', b), ln('M60 32V12', '#7A8492', 2), p('M60 12l18 5.500L60 23z', '#C9675F'), p('M38 112V32h9v8h7v-8h12v8h7v-8h9v80z', a), p('M38 47h44v3H38z', l), r(43, 55, 34, 30, 2, w), num(60, 77, 20, k), p('M51 112V99a9 9 0 0 1 18 0v13z', b), ln('M60 91v21M51 101h18', a, 1)],
  stage: ({ a, b, l, w, k, num }) => [r(10, 22, 100, 90, 4, '#3B424D'), r(16, 28, 88, 72, 1, '#F3E9D2'), num(60, 78, 25, k), p('M16 28h26q-2 40-18 72h-8zM104 28H78q2 40 18 72h8z', a), ln('M24 28q0 40-6 70M33 28q-1 34-10 62M96 28q0 40 6 70M87 28q1 34 10 62', b, 1.200), p('M10 22h100v10q-8 9-16.700 0-8.300 9-16.600 0-8.300 9-16.700 0-8.300 9-16.700 0-8.300 9-16.600 0Q18 41 10 32z', a), r(10, 100, 100, 12, 2, b)],
  artist: ({ a, b, l, w, k, num }) => [ln('M46 66L36 24', '#C9A97A', 4), p('M36 28q-8-10-3-20 8 6 9 18z', '#6B5C52'), ln('M60 66V26', '#8C9AAB', 4), p('M56 28q-2-12 4-20 6 8 4 20z', a), ln('M74 66l12-38', '#C9A97A', 4), p('M82 30q0-12 9-18 3 10-2 20z', '#C9675F'), r(30, 58, 60, 54, 8, w), r(30, 58, 60, 54, 8, 'none', { stroke: '#D8D1C2', 'stroke-width': .8 }), p('M30 66q0-8 8-8h44q8 0 8 8v4q-10 9-17 3-6 12-12 2-8 7-14-1-8 5-17-4z', a), num(60, 101, 20, k)],
  doujin: ({ a, b, l, w, k, num }) => [r(48, 20, 58, 86, 2, l, { transform: 'rotate(10 77 63)' }), r(38, 20, 58, 88, 2, w, { transform: 'rotate(4 67 64)', stroke: '#D8D1C2', 'stroke-width': .8 }), r(24, 22, 60, 90, 2, a), ln('M28 40v6M28 88v6', '#EDEFF2', 1.800), c(56, 62, 19, w), num(56, 70, 20, k), ln('M36 98h40', l, 2)],
  oshi: ({ a, b, l, w, k, num }) => [p('M46 70l-12 42 13-6 8 8 9-40zM74 70l12 42-13-6-8 8-9-40z', b), p('M60 14l8 6 10-2 4 9.500 9.500 4-2 10 6 8.500-6 8.500 2 10-9.500 4-4 9.500-10-2-8 6-8-6-10 2-4-9.500-9.500-4 2-10-6-8.500 6-8.500-2-10 9.500-4 4-9.500 10 2z', a), c(60, 50, 25, w), c(60, 50, 21.500, 'none', { stroke: a, 'stroke-width': 1 }), num(60, 59, 24, k)],
  cosplay: ({ a, b, l, w, k, num }) => [ln('M60 26v-4q0-6 6-6t6 6', '#7A8492', 2.500), ln('M60 26L30 42M60 26l30 16', '#7A8492', 2.500), p('M46 34l14 10 14-10 20 10-4 24-10-3 14 47H26l14-47-10 3-4-24z', a), p('M46 34l14 10 14-10-14 34z', w), p('M60 68l-4 10h8z', '#C9675F'), ln('M44 74l-8 36M76 74l8 36', b, 1.200), num(60, 102, 18, w)],
  goods: ({ a, b, l, w, k, num }) => [c(80, 52, 27, l), c(80, 52, 27, 'none', { stroke: '#fff', 'stroke-width': 2, opacity: .7 }), p('M80 38l4 8.500 9.500 1.200-7 6.500 1.800 9.300-8.300-4.600-8.300 4.600 1.800-9.300-7-6.500 9.500-1.200z', w), c(47, 78, 34, a), c(47, 78, 30, w), c(47, 78, 26, 'none', { stroke: a, 'stroke-width': 1 }), p('M22 62a30 30 0 0 1 26-14', 'none', { stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: .9 }), num(47, 88, 27, k)],
  event: ({ a, b, l, w, k, num }) => [ln('M38 6l20 30M82 6L62 36', a, 6), r(54, 32, 12, 10, 3, '#7A8492'), r(26, 42, 68, 70, 7, w), r(26, 42, 68, 70, 7, 'none', { stroke: '#D8D1C2', 'stroke-width': .8 }), p('M26 49q0-7 7-7h54q7 0 7 7v11H26z', a), r(52, 47, 16, 4, 2, w), num(60, 91, 26, k), ln('M40 101h40', l, 2.500)],
  cafe: ({ a, b, l, w, k, num }) => [ln('M46 40q-6-8 0-14t0-14M62 40q-6-8 0-14t0-14', '#B9C2CD', 2.400), ln('M84 64h6q11 0 11 11t-11 11h-6', a, 6), p('M22 50h66v32q0 22-22 22H44q-22 0-22-22z', a), r(22, 50, 66, 8, 2, b), num(55, 88, 24, w), r(12, 106, 86, 6, 3, b)],
  place: ({ a, b, l, w, k, num }) => [r(10, 44, 100, 68, 2, w), r(10, 44, 100, 68, 2, 'none', { stroke: '#D8D1C2', 'stroke-width': .8 }), p('M10 112V88l18-17 14 13 20-24 30 34 18-8v26z', l), p('M10 112V98l22-12 20 14 24-16 34 20v8z', a), r(82, 50, 22, 26, 1, a, { stroke: w, 'stroke-width': 1.500, 'stroke-dasharray': '2 1.500' }), p('M86 60h14M88 60v10M98 60v10M87 64h12', 'none', { stroke: w, 'stroke-width': 1.500 }), c(36, 62, 14, 'none', { stroke: b, 'stroke-width': 1.200 }), num(36, 67.500, 15, b), ln('M52 56q6-4 12 0t12 0M52 62q6-4 12 0t12 0M52 68q6-4 12 0t12 0', b, 1)],
  custom: ({ a, b, l, w, k, num }) => [p('M30 46l5-14h50l5 14z', '#EFEADF'), ln('M36 38h48M34 42h52', '#D8D1C2', 1), p('M44 32v-8h22v8z', l), r(20, 44, 80, 68, 5, a), r(20, 44, 80, 10, 4, b), r(38, 64, 44, 30, 2, w), num(60, 87, 21, k), c(60, 103, 3, l)]
};
/** 書架上的一件東西 */
export function thing(kind, { tone, n, img, size = 92, label } = {}) {
  const k = DRAW[kind] ? kind : 'custom', a = (TONES[tone] || TONES[DEF[k]])[0], many = n == null ? '' : n > 999 ? '999' : String(n);
  const num = (x, y, s, fill) => (many && !img ? svg('text', { x, y, 'text-anchor': 'middle', 'font-size': many.length > 2 ? s * .78 : s, 'font-weight': 700, fill, class: 'dn-num' }, many) : null);
  const kit = { a, b: mix(a, '#2B3440', .34), l: mix(a, '#FFFFFF', .5), w: '#FAF7F0', k: mix(a, '#1E2630', .72), num };
  if (img) return h('span.dn-thing.pic', { style: { '--s': size + 'px' }, 'aria-hidden': 'true' }, pic(() => den.imageURL(img), { ratio: .78 }));
  return svg('svg.dn-thing', { viewBox: '0 0 120 120', width: size, height: size, 'data-so': '', role: label ? 'img' : undefined, 'aria-label': label, 'aria-hidden': label ? undefined : 'true' }, DRAW[k](kit));
}

const seed = (s) => { let n = 7; for (const ch of String(s)) n = (n * 33 + ch.codePointAt(0)) >>> 0; return n; };
// 同一類有兩三個相近的色，一整排書才不會像同一套
const NEAR = { t0: [0, 6, 4, 0, 7], t1: [1, 5, 1], t2: [2, 6, 2], t3: [3, 4, 3], t4: [4, 0, 4], t5: [5, 1, 5], t6: [6, 2, 0], t7: [7, 0, 7] };
const hue = (it, s) => { const near = NEAR[catTone(it.cat)]; return 't' + near[(s >>> 11) % near.length]; };
/** 一部作品的書背：高矮厚薄照名字算，同一部永遠一樣 */
export function spine(it, { h: tall = 132 } = {}) {
  const s = seed(it.title), w = 25 + (s % 5) * 3, hh = Math.round(tall * (.8 + ((s >>> 4) % 5) * .05));
  const t = short(it.title), long = [...t].reduce((n, x) => n + (/[\x20-\x7e]/.test(x) ? .64 : 1.02), 0), size = Math.max(10.5, Math.min(13, (hh - 26) / long));   // 名字盡量整個放得下
  return h('span.dn-spine', { key: it.id, class: [hue(it, s), 'v' + ((s >>> 7) % 4), size * long > hh - 24 && 'cut'], style: { width: w + 'px', height: hh + 'px' } }, h('b', { 'data-no-hans': '', style: { fontSize: size.toFixed(1) + 'px' } }, t));
}
const short = (t) => t.replace(/^(劇場版|電影版?|TV動畫)\s*/u, '').replace(/[\s【\[(（].*[】\])）]$/u, '').trim() || t;
/** 一部作品的封面。沒有圖就用作品名排一張，不留灰色方塊 */
export function face(it, { ratio = .72, cls, mini } = {}) {
  if (it.cover) return h('span.dn-face', { class: ['img', cls], style: { aspectRatio: String(ratio) } }, pic(() => den.imageURL(it.cover)));
  const s = seed(it.title), t = short(it.title), n = [...t].length;
  return h('span.dn-face', { class: [hue(it, s), 'f' + (s % 4), mini ? 'mini' : n > 14 ? 'long' : n > 5 ? 'mid' : 'few', /^[\x20-\x7e]+$/.test(t) && 'latin', cls], style: { aspectRatio: String(ratio) }, 'aria-hidden': 'true' }, h('b', { 'data-no-hans': '' }, mini ? /^[\x20-\x7e]{2}/.test(t) ? t.slice(0, 2) : [...t][0] : t), h('i', catName(it.cat)));
}
