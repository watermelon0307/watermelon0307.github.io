// 像素農場怎麼畫：四季的天空與山坡、小屋、田、十七種作物的五個階段、十四種擺設。全部用 pix-shape 的零件拼，跟寵物同一個世界。
//
//   farmBack(w, rows, { tone, season, snow })   靜態的底（天空、山、屋子、草地、柵欄）
//   soil(state, wet)、cropPix('carrot', 2)、decoPix('well')   一格土、一株、一個擺設（算過就記著）
//   layout(w, rows)  田的左上角、每一格多大、擺設的位置。點哪一格也用它算
import { Pix, hex, mix, ramp, seeded, step } from './pix.mjs';
import { Figure, bit, blob, lathe, limb } from './pix-shape.mjs';

const C = 28, B = 44, LEAF = '#7FAE6A';
export const TW = 20, TH = 18, HEAD = 74, footOf = (rows) => (rows > 4 ? 50 : 62);         // 一格土的寬高；田上面是風景，下面是小路
export function layout(w, rows) {
  const x0 = Math.floor((w - TW * 6) / 2), y0 = HEAD, y1 = y0 + rows * TH, spots = [];
  for (let i = 0; i < 6; i++) spots.push([x0 + i * TW + 10, HEAD - 5]); for (let i = 0; i < 6; i++) spots.push([x0 + i * TW + 10, y1 + (rows > 4 ? 26 : 29)]);
  return { x0, y0, y1, h: y1 + footOf(rows), rows, spots, cell: (x, y) => { const c = Math.floor((x - x0) / TW), r = Math.floor((y - y0) / TH); return c >= 0 && c < 6 && r >= 0 && r < rows ? r * 6 + c : -1; }, at: (i) => [x0 + (i % 6) * TW, y0 + Math.floor(i / 6) * TH] };
}

