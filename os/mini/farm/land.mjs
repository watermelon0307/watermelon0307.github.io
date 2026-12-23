// 農場的地：遠處的樹林、草地、田土、小屋、大樹、籬笆，和最下面的泥土剖面。
// 整塊地用雜訊一點一點算（不是重複的磚），每個聊天室的種子不同，草叢和石頭的位置就不一樣。
import { Px, ramp, col, mix, lean, dice, noise, at2, bayer } from './px.mjs';
import { G, WOOD, TAN, GOLD, WHITE, PINK, ORANGE } from './plants.mjs';

export const LW = 320, CX = 160;                           // 整片地的寬與中線（手機只看得到中間 195）
export const PLOT = { w: 24, h: 22, x: 88, y: 102 };       // 田的格子：最多 6×6，第 0 格的左上角
/** 田有幾排，地就有多深：田的下緣、草地的下緣、整張圖的高（下面 20 點是泥土剖面） */
export const depth = (open) => { const low = PLOT.y + Math.max(3, ...open.map((i) => Math.floor(i / 6) + 1)) * PLOT.h, floor = Math.min(264, low + 44); return { low, floor, h: floor + 20 }; };
const floorOf = (b) => b.h - 20;
export const plotAt = (i) => ({ x: PLOT.x + (i % 6) * PLOT.w, y: PLOT.y + Math.floor(i / 6) * PLOT.h });

const GRASS = [ramp('#54805E', '#6E9A69', '#86AF72', '#9FC280', '#BFD798'), ramp('#3F7056', '#558761', '#6C9F69', '#86B575', '#AACB8B'), ramp('#7F7A45', '#9C9350', '#B5AA60', '#CBC077', '#E0D79A'), ramp('#93A6BB', '#B4C3D2', '#CFDAE4', '#E4EBF1', '#F6F9FB')];
const TREE = [ramp('#7E5570', '#AE7390', '#D79DB0', '#EFC6CC', '#FBE6E3'), ramp('#28524B', '#386C54', '#51885C', '#76A568', '#A3C47F'), ramp('#7A3F33', '#A9553A', '#CF7A45', '#E6A35B', '#F5CC86'), null];
const WOODS = [ramp('#5F8782', '#79A08F', '#98B99E'), ramp('#4D7B77', '#658F80', '#82A78E'), ramp('#8A7C66', '#A8936C', '#C4AE7E'), ramp('#7F93A6', '#A2B4C3', '#DDE6ED')];
export const DRY = ramp('#6A4B3B', '#87654A', '#A37E5B', '#BC9872', '#D2B28C'), WET = ramp('#432F2C', '#5A3F37', '#705042', '#886552', '#A17F69');
const ROOF = ramp('#465A74', '#5B728F', '#738BA8', '#90A6BF', '#B4C5D6'), WALL = ramp('#B7A78E', '#D3C5AA', '#E9DDC5', '#F6EEDD'), STONE = ramp('#616B78', '#838D98', '#A7AFB6', '#C9CED1', '#E4E7E8');
const SHADE = '#2F4A5C';
const snowy = (s) => s === 3;
/** 扭一扭再取的雜訊：色塊的邊是彎的，看不出格子 */
const drift = (x, y, size, seed) => { const u = (x * .82 + y * .57) / size, v = (y * .82 - x * .57) / size; return noise(u + noise(u * 1.7, v * 1.7, seed + 1) * 1.3, v + noise(u * 1.7 + 9, v * 1.7, seed + 2) * 1.3, seed); };
/** 圓滑的曲線：把轉折點串成一條彎彎的路 */
const curve = (p) => { const out = []; for (let i = 0; i + 1 < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < 6; k++) { const t = k / 6, f = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); } } return [...out, p.at(-1)]; };
/** 一叢矮樹 */
export function bush(b, x, y, w, season, seed = 1, fruit = null) {
  const r = dice(seed * 97 + 3), c = season === 3 ? ramp('#5E7480', '#7F95A0', '#B9C8D3', '#E6EDF2', '#FAFCFD') : season === 2 ? ramp('#6E5A32', '#8F7638', '#B39548', '#CFB565', '#E6D491') : season === 0 ? G : TREE[1], n = Math.round(w / 2.4);
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : .5, q = 3.2 + r() * 2 + Math.sin(t * Math.PI) * 2.4; b.ball(x - w / 2 + t * w, y - q * .8 - Math.sin(t * Math.PI) * w * .12, q, q * .84, c, { rough: .45, seed: seed + i * 5, lift: -.16 + (1 - t) * .16, grain: .3 }); }
  // 葉子的碎點：沒有它，一叢樹會像一顆光滑的石頭
  for (let i = 0; i < w * 2.6; i++) { const u = Math.round(x + (r() - .5) * w * 1.3), v = Math.round(y - r() * w * .62), k = c.indexOf(b.get(u, v)); if (k > 0 && k < 4) b.set(u, v, c[r() < .55 ? k + 1 : k - 1]); }
  if (fruit) for (let i = 0; i < w / 3; i++) { const u = Math.round(x + (r() - .5) * w * .9), v = Math.round(y - 2 - r() * w * .3); if (b.get(u, v)) { b.set(u, v, fruit[2]); b.set(u, v + 1, fruit[0]); } }
}

