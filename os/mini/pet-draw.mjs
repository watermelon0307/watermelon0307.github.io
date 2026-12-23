// 像素寵物怎麼畫。一張 56×56 的小圖，用幾個圓團、線條和手排的五官疊出來，所以會呼吸、眨眼、轉頭、換裝，不用一格一格存圖。
//
//   const spec = { sp: 'cat', coat: 0, stage: 2, wear: { head: 'beret' }, seed: 'x' };
//   drawPet(canvas, spec, performance.now(), { act: 'idle', css: 4 });     // 給頁面和桌面小組件
//   const pix = petFrame(spec, 'eat', t);                                  // 一格 Pix，自己疊到別的畫面上（房間、農場）
//
// spec 是很小的 JSON（種類、毛色、階段、穿戴），不含任何照片或文字；同一個 spec 在兩個人手機上畫出來一樣。
import { Pix, alpha, hex, mix, ramp, show, step } from './pix.mjs';
import { Figure, H, Part, W, bit, blob, lathe, limb } from './pix-shape.mjs';

export const CX = 28, GY = 51;                  // CX＝中線、GY＝腳踩的那條線
const white = 0xFFFFFFFF;

// ---------- 種類與毛色 ----------
// a 主色、b 肚子與臉、c 花紋、e 耳朵裡、k 外框、i 眼睛裡的光；x 另一塊花色
export const SPECIES = {
  cat: { name: '貓', line: '有自己的想法，但會坐在你們旁邊。', like: 'fish', coats: [
    { name: '橘子', a: '#F2B26B', b: '#FFF4E2', c: '#DB8E48', e: '#F3A9A0', k: '#5B3A2A', i: '#9A6234' }, { name: '霧灰', a: '#A9B7C9', b: '#F3F6FA', c: '#8C9DB4', e: '#F0B4B8', k: '#3B4557', i: '#5B7FA6' },
    { name: '燕尾', a: '#4F5568', b: '#F6F3EE', c: '#3D4252', e: '#D39AA2', k: '#22242F', i: '#D9B44A' }, { name: '三花', a: '#FBF3E6', b: '#FFFFFF', c: '#EBA663', x: '#5C5560', e: '#F3A9A0', k: '#5A4238', i: '#6E8B4F' }] },
  dog: { name: '狗', line: '你們一出現，牠就覺得今天很好。', like: 'sweetpotato', coats: [
    { name: '焦糖', a: '#F6DDB4', b: '#FFF9EE', c: '#C88A55', e: '#C88A55', k: '#5A3A28', i: '#8A5A3A' }, { name: '米格魯', a: '#FFF6E8', b: '#FFFFFF', c: '#B87443', x: '#4E4246', e: '#B87443', k: '#4B3630', i: '#7A5236' },
    { name: '可可', a: '#9A6B50', b: '#F0D9BE', c: '#7A503B', e: '#7A503B', k: '#3E2A24', i: '#C99A5B' }, { name: '雲朵', a: '#EDF0F4', b: '#FFFFFF', c: '#C5CEDA', e: '#C5CEDA', k: '#4C5667', i: '#5D7898' }] },
  rabbit: { name: '兔子', line: '話很少，耳朵都聽著。', like: 'carrot', coats: [
    { name: '雪', a: '#FBF8F4', b: '#FFFFFF', c: '#EADFD8', e: '#F5B8BC', k: '#6A5458', i: '#B4606C' }, { name: '奶茶', a: '#DDBE9E', b: '#FFF4E6', c: '#C7A17D', e: '#EFB3A8', k: '#5C4334', i: '#8A5F42' },
    { name: '荷蘭', a: '#6B6A78', b: '#FFFDFA', c: '#55545F', e: '#D8A2A6', k: '#33323C', i: '#8C8AA0' }, { name: '薄暮', a: '#C9BBDC', b: '#FAF6FF', c: '#B0A0C8', e: '#F2B7C8', k: '#54466A', i: '#7D68A4' }] },
  fox: { name: '狐狸', line: '會把找到的東西藏起來，再送給你們。', like: 'grape', coats: [
    { name: '赤狐', a: '#EE9455', b: '#FFF3E4', c: '#5D4640', e: '#5D4640', k: '#4E2F26', i: '#C98236' }, { name: '白狐', a: '#F5F8FB', b: '#FFFFFF', c: '#B9C8D8', e: '#B9C8D8', k: '#4A5870', i: '#6DA0C4' },
    { name: '銀狐', a: '#6F7787', b: '#EEF1F5', c: '#3C4150', e: '#3C4150', k: '#262A35', i: '#E2B65A' }] },
  hamster: { name: '倉鼠', line: '兩頰永遠比肚子先滿。', like: 'sunflower', coats: [
    { name: '布丁', a: '#F4C98B', b: '#FFF8EA', c: '#DBA25E', e: '#F0A9A0', k: '#63432E', i: '#7A5236' }, { name: '銀絲', a: '#F6F4F2', b: '#FFFFFF', c: '#A9A6AF', e: '#F0B4B8', k: '#575460', i: '#6E6B7A' },
    { name: '三線', a: '#B7AFA9', b: '#FBF7F2', c: '#7B716C', e: '#E3A9A4', k: '#453D3B', i: '#6B5C54' }] },
  penguin: { name: '企鵝', line: '走得很慢，所以每一步都很認真。', like: 'fish', coats: [
    { name: '夜海', a: '#4A5B7C', b: '#FFFDF8', c: '#F2A65A', e: '#F2A65A', k: '#27314A', i: '#7F9CC4' }, { name: '灰絨', a: '#A5AFBD', b: '#F8F7F4', c: '#8894A6', e: '#6B7484', k: '#424B5B', i: '#8894A6' },
    { name: '湖綠', a: '#5E9A96', b: '#FFFDF6', c: '#F4B66B', e: '#F4B66B', k: '#274846', i: '#8CC4BC' }] },
  dragon: { name: '小龍', line: '還不會噴火，只會打噴嚏。', like: 'pumpkin', coats: [
    { name: '湖水', a: '#8CC7BC', b: '#F6F2D8', c: '#F2C879', e: '#5FA39B', k: '#2F5653', i: '#3F7F78' }, { name: '莓果', a: '#E3A0AC', b: '#FFF1E6', c: '#F4D79A', e: '#C37686', k: '#69394A', i: '#A24E66' },
    { name: '夜空', a: '#7384B8', b: '#E9ECF8', c: '#F1D58A', e: '#5464A0', k: '#2C3560', i: '#F1D58A' }] },
  mist: { name: '霧靈', line: '清晨住進來的一小團霧。頭上的芽會慢慢長大。', like: 'strawberry', coats: [
    { name: '晨霧', a: '#DCE8F4', b: '#F8FBFE', c: '#8FBF8E', x: '#F4C2CC', e: '#C2D4E6', k: '#5D7694', i: '#6F95BC' }, { name: '晚霞', a: '#F6D5CF', b: '#FFF5F0', c: '#A3BF7F', x: '#F6E3A1', e: '#E9BDB8', k: '#8A5A62', i: '#C47C84' },
    { name: '薄荷', a: '#CBE9DC', b: '#F4FCF8', c: '#6FB08E', x: '#FFFFFF', e: '#AEDAC8', k: '#4C7D6B', i: '#5FA389' }] }
};
export const STAGES = ['幼年', '少年', '成年'];