// ---------- 作物 ----------
const tuft = (f, m, tips, r = 1.7) => { for (const [a, b] of tips) f.add(limb([[C, B], [C + a * .45, B + b * .6], [C + a, B + b]], (s) => .7 + Math.sin(Math.min(1, s * 1.08) * Math.PI) * r, m)); };
const fan = (n, w, h) => Array.from({ length: n }, (_, i) => { const u = n === 1 ? 0 : i / (n - 1) * 2 - 1; return [Math.round(u * w), -Math.round(h * (1 - u * u * .45))]; });
const stem = (f, h, m = 1, x = C) => f.add(limb([[x, B], [x, B - h]], .9, m), null);
const sprout = (f) => { stem(f, 4); f.add(bit(['1.....1', '11...11', '111.111', '.11111.', '...1...'], C - 3, B - 8, 1)); };
const HABIT = {
  root: (f, s) => { if (s > 3) f.add(blob(C, B - 2, 5, 4, 0, { p: 2.2 })); const up = s > 3 ? -4 : 0; for (const [a, b] of fan(s > 2 ? 5 : 3, s * 2 + 1, 4 + s * 2)) f.add(limb([[C, B + up], [C + a * .5, B + up + b * .6], [C + a, B + up + b]], (q) => .7 + Math.sin(Math.min(1, q * 1.08) * Math.PI) * 1.5, 1)); },
  tuber: (f, s) => { tuft(f, 1, fan(5, 3 + s * 1.6, 3 + s * 2), 2); if (s > 2) for (const [x, y] of [[-3, -8], [3, -9]]) f.add(blob(C + x, B + y - 1, 1.6, 1.6, 3, { p: 2, shine: false })); if (s > 3) { f.add(blob(C - 5, B - 1, 4, 3, 0)); f.add(blob(C + 5, B - .5, 4, 3, 0)); } },
  bush: (f, s) => { if (s > 2) f.add(limb([[C + 1, B], [C + 1, B - 17]], .8, 2), null); f.add(blob(C, B - 3 - s * 1.6, 3 + s * 1.5, 2 + s * 1.9, 1, { p: 2.1 })); if (s > 1) f.add(blob(C - 3, B - 5 - s, 3 + s * .6, 3 + s * .4, 1, { p: 2 })); if (s === 3) for (const [x, y] of [[-4, -7], [4, -9], [0, -13]]) f.add(blob(C + x, B + y, 1.4, 1.4, 3, { p: 2, shine: false }), null); if (s > 3) for (const [x, y] of [[-5, -5], [4, -4], [1, -11]]) f.add(blob(C + x, B + y, 2.9, 3.1, 0, { p: 2 })); },
  low: (f, s) => { tuft(f, 1, fan(5, 3 + s * 1.7, 3 + s), 2.2); if (s === 3) for (const [x, y] of [[-4, -4], [3, -6]]) f.add(blob(C + x, B + y, 1.5, 1.5, 3, { p: 2, shine: false }), null); if (s > 3) for (const [x, y] of [[-6, -2], [0, -1], [6, -2]]) { f.add(blob(C + x, B + y, 2.7, 3.2, 0, { p: 2, bot: .35 })); f.p.set(C + x - 1, B + y, f.mats[3].b); f.p.set(C + x + 1, B + y + 1, f.mats[3].b); } },
  corn: (f, s) => { const h = 6 + s * 5; f.add(limb([[C, B], [C, B - h]], 1.2, 1)); for (let i = 0; i < s; i++) { const y = B - 3 - i * 5, d = i % 2 ? 1 : -1; f.add(limb([[C, y], [C + d * 5, y - 5], [C + d * 8, y - 1]], (q) => 1.5 - q, 1)); } if (s > 2) f.add(bit(['1.1.1', '.111.', '..1..'], C - 3, B - h - 3, 3), null); if (s > 3) { f.add(blob(C + 4, B - 11, 2.4, 4.6, 0, { p: 2 })); f.add(blob(C - 4, B - 8, 2.4, 4.4, 0, { p: 2 })); f.add(limb([[C + 3, B - 6], [C + 6, B - 9]], 1, 1)); f.add(limb([[C - 3, B - 3], [C - 6, B - 6]], 1, 1)); } },
  sun: (f, s) => { const h = 5 + s * 4; f.add(limb([[C, B], [C, B - h]], 1.1, 1)); for (let i = 0; i < Math.min(3, s); i++) { const d = i % 2 ? 1 : -1; f.add(limb([[C, B - 3 - i * 4], [C + d * 4, B - 6 - i * 4], [C + d * 7, B - 5 - i * 4]], (q) => 1.9 - q * 1.4, 1)); } if (s === 3) f.add(blob(C, B - h - 1, 3, 3, 1, { p: 2 })); if (s > 3) { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; f.add(blob(C + Math.cos(a) * 5, B - h - 1 + Math.sin(a) * 5, 2.2, 2.2, 0, { p: 2, shine: false }), i % 2 ? 's' : null); } f.add(blob(C, B - h - 1, 3.6, 3.6, 3, { p: 2 })); } },
  vine: (f, s) => { f.add(limb([[C - 3 - s * 1.6, B - 1], [C, B - 3], [C + 3 + s * 1.6, B - 1]], .9, 1), null); for (const [a, b, r] of [[-1, -3, 1], [1, -4, 1], [0, -6, .9]].slice(0, Math.min(3, s + 1))) f.add(blob(C + a * (2 + s * 1.6), B + b, 1.6 + s * .7 * r, 1.3 + s * .6 * r, 1, { p: 2 })); if (s === 3) f.add(blob(C + 1, B - 1, 2.6, 2.4, 0, { p: 2 })); if (s > 3) f.add(blob(C, B - 5, 7.6, 6.2, 0, { p: 2.3 }).mark((u, v) => (Math.abs(Math.abs(u) - .6) < .07 || Math.abs(u) < .06 ? 3 : -1))); },
  leafy: (f, s) => { if (s < 4) { tuft(f, 1, fan(3 + s, 2 + s * 1.9, 3 + s * 1.8), 2 + s * .3); return; } f.add(blob(C - 5, B - 3, 5, 4.6, 1, { p: 2 })); f.add(blob(C + 5, B - 3, 5, 4.6, 1, { p: 2 })); f.add(blob(C, B - 5, 6.2, 5.6, 0, { p: 2.1 })); f.add(limb([[C, B - 1], [C - 1, B - 9]], .7, 3), null); f.add(limb([[C, B - 3], [C + 3, B - 6]], .6, 3), null); },
  greens: (f, s) => { tuft(f, 1, fan(3 + Math.min(3, s), 2 + s * 1.7, 4 + s * 2.3), 1.8 + s * .35); if (s > 3) f.add(blob(C, B - 1, 2.4, 1.8, 0, { p: 2, shine: false })); },
  flower: (f, s, k) => { for (const [x, h] of s < 2 ? [[0, 3]] : [[-5, 5], [5, 6], [0, 8]]) { const H = h + s * 1.5; f.add(limb([[C + x, B], [C + x, B - H]], .8, 1), null); f.add(limb([[C + x, B], [C + x + 2, B - H * .5], [C + x + 3, B - H * .7]], (q) => 1.3 - q, 1)); if (s === 3) f.add(blob(C + x, B - H - 1, 1.7, 2.2, 1, { p: 2, shine: false })); if (s > 3) { if (k === 'tulip') f.add(bit(['1.1.1', '11112', '11122', '.122.'], C + x - 2, B - H - 4, 0)); else { f.add(limb([[C + x, B - H], [C + x - 2, B - H - 1]], .7, 1), null); f.add(bit(['.11.', '1112', '1.12'], C + x - 5, B - H, 0)); } } } },
  grape: (f, s) => { for (const x of [-7, 7]) f.add(limb([[C + x, B], [C + x, B - 17]], 1, 2), null); f.add(limb([[C - 8, B - 15], [C + 8, B - 15]], .8, 2), null); f.add(limb([[C - 7, B], [C - 6, B - 4 - s * 3]], .9, 1), null); for (let i = 0; i < s * 2; i++) f.add(blob(C - 7 + i * 2, B - 15 + (i % 2) * 2, 2.6, 2.2, 1, { p: 2 })); if (s > 2) for (const [x, y] of [[-4, 0], [3, 1]]) for (const [a, b] of [[-1.6, 0], [1.6, 0], [0, 2.8], [0, -1]]) f.add(blob(C + x + a, B - 10 + y + b, 1.9, 1.9, s > 3 ? 0 : 1, { p: 2 })); }
};
// [長法, 果實, 葉子, 桿子, 花或紋]
const CROP = {
  turnip: ['root', '#E6B6D2', LEAF], carrot: ['root', '#EE8F4A', '#79AE62'], daikon: ['root', '#FAF7EF', '#6FA562'], potato: ['tuber', '#D3AC70', '#86AE68', , '#FFFFFF'], sweetpotato: ['tuber', '#B96F72', '#7DA277', , '#D9A9D0'],
  tomato: ['bush', '#DF5B4C', '#78A861', '#B08A5C', '#F6D465'], eggplant: ['bush', '#75609A', '#7FA26C', '#B08A5C', '#C8AEE0'], strawberry: ['low', '#DF5B66', '#7FB46C', , '#FBE9C0'], corn: ['corn', '#F1C75B', '#86B366', , '#E3C27A'], sunflower: ['sun', '#F2BE48', '#7FAE6A', , '#7A5138'],
  melon: ['vine', '#6FA86A', '#8DBB74', , '#4C7F50'], pumpkin: ['vine', '#EC9A4E', '#7E9F5E', , '#D27F38'], cabbage: ['leafy', '#B7D897', '#86B56C', , '#E3F1CB'], spinach: ['greens', '#E08C96', '#6BA05E'], tulip: ['flower', '#E98B9E', '#7FB06C'], snowdrop: ['flower', '#FFFFFF', '#86AE86'], grape: ['grape', '#8872B0', '#86AE66', '#A98259']
};
const memo = new Map(), once = (k, fn) => { let p = memo.get(k); if (!p) memo.set(k, (p = fn())); return p; };
const cut = (f) => { const p = f.done(), b = p.box(), q = p.crop(b.x, b.y, b.w, b.h); q.ox = b.x - C; q.oy = b.y - B; return q; };   // ox、oy：離根部多遠
export const cropPix = (key, stage) => once('c' + key + stage, () => {
  const [habit, fruit, leaf, stake = '#B08A5C', extra = '#FFFFFF'] = CROP[key] || CROP.carrot; if (!stage) { const p = new Pix(11, 4); for (const [x, y] of [[1, 1], [5, 0], [9, 1], [3, 3], [7, 3]]) { p.set(x, y, hex('#F1DFB6')); p.set(x + 1, y, hex('#D2B27F')); } p.ox = -5; p.oy = -6; return p; }
  const f = new Figure([fruit, leaf, stake, extra].map((c) => ramp(hex(c))), step(hex(leaf), -.34, 24)); if (stage === 1) { if (habit === 'grape') HABIT.grape(f, 1); else sprout(f); } else HABIT[habit](f, stage, key); return cut(f);
});