/** 影子：把那一塊往冷的深色靠 */
const shadow = (b, cx, cy, rx, ry, t = .3) => b.ell(cx, cy, rx, ry, (x, y) => (b.get(x, y) ? mix(b.get(x, y), col(SHADE), t) : 0));

// ---------- 遠處的樹林 ----------
function woods(b, season, seed) {
  const r = dice(seed + 11), tones = WOODS[season], fog = '#DCE6EE';
  for (let y = 44; y < 60; y++) for (let x = 0; x < LW; x++) if (y > 46 + noise(x / 7, 4, seed) * 6) b.set(x, y, mix(tones[0], col(fog), .3));
  const layer = (base, tall, t, step, sd) => {
    const c = lean(tones, fog, t);
    for (let x = -10; x < LW + 12; x += step + r.int(-2, 3)) {
      const y = base + r.int(-2, 2), hh = tall * (.72 + r() * .5), big = noise(x / 40, sd, seed) > .46;
      if (big) { const w = hh * .42; for (let i = 0; i < 5; i++) b.ball(x + (r() - .5) * w * 1.1, y - hh * (.42 + r() * .42), w * (.5 + r() * .22), w * (.46 + r() * .2), c, { rough: .5, seed: sd + i }); b.rect(Math.round(x) - 1, Math.round(y - hh * .3), 2, Math.round(hh * .3), c[0]); }
      else { for (let i = 0; i < hh; i++) { const w = Math.max(0, (i / hh) * hh * .27 * (.72 + .28 * ((i % 6) / 6)) + at2(x, i, sd) * 1.2), q = Math.round(y - hh + i); for (let u = -Math.round(w); u <= Math.round(w); u++) b.set(Math.round(x) + u, q, snowy(season) && i % 6 < 2 && u < w * .5 ? c[2] : u < -w * .25 ? c[2] : u > w * .3 ? c[0] : c[1]); } }
      if (snowy(season) && big) for (let i = 0; i < 9; i++) { const u = Math.round(x + (r() - .5) * hh * .6), v = Math.round(y - hh * (.6 + r() * .3)); if (b.get(u, v)) b.row(u, u + r.int(1, 3), v, c[2]); }
    }
  };
  layer(46, 30, .66, 9, 21); layer(51, 33, .4, 10, 22); layer(57, 30, .14, 12, 23);
  // 樹腳下的灌木：把樹幹之間的縫補起來
  const low = lean([tones[0], tones[1], tones[2]], fog, .06); for (let x = -4; x < LW + 6; x += 6) b.ball(x + r.int(-1, 1), 56 + r.int(-1, 2), 5.4 + r() * 2, 5 + r() * 2.4, low, { rough: .4, seed: x, lift: -.1 });
  // 樹林的上緣用網點融進霧裡
  for (let y = 0; y < 34; y++) for (let x = 0; x < LW; x++) if (b.get(x, y) && bayer(x, y) > (y + 2) / 26) b.d[y * LW + x] = 0;
}