// ---------- 五官 ----------
const EYES = {
  open: ['.KK.', 'KWKK', 'KKKK', 'KKIK', '.KK.'], wow: ['.KK.', 'KWWK', 'KWKK', 'KKIK', '.KK.'], blink: ['....', '....', '....', 'KKKK', '....'], half: ['....', '....', 'KKKK', 'KKIK', '.KK.'],
  happy: ['....', '....', '.KK.', 'K..K', '....'], sleep: ['....', '....', '....', 'K..K', '.KK.'], sad: ['....', '.KK.', 'KWKK', 'KWIK', '.KK.']
};
const MOUTH = {   // N 鼻子、K 線、R 嘴裡、T 舌頭
  cat: { calm: ['.NN.', 'K..K', '.KK.'], open: ['.NN.', 'KKKK', 'KRRK', '.KK.'], o: ['.NN.', '.KK.', '.KK.'], sad: ['.NN.', '.KK.', 'K..K'], chew: ['.NN.', '.KK.'] },
  dog: { calm: ['.NNNN.', '..NN..', 'K.KK.K', '.K..K.'], open: ['.NNNN.', '..NN..', 'KKKKKK', '.KTTK.', '..TT..'], o: ['.NNNN.', '..NN..', '..KK..', '..KK..'], sad: ['.NNNN.', '..NN..', '.KKKK.', 'K....K'], chew: ['.NNNN.', '..NN..', '.KKKK.'] },
  beak: { calm: ['.CC.', 'CCCC', '.cc.'], open: ['.CC.', 'CCCC', 'cRRc', '.cc.'], o: ['.CC.', 'CCCC', '.RR.', '.cc.'], sad: ['.CC.', 'CCCC', 'c..c'], chew: ['.CC.', 'CCCC'] },
  dot: { calm: ['K..K', '.KK.'], open: ['KKKK', 'KRRK', '.KK.'], o: ['.KK.', '.KK.'], sad: ['.KK.', 'K..K'], chew: ['.KK.'] },
  snout: { calm: ['N..N', '....', 'K..K', '.KK.'], open: ['N..N', '....', 'KKKK', 'WRRK', '.KK.'], o: ['N..N', '....', '.KK.', '.KK.'], sad: ['N..N', '....', '.KK.', 'K..K'], chew: ['N..N', '....', '.KK.'] }
};
function face(f, C, o) {   // o：{ x, y 兩眼中心, gap 半個眼距, eyes, mouth, kind, look, blush }
  const pal = { K: C.K, W: white, I: C.I, N: C.nose, R: C.red, T: C.tongue, C: C.beak?.b, c: C.beak?.s }, x = o.x + o.look;
  for (const s of [-1, 1]) f.draw(EYES[o.eyes] || EYES.open, (s < 0 ? x - o.gap - 2 : x + o.gap - 2), o.y - 2, pal);
  if (o.eyes === 'sad') { f.p.set(x - o.gap - 2, o.y - 3, C.K); f.p.set(x - o.gap - 1, o.y - 4, C.K); f.p.set(x + o.gap + 1, o.y - 3, C.K); f.p.set(x + o.gap, o.y - 4, C.K); }
  const m = MOUTH[o.kind][o.mouth] || MOUTH[o.kind].calm, w = Math.max(...m.map((r) => r.length)); f.draw(m, x - w / 2, o.y + (o.drop ?? 3), { ...pal, K: C.soft });
  if (o.blush !== false) for (const s of [-1, 1]) f.draw(['BBB', 'BBB'], (s < 0 ? x - o.gap - (o.wide ? 5 : 4) : x + o.gap + (o.wide ? 2 : 1)), o.y + 3, { B: C.blush });
}


// ---------- 每一種怎麼長 ----------
// 尺寸照階段：hw 頭的半寬、hh 頭高、bw 身體半寬、bh 身體高、up 頭往上抬多少（露出多少身體）、gap 眼距、y 眼睛離頭中心多遠
const SIZE = {
  cat: [[10, 15, 7, 9, 5, 5, 0], [11, 16, 8, 13, 8, 5, 0], [12, 17, 9, 17, 12, 6, 0]],
  dog: [[10, 15, 7, 9, 5, 5, -1], [11, 16, 8, 13, 8, 5, -1], [12, 17, 10, 17, 12, 6, -1]],
  rabbit: [[10, 14, 7, 9, 5, 5, 0], [11, 15, 8, 12, 7, 5, 0], [11, 16, 9, 15, 10, 6, 0]],
  fox: [[11, 14, 6, 9, 5, 5, 0], [12, 15, 8, 13, 8, 5, 0], [13, 16, 9, 17, 12, 6, 0]],
  hamster: [[11, 15, 10, 8, 3, 5, -1], [12, 16, 12, 10, 4, 6, -1], [13, 17, 13, 12, 6, 6, -1]],
  penguin: [[9, 14, 9, 10, 5, 4, 0], [10, 15, 10, 15, 9, 5, 0], [11, 16, 11, 19, 13, 5, 0]],
  dragon: [[10, 14, 7, 9, 5, 5, -1], [11, 15, 8, 13, 8, 5, -1], [12, 16, 10, 17, 12, 6, -1]],
  mist: [[10, 16, 10, 5, 2, 5, 1], [11, 19, 11, 6, 2, 5, 1], [12, 22, 12, 7, 2, 6, 1]]
};
const cache = new Map();
/** 把毛色變成一組一組的色階 */
function colors(sp, coat) {
  const key = sp + coat; if (cache.has(key)) return cache.get(key);
  const c = SPECIES[sp].coats[coat] || SPECIES[sp].coats[0], b = hex(c.b), K = hex(c.k), warm = hex('#EE8F8F');
  const C = { mats: [ramp(hex(c.a)), ramp(b), ramp(hex(c.c)), ramp(hex(c.e)), ramp(hex(c.x || c.c)), ramp(hex('#F2A65A'))], k: K, K: mix(K, hex('#1E1A24'), .45), I: hex(c.i), nose: sp === 'dog' || sp === 'fox' ? mix(K, hex('#1E1A24'), .3) : sp === 'dragon' ? step(hex(c.a), -.2) : hex('#D97F86'), soft: mix(K, b, .16), red: hex('#C95B62'), tongue: hex('#EE8A8F'), beak: ramp(hex(c.e)), blush: mix(sp === 'penguin' || sp === 'fox' || sp === 'rabbit' ? b : hex(c.a), warm, .45) };
  cache.set(key, C); return C;
}
const near = (u, v, x, y, rx, ry) => ((u - x) / rx) ** 2 + ((v - y) / ry) ** 2 < 1;

