// 田裡的人和動物。人是 20×30 的小圖：頭身比接近真人、眼睛只有一點，不畫表情。
// person(樣子, 姿勢, 方向, 第幾格)：姿勢 idle walk water dig lift sit；方向 d 正面、u 背面、r 側面（往左就翻過來）。
import { Px, ramp, col, mix, hashOf } from './px.mjs';
import { WHITE, GOLD, ORANGE, TAN } from './plants.mjs';

const SKIN = [ramp('#C98E74', '#EBBB9C', '#F8D8C0'), ramp('#B97C5E', '#DDA783', '#F0C8A6'), ramp('#94603F', '#BC8560', '#D9A981'), ramp('#6B4433', '#8F6048', '#B08064'), ramp('#D3A08E', '#F3CDBB', '#FDE6DA')];
const HAIR = [ramp('#23232E', '#363746', '#565A70'), ramp('#3A2A28', '#5A4038', '#82614F'), ramp('#6B4634', '#936549', '#BC8D69'), ramp('#8A4A34', '#B56C46', '#D69866'), ramp('#A8823F', '#D3AE62', '#EFD698'), ramp('#6E7480', '#9BA2AD', '#C9CED4'), ramp('#3F5470', '#617CA0', '#92ABC8'), ramp('#8A5468', '#B87E92', '#DBAEBB')];
const CLOTH = [ramp('#5B7490', '#7D99B6', '#A9C0D4'), ramp('#5C7D66', '#82A587', '#AFC9AD'), ramp('#99573E', '#C67F5A', '#E3A985'), ramp('#A87C35', '#D3A953', '#EBCB85'), ramp('#6A4F72', '#906F98', '#B99CBE'), ramp('#B3A68E', '#DDD2BB', '#F4ECDC'), ramp('#343F5C', '#4E5E82', '#7889AA'), ramp('#A4596B', '#CD8492', '#E8B0B6')];
const DENIM = ramp('#3E5371', '#5B7597', '#86A0BD');
export const LOOK = { skin: SKIN.length, hair: 7, hue: HAIR.length, top: CLOTH.length, cut: 4, hat: 5 };
export const LOOKS = { hair: ['短髮', '側分', '鮑伯', '長髮', '丸子頭', '馬尾', '捲髮'], cut: ['毛衣', '吊帶褲', '背心', '長裙'], hat: ['不戴', '草帽', '毛帽', '頭巾', '漁夫帽'] };
export const swatch = { skin: SKIN.map((c) => c[1]), hue: HAIR.map((c) => c[1]), top: CLOTH.map((c) => c[1]) };
/** 沒有自己選過樣子的人：從編號算一個，永遠一樣 */
export function lookOf(id) { const h = hashOf(id), n = (k, m) => Math.floor(h / k) % m; return { skin: [0, 4, 0, 1, 4, 2, 0, 1][n(1, 8)], hair: n(8, 7), hue: [0, 0, 1, 1, 2, 3, 2, 6][n(56, 8)], top: n(448, 8), cut: n(3584, 4), hat: 0 }; }
export const packLook = (l) => [l.skin, l.hair, l.hue, l.top, l.cut, l.hat].map((x) => (x || 0).toString(36)).join('');
export function readLook(code, id) { if (typeof code !== 'string' || !/^[0-9a-z]{6}$/.test(code)) return lookOf(id); const [skin, hair, hue, top, cut, hat] = [...code].map((c) => parseInt(c, 36)), ok = (v, m) => (v < m ? v : 0); return { skin: ok(skin, LOOK.skin), hair: ok(hair, LOOK.hair), hue: ok(hue, LOOK.hue), top: ok(top, LOOK.top), cut: ok(cut, LOOK.cut), hat: ok(hat, LOOK.hat) }; }

