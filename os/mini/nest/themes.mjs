// 房型：地板、牆、窗外，加上一套可以直接住進去的擺設（也可以選空的自己來）。
import { GOODS } from './goods.mjs';
import { topsOf } from './scene.mjs';

export const THEMES = new Map();
/** 擺設寫法：[種類, x, y, 轉幾次, { c 顏色, z 高, s 牆(1 左 2 右), on 放在哪一件上面(用 as 取的名字), as 取名, l 亮著 }] */
const theme = (key, name, base, list) => THEMES.set(key, { key, name, base, list });
/** 擺好的房間資料。full＝false 只有空房間和窗 */
export function furnish(key, full = true) {
  const t = THEMES.get(key), room = { v: 1, theme: key, view: 'garden', trim: '#F1ECE2', ...structuredClone(t.base) }, names = {}; let n = 0;
  for (const [k, x, y, r, o = {}] of t.list) {
    const it = GOODS.get(k); if (!full && !(it.cut || o.keep)) continue;
    const id = 'a' + (n++).toString(36), me = { k, x, y, r: r || 0 }; if (o.c) me.c = o.c; if (o.s) me.s = o.s; if (o.z) me.z = o.z; if (o.l ?? it.lamp) me.l = 1; if (o.on && names[o.on]) { const [pid, p] = names[o.on]; me.on = pid; const top = topsOf(p).find(([a, b, c, d]) => x >= a - 2 && x <= c + 1 && y >= b - 2 && y <= d + 1) || topsOf(p)[0]; me.z = o.top != null ? topsOf(p)[o.top][4] : top[4]; }
    if (o.as) names[o.as] = [id, me]; room['o:' + id] = me;
  }
  return room;
}

