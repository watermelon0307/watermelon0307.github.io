// 一間房間：資料怎麼變成畫面。等角的牆、地板、窗外，加上 nest-goods.mjs 的家具。
//
// 資料（nest/room 的 data）：
//   wall { c 顏色, p 花樣, i 花樣的顏色 }、floor 同上、trim 木邊、glow 燈光、sky 窗外、light auto 或固定的時段、win { x, y, r }
//   f_xxx { k 哪一件, x, y, r 0–3, c 換的顏色, o 疊的順序, b 照片檔案 }：一件一個鍵，兩個人同時搬不同的東西不會互相蓋掉
//   放地上：x、y 是佔地的左上角；掛牆上：r 0 是右邊的牆、3 是左邊的牆，x 沿著牆、y 是高度。小東西放在桌上會自己墊高。
import { Pix, bake, hex, mix, seeded, step } from './pix.mjs';
import { GOODS, foot, sprite } from './nest-goods.mjs';
import { Layer } from './nest-vox.mjs';
import { toneAt } from './pet-scene.mjs';

export const S = 92, H = 60, WIN = [36, 30], OX = 97, OY = H + 8, PW = 194, PH = OY + S + 9;
const T = 3, SLAB = 5, WHITE = 0xFFFFFFFF;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), near = (v) => Math.round(v * 2) / 2;
export const PATS = [['plain', '素面'], ['stripe', '直條'], ['check', '格子'], ['dots', '圓點'], ['panel', '壁板'], ['wave', '波浪'], ['arch', '拱形'], ['star', '星星'], ['leaf', '葉子'], ['brick', '磚牆']];
export const FLOORS = [['plank', '木地板'], ['herring', '人字拼'], ['tile', '方磚'], ['check', '棋盤'], ['rug', '滿鋪毯'], ['stone', '石板'], ['tatami', '榻榻米'], ['cloud', '雲朵']];
export const SKIES = [['sea', '海'], ['city', '城市'], ['forest', '森林'], ['sky', '天空'], ['snow', '雪地'], ['rain', '雨天'], ['stars', '星空'], ['garden', '花園'], ['field', '田野'], ['station', '車站']];
export const LIGHTS = [['auto', '跟著時間'], ['morning', '早晨'], ['noon', '白天'], ['dusk', '黃昏'], ['night', '夜晚']];
export const toneOf = (d, now) => ({ morning: 'dawn', noon: 'day', dusk: 'dusk', night: 'night' })[d.light] || toneAt(now);
export const pieces = (d) => Object.entries(d).filter(([k, p]) => k.startsWith('f_') && p && GOODS[p.k]);
export const winOf = (d) => ({ x: 28, y: 21, r: 0, ...d.win });