// h H D 頭髮 暗亮深、s S K 膚色、e 眼睛
const FACE = {
  d: ['...hhhhhh...', '..hHHhhhhD..', '.hHHhhhhhhD.', '.hHhhhhhhhD.', '.hhKKssssDD.', '.hKsessesSD.', '.hKssssssSD.', '..sKssssS...', '....sSS.....'],
  u: ['...hhhhhh...', '..hHHhhhhD..', '.hHHhhhhhhD.', '.hHhhhhhhhD.', '.hhhhhhhhhD.', '.hhhhhhhhDD.', '.hhhhhhhDDD.', '..hhhhhDDD..', '....sSS.....'],
  r: ['...hhhhhh...', '..hHHhhhhh..', '.hHHhhhhhhh.', '.hHhhhhhhhh.', '.hhhhhhKsss.', '.hhhhhKsses.', '.DhhhhKssss.', '..DDhhKsss..', '....SSss....']
};
/** 髮型：加在頭上的部分 [方向 → [x, y, 圖]] */
const STYLE = [
  {},
  { d: [[0, 3, ['h', 'h', 'h', 'D']], [2, 4, ['hhh']], [2, 5, ['h']]], u: [[2, 8, ['hhhhhhDD']]], r: [[7, 4, ['hh']]] },
  { d: [[0, 4, ['h..........D', 'h..........D', 'hh........DD', 'hh........DD', '.h........D.']], [2, 4, ['hhhhhhhh']]], u: [[0, 4, ['h..........D', 'h..........D', 'hh........DD', 'hhhhhhhhhDDD', '.hhhhhhhDDD.']]], r: [[0, 4, ['h', 'h', 'h', 'hhhh', '.hhhD']], [6, 4, ['hhhh']]] },
  { d: [[0, 4, ['h..........D', 'h..........D', 'hh........DD', 'hh........DD', 'hh........DD', 'hh........DD', 'hh........DD', '.h........D.']], [2, 4, ['hh..hh']]], u: [[0, 4, ['h..........D', 'h..........D', 'hhhhhhhhhhDD', 'hHhhhhhhhhDD', 'hHhhhhhhhhDD', 'hhhhhhhhhDDD', 'hhhhhhhhhDDD', '.hhhhhhhDDD.', '..hhhDDDDD..']]], r: [[-1, 4, ['.h', '.hh', '.hhh', 'hHhhh', 'hHhhh', 'hhhhD', 'hhhD.', '.hhD.']]] },
  { d: [[3, -4, ['.hhhh.', 'hHHhhD', 'hhhhDD', '.hDDD.']], [2, 4, ['hhh..h']]], u: [[3, -4, ['.hhhh.', 'hHHhhD', 'hhhhDD', '.hDDD.']]], r: [[0, -3, ['.hhhh.', 'hHHhhD', 'hhhhDD', '.hDDD.']]] },
  { d: [[2, 4, ['hhhhh']], [10, 2, ['.h.', '.hh', '.hD']]], u: [[4, 2, ['.gg.', 'hHhD', 'hHhD', 'hHhD', 'hhhD', 'hhhD', '.hhD', '.hD.']]], r: [[-3, 2, ['..gg', '.hhh', 'hHhD', 'hHhD', 'hhhD', 'hhD.', '.hD.', '.D..']]] },
  { d: [[0, 0, ['...hHh.hh...', '.hh.HHh.hhh.', 'hHHh..hh.hhD', 'hh.........D', 'hhh.hh.h..DD', 'hh........hD', '.h........D.']]], u: [[0, 0, ['...hHh.hh...', '.hh.HHh.hhh.', 'hHHh..hh.hhD', 'hh.........D', 'hhh.hh.h..DD', 'hhh......hhD', '.hhh.hh.hDD.']]], r: [[-1, 0, ['...hHh.hh...', '.hh.HHh.hhh.', 'hHHh..hh.hhD', 'hh.........h', 'hhh.hh.h....', 'hhh.........', '.hhh........']]] }
];
const HAT = [null,
  { d: [-2, -2, ['.....yyyyy......', '....yYYyyyd.....', '....yYyyyyd.....', '....rrrrrrr.....', '.yyyyyyyyyyyyyd.', '.dddddddddddddd.']], r: [-2, -2, ['....yyyyyy......', '...yYYyyyyd.....', '...yYyyyyyd.....', '...rrrrrrrr.....', 'yyyyyyyyyyyyyyd.', '.dddddddddddddd.']] },
  { d: [0, -2, ['....ttt.....', '...tTTtt....', '..tTTtttttd.', '.tTTttttttd.', '.tTtttttttd.', '.wwwwwwwwwv.']] },
  { d: [0, 0, ['...ttttttt..', '..tTTttttd..', '.tTTttttttd.', '.tTttTtttTd.', '.ddddddddd..']] },
  { d: [-1, -1, ['....tttttt....', '...tTTtttd....', '..tTTtttttd...', '..dddddddddd..', '.tTttttttttd..', 'tTtttttttttdd.']] }
];