// ---------- 草地 ----------
const tuft = (b, x, y, g, k) => { const c = [g[1], g[3], g[4], g[0]]; if (k === 0) { b.column(x, y - 2, y, c[1]); b.column(x + 1, y - 3, y, c[0]); b.column(x + 2, y - 1, y, c[1]); } else if (k === 1) { b.set(x, y, c[0]); b.set(x + 1, y - 1, c[1]); b.set(x + 2, y, c[0]); } else if (k === 2) { b.column(x, y - 1, y, c[0]); b.column(x + 2, y - 2, y, c[1]); b.set(x + 3, y - 3, c[2]); b.column(x + 4, y - 1, y, c[0]); } else { b.row(x, x + 2, y, c[0]); b.set(x + 1, y - 1, c[1]); } };
const flower = (b, x, y, c, heart, g) => { b.set(x, y + 1, g[0]); b.set(x, y + 2, g[0]); b.set(x - 1, y, c); b.set(x + 1, y, c); b.set(x, y - 1, c); b.set(x, y, heart); };
function grass(b, season, seed, taken) {
  const g = GRASS[season], GROUND = floorOf(b), r = dice(seed + 5), dim = mix(g[2], g[1], .5), lit = mix(g[2], g[3], .5);
  b.each((x, y) => {
    if (y < 44 || y >= GROUND) return 0; const top = 50 + noise(x / 9, 3, seed) * 5; if (y < top) return 0;
    const k = drift(x, y * 1.5, 30, seed) * .7 + drift(x, y * 1.5, 10, seed + 5) * .3 + (bayer(x, y) - .5) * .09;
    return k < .34 ? dim : k > .61 ? lit : g[2];
  });
  // 遠的地方淡一點，跟樹林接起來
  for (let y = 48; y < 74; y++) for (let x = 0; x < LW; x++) { const c = b.get(x, y); if (c && bayer(x, y) > (y - 46) / 28) b.set(x, y, mix(c, col(snowy(season) ? '#E9EFF4' : '#C9D9CF'), .34)); }
  // 草叢：離彼此至少 7 點，才不會一坨一坨
  const spots = [], far = (x, y, d) => spots.every(([a, c]) => (a - x) ** 2 + ((c - y) * 1.4) ** 2 > d * d);
  for (let i = 0; i < 2600 && spots.length < 420; i++) { const x = r.int(2, LW - 6), y = r.int(58, GROUND - 3); if (taken(x, y) || !far(x, y, 7)) continue; spots.push([x, y]); if (snowy(season) && r() < .55) { b.row(x, x + r.int(1, 3), y, g[1]); continue; } tuft(b, x, y, snowy(season) ? ramp('#7E8A66', '#A3A777', '#B9BC8D', '#CFCFA5', '#DEDDBC') : g, r.int(0, 3)); }
  const kinds = [[[PINK[2], GOLD[3]], [WHITE[3], GOLD[2]], [col('#B9A6DA'), WHITE[3]]], [[WHITE[3], GOLD[2]], [GOLD[3], ORANGE[2]], [col('#93B4DE'), WHITE[3]]], [[ORANGE[2], GOLD[3]], [WHITE[2], GOLD[1]], [col('#C08AA8'), GOLD[3]]], [[col('#C64F5A'), GOLD[3]]]][season];
  for (let i = 0; i < (snowy(season) ? 70 : 520); i++) { const x = r.int(4, LW - 6), y = r.int(62, GROUND - 6), n = noise(x / 16, y / 13, seed + 40); if (n < .6 || taken(x, y, 2)) continue; const [c, k] = kinds[Math.floor(noise(x / 40, y / 40, seed + 41) * kinds.length * .999)]; flower(b, x, y, c, k, g); }
  for (let i = 0; i < 26; i++) { const x = r.int(6, LW - 10), y = r.int(66, GROUND - 6); if (taken(x, y, 3)) continue; const w = r.int(1, 3); b.ball(x, y, w + 1, w * .8 + .6, STONE); b.row(x - w, x + w + 1, y + Math.round(w * .7) + 1, mix(g[1], col(SHADE), .25)); if (snowy(season)) b.row(x - w + 1, x + w - 1, y - Math.round(w * .6), WHITE[3]); }
  if (season === 2) for (let i = 0; i < 90; i++) { const x = r.int(4, LW - 4), y = r.int(64, GROUND - 3); if (taken(x, y)) continue; b.set(x, y, r.pick([ORANGE[1], ORANGE[2], col('#B8543C'), GOLD[2]])); if (r() < .5) b.set(x + 1, y, ORANGE[0]); }
  if (season === 0) for (let i = 0; i < 70; i++) { const x = 206 + r.int(-12, 58), y = 88 + r.int(-10, 26); if (!taken(x, y)) b.set(x, y, r.pick([PINK[2], PINK[3]])); }
}

