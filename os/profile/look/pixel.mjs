// 像素形象：36×60 的小人，稍微朝右站。每件衣服都照著同一副骨架畫，所以站著、走路都合身，不用一格一格畫。
//   pixel(code, { scale, pose:'idle|walk', flip, play }) → canvas；play＝會動（頁面被蓋住、使用者關掉動畫就停）
//   sprite(look, pose, frame) → { w, h, data:Uint32Array }：不碰 DOM，測試和預覽在 Node 也能畫
// 光一律從左上來。一組顏色四階：0 外框、1 暗、2 本色、3 亮；外框用旁邊那一塊自己最深的顏色，不用黑的。
export const W = 36, H = 60;
const GROUND = 58, MID = 17;

/* lint-ok 內容美術：這個檔案的顏色都是圖的一部分，不跟著色調變 */
const ramp = (s) => s.split(' ').map((c) => { const n = parseInt(c, 16); return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; });
const css = (c) => '#' + [c & 255, (c >> 8) & 255, (c >> 16) & 255].map((x) => x.toString(16).padStart(2, '0')).join('');
const SKIN = ['8a5648 dda184 f6cfb4 fde4d0', '85503f cf9272 edbd9a f9d8bb', '74432f b87a56 d9a37b ecc29c', '5d3524 96603f b98058 d29f76', '462619 70442d 925f41 b07c58', '32190f 51301f 6e4530 8c5f45', '8a5a57 dba9a2 f5d6cd fdeae2', '5f3b2c a3714a c69467 deb48a'].map(ramp);
const HAIR = ['1b1d29 2c2f40 40445a 626984', '2a1c1b 44302d 604641 866559', '3d251c 62402f 875d43 ad8160', '55341f 875833 ae7a48 d2a26d', '6e4c1f a77f3a cfa857 ecd08a', '7d6b58 b8a58c dccdb4 f4ead6', '4d1f1c 7f3a30 a85544 cd7e66', '3f434c 6b717c 979daa c8cdd6', '22314a 3b5272 587599 86a2c1', '3a2f52 5f5080 8475a8 b0a3cc', '5a2f42 8c5068 b77890 dba6b6', '23413c 3f6a5f 639183 93b8aa'].map(ramp);
const DYE = ['5b6472 c3ccd5 e9edf0 ffffff', '20242e 343a48 4b5365 6d7789', '2d3f55 4d6883 7089a5 9cb2c8', '1c2b45 2f4568 46618a 7189b0', '27464a 447075 659498 95bbbc', '2f4b39 4f7558 749a78 a3c0a0', '4a4a26 77773f a0a05f c7c58d', '6b4a17 b08431 d9ad54 f1d28a', '6d3a1c ac683a d3905a ecb98a', '5c241c 98483a c46f5c e2a08d', '5b2436 904258 b8697c dc9ca8', '4a3050 755379 9c7aa0 c4a7c6', '54443a 867262 b09b87 d5c6b3', '4c3021 7a523a a07557 c5a081', '6a6558 b8b09b ddd6c4 f4f0e4', '6e5660 b9999f dfc3c6 f3e2e2'].map(ramp);
const EYE = ramp('2b1f24 4a3a40 6b5860 ffffff'), METAL = ramp('4b515b 8a929d bcc3ca eef1f3'), GOLD = ramp('6b4a17 ad8431 d6ad55 f3da98'), WOOD = ramp('43291b 744a30 9d6c48 c4966c'), LEAF = ramp('28422f 47704b 6f9a69 a5c394'), PAPER = ramp('6d6a62 c9c4b6 eeeadf ffffff'), INK = ramp('17191f 292d37 3f4553 667083'), ROSE = ramp('6b2b38 a9505f d2808a f0b7b8'), GLOW = ramp('7a4a78 b77fc0 e3b6e6 fdf0ff'), NAVY = ramp('1c2b45 2f4568 46618a 7189b0');
export const swatch = { skin: SKIN.map((r) => css(r[2])), hair: HAIR.map((r) => css(r[2])), dye: DYE.map((r) => css(r[2])) };
const CAT = ['26262e 3a3b46 50525f 757887', '4a4c55 747883 a0a5b0 cdd1d8', '6e3d1c b06f35 d99a57 f2c78f', '6d665c c2b9ab ece6db ffffff', '3b2a24 5e463b 86685a b3968a'].map(ramp);
const pale = (r) => ((r[2] & 255) + ((r[2] >> 8) & 255) + ((r[2] >> 16) & 255)) / 3 > 190;
const dim = (r) => [r[0], r[0], r[1], r[1]];

// ---------- 畫紙：每一點記住是哪一組顏色的第幾階 ----------
class Sheet {
  constructor() { this.r = new Array(W * H).fill(null); this.l = new Uint8Array(W * H); }
  dot(x, y, r, l = 2) { if (r && x >= 0 && y >= 0 && x < W && y < H) { this.r[y * W + x] = r; this.l[y * W + x] = l; } }
  has(x, y) { return x >= 0 && y >= 0 && x < W && y < H && !!this.r[y * W + x]; }
  /** 圖樣：0–3 是主色的四階、a–d 第二組、w–z 第三組，其他是空的 */
  stamp(x, y, rows, r, r2, r3) { rows.forEach((s, j) => { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c >= 48 && c < 52) this.dot(x + i, y + j, r, c - 48); else if (c >= 97 && c < 101) this.dot(x + i, y + j, r2, c - 97); else if (c >= 119 && c < 123) this.dot(x + i, y + j, r3, c - 119); } }); return this; }
  row(x0, x1, y, r, l = 2) { for (let x = x0; x <= x1; x++) this.dot(x, y, r, l); }
  col(x, y0, y1, r, l = 2) { for (let y = y0; y <= y1; y++) this.dot(x, y, r, l); }
  /** 把一塊布填起來：rows＝[[y, 左, 右]…]，lit(u, t) 決定每一點亮不亮（u 左到右、t 上到下，都是 0–1） */
  fill(rows, r, lit, o = 0) { const n = rows.length; rows.forEach(([y, a, b], j) => { for (let x = a; x <= b; x++) { const l = lit(b > a ? (x - a) / (b - a) : .5, n > 1 ? j / (n - 1) : .5, x, y); this.dot(x, y, r, o ? Math.max(1, l - o) : l); } }); }
  /** 疊上去：旁邊壓暗一階，兩塊同色的布才分得開 */
  over(top, soft) {
    if (!soft) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!top.has(x, y) && this.has(x, y) && (top.has(x - 1, y) || top.has(x + 1, y) || top.has(x, y - 1))) { const i = y * W + x; this.l[i] = Math.max(0, this.l[i] - 1); }
    for (let i = 0; i < W * H; i++) if (top.r[i]) { this.r[i] = top.r[i]; this.l[i] = top.l[i]; }
  }
  out() {
    const d = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (this.r[i]) { d[i] = this.r[i][this.l[i]]; continue; } for (const [a, b] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) if (this.has(x + a, y + b)) { d[i] = this.r[(y + b) * W + x + a][0]; break; } }
    return d;
  }
}