/** 身體：坐著的動物共用。belly 肚子多寬 */
function torso(f, S, o, { belly = .42, pat } = {}) {
  const n = S.bh, rows = []; for (let i = 0; i < n; i++) { const v = i / (n - 1); rows.push(Math.round(S.bw * (.64 + .36 * Math.sin(Math.min(1, v * 1.2) * Math.PI / 2))) - (i === n - 1 ? 1 : 0) + (o.squash && v > .45 ? 1 : 0)); }
  const q = lathe(rows, CX, GY - n + o.dy); q.mark((u, v, x, y) => (pat?.(u, v, x, y) ?? (Math.abs(u) < belly && v > -.75 ? 1 : -1))); f.add(q);
}
function paws(f, S, o, { m = 1, tip = m, back = 0, w = 3, gap = 1, h = Math.min(8, S.bh - 3) } = {}) {
  for (const s of [-1, 1]) f.add(blob(CX + s * (S.bw - 2), GY - 1.5 + o.dy, 3.2, 1.8, back, { p: 2, shine: false }));
  for (const s of [-1, 1]) { const x = s < 0 ? CX - gap - w : CX + gap, up = o.paw === s ? 2 : 0, q = new Part(x + w / 2, GY - h / 2, w / 2, h / 2); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) q.put(x + i, GY - h + j - up + o.dy, j === h - 1 ? 2 : 1, j > h - 4 ? tip : m); f.add(q); }
}
/** 尖耳朵。tall 高、wide 底的一半、lean 往外斜 */
function points(f, x, top, tall, wide, lean, { m = 0, tip, inner = 3, turn = 0 } = {}) {
  for (const s of [-1, 1]) {
    const ex = CX + s * x, q = new Part(ex, top, wide, tall), c = (j) => ex + s * (lean - j * lean / (tall + 1)) + (s < 0 ? turn : 0);
    for (let j = 0; j < tall + 3; j++) { const w = Math.min(wide, .6 + j * wide / tall); for (let X = Math.round(c(j) - w); X < Math.round(c(j) + w); X++) q.put(X, top - tall + 2 + j, s > 0 && X >= c(j) ? 2 : 1, tip != null && j < tall * .42 ? tip : m); }
    f.add(q, null);
    const p = new Part(ex, top, wide, tall); for (let j = Math.ceil(tall * .4); j < tall + 1; j++) { const w = Math.min(wide * .46, (j - tall * .3) * .6); for (let X = Math.round(c(j) - w); X < Math.round(c(j) + w); X++) p.put(X, top - tall + 2 + j, 1, inner); }
    f.add(p, null);
  }
}