// ---------- 路與田 ----------
const PATH = ramp('#A48C6B', '#BCA482', '#D0BC9B', '#E2D3B7');
function trail(b, season, seed, points, wide, stone) {
  const near = (x, y) => { let m = 1e9; for (let i = 0; i + 1 < points.length; i++) { const [ax, ay] = points[i], [cx, cy] = points[i + 1], dx = cx - ax, dy = cy - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, (y - ay - dy * t) * 1.2)); } return m; };
  const GROUND = floorOf(b), pal = snowy(season) ? ramp('#A9B4BF', '#C2CAD1', '#D5DBE0', '#E6EAED') : PATH;
  b.each((x, y, c) => { if (!c || y >= GROUND) return 0; const d = near(x, y) + (noise(x / 5, y / 5, seed + 60) - .5) * 4; if (d > wide) return 0; const n = noise(x / 7, y / 5, seed + 61); return d > wide - 1.2 ? pal[0] : n < .32 ? pal[1] : n > .7 ? pal[3] : pal[2]; });
  if (!stone) return;
  // 石板：沿著路一塊一塊放，左右錯開
  const r = dice(seed + 9); let gone = 4, n = 0; for (let i = 0; i + 1 < points.length; i++) { const [ax, ay] = points[i], [cx, cy] = points[i + 1], L = Math.hypot(cx - ax, cy - ay); gone += L; if (gone < 7.5) continue; gone = 0; const side = n++ % 2 ? 1.1 : -1.1, x = ax + (cy - ay) / (L || 1) * side, y = ay - (cx - ax) / (L || 1) * side; if (y > GROUND - 5) continue; const w = 2.8 + r() * 1.4; b.ell(x + .6, y + 1, w, 2.5, PATH[0]); b.ell(x, y, w, 2.3, (u, v, p, q) => (q < -.35 ? STONE[4] : p > .5 || q > .55 ? STONE[2] : STONE[3])); }
}
/** 一格田土。wet 濕、fed 施過肥、n 用來讓每一格的土塊長得不一樣 */
export function soil(b, x, y, { wet = false, fed = false, seed = 0, snow = false } = {}) {
  const s = wet ? WET : DRY, W = PLOT.w, H = PLOT.h;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const ridge = (j + 1 + Math.round(noise((x + i) / 7, y + j, seed) * 1.2)) % 6, n = at2(x + i, y + j, seed), m = noise((x + i) / 4, (y + j) / 2.4, seed + 3);
    let k = ridge === 0 ? 3 : ridge === 1 ? (m > .55 ? 3 : 2) : ridge === 4 ? 1 : ridge === 5 ? (m > .4 ? 0 : 1) : 2; if (m > .74 && k < 3) k++; if (m < .2 && k > 1) k--; if (n > .985) k = 4; else if (n < .02) k = 0;
    if (i === 0 || i === W - 1) k = Math.max(0, k - 1);
    b.set(x + i, y + j, snow && ridge < 2 && m > .42 ? WHITE[m > .6 ? 3 : 2] : s[k]);
  }
  if (wet) for (let i = 0; i < 5; i++) { const u = x + 3 + Math.floor(at2(i, x + y, seed) * (W - 6)), v = y + 2 + Math.floor(at2(i + 9, x + y, seed) * (H - 4)); b.row(u, u + 1, v, col('#A9B7BE')); }
  if (fed) for (let i = 0; i < 9; i++) { const u = x + 2 + Math.floor(at2(i, x - y, seed + 5) * (W - 4)), v = y + 2 + Math.floor(at2(i + 5, x - y, seed + 6) * (H - 4)); b.set(u, v, i % 3 ? col('#E8DDBE') : col('#C7B380')); }
}
/** 田的外框：草往裡面長一點、土在草下面有一道影子 */
function bed(b, season, seed, open) {
  const g = GRASS[season], on = (x, y) => { const c = Math.floor((x - PLOT.x) / PLOT.w), r = Math.floor((y - PLOT.y) / PLOT.h); return c >= 0 && c < 6 && r >= 0 && r < 6 && open.has(r * 6 + c); };
  b.each((x, y) => {
    let near = false; for (const [i, j] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) if (on(x + i, y + j)) near = true; if (!near || on(x, y)) return 0;
    const n = noise(x / 3.2, y / 3.2, seed + 70); if (!on(x, y + 2) && !on(x, y - 2) && !on(x - 2, y) && !on(x + 2, y) && n < .5) return 0; return on(x, y + 1) || on(x, y + 2) ? DRY[0] : on(x, y - 1) || on(x, y - 2) || on(x, y - 3) ? (on(x, y - 1) ? DRY[1] : mix(g[1], col(SHADE), .2)) : DRY[1];
  }, PLOT.x - 6, PLOT.y - 6, PLOT.x + 6 * PLOT.w + 6, PLOT.y + 6 * PLOT.h + 6);
}