// ---------- 骨架 ----------
/** leg 腿長、sh 肩寬、waist 腰、hip 臀 */
const BODY = [['一般', { leg: 22, sh: 12, waist: 9, hip: 10 }], ['修長', { leg: 25, sh: 12, waist: 8, hip: 9 }], ['寬肩', { leg: 23, sh: 14, waist: 10, hip: 10 }], ['圓潤', { leg: 21, sh: 14, waist: 13, hip: 14 }], ['嬌小', { leg: 19, sh: 11, waist: 8, hip: 9 }]];
const TORSO = 13;
/** 每一格：bob 上半身往下幾點、near／far 近的和遠的腿 [膝 dx, 踝 dx, 踝離地幾點]、arm 兩隻手擺多少 */
const POSE = {
  idle: [{ bob: 0, near: [0, 0, 0], far: [0, 0, 0], arm: [0, 0] }, { bob: 1, near: [0, 0, 0], far: [0, 0, 0], arm: [0, 0] }],
  walk: [{ bob: 1, near: [4, 7, 0], far: [-2, -7, 1], arm: [-3, 3] }, { bob: 0, near: [2, 3, 0], far: [1, -4, 3], arm: [-1, 1] }, { bob: 1, near: [-1, -4, 1], far: [2, 4, 0], arm: [3, -3] }, { bob: 0, near: [3, -1, 3], far: [0, 0, 0], arm: [1, -1] }]
};
export const FRAMES = { idle: 2, walk: 4 };
const lerp = (a, b, t) => a + (b - a) * t;
/** 沿著幾個關節走一條有寬度的帶子 → 每一排 [y, 左, 右]；wide(t) 是那一段的寬 */
function strip(pts, wide) {
  const y0 = Math.round(pts[0][1]), y1 = Math.round(pts.at(-1)[1]), out = [];
  for (let y = y0; y <= y1; y++) { let k = 0; while (k < pts.length - 2 && y > pts[k + 1][1]) k++; const [ax, ay] = pts[k], [bx, by] = pts[k + 1], x = lerp(ax, bx, by === ay ? 0 : Math.min(1, Math.max(0, (y - ay) / (by - ay)))), w = Math.max(1, Math.round(typeof wide === 'function' ? wide((y - y0) / Math.max(1, y1 - y0)) : wide)), xl = Math.round(x - w / 2); out.push([y, xl, xl + w - 1]); }
  return out;
}
function bones(b, p) {
  const hip = GROUND - b.leg, top = hip - TORSO + p.bob, l = MID - b.sh / 2, r = MID + b.sh / 2, foot = GROUND - 2;
  const leg = (x, [k, a, up]) => [[x, hip - 1], [x + k, hip + (b.leg - 2) * .48 - up * .4], [x + a, foot - up]], hand = (x, dx) => [[x, top + 2], [x + dx * .3, top + 8], [x + dx, top + 14 - Math.abs(dx) * .4]];
  return { b, hip, top, foot, l, r, near: leg(MID - b.hip / 4 - .1, p.near), far: leg(MID + b.hip / 4 + .3, p.far), armN: hand(l + 1, p.arm[0]), armF: hand(r - 1, p.arm[1]), hx: MID - 5, hy: top - 12, sway: (p.near[1] + p.far[1]) / 2, walk: p.near[1] !== p.far[1] };
}

// ---------- 臉：座標從臉的左上角算 ----------
const HEAD = ['..222222..', '.32222222.', '3222222222', '3222222222', '1222222222', '1122222222', '.122222222', '.112222222', '..11222221', '....11221.'];
const eyes = (s, x, y) => { s.dot(x + 5, y + 5, EYE, 0); s.dot(x + 5, y + 6, EYE, 1); s.dot(x + 8, y + 5, EYE, 0); s.dot(x + 8, y + 6, EYE, 1); };
const brows = (s, x, y, h, l = 1) => { for (const i of [4, 5, 8]) s.dot(x + i, y + 3, h, l); };
const nose = (s, x, y, r) => s.dot(x + 8, y + 7, r, 1), lips = (s, x, y, r, l = 1) => { s.dot(x + 6, y + 8, r, l); s.dot(x + 7, y + 8, r, l); };
const plain = (s, x, y, r, h) => { brows(s, x, y, h); eyes(s, x, y); nose(s, x, y, r); lips(s, x, y, r); };
/** 戴眼鏡的時候近的那隻眼睛往左一點，兩個鏡片中間才留得下鼻樑 */
const RIM = [[2, 4], [3, 4], [4, 4], [5, 4], [2, 5], [6, 5], [7, 4], [8, 4], [9, 4], [3, 7], [4, 7], [8, 7], [9, 7]];
const glasses = (s, x, y, r, h, rim, l, bold) => { brows(s, x, y, h); nose(s, x, y, r); lips(s, x, y, r); for (const i of [4, 8]) { s.dot(x + i, y + 5, EYE, 0); s.dot(x + i, y + 6, EYE, 1); } for (const [a, b] of RIM) if (bold || b !== 7) s.dot(x + a, y + b, rim, l); s.dot(x + 1, y + 5, rim, l); };
const FACE = [
  ['平常', plain],
  ['淺笑', (s, x, y, r, h) => { plain(s, x, y, r, h); s.dot(x + 5, y + 7, r, 1); lips(s, x, y, r, 0); }],
  ['濃眉', (s, x, y, r, h) => { plain(s, x, y, r, h); s.row(x + 3, x + 5, y + 3, h, 0); s.row(x + 8, x + 9, y + 3, h, 0); s.dot(x + 3, y + 4, h, 1); }],
  ['閉眼', (s, x, y, r, h) => { brows(s, x, y, h); for (const i of [4, 5, 8]) s.dot(x + i, y + 6, EYE, 0); nose(s, x, y, r); lips(s, x, y, r); }],
  ['口紅', (s, x, y, r, h) => { plain(s, x, y, r, h); s.dot(x + 4, y + 5, EYE, 1); lips(s, x, y, ROSE, 1); }],
  ['雀斑', (s, x, y, r, h) => { plain(s, x, y, r, h); for (const a of [3, 5, 9]) s.dot(x + a, y + 7, r, 1); }],
  ['細框眼鏡', (s, x, y, r, h) => glasses(s, x, y, r, h, METAL, 1)],
  ['粗框眼鏡', (s, x, y, r, h) => glasses(s, x, y, r, h, WOOD, 0, true)],
  ['墨鏡', (s, x, y, r, h) => { brows(s, x, y, h); nose(s, x, y, r); lips(s, x, y, r); s.stamp(x, y + 5, ['0000000000', '..000..000'], INK); s.dot(x + 3, y + 5, INK, 3); s.dot(x + 7, y + 5, INK, 3); }],
  ['短鬍', (s, x, y, r, h) => { plain(s, x, y, r, h); s.stamp(x + 1, y + 7, ['11...11.', '.111..11', '...1111.'], h); lips(s, x, y, r, 0); }],
  ['山羊鬍', (s, x, y, r, h) => { plain(s, x, y, r, h); s.dot(x + 6, y + 7, h, 1); s.dot(x + 7, y + 7, h, 1); s.stamp(x + 6, y + 9, ['12', '1.'], h); }],
  ['口罩', (s, x, y, r, h) => { brows(s, x, y, h); eyes(s, x, y); s.stamp(x + 1, y + 7, ['1223333331', '.12222222.', '..1222221.'], PAPER); }]
];