// ---------- 一格土 ----------
const DIRT = { spring: '#B98E68', dry: '#C19A74' };
export const soil = (state, wet, snow = false, v = 0) => once('s' + state + wet + snow + (state ? 0 : v % 4), () => {
  const p = new Pix(TW, TH), w = TW - 2, h = TH - 2;
  if (!state) { const g = snow ? hex('#D8E4DE') : hex('#A9C98A'), r = seeded('g' + v % 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!((x === 0 || x === w - 1) && (y === 0 || y === h - 1))) p.set(1 + x, 1 + y, g); for (let i = 0; i < 4; i++) { const x = 3 + Math.floor(r() * 12), y = 4 + Math.floor(r() * 9), c = step(g, -.09); p.set(x, y, c); p.set(x + 1, y - 1, c); p.set(x + 2, y, c); } return p; }
  const b = wet ? hex('#94694B') : hex(DIRT.dry), l = step(b, .045), s = step(b, -.075), k = step(b, -.15);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if ((x === 0 || x === w - 1) && (y === 0 || y === h - 1)) continue; const f = y % 5; p.set(1 + x, 1 + y, x === 0 || x === w - 1 || y === h - 1 ? k : y === 0 ? s : f === 1 ? l : f === 4 ? s : b); }
  if (wet) for (const [x, y] of [[4, 6], [12, 9], [7, 13], [15, 4]]) p.set(x, y, step(b, .13)); return p;
});