const memo = new Map();
/** 畫一個人。k 是走路或動作的第幾格 */
export function person(look, pose = 'idle', dir = 'd', k = 0) {
  const key = packLook(look) + pose + dir + k; let b = memo.get(key); if (b) return b; b = new Px(22, 31);
  const s = SKIN[look.skin], hr = HAIR[look.hue], t = CLOTH[look.top], cut = look.cut, low = cut === 1 ? DENIM : cut === 3 ? CLOTH[(look.top + 5) % 8] : [ramp('#4A4550', '#665F6C', '#8B8391'), DENIM, ramp('#6B5A48', '#8B775F', '#AC977B')][look.top % 3], boot = ramp('#4A3730', '#6B5143', '#8D6F5B');
  const M = { h: hr[1], H: hr[2], D: hr[0], s: s[1], K: s[2], S: s[0], e: col('#2B2530'), t: t[1], T: t[2], d: t[0], p: low[1], P: low[2], q: low[0], b: boot[1], B: boot[2], c: boot[0], g: GOLD[2], w: WHITE[2], v: WHITE[0], y: GOLD[3], Y: GOLD[4], r: ORANGE[1] };
  const put = (x, y, rows) => b.stamp(x, y, rows, M), side = dir === 'r', step = pose === 'walk' ? [0, 1, 0, 2][k % 4] : 0, bob = pose === 'walk' && k % 2 ? -1 : 0, low1 = pose === 'dig' ? 5 + k % 2 : pose === 'sit' ? 4 : 0, X = 5, top = 4 + low1 + bob, y0 = top + 9, L = 21;
  // 腿和鞋
  if (pose === 'sit') put(7, y0 + 7, ['pPpppq', 'pPppqq', 'pP..pq', 'pP..pq', 'bb..bb', 'bBb.bBb']);
  else if (pose === 'dig') side ? put(5, 23, ['..pppp..', '.pPpppp.', 'qpPp.ppp', 'qpp..ppq', 'cbb..bbb', 'cccc.bbbb']) : put(5, 23, ['..pppppp..', '.pPpqpppq.', 'pPppqpppqq', 'pPp....ppq', 'bbb....bbb', 'bbb....bbb']);
  else if (cut === 3) {   // 裙子：往下越來越寬，露出腳踝，才不會看成褲子
    put(side ? 6 : 5, L + bob, side ? ['..pppp..', '.pPppq..', '.pPpqqq.', 'pPppqpq.', 'pPpqppqq'] : ['..pppppp..', '.pPppppqq.', '.pPpqppqq.', 'pPppqpppqq', 'pPpqqppqpq']);
    put(side ? 6 : 5, L + 5, side ? (step === 1 ? ['..sS.sS.', '.bbb.ccc', '.bb...cc'] : step === 2 ? ['..sSsS..', '..ccbbb.', '...cbbbb'] : ['...sS...', '...bbb..', '...bbbb.']) : step === 1 ? ['...s..S...', '..bb..bc..', '..bb......'] : step === 2 ? ['...s..S...', '..bb..bc..', '......bc..'] : ['...s..S...', '..bb..bc..', '..bb..bc..']);
  }
  else if (side) put(5, L + bob, step === 1 ? ['...pppp..', '...pPppq.', '..pPppqq.', '..pPp.qqq', '.pPp...qq', 'bbb...ccc', 'bb....cccc'] : step === 2 ? ['...pppp..', '...pPppq.', '...pPppq.', '..qqpPp..', '.qqqpPp..', '.cc.bbb..', '....bbbb.'] : ['...pppp..', '...pPppq.', '...pPppq.', '...pPpq..', '...pPpq..', '...bbbc..', '...bbbbc.']);
  else put(7, L + bob, step === 1 ? ['pppppq', 'pPppqq', 'pPp.pq', 'pPp.pq', 'pPp.bc', 'bbb.bc', 'bbb...'] : step === 2 ? ['pppppq', 'pPppqq', 'pPp.pq', 'pPp.pq', 'bbb.pq', 'bbb.bc', '....bc'] : ['pppppq', 'pPppqq', 'pPp.pq', 'pPp.pq', 'pPp.pq', 'bbb.bc', 'bbb.bc']);
  // 身體：肩、腰、下襬
  if (side) put(7, y0, ['.tttt.', 'tTTttd', 'tTtttd', 'tTtttd', 'tTtttd', '.Tttd.', '.tttd.', '.tttd.']); else put(6, y0, ['.tttttt.', 'tTTttttd', 'tTTttttd', '.TTtttd.', '.Tttttd.', '.Tttttd.', '.Tttttd.', '.tttttd.']);
  if (cut === 1) side ? put(7, y0, ['..p...', '..p...', '..p...', '.pppp.', '.pPpq.', '.pPpq.', '.pPpq.', '.pppq.']) : put(7, y0, ['p....p', 'p....p', 'pp..pq', 'pPpppq', 'pPpppq', 'pPpppq', 'pPpppq', 'pppppq']);
  else if (cut === 2 && dir === 'd') { b.column(9, y0 + 1, y0 + 7, t[0]); b.column(10, y0, y0 + 7, WHITE[1]); b.column(10, y0 + 1, y0 + 3, WHITE[2]); b.column(11, y0 + 1, y0 + 7, t[0]); }
  else if (cut === 0 && !side) { b.row(7, 12, y0 + 7, t[0]); if (dir === 'd') b.row(8, 11, y0, t[2]); }
  // 頭和頭髮（長頭髮先墊一層在脖子後面，臉的兩邊才不會透空）
  if (dir === 'd' && (look.hair === 2 || look.hair === 3)) b.rect(X + 1, top + 4, 10, look.hair === 3 ? 7 : 5, hr[0]);
  put(X, top, FACE[dir]); for (const [dx, dy, rows] of STYLE[look.hair][dir] || []) put(X + dx, top + dy, rows);
  const hat = HAT[look.hat]; if (hat) { const [dx, dy, rows] = (side && hat.r) || hat.d, cap = look.hat === 2 || look.hat === 3; for (let y = 0; y < top + (cap ? 0 : 2); y++) for (let x = 0; x < 22; x++) if (!cap || look.hair !== 4) b.d[y * b.w + x] = 0; put(X + dx, top + dy, rows); }
  // 手：袖子跟身體之間有一道暗線，看得出是手不是身體
  if (pose === 'lift') { put(5, y0 - 3, ['ss.', 'td.', 'tt.', '.tt', '.tt']); put(13, y0 - 3, ['.ss', '.dd', '.td', 'td.', 'td.']); }
  else if (pose === 'water') { if (side) put(9, y0 + 1, ['dtt...', 'dttt..', '.dttt.', '...ss.']); else { put(5, y0 + 1, ['tt.', 'td.', 'td.', 'tt.', '.ss']); put(12, y0 + 1, ['.dd', '.dt', '.dt', '.dt', 'ss.']); } }
  else if (pose === 'dig') { if (side) put(9, y0 + 2, ['dtt..', '.dttt', '..dts', '...ss']); else { put(5, y0 + 1, ['tt', 'td', 'td', 'tt', '.t', '.s']); put(13, y0 + 1, ['dd', 'dt', 'dt', 'dt', 'd.', 's.']); } }
  else if (side) { const o = step === 1 ? 2 : step === 2 ? -2 : 0; if (o) { put(9, y0 + 1, ['dt', 'dt']); put(9 + o / 2, y0 + 3, ['dt', 'dt']); put(9 + o, y0 + 5, ['ss']); } else put(9, y0 + 1, ['dt', 'dt', 'dt', 'dt', 'ss']); }
  else { const a = step === 1 ? -1 : 0, c = step === 2 ? -1 : 0; put(5, y0 + 1 + a, ['Tt', 'td', 'td', 'td', 'td', 'ss']); put(13, y0 + 1 + c, ['dd', 'dt', 'dt', 'dt', 'dt', 'sS']); }
  b.rim('#2C2C44', .5); if (side) b.set(X + 10, top + 6, s[2]);   // 鼻子：臉的邊上亮一點，最後才點，不跟著描邊變暗
  memo.set(key, b); return b;
}