// ---------- 小屋、大樹 ----------
export function hut(season, lit) {
  const b = new Px(74, 78), sn = snowy(season), x0 = 6, top = 14, r = dice(77);
  // 牆：灰泥、木框、石頭地基
  b.rect(x0 + 4, top + 28, 52, 28, WALL[2]); b.each((x, y, c) => (c === WALL[2] ? (noise(x / 6, y / 4, 3) > .62 ? WALL[3] : noise(x / 5, y / 4, 8) < .26 ? WALL[1] : 0) : 0));
  for (const x of [x0 + 4, x0 + 28, x0 + 54]) { b.column(x, top + 28, top + 52, WOOD[1]); b.column(x + 1, top + 28, top + 52, WOOD[0]); } b.row(x0 + 4, x0 + 55, top + 42, WOOD[1]);
  for (let i = 0; i < 11; i++) { const x = x0 + 3 + i * 5; b.rect(x, top + 52, 5, 4, STONE[1 + (i * 7) % 3]); b.row(x, x + 4, top + 52, STONE[3]); b.column(x + 4, top + 52, top + 55, STONE[0]); }
  for (let y = top + 28; y < top + 33; y++) for (let x = x0 + 4; x < x0 + 56; x++) if (y < top + 31 || bayer(x, y) < .5) b.set(x, y, mix(b.get(x, y), col('#4A4358'), .42));
  // 門
  const dx = x0 + 10; b.rect(dx, top + 34, 15, 22, WOOD[0]); b.rect(dx + 1, top + 35, 13, 21, ROOF[2]); for (const i of [4, 8]) b.column(dx + 1 + i, top + 35, top + 55, ROOF[1]); b.column(dx + 1, top + 35, top + 55, ROOF[3]); b.column(dx + 13, top + 35, top + 55, ROOF[1]); b.row(dx + 1, dx + 13, top + 41, ROOF[1]); b.row(dx + 1, dx + 13, top + 50, ROOF[1]); b.rect(dx + 11, top + 46, 2, 2, GOLD[3]);
  b.rect(dx - 1, top + 56, 17, 3, STONE[2]); b.row(dx - 1, dx + 15, top + 56, STONE[4]); b.row(dx - 1, dx + 15, top + 58, STONE[1]);
  // 窗
  const wx = x0 + 33; b.rect(wx - 1, top + 33, 18, 14, WOOD[1]); b.row(wx - 1, wx + 16, top + 33, WOOD[2]); const [p, q, s] = lit ? ['#F6C56F', '#FFE3A3', '#E39B4E'] : ['#8FAEC2', '#C4D8E0', '#6C8CA6']; b.rect(wx, top + 34, 16, 11, col(p)); b.poly([[wx, top + 34], [wx + 9, top + 34], [wx + 2, top + 45], [wx, top + 45]], col(q)); b.rect(wx, top + 43, 16, 2, col(s)); b.column(wx + 7, top + 34, top + 44, WOOD[1]); b.column(wx + 8, top + 34, top + 44, WOOD[2]); b.row(wx, wx + 15, top + 39, WOOD[1]);
  b.rect(wx - 2, top + 46, 20, 4, WOOD[1]); b.row(wx - 2, wx + 17, top + 46, WOOD[3]); if (!sn) for (let i = 0; i < 9; i++) { const x = wx - 1 + i * 2; b.set(x, top + 45, G[3]); b.set(x + 1, top + 44, G[2]); if (i % 2) b.set(x, top + 43 + (i % 4 ? 0 : 1), [PINK[2], WHITE[3], ORANGE[2]][season]); } else b.row(wx - 2, wx + 17, top + 45, WHITE[3]);
  // 屋頂：一排一排的瓦
  for (let j = 0; j < 30; j++) { const w = 25 + j * .2 + (j > 26 ? 1 : 0), a = Math.round(x0 + 30 - w - j * .1), e = Math.round(x0 + 30 + w + j * .1), line = j % 5, n = Math.floor(j / 5); for (let x = a; x <= e; x++) { const u = x + n * 3, tile = Math.floor(u / 6), t = at2(tile, n, 5); let k = t < .24 ? 1 : t > .78 ? 3 : 2; if (line === 0) k = Math.min(4, k + 1); if (line === 4) k = 0; else if (u % 6 === 0) k = Math.max(0, k - 1); if (x - a < 3) k = Math.min(4, k + 1); if (e - x < 6) k = Math.max(0, k - 1); b.set(x, top + j, ROOF[k]); } }
  b.rect(x0 + 5, top - 2, 50, 3, ROOF[3]); b.row(x0 + 5, x0 + 54, top - 2, ROOF[4]); b.row(x0 + 5, x0 + 54, top + 1, ROOF[0]); b.row(x0 + 1, x0 + 59, top + 30, ROOF[0]);
  // 煙囪
  const cx = x0 + 42; b.rect(cx, 3, 8, 17, STONE[1]); for (let y = 3; y < 20; y += 3) for (let x = cx; x < cx + 8; x += 4) { const o = (y / 3) % 2 ? 2 : 0; b.rect(x + o > cx + 7 ? cx : x + o, y, 3, 2, STONE[at2(x, y, 4) > .5 ? 2 : 3]); } b.rect(cx - 1, 2, 10, 2, STONE[3]); b.row(cx - 1, cx + 8, 4, STONE[0]); b.column(cx + 7, 5, 19, STONE[0]);
  if (sn) { for (let x = x0 - 1; x < x0 + 62; x++) { const d = 9 + Math.round(noise(x / 5, 1, 9) * 8); for (let j = -3; j < d; j++) if (b.get(x, top + j) && (j < d - 1 || bayer(x, j) > .4)) b.set(x, top + j, j < 0 ? WHITE[3] : x > x0 + 48 ? WHITE[1] : j > d - 3 ? WHITE[1] : WHITE[2]); } b.rect(cx - 1, 1, 10, 2, WHITE[3]); for (let i = 0; i < 9; i++) { const x = x0 + 3 + i * 6 + r.int(-1, 1); b.column(x, top + 31, top + 31 + r.int(1, 4), col('#CFE0EA')); } }
  // 牆邊的藤和柴堆
  if (!sn) for (let i = 0; i < 26; i++) { const y = top + 30 + i, x = x0 + 53 + Math.round(Math.sin(i / 3) * 1.6); b.set(x, y, G[1]); if (i % 2) { b.rect(x - 2 + (i % 4), y, 3, 2, season === 2 ? ORANGE[i % 3] : G[2 + (i % 3)]); } }
  for (const [x, y] of [[62, 66], [67, 66], [64.5, 62], [57.5, 66]]) { b.ell(x, y, 2.9, 2.8, TAN[2]); b.ell(x, y, 1.5, 1.4, TAN[1]); b.set(x - 2, y - 2, TAN[3]); b.set(x, y, TAN[0]); }
  return b.rim();
}
export function bigTree(season) {
  const b = new Px(84, 92), t = ramp('#4B3A36', '#66504A', '#856A5D', '#A68A77'), cx = 42, base = 84;
  b.poly([[cx - 5, base - 32], [cx + 4, base - 32], [cx + 6, base - 6], [cx + 11, base], [cx - 10, base], [cx - 6, base - 6]], (x, y) => { const u = (x - cx) + (noise(x / 2, y / 6, 2) - .5) * 4; return u < -3 ? t[3] : u < 0 ? t[2] : u < 4 ? t[1] : t[0]; });
  b.path([[cx - 1, base - 28], [cx - 14, base - 44]], t[2]); b.path([[cx, base - 28], [cx - 13, base - 44]], t[1]); b.path([[cx + 2, base - 28], [cx + 16, base - 42]], t[1]); b.path([[cx + 3, base - 28], [cx + 17, base - 42]], t[0]);
  if (season === 3) {
    const limb = (x, y, a, L, w) => { if (L < 3) return; const ex = x + Math.sin(a) * L, ey = y - Math.cos(a) * L; for (let i = 0; i < w; i++) b.line(x + i, y, ex + i, ey, i ? t[1] : t[2]); b.line(x, y - 1, ex, ey - 1, WHITE[2]); limb(ex, ey, a - .42 - at2(x, y, 1) * .3, L * .72, Math.max(1, w - 1)); limb(ex, ey, a + .36 + at2(y, x, 2) * .3, L * .7, Math.max(1, w - 1)); }; limb(cx - 2, base - 30, -.12, 17, 4); limb(cx - 2, base - 34, -.86, 15, 2); limb(cx + 2, base - 33, .84, 15, 2);
    return b.rim('#33364E', .2);
  }
  const L = TREE[season], r = dice(31), blobs = []; for (let i = 0; i < 74; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()), wide = 28 + Math.sin(a * 3 + 1) * 4; blobs.push([cx + Math.cos(a) * d * wide, 33 + Math.sin(a) * d * 21, 4.4 + r() * 3.4]); }
  b.ell(cx, 34, 24, 17, L[0]); blobs.sort((p, q) => (q[0] * .5 + q[1]) - (p[0] * .5 + p[1]));
  for (const [x, y, q] of blobs) { const k = -((x - cx) / 28 * .5 + (y - 33) / 21 * .7) * .42; b.ell(x + 1.2, y + 1.6, q, q * .82, L[Math.max(0, Math.min(2, Math.round(1.2 + k * 4)))]); b.ball(x, y, q, q * .8, L, { lift: k - .04, rough: .5, seed: Math.round(x * 7 + y), grain: .3 }); }
  for (let i = 0; i < 90; i++) { const x = r.int(8, 76), y = r.int(8, 58), k = L.indexOf(b.get(x, y)); if (k > 0 && k < 4) b.row(x, x + 1, y, L[k + (r() < .6 ? 1 : -1)]); }
  return b.rim('#33364E', .34);
}