const BUILD = {
  cat(f, C, S, o) {
    const x = CX + S.bw - 2, t = o.tail, k = S.i + 1; if (!o.lie) f.add(limb([[x - 2, GY - 3], [x + 5, GY - 2.6], [x + 8 + t * .4, GY - 6 - k * 1.6], [x + 5 + t, GY - 10 - k * 3]], (s) => 2.5 - s * .5).mark((u, v, X, Y) => -1));
    const own = o.coat === 0 || o.coat === 1; o.body(() => { torso(f, S, o, { pat: o.coat === 3 ? (u, v) => (u > .35 && v < .1 ? 2 : u < -.5 && v > .1 ? 4 : -1) : own ? (u, v) => (Math.abs(u) > .62 && Math.abs(((v + 1) * 2.2) % 1 - .5) < .17 ? 2 : Math.abs(u) < .42 && v > -.75 ? 1 : -1) : undefined }); paws(f, S, o); });
    points(f, S.hw - 4, o.top, 4 + S.i, 4, 1.7, { turn: o.ear });
    f.add(o.head().mark((u, v) => { const U = u - o.look / S.hw; if (near(U, v, 0, .54, .46, .42)) return 1; if (o.coat === 2 && Math.abs(U) < .13 && v > -.3) return 1; if (o.coat === 3) return U > .16 && v < -.02 ? 2 : U < -.38 && v < -.06 ? 4 : -1; if (own && v < -.5 && (Math.abs(U) < .07 || Math.abs(Math.abs(U) - .27) < .07)) return 2; if (own && Math.abs(u) > .8 && (Math.abs(v - .06) < .07 || Math.abs(v - .34) < .07)) return 2; return -1; }));
    face(f, C, { ...o.face, kind: 'cat' });
  },
  dog(f, C, S, o) {
    const x = CX + S.bw - 1, t = o.tail; if (!o.lie) f.add(limb([[x - 2, GY - 5], [x + 4, GY - 7], [x + 6 + t * .7, GY - 11 - S.i], [x + 3 + t, GY - 14 - S.i]], (s) => 2.4 - s * .6, o.coat === 1 ? 2 : 0));
    o.body(() => { torso(f, S, o, { belly: .5, pat: o.coat === 1 ? (u, v) => (Math.abs(u) > .5 && v < .3 ? 4 : 1) : undefined }); paws(f, S, o, { m: o.coat === 2 ? 1 : 0, tip: 1 }); });
    f.add(o.head({ p: 2.6 }).mark((u, v) => { const U = u - o.look / S.hw; if (near(U, v, 0, .5, .5, .5)) return 1; if (Math.abs(U) < .11 && v < .1) return 1; if ((o.coat === 0 && U > .14 && v < .22) || (o.coat === 1 && Math.abs(U) > .14 && v < .22)) return 2; return -1; }));
    for (const s of [-1, 1]) { const w = o.ear * (s < 0 ? 1 : 0), h = 5 + S.i; f.add(blob(CX + s * (S.hw - .5), o.top + h + 1 - w, 3.4, h, 3, { p: 2.6, top: .25, shine: false })); }
    for (const s of [-1, 1]) if (o.face.eyes === 'open') f.draw(['BB'], (s < 0 ? CX - S.gap - 1 : CX + S.gap - 1) + o.look, o.face.y - 4, { B: C.mats[1].b });
    face(f, C, { ...o.face, kind: 'dog', wide: true });
  },
  rabbit(f, C, S, o) {
    if (!o.lie) f.add(blob(CX + S.bw + 1, GY - 4, 3.4, 3.2, 1, { p: 2 }));
    o.body(() => { torso(f, S, o, { pat: o.coat === 2 ? (u, v) => (v < .1 ? 1 : 0) : undefined }); paws(f, S, o, { m: o.coat === 2 ? 1 : 1, back: o.coat === 2 ? 1 : 0 }); });
    const long = 9 + S.i * 2; for (const s of [-1, 1]) { const bend = s > 0 ? o.ear + (o.sad ? 5 : 0) : o.sad ? 5 : 0, x = CX + s * (S.hw * .42), ear = limb([[x, o.top + 3], [x + s * 1.2, o.top - long * .5], [x + s * (1.6 + bend * .8), o.top - long + 2 + Math.abs(bend) * 1.1]], (q) => 2.3 + Math.sin(q * Math.PI) * 1.1); f.add(ear, null); const inn = limb([[x + s * .2, o.top + 1], [x + s * 1.2, o.top - long * .5], [x + s * (1.6 + bend * .7), o.top - long + 5 + Math.abs(bend) * 1.1]], (q) => .8 + Math.sin(q * Math.PI) * .7, 3); f.add(inn, null); }
    f.add(o.head({ p: 2.3 }).mark((u, v) => { const U = u - o.look / S.hw; if (o.coat === 2) return Math.abs(U) < .3 - v * .16 || v > .42 ? 1 : 0; return near(U, v, 0, .56, .42, .4) ? 1 : -1; }));
    face(f, C, { ...o.face, kind: 'cat' });
  },
  fox(f, C, S, o) {
    const x = CX + S.bw - 2, t = o.tail, k = S.i; if (!o.lie) { const q = limb([[x - 1, GY - 3], [x + 6, GY - 5], [x + 9 + t * .5, GY - 12 - k * 2], [x + 5 + t, GY - 18 - k * 3]], (s) => 2 + Math.sin(Math.min(1, s * 1.15) * Math.PI) * (3 + k * .5)); q.each((i) => { if (q.s[i] > .7) q.m[i] = o.coat === 1 ? 2 : 1; }); f.add(q); }
    o.body(() => { torso(f, S, o, { belly: .46 }); paws(f, S, o, { m: 0, tip: 2, back: 2 }); });
    points(f, S.hw - 5, o.top + 1, 7 + S.i, 5, 2.6, { tip: 2, inner: 1, turn: o.ear });
    f.add(o.head({ p: 2, bot: .22 }).mark((u, v) => { const U = u - o.look / S.hw; return Math.abs(U) > .3 - v * .2 && v > .02 + Math.abs(Math.abs(U) - .62) * .5 || (v > .3 && Math.abs(U) < .5) ? 1 : -1; }));
    face(f, C, { ...o.face, kind: 'cat' });
  },
  hamster(f, C, S, o) {
    o.body(() => { const q = blob(CX, GY - S.bh * .62 + o.dy, S.bw + (o.squash ? 1 : 0), S.bh * .64, 0, { p: 2.4 }); q.mark((u, v) => (near(u, v, 0, .3, .62, .9) ? 1 : -1)); f.add(q); for (const s of [-1, 1]) f.add(blob(CX + s * (S.bw - 5), GY - 1 + o.dy, 2.4, 1.4, 3, { p: 2, shine: false })); });
    for (const s of [-1, 1]) { const x = CX + s * (S.hw - 4); f.add(blob(x, o.top + 1 - (s < 0 ? o.ear : 0) * .5, 3.3, 3.3, 0, { p: 2, shine: false }), null); f.add(blob(x, o.top + 1.6, 1.8, 1.8, 3, { p: 2, shine: false }), null); }
    f.add(o.head({ p: 2.5, top: .08 }).mark((u, v) => { const U = u - o.look / S.hw; if (near(Math.abs(U), v, .5, .5, .55, .52)) return 1; if (o.coat === 2 && (Math.abs(U) < .1 || Math.abs(Math.abs(U) - .42) < .07) && v < -.3) return 2; if (o.coat !== 1 && Math.abs(U) < .22 && v < -.42) return 2; if (o.coat === 1 && Math.abs(U) > .3 && v < -.25) return 2; return -1; }));
    face(f, C, { ...o.face, kind: 'cat', wide: true });
    if (!o.lie) for (const s of [-1, 1]) f.add(blob(CX + s * 3, GY - S.bh * .5 + 1 + o.dy - (o.paw === s ? 3 : 0), 2, 1.8, 1, { p: 2, shine: false }));
  },
  penguin(f, C, S, o) {
    for (const s of [-1, 1]) f.add(blob(CX + s * 4.5, GY - 1.3, 3.6, 1.9, 3, { p: 2, shine: false }));
    const wing = (s) => { const up = o.flap + (o.paw === s ? 4 : 0); return limb([[CX + s * (S.bw - 1), GY - S.bh * .82 + o.dy], [CX + s * (S.bw + 2 + up * .4), GY - S.bh * .5 + o.dy - up * .5], [CX + s * (S.bw + 2.6 + up), GY - S.bh * .24 + o.dy - up * 1.5]], (q) => 2.4 - q * .9); };
    o.body(() => { f.add(wing(-1)); f.add(wing(1)); const rows = [], n = S.bh; for (let i = 0; i < n; i++) { const v = i / (n - 1); rows.push(Math.round(S.bw * Math.sin(.62 + v * 1.75) * 1.02) + (o.squash && v > .5 ? 1 : 0)); } const q = lathe(rows, CX, GY - n - 1 + o.dy); q.mark((u, v) => (near(u, v, 0, .22, .7, 1.1) ? 1 : -1)); f.add(q); });
    f.add(o.head({ p: 2.2 }).mark((u, v) => { const U = u - o.look / S.hw; if (o.coat === 1) return near(Math.abs(U), v, .36, .2, .42, .6) ? 1 : v < -.35 ? 4 : -1; return near(Math.abs(U), v, .34, .3, .44, .62) || (v > .5 && Math.abs(U) < .7) ? 1 : -1; }));
    if (S.i < 2) f.draw([' K', 'K '], CX - 1, o.top - 2, { K: C.mats[0].b });
    face(f, C, { ...o.face, kind: 'beak' });
  },
  dragon(f, C, S, o) {
    const x = CX + S.bw - 1, t = o.tail, k = S.i; if (!o.lie) { f.add(limb([[x - 2, GY - 3], [x + 5, GY - 2.4], [x + 9, GY - 6], [x + 8 + t, GY - 11 - k * 2]], (s) => 3 - s * 1.8)); f.add(bit(['.1.', '112', '112', '.2.'], Math.round(x + 7 + t), GY - 15 - k * 2, 2), null); }
    for (const s of [-1, 1]) { const y = GY - S.bh + 3, up = o.flap; f.add(bit(k ? ['11......', '1211....', '122211..', '12222211', '1222222.', '.12.22..'] : ['11...', '1211.', '12221', '.1.2.'], s < 0 ? CX - S.bw - (k ? 6 : 3) : CX + S.bw - (k ? 2 : 2), y - 3 - up, 3, { flip: s < 0 ? false : true })); }
    o.body(() => { torso(f, S, o, { belly: .5, pat: (u, v) => (Math.abs(u) < .5 && v > -.8 ? 1 : -1) }); for (let y = GY - S.bh + 5; y < GY - 3; y += 3) for (let i = -3; i < 3; i++) f.p.set(CX + i, y + o.dy, C.mats[1].s); paws(f, S, o, { m: 0, tip: 0, w: 3, gap: 2, h: Math.min(6, S.bh - 4) }); });
    for (const s of [-1, 1]) f.add(limb([[CX + s * (S.hw * .45), o.top + 3], [CX + s * (S.hw * .6), o.top - 1], [CX + s * (S.hw * .5 + 1), o.top - 3 - k]], (q) => 1.9 - q * .8, 2), null);
    for (const s of [-1, 1]) f.add(bit(['11.', '121', '.21', '..1'], s < 0 ? CX - S.hw - 1 : CX + S.hw - 2, o.top + 5 - (s < 0 ? o.ear : 0), 3, { flip: s < 0 }), 'd');
    f.add(o.head({ p: 2.5 }).mark((u, v) => (near(u - o.look / S.hw, v, 0, .62, .62, .42) ? 1 : -1)));
    f.draw(['.A.', 'AAB', '.B.'], CX - 1, o.top, { A: C.mats[2].b, B: C.mats[2].s });
    face(f, C, { ...o.face, kind: 'snout', drop: 2, wide: true });
  },
  mist(f, C, S, o) {
    const y1 = GY - 3 + o.dy, n = S.hh + S.bh, rows = [], w = S.hw; for (let i = 0; i < n; i++) { const v = i / (n - 1); rows.push(Math.max(2, Math.round(w * (v < .5 ? Math.sqrt(1 - ((.5 - v) / .5) ** 2.1) : 1) + (v > .82 ? 1 : 0)))); }
    const q = lathe(rows, CX, y1 - n), ph = o.t / 260; q.cut((u, v, X, Y) => { const edge = y1 - 1.6 - Math.abs(Math.sin((X - CX + .5) * .42 + ph)) ** 3 * 3.4; return Y >= edge; }); q.mark((u, v) => (near(u - o.look / w, v, 0, .1, .62, .5) ? 1 : v > .72 ? 1 : -1)); f.add(q);
    const top = y1 - n, sway = o.tail * .5; f.add(limb([[CX, top + 1], [CX + sway * .4, top - 3], [CX + sway, top - 6 - S.i]], .8, 2), null);
    const lx = Math.round(CX + sway), ly = top - 7 - S.i; f.add(bit(['.11.', '1112', '.12.'], lx - 5, ly + 2, 2, { flip: false }), null); f.add(bit(['.11.', '1112', '.12.'], lx + 1, ly + 1, 2, { flip: true }), null);
    if (S.i === 1) f.add(bit(['.0.', '011', '112', '.2.'], lx - 1, ly - 2, 4), null); if (S.i === 2) { f.add(bit(['.00.00.', '0110110', '.11511.', '0115112', '.112112', '..2.22.'], lx - 3, ly - 4, 4, { key: { 5: [5, 1] } }), null); }
    for (const s of [-1, 1]) f.add(blob(CX + s * (w - .5), y1 - S.bh - 3 - (o.paw === s ? 3 : 0) + (s > 0 ? o.flap : 0), 2, 2.6, 0, { p: 2, shine: false }));
    face(f, C, { ...o.face, kind: 'dot', y: Math.round(y1 - n * .52), drop: 3, wide: true });
  }
};