// ---------- 擺設 ----------
const wood = '#C39A6B', dark = '#9A7350', stone = '#A9B2BD', D = {
  scarecrow: [[wood, '#C8D3E3', '#E7C66F', '#D98A6A'], (f) => { f.add(limb([[C, B], [C, B - 22]], 1, 0), null); f.add(limb([[C - 9, B - 12], [C + 9, B - 12]], 1, 0), null); f.add(lathe([5, 5, 5, 6, 6, 6, 7, 7], C, B - 14, 1).mark((u, v, x, y) => (y % 3 === 0 && x % 3 === 0 ? 3 : -1))); f.add(blob(C, B - 18, 4.6, 4.4, 2, { p: 2.2 })); f.add(bit(['..111..', '..111..', '1111111'], C - 4, B - 26, 3)); f.p.set(C - 2, B - 18, hex('#4E3B34')); f.p.set(C + 1, B - 18, hex('#4E3B34')); f.add(limb([[C - 9, B - 12], [C - 11, B - 9]], 1.2, 2)); f.add(limb([[C + 9, B - 12], [C + 11, B - 9]], 1.2, 2)); }],
  mailbox: [[wood, '#7FA5C9', '#E07B6E'], (f) => { f.add(limb([[C, B], [C, B - 9]], 1.3, 0)); f.add(bit(['.0000000000.', '011111111112', '111111111112', '111111111112', '111111111112', '111111111112', '222222222222'], C - 6, B - 17, 1)); f.p.rect(C - 4, B - 13, 5, 1, hex('#4C6C8C')); f.add(bit(['11', '11', '1.', '1.'], C + 5, B - 20, 2), null); }],
  bench: [[wood, dark], (f) => { for (const x of [-8, 7]) f.add(limb([[C + x, B], [C + x, B - 9]], 1, 1), null); f.add(bit(['1111111111111111111', '2222222222222222222'], C - 10, B - 12, 0)); f.add(bit(['1111111111111111111', '2222222222222222222'], C - 10, B - 9, 0)); f.add(bit(['00000000000000000000', '11111111111111111111', '22222222222222222222'], C - 10, B - 6, 0)); }],
  snowman: [['#FBFCFE', '#E07B6E', '#5B6B80', '#EE8F4A'], (f) => { f.add(blob(C, B - 5, 7, 6, 0, { p: 2.1 })); f.add(blob(C, B - 14, 5, 4.8, 0, { p: 2.1 })); f.add(bit(['111111111', '222222222'], C - 4, B - 11, 1)); f.add(bit(['11', '12', '12'], C + 2, B - 10, 1), null); f.add(bit(['..11111..', '..11111..', '111111111'], C - 5, B - 21, 2)); for (const x of [-2, 2]) f.p.set(C + x - (x > 0), B - 15, hex('#2E3646')); f.p.rect(C, B - 14, 2, 1, hex('#EE8F4A')); f.p.set(C, B - 5, hex('#5B6B80')); f.p.set(C, B - 8, hex('#5B6B80')); }],
  lantern: [[stone, '#FBE2A0'], (f) => { f.add(bit(['11111111', '22222222'], C - 4, B - 2, 0)); f.add(limb([[C, B - 2], [C, B - 8]], 1.8, 0)); f.add(bit(['1111111111', '.11111112.'], C - 5, B - 10, 0)); f.add(bit(['111111', '1AAAA2', '1AAAA2', '1AAAA2'], C - 3, B - 14, 0, { key: { A: [1, 1] } })); f.add(bit(['....11....', '..111111..', '1111111122'], C - 5, B - 18, 0)); f.glow = [0, -12]; }],
  well: [[stone, '#B8695F', wood, '#7FA5C9'], (f) => { for (const x of [-7, 6]) f.add(limb([[C + x, B - 7], [C + x, B - 19]], .9, 2), null); f.add(bit(['......11......', '....111111....', '..1111111111..', '11111111111122', '22222222222222'], C - 7, B - 24, 1)); f.add(limb([[C, B - 18], [C, B - 11]], .6, 2), null); f.add(bit(['1111', '1112', '.12.'], C - 2, B - 12, 3)); f.add(lathe([8, 9, 9, 9, 9, 9, 8, 8], C, B - 8, 0).mark((u, v, x, y) => ((y - B) % 3 === 0 || (x + ((y - B) / 3 | 0) * 3) % 6 === 0 ? 0 : -1))); f.p.rect(C - 7, B - 8, 14, 1, hex('#5E7186')); }],
  flowerbed: [[wood, LEAF, '#E98B9E', '#F6CF7A'], (f) => { for (const [x, h, m] of [[-7, 9, 2], [-3, 11, 3], [1, 9, 2], [5, 11, 3], [8, 8, 2]]) { f.add(limb([[C + x, B - 4], [C + x, B - h]], .7, 1), null); f.add(blob(C + x, B - h - 1, 2.4, 2.2, m, { p: 2, shine: false })); } f.add(blob(C, B - 5, 9, 2.6, 1, { p: 3 })); f.add(bit(['11111111111111111111', '12222222222222222222', '22222222222222222222'], C - 10, B - 4, 0)); }],
  birdhouse: [[wood, '#6E9A8E', '#4E3B34'], (f) => { f.add(limb([[C, B], [C, B - 13]], 1, 0), null); f.add(bit(['11111111', '11111112', '11111112', '11111112', '11111112', '22222222'], C - 4, B - 18, 0)); f.p.rect(C - 1, B - 17, 2, 3, hex('#4E3B34')); f.p.rect(C - 1, B - 13, 2, 1, hex('#8A6545')); f.add(bit(['.....11.....', '...111111...', '.1111111111.', '111111111122'], C - 6, B - 22, 1)); }],
  mill: [['#F4EDE2', '#B8695F', wood, '#FFFFFF'], (f) => { f.add(lathe([4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7, 8, 8], C, B - 16, 0)); f.add(bit(['...11...', '..1111..', '.111111.', '11111122'], C - 4, B - 20, 1)); f.add(bit(['1111', '1112', '1112', '1112', '1112'], C - 2, B - 5, 2)); for (const [a, b] of [[8, -8], [-8, -8], [8, 8], [-8, 8]]) { f.add(limb([[C, B - 17], [C + a, B - 17 + b]], .7, 2), null); f.add(limb([[C + a * .35 + b * .1, B - 17 + b * .35], [C + a, B - 17 + b]], 1.8, 3)); } f.add(blob(C, B - 17, 1.7, 1.7, 2, { p: 2, shine: false })); }],
  pond: [['#8FC1DC', '#C2E0EE', LEAF, '#F4B6C4'], (f) => { f.add(blob(C, B - 4, 11, 5, 0, { p: 2.2, shine: false }).mark((u, v, x, y) => ((y === B - 5 && x > C - 6 && x < C) || (y === B - 2 && x > C + 1 && x < C + 7) ? 1 : -1))); f.add(blob(C - 4, B - 3, 2.8, 1.6, 2, { p: 2, shine: false }), null); f.add(blob(C + 5, B - 6, 2.4, 1.4, 2, { p: 2, shine: false }), null); f.add(bit(['1.1', '111', '.1.'], C + 4, B - 9, 3), null); }],
  hive: [['#E9BE62', wood, '#6B4A2E'], (f) => { f.add(bit(['11111111111111', '22222222222222'], C - 7, B - 4, 1)); for (const x of [-5, 5]) f.add(limb([[C + x, B], [C + x, B - 2]], .8, 1), null); f.add(lathe([3, 5, 6, 6, 5, 6, 7, 7, 6, 7, 7, 7], C, B - 16, 0).mark((u, v, x, y) => ((y - B) % 4 === 0 ? 1 : -1))); f.p.rect(C - 1, B - 7, 3, 2, hex('#6B4A2E')); }],
  cart: [[wood, dark, '#EE8F4A', LEAF], (f) => { for (const x of [-5, 0, 5]) f.add(blob(C + x - 1, B - 11, 3, 2.6, 2, { p: 2 })); f.add(bit(['1111111111111111', '1222222222222222', '.11111111111112.', '.12222222222222.', '..2222222222222.'], C - 9, B - 10, 0)); f.add(limb([[C + 6, B - 9], [C + 12, B - 12]], .9, 1), null); f.add(blob(C - 3, B - 3, 3.6, 3.4, 1, { p: 2 })); f.add(blob(C - 3, B - 3, 1.3, 1.3, 0, { p: 2, shine: false }), null); f.add(limb([[C + 6, B - 5], [C + 7, B]], .9, 1), null); }],
  swing: [[wood, '#E07B6E'], (f) => { f.add(limb([[C - 9, B], [C - 7, B - 21]], 1, 0), null); f.add(limb([[C + 9, B], [C + 7, B - 21]], 1, 0), null); f.add(limb([[C - 9, B - 21], [C + 9, B - 21]], 1.1, 0)); for (const x of [-4, 4]) f.add(limb([[C + x, B - 20], [C + x, B - 7]], .5, 0), null); f.add(bit(['1111111111', '2222222222'], C - 5, B - 7, 1)); }],
  jack: [['#EC9A4E', '#7E9F5E', '#FBE08A'], (f) => { f.add(limb([[C, B - 11], [C + 2, B - 15]], 1.2, 1), null); f.add(blob(C, B - 6, 9, 6.6, 0, { p: 2.4 })); const y = hex('#FBE08A'); for (const x of [-5, 2]) { f.p.rect(C + x, B - 8, 3, 1, y); f.p.set(C + x + 1, B - 9, y); } f.p.rect(C - 4, B - 5, 8, 1, y); f.p.rect(C - 3, B - 4, 2, 1, y); f.p.rect(C + 1, B - 4, 2, 1, y); f.glow = [0, -6]; }]
};
export const DECOS = Object.keys(D);
export const decoPix = (k) => (D[k] ? once('d' + k, () => { const [pal, fn] = D[k], f = new Figure(pal.map((c) => ramp(hex(c))), mix(step(hex(pal[0]), -.36), hex('#3A2C34'), .5)); fn(f); const p = cut(f); p.glow = f.glow; return p; }) : null);

