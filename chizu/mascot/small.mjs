// 小尺寸的臉與載入動畫。越小就越省：線加粗、眼睛放大，太小時連嘴巴、眉毛、耳朵內側都不畫，16px 也認得出是芝芝。
import { g, on, path, ink, oval, disc, part, shape, head, weight, slice, EYES, MOUTHS, LINE } from './parts.mjs';
import { brush } from './ink.mjs';
import { coatOf } from './coats.mjs';
import { HATS, hat, tinyHat } from './hats.mjs';

// 心情：[左右眼, 嘴, 眉毛高低與角度, 旁邊的小記號]
const MOODS = { __proto__: null,
  idle: ['open', 'w', [0, 0]], happy: ['happy', 'smile', [-2, 3]], think: ['up', 'flat', [-3, -4], 'dots'], work: ['open', 'flat', [1, -10]], busy: ['open', 'flat', [1, -10]],
  oops: [['squeezeL', 'squeezeR'], 'wavy', [-1, 12], 'sweat'], fail: ['sad', 'frown', [-1, 14], 'sweat'], sleep: ['shut', 'w', [0, 0], 'zz'], rest: ['shut', 'w', [0, 0], 'zz'], wave: ['open', 'smile', [-2, 2], 'paw'], listen: ['wide', 'w', [-3, 0], 'sound'],
  read: ['shut', 'w', [0, 0]], remind: ['wide', 'smile', [-3, -4]], done: [['open', 'happy'], 'smile', [-2, 0]], wait: ['up', 'flat', [0, 0]], love: ['happy', 'smile', [-2, 3]], sad: ['sad', 'frown', [-1, 14]]
};
export const MOOD_LIST = Object.keys(MOODS);
const BOX = '-73 -84 146 146';
const extra = {
  dots: () => [[50, -40, 5], [62, -56, 7.500]].map(([x, y, r], i) => part('m-dot is-' + i, [x, y], shape(disc(x, y, r), '#fffdf8'))).join(''),
  sweat: () => part('m-sweat', [58, -30], shape('M58 -44C63 -36 66 -32 66 -27C66 -22.500 62.500 -19.500 58 -19.500C53.500 -19.500 50 -22.500 50 -27C50 -32 53 -36 58 -44Z', '#cfe6f3')),
  zz: () => part('m-z is-1', [56, -48], g('translate(56 -50) scale(1.700) rotate(8)', ink('M-5 -6C-2 -6.600 2 -6.600 5 -6.200C2 -2 -2 2 -5 6.200C-2 5.600 2 5.600 5.500 6', [1.800, 2.200, 2.200, 1.600], '#a8917f'))),
  paw: (p) => part('m-wave', [58, 44], shape(disc(55, 34, 13, 14.500), p.fur)),
  sound: () => part('m-hi', [74, 0], ink('M73 -9C77.500 -3 77.500 7 73 13', [1.200, 3.200, 1.200], '#e9a35c') + ink('M81 -15C88 -6 88 10 81 19', [1.200, 3.200, 1.200], '#e9a35c'))
};
export function drawFace({ size = 40, mood = 'idle', hat: h = 'plain', coat = 'cream', id = 'cf' } = {}) {
  const p = coatOf(coat), [eyes, mouth, brow, mark] = MOODS[mood] || MOODS.idle, [el, er] = Array.isArray(eyes) ? eyes : [eyes, eyes];
  const tiny = size < 26, small = size < 40, k = tiny ? (size < 19 ? 3 : 2.500) : small ? 1.900 : 1.400, f = tiny ? 2 : small ? 1.600 : 1.320, fm = small ? 1.500 : 1.280, tilt = HATS[h]?.tilt ?? 0;
  weight(k);
  try {
    const at = (type, x, y) => g(`translate(${x} ${y}) scale(${f})`, g('translate(27 -10.500)', EYES[type](-27, 10.500)));
    const eye = part('m-eyes', [0, 12], at(el, -28, 12) + g('translate(28 12)', g(`scale(${f})`, g('translate(-27 -10.500)', EYES[er](27, 10.500)))));
    const line = weightless(() => (tiny ? '' : g(`translate(0 ${small ? 17 : 16}) scale(${fm}) translate(0 -15)`, MOUTHS[mouth](p))));
    const b = (x, s) => `<ellipse cx="${x}" cy="${-9 + brow[0]}" rx="5.200" ry="3.200" fill="${p.brow}" transform="rotate(${s * (14 + brow[1])} ${x} ${-9 + brow[0]})"/>`;
    const face = oval(-46, 27, tiny ? 10 : 9.500, tiny ? 6.500 : 5.800, p.blush, 'opacity=".75"') + oval(46, 27, tiny ? 10 : 9.500, tiny ? 6.500 : 5.800, p.blush, 'opacity=".75"') + (tiny ? '' : b(-27, -1) + b(27, 1)) + eye + line;
    const top = tiny && tinyHat[h] ? tinyHat[h]() : '';
    return part('m-head', [0, 47], head(tiny ? { ...p, ear: p.earFur ? 'none' : p.ear } : p, { id, face, hat: top || hat(h, `translate(1 -37) rotate(${tilt})`) })) + (small || !mark ? '' : extra[mark](p));
  } finally { weight(1); }
}
// 五官的線已經隨比例放大，不要再乘一次外框的倍率
const weightless = (fn) => { weight(1); return fn(); };

// 載入：芝芝在中間，尾巴繞著牠轉一圈
const C = 0.5523, R = 36, arc = `M0 ${-R}C${R * C} ${-R} ${R} ${-R * C} ${R} 0C${R} ${R * C} ${R * C} ${R} 0 ${R}C${-R * C} ${R} ${-R} ${R * C} ${-R} 0C${-R} ${-R * 0.3} ${-R * 0.900} ${-R * 0.560} ${-R * 0.740} ${-R * 0.720}`;
export function drawLoader({ size = 96, hat: h = 'plain', coat = 'cream', id = 'cl' } = {}) {
  const p = coatOf(coat), w = [4, 8, 10, 10.500, 10.500, 10.500, 10], tip = slice(arc, w, 0.76, 1), k = Math.max(1, Math.min(2, 60 / size));
  weight(k); const ring = shape(brush(arc, w), p.fur, { w: LINE * 0.8 }) + on(path(brush(tip.d, tip.w), p.tip)); weight(1);
  return part('m-spin', [0, 0], ring) + g('translate(0 3.500) scale(.335)', drawFace({ size: size * 0.5, mood: 'happy', hat: h, coat, id }));
}
export const FACE_BOX = BOX, LOADER_BOX = '-48 -48 96 96';