// ---------- 穿戴 ----------
const INK = (c) => ramp(hex(c)), P = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? hex(v) : v]));
/** 帽子：rows、顏色、下緣要蓋住頭頂幾列、往旁邊多少 */
const HATS = {
  ribbon: [['.RR...RR.', 'RrrR.RrrR', 'RRrRKRrRR', 'RrRRKRRrR', '.RR...RR.'], P({ R: '#E48A9C', r: '#F6B3BF', K: '#C96A80' }), 4, 6],
  beret: [['.......k......', '....RRRRRRR...', '..RRrrrRRRRRR.', '.RRrrRRRRRRRRR', '.RRRRRRRRRRRdd', '..dddddddddd..'], P({ R: '#B8545C', r: '#CF7079', d: '#93404A', k: '#93404A' }), 4, -1],
  beanie: [['.....WW.....', '....WwwW....', '....WWWW....', '...GGGGGG...', '..GgGGgGGgG.', '.GGgGGgGGgGG', '.GGgGGgGGgGG', 'WWWWWWWWWWWW', 'wWWwWWwWWwWW'], P({ G: '#7FA59B', g: '#97BBB1', W: '#FBF6EC', w: '#E2D8C6' }), 4, 0],
  nightcap: [['....PPPP......', '..PPpPPPPP....', '.PPYPPPPpPPP..', '.PPPPPYPPPPPP.', 'PPpPPPPPPP.PPW', 'WWWWWWWWWWWWWW', 'wWWwWWwWWwW.WW'], P({ P: '#8A9AC9', p: '#A3B1DA', Y: '#F4DC9A', W: '#FBF6EC', w: '#E2D8C6' }), 4, 0],
  crown: [['Y....Y....Y', 'YY..YYY..YY', 'YYyYYYYYyYY', 'YRYyYBYyYRY', 'ddddddddddd'], P({ Y: '#F1CC6D', y: '#FBE3A0', d: '#D3A748', R: '#DD7B72', B: '#7FA5C9' }), 3, 0],
  wreath: [['..P...W...P...', '.PYP.WYW.PYP.W', '.gPggGWgGgPgWY', 'gGgGgg.gGgGggW'], P({ P: '#F0A6B4', W: '#FFFFFF', Y: '#F4CF72', g: '#8DB57C', G: '#6E9C62' }), 4, 0],
  party: [['....Y....', '...YyY...', '....B....', '...BWB...', '...BBR...', '..BBBBB..', '..RBBWB..', '.BBBRBBB.', '.BWBBBBR.'], P({ Y: '#F4CF72', y: '#FFF0C0', B: '#7FA5C9', W: '#FFFFFF', R: '#E48A9C' }), 3, 2],
  straw: [['.....SSSSSS.....', '....SsSSsSSS....', '....SSsSSsSS....', '....RRRRRRRR....', '.SSSsSSsSSsSSSS.', 'SsSSsSSsSSsSSsSS', '.dddddddddddddd.'], P({ S: '#EBCB8B', s: '#F7E0AE', R: '#C76B62', d: '#CDA767' }), 5, 0],
  pumpkinhat: [['.....gg.....', '....gg......', '..OodOOdOO..', '.OoOdOOdOOO.', 'OOoOdOOdOOOO', 'OOOOdOOdOOOO', '.ddddddddddd'], P({ O: '#EE9A4D', o: '#F9BE80', d: '#D07C34', g: '#7E9F5E' }), 5, 0],
  sunpin: [['..Y.Y..', '.YyYyY.', 'YyBBByY', '.YBbBY.', 'YyBBByY', '.YyYyY.', '..Y.Y..'], P({ Y: '#F2BE48', y: '#FAD978', B: '#7A5138', b: '#96684A' }), 6, 7]
};
function hat(f, S, p, key) { const w = HATS[key]; if (!w) return; const [rows, pal, dip, side] = w, n = Math.max(...rows.map((r) => r.length)), small = S.i === 0 && Math.abs(side) > 4 ? -1 : 0; f.draw(rows, Math.round(CX + side + small - n / 2), p.top + dip - rows.length, pal); rim(f, Math.round(CX + side + small - n / 2), p.top + dip - rows.length, rows, pal); }
/** 帽子下緣跟毛的交界：畫一條比帽子暗的線，才分得開 */
function rim(f, x0, y0, rows, pal) { const n = Math.max(...rows.map((r) => r.length)), at = (x, y) => rows[y]?.[x] && pal[rows[y][x]]; for (let x = -1; x <= n; x++) for (let y = 0; y <= rows.length; y++) { if (at(x, y)) continue; const c = at(x, y - 1) || at(x - 1, y) || at(x + 1, y); if (c && f.p.get(x0 + x, y0 + y)) f.p.set(x0 + x, y0 + y, mix(step(c, -.2), f.k, .35)); } }
function specs(f, S, p, key) {
  const x = CX + p.look, y = p.face.y, g = p.face.gap;
  if (key === 'glasses') { const F = hex('#7A5A42'); for (const s of [-1, 1]) f.draw(['.FFFF.', 'F....F', 'F....F', 'F....F', 'F....F', 'F....F', '.FFFF.'], x + s * g - 3, y - 3, { F }); for (let i = x - g + 3; i < x + g - 3; i++) f.p.set(i, y - 1, F); }
  if (key === 'shades') { const K = hex('#2B2D38'), w = hex('#6E7690'); for (const s of [-1, 1]) f.draw(['KKKKKK', 'KwwKKK', 'KwKKKK', '.KKKK.'], x + s * g - 3, y - 2, { K, w }); for (let i = x - g + 3; i < x + g - 3; i++) f.p.set(i, y - 2, K); }
}
function neck(f, S, p, key, y = p.top + S.hh, w = Math.round(S.bw * .8) + 1) {
  const bar = (rows, pal) => { for (let j = 0; j < rows.length; j++) for (let i = -w; i < w; i++) { const c = pal[rows[j][((i % rows[j].length) + rows[j].length) % rows[j].length]]; if (c) f.p.set(CX + i, y + j, c); } };
  if (key === 'scarf') { const pal = P({ R: '#D0726B', W: '#F8EBDD', d: '#AE5650' }); bar(['RRRW', 'RRRW', 'dddd'], pal); f.draw(['RRRR', 'RRRR', 'WWWW', 'RRRR', 'RRRR', 'W.W.'], CX + 2, y + 2, pal); }
  if (key === 'bandana') { const pal = P({ B: '#6F97B8', b: '#93B6D2', W: '#FFFFFF', d: '#527795' }); bar(['BbBB', 'dddd'], pal); f.draw(['BBWBBBWB', '.BBBWBB.', '..BWBB..', '...BB...'], CX - 4, y + 2, pal); }
  if (key === 'bowtie') { const pal = P({ N: '#5B6C97', n: '#8090BA', K: '#434F73' }); f.draw(['NN.....NN', 'NnNNKNNnN', 'NNNNKNNNN', 'NnNNKNNnN', 'NN.....NN'], CX - 4, y, pal); }
  if (key === 'bell') { const pal = P({ R: '#C9635C', Y: '#F1CC6D', y: '#FBE7AE', K: '#A97E2E' }); bar(['RRRR', 'RRRR'], pal); f.draw(['.YY.', 'YyYY', 'YKKY', '.YY.'], CX - 2, y + 1, pal); }
}
function behind(f, S, p, key) {
  const y = p.top + S.hh - 2, h = GY - y;
  if (key === 'cape') { const q = new Part(CX, y + h / 2, S.bw + 4, h / 2); for (let j = 0; j < h - 1; j++) { const w = Math.round(S.bw * .9 + (j / h) * (S.bw * .6 + 4)); for (let x = CX - w; x < CX + w; x++) q.put(x, y + j, x < CX - w + 2 ? 0 : x > CX + w - 4 ? 2 : 1, 6); } f.mats[6] = INK('#C25A5F'); f.add(q); }
  if (key === 'wings') { f.mats[6] = INK('#F4F0E6'); const w = ['..11....', '.1001...', '100011..', '1000111.', '11001111', '.1111122', '..122222', '....222.']; for (const s of [-1, 1]) f.add(bit(w, s < 0 ? CX - S.bw - 6 : CX + S.bw - 2, y - 1 - Math.round(p.flap), 6, { flip: s > 0 })); }
  if (key === 'pack') { f.mats[6] = INK('#B98655'); f.mats[7] = INK('#8FAE86'); f.add(blob(CX - S.bw + 1, y + h * .42, 5.5, Math.min(7, h * .42), 6, { p: 3 })); f.add(blob(CX - S.bw, y + h * .42 - 2, 5, 3, 7, { p: 3, shine: false })); }
}
function front(f, S, p, key) {   // 背帶、披風的結：壓在身體上
  const y = p.top + S.hh - 1;
  if (key === 'cape') f.draw(['RrrrrR', '.RYYR.'], CX - 3, y, P({ R: '#A9464C', r: '#C25A5F', Y: '#F1CC6D' }));
  if (key === 'pack') for (const s of [-1, 1]) for (let j = 0; j < Math.min(9, S.bh - 4); j++) f.p.set(CX + s * 5 - (s > 0 ? 1 : 0), y + j, hex('#9A6B3F'));
}

