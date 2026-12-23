// 芝芝的零件：線條、手腳、尾巴、頭、臉。全部是純函式，回傳 SVG 字串。
// 座標：身體用 240×240 的畫布（地面 y＝214），頭用自己的中心當原點，擺到哪裡、歪幾度由姿勢決定。
import { brush, rim, cubics, cut, lengthOf, r1 } from './ink.mjs';

export const INK = '#644c3c', EYE = '#42312a', LINE = 2.1;
// 小尺寸時線要相對粗一點才看得到：畫之前設一次倍率（整張圖是同步畫完的，不會互相影響）
let K = 1; export const weight = (k) => { K = k; };
const fat = (w) => (K === 1 ? w : w.map((v) => r1(v * K)));

export const path = (d, fill, x = '') => `<path d="${d}" fill="${fill}"${x ? ' ' + x : ''}/>`;
export const g = (t, ...kids) => `<g${t ? ` transform="${t}"` : ''}>${kids.flat().join('')}</g>`;
export const part = (cls, origin, ...kids) => `<g class="${cls}"${origin ? ` style="transform-origin:${origin[0]}px ${origin[1]}px"` : ''}>${kids.flat().join('')}</g>`;
export const oval = (x, y, rx, ry, fill, x2 = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${x2 ? ' ' + x2 : ''}/>`;
export const mirror = (s, cx = 0) => `<g transform="translate(${2 * cx} 0) scale(-1 1)">${s}</g>`;
export const on = (...kids) => g('translate(-0.35 -0.45)', ...kids);                    // 疊在填色上的東西要跟著填色偏一點
// 墨線：兩頭細、中間粗
export const ink = (d, w = [0.8, 2.1, 2.1, 0.8], c = INK) => path(brush(d, fat(w)), c);
// 外框：所有輪廓先一起描邊、再一起填色，交疊的地方就不會有線；填色往左上偏一點，右下的線自然比較重
export const union = (list, { w = LINE, c = INK } = {}) => `<g fill="${c}" stroke="${c}" stroke-width="${r1(w * 2 * K)}" stroke-linejoin="round">${list.map(([d]) => `<path d="${d}"/>`).join('')}</g>` + on(list.map(([d, f]) => path(d, f)));
export const shape = (d, fill, o) => union([[d, fill]], o);
export const disc = (x, y, rx, ry = rx) => `M${r1(x - rx)} ${y}C${r1(x - rx)} ${r1(y - ry * 0.552)} ${r1(x - rx * 0.552)} ${r1(y - ry)} ${x} ${r1(y - ry)}C${r1(x + rx * 0.552)} ${r1(y - ry)} ${r1(x + rx)} ${r1(y - ry * 0.552)} ${r1(x + rx)} ${y}C${r1(x + rx)} ${r1(y + ry * 0.552)} ${r1(x + rx * 0.552)} ${r1(y + ry)} ${x} ${r1(y + ry)}C${r1(x - rx * 0.552)} ${r1(y + ry)} ${r1(x - rx)} ${r1(y + ry * 0.552)} ${r1(x - rx)} ${y}Z`;

// 取出一段曲線（0 到 1，照長度算）與那一段的粗細：尾巴尖端、袖口都用它
export function slice(d, w, from, to) {
  const all = cubics(d), len = all.map(lengthOf), total = len.reduce((a, b) => a + b, 0), out = []; let s = 0;
  all.forEach((c, i) => { const a = Math.max(0, (from * total - s) / len[i]), b = Math.min(1, (to * total - s) / len[i]); s += len[i]; if (b <= 0.001 || a >= 0.999 || b <= a) return; let p = c; if (b < 1) p = cut(p, b)[0]; if (a > 0) p = cut(p, a / b)[1]; out.push(p); });
  if (!out.length) return { d: '', w };
  const n = w.length - 1, at = (t) => { const u = t * n, i = Math.min(n - 1, Math.floor(u)), k = u - i, e = k * k * (3 - 2 * k); return w[i] + (w[i + 1] - w[i]) * e; };
  return { d: `M${r1(out[0][0])} ${r1(out[0][1])}` + out.map((p) => `C${p.slice(2).map(r1).join(' ')}`).join(''), w: [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => r1(at(from + (to - from) * t))) };
}
// 手、腳：填色＋開口的外緣線，接在身體上的那一端沒有線（from＝線從哪裡開始）。sleeve＝袖子的顏色，袖口之後露出毛色。
// cutAt＝只畫那之後的一截（切口是平的）：手要蓋在臉上、手臂根部又要壓在領子底下時，前後各畫一次
export function limb(d, fill, { w = [13.5, 15, 15.5], sleeve = null, cuff = 0.6, from = 0.3, cutAt = 0 } = {}) {
  const e = sleeve && slice(d, w, Math.max(cuff, cutAt), 1), edge = slice(d, w, Math.max(from, cutAt), 1), end = rim(edge.d, edge.w), thin = cutAt ? 1.1 : 0.6;
  return path(cutAt ? end + 'Z' : brush(d, w), sleeve || fill) + (e ? path(rim(e.d, e.w) + 'Z', fill) + cuffLine(e) : '') + ink(end, [thin, 2.1, 2.3, 2.1, thin]);
}
const cuffLine = (e) => { const c = cubics(e.d)[0], x = c[2] - c[0], y = c[3] - c[1], l = Math.hypot(x, y) || 1, h = e.w[0] / 2, nx = -y / l * h, ny = x / l * h, bx = x / l * 2.2, by = y / l * 2.2; return ink(`M${r1(c[0] + nx)} ${r1(c[1] + ny)}Q${r1(c[0] - bx)} ${r1(c[1] - by)} ${r1(c[0] - nx)} ${r1(c[1] - ny)}`, [0.8, 1.5, 0.8]); };
// 尾巴：尖端是起司黃
export function tail(d, p, { w = [12, 14.5, 15.5, 15.5, 14.5], tip = 0.34 } = {}) {
  const e = slice(d, w, 1 - tip, 1);
  return shape(brush(d, w), p.fur) + on(path(brush(e.d, e.w), p.tip));
}

// ---------- 頭 ----------
export const HEAD = 'M0 -42C26 -42 45 -34.500 55 -18C61.500 -7.500 65 3 65 13C65 36.500 41 47 0 47C-41 47 -65 36.500 -65 13C-65 3 -61.500 -7.500 -55 -18C-45 -34.500 -26 -42 0 -42Z';
export const EAR = 'M-54 -15C-57.500 -27 -59 -40 -57.500 -49.500C-56.500 -55 -51.500 -57.300 -46.500 -54.600C-37.500 -49.700 -28.500 -43.500 -21 -36.500L-13 -27L-30 -8Z';
const EAR_IN = 'M-51.300 -28C-52.700 -34 -53.300 -40.300 -52.800 -45C-52.500 -47.600 -50.200 -48.700 -47.800 -47.400C-42.400 -44.500 -37 -41 -32.300 -37.200C-39.700 -36 -46.500 -32.700 -51.300 -28Z';
const SHADE = 'M63 1C64.300 5 65 9 65 13C65 36.500 41 47 0 47C-19 47 -34.500 44.700 -45.500 40.300C-33 43 -20 44 -7 44C36 44 61.500 32.500 63.500 10C63.700 7 63.600 4 63 1Z';
// ears：兩耳各轉幾度（正的往外倒）；over：畫在毛上面、臉下面的東西（花色、耳機帶）
export function head(p, { face = '', hat = '', ears = [0, 0], over = '', id = '' } = {}) {
  const turn = (a) => (a ? `rotate(${-a} -42 -28)` : ''), two = (fn) => part('m-ear', [-42, -28], g(turn(ears[0]), fn(0))) + mirror(part('m-ear is-r', [-42, -28], g(turn(ears[1]), fn(1))));
  const line = `<g fill="${INK}" stroke="${INK}" stroke-width="${r1(LINE * 2 * K)}" stroke-linejoin="round">${two(() => `<path d="${EAR}"/>`)}<path d="${HEAD}"/></g>`;
  return line + on(two((i) => path(EAR, p.earFur?.[i] || p.fur) + path(EAR_IN, p.ear)), path(HEAD, p.fur), path(SHADE, p.shade), p.mark ? p.mark(id) : '') + over + face + hat;
}

// ---------- 臉 ----------
export const EYES = {
  none: () => '',
  open: (x, y) => oval(x, y, 3.8, 4.9, EYE) + oval(x + 1.200, y - 1.900, 1.400, 1.400, '#fff'),
  wide: (x, y) => oval(x, y, 4.500, 5.800, EYE) + oval(x + 1.500, y - 2.300, 1.800, 1.800, '#fff') + oval(x - 1.400, y + 2.400, 0.800, 0.800, '#fff'),
  up: (x, y) => oval(x, y, 3.800, 4.900, EYE) + oval(x + 1.300, y - 2.500, 1.500, 1.500, '#fff'),
  half: (x, y) => path(`M${x - 4.300} ${y - 0.800}H${x + 4.300}C${x + 4.300} ${y + 3} ${x + 2.400} ${y + 4.900} ${x} ${y + 4.900}C${x - 2.400} ${y + 4.900} ${x - 4.300} ${y + 3} ${x - 4.300} ${y - 0.800}Z`, EYE) + ink(`M${x - 6} ${y - 0.200}C${x - 3} ${y - 2} ${x + 3} ${y - 2} ${x + 6} ${y - 0.200}`, [1, 2.200, 1], EYE) + oval(x + 1.300, y + 1.300, 1.100, 1.100, '#fff'),
  sad: (x, y) => oval(x, y + 0.500, 3.800, 4.700, EYE) + oval(x + 1.200, y - 1.300, 1.500, 1.500, '#fff') + oval(x - 1, y + 2.600, 1.200, 0.900, '#fff', 'opacity=".75"'),
  happy: (x, y) => ink(`M${x - 6.300} ${y + 2.600}C${x - 4} ${y - 3.400} ${x + 4} ${y - 3.400} ${x + 6.300} ${y + 2.600}`, [1, 2.600, 1], EYE),
  shut: (x, y) => ink(`M${x - 6.300} ${y - 0.600}C${x - 4} ${y + 4.200} ${x + 4} ${y + 4.200} ${x + 6.300} ${y - 0.600}`, [1, 2.500, 1], EYE),
  squeezeL: (x, y) => ink(`M${x - 4.500} ${y - 4}L${x + 4} ${y}L${x - 4.500} ${y + 4}`, [1, 2.400, 2.400, 1], EYE),
  squeezeR: (x, y) => ink(`M${x + 4.500} ${y - 4}L${x - 4} ${y}L${x + 4.500} ${y + 4}`, [1, 2.400, 2.400, 1], EYE)
};
const nose = (p) => path('M-3.200 13.300C-1.700 12.400 1.700 12.400 3.200 13.300C4 14.300 1.300 16.700 0 16.700C-1.300 16.700 -4 14.300 -3.200 13.300Z', p.nose);
const W = 'M0 16.500C-0.300 20.300 -5.400 21.200 -7.300 18', W2 = 'M0 16.500C0.300 20.300 5.400 21.200 7.300 18';
export const MOUTHS = {
  w: (p) => nose(p) + ink(W, [1.500, 1.800, 0.700]) + ink(W2, [1.500, 1.800, 0.700]),
  smile: (p) => nose(p) + path('M-6.200 18.800C-3.500 19.300 -1.800 19 0 18.400C1.800 19 3.500 19.300 6.200 18.800C6.700 23.800 3.700 27.300 0 27.300C-3.700 27.300 -6.700 23.800 -6.200 18.800Z', '#b8604f') + path('M-4 24.600C-2.200 22.800 2.200 22.800 4 24.600C3 26.400 1.600 27.300 0 27.300C-1.600 27.300 -3 26.400 -4 24.600Z', '#f3a498') + ink('M0 16.500V18.600', [1.500, 1.700]) + ink('M-8.300 17.300C-6.300 19.500 -2.500 19.700 0 18.500C2.500 19.700 6.300 19.500 8.300 17.300', [0.700, 1.800, 1.700, 1.800, 0.700]),
  o: (p) => nose(p) + oval(0, 22, 2.900, 3.400, '#b9604f'),
  flat: (p) => nose(p) + ink('M-4.500 20.500C-2 19.800 2 19.800 4.500 20.500', [0.800, 1.900, 0.800]),
  frown: (p) => nose(p) + ink('M-5.500 22C-3 18.800 3 18.800 5.500 22', [0.800, 2, 0.800]),
  wavy: (p) => nose(p) + ink('M-8 21.500C-6 18.500 -4.500 18.500 -3 20.700C-1.500 22.900 0 22.900 1.500 20.700C3 18.500 4.700 18.500 7 21.300', [0.800, 2, 2, 0.800]),
  chew: (p) => nose(p) + ink('M0 16.500V19', [1.500, 1.700]) + ink('M-5.300 20C-3.500 22.600 -0.700 21.800 0 19C0.700 21.800 3.500 22.600 5.300 20', [0.800, 1.900, 1.700, 1.900, 0.800])
};
// turn：臉往左右轉一點（-1～1），五官整組往那邊移，就有側過來的感覺
export function face(p, { eyes = 'open', mouth = 'w', brow = [0, 0], blush = 0.7, turn = 0, dip = 0, over = '' } = {}) {
  const [el, er] = Array.isArray(eyes) ? eyes : [eyes, eyes], [by, br] = brow, x = turn * 11;
  const b = (cx, s) => `<ellipse cx="${cx}" cy="${r1(-5.500 + by)}" rx="4" ry="2.500" fill="${p.brow}" transform="rotate(${s * (14 + br)} ${cx} ${r1(-5.500 + by)})"/>`;
  return g(x || dip ? `translate(${r1(x)} ${r1(dip)})` : '', part('m-blush', [0, 21], oval(r1(-43 + Math.max(0, turn) * 5), 21, 8.300, 4.800, p.blush, `opacity="${blush}"`) + oval(r1(43 + Math.min(0, turn) * 5), 21, 8.300, 4.800, p.blush, `opacity="${blush}"`)),
    part('m-brow', [0, -5], b(-25, -1) + b(25, 1)), part('m-look', null, part('m-eyes', [0, 10.500], EYES[el](-27, 10.500) + EYES[er](27, 10.500))), part('m-mouth', [0, 18], MOUTHS[mouth](p)), over);
}