// ---------- 動物 ----------
const HEN = { w: col('#F3EEE4'), W: col('#FFFFFF'), v: col('#CFC8C0'), n: col('#A99F9C'), r: col('#C6484A'), y: GOLD[2], e: col('#2F2B36'), l: ORANGE[1] };
const BROWN = { ...HEN, w: col('#B87A4E'), W: col('#D6A06F'), v: col('#8E5638'), n: col('#5E3A2E') };
const HENS = {
  stand: ['...........r..', '..........rr..', '.n........wwe.', 'nn.......wWwyy', 'nvv.....wWwr..', '.vwwwwwwwWw...', '.vwWWwwwwww...', '..vwWwwwwwv...', '..vvwwwwwv....', '....vvvvv.....', '.....l..l.....', '.....l..l.....', '....ll.ll.....'],
  walk: ['...........r..', '..........rr..', '.n........wwe.', 'nn.......wWwyy', 'nvv.....wWwr..', '.vwwwwwwwWw...', '.vwWWwwwwww...', '..vwWwwwwwv...', '..vvwwwwwv....', '....vvvvv.....', '.....l...l....', '....l.....l...', '...ll....ll...'],
  peck: ['..............', '..............', '.n............', 'nn............', 'nvv..ww.......', '.vwwwwwwww....', '.vwWWwwwwwww..', '..vwWwwwwwWwr.', '..vvwwwwwv.wwr', '....vvvvv..rwe', '.....l..l...yy', '.....l..l...y.', '....ll.ll.....']
};
export const hen = (pose, brown) => cached('hen' + pose + brown, 14, 13, HENS[pose], brown ? BROWN : HEN);
const DUCK = { w: col('#EFEBE2'), W: WHITE[3], v: col('#C4C6C6'), y: ORANGE[2], e: col('#2F2B36'), g: col('#4C7A5E'), G: col('#6E9C76'), b: col('#8A6B55'), B: col('#A98B70'), d: col('#64493C') };
export const duck = (drake, dip) => cached('duck' + drake + dip, 13, 9, dip ? ['.............', '...vv........', '..vwwv.......', '.vwWwwv......', '.vwwwwww.....', '..vwwwwww....'] : drake ? ['.......GGg...', '.......Gegyy.', '.......ggg...', '........w....', '.d..BBBBbb...', 'ddbBBBBbbbb..', '.vwwBBBbbb...', '..vwwwwbb....'] : ['.......WWw...', '.......Wewyy.', '.......wWw...', '........w....', '.v..WWWWww...', 'vvwWWWWwwww..', '.vwwWWWwww...', '..vvwwwvv....'], DUCK);
const GOAT = { w: col('#E9E3D8'), W: WHITE[3], v: col('#BDB6AE'), n: col('#8F8885'), h: TAN[1], H: TAN[3], e: col('#2F2B36'), p: col('#D9A79A'), c: col('#5E5550') };
const GOATS = {
  stand: ['..................HH..', '.................Hh...', '................vwwv..', '...............nwwew..', '................wwwwp.', '...............wwWwwp.', '.n.............wwWvv..', 'vwwwwwwwwwwwwwwwWwv...', 'vwWWWWWWWwwwwwwwwwv...', '.wWWWWWWWWwwwwwwwv....', '.wwWWWWWwwwwwwwwwv....', '.vwwwwwwwwwwwwwwv.....', '..vwwwwwwwwwwwwv......', '..wwv.vvvvvv.wwv......', '..wv..v...v..wv.......', '..wv..v...v..wv.......', '..wv..v...v..wv.......', '..cc..c...c..cc.......'],
  graze: ['......................', '......................', '......................', '......................', '......................', '......................', '.n....................', 'vwwwwwwwwwwwwwwv......', 'vwWWWWWWWwwwwwwwwH....', '.wWWWWWWWWwwwwwwwwH...', '.wwWWWWWwwwwwwwwwwh...', '.vwwwwwwwwwwwwwvwwwv..', '..vwwwwwwwwwwwwvnwwew.', '..wwv.vvvvvv.wwv.wwww.', '..wv..v...v..wv...wwp.', '..wv..v...v..wv....pp.', '..wv..v...v..wv.......', '..cc..c...c..cc.......']
};
export const goat = (pose) => cached('goat' + pose, 22, 18, GOATS[pose], GOAT);
const BIRD = { b: col('#8A6A54'), B: col('#B08E70'), w: col('#EDE4D6'), d: col('#5E463C'), e: col('#2F2B36'), y: col('#8F7A5A') };
export const sparrow = (pose) => cached('bird' + pose, 9, 8, pose === 'fly' ? ['..d......', '..dd.....', '...bd....', '.bbBBbe..', 'd.bwwwby.', '...www...'] : pose === 'peck' ? ['.........', '.........', 'd........', '.dbbb....', '..bBBbb..', '...wwwbe.', '...y..y.y'] : ['.........', '.....bbb.', '.....beby', 'd...bBww.', '.dbbBBww.', '..bbBww..', '...www...', '...y.y...'], BIRD);
const cached = (k, w, hh, rows, map) => { let b = memo.get(k); if (!b) { b = new Px(w + 2, hh + 2); b.stamp(1, 1, rows, map); memo.set(k, b.rim('#33364E', .36)); } return b; };
/** 蝴蝶、蜻蜓、螢火蟲之類的小東西：一兩點就好 */
export const flutter = (hue, open) => cached('fly' + hue + open, 5, 4, open ? ['a...a', 'aa.aa', '.ada.', '..d..'] : ['..a..', '..aa.', '..da.', '..d..'], { a: hue, d: col('#4A4048') });
export const tint = (b, to, t) => { const o = b.copy(); o.d.forEach((c, i) => { if (c) o.d[i] = mix(c, col(to), t); }); return o; };