// ---------- 牆與地板的花樣 ----------
const wallAt = {
  plain: () => 0, stripe: (u) => (u % 8 < 4 ? 1 : 0), check: (u, z) => (u % 9 < 1 || z % 9 < 1 ? 1 : 0), dots: (u, z) => { const q = Math.floor(z / 7) % 2 * 4; return ((u + q) % 8 - 4) ** 2 + (z % 7 - 3.5) ** 2 < 1.8 ? 1 : 0; },
  panel: (u, z) => (z > 21 && z < 23 ? 1.6 : z > 21 ? 0 : (u % 13 < 1.6 || z > 18.6) ? .9 : (u % 13 < 3 || z < 7 || z > 17) ? .35 : .7), wave: (u, z) => (Math.abs((z + Math.sin(u / 3.4) * 1.3) % 10 - 5) < .7 ? 1 : 0),
  arch: (u, z) => { const q = Math.floor(z / 8) % 2 * 7, a = (u + q) % 14 - 7, r = Math.hypot(a, z % 8); return r > 6 && r < 7.2 || r > 3 && r < 4 ? 1 : 0; },
  star: (u, z) => { const q = Math.floor(z / 11) % 2 * 7, a = Math.abs((u + q) % 14 - 7), b = Math.abs(z % 11 - 5.5); return a + b < 1.2 || a < .6 && b < 2.6 || b < .6 && a < 2.6 ? 1 : 0; },
  leaf: (u, z) => { const q = Math.floor(z / 13) % 2 * 8, a = (u + q) % 16 - 8, b = z % 13; return Math.abs(a) < .6 && b > 1 && b < 10 ? 1 : [[2.2, 4], [-2.2, 6], [2, 8], [0, 10.6]].some(([x, y]) => ((a - x) / 1.9) ** 2 + ((b - y) / 1.1) ** 2 < 1) ? 1 : 0; },
  brick: (u, z) => (z % 6 < 1 || (u + Math.floor(z / 6) % 2 * 6) % 12 < 1 ? 1 : (Math.floor(u / 12 + Math.floor(z / 6) * 1.7) * 7) % 5 === 0 ? .3 : 0)
};
const floorAt = {
  plank: (x, y) => { const b = Math.floor(y / 8), q = (x + b * 37) % 44; return y % 8 < .9 || q < .9 ? 1 : (b * 5 + Math.floor((x + b * 37) / 44) * 3) % 4 * .13; },
  herring: (x, y) => { const c = Math.floor(x / 11), q = x % 11, d = c % 2 ? y + q : y - q + 110; return q < .8 || d % 6 < .9 ? 1 : (Math.floor(d / 6) + c) % 3 * .16; },
  tile: (x, y) => (x % 11.5 < .9 || y % 11.5 < .9 ? 1 : (Math.floor(x / 11.5) * 3 + Math.floor(y / 11.5) * 5) % 4 === 0 ? .16 : 0), check: (x, y) => ((Math.floor(x / 11.5) + Math.floor(y / 11.5)) % 2 ? 1 : 0),
  rug: (x, y) => { const e = Math.min(x, y, S - x, S - y); return e > 5 && e < 7 || e > 9 && e < 10 ? 1 : (Math.floor(x) + Math.floor(y)) % 3 ? 0 : .12; },
  stone: (x, y) => { const r = Math.floor(y / 10), q = x + r * 13 % 17, w = 14 + r % 3 * 3; return y % 10 < 1.1 || q % w < 1.1 ? 1 : (Math.floor(q / w) * 7 + r * 5) % 4 * .15; },
  tatami: (x, y) => { const a = Math.floor(x / 46), b = Math.floor(y / 23), v = (a + Math.floor(y / 46)) % 2, u = v ? x % 23 : x % 46, w = v ? y % 46 : y % 23, e = v ? Math.min(u, 23 - u) : Math.min(w, 23 - w); void b; return e < 1.3 ? 1.5 : (v ? u : w) % 2 < .7 ? .22 : 0; },
  cloud: (x, y) => ([[14, 18, 9], [24, 16, 7], [19, 11, 7], [62, 30, 10], [73, 28, 7], [66, 23, 7], [30, 62, 9], [40, 64, 7], [34, 56, 6], [78, 74, 8], [70, 77, 6], [6, 82, 7]].some(([a, b, r]) => (x - a) ** 2 + (y - b) ** 2 < r * r) ? 1 : 0)
};

