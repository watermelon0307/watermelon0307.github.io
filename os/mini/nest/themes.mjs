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

theme('flat', '公寓', { w: 38, d: 38, floor: ['herring', '#CDA572'], wall: ['panel', '#E6DCCB'], view: 'city' }, [
  ['windowb', 11, 0, 0, { s: 1, z: 7, c: [5] }], ['curtain', 9.5, 0, 0, { s: 1, z: .4, c: [0, 1] }],
  ['berber', 9, 9, 0, { c: [0, 15] }],
  ['sofa3', 10, .8, 0, { c: [6, 2] }], ['side', 31, 2, 0, { as: 'side' }], ['bell', 31.6, 2.4, 0, { on: 'side' }],
  ['coffee', 13.5, 13.6, 0, { as: 'table' }], ['tray', 15, 14.4, 0, { on: 'table' }], ['open', 20, 15, 0, { on: 'table' }],
  ['lounge', 1.6, 15, 3, { c: [3, 2] }], ['pouf', 27, 16, 0, {}],
  ['monstera', 1, 2, 0, {}], ['arc', 27, 1, 0, {}],
  ['art6', 12, 0, 0, { s: 2, z: 11 }], ['photo', 23, 0, 0, { s: 2, z: 13 }], ['photow', 28, 0, 0, { s: 2, z: 14 }],
  ['media', 14, 33, 2, {}]
]);