/** 一隻寵物的一格。o：{ eyes, mouth, look, dy, squash, tail, ear, flap, paw, nod, lie, sad, t } */
export function build(spec, o = {}) {
  const sp = BUILD[spec.sp] ? spec.sp : 'cat', C = colors(sp, spec.coat || 0), i = Math.max(0, Math.min(2, spec.stage | 0)), z = SIZE[sp][i], S = { i, hw: z[0], hh: z[1], bw: z[2], bh: z[3], up: z[4], gap: z[5] }, wear = spec.wear || {};
  const f = new Figure([...C.mats], C.k), p = { t: 0, look: 0, dy: 0, tail: 0, ear: 0, flap: 0, paw: 0, nod: 0, eyes: 'open', mouth: 'calm', ...o, coat: spec.coat || 0 }, misty = sp === 'mist';
  p.look = Math.round(p.look); p.top = GY - (p.lie ? 0 : S.up) - S.hh + p.dy + p.nod - (misty ? S.bh + 1 : 0); const cy = p.top + S.hh / 2;
  p.head = (q) => blob(CX, cy, S.hw, S.hh / 2, 0, { p: 2.45, ...q }); p.face = { x: CX, y: Math.round(cy + z[6]), gap: S.gap, eyes: p.eyes, mouth: p.mouth, look: p.look };
  p.body = (fn) => {
    if (p.lie) { const w = S.bw + 4, h = 4.6 + S.i * .8 + (p.squash ? .5 : 0); f.add(blob(CX + S.hw - 2, GY - h, w, h, 0, { p: 2.5 }).mark((u, v) => (v > .35 && u < .5 ? 1 : -1))); if (sp === 'cat' || sp === 'fox' || sp === 'dragon' || sp === 'dog') f.add(limb([[CX + S.hw + w - 5, GY - 4], [CX + S.hw + w - 2, GY - 1.8], [CX + S.hw - 2, GY - 1.6]], (s) => (sp === 'fox' ? 2.8 : 2) - s * .5)); return; }
    if (wear.back) behind(f, S, p, wear.back); fn(); if (wear.back) front(f, S, p, wear.back); if (wear.neck) neck(f, S, p, wear.neck);
  };
  if (misty && wear.back) behind(f, S, { ...p, top: p.top - 2 }, wear.back);
  BUILD[sp](f, C, S, p);
  if (misty && wear.neck) neck(f, S, p, wear.neck, GY - 3 + p.dy - S.bh - 2, S.hw);
  if (wear.face && !['sleep'].includes(p.eyes)) specs(f, S, p, wear.face); if (wear.head) hat(f, S, p, wear.head);
  f.S = S; f.at = p; return f;
}