theme('flat', '公寓', { w: 38, d: 38, floor: ['herring', '#CDA572'], wall: ['panel', '#E6DCCB'], view: 'city', sub: '線板牆、人字拼，傍晚的光會進來' }, [
  ['windowb', 9.5, 0, 0, { s: 1, z: 7.4, c: [5] }], ['curtain', 8, 0, 0, { s: 1, z: .4, c: [0, 1] }], ['radiator', .1, 12, 3, {}],
  ['monstera', .8, .8, 0, {}], ['ourbooks', .1, 25.6, 3, { c: [1], as: 'shelf' }], ['pothos', .3, 32, 0, { on: 'shelf' }], ['standing', .8, 27.4, 3, { on: 'shelf' }],
  ['berber', 9, 9.4, 0, {}], ['sofa3', 10.4, .7, 0, { c: [6, 2] }], ['side', 31.4, 1.6, 0, { as: 'side' }], ['bell', 31.9, 2.1, 0, { on: 'side' }],
  ['coffee', 14.6, 12, 0, { as: 'table' }], ['tray', 16.4, 14, 0, { on: 'table' }], ['open', 19.4, 16.6, 0, { on: 'table' }],
  ['lounge', 3, 14.4, 3, { c: [3, 2] }], ['pouf', 25.4, 14.6, 0, {}],
  ['art6', 11.6, 0, 0, { s: 2, z: 11.4 }], ['photo', 22.6, 0, 0, { s: 2, z: 13.4 }], ['photow', 28.4, 0, 0, { s: 2, z: 12 }], ['wallcal', 31.6, 0, 0, { s: 2, z: 17.4, c: [6] }],
  ['media', 33, 9.4, 1, { as: 'media' }], ['player', 33.2, 11.4, 1, { on: 'media' }], ['fiddle', 30.4, 30, 0, {}]
]);
theme('study', '書房', { w: 36, d: 36, floor: ['parquet', '#845A3D'], wall: ['board', '#4F6457'], view: 'forest', trim: '#4F6457', sub: '深綠的牆，一整面書' }, [
  ['windoww', 9.6, 0, 0, { s: 1, z: 11.6, c: [3] }], ['desk', .3, 10.6, 3, { as: 'desk' }], ['angle', 2.6, 11.4, 3, { on: 'desk' }], ['laptop', 3, 17, 3, { on: 'desk' }], ['mug', 4.6, 21.4, 0, { on: 'desk' }],
  ['office', 8, 13.6, 1, { c: [3, 2] }], ['bookcase', .4, .1, 0, { as: 'b1' }], ['bookcase', 9.6, .1, 0, {}], ['ourbooks', 18.8, .1, 0, { c: [2], as: 'b3' }], ['globe0', 27, .6, 0, { on: 'b3' }],
  ['persian', 13.6, 8.6, 0, {}], ['wing', 22.6, 9.6, 1, { c: [10, 3] }], ['side', 27.2, 5, 0, { as: 'side', c: [1, 1] }], ['mushroom', 27.6, 5.6, 0, { on: 'side' }],
  ['map', 20, 0, 0, { s: 2, z: 17.4 }], ['wallclock', 30.4, 0, 0, { s: 2, z: 18.4 }], ['rubber', 29.6, 28.6, 0, {}], ['memo', 25.6, 0, 0, { s: 1, z: 12 }],
  ['books', 15.2, 24.6, 0, {}], ['books', 11.4, 25.6, 1, { c: [10, 1, 4] }], ['snake', .8, 29.6, 0, { c: [1, 9] }], ['photo', 31, 0, 0, { s: 2, z: 11 }]
]);
theme('loft', '閣樓', { w: 38, d: 36, shape: 'attic', floor: ['deck', '#E3CDA8'], wall: ['paint', '#D9C3A9'], view: 'garden', sub: '斜屋頂開了兩扇天窗，床在下面' }, [
  ['bed2', 1, 8.4, 3, { c: [1, 0, 3, 0] }], ['night', 1.6, 3.2, 3, { as: 'night' }], ['mushroom', 2, 4, 0, { on: 'night' }], ['jute', 24, 17.6, 0, {}],
  ['roundw', 15.6, 0, 0, { s: 2, z: 14.6, keep: 1 }], ['dresser', 13.8, .1, 0, { as: 'dress' }], ['tulips', 14.4, .6, 0, { on: 'dress' }], ['standing', 19.6, 1.4, 0, { on: 'dress' }],
  ['fairy', 20.6, 0, 0, { s: 2, z: 20 }], ['photo3', 23.6, 0, 0, { s: 2, z: 12.6, c: [1] }], ['egg', 25.6, 2.6, 0, {}], ['suitcase', 31.6, 14, 1, {}],
  ['pampas', 8.4, .4, 0, {}], ['basket', 24.6, 27.4, 0, {}], ['books', 28.6, 24.8, 0, {}], ['petbed', 3.6, 27.2, 3, {}]
]);
theme('green', '溫室', { w: 38, d: 34, floor: ['hex', '#C07B59'], wall: ['glass', '#B87D63'], trim: '#3F5449', view: 'garden', sub: '四面玻璃，種得比人還高' }, [
  ['banana', .4, .4, 0, {}], ['strelitzia', .4, 11.4, 0, {}], ['palm', 10.4, .2, 0, {}], ['monstera', .6, 21.4, 0, {}], ['olive', 30, .4, 0, {}],
  ['trestle', 12, 10.6, 0, { as: 'bench', c: [1, 6] }], ['herbs', 12.8, 11, 0, { on: 'bench' }], ['succulent', 24, 11, 0, { on: 'bench' }], ['sprout', 25, 15.2, 0, { on: 'bench' }], ['tulips', 20, 11.2, 0, { on: 'bench' }],
  ['cane', 25.8, 23, 1, {}], ['stone', 14.4, 23.4, 0, { as: 'tea', c: [0] }], ['tea', 15.8, 24.8, 0, { on: 'tea' }], ['cane', 9, 25, 3, {}], ['cactus', 21.4, .8, 0, {}], ['snake', 25.9, 1, 0, {}],
  ['hangfern', 20.6, 2.6, 0, { z: 17 }], ['harvest', 13.6, 14, 0, { on: 'bench' }], ['bench', 31.8, 13, 1, { c: [1] }], ['lantern', 33, 27.4, 0, {}], ['globe', 17, 24, 0, { z: 13.4 }]
]);
theme('sea', '海邊', { w: 46, d: 32, floor: ['deck', '#EFEAE0'], wall: ['board', '#BFCBD2'], view: 'sea', sub: '落地窗開著，風會進來' }, [
  ['french', 9, 0, 0, { s: 1, z: 0 }], ['sheer', 8, 0, 0, { s: 1, z: .6, c: [0, 2] }], ['stripe', 13, 9.4, 0, {}],
  ['sofa2', 14.6, .6, 0, { c: [0, 0] }], ['stone', 17, 12, 0, { as: 'table', c: [0] }], ['fruit', 19.6, 13.8, 0, { on: 'table' }], ['shell', 6, 21, 3, { c: [9, 0] }], ['shell', 22.4, 22.6, 2, { c: [0, 0] }],
  ['strelitzia', .6, .4, 0, { c: [0, 0] }], ['art2', 18.4, 0, 0, { s: 2, z: 12.4 }], ['photos', 27.4, 0, 0, { s: 2, z: 13.2 }], ['ladder', 35, .1, 0, { as: 'rack', c: [0, 3] }], ['amphora', 36, .5, 0, { on: 'rack', top: 1 }], ['books', 40.6, .6, 0, { on: 'rack', top: 1 }], ['stones', 40.8, .8, 0, { on: 'rack', top: 2 }], ['camera', 36.4, .8, 0, { on: 'rack', top: 2 }],
  ['tripod', 29.4, 1, 0, { c: [0, 0] }], ['daybed', 36.6, 6.6, 1, { c: [0, 0, 9] }], ['pampas', 40, 26.8, 0, {}], ['roundw', 3, 0, 0, { s: 2, z: 13, c: [5] }]
]);
theme('zen', '和室', { w: 38, d: 34, floor: ['tatami', '#34465F'], wall: ['beam', '#E6DCCB'], trim: '#6B4A36', view: 'garden', sub: '紙窗、榻榻米，坐在地上' }, [
  ['shoji', 8, 0, 0, { s: 1, z: 1.3, keep: 1 }], ['chabudai', 14, 13, 0, { as: 'table' }], ['tea', 16.4, 15.8, 0, { on: 'table' }], ['zabuton', 16.2, 6.6, 0, {}], ['zabuton', 7.6, 15.2, 3, {}], ['zabuton', 24.8, 15.2, 1, { c: [4] }], ['zabuton', 16.2, 23.8, 2, { c: [4] }],
  ['paperball', 15.4, 14.6, 0, { z: 15.4 }], ['lowcase', 10, .2, 0, { as: 'chest', c: [3] }], ['bonsai', 10.6, .4, 0, { on: 'chest' }], ['clock0', 19, 1, 0, { on: 'chest' }], ['art4', 11.6, 0, 0, { s: 2, z: 15.4 }],
  ['column', 1, 1, 0, {}], ['plum', 24, .6, 0, {}], ['roundw', 28.6, 0, 0, { s: 2, z: 10.6, c: [4], keep: 1 }], ['akari', 32.4, 2, 0, {}], ['futon', 1, 24.4 - 1, 0, { c: [11, 0] }]
].filter((x) => x[0] !== 'futon'));
theme('kitchen', '廚房', { w: 40, d: 32, floor: ['tile', '#8D9B80'], wall: ['tile', '#E6DCCB'], view: 'garden', sub: '中島可以圍著坐，燈放得很低' }, [
  ['fridge', .8, .3, 0, { c: [8, 2] }], ['counter', 7.4, .2, 0, { as: 'sink', c: [6, 1, 1] }], ['stove', 21.6, .2, 0, { c: [0, 1] }], ['vitrine', 29.4, .2, 0, { c: [6, 1] }],
  ['windoww', 7.6, 0, 0, { s: 2, z: 13, c: [5] }], ['ledge2', 21.6, 0, 0, { s: 2, z: 14.4, c: [1], as: 'shelf' }], ['mug', 22, .7, 0, { on: 'shelf' }], ['mug', 23.6, .7, 0, { on: 'shelf', c: [2] }], ['vase', 25.6, .1, 0, { on: 'shelf' }], ['herbs', 8, 2.4, 0, { on: 'sink' }],
  ['island', 14, 13.6, 0, { as: 'island' }], ['fruit', 15.4, 15.6, 0, { on: 'island' }], ['bread', 21.6, 16.4, 0, { on: 'island' }], ['barstool', 15, 21.6, 2, {}], ['barstool', 20.8, 21.6, 2, {}], ['triple', 15, 15.4, 0, { z: 14.6 }],
  ['window', 11, 0, 0, { s: 1, z: 9, c: [5] }], ['cart', .4, 21.4, 3, {}], ['rubber', .8, 7.4, 0, {}], ['plates', 1.2, 0, 0, { s: 1, z: 15 }], ['runner', 9, 7.4, 0, {}], ['washer', 33.4, 13.4, 1, {}], ['wallclock', 31, 0, 0, { s: 2, z: 19.6 }]
]);
theme('cabin', '山屋', { w: 38, d: 36, floor: ['plank', '#845A3D'], wall: ['log', '#B07F4F'], trim: '#845A3D', view: 'snow', sub: '外面在下雪，壁爐點著' }, [
  ['hearth', 14, .1, 0, { as: 'fire' }], ['candles', 15, .6, 0, { on: 'fire' }], ['standing', 23.4, .8, 0, { on: 'fire' }], ['wreath', 18.2, 0, 0, { s: 2, z: 16.4 }],
  ['window', 12.6, 0, 0, { s: 1, z: 8.6, c: [3] }], ['curtains', 11.1, 0, 0, { s: 1, z: 8, c: [4, 1] }], ['windows', 30, 0, 0, { s: 2, z: 12.6, c: [3] }],
  ['sheep', 16.6, 8.6, 0, {}], ['wing', 6, 8.6, 3, { c: [4, 3] }], ['rocker', 27.6, 9.4, 1, {}], ['basket', 8.8, 1.4, 0, {}], ['fir', .6, .6, 0, {}],
  ['stool', 11.4, 19.4, 0, { as: 'st' }], ['mug', 12.6, 20.6, 0, { on: 'st' }], ['crate', .8, 30.4, 3, {}], ['bench', .6, 17.4, 3, { c: [3] }], ['suitcase', 32, 28.4, 1, {}], ['guitar', 33, 1, 0, {}], ['lantern', 7.6, 32, 0, {}], ['petbed', 17.4, 20.4, 0, { c: [4, 0] }]
]);
