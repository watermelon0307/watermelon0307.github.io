// 像素人：一個 32×48 的小人，頭髮、眼睛、上衣、下身、配件都用程式排出來的像素畫；同一份設定在誰的手機上畫出來都一樣。
//
//   const spec = { hair:'bob', hc:3, skin:1, eye:'round', ec:0, top:'sailor', tc:2, low:'skirt', lc:1, acc:['glasses'], face:'smile' };
//   drawPixel(canvas, spec, { scale:4, pose:'stand'｜'wave'｜'hip'｜'sit'｜'bust' })     bust＝只有上半身（證件照）；不給 pose 就用 spec.pose
//   pixelPix(spec, pose) → Pix                                      要疊在別的像素畫上
//   fixPixel(任何東西) → 乾淨的 spec                                 別人的資料一律先過這一支
// 設定只有代號與色票編號，沒有任何文字或圖片。加新部件：在下面的表加一個；裝扮（outfit）與房間也用這一份。
import { Pix, hex, step, show } from '../mini/pix.mjs';

export const SKIN = ['#FBE6D8', '#F6D3BC', '#E8B899', '#C98F6C', '#9A6447', '#6E4532'];
export const DYE = ['#2B2A35', '#4B3A38', '#7A5642', '#B98A5A', '#E2C48A', '#E9E4DE', '#9DA7B8', '#5C6F9E', '#7FA3C7', '#6FA79A', '#C99AAE', '#B5515F', '#8C6BA8'];
export const CLOTH = ['#2C2F3A', '#F3F1EC', '#5B6B8C', '#A9BDD3', '#7E9B86', '#D9C9A8', '#C98B8F', '#8E3B46', '#C9A227', '#7D6A94', '#5A4A42', '#9AA0A8'];
export const IRIS = ['#3A2E2C', '#4F6FA3', '#4F8B78', '#A0633A', '#7A5AA6', '#B0485A', '#C7A23C'];