// ---------- 風景 ----------
const SKY = { dawn: ['#A9BEDB', '#CFCFE2', '#F0D6D0', '#F9E4CC'], day: ['#9CC9E6', '#B8D9EC', '#D2E7F0', '#EAF3F0'], dusk: ['#7E92BF', '#B79CB9', '#E8AEA2', '#F6D0A0'], night: ['#1D2946', '#263554', '#324367', '#43567A'] };
const LAND = [   // 遠山、近坡、草地、草的深色、樹、樹幹、路
  ['#B5D0BC', '#A3C98F', '#A9CF8C', '#8DB877', '#F2BFCB', '#9B7A66', '#E2CDA6'], ['#9CC3B0', '#86B97A', '#97C77C', '#7DAE66', '#6FA864', '#8C6B52', '#E0CA9D'],
  ['#CFB9A0', '#D9BC7E', '#CFC183', '#B7A565', '#DE9354', '#8A6550', '#DDC096'], ['#C9D8E4', '#E3EBF1', '#EDF3F6', '#D3DFE8', '#7E9C8E', '#7A6A62', '#DCE3E9']
];
export const night = (c) => mix(c, hex('#24335A'), .46);
const TINT = { dawn: (c) => mix(c, hex('#F3DCE0'), .12), day: null, dusk: (c) => mix(c, hex('#E9A07A'), .16), night };
export const tint = (tone) => TINT[tone];
export function farmBack(w, rows, { tone = 'day', season = 3 } = {}) {
  const L = layout(w, rows), p = new Pix(w, L.h), [far, near, grass, blade, leaf, trunk, road] = LAND[season].map(hex), sky = SKY[tone].map(hex), T = TINT[tone], mid = w >> 1, hz = HEAD - 26, r = seeded('farm' + season);
  p.rect(0, hz, w, L.h - hz, grass);
  // 遠山、近坡、樹
  for (let x = 0; x < w; x++) { const X = x - mid, a = Math.round(hz - 9 - 7 * Math.sin(X * .045 + 1.1) - 3 * Math.sin(X * .11)), b = Math.round(hz - 1 - 4 * Math.sin(X * .06 + 3.6)); p.rect(x, a, 1, hz - a, far); p.rect(x, b, 1, hz - b + 8, near); p.set(x, b, step(near, .04)); }
  const tree = (x, y, s) => { p.rect(x - 1, y - 3, 2, 4, trunk); if (season === 3) { for (let i = 0; i < 4; i++) { const n = 2 + i * s; p.rect(x - n, y - 13 * s / 1.4 + i * 3, n * 2, 3, i % 2 ? leaf : step(leaf, .05)); p.rect(x - n, y - 13 * s / 1.4 + i * 3, n * 2 - 2, 1, 0xFFFFFFFF); } } else { const R = 5 * s; for (let j = -R; j < R; j++) for (let i = -R; i < R; i++) if (i * i + j * j < R * R - 2) p.set(x + i, y - 4 - R + j, i + j > R * .55 ? step(leaf, -.07) : i + j < -R * .7 ? step(leaf, .05) : leaf); } };
  tree(mid + 24, hz + 4, 1.1); tree(mid + 54, hz + 6, 1.5); tree(mid + 42, hz + 2, 1); if (w > 150) { tree(mid - 72, hz + 5, 1.5); tree(mid + 78, hz + 4, 1.3); }
  cabin(p, mid - 40, hz + 9, season, tone);
  // 草
  for (let i = 0; i < w * (L.h - hz) / 90; i++) { const x = Math.floor(r() * w), y = hz + 12 + Math.floor(r() * (L.h - hz - 14)); p.set(x, y, blade); p.set(x + 1, y - 1, blade); if (season === 0 && i % 5 === 0) p.set(x + 3, y, hex('#FFFFFF')); if (season === 2 && i % 6 === 0) p.rect(x + 3, y, 2, 1, hex('#D98A4E')); }
  // 田的邊：一圈踩出來的土路和木樁
  const e = 4; p.rect(L.x0 - e, L.y0 - e + 2, TW * 6 + e * 2, rows * TH + e * 2 - 3, road); p.rect(L.x0 - e, L.y1 + e - 2, TW * 6 + e * 2, 1, step(road, -.08));
  for (const [x, y] of [[L.x0 - e, L.y0 - e + 2], [L.x0 + TW * 6 + e - 1, L.y0 - e + 2], [L.x0 - e, L.y1 + e - 2], [L.x0 + TW * 6 + e - 1, L.y1 + e - 2]]) p.set(x, y, grass);
  if (T) for (let i = 0; i < p.d.length; i++) if (p.d[i]) p.d[i] = T(p.d[i]);
  // 天空最後畫：不跟著染色
  const n = sky.length, top = hz + 6; for (let y = 0; y < top; y++) for (let x = 0; x < w; x++) if (!p.get(x, y)) { const f = y / top * n, i = Math.min(n - 1, Math.floor(f)), up = f - i > .7 && i < n - 1 && (x + y) % 2; p.set(x, y, sky[up ? i + 1 : i]); }
  if (tone === 'night') { for (let i = 0; i < w / 6; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * (hz - 22)); if (sky.includes(p.get(x, y))) p.set(x, y, hex('#E9EEF8')); } const m = hex('#F6EBC4'), mx = mid + 30, my = 27; for (let y = -5; y < 6; y++) for (let x = -5; x < 6; x++) if (x * x + y * y < 28 && (x - 3) ** 2 + (y + 1) ** 2 > 17) p.set(mx + x, my + y, m); }
  else { const c = tone === 'dusk' ? hex('#F9DFC8') : 0xFFFFFFFF; for (const [x, y, W] of [[-52, 26, 16], [-48, 24, 9], [-49, 27, 20], [14, 31, 12], [18, 30, 6]]) for (let i = 0; i < W; i++) if (sky.includes(p.get(mid + x + i, y))) p.set(mid + x + i, y, c); }
  if (tone === 'night') glow(p, mid - 37, hz + 1, 11);
  return { pix: p, L };
}
/** 夜裡的燈：周圍的顏色往暖黃靠 */
export function glow(p, cx, cy, R, c = hex('#FFD98A')) { for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = Math.hypot(x, y) / R; if (d >= 1) continue; const o = p.get(cx + x, cy + y); if (o) p.set(cx + x, cy + y, mix(o, c, (d < .45 ? .42 : d < .72 ? .26 : .12))); } }
function cabin(p, x, base, season, tone) {   // x＝左邊；牆 30 寬
  const wall = hex('#E9D5B5'), wl = hex('#D8BE98'), roof = season === 3 ? hex('#F7FAFC') : hex('#C07A68'), rs = step(roof, -.07), k = hex('#7A5A48');
  p.rect(x, base - 16, 30, 16, wall); for (let y = 3; y < 16; y += 4) p.rect(x, base - 16 + y, 30, 1, wl); p.rect(x + 29, base - 16, 1, 16, wl);
  p.rect(x + 21, base - 32, 4, 10, hex('#A98A7C')); p.rect(x + 20, base - 33, 6, 2, season === 3 ? roof : hex('#C2A596'));
  for (let i = 0; i < 12; i++) { const n = 34 - i * 2 + (i < 2 ? 2 : 0); p.rect(x + 15 - n / 2, base - 17 - i, n, 1, i % 3 === 0 ? rs : roof); } p.rect(x - 3, base - 16, 36, 1, step(roof, -.16));
  p.rect(x + 17, base - 11, 8, 11, k); p.rect(x + 18, base - 10, 6, 10, hex('#A9785A')); p.set(x + 22, base - 5, hex('#F1CC6D'));
  p.rect(x + 4, base - 12, 9, 8, k); p.rect(x + 5, base - 11, 7, 6, tone === 'night' ? hex('#FFE39A') : hex('#CFE3EE')); p.rect(x + 8, base - 11, 1, 6, k); p.rect(x + 5, base - 8, 7, 1, k);
}