// ---------- 道具 ----------
const PROP = {
  bowl: [['...FFFFFFFFFFFF...', '..FfFFFfFFFFfFFF..', '.BBBBBBBBBBBBBBBB.', '.BbbbBBBBBBBBBBdB.', '..BbbBBBBBBBBBdB..', '...dddddddddddd...'], P({ B: '#7FA5C9', b: '#A9C6E0', d: '#5E84A8', F: '#B98655', f: '#D4A878' })],
  ball: [['..RRR..', '.RrRWW.', 'RrRWWWR', 'RRWWWRR', 'RWWWRRd', '.WWRRd.', '..Rdd..'], P({ R: '#E07B6E', r: '#F6B0A5', W: '#FFF6E9', d: '#B75A50' })],
  bub3: [['.www.', 'w...w', 'w.W.w', 'w...w', '.www.'], P({ w: '#9CC7E4', W: '#FFFFFF' })], bub2: [['.w.', 'wWw', '.w.'], P({ w: '#9CC7E4', W: '#FFFFFF' })],
  heart: [['.H.H.', 'HhHHH', 'HHHHH', '.HHH.', '..H..'], P({ H: '#E48A9C', h: '#FBD0D8' })], zed: [['ZZZ', '..Z', '.Z.', 'Z..', 'ZZZ'], P({ Z: '#8FA6C4' })], dots: [['.....', 'D.D.D', '.....'], P({ D: '#8FA6C4' })],
  foam: [['...WW..WWW...', '.WWWwWWWwWWW.', 'WWwWWWWwWWWWW', '.sWWsWWWsWWs.'], P({ W: '#FFFFFF', w: '#EAF4FB', s: '#C6DDEC' })]
};
/** 吃的東西在碗裡是什麼顏色 */
const FEED = { meal: ['#B98655', '#D4A878'], carrot: ['#EE8F4A', '#F7B981'], strawberry: ['#D9545F', '#F08F92'], tomato: ['#DB5B4A', '#F2958A'], eggplant: ['#6E568F', '#9A83B8'], corn: ['#EFC75A', '#FBE39B'], melon: ['#E0626A', '#F49DA0'], pumpkin: ['#E8954A', '#F6BC85'], pudding: ['#E8A95A', '#F8D79B'], grape: ['#7F6AA8', '#A998CC'], spinach: ['#5F9159', '#8DBB7E'], cabbage: ['#9CC47F', '#CBE3AE'], daikon: ['#F1F0E6', '#FFFFFF'], turnip: ['#E9D7E6', '#FFFFFF'], potato: ['#CFA768', '#E8CC9A'], sweetpotato: ['#C07A6A', '#EBC07A'], sunflower: ['#8A6748', '#E9C46A'], fish: ['#8FA6BE', '#C6D5E3'], biscuit: ['#DDA15E', '#F3CB95'], jam: ['#C9445A', '#EE8595'], popcorn: ['#FBF0D0', '#FFFFFF'], soup: ['#D9A45A', '#9CC47F'] };
const put = (p, k, x, y, pal) => { const [rows, base] = PROP[k]; p.blit(spriteOf(k, rows, pal || base, pal ? pal.F : 0), Math.round(x), Math.round(y)); };
const made = new Map();
function spriteOf(k, rows, pal, tag) { const key = k + tag; let q = made.get(key); if (!q) { const w = Math.max(...rows.map((r) => r.length)); q = new Pix(w, rows.length); rows.forEach((r, y) => [...r].forEach((c, x) => { if (pal[c]) q.d[y * w + x] = pal[c]; })); if (/^b(owl|all)/.test(k)) { const big = new Pix(w + 2, rows.length + 2).blit(q, 1, 1); q = big.outline(step(pal.d, -.22)); } made.set(key, q); } return q; }
/** 木盆：蓋住身體下半部 */
function tub(p) {
  const A = ramp(hex('#C79A6A')), B = hex('#8E9AA6'), W = 40, x0 = CX - W / 2, y0 = GY - 13;
  for (let y = 0; y < 14; y++) { const w = Math.round(W / 2 - y * .28); for (let x = CX - w; x < CX + w; x++) { const edge = y === 0 ? A.l : (x - x0) % 6 === 5 ? A.s : x < CX - w + 2 ? A.l : x > CX + w - 4 ? A.s : A.b; p.set(x, y0 + y, y === 3 || y === 10 ? (x > CX + w - 4 ? step(B, -.12) : B) : edge); } p.set(CX - w - 1, y0 + y, A.k); p.set(CX + w, y0 + y, A.k); }
  for (let x = x0 - 0; x < x0 + W; x++) p.set(x, y0 - 1, A.k); for (let x = CX - 16; x < CX + 16; x++) p.set(x, GY + 1, A.k);
}