// ---------- 窗外 ----------
const SKY = { day: ['#8FC4E8', '#B4DAF1', '#E2F0F6'], dawn: ['#A9B8DC', '#EBC7CD', '#F9E5CF'], dusk: ['#7F86B5', '#E5A08C', '#F7D09A'], night: ['#1D2847', '#2A375D', '#3C4B75'] }, VEIL = { day: [WHITE, 0], dawn: [hex('#E9C5CE'), .2], dusk: [hex('#B9708A'), .34], night: [hex('#1D2847'), .68] };
const views = new Map();
export function skyPix(kind, tone, season = 0) {
  const key = kind + tone + season; if (views.has(key)) return views.get(key); const w = 32, h = 26, p = new Pix(w, h), r = seeded(key), b = SKY[kind === 'rain' && tone !== 'night' ? 'day' : tone].map(hex), [vc, vk] = VEIL[tone], c = (x) => mix(hex(x), vc, vk), night = tone === 'night', grey = (x) => (kind === 'rain' ? mix(x, hex('#8D9AAB'), .55) : x);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = y / h * 2.4, i = Math.min(2, Math.floor(f)), g = f - i; p.set(x, y, grey(g > .7 && (x + y) % 2 ? b[Math.min(2, i + 1)] : b[i])); }
  const puff = (x, y, k = 1, col = '#FFFFFF') => { for (const [a, q, z] of [[0, 0, 7], [2, -1, 5], [3, -2, 2]]) p.rect(x + Math.round(a * k), y + q, Math.round(z * k), 1, c(col)); }, dot = (n, y1, col) => { for (let i = 0; i < n; i++) p.set(Math.floor(r() * w), Math.floor(r() * y1), hex(col)); };
  const hill = (y, a, f, o, col) => { for (let x = 0; x < w; x++) { const t = Math.round(y + Math.sin(x / f + o) * a); p.rect(x, t, 1, h - t, c(col)); } }, tree = (x, y, s, col) => { for (let i = 0; i < s; i++) { const q = 1 + Math.floor(i * .55) - (i % 3 === 0 ? 1 : 0); p.rect(x - q, y - s + i, q * 2 + 1, 1, c(col)); } p.rect(x, y, 1, 2, c('#6E5442')); };
  if (night && kind !== 'rain') { dot(16, 14, '#C9D5F0'); if (kind !== 'stars') { p.rect(24, 3, 3, 5, hex('#FFF3CF')); p.rect(23, 4, 5, 3, hex('#FFF3CF')); p.rect(23, 3, 2, 3, b[0]); } } else if (!night && ['sea', 'field', 'garden', 'station', 'city'].includes(kind)) { puff(3, 6); puff(20, 4, .8); }
  if (kind === 'sea') { p.rect(0, 14, w, 12, c('#5E9CBD')); p.rect(0, 14, w, 1, c('#8FC1D6')); for (let i = 0; i < 16; i++) p.rect(Math.floor(r() * 30), 16 + Math.floor(r() * 7), 2 + i % 2, 1, c(i % 3 ? '#84B8CF' : '#D9EEF4')); p.rect(0, 23, w, 3, c('#EBD9B4')); p.rect(0, 22, w, 1, c('#F6FAFA')); for (let i = 0; i < 5; i++) p.rect(20, 8 + i, 1 + i, 1, c('#FFFFFF')); p.rect(18, 13, 7, 1, c('#B0654F')); }
  if (kind === 'city') { for (const [x, y, q, col] of [[0, 12, 6, '#9FB0C6'], [7, 8, 5, '#A9B8CC'], [13, 13, 6, '#9FB0C6'], [20, 6, 5, '#A9B8CC'], [26, 11, 6, '#9FB0C6']]) p.rect(x, y, q, h - y, c(col)); for (const [x, y, q, col] of [[3, 15, 7, '#74869F'], [11, 11, 5, '#7F90A8'], [17, 16, 7, '#74869F'], [25, 14, 6, '#7F90A8']]) { p.rect(x, y, q, h - y, c(col)); for (let j = y + 2; j < h; j += 3) for (let i = x + 1; i < x + q - 1; i += 2) if (r() < (night ? .62 : .5)) p.set(i, j, night ? hex('#FFDE95') : c('#D6E2EC')); } p.rect(22, 3, 1, 3, c('#7F90A8')); }
  if (kind === 'forest') { hill(15, 2, 5, 1, '#A8C3B0'); for (let i = 0; i < 9; i++) tree(1 + i * 4, 19 + i % 2, 9 + i % 3, season === 2 ? ['#C98F55', '#A8784C', '#D0A35F'][i % 3] : '#7FA184'); for (let i = 0; i < 6; i++) tree(3 + i * 6, 25, 11 + i % 3, season === 3 ? '#7E9C8E' : season === 2 ? ['#B8683F', '#C98F45'][i % 2] : '#55805F'); if (season === 3) for (let i = 0; i < 6; i++) p.rect(2 + i * 6, 16, 3, 1, c('#F4F8FA')); }
  if (kind === 'sky') { puff(3, 7, 1.5); puff(18, 12, 1.7); puff(-2, 18, 1.8); puff(15, 22, 2.2); puff(24, 5, .8); }
  if (kind === 'snow') { hill(14, 2, 6, 0, '#C9D7E4'); for (const x of [5, 25, 29]) { tree(x, 19, 8, '#7E9C8E'); p.rect(x - 1, 13, 3, 1, c('#FFFFFF')); p.rect(x - 2, 16, 4, 1, c('#FFFFFF')); } hill(19, 1.4, 5, 2, '#F3F7FA'); p.rect(11, 15, 9, 5, c('#A9785A')); p.rect(10, 13, 11, 2, c('#FFFFFF')); p.rect(12, 12, 7, 1, c('#FFFFFF')); p.rect(14, 16, 3, 2, hex('#FFE3A0')); dot(20, 24, '#FFFFFF'); }
  if (kind === 'rain') { for (const [x, y, q] of [[0, 14, 10], [10, 17, 9], [20, 13, 12]]) { p.rect(x, y, q, h - y, c('#8391A3')); p.rect(x, y, q, 2, c('#6F7D90')); p.rect(x + 3, y + 4, 2, 3, hex(night ? '#FFDE95' : '#F3E3B8')); } for (let i = 0; i < 26; i++) { const x = Math.floor(r() * w), y = Math.floor(r() * 24); p.set(x, y, c('#DCE6EF')); p.set(x, y + 1, c('#DCE6EF')); } }
  if (kind === 'stars') { const n = night || tone === 'dusk'; dot(n ? 46 : 18, 24, n ? '#E6EDFF' : '#FFFFFF'); const m = c('#FFF6DA'), M = n ? hex('#FFF1C4') : m; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (x * x + y * y < 26 && (x + 3) ** 2 + (y + 1) ** 2 > 20) p.set(20 + x, 9 + y, M); hill(23, 1.5, 4, 0, '#4E6480'); }
  if (kind === 'garden') { hill(15, 1, 4, 0, '#8DB58A'); p.rect(0, 17, w, 9, c('#79A673')); for (let i = 0; i < 30; i++) { const x = Math.floor(r() * w), y = 17 + Math.floor(r() * 8), k = ['#F0A9B8', '#FBE3A0', '#FFFFFF', '#C9A8DC'][i % 4]; p.set(x, y, c(season === 3 ? '#F4F8FA' : k)); p.set(x, y + 1, c('#5E8D5C')); } for (let i = 0; i < 6; i++) { p.rect(1 + i * 6, 13, 2, 6, c('#F6F0E4')); } p.rect(0, 15, w, 1, c('#F6F0E4')); }
  if (kind === 'field') { const k = [['#B9D49A', '#9CC27F', '#83AF6C'], ['#A7CC86', '#87B86D', '#6FA45E'], ['#EBCB7C', '#DDB35F', '#C99A4B'], ['#E9EFF3', '#DCE6EE', '#F6F9FB']][season]; hill(14, 2, 6, 0, k[0]); hill(17, 1.6, 7, 2, k[1]); hill(20, 1, 9, 4, k[2]); for (let i = 0; i < 12; i++) p.rect(i * 3, 22 + i % 2, 1, 2, c(k[1])); p.rect(7, 11, 5, 4, c('#C9705E')); p.rect(6, 10, 7, 1, c('#8C5348')); }
  if (kind === 'station') { p.rect(0, 13, w, 7, c('#E8DFCF')); p.rect(0, 12, w, 1, c('#8A97A8')); p.rect(0, 18, w, 1, c('#C4574E')); for (let i = 0; i < 6; i++) p.rect(2 + i * 5, 14, 3, 3, night ? hex('#FFE3A0') : c('#A9CBDD')); p.rect(0, 20, w, 1, c('#5B6373')); p.rect(0, 21, w, 5, c('#C9CDD3')); p.rect(0, 22, w, 1, c('#E9C46A')); p.rect(6, 8, 1, 14, c('#5B6373')); p.rect(3, 6, 8, 3, c('#FFFFFF')); p.rect(4, 7, 6, 1, c('#4E7FA8')); }
  views.set(key, p); return p;
}