// ---------- 院子裡的東西 ----------
export const PROPS = {
  barrel() { const b = new Px(14, 17); b.poly([[1, 3], [13, 3], [12, 16], [2, 16]], (x) => (x < 4 ? WOOD[3] : x < 9 ? WOOD[2] : WOOD[1])); for (const x of [4, 7, 10]) b.column(x, 4, 15, WOOD[0]); b.row(1, 12, 6, STONE[1]); b.row(2, 11, 12, STONE[1]); b.ell(7, 3, 6, 2.6, col('#5F87A0')); b.ell(6, 2.6, 3, 1.2, col('#A9CBD6')); return b.rim(); },
  can() { const b = new Px(16, 12); b.rect(4, 4, 8, 7, col('#7F95A8')); b.column(4, 4, 10, col('#B4C5D2')); b.column(11, 4, 10, col('#5D7287')); b.row(4, 11, 3, col('#CAD6DF')); b.path([[4, 9], [1, 5], [0, 4]], col('#8CA2B4')); b.set(0, 3, col('#CAD6DF')); b.path([[12, 5], [14, 6], [14, 9], [12, 10]], col('#5D7287')); b.path([[5, 2], [7, 0], [9, 0], [11, 2]], col('#8CA2B4')); return b.rim(); },
  table() { const b = new Px(34, 20); for (const x of [3, 28]) { b.rect(x, 8, 3, 11, WOOD[1]); b.column(x, 8, 18, WOOD[2]); } b.rect(1, 4, 32, 5, WOOD[2]); b.row(1, 32, 3, WOOD[3]); b.row(1, 32, 4, WOOD[3]); b.row(1, 32, 8, WOOD[0]); for (const x of [8, 17, 25]) b.column(x, 4, 7, WOOD[1]); return b.rim(); },
  bench() { const b = new Px(26, 14); for (const x of [3, 20]) { b.rect(x, 5, 2, 8, WOOD[1]); } b.rect(1, 6, 24, 3, WOOD[2]); b.row(1, 24, 6, WOOD[3]); b.row(1, 24, 8, WOOD[0]); b.rect(1, 1, 24, 3, WOOD[2]); b.row(1, 24, 1, WOOD[3]); b.row(1, 24, 3, WOOD[1]); return b.rim(); },
  hive() { const b = new Px(16, 20); b.rect(3, 14, 2, 5, WOOD[0]); b.rect(11, 14, 2, 5, WOOD[0]); for (const [y, k] of [[4, 3], [9, 2]]) { b.rect(1, y, 14, 5, WALL[k]); b.row(1, 14, y, WALL[3]); b.row(1, 14, y + 4, WALL[0]); b.rect(6, y + 2, 4, 1, WOOD[0]); } b.rect(0, 1, 16, 3, ROOF[2]); b.row(0, 15, 1, ROOF[4]); b.row(0, 15, 3, ROOF[0]); return b.rim(); },
  coop(season) { const b = new Px(34, 32); b.rect(4, 13, 26, 15, WOOD[2]); for (let x = 4; x < 30; x += 4) b.column(x, 13, 27, WOOD[1]); b.rect(6, 28, 3, 4, WOOD[0]); b.rect(25, 28, 3, 4, WOOD[0]); b.rect(9, 17, 9, 11, col('#46343A')); b.column(9, 17, 27, WOOD[3]); b.rect(22, 17, 5, 5, col('#46343A')); b.poly([[9, 28], [18, 28], [15, 32], [5, 32]], WOOD[3]); for (let j = 0; j < 12; j++) for (let x = 3 - Math.floor(j / 5); x < 31 + Math.floor(j / 5); x++) { const t = at2(Math.floor((x + Math.floor(j / 4) * 2) / 5), Math.floor(j / 4), 6); b.set(x, 2 + j, j % 4 === 3 ? col('#7F4438') : t > .6 ? col('#BE7A5E') : col('#A5604B')); } b.row(3, 30, 2, col('#D79A7B')); if (snowy(season)) for (let x = 2; x < 32; x++) for (let j = 0; j < 3 + Math.round(noise(x / 4, 2, 5) * 4); j++) b.set(x, 1 + j, j > 3 ? WHITE[1] : WHITE[3]); return b.rim(); },
  sign() { const b = new Px(20, 20); b.rect(9, 9, 2, 11, WOOD[0]); b.column(9, 9, 19, WOOD[1]); b.rect(1, 2, 18, 9, WOOD[2]); b.row(1, 18, 2, WOOD[3]); b.row(1, 18, 10, WOOD[0]); b.column(18, 3, 10, WOOD[0]); b.stamp(6, 4, ['..g..g..', '.ggdgg..', '..dgd...', '...d....', '...d....'], { g: G[3], d: G[1] }); return b.rim(); },
  lamp(season, lit) { const b = new Px(9, 24); b.rect(3, 9, 2, 15, col('#4F5868')); b.column(3, 9, 23, col('#7C8696')); b.rect(1, 2, 6, 7, col('#4F5868')); b.rect(2, 3, 4, 5, col(lit ? '#FFE09A' : '#C7D3DA')); b.row(0, 7, 1, col('#6B7585')); b.row(2, 5, 0, col('#8C96A5')); return b.rim(); }
};
/** 籬笆：一根一根的木樁，兩條橫木 */
export function fence(b, x0, x1, y, season) {
  for (const dy of [4, 9]) { b.row(x0, x1, y + dy, WOOD[3]); b.row(x0, x1, y + dy + 1, WOOD[1]); }
  for (let x = x0; x <= x1 - 2; x += 13) { b.rect(x, y, 3, 14, WOOD[2]); b.column(x, y, y + 13, WOOD[3]); b.column(x + 2, y, y + 13, WOOD[0]); b.row(x, x + 2, y, snowy(season) ? WHITE[3] : TAN[3]); if (snowy(season)) b.row(x, x + 2, y - 1, WHITE[3]); }
}