// ---------- 動作 ----------
/** 每個動作多長（毫秒）；0＝一直做 */
export const ACTS = { idle: 0, sleep: 0, sad: 0, walk: 0, happy: 1700, eat: 3000, play: 3600, wash: 3600, pat: 1500, no: 900 };
const noise = (seed, n) => { let a = n * 374761393; for (const c of String(seed)) a = Math.imul(a ^ c.codePointAt(0), 1274126177); a ^= a >>> 13; return ((Math.imul(a, 1103515245) >>> 8) & 0xFFFF) / 0xFFFF; };
/** 第 t 毫秒、這個動作做了 dt 毫秒時的姿勢 */
function pose(act, t, dt, seed, mood, up) {
  const o = { t: Math.floor(t / 160) * 160, tail: Math.round(Math.sin(t / 640) * 2), squash: Math.floor(t / 620) % 2 }, slot = Math.floor(t / 2600), r = noise(seed, slot), into = t % 2600, gap = 3200 + noise(seed, 1) * 1800;
  if (act === 'sleep') return { lie: true, eyes: 'sleep', squash: Math.floor(t / 1300) % 2, t: o.t };
  if (act === 'idle' || act === 'sad') {
    const low = act === 'sad' || mood === 'sad'; if (r < .42) o.look = (r < .21 ? -2 : 2) * (into < 120 || into > 1500 ? .5 : 1) * (into > 1620 ? 0 : 1); if (r > .8 && into < 340) o.ear = into % 170 < 85 ? 2 : 0;
    o.eyes = t % gap < 130 || (r > .7 && t % gap > 260 && t % gap < 380) ? 'blink' : low ? 'sad' : mood === 'half' ? 'half' : mood === 'happy' && r > .5 ? 'happy' : 'open'; o.mouth = low ? 'sad' : 'calm'; if (low) { o.sad = true; o.tail = -1; } return o;
  }
  if (act === 'walk') { const k = Math.floor(t / 150) % 4; return { ...o, dy: k % 2 ? -1 : 0, paw: k < 2 ? -1 : 1, look: 2, eyes: t % gap < 130 ? 'blink' : 'open', squash: 0 }; }
  if (act === 'happy') { const h = Math.abs(Math.sin(dt / 270 * Math.PI / 2)); return { ...o, dy: -Math.round(h * 5), squash: h < .2 ? 1 : 0, eyes: 'happy', mouth: 'open', tail: Math.round(Math.sin(dt / 90) * 3), flap: Math.round(h * 3), ear: h > .5 ? 1 : 0 }; }
  if (act === 'eat') return dt < 2300 ? { ...o, nod: 2 + Math.floor(dt / 170) % 2, eyes: dt < 260 ? 'wow' : 'happy', mouth: Math.floor(dt / 170) % 2 ? 'open' : 'chew', tail: Math.round(Math.sin(dt / 150) * 2) } : { ...o, eyes: 'happy', mouth: 'open' };
  if (act === 'play') { const x = Math.sin(dt / 520), hop = dt % 1040 < 260 ? Math.sin(dt % 1040 / 260 * Math.PI) : 0; return { ...o, look: Math.round(x * 2), dy: -Math.round(hop * 6), eyes: 'wow', mouth: 'open', paw: x > .5 ? 1 : x < -.5 ? -1 : 0, tail: Math.round(Math.sin(dt / 110) * 3), flap: hop > .3 ? 3 : 0 }; }
  if (act === 'wash') return { ...o, dy: -Math.max(0, 15 - up), look: Math.round(Math.sin(dt / 260) * 1.4), eyes: Math.floor(dt / 700) % 3 === 1 ? 'happy' : 'half', mouth: dt > 2400 ? 'open' : 'calm', ear: Math.floor(dt / 200) % 5 === 0 ? 2 : 0 };
  if (act === 'pat') return { ...o, nod: Math.floor(dt / 180) % 2, squash: 1, eyes: 'happy', mouth: 'calm', tail: Math.round(Math.sin(dt / 160) * 3), ear: 1 };
  if (act === 'no') return { ...o, look: Math.floor(dt / 110) % 2 ? 2 : -2, eyes: 'half', mouth: 'sad' };
  return o;
}
const frames = new Map();
function figure(spec, o) { const key = JSON.stringify([spec.sp, spec.coat, spec.stage, spec.wear, o]); let p = frames.get(key); if (!p) { p = build(spec, o).done(); if (frames.size > 220) frames.delete(frames.keys().next().value); frames.set(key, p); } return p; }
/** 一格畫面（56×56 的 Pix）。since：這個動作從什麼時候開始；mood：petMood().face；food：碗裡放什麼 */
export function petFrame(spec, act = 'idle', t = 0, { since = 0, mood = 'open', food = 'meal', shadow = true, props = true } = {}) {
  const dt = Math.max(0, t - since), z = (SIZE[spec.sp] || SIZE.cat)[spec.stage | 0], o = pose(act, t, dt, spec.seed || spec.sp, mood, z[4]), p = new Pix(W, H), half = z[2] + 5;
  if (shadow) { const w = act === 'sleep' ? half + 7 : half + (o.dy || 0) * .7, cx = act === 'sleep' ? CX + 5 : CX; for (let y = -1; y < 3; y++) for (let x = -Math.round(w - Math.abs(y - .5) * 3); x < Math.round(w - Math.abs(y - .5) * 3); x++) p.set(cx + x, GY + y, alpha(hex('#2A3650'), .16)); }
  p.blit(figure(spec, o), act === 'sleep' ? -4 : 0, 0);
  if (!props) return p;
  if (act === 'eat') { const c = FEED[food] || FEED.meal, eaten = Math.min(1, dt / 2300), rows = PROP.bowl[0].map((r, i) => (i > 1 ? r : i === 0 && eaten > .3 ? '' : i === 1 && eaten > .75 ? '....FF....FF......' : r)); p.blit(spriteOf('bowl' + (eaten > .75 ? 2 : eaten > .3 ? 1 : 0), rows, { ...PROP.bowl[1], F: hex(c[0]), f: hex(c[1]) }, food), CX - 10, GY - 4); }
  if (act === 'play') { const x = Math.sin(dt / 520), y = Math.abs(Math.cos(dt / 520 * 1.5)); put(p, 'ball', CX - 4.5 + x * 20, GY - 6 - y * 17); }
  if (act === 'wash') { tub(p); const top = GY - Math.max(15, z[4]) - z[1]; if (!spec.wear?.head && dt < 3000) put(p, 'foam', CX - 6, top - 1); for (let i = 0; i < 7; i++) { const k = (dt / 1500 + noise(7, i)) % 1; put(p, i % 3 ? 'bub2' : 'bub3', CX - 20 + noise(3, i) * 38 + Math.sin(dt / 300 + i) * 1.5, GY - 14 - k * 34); } }
  if (act === 'pat') for (let i = 0; i < 2; i++) { const k = dt / 900 - i * .45; if (k > 0 && k < 1) put(p, 'heart', CX + (i ? 12 : -17), GY - z[4] - 14 - k * 12); }
  if (act === 'sleep') for (let i = 0; i < 2; i++) { const k = (t / 2600 + i * .5) % 1; if (k < .85) put(p, 'zed', CX + 9 + k * 6 + i * 2, GY - z[1] - 2 - k * 12); }
  if (act === 'no') put(p, 'dots', CX + 12, GY - z[4] - z[1] + 2);
  return p;
}
/** 畫進 canvas。opt：{ act, since, mood, food, css 一格像素幾 CSS px（預設 4）, shadow, flip } */
export function drawPet(canvas, spec, t = 0, opt = {}) {
  let p = petFrame(spec, opt.act || 'idle', t, opt); if (opt.flip) p = new Pix(W, H).blit(p, 0, 0, { flip: true });
  return show(canvas, p, { css: opt.css || 4 });
}
/** 只要頭像大小：把一格裁到剛好（選單、分享卡片） */
export function petBust(spec, mood = 'open') { const p = build(spec, { eyes: mood, mouth: mood === 'happy' ? 'open' : 'calm' }).done(), b = p.box(); return p.crop(b.x, b.y, b.w, b.h); }
