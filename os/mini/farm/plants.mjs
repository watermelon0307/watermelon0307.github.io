// 二十九種作物的樣子。plant(id, 階段) → 24×40 的像素圖，根在 y=34 左右（田的格子是 24×22，高的植物會超出格子往上長）。
// 階段：1 剛冒芽、2 小株、3 長大了還沒結果、4 可以收。光從左上來，綠色分四種，不同科的菜遠遠看就分得出來。
import { Px, ramp, col, mix, dice } from './px.mjs';

export const PW = 24, PH = 40;
const G = ramp('#2F5B49', '#437A56', '#5F9A5F', '#87B968', '#B9D685'),  // 一般的綠
  B = ramp('#2D5A5C', '#427877', '#5F998C', '#8BBBA2', '#C2DEC0'),            // 蔥、高麗菜、水仙：帶藍的綠
  Y = ramp('#4B6731', '#69893E', '#8EAC4D', '#B6CA66', '#DCE396'),            // 玉米、瓜藤：帶黃的綠
  D = ramp('#244A44', '#33664F', '#498258', '#6A9F61', '#97BD76'),            // 番茄、藍莓：深的綠
  GOLD = ramp('#94693A', '#BD8F43', '#DDB557', '#F0D27E', '#FAEBB4'), WOOD = ramp('#6B4B3A', '#8C6549', '#AD8259', '#CBA479'),
  RED = ramp('#8C2E3C', '#BE4243', '#DD6650', '#F19A7E'), PINK = ramp('#A4506F', '#CE7393', '#E8A0B5', '#F8CFD5'), PURPLE = ramp('#3A2F58', '#54437E', '#7763A3', '#A994CB'),
  WHITE = ramp('#A9B6BC', '#D2DBD9', '#EEF1EA', '#FFFEF8'), ORANGE = ramp('#9A4D2C', '#CB7538', '#E69C4D', '#F5C27B'), BLUE = ramp('#35406C', '#4C5F93', '#7189B6', '#A6BAD6'),
  TAN = ramp('#7C5A3F', '#A57F56', '#C9A373', '#E3C79B');
const M = ramp('#335C40', '#4E7F48', '#719F53', '#9CBF68', '#CBDD92');        // 瓜類的大葉子

const rad = Math.PI / 180;
/** 從一個點往外散開的一把葉子：[角度(度，0 是正上), 長, 寬] */
const fan = (b, x, y, r, list, o) => { for (const [a, len, w] of list) b.leaf(x, y, x + Math.sin(a * rad) * len, y - Math.cos(a * rad) * len, w, r, { cut: true, ...o }); };
/** 細長的葉或莖，頂端可以垂下來 */
const blade = (b, x, y, len, lean, droop, r, wide = 1) => { let px = x, py = y; for (let i = 0; i <= len; i++) { const t = i / len, qx = x + lean * t + Math.sign(lean || 1) * droop * t * t, qy = y - len * t + droop * t * t * t * 1.4, k = t < .25 ? 1 : t < .7 ? 2 : 3; b.line(px, py, qx, qy, r[Math.min(r.length - 1, k)]); if (wide > 1 && t < .82) b.line(px + 1, py, qx + 1, qy, r[Math.max(0, k - 1)]); px = qx; py = qy; } };
const berry = (b, x, y, c) => { b.rect(x, y, 2, 2, c[1]); b.set(x, y, c[3]); b.set(x + 1, y + 1, c[0]); };
const bloom = (b, x, y, c, heart) => { b.set(x, y - 1, c); b.set(x - 1, y, c); b.set(x + 1, y, c); b.set(x, y + 1, c); b.set(x, y, heart); };
const stake = (b, x, y0, y1) => { b.column(x, y0, y1, WOOD[2]); b.column(x + 1, y0, y1, WOOD[0]); b.set(x, y0, WOOD[3]); };
/** 瓜類的大葉子：心形，葉柄朝上，三條脈 */
const palm = (b, x, y, w, r = M) => { b.leaf(x + .5, y - w * .5, x + .5, y + w * .56, w, r, { fat: .36, cut: true }); b.set(x - w * .28, y - w * .1, r[2]); b.set(x + w * .3, y - w * .05, r[1]); b.set(x, y - w * .5 - 1, r[2]); };
/** 剛冒出來的芽：two＝兩片子葉，blade＝一小撮尖葉 */
const sprout = (b, spots, kind, r) => { const m = { l: r[4], g: r[3], d: r[2], s: r[1] }; for (const [x, y] of spots) if (kind === 'two') b.stamp(x - 2, y - 5, ['ll.gg', 'lggdd', '.gdd.', '..s..', '..s..'], m); else b.stamp(x - 2, y - 6, ['..l..', '..g..', 'l.g.g', 'g.gsd', '.ggd.', '..s..'], m); };
const THREE = [[6, 30], [17, 29], [11, 35]], FOUR = [[6, 29], [17, 29], [6, 35], [17, 35]], TWO = [[7, 33], [17, 33]];