// ---------- 池子 ----------
export const POND = { x: 219, up: 13, rx: 25, ry: 9 };      // up：離草地下緣多遠
function pond(b, season, seed) {
  const { x: cx, rx, ry } = POND, cy = floorOf(b) - POND.up, w = snowy(season) ? ramp('#7E9DB4', '#9DB8CA', '#BFD3DF', '#DDE9EF', '#F3F8FA') : ramp('#3F6E86', '#548BA0', '#70A7B5', '#9CC7CB', '#D3E8E4'), g = GRASS[season];
  const at = (x, y) => ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 + (noise(x / 9, y / 7, seed + 120) - .5) * .5;
  b.each((x, y, c) => { if (!c) return 0; const d = at(x, y); if (d > 1.22) return 0; if (d > 1.04) return at(x, y - 3) < 1 ? STONE[at2(x >> 2, y >> 1, seed) > .5 ? 2 : 3] : g[0]; if (d > .97) return at(x, y + 3) < .97 ? DRY[0] : w[1]; const n = noise(x / 12, y / 3.2, seed + 121); return n > .7 ? w[3] : d > .72 ? w[1] : n < .3 ? w[1] : w[2]; }, cx - rx - 6, cy - ry - 6, cx + rx + 7, cy + ry + 7);
  const r = dice(seed + 122); for (let i = 0; i < 7; i++) { const x = cx + r.int(-rx + 6, rx - 10), y = cy + r.int(-ry + 4, ry - 4); if (at(x, y) < .7) b.row(x, x + r.int(2, 5), y, w[4]); }
  if (!snowy(season)) for (const [x, y] of [[cx - 12, cy + 4], [cx - 6, cy + 7], [cx + 10, cy - 3]]) { b.ell(x, y, 3.6, 2.2, G[2]); b.ell(x - .6, y - .5, 2.6, 1.4, G[3]); b.set(x + 2, y, w[2]); if (season === 1 && x < cx - 10) { b.row(x - 1, x + 1, y - 2, PINK[3]); b.set(x, y - 3, PINK[2]); b.set(x, y - 2, GOLD[3]); } }
  for (const x of [cx + rx - 5, cx + rx - 1, cx + rx - 9]) { const c = snowy(season) ? TAN : G, t = cy - 9 + (x % 3) * 2; b.line(x, cy + 4, x + 1, t + 2, c[1]); b.line(x + 1, cy + 4, x + 3, cy - 4, c[2]); b.rect(x + 1, t, 2, 4, WOOD[1]); b.column(x + 1, t, t + 3, WOOD[2]); }
}