// ---------- 頭髮：back 在身體後面、front 在臉前面 ----------
const CUT = [
  ['俐落短髮', null, [-1, -3, ['...222222...', '..23322222..', '.2333222222.', '.23322222222', '.22222222222', '.2212221221.', '.221.21..12.', '.21.........', '.1..........']]],
  ['側分', null, [-1, -3, ['....22222...', '..223332222.', '.22333322222', '.22332222222', '.22222222222', '.22222221121', '.221221....1', '.221........', '.12.........', '..1.........']]],
  ['寸頭', null, [-1, -2, ['...222222...', '..22222222..', '.2322222222.', '.2222222222.', '.121212121..', '.11.........', '.1..........']]],
  ['微捲短髮', null, [-2, -4, ['....22.222...', '..2332233222.', '.233222332222', '.2322222222222', '22223222322222', '22322122212221', '.2221.21.2.22.', '.221.........', '.22..........', '..1..........']]],
  ['中分', null, [-1, -3, ['...222222...', '..23322332..', '.2332222332.', '.23222122222', '222221.12222', '22221...2222', '2221....1222', '221......122', '221........2', '.2.........1', '.1..........']]],
  ['狼尾', [-2, 3, ['.22.......', '.222......', '.2222.....', '..2222....', '..22222...', '..122221..', '...1221...', '....11....']], [-1, -4, ['...22.22....', '..2222222...', '.233222222..', '.2332222222.', '223222222222', '222222222222', '.2212212211.', '.221.21..12.', '.221........', '.21.........', '.21.........']]],
  ['鮑伯', [-2, 1, ['222222222222', '222222222222', '222222222222', '222222222222', '222222222222', '122222222221', '122222222221', '.1122222211.']], [-2, -3, ['....222222...', '...23322222..', '..2333222222.', '.233222222222', '.232222222222', '.222222222222', '2222222222221', '2221.......12', '2221........2', '2221........2', '2221........1', '1221.......1.', '.111.........']]],
  ['及肩髮', [-3, 0, ['..22222222222.', '.222222222222.', '.222222222222.', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.1222222222222', '.1222222222221', '.122222222222.', '..1221122112..', '...11..11.1...']], [-2, -3, ['....222222...', '...23322222..', '..2333222222.', '.233222222222', '.232222212222', '2222222211222', '22221......12', '2221.......22', '2221........2', '2221........2', '2221........1', '2221.......21', '1221.......1.', '1221.........', '.121.........', '..1..........']]],
  ['長直髮', [-3, 0, ['..22222222222.', '.222222222222.', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.1222222222222', '.1222222222222', '.1222222222221', '.1222222222221', '..122222222221', '..122222222221', '..122222222221', '..11222222221.', '...111111111..']], [-2, -3, ['....222222...', '...23322222..', '..2333222222.', '.233222222222', '.232222222222', '.222222222222', '2222212212222', '2221.......12', '2221........2', '2221........2', '2221........2', '2221.......21', '2221.......21', '2221.......21', '2221.......1.', '2221.........', '1221.........', '1221.........', '.121.........', '.121.........', '..1..........']]],
  ['長捲髮', [-4, 0, ['..2222222222222', '.22222222222222', '.222222222222222', '2222222222222222', '2222222222222222', '1222222222222222', '1222222222222222', '.222222222222221', '2222222222222222', '2222222222222222', '1222222222222222', '.122222222222221', '.222222222222222', '2222222222222222', '1222222222222221', '.12212221222122.', '..11.121.12.11..']], [-3, -4, ['.....22.222...', '...22332222.2.', '..2333222222..', '.233322222222.', '.2322222222222', '22222222222222', '.2222212212222', '2222........12', '2322........22', '.221.........2', '2222.........2', '2321.........2', '.222........1.', '2222..........', '2321..........', '.221..........', '222...........', '.21...........', '.1............']]],
  ['高馬尾', [-5, -3, ['...222....', '.222222...', '22332222..', '2332222...', '2322222...', '222222....', '222221....', '122221....', '122221....', '.12221....', '.1222.....', '.1221.....', '..121.....', '..11......']], [-1, -3, ['...222222...', '..23322222..', '.2333222222.', '.23322222222', '.22222222222', '.22222212221', '.221......12', '.221.......1', '.12.........', '..1.........']]],
  ['低馬尾', [-4, 6, ['..222....', '.2222....', '.2332....', '.2322....', '22222....', '22221....', '12221....', '12221....', '.1221....', '.121.....', '..11.....']], [-2, -3, ['....222222...', '...23322222..', '..2333222222.', '.233222222222', '.232222222222', '.222222112222', '.2222221..122', '.2221......12', '.2221.......2', '..221.......1', '..122........', '...11........']]],
  ['丸子頭', null, [-2, -8, ['....2222.....', '...233222....', '...232222....', '...222221....', '....1111.....', '....222222...', '...23322222..', '..2333222222.', '.2332222222222', '.2222222222222', '..222222122221', '..221......12', '..221.......1', '..12.........', '...1.........']]],
  ['雙辮', null, [-3, -3, ['.....222222...', '....23322222..', '...2333212222.', '..23322212222.', '..22222212222.', '.222222112222.', '.22221....122.', '.2221.......2.', '.2221.........', '.2221.........', '..222.........', '..1221.....12.', '...221.....22.', '...122.....21.', '...221.....12.', '...122.....21.', '...221.....12.', '...122.....21.', '...221.....12.', '...122.....21.', '...aa......aa.', '...22......22.', '...21......21.', '....1.......1.']]],
  ['半紮髮', [-3, 0, ['..22222222222.', '.222222222222.', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.2222222222222', '.1222222222222', '.1222222222222', '.1222222222221', '.1222222222221', '..122222222221', '...1222122212.', '....11..11.1..']], [-3, -4, ['...22.222222...', '..2332222222...', '..232233222222.', '..22233322222..', '...23322222222.', '..222222221222.', '..22222211.122.', '..2221......12.', '..2221.......2.', '..2221.........', '..1221.........', '...221.........', '...121.........', '....1..........']]],
  ['後梳', null, [-2, -3, ['.....222222..', '...233333222.', '..2322222222.', '.2222222222211', '.222222222211.', '.2222222211...', '.22221........', '.2221.........', '..221.........', '..12..........']]],
  ['光頭', null, null]
];

// ---------- 布 ----------
/** 上身每一排 [y, 左, 右]。fit 寬鬆幾點、hem 比臀線長幾排、flare 長出去的部分往外開多少 */
function trunk(z, { fit = 0, hem = 1, flare = 0 } = {}) {
  const { b, top, hip } = z, out = [], n = hip - top;
  for (let y = top; y <= hip + hem; y++) {
    const i = y - top, t = i / n; let w = i === 0 ? b.sh - 5 : i === 1 ? b.sh - 1 : t < .6 ? lerp(b.sh, b.waist, Math.max(0, t - .2) / .4) : t <= 1 ? lerp(b.waist, b.hip, (t - .6) / .4) : b.hip + (t - 1) * flare;
    if (i > 2) w += fit; w = Math.round(w); const xl = Math.round(MID - w / 2 + (y > hip ? z.sway * .1 * (y - hip) : 0)); out.push([y, xl, xl + w - 1]);
  }
  return out;
}
const chest = (u, t) => (t < .1 ? 2 : u > .3 && u < .62 - t * .5 && t < .42 ? 3 : u > .84 || (u > .7 && t > .45) || t > .95 ? 1 : 2);   // 光打在左肩到胸口
const calm = (u, t) => (u > .84 || t > .96 ? 1 : 2);
const sleeve = (u, t) => (u < .34 && t > .08 && t < .5 ? 3 : u > .7 ? 1 : 2);
const legLit = (u, t) => (u < .34 && (t < .38 || (t > .52 && t < .82)) ? 3 : u > .74 || t > .97 ? 1 : t > .44 && t < .5 && u > .3 ? 1 : 2);
const part = (rows, a, b) => rows.slice(Math.round(rows.length * a), Math.round(rows.length * b));
/** 一隻手：先畫皮膚再套袖子。long 0 沒有袖子、.42 短袖、1 長袖 */
function arm(s, z, far, skin, r, o = {}) {
  const { long = 1, wide = 3, cuff, mark, bend } = o, pts = bend && !far ? bend(z) : far ? z.armF : z.armN, k = far ? 1 : 0, all = strip(pts, 2.6), [hy, hx] = all.at(-1);
  all[0] = [all[0][0], all[0][1] + 1, all[0][2]]; s.fill(all, skin, sleeve, k); s.row(hx, hx + 2, hy + 1, skin, 2 - k); s.dot(hx + 1, hy + 2, skin, 1);
  if (long <= 0) return; const cut = Math.max(4, Math.round(all.length * long) - (long >= 1 ? 1 : 0)), rows = strip(pts, wide).slice(0, cut); rows[0][1]++; s.fill(rows, r, sleeve, k);
  if (cuff) { const [y, a, b] = rows.at(-1); s.row(a, b, y, cuff === true ? r : cuff, 1); } mark?.(s, rows, k);
}
const seat = (s, z, r, up = 3, down = 1) => { const rows = []; for (let y = z.hip - up; y <= z.hip + down; y++) { const w = z.b.hip - (y < z.hip - 1 ? 1 : 0), xl = Math.round(MID - w / 2); rows.push([y, xl, xl + w - 1]); } s.fill(rows, r, calm); };
/** 褲子：wide(t) 褲管寬、to 長度比例、mark 多畫的東西 */
const pants = (wide, { to = 1, mark, cuff, high = 3 } = {}) => (z, r, r2) => { const leg = (far) => { const rows = strip(far ? z.far : z.near, wide); return rows.slice(0, Math.round(rows.length * to)); }, one = (s, far) => { const rows = leg(far), k = far ? 1 : 0; s.fill(rows, r, legLit, k); if (cuff) for (const [y, a, b] of rows.slice(-cuff)) s.row(a, b, y, r, 3 - k); mark?.(s, rows, r, r2, k); }; return { far: (s) => one(s, true), near: (s) => { seat(s, z, r, high); one(s, false); } }; };
/** 裙子：len 幾排、hem 下襬寬、lit 摺子 */
const skirt = (len, hem, lit, mark) => (z, r, r2) => ({ far: () => {}, near: (s) => { const rows = [], n = Math.round(len * z.b.leg / 22); for (let i = -4; i <= n; i++) { const t = Math.max(0, i + 1) / (n + 1), w = Math.round(i < -1 ? z.b.waist + (i + 4) * .5 : lerp(z.b.hip, hem + (z.b.hip - 10) + (z.walk ? 1 : 0), t)), xl = Math.round(MID - w / 2 + z.sway * .5 * t); rows.push([z.hip + i, xl, xl + w - 1]); } s.fill(rows, r, lit); mark?.(s, rows, r, r2); } });
const soft = (u, t, x) => (u < .3 && u > .08 && t > .1 && t < .9 ? 3 : u > .8 ? 1 : t > .4 && (x % 4) === 1 ? 1 : 2);
const pleat = (u, t, x) => (t < .16 ? 2 : (x % 3) === 0 ? 1 : (x % 3) === 1 && u < .6 ? 3 : 2);
const sheer = (u, t, x) => (t > .97 ? 1 : u > .82 ? 1 : u < .3 && u > .1 ? 3 : (x + Math.round(t * 6)) % 5 === 0 && t > .3 ? 1 : 2);
const neck = (s, z, skin, n = 2) => { for (let i = 0; i < n; i++) s.row(MID - 1 - (i ? 0 : 1), MID + 1 + (i ? 0 : 1), z.top + i, skin, 1); };   // 露出來的脖子
const tone = (r) => (pale(r) ? NAVY : PAPER);

// ---------- 上衣：trunk 畫身體、arm 是袖子、over 是最後疊在手上面的（圍裙、吊帶） ----------
const TOP = [
  ['圓領短袖', (z, r, k) => ({ trunk: (s) => { s.fill(trunk(z), r, chest); neck(s, z, k, 1); s.row(MID - 1, MID + 1, z.top + 1, r, 1); }, arm: { long: .42, wide: 3.6 } })],
  ['條紋衫', (z, r, k) => { const c = tone(r), band = (s, rows, o = 0) => rows.forEach(([y, a, b], i) => { if (i > 1 && i % 3 === 0) s.row(a, b, y, c, (c === PAPER ? 2 : 1) - (o && c === PAPER ? 1 : 0)); }); return { trunk: (s) => { const q = trunk(z); s.fill(q, r, chest); band(s, q); neck(s, z, k, 1); }, arm: { long: .8, wide: 3.2, mark: band } }; }],
  ['襯衫', (z, r, k) => ({ trunk: (s) => { const q = trunk(z, { fit: 1, hem: 2 }); s.fill(q, r, chest); neck(s, z, k, 2); s.stamp(MID - 3, z.top - 1, ['.2...3', '22.133', '.2212.'], r); s.col(MID + 1, z.top + 2, z.hip + 1, r, 1); for (let y = z.top + 4; y < z.hip; y += 3) s.dot(MID + 1, y, pale(r) ? METAL : PAPER, pale(r) ? 1 : 3); s.stamp(MID - 4, z.top + 5, ['111', '2.2'], r); }, arm: { wide: 3.4, cuff: true } })],
  ['高領毛衣', (z, r) => ({ trunk: (s) => { const q = trunk(z, { fit: 2, hem: 1 }); s.fill(q, r, chest); for (const [y, a, b] of q.slice(-2)) for (let x = a; x <= b; x++) s.dot(x, y, r, x % 2 ? 1 : 2); s.stamp(MID - 2, z.top - 3, ['23221', '22221', '23221', '11111'], r); }, arm: { wide: 3.8, cuff: true } })],
  ['連帽衫', (z, r, k) => { const c = tone(r); return { trunk: (s) => { s.stamp(MID - 6, z.top - 2, ['..22.......', '.2222....22', '12222222222'], r); s.fill(trunk(z, { fit: 2, hem: 2 }), r, chest); neck(s, z, k, 1); s.stamp(MID - 2, z.top, ['1...1', '.111.'], r); s.col(MID - 1, z.top + 2, z.top + 5, c, 2); s.col(MID + 1, z.top + 2, z.top + 4, c, 2); s.stamp(MID - 4, z.hip - 4, ['.111111.', '1......1', '1......1'], r); }, arm: { wide: 3.9, cuff: true } }; }],
  ['開襟衫', (z, r, k) => { const c = pale(r) ? DYE[2] : PAPER; return { trunk: (s) => { s.fill(trunk(z), c, calm); neck(s, z, k, 1); const q = trunk(z, { fit: 2, hem: 4, flare: 2 }), left = q.map(([y, a], i) => [y, a, i < 2 ? MID - 3 : MID - 2]), right = q.map(([y, , b], i) => [y, i < 2 ? MID + 3 : MID + 2, b]); s.fill(left, r, (u, t) => (u > .75 ? 1 : u > .2 && t < .6 ? 3 : 2)); s.fill(right, r, (u) => (u < .2 ? 1 : u > .7 ? 1 : 2)); s.stamp(MID - 5, z.hip - 1, ['111'], r); }, arm: { wide: 3.6, cuff: true } }; }],
  ['西裝外套', (z, r, k) => { const c = pale(r) ? DYE[2] : PAPER; return { trunk: (s) => { s.fill(trunk(z, { fit: 1, hem: 3, flare: 1 }), r, chest); neck(s, z, k, 1); s.stamp(MID - 2, z.top, ['cd.dc', 'dcdcd', 'dd0dd', 'dd1dc', '.d0c.', '.d1c.', '..0..'], pale(r) ? INK : DYE[9], c); s.stamp(MID - 5, z.top, ['..1.....1', '..32...21', '.1322.221', '.1332.221', '..132221.', '...1221..'], r); s.col(MID + 1, z.top + 7, z.hip + 3, r, 0); s.dot(MID, z.top + 7, pale(r) ? INK : GOLD, 2); s.stamp(MID - 5, z.hip - 1, ['111'], r); }, arm: { wide: 3.4 } }; }],
  ['長風衣', (z, r, k) => ({ trunk: (s) => { const n = Math.round(z.b.leg * .5), q = trunk(z, { fit: 2, hem: n, flare: 2 }); s.fill(q, r, (u, t, x, y) => (y > z.hip && Math.abs(x - MID - 1) < 1 ? 0 : chest(u, t * 1.4) === 3 ? 3 : u > .8 ? 1 : 2)); neck(s, z, k, 1); s.stamp(MID - 4, z.top - 1, ['.23...32', '.322.223', '..322231', '...3321.', '....21..'], r); s.row(q[9][1], q[9][2], z.top + 9, r, 0); s.row(q[10][1], q[10][2], z.top + 10, r, 1); s.stamp(MID, z.top + 9, ['bb', 'bb'], r, GOLD); s.col(MID + 3, z.top + 11, z.top + 14, r, 0); }, arm: { wide: 3.8, cuff: true } })],
  ['細肩帶', (z, r, k) => ({ trunk: (s) => { const q = trunk(z); s.fill(q, k, chest); s.fill(q.slice(4), r, chest); s.col(MID - 3, z.top + 1, z.top + 3, r, 2); s.col(MID + 3, z.top + 1, z.top + 3, r, 1); s.dot(MID, z.top + 4, k, 1); }, arm: { long: 0 } })],
  ['針織背心', (z, r, k) => { const c = pale(r) ? DYE[2] : PAPER; return { trunk: (s) => { const q = trunk(z, { fit: 1 }); s.fill(q, r, (u, t, x, y) => ((x + y) % 4 === 0 && t > .3 ? 1 : chest(u, t))); s.stamp(MID - 3, z.top - 1, ['.c...d', 'ccwwdd', '.ccwd.', '..cd..', '..1...'], r, c, k); const e = q.at(-1); s.row(e[1], e[2], e[0], r, 1); }, sleeve: c, arm: { wide: 3.6, cuff: true } }; }],
  ['牛仔外套', (z, r, k) => { const c = PAPER; return { trunk: (s) => { s.fill(trunk(z), c, calm); neck(s, z, k, 1); const q = trunk(z, { fit: 2, hem: 0 }), left = q.map(([y, a], i) => [y, a, i < 2 ? MID - 2 : MID - 1]), right = q.map(([y, , b], i) => [y, i < 2 ? MID + 3 : MID + 2, b]); s.fill(left, r, (u, t) => (u < .3 && t < .6 ? 3 : 2)); s.fill(right, r, (u) => (u > .7 ? 1 : 2)); s.stamp(MID - 5, z.top + 4, ['1111', '.3b3', '.111'], r, GOLD); s.stamp(MID + 3, z.top + 4, ['111', '.b.'], r, GOLD); s.stamp(MID - 4, z.top - 1, ['.33...33', '3332.233'], r); const e = q.at(-1); s.row(e[1], MID - 1, e[0], r, 1); s.row(MID + 2, e[2], e[0], r, 1); }, arm: { wide: 3.6, long: .82, cuff: true } }; }],
  ['洋裝', (z, r, k) => ({ dress: true, trunk: (s) => { const n = Math.round(z.b.leg * .46), q = trunk(z); s.fill(q.slice(0, 9), r, chest); const w = q[8], sk = []; for (let i = 0; i <= n + 4; i++) { const t = i / (n + 4), a = Math.round(lerp(w[1], MID - 8 - (z.b.hip - 10) / 2, t ** .8) + z.sway * .5 * t), b = Math.round(lerp(w[2], MID + 7 + (z.b.hip - 10) / 2, t ** .8) + z.sway * .5 * t); sk.push([w[0] + i, a, b]); } s.fill(sk, r, soft); s.row(w[1], w[2], w[0], r, 0); neck(s, z, k, 1); s.stamp(MID - 3, z.top, ['d....d', '.d..d.', '..dd..'], r, PAPER); }, arm: { long: .4, wide: 4 } })],
  ['格子襯衫', (z, r, k) => { const c = pale(r) ? ROSE : INK, grid = (s, rows, o = 0) => rows.forEach(([y, a, b], i) => { for (let x = a; x <= b; x++) { const h = i % 4 === 2, v = x % 4 === 1; if (h && v) s.dot(x, y, c, 1); else if (h || v) s.dot(x, y, r, 1 - (o ? 1 : 0)); } }); return { trunk: (s) => { const q = trunk(z, { fit: 1, hem: 3 }); s.fill(q, r, chest); grid(s, q); neck(s, z, k, 1); s.stamp(MID - 3, z.top - 1, ['.2...3', '22.133', '.2212.'], r); s.col(MID + 1, z.top + 2, z.hip + 3, r, 0); }, arm: { wide: 3.5, long: .75, mark: grid, cuff: true } }; }],
  ['雨衣', (z, r) => ({ trunk: (s) => { const q = trunk(z, { fit: 2, hem: 7, flare: 7 }); s.stamp(MID - 6, z.top - 3, ['..222......', '.222222..22', '.22222222222', '122222222222'], r); s.fill(q, r, (u, t) => (u > .14 && u < .4 - t * .15 ? 3 : u > .82 ? 1 : 2)); s.col(MID + 1, z.top + 1, z.hip + 7, r, 1); for (const i of [3, 8, 13]) s.dot(MID + 1, z.top + i, PAPER, 3); s.stamp(MID - 5, z.hip + 1, ['111', '2.2'], r); }, arm: { wide: 4 } })],
  ['交領上衣', (z, r, k) => { const c = pale(r) ? DYE[10] : DYE[(DYE.indexOf(r) + 7) % DYE.length]; return { trunk: (s) => { const q = trunk(z, { fit: 1, hem: 2 }); s.fill(q, r, chest); neck(s, z, k, 2); s.stamp(MID - 3, z.top - 1, ['.d....', '.cd.33', '..cd33', '...cd.', '....cd', '.....c'], r, PAPER); for (let i = 7; i < 10; i++) s.row(q[i][1], q[i][2], z.top + i, c, i === 7 ? 3 : i === 9 ? 1 : 2); s.row(q[8][1], q[8][2], z.top + 8, GOLD, 1); }, arm: { wide: (t) => 3.4 + t * 3.4, long: .92 } }; }],
  ['運動外套', (z, r, k) => { const c = tone(r); return { trunk: (s) => { const q = trunk(z, { fit: 2, hem: 1 }); s.fill(q, r, chest); s.stamp(MID - 2, z.top - 2, ['22.21', '2w.w1', '22w21'], r, null, k); s.col(MID + 1, z.top + 1, z.hip + 1, c, 2); const e = q.at(-1); s.row(e[1], e[2], e[0], r, 1); }, arm: { wide: 3.7, cuff: true, mark: (s, rows, o) => rows.slice(1, -1).forEach(([y, a]) => s.dot(a + 1, y, c, 2 - o)) } }; }]
];

// ---------- 下身 ----------
const plaid = (s, rows, r) => { const c = pale(r) ? ROSE : PAPER; rows.forEach(([y, a, b], i) => { if (i < 3) return; for (let x = a; x <= b; x++) if (i % 4 === 1) s.dot(x, y, r, 0); else if (x % 5 === 2) s.dot(x, y, c, 1); }); };
const LOW = [
  ['直筒褲', pants((t) => 5.2 - t * .5)],
  ['窄管褲', pants((t) => 4.8 - t * 1.4)],
  ['寬褲', pants((t) => 5.2 + t * 2, { mark: (s, rows, r, _, k) => rows.slice(3).forEach(([y, a, b]) => { s.dot(a + Math.round((b - a) * .55), y, r, 1 - k ? 1 : 0); }) })],
  ['牛仔褲', pants((t) => 5 - t * .6, { cuff: 2, mark: (s, rows, r, _, k) => { rows.slice(3, -2).forEach(([y, a], i) => { if (!k && i % 2) s.dot(a, y, r, 1); }); if (!k) { s.stamp(rows[0][1], rows[0][0], ['111', '..1'], r); s.dot(rows[0][1] + 1, rows[0][0] - 1, GOLD, 2); } } })],
  ['工裝褲', pants((t) => 5.4 - t * .2, { cuff: 1, mark: (s, rows, r, _, k) => { const q = rows[8]; s.stamp(q[1], q[0], ['1111', '3222', '3222', '0000'], k ? dim(r) : r); } })],
  ['運動褲', pants((t) => 5.2 - t * 1.4, { mark: (s, rows, r, _, k) => rows.slice(1).forEach(([y, a, b]) => s.dot(k ? b - 1 : a + 1, y, tone(r), 2 - k)) })],
  ['短褲', pants(5.4, { to: .36 })],
  ['寬五分褲', pants((t) => 5.4 + t * 2.4, { to: .52, mark: (s, rows, r, _, k) => rows.slice(2).forEach(([y, a, b]) => s.dot(a + Math.round((b - a) * .6), y, r, k ? 0 : 1)) })],
  ['百褶短裙', skirt(7, 15, pleat)],
  ['A 字裙', skirt(11, 16, soft)],
  ['長裙', skirt(17, 17, sheer)],
  ['格子裙', skirt(9, 15, pleat, plaid)],
  ['寬袴', skirt(18, 18, pleat, (s, rows, r) => rows.slice(0, 2).forEach(([y, a, b]) => s.row(a, b, y, r, 3)))],
  ['吊帶褲', (z, r, r2) => { const p = pants((t) => 5.4 - t * .2, { cuff: 1 })(z, r, r2); return { ...p, bib: (s) => { const t = z.top + 5; for (let y = t; y <= z.hip - 2; y++) { const w = y < t + 3 ? 6 : z.b.waist, a = Math.round(MID - w / 2); s.row(a, a + w - 1, y, r, 2); s.dot(a + w - 1, y, r, 1); s.dot(a, y, r, 3); } s.stamp(MID - 2, t + 2, ['1111', '1..1'], r); s.col(MID - 3, z.top + 1, t - 1, r, 2); s.col(MID + 2, z.top + 1, t - 1, r, 1); s.dot(MID - 3, t, GOLD, 3); s.dot(MID + 2, t, GOLD, 2); } }; }]
];

// ---------- 鞋：[往左幾點, 從腳踝往下幾排開始, 圖樣]，c 是鞋底（紙白） ----------
const SHOE = [
  ['帆布鞋', [-2, -1, ['.222..', '322d21', 'cccccc']]], ['高筒帆布鞋', [-2, -4, ['1111..', '3221..', '32d1..', '3221..', '322d21', 'cccccc']]], ['皮鞋', [-2, -1, ['.322..', '232221', '000000']]], ['樂福鞋', [-2, -4, ['cddc..', 'cddc..', 'cddc..', '.322..', '231221', '000000']]],
  ['短靴', [-2, -4, ['2222..', '3221..', '3221..', '3221..', '232221', '000000']]], ['長靴', [-2, -11, ['22222.', '32221.', '32221.', '3221..', '3221..', '3221..', '3221..', '3221..', '3221..', '3221..', '232221', '000000']]], ['雨靴', [-2, -7, ['33333.', '32221.', '32221.', '3221..', '3221..', '3221..', '332221', '232221', '111111']]], ['運動鞋', [-2, -2, ['.32...', '332d2.', '2d2221', 'cdcddd']]],
  ['涼鞋', [-2, -1, ['.1.1..', '1.1.1.', '000000']]], ['拖鞋', [-2, -1, ['......', '..3221', '111111']]], ['瑪莉珍鞋', [-2, -4, ['cddc..', 'cddc..', 'cddc..', '.1111.', '32d221', '000000']]], ['低跟鞋', [-2, -1, ['......', '32..21', '1.3221']]], ['木屐', [-2, -1, ['.d.d..', '222222', '1.11.1']]], ['赤腳', [-2, -1, ['......', 'xyyyx.', '......']]]
];

// ---------- 頭上：座標從臉的左上角算 ----------
const HAT = [
  ['不戴', null],
  ['毛帽', (s, x, y, r) => s.stamp(x - 2, y - 5, ['.....222.....', '...2233222...', '..223332222..', '.22333222222.', '.23322222222.', '.22222222221.', '.12121212121.', '.21212121211.'], r)],
  ['漁夫帽', (s, x, y, r) => s.stamp(x - 4, y - 5, ['.....222222.....', '....23322222....', '...2333222221...', '...2332222221...', '...2322222221...', '...1111111111...', '..222222222221..', '.22332222222211.', '1111........1111'], r)],
  ['草帽', (s, x, y, r) => s.stamp(x - 5, y - 5, ['......bccbc......', '.....cddccbc.....', '....ccdccbccb....', '....2222222221...', '....1111111110...', '.bccddccbccbccbb.', 'ccddccbccbccbccbb', '..aaa......aaaa..'], r, GOLD)],
  ['棒球帽', (s, x, y, r) => s.stamp(x - 2, y - 5, ['.....22222.....', '...22333222....', '..2233322222...', '.22333222d221..', '.2233222ddd21..', '.222222222222..', '.1222222223333.', '...11111111222.'], r, pale(r) ? DYE[9] : PAPER)],
  ['貝雷帽', (s, x, y, r) => s.stamp(x - 4, y - 5, ['.......1.......', '....2222222....', '..22333222222..', '.2233322222222.', '.2232222222222.', '.1222222222221.', '...1111111111..'], r)],
  ['紳士帽', (s, x, y, r) => s.stamp(x - 4, y - 6, ['.....222.222....', '....23322222....', '...2332222221...', '...2322222221...', '...aaaaaaaaaa...', '...aaaaaaaaaa...', '.22332222222221.', '..111111111111..'], r, INK)],
  ['耳罩耳機', (s, x, y, r) => { s.stamp(x - 2, y - 4, ['....aaaaaa...', '..aabbbbbbaa.', '.ab........a.', '.a..........a', '.a...........'], r, INK); s.stamp(x - 2, y + 2, ['.22.', '2321', '2221', '2221', '.21.'], r); s.stamp(x + 9, y + 3, ['2', '1', '1'], r); }],
  ['髮箍', (s, x, y, r) => s.stamp(x - 1, y - 3, ['............', '....3322....', '..2221.121..', '.222.....1..', '.21.........', '.21.........', '.2..........'], r)],
  ['髮上的花', (s, x, y, r) => s.stamp(x - 2, y - 2, ['.22..', '2332.', '23b32', '.332.', 'yx2..', '.y...'], r, GOLD, LEAF)],
  ['蝴蝶結', (s, x, y, r) => s.stamp(x - 4, y - 3, ['22..22', '233132', '223122', '122122', '.21.1.', '.2..2.'], r)],
  ['頭巾', (s, x, y, r) => { s.stamp(x - 2, y - 4, ['....222222...', '...23322222..', '..2333222222.', '.233222322222', '.232222222221', '.222322223211', '.1111111111..'], r); s.stamp(x - 4, y + 2, ['.22', '221', '2.1'], r); }],
  ['貓耳髮箍', (s, x, y, r) => s.stamp(x - 2, y - 6, ['..2......2...', '.232....232..', '.2y32...2y32.', '.2yy2...2yy2.', '..2222222222.'], r, null, ROSE)],
  ['連身帽', (s, x, y, r) => s.stamp(x - 3, y - 5, ['.....22222.....', '...223332222...', '..22333222222..', '.2233322222222.', '.22322.....122.', '2232.........12', '2222..........2', '2222..........2', '2222..........1', '2222..........1', '1222.........1.', '.1222.......11.', '..1122....111..', '....111111.....'], r)]
];

// ---------- 手上、身上帶的 ----------
/** back 在身體後面、body 在衣服上面、hand 在手上面；hold＝近的那隻手彎起來拿 */
const PROP = [
  ['空手', {}],
  ['一本書', { hold: true, hand: (s, z, r) => s.stamp(MID, z.top + 3, ['2333321', '2322221', '232dd21', '232dd21', '2322221', '2322221', 'dddddd1'], r, PAPER) }],
  ['熱咖啡', { hold: true, hand: (s, z, r) => s.stamp(MID + 3, z.top + 2, ['.dddd.', 'dddddc', '.2332.', '.2221.', '.2221.', '.cddb.', '..cc..'], r, PAPER) }],
  ['長傘', { hand: (s, z, r) => { const [x, y] = z.armN[2].map(Math.round); s.stamp(x - 1, y - 2, ['.bcb', '.b..', '.b..', '.2..'], r, WOOD); for (let i = y + 2; i < GROUND - 3; i++) { s.dot(x - 1, i, r, 3); s.dot(x, i, r, 2); s.dot(x + 1, i, r, 1); } s.stamp(x - 1, GROUND - 3, ['.2.', '.w.'], r, null, METAL); } }],
  ['一束花', { hold: true, hand: (s, z, r) => s.stamp(MID - 1, z.top - 1, ['.23..x2..', '232.x233.', '.2x233.2x', 'xx2332x..', '.x2x2xx2.', '..dddddx.', '..cdddc..', '...cdc...', '...cd....'], r, PAPER, LEAF) }],
  ['相機', { body: (s, z, r) => { for (let i = 0; i < 6; i++) { s.dot(MID - 4 + Math.round(i * .5), z.top + 1 + i, r, 1); s.dot(MID + 4 - Math.round(i * .4), z.top + 1 + i, r, 1); } s.stamp(MID - 3, z.top + 6, ['..bb....', 'bccccccb', 'aabccbaa', 'aabdbbaa', 'bbbccbbb'], r, INK); s.dot(MID + 1, z.top + 9, METAL, 3); } }],
  ['背著吉他', { back: (s, z, r) => { s.stamp(z.l - 7, z.top - 11, ['abab....', '.xy.....', 'bxyb....', '.xyy....', '..xy....', '..xyy...', '...xy...', '...xyy..', '....xy..', '....xyy.', '.....xy.', '.....xyy'], r, METAL, WOOD); s.stamp(z.l - 7, z.top + 3, ['...2222222', '..23322222', '..23222222', '..22222222', '...2222222', '..23222222', '.233222222', '2332222222', '2322222222', '2222222222', '.222222222', '..11222222'], r); }, body: (s, z) => { for (let i = 0; i < 11; i++) s.dot(MID + 4 - Math.round(i * .85), z.top + 1 + i, INK, 1); } }],
  ['斜背包', { body: (s, z, r) => { for (let i = 0; i < 12; i++) s.dot(MID + 4 - Math.round(i * .8), z.top + 1 + i, r, 1); }, hand: (s, z, r) => s.stamp(z.l - 3, z.hip - 1, ['.111111', '2333321', '2322221', '222b221', '2222221', '1111111'], r, GOLD) }],
  ['托特包', { hand: (s, z, r) => { const x = Math.round(z.armN[1][0]); s.col(x - 2, z.top + 3, z.top + 9, r, 1); s.col(x + 1, z.top + 3, z.top + 9, r, 2); s.stamp(x - 4, z.top + 10, ['22222221', '23322221', '232aa221', '232a2221', '23222221', '22222221', '12222211', '.111111.'], r, tone(r)); } }],
  ['後背包', { back: (s, z, r) => s.stamp(z.l - 5, z.top + 1, ['..2222', '.23322', '233222', '232222', '222222', '111222', '222222', '232222', '222222', '122222', '.11111'], r), body: (s, z, r) => { s.col(MID - 4, z.top + 1, z.top + 6, r, 2); s.col(MID + 4, z.top + 1, z.top + 6, r, 1); } }],
  ['滑板', { hand: (s, z, r) => { const x = Math.round(z.armN[1][0]); s.stamp(x - 4, z.top + 6, ['.22..', '232..', '232ab', '232..', ...Array(9).fill('232..'), '232ab', '232..', '221..', '.1...'], r, PAPER); s.dot(x - 3, z.top + 12, PAPER, 2); s.dot(x - 3, z.top + 13, PAPER, 2); } }],
  ['提燈', { hand: (s, z, r) => { const [x, y] = z.armN[2].map(Math.round); s.stamp(x - 3, y + 2, ['..11..', '.1..1.', '111111', '1cddc1', '1dddc1', '1cddc1', '111111'], r, GOLD); } }],
  ['一袋麵包', { hold: true, hand: (s, z) => s.stamp(MID - 2, z.top - 2, ['......yz.', '.yz..yzy.', '.yyzyzyx.', '..yyyyx..', 'cddcddcdb', 'dddddddcb', 'dddddddcb', 'cdddddccb', 'cdddddccb', 'bccccccbb'], null, PAPER, WOOD) }],
  ['圍巾', { body: (s, z, r) => { s.stamp(MID - 5, z.top - 2, ['.22222221.', '2333222221', '1222222211'], r); s.stamp(MID - 4, z.top + 1, ['.221', '2321', '2321', '2221', '2321', '2221', '1111', '2.2.'], r); } }],
  ['畫夾', { hand: (s, z, r) => { const x = Math.round(z.armN[1][0]); s.stamp(x - 5, z.top + 8, ['2333333332', '2322222221', '2322222221', '232222b221', '2322222221', '2322222221', '2222222221', '1111111111'], r, PAPER); s.stamp(x - 1, z.top + 6, ['1..1', '1..1'], INK); } }],
  ['應援棒', { hold: true, hand: (s, z, r) => s.stamp(MID + 3, z.top - 4, ['....23', '....d2', '...3d2', '...3d2', '...3d2', '..3d2.', '..3d2.', '..3d2.', '..222.', '..cb..', '.cb...', '.ba...'], r, PAPER) }],
  ['腳邊的貓', { ground: (s, z, r) => { const n = DYE.indexOf(r) % CAT.length; s.stamp(MID + 7, GROUND - 13, ['.2...2....', '.22.22....', '.22222....', '.w222w....', '.22122....', '..222.....', '.23222....', '.232221...', '2322221...', '2322222.2.', '2222222.12', '2222222222', '.11.1111..'], CAT[n], null, n === 2 || n === 3 ? EYE : [GOLD[3], GOLD[3], GOLD[3], GOLD[3]]); } }]
];

// ---------- 短碼 ----------
/** 每個部位：[鍵, 名稱, 選項, 顏色的鍵, 顏色表] */
export const PARTS = [
  ['body', '身形', BODY, 'skin', 'skin'], ['face', '臉', FACE, null, null], ['hair', '頭髮', CUT, 'hairc', 'hair'], ['hat', '頭上', HAT, 'hatc', 'dye'], ['top', '上衣', TOP, 'topc', 'dye'],
  ['low', '下身', LOW, 'lowc', 'dye'], ['shoe', '鞋', SHOE, 'shoec', 'dye'], ['prop', '帶著', PROP, 'propc', 'dye']
].map(([key, name, list, ink, table]) => ({ key, name, list: list.map((x) => x[0]), ink, table }));
const ORDER = [['body', BODY], ['skin', SKIN], ['face', FACE], ['hair', CUT], ['hairc', HAIR], ['hat', HAT], ['hatc', DYE], ['top', TOP], ['topc', DYE], ['low', LOW], ['lowc', DYE], ['shoe', SHOE], ['shoec', DYE], ['prop', PROP], ['propc', DYE]];
export const pack = (look) => 'p1' + ORDER.map(([k, list]) => Math.min(list.length - 1, Math.max(0, look[k] | 0)).toString(36)).join('');
/** 看不懂的部位退回第一種，舊版打開新的短碼也畫得出來 */
export function read(code) { const s = /^p1[0-9a-z]{8,40}$/.test(code || '') ? code.slice(2) : '', look = {}; ORDER.forEach(([k, list], i) => { const n = parseInt(s[i] || '0', 36); look[k] = n < list.length ? n : 0; }); return look; }
/** 還沒有做過的人：從編號算一個，每次都一樣。配色是配好的幾組，不會亂湊 */
const SETS = [[2, 14, 13, 0], [0, 3, 1, 9], [5, 14, 13, 12], [12, 1, 1, 7], [14, 2, 0, 10], [10, 0, 13, 14], [3, 14, 0, 8], [7, 3, 13, 14], [15, 11, 1, 6], [4, 12, 13, 0]];
export function someone(seed) {
  let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const next = (n) => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return (h >>> 0) % n; };
  const [topc, lowc, shoec, hatc] = SETS[next(SETS.length)], cut = next(CUT.length - 1), dress = next(6) === 0;
  return { body: next(5), skin: [0, 0, 6, 1, 2, 0, 3, 7][next(8)], face: [0, 0, 1, 3, 4, 5, 6, 7][next(8)], hair: cut, hairc: [0, 0, 1, 1, 2, 3, 7, 8][next(8)], hat: next(3) ? 0 : 1 + next(HAT.length - 1), hatc, top: dress ? 11 : [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 12, 13, 15][next(13)], topc, low: next(LOW.length), lowc, shoe: next(12), shoec, prop: next(2) ? 0 : 1 + next(PROP.length - 1), propc: hatc };
}

// ---------- 畫一格 ----------
export function sprite(look, pose = 'idle', frame = 0) {
  const list = POSE[pose] || POSE.idle, z = bones(BODY[look.body][1], list[frame % list.length]), skin = SKIN[look.skin], hair = HAIR[look.hairc], page = new Sheet();
  const put = (fn, flat) => { if (!fn) return; const s = new Sheet(); fn(s); page.over(s, flat); }, { hx, hy } = z, cut = CUT[look.hair], dye = DYE[look.topc], top = TOP[look.top][1](z, dye, skin), low = LOW[look.low][1](z, DYE[look.lowc], dye), shoe = SHOE[look.shoe][1], prop = PROP[look.prop][1], pc = DYE[look.propc], hat = HAT[look.hat][1], covers = look.hat === 13;
  const foot = (s, far) => { const [ax, ay] = (far ? z.far : z.near)[2], r = DYE[look.shoec]; s.stamp(Math.round(ax) + shoe[0], Math.round(ay) + shoe[1], shoe[2], far ? dim(r) : r, far ? dim(PAPER) : PAPER, skin); };
  const cloth = top.sleeve || dye, reach = { ...top.arm };
  put(prop.back && ((s) => prop.back(s, z, pc)));
  if (cut[1] && !covers) put((s) => s.stamp(hx + cut[1][0], hy + cut[1][1], cut[1][2], hair));
  put((s) => arm(s, z, true, skin, cloth, reach));
  put((s) => { s.fill(strip(z.far, 3.2), skin, legLit, 1); if (!top.dress) low.far(s); foot(s, true); });
  put((s) => s.fill(strip(z.near, 3.4), skin, legLit)); const tall = (look.shoe === 5 || look.shoe === 6) && look.low < 8 && !top.dress;   // 長靴：褲子塞進去，裙子蓋在外面
  if (!tall) put((s) => foot(s, false)); if (!top.dress) put((s) => low.near(s)); if (tall) put((s) => foot(s, false));
  put((s) => top.trunk(s)); if (low.bib && !top.dress) put((s) => low.bib(s)); put(prop.body && ((s) => prop.body(s, z, pc)));
  if (prop.hold) {   // 手彎起來拿東西：上臂、前臂、手掌
    put((s) => prop.hand(s, z, pc)); put((s) => { const up = strip([[z.l + 1, z.top + 2], [z.l + .4, z.top + 9]], typeof reach.wide === 'function' ? 3.6 : reach.long ? reach.wide : 2.6), bare = !reach.long || reach.long < .5, y = z.top + 8; up[0][1]++; s.fill(up, reach.long ? cloth : skin, sleeve); const a = up.at(-1)[1], b = MID + 1; for (let x = a + 1; x <= b; x++) { s.dot(x, y, bare ? skin : cloth, 3); s.dot(x, y + 1, bare ? skin : cloth, 2); s.dot(x, y + 2, bare ? skin : cloth, 1); } s.stamp(b + 1, y, ['322', '222', '.1.'], skin); });
  } else { if (look.prop === 10 || look.prop === 14) put((s) => prop.hand(s, z, pc)); put((s) => arm(s, z, false, skin, cloth, reach)); if (prop.hand && look.prop !== 10 && look.prop !== 14) put((s) => prop.hand(s, z, pc)); }
  put((s) => { s.stamp(hx + 4, hy + 10, ['1112', '1112'], skin); s.stamp(hx, hy, HEAD, skin); FACE[look.face][1](s, hx, hy, skin, hair); });
  if (cut[2]) put((s) => { s.stamp(hx + cut[2][0], hy + cut[2][1], cut[2][2], hair, dye); if (hat && look.hat !== 7 && look.hat !== 8 && look.hat !== 9 && look.hat !== 10 && look.hat !== 12) for (let y = 0; y < hy - 1; y++) for (let x = 0; x < W; x++) s.r[y * W + x] = null; });
  if (hat) put((s) => hat(s, hx, hy, DYE[look.hatc])); if (look.prop === 13) put((s) => prop.body(s, z, pc)); put(prop.ground && ((s) => prop.ground(s, z, pc)), true);
  return { w: W, h: H, data: page.out() };
}

// ---------- 放到畫面上 ----------
const memo = new Map();
/** 一格畫好的 canvas（34×… 的原尺寸），同樣的只畫一次 */
export function cell(code, pose = 'idle', frame = 0) {
  const k = code + pose + frame; let c = memo.get(k); if (c) return c;
  c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H); im.data.set(new Uint8Array(sprite(read(code), pose, frame).data.buffer)); g.putImageData(im, 0, 0);
  memo.set(k, c); if (memo.size > 240) memo.delete(memo.keys().next().value); return c;
}
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
/** 給別的畫面用的小人（別的功能從 ../looks.mjs 拿，那邊用到才載入這個檔案）。scale 是放大幾倍（整數才會銳利）；play 是走幾毫秒，走完停在站著；label 是讀屏念的字 */
export function pixel(code, { scale = 3, pose = 'idle', frame = 0, flip = false, play = 0, label = '', into } = {}) {
  const c = into || document.createElement('canvas'); c.width = W; c.height = H; c.className = 'lo-px'; Object.assign(c.style, { width: W * scale + 'px', height: H * scale + 'px', imageRendering: 'pixelated', transform: flip ? 'scaleX(-1)' : '' });
  if (label) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', label); } else c.setAttribute('aria-hidden', 'true');
  const g = c.getContext('2d'); let t = 0, at = 0, end = 0, now = code; const put = (p, f) => { g.clearRect(0, 0, W, H); g.drawImage(cell(now, p, f), 0, 0); };
  const step = () => { if (!c.isConnected || document.hidden || performance.now() > end) { t = 0; put(pose, frame); return; } put('walk', at++); t = setTimeout(step, 140); };
  c.walk = (ms = 3200) => { if (still()) return; end = performance.now() + ms; if (!t) { at = 0; step(); } }; c.stop = () => { clearTimeout(t); t = 0; put(pose, frame); };
  c.wear = (next) => { now = next; if (!t) put(pose, frame); }; put(pose, frame); if (play) requestAnimationFrame(() => c.walk(play)); return c;
}
/** 挑某個部位的時候，縮圖框哪一塊：[x, y, 寬, 高, 放大幾倍] */
export function zone(code, part) {
  const hip = GROUND - BODY[read(code).body][1].leg, top = hip - TORSO, hy = top - 12;
  return { body: [4, 0, 28, H, 2], face: [9, hy - 2, 16, 16, 4], hair: [6, hy - 6, 22, 22, 3], hat: [6, hy - 8, 22, 22, 3], top: [6, top - 2, 22, 22, 3], low: [6, hip - 3, 22, 28, 2], shoe: [6, GROUND - 14, 22, 16, 3], prop: [1, hy, 35, H - hy, 2] }[part];
}
/** 只有那一塊的小圖 */
export function crop(code, part) { const [x, y, w, h, k] = zone(code, part), c = document.createElement('canvas'); c.width = w; c.height = h; c.className = 'lo-px'; Object.assign(c.style, { width: w * k + 'px', height: h * k + 'px', imageRendering: 'pixelated' }); c.getContext('2d').drawImage(cell(code), -x, -y); return c; }
/** 存成圖片：放大到 n 倍、可以給底色 */
export async function pixelFile(code, { n = 16, bg = '' } = {}) {
  const c = document.createElement('canvas'), pad = 4; c.width = (W + pad * 2) * n; c.height = (H + pad) * n; const g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } g.imageSmoothingEnabled = false; g.drawImage(cell(code), pad * n, pad * n / 2, W * n, H * n);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('這張圖做不出來，再試一次'))), 'image/png'));
}