// ---------- 頭髮：bang 從第 11 列開始、20 格寬；side 兩側往下的長度；back 後面的髮 ----------
const B = {
  flat: ['aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aasaaasaaaasaaasaaaa', 'as.saas.sa.as.saa.sa', 'a...................a'.slice(0, 20)],
  part: ['aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaasaaaaaaaaaaa', 'aaaaaaas..saaaaaaaaa', 'aaaaaas....saaaaaaaa', 'aaaas.........saaaaa', 'aas.............saaa'],
  sweep: ['aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaasaa', 'aaaaaaaaaaaaaas..saa', 'aaaaaaaaaas.......sa', 'aasaaas............a'],
  messy: ['aaaaaaaaaaaaaaaaaaaa', 'aaasaaaaaasaaaaaaaaa', 'aaasaaaasaasaaaasaaa', 'aas.saas.sas.saas.aa', 'as...ss...s...as..sa', 'a..................a'],
  open: ['aaaaaaaaaaaaaaaaaaaa', 'aaaas..........saaaa', 'aaas............saaa', 'aas..............saa', 'as................sa', 'a..................a'],
  thin: ['aaaaaaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaaaaaaa', 'aasasaasasaasasaasaa', 'as.s.as.s.as.s.as.sa', 'a...................'.slice(0, 19) + 'a', 'a..................a'],
  buzz: ['saaaaaaaaaaaaaaaaaas', 's..................s', '....................']
};
export const HAIR = {
  bob: { n: '短鮑伯', b: 'flat', side: 9 }, short: { n: '清爽短髮', b: 'messy', side: 3 }, sweep: { n: '側分', b: 'sweep', side: 4 }, long: { n: '長直髮', b: 'flat', side: 12, back: 20 }, wave: { n: '長捲髮', b: 'part', side: 12, back: 19, wavy: 1 },
  twin: { n: '雙馬尾', b: 'thin', side: 5, tail: 2 }, pony: { n: '高馬尾', b: 'sweep', side: 4, pony: 1 }, bun: { n: '丸子頭', b: 'thin', side: 5, bun: 1 }, wolf: { n: '狼尾', b: 'messy', side: 7, back: 8, wavy: 1 }, middle: { n: '中分', b: 'open', side: 6 },
  mid: { n: '及肩', b: 'part', side: 11, back: 7 }, braid: { n: '麻花辮', b: 'flat', side: 5, tail: 1 }, buzz: { n: '平頭', b: 'buzz', side: 1 }, fluff: { n: '蓬蓬頭', b: 'messy', side: 9, back: 6, wavy: 1, big: 1 }
};
export const EYE = { round: '圓眼', sharp: '細長', sleepy: '想睡', happy: '笑眼', calm: '閉眼', star: '亮晶晶' };
export const FACE = { smile: '微笑', flat: '平靜', open: '開心', pout: '嘟嘴', cat: '貓嘴', shy: '害羞' };
export const TOP = { tee: '素 T', stripe: '條紋衫', shirt: '襯衫', hoodie: '連帽衣', sailor: '水手服', blazer: '西裝外套', knit: '高領毛衣', cardigan: '針織外套', haori: '羽織', coat: '長大衣', jersey: '運動外套', overall: '吊帶', cape: '斗篷', dress: '洋裝' };
export const LOW = { pants: '長褲', wide: '寬褲', short: '短褲', skirt: '百褶裙', long: '長裙', jeans: '牛仔褲', boots: '長靴', stripe: '條紋襪' };
export const ACC = { none: '沒有', glasses: '眼鏡', round: '圓框眼鏡', mask: '口罩', phones: '耳機', beret: '貝雷帽', cap: '棒球帽', beanie: '毛帽', ribbon: '髮帶', bow: '蝴蝶結', clip: '髮夾', cat: '貓耳', horn: '小角', halo: '光環', scarf: '圍巾', patch: '眼罩', flower: '花' };
export const POSE = { stand: '站著', wave: '揮手', hip: '叉腰', sit: '坐著' };
const HATS = ['beret', 'cap', 'beanie', 'cat', 'horn', 'halo', 'ribbon', 'bow'];
export const DEFAULT = { hair: 'short', hc: 0, skin: 0, eye: 'round', ec: 0, face: 'smile', top: 'hoodie', tc: 2, low: 'pants', lc: 0, acc: [] };
const has = (T, v) => typeof v === 'string' && Object.hasOwn(T, v), idx = (v, l, d) => (Number.isInteger(v) && v >= 0 && v < l.length ? v : d);
export function fixPixel(s) {
  const x = s && typeof s === 'object' ? s : {}, d = DEFAULT;
  return { hair: has(HAIR, x.hair) ? x.hair : d.hair, hc: idx(x.hc, DYE, d.hc), skin: idx(x.skin, SKIN, d.skin), eye: has(EYE, x.eye) ? x.eye : d.eye, ec: idx(x.ec, IRIS, d.ec), face: has(FACE, x.face) ? x.face : d.face, top: has(TOP, x.top) ? x.top : d.top, tc: idx(x.tc, CLOTH, d.tc), low: has(LOW, x.low) ? x.low : d.low, lc: idx(x.lc, CLOTH, d.lc), acc: (Array.isArray(x.acc) ? x.acc : []).filter((a) => has(ACC, a) && a !== 'none').slice(0, 3), ...(has(POSE, x.pose) && x.pose !== 'stand' ? { pose: x.pose } : {}) };
}
export const randomPixel = () => { const r = (n) => Math.floor(Math.random() * n), k = (T) => Object.keys(T)[r(Object.keys(T).length)]; return fixPixel({ hair: k(HAIR), hc: r(DYE.length), skin: r(3), eye: k(EYE), ec: r(IRIS.length), face: k(FACE), top: k(TOP), tc: r(CLOTH.length), low: k(LOW), lc: r(CLOTH.length), acc: [k(ACC)] }); };

const tones = (c) => { const b = hex(c); return { l: step(b, .07), a: b, s: step(b, -.075), d: step(b, -.17), k: step(b, -.3) }; };
/** 一列一列：half＝離中線幾格（中線在第 16 格左邊），可以給顏色函式 */
const rows = (p, y0, halves, c) => halves.forEach((w, i) => { for (let x = 16 - w; x < 16 + w; x++) p.set(x, y0 + i, typeof c === 'function' ? c(x, i, w) : c); });
const mirror = (p, pts, c) => { for (const [x, y] of pts) p.set(x, y, c).set(31 - x, y, c); };