// ---------- 剖面 ----------
function edge(b, season, seed) {
  const GROUND = floorOf(b), LH = b.h, g = GRASS[season], r = dice(seed + 90), S = ramp('#4E3A36', '#64493F', '#7B5A4A', '#947060', '#B08C76');
  for (let x = 0; x < LW; x++) {
    const lip = GROUND + Math.round(noise(x / 6, 7, seed) * 3), end = LH - 3 - Math.round(noise(x / 13, 9, seed) * 6 + noise(x / 4, 2, seed) * 2);
    for (let y = GROUND - 1; y < lip; y++) b.set(x, y, y > lip - 2 ? g[0] : g[1]); if (at2(x, 1, seed) > .7) b.set(x, lip, g[0]);
    for (let y = lip + (b.get(x, lip) ? 1 : 0); y < end; y++) { const t = (y - lip) / (end - lip), n = noise(x / 8, y / 3, seed + 91); b.set(x, y, y === lip || y === lip + 1 ? S[0] : t + (n - .5) * .5 < .42 ? S[2] : t + (n - .5) * .5 < .8 ? S[1] : S[0]); if (n > .78) b.set(x, y, S[3]); }
  }
  for (let i = 0; i < 24; i++) { const x = r.int(4, LW - 6), y = GROUND + r.int(6, 11), w = 1.4 + r() * 1.8; b.ball(x, y, w + .8, w * .8, STONE); }
  for (let i = 0; i < 12; i++) { const x = r.int(4, LW - 8), y = GROUND + 4; b.path([[x, y], [x + r.int(-1, 2), y + 3], [x + r.int(-3, 4), y + r.int(5, 8)]], S[4]); }
}

/** 整片地。open：開好的田的編號；got：已經有的東西 { stone 石板路, pond 池子 }。回傳 { back, ground, low, floor, h } */
export function land({ season, seed = 1, open = [], got = {} }) {
  const { low, floor, h } = depth(open), plots = new Set(open), inPlot = (x, y, m) => { const at = (a, z) => a >= 0 && a < 6 && z >= 0 && z < 6 && plots.has(z * 6 + a), c = Math.floor((x - PLOT.x + m) / PLOT.w), c2 = Math.floor((x - PLOT.x - m) / PLOT.w), r = Math.floor((y - PLOT.y + m) / PLOT.h), r2 = Math.floor((y - PLOT.y - m) / PLOT.h); return at(c, r) || at(c2, r) || at(c, r2) || at(c2, r2); };
  const back = new Px(LW, h), ground = new Px(LW, h); woods(back, season, seed);
  const way = curve([[93, 92], [98, 98], [122, 97], [158, 98]]), down = curve([[95, 96], [81, 104], [77, 124], [79, low - 14], [88, low + 7], [116, low + 13], [146, low + 16], [159, Math.max(low + 24, floor - 8)], [161, floor + 6]]);
  const onWay = (x, y, m = 0) => [way, down].some((l) => l.some(([a, c]) => (x - a) ** 2 + ((y - c) * 1.2) ** 2 < (7.5 + m) ** 2));
  const wet = (x, y, m = 0) => got.pond && ((x - POND.x) / (POND.rx + m)) ** 2 + ((y - floor + POND.up) / (POND.ry + m)) ** 2 < 1.1;
  const taken = (x, y, m = 0) => inPlot(x, y, 5 + m) || onWay(x, y, m) || wet(x, y, 2 + m) || (x > 66 - m && x < 134 + m && y < 96 + m);
  grass(ground, season, seed, taken); trail(ground, season, seed, way, 5, got.stone); trail(ground, season, seed, down, 4.8, got.stone); if (got.pond) pond(ground, season, seed); bed(ground, season, seed, plots); edge(ground, season, seed);
  shadow(ground, 106, 94, 33, 6); shadow(ground, 252, 93, 31, 8);
  fence(ground, -4, LW + 6, 60, season);
  // 田以外的地方：矮樹叢（離草地下緣太近的不種）
  const r = dice(seed + 17); for (const [x, y, w] of [[60, 196, 17], [262, 150, 16], [238, 200, 18], [104, low + 32, 15], [34, 118, 22], [286, 120, 24], [22, 226, 26], [300, 236, 22], [40, 78, 20], [292, 80, 18], [200, low + 26, 14]]) if (y < floor - 6 && !taken(x, y, w * .7 - 4)) { shadow(ground, x + 1, y - 1, w * .7, 4, .26); bush(ground, x, y, w, season, r.int(1, 90), season === 2 ? [col('#8C2E3C'), 0, col('#DD6650')] : season === 0 ? [col('#CE7393'), 0, col('#F8CFD5')] : season === 3 ? [col('#8C2E3C'), 0, col('#C64F5A')] : null); }
  return { back, ground, low, floor, h };
}