// ---------- 空房間 ----------
const shells = new Map();
function shell(d, tone, season) {
  const wn = winOf(d), W = d.wall || {}, F = d.floor || {}, key = JSON.stringify([W, F, d.trim, d.glow, d.sky, wn, tone, season]); let L = shells.get(key); if (L) return L;
  L = new Layer(PW, PH, OX, OY); const wc = hex(W.c || '#E8ECF1'), wi = hex(W.i || '#CBD5E0'), fc = hex(F.c || '#DDBF97'), fi = hex(F.i || '#B98F68'), tr = hex(d.trim || '#F4EFE6'), wp = wallAt[W.p] || wallAt.plain, fp = floorAt[F.p] || floorAt.plank, view = skyPix(d.sky || 'sky', tone, season), warm = hex(tone === 'dusk' ? '#FFB875' : tone === 'dawn' ? '#FFE1C4' : '#FFF6DC');
  const wl = [step(wc, -.012), step(wc, .012)], il = [mix(wl[0], wi, .55), mix(wl[1], wi, .55)], tl = [step(tr, -.06), step(tr, 0)], ft = mix(fc, fi, .55), line = step(fi, -.24), sill = step(tr, -.16);
  const inWin = (u, z, side) => side === wn.r && u >= wn.x && u < wn.x + WIN[0] && z >= wn.y && z < wn.y + WIN[1];
  const wallC = (u, z, s) => {   // s 0 右牆、3 左牆
    const q = s ? 0 : 1;
    if (inWin(u, z, s)) { const a = u - wn.x, b = z - wn.y, i = s ? WIN[0] - a : a; if (a < 2 || a > WIN[0] - 2 || b > WIN[1] - 2 || b < 2) return [tl[q], 0]; if (Math.abs(a - WIN[0] / 2) < .9 || Math.abs(b - 17) < .8) return [step(tr, -.03), 0]; return [view.get(clamp(Math.floor(i - 2), 0, 31), clamp(Math.floor(WIN[1] - 2 - b), 0, 25)), 1]; }
    if (inWin(clamp(u, wn.x, wn.x + WIN[0] - .1), z + 1.6, s) && u > wn.x - 1.5 && u < wn.x + WIN[0] + 1.5 && z < wn.y) return [tl[q], 0];
    if (z < 4) return [z > 3.1 ? step(tl[q], -.05) : tl[q], 0]; if (z > H - 1.6) return [step(wl[q], -.05), 0]; const k = wp(u, z); return [k > 1 ? step(il[q], -.05) : k ? mix(wl[q], il[q], k) : wl[q], 0];
  };
  const put = (i, c, t, e = 0) => { L.c[i] = c; L.t[i] = t; L.e[i] = e; };
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const i = y * PW + x, sx = x - OX + .5, sy = y - OY + .5, X = sy + sx / 2, Y = sy - sx / 2;
    if (X >= 0 && Y >= 0 && X < S && Y < S) {
      const k = fp(X, Y); let c = k > 1 ? step(ft, -.1) : k ? mix(fc, ft, k) : fc;
      if (tone !== 'night') { const [a, b] = wn.r ? [Y - X * .5, X * .8] : [X - Y * .5, Y * .8]; if (a > wn.x + 2 && a < wn.x + WIN[0] - 2 && b > wn.y - 8 && b < wn.y + WIN[1] - 12 && Math.abs(a - wn.x - WIN[0] / 2) > 1 && Math.abs(b - wn.y - 7) > 1) c = mix(c, warm, tone === 'day' ? .36 : .42); }
      const e = Math.min(X, Y); if (e < 2.4) c = step(c, e < 1.2 ? -.07 : -.035); put(i, c, sy - .3); continue;
    }
    if (sx >= 0 && sx < S) { const z = sx / 2 - sy; if (z >= 0 && z < H) { const [c, e] = wallC(sx, z, 0); put(i, sx < 1 ? step(c, -.04) : c, sx / 2 - .5, e); continue; } }
    if (sx < 0 && sx > -S) { const z = -sx / 2 - sy; if (z >= 0 && z < H) { const [c, e] = wallC(-sx, z, 3); put(i, c, -sx / 2 - .5, e); continue; } }
    const A = X + H, B = Y + H; if (A > -T && B > -T && A < S && B < S && (A < 0 || B < 0)) { put(i, step(tr, .02), 0); continue; }   // 牆的頂面
    if (sx >= S && sx < S + T) { const z = S - sx / 2 - sy; if (z >= -SLAB && z < H) { put(i, step(tr, -.13), 0); continue; } }
    if (sx < -S + 1 && sx >= -S - T) { const z = S + sx / 2 - sy; if (z >= -SLAB && z < H) { put(i, step(tr, -.07), 0); continue; } }
    if (sx < 0 && sx >= -S) { const z = S + sx / 2 - sy; if (z >= -SLAB && z < 0) { put(i, z > -1 ? step(fc, .02) : step(fi, -.03), 999); continue; } }
    if (sx >= 0 && sx < S) { const z = S - sx / 2 - sy; if (z >= -SLAB && z < 0) put(i, z > -1 ? step(fc, -.04) : step(fi, -.12), 999); }
  }
  const src = L.c.slice(); for (let y = 1; y < PH - 1; y++) for (let x = 1; x < PW - 1; x++) { const i = y * PW + x; if (!src[i] && (src[i - 1] || src[i + 1] || src[i - PW] || src[i + PW])) L.c[i] = line; }
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) if (L.c[y * PW + x] === line && L.t[y * PW + x] < -1e8) L.t[y * PW + x] = -1e8;
  if (shells.size > 24) shells.delete(shells.keys().next().value); shells.set(key, L); return L;
}

