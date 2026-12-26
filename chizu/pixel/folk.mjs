// 島民：頭頂長著小嫩芽、圓滾滾的小傢伙。34×30，腳底在第 27 列。習慣島和專注小島共用。
//   drawFolk({ kind:'sprout', color, hat, scarf }, 'read', 0) → Pix；ACTS[pose] = { n 幾格, ms 每格多久 }
import { Pix, rows, pad, box, oval, path, flip } from './grid.mjs';

export const FW = 34, FH = 30, FEET = 27;
export const ACTS = {
  idle: { n: 6, ms: 300 }, walk: { n: 4, ms: 150 }, sleep: { n: 4, ms: 640 }, happy: { n: 4, ms: 150 }, sit: { n: 4, ms: 420 },
  read: { n: 6, ms: 520 }, write: { n: 4, ms: 260 }, build: { n: 4, ms: 210 }, paint: { n: 4, ms: 340 }, sip: { n: 6, ms: 380 }, music: { n: 4, ms: 260 }, code: { n: 4, ms: 180 }, water: { n: 4, ms: 300 }, picnic: { n: 4, ms: 420 }, sweep: { n: 4, ms: 240 }, fish: { n: 4, ms: 520 }
};
/** at：在哪一座島容易遇見；ears 決定輪廓 */
export const FOLK = {
  sprout: { name: '小芽', color: '#F7EFDC', ears: 'none', cheek: '#F6B9A8', at: 'dawn', line: '頭上那片葉子，早上會朝著太陽。' },
  bunny: { name: '糯米', color: '#FBF7F2', ears: 'long', inner: '#F6C7C4', cheek: '#F6B9B4', at: 'dawn', line: '起得很早，但會再睡一下。' },
  owl: { name: '頁頁', color: '#C9AD8E', ears: 'tuft', belly: '#F2E5CF', cheek: '#E8A88C', beak: true, at: 'study', line: '一本書會看三遍，第三遍才翻到最後。' },
  hedgehog: { name: '栗子', color: '#EBD6B8', ears: 'spike', back: '#A9846A', cheek: '#EDA994', at: 'study', line: '把重點都貼在背上。' },
  frog: { name: '荷葉', color: '#A9CE97', ears: 'eyes', belly: '#EAF2D2', cheek: '#F0B49C', at: 'forest', line: '下雨天是牠的好天氣。' },
  deer: { name: '小榛', color: '#D9AE84', ears: 'deer', belly: '#F6E7D0', cheek: '#E99F86', at: 'forest', line: '記得每一棵樹種下的日子。' },
  sheep: { name: '棉棉', color: '#FFFDF8', ears: 'wool', face: '#EAD7C4', cheek: '#F0B4A6', at: 'moon', line: '數到第七隻就睡著了，第七隻是牠自己。' },
  bat: { name: '小夜', color: '#A79BC9', ears: 'bat', belly: '#D9D0EC', cheek: '#E3A6C0', at: 'moon', line: '晚上才出門散步。' },
  fox: { name: '楓糖', color: '#E8A66E', ears: 'point', belly: '#FFF4E2', cheek: '#F0937A', at: 'muse', line: '尾巴沾過每一種顏色。' },
  duck: { name: '檸檬', color: '#F7DC86', ears: 'curl', beak: true, cheek: '#F3AE86', at: 'muse', line: '走路時會自己打拍子。' },
  bear: { name: '可可', color: '#B58F72', ears: 'round', belly: '#EBD8BF', cheek: '#E09A84', at: 'fluff', line: '口袋裡永遠有零食，分你一半。' },
  cat: { name: '麻糬', color: '#F4E4CB', ears: 'point', belly: '#FFFDF6', cheek: '#F4AFA2', tail: true, at: 'fluff', line: '只在你專心的時候靠過來。' }
};
export const HATS = { straw: { name: '草帽', cost: 12 }, beret: { name: '貝雷帽', cost: 14 }, knit: { name: '毛線帽', cost: 16 }, flower: { name: '花圈', cost: 14 }, crown: { name: '小皇冠', cost: 36 }, chef: { name: '廚師帽', cost: 18 }, star: { name: '星星髮夾', cost: 10 }, scarf: { name: '圍巾', cost: 12 },
  phones: { name: '小耳機', only: 'focus' }, glasses: { name: '圓框眼鏡', only: 'focus' }, night: { name: '睡帽', only: 'focus' } };   // only：專注小島送的，商店不賣