const root = (r, shape, body) => (b, s) => { for (const [x, y] of THREE) { const k = s === 2 ? .62 : s === 3 ? .92 : 1.05; if (s === 4) body(b, x, y); shape(b, x, y - (s === 4 ? 2 : 0), k, r); } };
const ear = (b, x, y, flip) => b.stamp(x, y, [' hh ', ' yY ', 'gyYo', 'gYyo', 'gyYo', 'gGyo', ' Gg ', '  G '], { h: ORANGE[1], y: GOLD[3], Y: GOLD[4], o: GOLD[1], g: Y[4], G: Y[2] }, { flip });

const DRAW = {
  // 春
  ra: root(G, (b, x, y, k, r) => fan(b, x, y, r, [[-56, 7 * k, 4 * k], [54, 7 * k, 4 * k], [-20, 9 * k, 4.4 * k], [22, 8.4 * k, 4.4 * k], [2, 6 * k, 3.6 * k]]), (b, x, y) => { b.ball(x + .5, y, 2.7, 2.4, RED); b.set(x - 1, y - 1, RED[3]); b.set(x, y + 2, WHITE[1]); }),
  pe: (b, s) => {
    const top = s === 2 ? 21 : 9; stake(b, 3, top, 34); stake(b, 19, top, 34); for (let y = top + 1; y < 32; y += 6) b.row(5, 18, y, TAN[2]);
    const L = s === 2 ? [[7, 30, -1], [12, 32, 1], [16, 29, 1], [9, 26, 1], [15, 25, -1]] : [[6, 32, -1], [12, 33, 1], [18, 31, 1], [8, 28, 1], [15, 28, -1], [4, 25, -1], [11, 24, 1], [18, 25, 1], [7, 20, -1], [14, 20, 1], [19, 19, 1], [4, 17, 1], [10, 15, -1], [16, 14, 1], [7, 11, 1], [13, 10, -1]];
    for (const [x, y, d] of L) { b.leaf(x, y, x - 4 * d, y - 3, 3.6, G, { vein: false, cut: true }); b.leaf(x, y, x + 4 * d, y - 2, 3.4, G, { vein: false, cut: true, lift: -1 }); b.set(x, y + 1, G[1]); }
    if (s === 3) for (const [x, y] of [[9, 12], [15, 17], [6, 22], [17, 22], [10, 27]]) { b.rect(x, y, 2, 2, WHITE[3]); b.set(x + 1, y + 1, PINK[2]); b.set(x, y - 1, WHITE[2]); }
    if (s === 4) for (const [x, y] of [[8, 12], [15, 15], [5, 19], [11, 21], [17, 22]]) b.stamp(x, y, ['Gg.', 'yYg', 'yYG', 'yYG', 'yYG', '.Yg', '.G.'], { y: Y[4], Y: Y[3], g: Y[2], G: Y[1] });
  },
  po: (b, s) => {
    const n = s === 2 ? 5 : 11, P = [[12, 27], [7, 29], [17, 29], [10, 31], [15, 32], [5, 26], [19, 26], [12, 22], [8, 23], [16, 23], [12, 32]].slice(0, n), r = s === 4 ? G.map((c) => mix(c, col('#C9B25A'), .3)) : G;
    for (const [x, y] of P.sort((a, c) => a[1] - c[1])) fan(b, x, y + 2, r, [[-58, 5, 3.6], [58, 5, 3.6], [0, 5.4, 4]], { vein: false });
    if (s === 3) for (const [x, y] of [[9, 19], [15, 18], [18, 23]]) bloom(b, x, y, col('#E6DEF2'), GOLD[2]);
    if (s === 4) for (const [x, y, q] of [[6, 35, 3.2], [12.4, 36, 2.8], [18, 35, 3.3]]) { b.ball(x, y, q, q * .78, TAN); b.set(x + 1, y, TAN[0]); b.set(x - 1, y + 1, TAN[1]); }
  },
  st: (b, s) => {
    for (const [x, y] of TWO) {
      const k = s === 2 ? .7 : 1; for (const [a, len] of [[-24, 8], [28, 8], [-70, 6.6], [72, 6.6], [2, 5]]) { const u = x + Math.sin(a * rad) * len * k, v = y - 1 - Math.cos(a * rad) * len * k; b.line(x, y, u, v, Y[2]); fan(b, u, v + 1.4, G, [[a - 62, 3.4 * k, 3.4 * k], [a + 62, 3.4 * k, 3.4 * k], [a, 4 * k, 3.8 * k]], { vein: false }); }
      if (s === 3) { bloom(b, x - 3, y - 3, WHITE[3], GOLD[2]); bloom(b, x + 3, y - 6, WHITE[3], GOLD[2]); }
      if (s === 4) for (const [i, j] of [[-6, -1], [-1, 1], [4, 0]]) b.stamp(x + i, y + j - 2, ['.gG.', 'glrg', 'lryr', 'rrrd', '.rd.'], { g: G[4], G: G[2], r: RED[1], l: RED[3], y: GOLD[3], d: RED[0] });
    }
  },
  on: (b, s) => { for (const [x, y] of THREE) { const L = s === 2 ? 8 : 13; if (s === 4) { b.ball(x + .5, y, 3.2, 2.8, GOLD); b.column(x, y - 4, y - 2, GOLD[3]); b.set(x + 1, y + 1, GOLD[0]); } blade(b, x - 1, y - 2, L * .86, -4, s === 4 ? 5 : 1, B, 2); blade(b, x + 1, y - 2, L * .8, 4, s === 4 ? 5 : 1, B, 2); blade(b, x, y - 2, L, 1, s === 4 ? 3 : 0, B, 2); } },
  as: (b, s) => {
    if (s === 3) for (const [x, y] of [[7, 32], [17, 31]]) { b.column(x, y - 17, y, G[1]); for (let i = 0; i < 8; i++) { const w = 1 + i * .62; b.line(x, y - 16 + i * 2, x - w, y - 17 + i * 2, i % 2 ? G[2] : G[3]); b.line(x + 1, y - 16 + i * 2, x + w, y - 17 + i * 2, i % 2 ? G[1] : G[2]); } }
    for (const [x, y, L, d] of [[4, 30, 10, 0], [12, 29, 14, 0], [20, 31, 9, 1], [8, 34, 15, 0], [16, 35, 11, 1]]) {
      const n = s === 2 ? 3 : s === 3 ? 4 : L; for (let i = 0; i <= n; i++) { const o = d && i > n * .6 ? 1 : 0; if (n < 6 || i < n * .7) b.set(x - 1 + o, y - i, G[4]); b.set(x + o, y - i, G[3]); b.set(x + 1 + o, y - i, G[1]); if (n > 5 && i % 4 === 3 && i < n - 3) { b.set(x - 1 + o + (i % 8 === 3 ? 1 : 0), y - i, PURPLE[2]); b.set(x + o, y - i - 1, PURPLE[3]); } }
      const o = d && n > 5 ? 1 : 0, t = y - n - 1; b.row(x - 1 + o, x + 1 + o, t, PURPLE[2]); b.set(x - 1 + o, t, PURPLE[3]); b.row(x - 1 + o, x + o, t - 1, PURPLE[3]); b.set(x + o, t - 1, PURPLE[1]); b.set(x + o, t - 2, PURPLE[2]);
    }
  },
  tu: (b, s) => {
    const C = [RED, PINK, GOLD, PINK, RED]; [[5, 30, 13], [12, 28, 16], [19, 30, 13], [8, 35, 14], [16, 35, 13]].forEach(([x, y, L], i) => {
      const n = s === 2 ? 5 : s === 3 ? L - 3 : L; b.column(x, y - n, y, B[2]); b.leaf(x, y, x - 4, y - (s === 2 ? 6 : 9), 3.4, B, { vein: false, cut: true }); b.leaf(x + 1, y, x + 4, y - (s === 2 ? 5 : 8), 3.2, B, { vein: false, lift: -1, cut: true });
      if (s === 3) { b.rect(x - 1, y - n - 3, 2, 4, B[3]); b.set(x - 1, y - n - 3, B[4]); }
      if (s === 4) { const c = C[i]; b.stamp(x - 2, y - n - 5, ['l b d', 'lbbbd', 'lbbbd', 'lbbdd', ' bbd '], { l: c[3], b: c[2], d: c[1] }); }
    });
  },
  // 夏
  ba: (b, s) => { for (const [x, y] of THREE) { const k = s === 2 ? .66 : 1; b.column(x, y - 5 * k, y, G[1]); fan(b, x + .5, y - 1, G, [[-70, 6 * k, 4 * k], [68, 6 * k, 4 * k]], { fat: .6 }); fan(b, x + .5, y - 4 * k, G, [[-46, 6.4 * k, 4.4 * k], [46, 6.4 * k, 4.4 * k], [0, 7 * k, 4.6 * k]], { fat: .6 }); if (s === 4) { b.column(x, y - 15, y - 9, PURPLE[2]); for (const [i, j, c] of [[-1, 10, PINK[3]], [1, 11, WHITE[3]], [-1, 12, WHITE[3]], [1, 13, PINK[2]], [0, 16, PINK[3]]]) b.set(x + i, y - j, c); } } },
  cu: (b, s) => {
    const t = s === 2 ? 20 : 6; b.line(3, 35, 11, t, WOOD[2]); b.line(4, 35, 12, t, WOOD[0]); b.line(20, 35, 12, t, WOOD[1]); b.line(21, 35, 13, t, WOOD[0]); if (s > 2) { b.row(9, 15, 15, TAN[2]); b.row(6, 18, 24, TAN[2]); }
    for (const [x, y, w] of s === 2 ? [[7, 31, 6], [16, 31, 6], [12, 26, 6]] : [[12, 10, 6], [9, 16, 7], [16, 17, 7], [5, 23, 7], [12, 22, 7], [19, 25, 7], [4, 31, 6], [11, 30, 7], [19, 32, 6]]) palm(b, x, y, w);
    if (s === 3) for (const [x, y] of [[8, 20], [16, 22], [12, 26], [14, 13], [7, 28]]) bloom(b, x, y, GOLD[3], GOLD[1]);
    if (s === 4) for (const [x, y] of [[8, 19], [14, 24], [20, 28], [5, 27]]) b.stamp(x - 2, y - 1, ['.dyd.', '.lgsd', 'dlggd', 'dgggd', 'dlggd', 'dgggd', 'dlggd', 'dgggd', '.dgs.', '..d..'], { y: GOLD[3], l: col('#CFE29A'), g: col('#6FA657'), s: col('#4B7F4B'), d: G[0] });
  },
  to: (b, s) => {
    stake(b, 11, s === 2 ? 18 : 4, 35); const T = s === 2 ? [[31, -1], [29, 1], [26, -1], [24, 1]] : [[33, -1], [32, 1], [28, 1], [27, -1], [22, -1], [21, 1], [16, 1], [15, -1], [10, -1], [9, 1]];
    for (const [y, d] of T.reverse()) { const L = s === 2 ? 6 : y < 13 ? 6 : 8; b.leaf(12, y, 12 + d * L, y + 2, 4.2, D, { cut: true }); b.leaf(12 + d * L * .4, y, 12 + d * (L * .4 + 2), y - 4, 3.4, D, { vein: false, cut: true }); b.leaf(12 + d * L * .5, y + 1, 12 + d * (L * .5 + 3), y + 5, 3.4, D, { vein: false, cut: true, lift: -1 }); }
    if (s === 3) for (const [x, y] of [[8, 17], [15, 13], [16, 24], [7, 25], [9, 30]]) bloom(b, x, y, GOLD[3], GOLD[1]);
    if (s === 4) for (const [x, y, q, k] of [[7, 29, 3.2, 1], [10.5, 32.5, 3, 1], [16.6, 25, 3, 1], [18.4, 29, 2.6, 0], [8, 19, 2.8, 1], [5.4, 22, 2.2, 0], [15.4, 14.6, 2.3, 0]]) { b.ball(x, y, q, q * .95, k ? RED : ORANGE); b.set(x - 1.4, y - 1.4, k ? RED[3] : ORANGE[3]); b.set(x - 1, y - q, D[4]); b.set(x, y - q, D[3]); b.set(x + 1, y - q + .5, D[1]); }
  },
  co: (b, s) => {
    const S = s === 2 ? [[7, 32, 12], [17, 31, 11]] : [[12, 29, 24], [6, 33, 25], [18, 34, 25]]; for (const [x, y, H] of S) {
      b.column(x, y - H, y, Y[2]); b.column(x + 1, y - H, y, Y[1]); const n = s === 2 ? 3 : 5;
      for (let i = 0; i < n; i++) { const h0 = y - 3 - i * (H / (n + 1.4)), d = i % 2 ? 1 : -1; b.leaf(x + .5, h0, x + d * 5, h0 - 4, 2.8, Y, { vein: false }); b.line(x + d * 5, h0 - 4, x + d * 8, h0 - 1, d < 0 ? Y[3] : Y[1]); }
      if (s > 2) { b.line(x, y - H, x - 2, y - H - 3, GOLD[2]); b.line(x + 1, y - H, x + 3, y - H - 3, GOLD[1]); b.column(x, y - H - 4, y - H, GOLD[3]); }
      if (s === 4) ear(b, x === 18 ? 13 : x + 2, y - 17 + (x === 12 ? 3 : 0), x === 18);
    }
  },
  eg: (b, s) => {
    b.column(12, s === 2 ? 26 : 20, 35, PURPLE[1]); const L = s === 2 ? [[8, 29], [15, 28], [12, 24]] : [[4, 24], [20, 23], [8, 20], [16, 19], [12, 16], [6, 28], [18, 28], [12, 25]];
    for (const [x, y] of L) fan(b, x + .5, y + 3, D, [[-60, 6.4, 4.6], [58, 6.4, 4.6], [0, 7.4, 5]]);
    if (s === 3) for (const [x, y] of [[7, 27], [16, 27], [12, 20], [19, 21]]) bloom(b, x, y, PURPLE[3], GOLD[3]);
    if (s === 4) for (const [x, y] of [[3, 25], [15, 27], [9, 22], [19, 22]]) b.stamp(x, y, ['.gG.', 'gGGg', 'hbbd', 'hbbd', 'hbbd', 'bbbd', 'hbbd', '.bd.'], { g: D[4], G: D[2], h: PURPLE[3], b: PURPLE[1], d: PURPLE[0] });
  },
  wm: (b, s) => {
    b.path([[12, 24], [5, 22], [2, 28], [4, 35]], M[1]); b.path([[12, 24], [20, 22], [22, 29], [19, 36]], M[1]);
    for (const [x, y, w] of s === 2 ? [[6, 29, 6], [15, 28, 6], [11, 33, 6]] : [[5, 23, 7], [12, 21, 7], [19, 23, 7], [3, 30, 6], [21, 30, 6], ...(s === 3 ? [[9, 30, 7], [16, 32, 7]] : [])]) palm(b, x, y, w);
    if (s === 3) for (const [x, y] of [[7, 27], [15, 26], [12, 34]]) bloom(b, x, y, GOLD[3], GOLD[1]);
    if (s === 4) { const inside = (x, y) => ((x + .5 - 12) / 7.8) ** 2 + ((y + .5 - 31.4) / 6.4) ** 2; b.ball(12, 31.4, 7.8, 6.4, ramp('#477F50', '#65A05F', '#8DBF74', '#B7D892')); for (const o of [-5.4, -2.2, 1.4, 4.8]) for (let y = 25; y < 38; y++) { const f = 1 - ((y + .5 - 31.4) / 6.4) ** 2 * .42, x = 12 + o * f + (y % 3 ? 0 : o < 0 ? -1 : 1); for (const i of [0, 1]) if (inside(x + i, y) < .97) b.set(x + i, y, col(o < 0 ? '#2F6446' : '#27553F')); } b.path([[12, 26], [13, 24], [15, 24]], Y[2]); b.set(8, 28, col('#E4F2C4')); b.set(9, 27, col('#E4F2C4')); }
  },
  su: (b, s) => {
    for (const [x, y, H] of s === 2 ? [[8, 33, 9], [16, 32, 8]] : [[17, 32, 25], [7, 34, 20]]) {
      b.column(x, y - H, y, G[2]); b.column(x + 1, y - H, y, G[1]); for (let i = 0; i < (s === 2 ? 2 : 3); i++) { const h0 = y - 3 - i * 5, d = i % 2 ? 1 : -1; b.leaf(x + .5, h0, x + d * 7, h0 - 2, 5, G, { fat: .4, cut: true }); }
      if (s === 3) { b.ball(x + .5, y - H - 1, 3.2, 3.2, G); b.set(x, y - H - 3, GOLD[2]); b.set(x + 1, y - H - 3, GOLD[3]); }
      if (s === 4) { const X = x + .5, Q = y - H; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + .2, lit = Math.sin(a) + Math.cos(a) < .2; b.leaf(X + Math.cos(a) * 1.6, Q + Math.sin(a) * 1.6, X + Math.cos(a) * 7, Q + Math.sin(a) * 6.4, 2.6, lit ? [GOLD[1], GOLD[2], GOLD[3], GOLD[4]] : [GOLD[0], GOLD[1], GOLD[2], GOLD[3]], { vein: false, fat: .6 }); } b.ball(X, Q, 3.4, 3.2, ramp('#4A3226', '#6B4630', '#8E6440')); b.set(X - 1.5, Q - 1.5, col('#C39A62')); b.set(X, Q - 2, col('#A97C4C')); }
    }
  },
  bl: (b, s) => {
    b.path([[12, 35], [11, 30], [7, 26]], WOOD[1]); b.path([[12, 34], [13, 29], [17, 25]], WOOD[0]); const L = s === 2 ? [[8, 27], [15, 26], [12, 23]] : [[6, 27], [18, 27], [12, 28], [8, 22], [16, 22], [12, 18], [4, 23], [20, 23]]; const r = dice(5);
    for (const [x, y] of L) { b.ball(x, y, 4.4, 4, D, { rough: .7, seed: x * 3 }); for (let i = 0; i < 5; i++) { const u = x + r.int(-3, 2), v = y + r.int(-3, 2); b.set(u, v, D[4]); b.set(u + 1, v, D[3]); } }
    if (s === 3) for (const [x, y] of [[7, 21], [15, 19], [18, 26], [10, 27], [12, 23]]) { b.rect(x, y, 2, 2, WHITE[2]); b.set(x, y + 2, WHITE[1]); }
    if (s === 4) for (const [x, y] of [[5, 26], [7, 27], [6, 24], [16, 25], [18, 24], [17, 27], [11, 20], [13, 21], [12, 18], [9, 23], [14, 29], [11, 30]]) berry(b, x, y, BLUE);
  },
  // 秋
  sw: (b, s) => {
    const L = s === 2 ? [[7, 32], [13, 30], [17, 33]] : [[4, 26], [12, 24], [19, 26], [8, 28], [16, 28], [4, 32], [12, 32], [20, 32]]; b.path([[2, 33], [8, 30], [16, 31], [22, 33]], PURPLE[2]); for (const [x, y] of L) { b.leaf(x + .5, y - 3, x + .5, y + 4, 7, G, { fat: .34, cut: true }); b.set(x, y - 4, PURPLE[2]); }
    if (s === 4) for (const [x, y, k] of [[6, 35, 0], [16, 36, 1]]) b.leaf(x - 5, y - 1, x + 5, y + (k ? 0 : 1), 5.4, ramp('#7E3550', '#A34C62', '#C06F7B', '#DB9A9C'), { vein: false, fat: .5, cut: true });
  },
  pu: (b, s) => {
    b.path([[12, 24], [5, 23], [2, 29]], M[1]); b.path([[12, 24], [19, 23], [22, 30]], M[1]);
    for (const [x, y, w] of s === 2 ? [[6, 30, 7], [16, 29, 7], [11, 34, 6]] : [[4, 25, 8], [12, 21, 8], [20, 25, 8], [2, 32, 6], [21, 33, 6], ...(s === 3 ? [[9, 30, 8], [16, 32, 7]] : [])]) palm(b, x, y, w);
    if (s === 3) for (const [x, y] of [[7, 27], [15, 26], [12, 35]]) { bloom(b, x, y, GOLD[3], ORANGE[1]); b.set(x - 1, y - 1, GOLD[2]); b.set(x + 1, y + 1, GOLD[2]); }
    if (s === 4) { b.ball(5.5, 32, 4.4, 5, ORANGE); b.ball(18.5, 32, 4.4, 5, ORANGE, { lift: -.2 }); b.ball(8.8, 32, 4.4, 5.8, ORANGE); b.ball(15.4, 32, 4.4, 5.8, ORANGE, { lift: -.1 }); b.ball(12.1, 32, 3.8, 6.2, ORANGE, { lift: .08 }); b.column(7, 29, 35, ORANGE[1]); b.column(10, 28, 36, ORANGE[1]); b.column(15, 28, 36, ORANGE[0]); b.column(18, 29, 35, ORANGE[0]); b.stamp(10, 22, ['.lg.', '.lgd', '..gd', '.lgd'], { l: G[4], g: G[2], d: G[0] }); }
  },
  ta: (b, s) => {
    const L = s === 2 ? [[7, 24, 6], [16, 23, 6], [12, 20, 6]] : [[6, 18, 9], [18, 17, 9], [12, 11, 10], [3, 25, 7], [21, 24, 7]], at = s === 4 ? 31 : 34; if (s === 4) { b.ball(12, 34, 5.4, 3.8, ramp('#5C4238', '#7D5C4B', '#A08068', '#C5A88C')); b.row(8, 15, 33, col('#6A4D41')); b.row(8, 14, 35, col('#5C4238')); b.set(9, 32, col('#D8C0A4')); }
    for (const [x, y] of L) b.path([[12, at], [Math.round((x + 12) / 2), Math.round((y + at) / 2) - 1], [x, y + 1]], [PURPLE[3], G[3], G[3]]); for (const [x, y, w] of L) b.leaf(x + .5, y - w * .55, x + .5, y + w * .72, w, G, { fat: .36, cut: true });
  },
  ri: (b, s) => {
    const gold = s === 4, A = gold ? ramp('#7F7A35', '#A79A42', '#C9B955', '#E0D07A') : s === 3 ? Y : G, H = s === 2 ? 9 : 16;
    for (const [x, y] of [[5, 30], [12, 29], [19, 30], [8, 35], [16, 35]]) {
      for (const [l, k] of [[-4, .7], [4, .7], [-2, .92], [2, .88], [0, 1]]) blade(b, x + Math.sign(l), y, H * k, l, .5, A);
      if (s >= 3) for (const [dx, h0, d] of [[-3, H - 1, -1], [3, H, 1]]) for (let i = 0; i < (gold ? 7 : 4); i++) { const u = x + dx + d * Math.round(Math.sin(i / 6 * 1.5) * 2.4), v = y - h0 + Math.round(i * i / 6); b.set(u, v, gold ? GOLD[i % 2 ? 2 : 4] : Y[4]); if (gold) b.set(u + (d > 0 ? 1 : -1), v + 1, GOLD[1]); }
    }
  },
  gr: (b, s) => {
    stake(b, 3, s === 2 ? 18 : 10, 35); stake(b, 19, s === 2 ? 18 : 10, 35); const t = s === 2 ? 19 : 11; b.row(1, 22, t, WOOD[3]); b.row(1, 22, t + 1, WOOD[1]); b.path([[12, 35], [11, 28], [12, 21], [11, t + 1]], WOOD[1]);
    for (const [x, y, w] of s === 2 ? [[7, 20, 6], [14, 18, 6], [11, 26, 6]] : [[3, 11, 7], [9, 8, 7], [15, 8, 7], [20, 11, 7], [6, 14, 7], [12, 13, 7], [18, 15, 6]]) palm(b, x, y, w, G);
    if (s === 3) for (const [x, y] of [[4, 18], [11, 18], [17, 18]]) for (const [i, j] of [[0, 0], [2, 0], [4, 0], [1, 2], [3, 2], [2, 4]]) b.set(x + i, y + j, Y[4]);
    if (s === 4) for (const [x, y] of [[4, 17], [11, 16], [17, 18]]) for (const [i, j] of [[0, 0], [2, 0], [4, 0], [1, 2], [3, 2], [0, 3], [4, 3], [2, 4], [1, 5], [3, 5], [2, 7]]) berry(b, x + i - 1, y + j, PURPLE);
  },
  sh: (b, s) => {
    const L = ramp('#4C382F', '#654A3B', '#7F5E49', '#A07B5E'), r = dice(3); b.rect(1, 26, 20, 9, L[1]); b.row(1, 20, 26, L[3]); b.rect(1, 27, 20, 2, L[2]); b.row(1, 20, 33, L[0]); b.row(2, 20, 34, L[0]);
    for (let i = 0; i < 16; i++) { const x = r.int(2, 15), q = 27 + r.int(1, 6); b.row(x, x + r.int(1, 4), q, L[0]); } for (let i = 0; i < 7; i++) { const x = r.int(1, 17); b.row(x, x + r.int(1, 2), 26, G[3]); b.set(x, 27, G[2]); }
    b.ell(21, 30.5, 2.4, 4.4, TAN[2]); b.ell(21, 30.5, 1.4, 2.6, TAN[1]); b.set(21, 30, TAN[0]); b.set(20, 27, TAN[3]);
    const C = { l: col('#DDBB92'), c: col('#B98860'), b: col('#8D5D45'), d: col('#5F3D33'), w: WHITE[3], s: WHITE[2], e: TAN[2] };
    const cap = s === 2 ? ['.lb.', '.se.'] : s === 3 ? ['.lcb.', 'lccbd', '.see.'] : ['..lccc..', '.lcwccb.', 'lcccwcbd', 'cwcbbbdd', '.deeeed.', '...ss...', '...se...'];
    if (s === 1) for (const [x, y] of [[4, 29], [9, 31], [13, 28], [17, 31]]) { b.set(x, y, TAN[3]); b.set(x + 1, y, TAN[2]); }
    else for (const [x, y] of [[9, 26], [17, 27], [4, 30], [13, 33]]) b.stamp(x - Math.floor(cap[0].length / 2), y - cap.length + 2, cap, C);
  },
  cs: (b, s) => {
    const F = [[5, 14, 0], [12, 10, 1], [19, 13, 2], [8, 20, 2], [16, 20, 0], [3, 23, 1], [21, 22, 1]], C = [PINK, WHITE, ramp('#8E3B66', '#B65084', '#D27CA3', '#EDB1C6')]; const r = dice(4);
    for (const [x, y] of F) { const q = s === 2 ? y + 10 : y; b.path([[12 + Math.round((x - 12) * .4), 35], [Math.round((x + 12) / 2), Math.round((q + 34) / 2)], [x, q]], G[1]); for (let i = 0; i < (s === 2 ? 3 : 6); i++) { const t = r(), u = 12 + (x - 12) * (1 - t * .6), v = q + (34 - q) * t; b.line(u, v, u + (i % 2 ? 3 : -3), v - 2, G[i % 3 ? 2 : 3]); } }
    if (s === 3) for (const [x, y] of F) { b.rect(x - 1, y - 1, 2, 3, G[3]); b.set(x - 1, y - 1, PINK[2]); }
    if (s === 4) for (const [x, y, k] of F) { const c = C[k]; b.stamp(x - 3, y - 3, [' ll ll', 'llbbll', ' lyybd', 'lbyybd', 'llbbdd', ' bb dd'], { l: c[3], b: c[2], d: c[1], y: GOLD[2] }); }
  },
  // 冬
  sp: (b, s) => { for (const [x, y] of THREE) { const k = s === 2 ? .62 : s === 3 ? .84 : 1.02; fan(b, x, y, D, [[-22, 9 * k, 5 * k], [24, 9 * k, 5 * k], [-60, 8 * k, 5 * k], [62, 8 * k, 5 * k], [2, 7 * k, 4.4 * k]], { fat: .62 }); if (s === 4) { b.set(x, y, PINK[2]); b.set(x + 1, y, PINK[0]); } } },
  sc: (b, s) => { for (const [x, y] of FOUR) { const L = s === 2 ? 7 : s === 3 ? 12 : 16; for (const [o, l, k] of [[-1, -3, .8], [2, 3, .78], [0, -1, 1], [1, 1, .9]]) blade(b, x + o, y, L * k, l, 0, B); if (s === 4) { b.stamp(x - 1, y - 5, ['.gg.', 'gGgd', 'WgWd', 'WWwd', 'WWwd', '.Ww.', '.e.e'], { g: B[4], G: B[3], d: WHITE[0], W: WHITE[3], w: WHITE[2], e: TAN[3] }); } } },
  da: (b, s) => {
    for (const [x, y] of TWO) {
      const k = s === 2 ? .6 : s === 3 ? .92 : 1, q = y - (s === 4 ? 5 : 0); if (s === 4) b.stamp(x - 2, y - 4, ['WWWwd', 'WWWwd', 'WWWwd', 'WWwwd', 'WWWwd', '.wwd.'], { W: WHITE[3], w: WHITE[2], d: WHITE[0] });
      for (const [a, len] of [[-58, 10], [56, 10], [-34, 12], [36, 12], [-10, 13], [14, 12]]) { const ux = Math.sin(a * rad), uy = -Math.cos(a * rad), n = len * k; b.leaf(x + .5, q, x + .5 + ux * n, q + uy * n, 3.6 * k, G, { fat: .72, cut: true }); if (s > 2) for (const f of [.36, .56]) { b.set(x + ux * n * f + uy * 2, q + uy * n * f - ux * 2, G[1]); b.set(x + ux * n * f - uy * 2, q + uy * n * f + ux * 2, G[3]); } }
      if (s === 4) b.stamp(x - 2, y - 7, ['.gGd.', 'gGGdd', 'gyydd', '.yyy.'], { g: G[3], G: G[2], d: G[1], y: Y[3] });
    }
  },
  ca: (b, s) => { for (const [x, y] of THREE) { const k = s === 2 ? .6 : s === 3 ? .92 : 1, q = y - (s === 4 ? 2 : 0); if (s === 4) { b.rect(x - 1, y - 2, 4, 4, ORANGE[2]); b.column(x - 1, y - 2, y + 1, ORANGE[3]); b.column(x + 2, y - 2, y + 1, ORANGE[1]); b.row(x, x + 1, y + 2, ORANGE[0]); } for (const [dx, dy] of [[-6, -6], [5, -6], [-3, -10], [3, -9], [0, -11]]) { const ex = x + dx * k, ey = q + dy * k; b.line(x, q, ex, ey, G[1]); for (const f of [.4, .62, .84, 1]) { const u = x + dx * k * f, v = q + dy * k * f; b.set(u - 1, v, G[3]); b.set(u + 1, v, G[2]); b.set(u - 1, v - 1, G[4]); if (f < 1) { b.set(u - 2, v - 1, G[3]); b.set(u + 2, v - 1, G[2]); } } } } },
  cb: (b, s) => {
    const k = s === 2 ? .56 : s === 3 ? .88 : 1, y = 32; for (const [a, len, w] of [[-100, 11, 8], [100, 11, 8], [-62, 11, 8.6], [62, 11, 8.6], [-28, 11, 8], [28, 11, 8], [180, 6.4, 9]]) b.leaf(12, y - 1, 12 + Math.sin(a * rad) * len * k, y - 1 - Math.cos(a * rad) * len * k * .86, w * k, B, { fat: .62, cut: true });
    if (s > 2) { const q = s === 3 ? 4 : 6.2; b.ball(12, y - 2, q, q * .86, ramp('#4F8575', '#7DAF92', '#A9CFA8', '#D2E7C3', '#ECF5DD')); b.path([[12, y + 2], [12, y - 1], [9, y - 5]], col('#CFE5C2')); b.path([[13, y + 1], [15, y - 3]], col('#8FBC9C')); b.path([[10, y + 1], [8, y - 2]], col('#D9ECCB')); }
  },
  wh: (b, s) => {
    const gold = s === 4, A = gold ? ramp('#A77F3E', '#C79E4C', '#E0BE68', '#F2DA94') : s === 3 ? Y : G; let n = 0;
    for (const [y, xs] of [[29, [4, 9, 14, 19]], [32, [6, 12, 17, 22]], [35, [3, 9, 14, 20]]]) for (const x of xs) {
      const L = (s === 2 ? 8 : 15) + [0, 2, -1, 1, -2][n++ % 5], lean = [0, 1, -1][n % 3]; b.line(x, y, x + lean, y - L, A[n % 3 ? 1 : 2]); if (n % 2) b.line(x, y - 4, x + (n % 4 ? 3 : -3), y - 7, A[2]);
      if (s >= 3) { const u = x + lean, v = y - L; b.stamp(u - 1, v - 6, ['l.l', '.l.', 'lhd', '.hd', 'lh.', 'lhd', '.hd'], { l: A[3], h: A[2], d: A[gold ? 0 : 1] }); }
    }
  },
  na: (b, s) => {
    for (const [x, y] of [[5, 31], [12, 29], [19, 31], [8, 35], [16, 35]]) { for (const [o, l] of [[-2, -2], [0, 0], [2, 2]]) blade(b, x + o, y, s === 2 ? 7 : 11, l, 0, B); }
    if (s >= 3) for (const [x, y] of [[4, 19], [11, 14], [18, 18], [8, 24], [16, 24]]) { b.column(x + 1, y, y + 9, B[2]); if (s === 3) { b.rect(x, y - 2, 2, 4, B[4]); b.set(x + 1, y - 2, WHITE[2]); } else b.stamp(x - 2, y - 3, ['  w w  ', ' wwwww ', 'wwyyyw ', ' wyoyww', ' wyyyw ', '  w wd '], { w: WHITE[3], d: WHITE[1], y: GOLD[3], o: ORANGE[2] }); }
  }
};
const BLADE = new Set(['on', 'sc', 'tu', 'na', 'ri', 'wh', 'co', 'as']), LONE = new Set(['wm', 'pu', 'ta', 'to', 'eg', 'bl', 'gr', 'cb']), PAIR = new Set(['pe', 'cu', 'st', 'da', 'ri', 'co', 'su']);
const memo = new Map();
export function plant(id, stage) {
  const k = id + stage; let b = memo.get(k); if (b) return b; b = new Px(PW, PH); memo.set(k, b);
  if (stage === 1 && id !== 'sh') sprout(b, LONE.has(id) ? [[12, 33]] : PAIR.has(id) ? TWO : FOUR, BLADE.has(id) ? 'blade' : 'two', BLADE.has(id) ? B : id === 'cu' || id === 'pu' || id === 'wm' ? Y : G);
  else if (stage > 0) DRAW[id](b, stage);
  return b.rim();
}
export const PLANTS = Object.keys(DRAW);
export { G, B, Y, D, GOLD, WOOD, RED, PINK, PURPLE, WHITE, ORANGE, BLUE, TAN };