// ---------- 擺東西的規則 ----------
export const isWall = (p) => !!GOODS[p.k].wall;
export const area = (p) => { const g = GOODS[p.k]; if (g.wall) return [p.x, p.y, p.x + g.size[0], p.y + g.size[2]]; const [w, d] = foot(p.k, p.r || 0); return [p.x, p.y, p.x + w, p.y + d]; };
const hits = (a, b, m = 1) => a[0] < b[2] - m && b[0] < a[2] - m && a[1] < b[3] - m && b[1] < a[3] - m;
/** 收進房間裡 */
export function fit(p) { const g = GOODS[p.k]; if (g.wall) return { ...p, r: p.r ? 3 : 0, x: near(clamp(p.x, 1, S - g.size[0] - 1)), y: near(clamp(p.y, 5, H - g.size[2] - 2)) }; const [w, d] = foot(p.k, p.r || 0); return { ...p, x: near(clamp(p.x, 0, S - w)), y: near(clamp(p.y, 0, S - d)) }; }
/** 小東西要墊多高：中心點落在哪一張桌面上 */
export function lift(d, p, self) { const g = GOODS[p.k]; if (!g.small) return 0; const a = area(p), x = (a[0] + a[2]) / 2, y = (a[1] + a[3]) / 2; let z = 0; for (const [k, q] of pieces(d)) { const t = GOODS[q.k]; if (k === self || !t.on) continue; const b = area(q); if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) z = Math.max(z, t.on); } return z; }
/** 會不會撞到別的東西。地毯、小東西、掛牆的可以疊 */
export function blocked(d, p, self) { const g = GOODS[p.k]; if (g.wall || g.rug) return false; const a = area(p), z = lift(d, p, self); return pieces(d).some(([k, q]) => { const t = GOODS[q.k]; return k !== self && !t.wall && !t.rug && (g.small ? (t.small ? hits(a, area(q), 3) && lift(d, q, k) === z : !z && hits(a, area(q), 2)) : !t.small && hits(a, area(q))); }); }
/** 離想放的地方最近、放得下的位置；真的沒有就回傳原來的 */
export function settle(d, p, self) {
  p = fit(p); if (!blocked(d, p, self)) return p; let best = null, bd = 1e9;
  for (let y = 0; y <= S; y += 2) for (let x = 0; x <= S; x += 2) { const D = (x - p.x) ** 2 + (y - p.y) ** 2; if (D >= bd) continue; const q = fit({ ...p, x, y }); if (!blocked(d, q, self)) { best = q; bd = D; } } return best || p;
}
/** 給一件新的家具找位置 */
export function spot(d, k) {
  const g = GOODS[k], o = 1 + Math.max(0, ...pieces(d).map(([, q]) => q.o || 0));
  if (g.wall) { const w = winOf(d); for (const r of [3, 0]) for (const y of [26, 34, 14]) for (let x = 4; x < S - g.size[0]; x += 3) { const p = fit({ k, x, y, r }), a = area(p); if (a[3] < H - 1 && !(r === w.r && hits(a, [w.x - 2, w.y - 2, w.x + WIN[0] + 2, w.y + WIN[1] + 2], 0)) && !pieces(d).some(([, q]) => isWall(q) && !!q.r === !!r && hits(a, area(q), 0))) return p; } return fit({ k, x: 30, y: 30, r: 3, o }); }
  if (g.rug) return fit({ k, x: (S - g.size[0]) / 2, y: (S - g.size[1]) / 2, r: 0, o });
  if (g.small) for (const [, q] of pieces(d)) if (GOODS[q.k].on) { const b = area(q), p = fit({ k, x: (b[0] + b[2] - g.size[0]) / 2, y: (b[1] + b[3] - g.size[1]) / 2, r: 0 }); if (!blocked(d, p)) return p; }
  const big = g.size[2] > 24 && g.size[0] > 17; for (const [x, y, r] of big ? [[S / 2, 0, 0], [0, S / 2, 3]] : [[64 - g.size[0] / 2, 64 - g.size[1] / 2, 0]]) { const p = settle(d, { k, x, y, r }); if (!blocked(d, p)) return p; } return fit({ k, x: 30, y: 30, r: 0 });
}
/** AI 只給清單，位置在這裡排：大的靠牆、地毯和桌子在中間、椅子圍著、小的放桌上 */
export function arrange(base, goods) {
  const d = { ...base }; for (const [k] of pieces(d)) delete d[k]; let n = 0; const put = (p, c) => { if (p && !blocked(d, p)) d['f_' + (n++).toString(36) + 'a'] = c ? { ...p, c } : p; };
  const rank = (g) => (g.rug ? 0 : g.small ? 5 : g.on && g.size[1] > 20 ? 1 : g.size[2] > 24 || g.size[0] > 28 ? 2 : 3), list = goods.filter((x) => GOODS[x.id]).map((x) => ({ ...x, g: GOODS[x.id] })); let side = 0; const seen = {};
  for (const x of list.sort((a, b) => rank(a.g) - rank(b.g))) {
    const k = x.id, g = x.g; seen[k] = (seen[k] || 0) + 1; if (seen[k] > 2 || g.rug && list.filter((y) => y.g.rug).indexOf(x) > 0) continue;
    if (g.wall || g.small || g.rug) { put(spot(d, k), x.color); continue; } const r = rank(g);
    if (r === 1) { put(settle(d, { k, x: 48 - g.size[0] / 2, y: 50 - g.size[1] / 2, r: 0 }), x.color); continue; }
    if (r === 2) { const q = side++ % 2 ? 3 : 0, [w, h] = foot(k, q); let hit = null; for (const s of [q, q ? 0 : 3]) { const [a, b] = foot(k, s), len = s ? S - b : S - a; for (const t of [len, 0, len * .5, len * .75, len * .25, len * .9, len * .1]) { const p = fit({ k, r: s, x: s ? 0 : t, y: s ? t : 0 }); if (!blocked(d, p)) { hit = p; break; } } if (hit) break; } void w; void h; put(hit, x.color); continue; }
    const tries = [[46 - g.size[0] / 2, 18, 0], [14, 50 - g.size[1] / 2, 3], [70, 40, 0], [40, 72, 3], [70, 70, 0]]; for (const [a, b, q] of tries) { const p = fit({ k, x: a, y: b, r: q }); if (!blocked(d, p)) { put(p, x.color); break; } }
  }
  return d;
}