export function pixelPix(spec, pose) {
  const s = fixPixel(spec), at = pose && pose !== 'bust' ? pose : s.pose || 'stand', S = tones(SKIN[s.skin]), H = tones(DYE[s.hc]), T = tones(CLOTH[s.tc]), L = tones(CLOTH[s.lc]), hair = HAIR[s.hair], W = tones('#F5F3EE'), ink = hex('#2A2430'), acc = new Set(s.acc), I = tones(IRIS[s.ec]);
  const p = new Pix(32, 48), put = (f) => { const q = new Pix(32, 48); f(q); q.outline((c) => step(c, -.27)); p.blit(q, 0, 0); }, shade = (R, w0 = 0) => (x, i, w) => (x < 16 - w + 1 + w0 ? R.s : x >= 16 + w - 2 - w0 ? R.s : R.a);
  // 後面的頭髮、尾巴
  put((q) => {
    if (hair.back) for (let i = 0; i < hair.back; i++) { const w = 10 + (hair.big ? 1 : 0) + (hair.wavy ? [0, 1, 1, 0][i % 4] : 0) - (i > hair.back - 3 ? i - hair.back + 3 : 0); for (let x = 16 - w; x < 16 + w; x++) q.set(x, 18 + i, (x + (hair.wavy ? i >> 1 : 0)) % 4 === 0 ? H.d : H.s); }
    if (hair.tail) for (const f of [-1, 1]) for (let i = 0; i < (hair.tail === 2 ? 22 : 16); i++) { const w = hair.tail === 2 ? [2, 3, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 2, 2, 1][i] : [2, 3, 3, 2][i % 4]; const cx = hair.tail === 2 ? 16 + f * (12 + Math.min(1, i / 5)) : 16 + f * 9, y = hair.tail === 2 ? 11 + i : 22 + i; for (let j = 0; j < w; j++) q.set(Math.round(cx - w / 2 + j), y, j === 0 ? H.s : hair.tail === 1 && (i + j) % 4 === 0 ? H.d : H.a); }
    if (hair.pony) for (let i = 0; i < 24; i++) { const w = [3, 5, 6, 6, 6, 6, 6, 6, 5, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 1, 1][i]; for (let j = 0; j < w; j++) q.set(25 - (w >> 1) + j + (i > 12 ? 1 : 0), 5 + i, j < 1 ? H.s : j === w - 1 ? H.d : H.a); }
    if (hair.bun) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y < 18) q.set(16 + x, 4 + y, x + y > 2 ? H.s : x + y < -3 ? H.l : H.a);
  });
  // 腿與下身
  if (at !== 'sit') put((q) => {
    const bare = ['short', 'skirt', 'stripe'].includes(s.low), leg = (R, y, n) => { for (let i = 0; i < n; i++) { q.rect(12, y + i, 3, 1, R.a).rect(17, y + i, 3, 1, R.a); q.set(12, y + i, R.s).set(19, y + i, R.s); } };
    if (s.low === 'long' || s.top === 'dress') rows(q, 36, s.top === 'dress' ? [6, 7, 7, 8] : [6, 6, 7, 7, 7, 8, 8, 8], (x, i, w) => ((x + 1) % 4 === 0 ? (s.top === 'dress' ? T : L).s : (s.top === 'dress' ? T : L).a));
    if (s.top === 'dress') leg(S, 40, 5); else if (bare) leg(S, 38, 7); else if (s.low !== 'long') leg(L, 37, 8); else leg(S, 44, 1);
    if (s.low === 'wide') { q.rect(10, 38, 5, 7, L.a).rect(17, 38, 5, 7, L.a); for (let y = 38; y < 45; y++) q.set(10, y, L.s).set(21, y, L.s).set(14, y, L.s).set(17, y, L.s); }
    if (s.low === 'short') { q.rect(11, 37, 4, 3, L.a).rect(17, 37, 4, 3, L.a); }
    if (s.low === 'skirt' || s.low === 'stripe') rows(q, 36, [6, 7, 7, 8], (x) => (x % 3 === 0 ? L.s : L.a));
    if (s.low === 'stripe') for (let y = 41; y < 45; y++) for (const x of [12, 17]) q.rect(x, y, 3, 1, y % 2 ? W.a : L.s);
    if (s.low === 'jeans') { q.rect(12, 43, 3, 1, L.l).rect(17, 43, 3, 1, L.l); q.set(13, 40, L.l).set(18, 41, L.l); }
    if (s.low === 'boots') { q.rect(11, 41, 4, 4, tones('#4A3A36').a).rect(17, 41, 4, 4, tones('#4A3A36').a); }
    const shoe = tones(s.low === 'boots' ? '#4A3A36' : '#3A3844'); q.rect(11, 45, 4, 2, shoe.a).rect(17, 45, 4, 2, shoe.a);
  });
  // 身體：手、上衣
  put((q) => {
    q.rect(14, 25, 4, 3, S.s); rows(q, 27, [4, 6, 6, 6, 6, 6, 6, 6, 6, 6], shade(T)); if (s.top === 'dress') rows(q, 27, [4, 6, 6, 6, 6, 5, 5, 6, 6, 7], shade(T));
    const arm = (x, f) => { for (let i = 0; i < 8; i++) { q.set(x, 29 + i, T.a).set(x + 1, 29 + i, T.a); q.set(f ? x + 1 : x, 29 + i, T.s); } q.rect(x, 36, 2, 2, S.a); }; arm(8, 0); arm(22, 1); q.set(9, 28, T.a).set(22, 28, T.a);
    const t = s.top, two = CLOTH[s.tc] === '#F3F1EC' ? tones('#5B6B8C') : W;
    if (t === 'tee') { q.rect(8, 33, 2, 3, S.a).rect(22, 33, 2, 3, S.a); q.rect(14, 27, 4, 1, S.a); }
    if (t === 'stripe') { for (const y of [29, 31, 33, 35]) q.rect(10, y, 12, 1, two.a); q.rect(14, 27, 4, 1, S.a); for (const y of [31, 33, 35]) q.rect(8, y, 2, 1, two.a).rect(22, y, 2, 1, two.a); }
    if (t === 'shirt') { q.rect(16, 28, 1, 9, T.s); for (const y of [30, 32, 34]) q.set(16, y, T.d); mirror(q, [[13, 27], [14, 27], [14, 28], [13, 28]], T.l); q.rect(15, 27, 2, 1, S.a); }
    if (t === 'hoodie') { rows(q, 26, [5, 5], T.s); q.rect(14, 26, 4, 2, S.s); mirror(q, [[14, 29], [14, 30], [14, 31]], W.a); rows(q, 33, [3, 4, 4], T.s); }
    if (t === 'sailor') { rows(q, 27, [6, 6, 5], tones('#33405C').a); mirror(q, [[10, 29], [11, 30], [12, 30], [13, 29]], tones('#33405C').a); q.rect(14, 27, 4, 1, S.a).rect(15, 28, 2, 1, S.a); const r = tones('#B5515F'); q.rect(15, 30, 2, 2, r.s); mirror(q, [[14, 30], [13, 31], [14, 31], [14, 32], [13, 33]], r.a); }
    if (t === 'blazer') { rows(q, 27, [2, 2, 2, 1, 1], W.a); q.rect(15, 28, 2, 5, tones('#8E3B46').a); mirror(q, [[13, 27], [13, 28], [13, 29], [14, 30], [14, 31]], T.l); q.set(16, 34, tones('#C9A227').a); }
    if (t === 'knit') { rows(q, 25, [3, 3, 3], T.l); for (let x = 11; x < 21; x += 2) q.rect(x, 29, 1, 7, T.s); }
    if (t === 'cardigan') { rows(q, 27, [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], W.a); q.rect(14, 27, 4, 1, S.a); mirror(q, [[13, 28], [13, 30], [13, 32], [13, 34]], T.l); }
    if (t === 'haori') { rows(q, 27, [3, 3, 2, 2, 1], W.a); q.rect(15, 27, 2, 2, S.a); mirror(q, [[12, 28], [13, 29], [13, 30], [14, 31], [15, 32]], T.l); q.rect(10, 33, 12, 2, T.d); mirror(q, [[7, 33], [7, 34], [7, 35], [8, 36], [7, 36]], T.a); }
    if (t === 'coat') { rows(q, 36, [7, 7, 7, 7, 7], shade(T)); q.rect(16, 28, 1, 13, T.d); mirror(q, [[13, 27], [12, 28], [13, 28], [14, 29]], T.l); for (const y of [31, 34]) mirror(q, [[14, y]], T.l); q.rect(9, 33, 14, 1, T.s); }
    if (t === 'jersey') { q.rect(16, 27, 1, 10, W.a); mirror(q, [[8, 30], [8, 31], [8, 32], [8, 33], [8, 34], [8, 35]], W.a); rows(q, 26, [3, 3], T.l); q.rect(15, 26, 2, 1, S.s); }
    if (t === 'overall') { rows(q, 27, [6, 6, 6, 6], W.a); q.rect(14, 27, 4, 1, S.a); mirror(q, [[12, 28], [12, 29], [12, 30]], T.a); rows(q, 31, [4], T.a); q.rect(8, 29, 2, 7, W.a).rect(22, 29, 2, 7, W.a); q.rect(14, 33, 4, 2, T.s); }
    if (t === 'cape') { rows(q, 27, [5, 7, 8, 9, 9, 9, 9, 9], (x, i, w) => (x === 16 - w || x === 15 + w || (x + 2) % 5 === 0 ? T.s : T.a)); q.rect(15, 28, 2, 2, tones('#C9A227').a); }
    if (t === 'dress') { rows(q, 27, [3, 2], W.a); q.rect(15, 27, 2, 1, S.a); q.rect(11, 32, 10, 1, T.d); }
    // 舉起來的手、叉腰的手：先擦掉垂著的，再畫新的
    const off = (x) => { if (t !== 'cape') q.rect(x, 28, 3, 9, 0); }, sleeve = t === 'overall' ? W : T, bare = t === 'tee' ? S : sleeve;
    if (at === 'wave') { off(22); [[22, 28], [22, 29], [23, 27], [23, 28], [24, 26], [24, 27]].forEach(([x, y]) => q.set(x, y, sleeve.a)); [[25, 25], [25, 26], [26, 24], [26, 25], [27, 23], [27, 24]].forEach(([x, y]) => q.set(x, y, bare.a)); q.rect(27, 20, 3, 3, S.a).set(28, 19, S.a); }
    if (at === 'hip') { off(7); off(22); mirror(q, [[9, 28], [8, 29], [9, 29], [7, 30], [8, 30]], sleeve.a); mirror(q, [[6, 31], [7, 31], [6, 32], [7, 32], [7, 33], [8, 33]], bare.a); mirror(q, [[8, 34], [9, 34]], S.a); }
    if (acc.has('scarf')) { const c = tones('#B5515F'); rows(q, 25, [5, 6, 5], c.a); q.rect(18, 28, 3, 6, c.a).rect(18, 32, 3, 1, c.s); }
  });
  // 頭
  put((q) => {
    rows(q, 9, [6, 8, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 8, 8, 7, 6, 4], (x, i, w) => (i > 14 ? S.s : S.a)); mirror(q, [[6, 18], [6, 19], [6, 20]], S.s);
    mirror(q, [[9, 22], [10, 22]], step(S.a, -.03, 0)); if (s.face === 'shy') mirror(q, [[8, 21], [9, 21], [10, 21], [9, 22]], hex('#E9A09C')); else if (s.skin < 3) mirror(q, [[9, 21], [10, 21]], hex('#F2BDB0'));
    const e = s.eye, w = 0xFFFFFFFF;
    if (e === 'round' || e === 'star') { for (const x of [10, 19]) { q.rect(x, 17, 3, 4, ink); q.rect(x, 19, 3, 2, I.a).set(x + 1, 19, I.k).rect(x, 17, 3, 1, ink); q.set(x + (x < 16 ? 0 : 0), 18, w); if (e === 'star') q.set(x + 2, 20, w).set(x + 1, 20, I.l); } }
    if (e === 'sharp') for (const [x, f] of [[9, 0], [19, 1]]) { q.rect(x, 18, 4, 1, ink).set(f ? x + 3 : x, 17, ink).rect(x + (f ? 0 : 1), 19, 3, 1, I.a).set(x + (f ? 1 : 2), 19, ink).set(x + (f ? 0 : 1), 19, w); }
    if (e === 'sleepy') for (const x of [10, 19]) { q.rect(x, 18, 3, 1, ink).rect(x, 19, 3, 1, I.a).set(x + 1, 19, I.k).rect(x, 20, 3, 1, I.s); }
    if (e === 'happy') mirror(q, [[10, 19], [11, 18], [12, 19]], ink); if (e === 'calm') mirror(q, [[10, 18], [11, 19], [12, 18]], ink);
    const m = s.face, r = hex('#B4555A'); if (m === 'smile') q.set(14, 22, r).rect(15, 23, 2, 1, r).set(17, 22, r); if (m === 'flat' || m === 'shy') q.rect(15, 23, 2, 1, r); if (m === 'open') q.rect(14, 22, 4, 1, r).rect(15, 23, 2, 1, hex('#E58C88')); if (m === 'pout') q.rect(15, 22, 2, 1, r).rect(15, 23, 2, 1, hex('#E58C88')); if (m === 'cat') { mirror(q, [[13, 22], [14, 23]], r); q.rect(15, 22, 2, 1, r); }
  });
  // 前面的頭髮
  put((q) => {
    if (s.hair === 'buzz') { rows(q, 7, [6, 8, 9, 9, 9], (x, i, w) => ((x + i) % 2 && i > 3 ? 0 : i < 2 ? H.a : H.s)); }
    else {
      const g = hair.big ? 1 : 0; rows(q, 5 - g, [5 + g, 7 + g, 9 + g, 10 + g, 10 + g, 10 + g, ...(g ? [11] : [])], (x, i, w) => (i > 1 && i < 4 && x > 9 && x < 16 ? H.l : x < 16 - w + 1 || x >= 15 + w ? H.s : H.a));
      B[hair.b].forEach((r, i) => [...r].forEach((c, x) => { if (c !== '.') q.set(6 + x, 11 + i, H[c]); }));
      for (let i = 0; i < hair.side; i++) { const w = i > hair.side - 3 ? 1 : 2, o = hair.wavy ? [0, -1, -1, 0][i % 4] : 0; for (let j = 0; j < w; j++) mirror(q, [[5 + j + o, 14 + i], [6 + j + o, 14 + i]], j ? H.a : H.s); }
    }
  });
  if (s.hair === 'braid' || s.hair === 'twin') put((q) => { const c = tones('#B5515F'); if (s.hair === 'twin') mirror(q, [[5, 11], [5, 12], [6, 11], [6, 12]], c.a); else mirror(q, [[7, 36], [6, 36], [8, 36]], c.a); });
  // 配件
  put((q) => {
    const c = tones(CLOTH[(s.tc + 5) % CLOTH.length]), g = tones('#C9A227');
    if (acc.has('phones')) { rows(q, 4, [6, 8], c.a); mirror(q, [[5, 16], [5, 17], [5, 18], [5, 19], [4, 16], [4, 17], [4, 18], [4, 19], [6, 7], [6, 6], [5, 8], [5, 9], [5, 10], [5, 11], [5, 12], [5, 13], [5, 14], [5, 15]], c.a); }
    if (acc.has('beret')) { rows(q, 2, [5, 8, 10, 11, 11, 10], (x, i, w) => (i === 5 ? c.d : x > 22 ? c.s : c.a)); q.set(16, 1, c.a); }
    if (acc.has('cap')) { rows(q, 3, [6, 8, 9, 10, 10, 10], (x, i) => (x === 15 ? c.s : c.a)); q.rect(5, 9, 16, 2, c.s); }
    if (acc.has('beanie')) { rows(q, 2, [5, 8, 9, 10, 10], c.a); rows(q, 7, [11, 11, 11], (x) => (x % 2 ? c.s : c.l)); q.rect(15, 0, 3, 2, c.l); }
    if (acc.has('ribbon')) rows(q, 8, [10, 10], (x, i) => (i ? c.s : c.a));
    if (acc.has('bow')) { mirror(q, [], c.a); q.rect(20, 4, 3, 4, c.a).rect(25, 4, 3, 4, c.a).rect(23, 5, 2, 2, c.d).set(20, 4, 0).set(27, 4, 0); }
    if (acc.has('cat')) { for (const [i, a, b] of [[1, 7, 8], [2, 7, 9], [3, 6, 10], [4, 6, 10], [5, 6, 11]]) for (let x = a; x <= b; x++) mirror(q, [[x, i]], x > a && x < b && i > 2 ? hex('#E9A9A4') : H.a); }
    if (acc.has('horn')) mirror(q, [[8, 5], [9, 5], [8, 4], [9, 4], [8, 3], [7, 3], [7, 2]], tones('#E9E4DE').s);
    if (acc.has('halo')) { rows(q, 1, [6], g.l); rows(q, 2, [6], (x, i, w) => (x < 12 || x > 19 ? g.a : 0)); }
    if (acc.has('clip')) q.rect(20, 11, 4, 1, g.a).rect(20, 13, 4, 1, g.a); if (acc.has('flower')) { const f = tones('#F3D6DA'); q.rect(21, 7, 3, 5, f.a).rect(20, 8, 5, 3, f.a).set(22, 9, g.a); }
  });
  const e = new Pix(32, 48), fr = tones('#4A4652').a;
  if (acc.has('glasses')) { for (const x of [8, 18]) for (let i = 0; i < 6; i++) e.set(x + i, 16, fr).set(x + i, 21, fr); for (let y = 17; y < 21; y++) for (const x of [8, 13, 18, 23]) e.set(x, y, fr); e.rect(14, 18, 4, 1, fr); }
  if (acc.has('round')) { for (const x of [8, 18]) { for (let i = 1; i < 5; i++) e.set(x + i, 16, fr).set(x + i, 21, fr); for (let y = 17; y < 21; y++) e.set(x, y, fr).set(x + 5, y, fr); } e.rect(14, 18, 4, 1, fr); }
  if (acc.has('mask')) { const m = tones('#EDEFF2'); rows(e, 21, [7, 7, 6, 5], (x, i) => (i === 1 ? m.s : m.a)); mirror(e, [[8, 20], [7, 19]], m.s); }
  if (acc.has('patch')) { e.rect(18, 17, 5, 4, ink); for (let i = 0; i < 7; i++) e.set(17 - i * 1.4, 16 - i * .5, ink); }
  p.blit(e, 0, 0);
  if (at === 'sit') {   // 坐著：上半身往下移，腿往前伸
    const q = new Pix(32, 48), g = new Pix(32, 48); q.blit(p, 0, 6); const skirt = ['skirt', 'long', 'stripe'].includes(s.low) || s.top === 'dress', R = s.top === 'dress' ? T : L, foot = tones(s.low === 'boots' ? '#4A3A36' : '#3A3844');
    for (const x of [11, 17]) g.rect(x, 41, 4, 4, ['short', 'skirt', 'stripe'].includes(s.low) || s.top === 'dress' ? S.a : L.a).rect(x, 44, 4, 3, foot.a).rect(x, 44, 4, 1, foot.l);
    if (skirt) rows(g, 40, [7, 8, 8], (x) => (x % 3 === 0 ? R.s : R.a)); else g.rect(10, 40, 12, 2, L.a);
    g.outline((c) => step(c, -.27)); q.blit(g, 0, 0); return pose === 'bust' ? q.crop(0, 6, 32, 34) : q;
  }
  return pose === 'bust' ? p.crop(0, 0, 32, 34) : p;
}
export function drawPixel(canvas, spec, { scale = 4, pose } = {}) { show(canvas, pixelPix(spec, pose), { css: scale }); return canvas; }