const LEAF = '#8DBB74';
function top(g, L, m, cx, y, sway) {      // 耳朵畫在身體後面
  const e = L.ears, both = (s, mm = m.b, o) => { g.part(s, mm, o); g.part(flip(s, cx), mm, o); };
  if (e === 'long') { both(path([[cx - 5, y + 2, 4], [cx - 5 - sway, y - 6, 3]])); both(path([[cx - 5, y, 1], [cx - 5 - sway, y - 4, 1]]), m.in, { flat: true }); }
  else if (e === 'point') { both(rows(cx - 6, y - 2, [1, 1, 2, 3, 3, 4]).map(([a, b, c]) => [a, b, c])); both([[y + 1, cx - 7, cx - 6], [y + 2, cx - 7, cx - 5]], m.in, { flat: true }); }
  else if (e === 'round') { both(oval(cx - 6.5, y + 0.5, 3.4, 3.4)); both([[y, cx - 7, cx - 6], [y + 1, cx - 7, cx - 6]], m.in, { flat: true }); }
  else if (e === 'tuft') both([[y, cx - 7, cx - 6], [y + 1, cx - 7, cx - 5], [y + 2, cx - 7, cx - 4]]);
  else if (e === 'deer') { both(path([[cx - 7, y + 3, 3], [cx - 10, y + 1, 2]])); both([[y - 3, cx - 5, cx - 5], [y - 2, cx - 5, cx - 5], [y - 2, cx - 3, cx - 3], [y - 1, cx - 5, cx - 3], [y, cx - 4, cx - 4]], g.mat('#A98667'), { flat: true }); }
  else if (e === 'bat') both(rows(cx - 6, y - 3, [1, 2, 2, 3, 3, 4, 4]));
  else if (e === 'spike') { for (const [q, h] of [[-9, 11], [-9, 7], [-8, 3], [-5, 0], [0, -1], [5, 0], [8, 3], [9, 7], [9, 11]]) g.part(path([[cx + q * 0.6, y + h * 0.7 + 3, 5], [cx + q * 1.25, y + h - 1.5, 1]]), m.back, { dark: 1, light: 1 }); }
  else if (e === 'eyes') both(oval(cx - 4.5, y + 1, 3, 3));
}
/** look：FOLK 裡的 kind，加上 color、hat 可以換 */
export function drawFolk(look = {}, pose = 'idle', i = 0) {
  const L = { ...(FOLK[look.kind] || FOLK.sprout), ...Object.fromEntries(Object.entries(look).filter(([, v]) => v)) }, g = new Pix(FW, FH), M = (c) => g.mat(c), k = i % ACTS[pose].n;
  const m = { b: M(L.color), w: M(L.belly || '#FFFDF6'), k: M('#5A463F'), p: M(L.cheek), in: M(L.inner || L.cheek), leaf: M(LEAF), back: M(L.back || L.color), face: M(L.face || L.color), s: M('#FFFFFF') };
  const sit = ['sit', 'read', 'write', 'sip', 'code', 'picnic', 'fish', 'sleep'].includes(pose), low = pose === 'sleep' ? 3 : 0, hop = pose === 'happy' ? [0, -3, -4, -2][k] : pose === 'walk' ? [0, -1, 0, -1][k] : 0, breathe = pose === 'idle' && k > 2 ? 1 : (sit && k % 4 > 1 ? 1 : 0), cx = 17, by = FEET - 15 + hop + low + breathe + (sit ? 1 : 0), sway = [0, 0, 1, 1, 0, 0][k % 6];
  if (L.tail) g.part(path([[cx + 6, FEET - 3 + hop, 3], [cx + 10, FEET - 5 + hop, 3], [cx + 11, FEET - 9 + hop - sway, 2]]), m.b);
  if (L.ears === 'bat') { const u = pose === 'happy' && k % 2 ? -2 : 0; for (const s of [-1, 1]) g.part((s < 0 ? (x) => x : (x) => flip(x, cx))([[by + 6 + u, cx - 12, cx - 7], [by + 7 + u, cx - 12, cx - 7], [by + 8 + u, cx - 11, cx - 7], [by + 9 + u, cx - 9, cx - 7]]), M('#8A7DB0')); }
  top(g, L, m, cx, by, sway);
  // 身體：一顆飯糰，坐著時矮一格
  const body = pose === 'sleep' ? [5, 7, 8, 9, 9, 9, 10, 10, 9, 8] : sit ? [4, 6, 7, 8, 8, 8, 8, 9, 9, 9, 9, 8, 7] : [4, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 6], end = by + body.length;
  if (!sit) for (const s of [-1, 1]) { const lift = pose === 'walk' ? ((k === 0 && s < 0) || (k === 2 && s > 0) ? 1 : 0) : 0; g.part(box(cx + (s < 0 ? -6 : 2), Math.min(FEET - 1 + hop, end) - lift, 4, 2), m.b, { light: 0, dark: 1 }); }
  if (L.ears === 'wool') { for (const [a, b, r] of [[-7, 4, 3], [7, 4, 3], [-8, 8, 3], [8, 8, 3], [-4, 0, 3.4], [4, 0, 3.4], [0, -1, 3.6], [-6, 11, 3], [6, 11, 3]]) g.part(oval(cx + a - 0.5, by + b + 1, r, r), m.b, { dark: 1 }); }
  const id = g.part(rows(cx, by, body), m.b);
  if (L.face) g.part(oval(cx - 0.5, by + 6, 6.6, 4.4), m.face, { flat: true });
  else if (L.belly) { const n = pose === 'sleep' ? 6 : 9; g.dye(m.w, (x, y) => ((x + 0.5 - cx) / 5.6) ** 2 + ((y - by - n - 1) / 4.6) ** 2 < 1, [id]); }
  if (L.ears === 'point' && L.belly && look.kind === 'fox') g.dye(m.w, (x, y) => y - by >= 6 && Math.abs(x + 0.5 - cx) > 3.4 && y - by < 9, [id]);
  // 臉
  const down = ['read', 'write', 'code', 'fish'].includes(pose) ? 1 : 0, shut = pose === 'sleep' || (pose === 'idle' && k === 4) || (pose === 'sip' && k > 3), smile = pose === 'happy' || pose === 'music', ey = by + (L.ears === 'eyes' ? 1 : pose === 'sleep' ? 5 : 5) + down, gap = L.ears === 'eyes' ? 4 : 3;
  for (const s of [-1, 1]) { const x = s < 0 ? cx - gap - 2 : cx + gap; if (shut) { g.px(x, ey + 1, m.k, 0); g.px(x + 1, ey + 1, m.k, 0); } else if (smile) { const q = s < 0 ? x - 1 : x; g.px(q, ey + 1, m.k, 0); g.px(q + 1, ey, m.k, 0); g.px(q + 2, ey + 1, m.k, 0); } else { g.px(x, ey, m.k, 0); g.px(x + 1, ey, m.k, 0); g.px(x, ey + 1, m.k, 0); g.px(x + 1, ey + 1, m.k, 0); g.px(x, ey, m.s, 2); } g.px(s < 0 ? cx - 7 : cx + 6, by + 8 + down, m.p, 2); g.px(s < 0 ? cx - 6 : cx + 5, by + 8 + down, m.p, 2); }
  const my = by + 7 + down; if (L.beak) { const o = M('#EFA05C'); g.px(cx - 1, my, o, 2); g.px(cx, my, o, 2); g.px(cx - 1, my + 1, o, 1); g.px(cx, my + 1, o, 1); } else { g.px(cx - 1, my + 1, m.k, 0); g.px(cx, my + 1, m.k, 0); if (smile) g.px(cx - 1, my + 2, m.p, 1), g.px(cx, my + 2, m.p, 1); }
  wear(g, L, cx, by, m, sway, ey, gap); prop(g, pose, k, cx, by, m, M);
  return g.outline();
}
// 嫩芽一定在；戴帽子時從帽子上面冒出來
function wear(g, L, cx, by, m, sway, ey, gap) {
  const M = (c) => g.mat(c), h = L.hat; let y = by;
  if (L.scarf || h === 'scarf') { const s = M(L.scarfColor || '#DE8B7B'); g.part([[by + 10, cx - 8, cx + 7], [by + 11, cx - 8, cx + 7]], s, { light: 1, dark: 1, rim: true }); g.part(box(cx + 3, by + 11, 3, 4), s, { rim: true }); }
  if (h === 'straw') { const s = M('#E9C986'); g.part([[by + 1, cx - 9, cx + 8], [by + 2, cx - 9, cx + 8]], s, { light: 1, dark: 1, rim: true }); g.part(rows(cx, by - 3, [4, 5, 6, 6]), s); g.part(box(cx - 6, by, 12, 1), M('#D98873'), { flat: true }); y = by - 3; }
  if (h === 'beret') { const s = M('#C9787A'); g.part(rows(cx + 1, by - 2, [5, 7, 8, 7]), s, { rim: true }); y = by - 2; }
  if (h === 'knit') { const s = M('#8FB3D1'); g.part(rows(cx, by - 3, [4, 6, 7, 7, 8]), s, { rim: true }); g.part(box(cx - 8, by + 1, 16, 2), M('#F4F0E6'), { light: 1, dark: 0, rim: true }); y = by - 3; }
  if (h === 'flower') { const c = ['#F3B2B2', '#F7D98A', '#FFFFFF', '#C6B6E4', '#F3B2B2']; [-7, -4, 0, 3, 6].forEach((x, q) => { const s = M(c[q]), yy = by + [2, 0, -1, 0, 2][q]; for (const [a, b] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) g.px(cx + x + a, yy + b, s, 2); g.px(cx + x, yy, M('#E8A94F'), 2); }); y = by - 1; }
  if (h === 'crown') { const s = M('#F2C64F'); g.stamp(cx - 5, by - 4, ['s...s...s.', 's.s.s.s.s.', 'ssssssssss', 'sssrssrsss'], { s: [s, 2], r: [M('#DE7F86'), 2] }); y = by - 4; }
  if (h === 'chef') { const s = M('#FFFFFF'); g.part([...oval(cx - 4, by - 4, 3.6, 3.2), ...oval(cx + 3, by - 4, 3.6, 3.2), ...oval(cx - 0.5, by - 5, 4, 3.4)], s); g.part(box(cx - 5, by - 2, 10, 3), s, { rim: true }); y = by - 8; }
  if (h === 'star') { const s = M('#F2C64F'); g.stamp(cx + 3, by, ['..s..', 'sssss', '.sss.', '.s.s.'], { s: [s, 2] }); }
  if (h === 'phones') { const s = M('#6E7FA0'), c = M('#E8A08C'); g.part([[by - 1, cx - 5, cx + 4], [by, cx - 7, cx - 5], [by, cx + 4, cx + 6], [by + 1, cx - 8, cx - 7], [by + 1, cx + 6, cx + 7], [by + 2, cx - 9, cx - 8], [by + 2, cx + 7, cx + 8]], s, { flat: true }); for (const x of [cx - 10, cx + 7]) g.part(pad(x, by + 3, 3, 5, 1), c, { rim: true, light: 1, dark: 1 }); y = by - 1; }
  if (h === 'glasses') { const s = M('#C48A3F'); for (const x of [cx - gap - 4, cx + gap - 2]) for (const [a, b] of [[1, -2], [2, -2], [3, -2], [4, -2], [0, -1], [0, 0], [0, 1], [0, 2], [5, -1], [5, 0], [5, 1], [5, 2], [1, 3], [2, 3], [3, 3], [4, 3]]) g.px(x + a, ey + b, s, 1); for (let x = cx - gap + 2; x < cx + gap - 2; x++) g.px(x, ey, s, 1); }
  if (h === 'night') { const s = M('#A9B8DE'), w = M('#FFFDF6'); g.part([[by - 5, cx + 1, cx + 5], [by - 4, cx - 2, cx + 8], [by - 3, cx - 4, cx + 9], [by - 2, cx - 5, cx + 6], [by - 1, cx - 6, cx + 6], [by, cx - 7, cx + 6]], s, { rim: true }); g.part(box(cx + 8, by - 3, 3, 5), s, { rim: true }); g.part(oval(cx + 9, by + 3, 2, 2), w, { rim: true }); g.part(box(cx - 8, by + 1, 16, 2), w, { light: 1, dark: 0, rim: true }); y = by - 4; }
  if (L.ears === 'eyes' && !h) y = by;
  if (h !== 'chef') { const l = m.leaf, a = sway ? 1 : 0; g.px(cx - 1, y - 1, l, 1); g.px(cx - 1, y - 2, l, 1); g.stamp(cx - 5 + a, y - 5, ['lll.....', 'dlll..ll', '.ddl.lld', '....d...'].map((r) => r), { l: [l, 3], d: [l, 2] }); }
}
// 手上的東西：看得出在做什麼
function prop(g, pose, k, cx, by, m, M) {
  const paw = (x, y) => g.part(box(x, y, 3, 2), m.b, { light: 0, dark: 0, rim: true }), low = FEET;
  if (pose === 'read') { const c = M('#8FA9CF'), p = M('#FFFDF4'); g.part(box(cx - 7, by + 10, 14, 5), c, { light: 0, dark: 1, rim: true }); g.part(box(cx - 6, by + 9, 5, 5), p, { flat: true }); g.part(box(cx + 1, by + 9, 5, 5), p, { flat: true }); for (const y of [by + 10, by + 12]) for (const x of [-5, -4, -3, 2, 3, 4]) g.px(cx + x, y, p, 1); if (k === 3) g.part(path([[cx, by + 13, 1], [cx + 1, by + 7, 1]]), p, { flat: true }); if (k === 4) g.part(path([[cx - 1, by + 13, 1], [cx - 3, by + 8, 1]]), p, { flat: true }); paw(cx - 8, by + 11); paw(cx + 5, by + 11); }
  if (pose === 'write') { g.part(box(cx - 11, low - 4, 22, 2), M('#C99C70'), { light: 1, dark: 0, rim: true }); g.part(box(cx - 10, low - 2, 2, 2), M('#C99C70'), { flat: true }); g.part(box(cx + 8, low - 2, 2, 2), M('#C99C70'), { flat: true }); g.part(box(cx - 5, low - 5, 9, 1), M('#FFFDF4'), { flat: true }); const x = cx + 1 + (k & 1); g.part(path([[x, low - 6, 1], [x + 3, low - 10, 1]]), M('#E3A24F'), { flat: true }); paw(x, low - 7); g.px(cx - 8, low - 6, M('#D98873'), 2); g.px(cx - 8, low - 5, M('#D98873'), 2); g.px(cx - 7, low - 5, M('#D98873'), 1); }
  if (pose === 'code') { g.part(box(cx - 11, low - 4, 22, 2), M('#C99C70'), { light: 1, dark: 0, rim: true }); g.part(box(cx - 10, low - 2, 2, 2), M('#C99C70'), { flat: true }); g.part(box(cx + 8, low - 2, 2, 2), M('#C99C70'), { flat: true }); g.part(pad(cx - 6, low - 11, 12, 7, 1), M('#B9C3D6'), { rim: true, light: 1, dark: 1 }); g.px(cx - 1, low - 8, M('#FFFFFF'), 2); g.px(cx, low - 8, M('#FFFFFF'), 2); if (k & 1) g.px(cx + 8, by + 3, M('#8FC4C0'), 2); paw(cx - 9, low - 5 - (k & 1)); paw(cx + 6, low - 6 + (k & 1)); }
  if (pose === 'build') { const up = k < 2; g.part(path(up ? [[cx + 8, by + 8, 2], [cx + 10, by + 1, 2]] : [[cx + 8, by + 9, 2], [cx + 12, by + 10, 2]]), M('#C99C70'), { flat: true }); g.part(up ? box(cx + 7, by - 1, 6, 3) : box(cx + 11, by + 8, 3, 5), M('#9AA6B8')); paw(cx + 6, by + 8); g.part(box(cx - 13, low - 4, 5, 4), M('#D8B07F'), { dark: 1 }); if (k === 2) { g.px(cx + 9, by + 13, M('#F2C64F'), 3); g.px(cx + 13, by + 14, M('#F2C64F'), 3); } }
  if (pose === 'paint') { g.part(path([[cx + 7, by + 15, 1], [cx + 9, by + 1, 1]]), M('#B98B62'), { flat: true }); g.part(path([[cx + 13, by + 15, 1], [cx + 11, by + 1, 1]]), M('#B98B62'), { flat: true }); g.part(box(cx + 6, by + 2, 8, 8), M('#FFFDF4'), { rim: true, light: 0, dark: 1 }); g.px(cx + 8, by + 7, M('#8DBB74'), 2); g.px(cx + 9, by + 7, M('#8DBB74'), 2); g.px(cx + 10, by + 6, M('#8DBB74'), 2); g.px(cx + 11, by + 4, M('#F2C64F'), 2); if (k > 1) g.px(cx + 8, by + 4, M('#A9CBE0'), 2); g.part(path([[cx + 3, by + 10, 1], [cx + 6, by + 6 + (k & 1), 1]]), M('#D98873'), { flat: true }); paw(cx + 2, by + 10); }
  if (pose === 'sip') { const up = k > 1 && k < 5, y = up ? by + 8 : by + 11; g.part(box(cx - 3, y, 6, 5), M('#FFFDF4'), { rim: true, dark: 1 }); g.px(cx + 3, y + 1, M('#FFFDF4'), 1); g.px(cx + 3, y + 3, M('#FFFDF4'), 1); if (!up) { g.px(cx - 1 + (k & 1), y - 2, M('#FFFFFF'), 1); } paw(cx - 6, y + 2); paw(cx + 4, y + 2); }
  if (pose === 'music') { const c = M('#D49A63'); g.part([...oval(cx - 3, by + 12, 4, 3.4), ...oval(cx + 1, by + 11, 3, 2.8)], c, { rim: true }); g.part(path([[cx + 3, by + 10, 2], [cx + 10, by + 6, 2]]), M('#A87850'), { flat: true }); g.px(cx - 2, by + 12, m.k, 0); g.px(cx - 1, by + 12, m.k, 0); paw(cx - 6 + (k & 1), by + 10); paw(cx + 6, by + 7); }
  if (pose === 'water') { const c = M('#8FB3D1'); g.part(box(cx + 5, by + 8, 6, 5), c, { rim: true }); g.part(path([[cx + 11, by + 10, 1], [cx + 13, by + 7, 1]]), c, { flat: true }); paw(cx + 4, by + 9); const w = M('#A9D6EA'); for (const [a, b] of [[12, 9], [13, 11], [12, 13], [13, 15]]) if ((b + k) % 2 === 0) g.px(cx + a, by + b - 1, w, 2); }
  if (pose === 'picnic') { const a = M('#F0B7A8'), b = M('#FFFDF4'); for (let y = 0; y < 2; y++) for (let x = -12; x < 12; x++) g.px(cx + x, low - 1 + y, ((x + 20 >> 1) + y) % 2 ? a : b, 2); g.part(rows(cx + 8, low - 5, [1, 2, 3, 3]), M('#F2D9A0'), { rim: true }); if (k > 1) { g.part(rows(cx, by + 9, [1, 2, 3]), M('#F2D9A0'), { rim: true }); paw(cx - 5, by + 10); paw(cx + 2, by + 10); } }
  if (pose === 'sweep') { const s = [0, 1, 2, 1][k]; g.part(path([[cx + 8, by + 3, 1], [cx + 9 + s, by + 11, 1]]), M('#B98B62'), { flat: true }); g.part(rows(cx + 10 + s, by + 11, [1, 2, 3, 3]), M('#E3C27F'), { rim: true }); paw(cx + 6, by + 7); }
  if (pose === 'fish') { g.part(path([[cx + 4, by + 10, 1], [cx + 12, by + 1, 1]]), M('#B98B62'), { flat: true }); for (let y = by + 2; y < by + 12 + (k & 1); y++) g.px(cx + 13, y, M('#E8EEF0'), 2); g.px(cx + 13, by + 12 + (k & 1), M('#DE8B7B'), 2); paw(cx + 3, by + 10); }
}