// ---------- 合起來 ----------
const spin = [(x, y) => [x, y], (x, y, w, d) => [d - y, x], (x, y, w, d) => [w - x, d - y], (x, y, w) => [y, w - x]];
/** 一整間：{ L 有深度的圖, keys 點到的編號→哪一件 }。skip 不畫哪一件；steps 腳印 [{ x, y, a, c, k 淡掉多少 }] */
export function compose(d, { now, tone = toneOf(d, now), season = 0, skip = null, steps = [], pics = null, extra = null } = {}) {
  const L = new Layer(PW, PH, OX, OY).from(shell(d, tone, season)), keys = [null], lights = [], glow = hex(d.glow || '#FFE1A6'), all = pieces(d).filter(([k]) => k !== skip); if (extra) all.push(extra);
  const at = (x, y) => { const sx = Math.round(x - y) + OX, sy = Math.round((x + y) / 2) + OY; return sx >= 0 && sy >= 0 && sx < PW && sy < PH ? sy * PW + sx : -1; }, dark = new Set();
  const rugs = all.filter(([, p]) => GOODS[p.k].rug).sort((a, b) => (a[1].o || 0) - (b[1].o || 0)), draw = ([k, p], z = 0, bias = 0) => {
    const g = GOODS[p.k], r = p.r || 0, wx = g.wall ? (r ? 0 : p.x) : p.x, wy = g.wall ? (r ? p.x : 0) : p.y, wz = g.wall ? p.y : z; keys.push(k); L.put(sprite(p.k, r, p.c, !!(g.photo && p.b && (!pics || pics.has(p.b)))), wx, wy, wz, keys.length - 1, { bias });
    if (g.light) { const [a, b, c, R, col] = g.light, [x, y] = spin[r](a, b, g.size[0], g.size[1]); lights.push([wx + x, wy + y, wz + c, R * 1.25, col ? hex(col) : glow]); }
  };
  rugs.forEach((x, i) => draw(x, 0, i * .35));
  for (const s of steps) for (let i = 0; i < 5; i++) { const [c, n] = [Math.cos(s.a), Math.sin(s.a)], x = s.x + c * (i - 2) * 8 - n * (i % 2 ? 2.6 : -2.6), y = s.y + n * (i - 2) * 8 + c * (i % 2 ? 2.6 : -2.6); for (let q = -8; q <= 8; q++) for (let w = -3; w <= 3; w++) { const a = q * .4, b = w * .4, sole = ((a - 1) / 2) ** 2 + (b / 1.3) ** 2 < 1, heel = ((a + 2.2) / 1.1) ** 2 + (b / 1.1) ** 2 < 1; if (!sole && !heel) continue; const X = x + c * a - n * b, Y = y + n * a + c * b; if (X < 1 || Y < 1 || X > S - 1 || Y > S - 1) continue; const j = at(X, Y); if (j >= 0 && !dark.has('s' + j)) { dark.add('s' + j); L.c[j] = mix(L.c[j], s.c, .25 + .4 * s.k); } } }
  for (const [k, p] of all) { const g = GOODS[p.k]; if (g.wall || g.rug || (g.small && lift(d, p, k))) continue; const [a, b, c, e] = area(p); for (let y = b - .5; y < e + 1.5; y += .5) for (let x = a - .5; x < c + 1.5; x += .5) { if (x > S - 1 || y > S - 1 || x < 0 || y < 0) continue; const j = at(x, y); if (j >= 0) dark.add(j); } }
  for (const j of dark) if (typeof j === 'number') L.c[j] = step(L.c[j], -.055);
  const walls = all.filter(([, p]) => isWall(p)).sort((a, b) => (a[1].o || 0) - (b[1].o || 0)); walls.forEach((x, i) => draw(x, 0, i * .05));
  for (const x of all) if (!isWall(x[1]) && !GOODS[x[1].k].rug) draw(x, lift(d, x[1], x[0]));
  if (tone === 'night') L.dusk(lights); else if (tone !== 'day') { const c = hex(tone === 'dusk' ? '#F0905C' : '#F6D3D0'), k = tone === 'dusk' ? .13 : .08; for (let i = 0; i < L.c.length; i++) if (L.c[i] && !L.e[i]) L.c[i] = mix(L.c[i], c, k); }
  return { L, keys, tone, lights };
}
export const flat = (L) => { const p = new Pix(PW, PH); p.d.set(L.c); return p; };
/** 縮圖用的一張圖 */
const minis = new Map();
export function mini(d, o = {}) { const key = JSON.stringify([d, o]); let c = minis.get(key); if (!c) { c = bake(flat(compose(d, { now: 0, tone: 'day', ...o }).L)); if (minis.size > 20) minis.delete(minis.keys().next().value); minis.set(key, c); } return c; }
