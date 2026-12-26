// 島的底：天空、海、一塊浮在海上的草地。寬度跟著畫面，高度固定 156 格；東西和島民另外疊上去。
//   drawIsle({ isle:'dawn', size:0–2, season, time, theme, sky, w }) → Pix；spot(size, w, u, v) 把 −1…1 的位置換成腳踩的那一格
// 晚上不是蓋一層半透明的黑，是把每個顏色換成夜裡的那一階（tint），所以還是乾淨的像素。
import { Pix, box, oval, rows, path, rand } from './grid.mjs';
import { SEASON } from './deco.mjs';

export const IH = 156, SEA = 60;
const RX = [74, 88, 102], RY = [25, 29, 33], CY = 104;
export const TIMES = {
  dawn: { sky: ['#F2CFC4', '#F8E0C8', '#FCF0DA'], sea: '#B9CFDD', sea2: '#D6E1E4', night: 0 }, day: { sky: ['#BFDDEB', '#D3E8EE', '#E9F3EE'], sea: '#A3CBE0', sea2: '#C6E0EA', night: 0 },
  dusk: { sky: ['#D9A9AE', '#EFC3AC', '#F8DFBF'], sea: '#A9AFCB', sea2: '#D3C3CB', night: 0.12 }, night: { sky: ['#343D66', '#414C78', '#56628E'], sea: '#465583', sea2: '#6070A0', night: 0.42 }
};
/** 換的是草、沙和海的色調，不是整套介面 */
export const LAND = {
  milk: { name: '奶油白', sand: '#F0DFBC', grass: null, sea: null, free: true }, sprout: { name: '嫩芽綠', sand: '#E9E3BE', grass: '#B5D692', sea: '#A5D3C9', cost: 30 }, lemon: { name: '日光黃', sand: '#F5E0A6', grass: '#D3D68C', sea: '#B5D9DC', cost: 30 },
  ocean: { name: '海島藍', sand: '#F3EBD6', grass: '#A9D0B4', sea: '#86BEDB', cost: 30 }, petal: { name: '花瓣粉', sand: '#F6DDD6', grass: '#D5D3A6', sea: '#D3C4DC', cost: 30 }
};
const TONE = { dawn: ['#F0DE94', 0.22], study: ['#9FC9B4', 0.24], forest: ['#7FB277', 0.34], moon: ['#B5AEDA', 0.4], muse: ['#EFC3AE', 0.26], fluff: ['#E8D9A8', 0.26] };

const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), out = (l) => '#' + l.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return out(x.map((v, i) => v + (y[i] - v) * k)); };
const GLOW = new Set(['#FFDF8C', '#FFE7A3', '#FFEFC2']), done = new Map();
/** 夜裡的顏色。發亮的窗和火不變暗 */
export function tint(c, night) { if (!night || GLOW.has(c)) return c; const k = c + night; if (!done.has(k)) done.set(k, mix(c, '#3B477C', night)); return done.get(k); }

export const landOf = (size, w) => ({ cx: w >> 1, cy: CY, rx: RX[size] ?? RX[1], ry: RY[size] ?? RY[1] });
export const spot = (size, w, u, v) => { const L = landOf(size, w); return [Math.round(L.cx + u * L.rx), Math.round(L.cy + v * L.ry)]; };
export const unspot = (size, w, x, y) => { const L = landOf(size, w); return [(x - L.cx) / L.rx, (y - L.cy) / L.ry]; };
/** 只能放在草地上：超出去的拉回岸邊 */
export function inside(u, v, k = 0.9) { const d = Math.hypot(u, v); return d <= k ? [u, v] : [(u / d) * k, (v / d) * k]; }

const cloud = (g, x, y, c, s = 1) => { for (const [j, a, b] of s ? [[0, 6, 11], [1, 4, 14], [2, 2, 18], [3, 0, 21], [4, 1, 20]] : [[0, 4, 8], [1, 2, 11], [2, 0, 13]]) for (let q = a; q <= b; q++) g.px(x + q, y + j, c, j > (s ? 3 : 1) ? 1 : 2); };
const dither = (g, y, w, m, k) => { for (let x = 0; x < w; x++) if (k ? (x + y) % 2 === 0 : (x + (y & 1) * 2) % 4 === 0) g.px(x, y, m, 2); };
/** 島緣一點一點的彎：同一座島永遠同一個形狀 */
const edge = (seed) => { const r = rand('edge' + seed), a = r() * 6, b = r() * 6; return (t) => 2.4 * Math.sin(t * 3 + a) + 1.5 * Math.sin(t * 7 + b); };
export function blob(cx, cy, rx, ry, wob) { const s = []; for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) { const t = (y - cy) / ry, k = Math.sqrt(Math.max(0, 1 - t * t)) * rx; s.push([y, Math.round(cx - k + wob(t)), Math.round(cx + k + wob(t + 9)) - 1]); } return s; }

export function drawIsle({ isle = 'dawn', size = 1, season = 'spring', time = 'day', theme = 'milk', sky = 'sun', w = 220, bare } = {}) {
  const T = TIMES[time] || TIMES.day, L = LAND[theme] || LAND.milk, S = SEASON[season], N = T.night, wet = sky === 'rain' || sky === 'snow', g = new Pix(w, IH), M = (c) => g.mat(tint(c, N)), F = { flat: true }, r = rand('isle' + isle + w), { cx, cy, rx, ry } = landOf(size, w), wob = edge(isle);
  // 天空三段，中間用點陣過渡
  const skies = T.sky.map((c) => g.mat(wet || sky === 'cloud' ? mix(c, time === 'night' ? '#4A5273' : '#C3CDD3', wet ? 0.6 : 0.32) : c)), step = SEA / 3; skies.forEach((m, i) => g.part(box(0, Math.round(i * step), w, Math.ceil(step) + 1), m, F)); for (const i of [1, 2]) { const y = Math.round(i * step); dither(g, y - 2, w, skies[i], 0); dither(g, y - 1, w, skies[i], 1); dither(g, y + 1, w, skies[i - 1], 1); dither(g, y + 2, w, skies[i - 1], 0); }
  if (time === 'night') { const s = g.mat('#FFEFC2'); for (let q = 0; q < w / 7; q++) { const x = Math.floor(r() * w), y = Math.floor(r() * (SEA - 8)); if (!wet) { g.px(x, y, s, q % 3 ? 1 : 3); if (q % 9 === 0) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.px(x + a, y + b, s, 1); } } if (!wet) { const mx = Math.round(w * 0.78); g.part(oval(mx, 20, 9, 9), s, F); g.part(oval(mx + 4, 17, 7.6, 7.6), skies[0], F); } }
  else if (!wet) { const sx = Math.round(w * (time === 'dawn' ? 0.2 : time === 'dusk' ? 0.8 : 0.76)), sy = time === 'day' ? 18 : 46, s = g.mat(time === 'day' ? '#FFF0B8' : '#FBE3A6'); g.part(oval(sx, sy, 8, 8), s, F); if (time !== 'day') for (let y = SEA; y < SEA + 14; y += 2) { const n = 9 - (y - SEA) / 2; for (let x = -n; x < n; x++) g.px(sx + x, y, s, 2); } }
  // 海
  const seaC = L.sea ? (time === 'day' ? L.sea : mix(T.sea, L.sea, 0.3)) : T.sea, sea = g.mat(seaC), sea2 = g.mat(mix(seaC, T.sea2, 0.65)), sun = time === 'day' ? 0 : 0; g.part(box(0, SEA, w, IH - SEA), sea, F); g.part(box(0, SEA, w, 2), sea2, F); void sun;
  for (let q = 0; q < w * 0.42; q++) { const y = SEA + 5 + Math.floor(r() * (IH - SEA - 7)), x = Math.floor(r() * w), n = 3 + Math.floor(r() * (4 + (y - SEA) / 14)); for (let i = 0; i < n; i++) g.px(x + i, y, sea2, 2); }
  // 遠遠的另外幾座島
  for (const [k, n] of [[0.07, 13], [0.93, 10], [0.34, 7]]) { const x = Math.round(w * k), m = g.mat(mix(mix(S.grass2, seaC, 0.5), T.sky[2], 0.12)); if (Math.abs(x - cx) < 20) continue; g.part(rows(x, SEA - 4, [n * 0.4 | 0, n * 0.7 | 0, n - 1, n, n + 1]), m, F); }
  if (bare) return g;
  // 島：浪、沙、土、草
  const tone = TONE[isle] || TONE.dawn, grass = L.grass && season !== 'winter' ? mix(S.grass, L.grass, 0.75) : mix(S.grass, tone[0], season === 'winter' ? tone[1] * 0.4 : tone[1]), G = M(grass), G2 = M(mix(grass, S.grass2, 0.7)), sand = M(L.sand), foam = g.mat(N ? '#8D9CC4' : '#EDF6F6'), soil = M('#C9A27C');
  g.part(blob(cx, cy + 9, rx + 15, ry + 9, wob), foam, F); g.part(blob(cx, cy + 9, rx + 13, ry + 7.4, wob), sea2, F); g.part(blob(cx, cy + 8, rx + 11, ry + 6, wob), foam, F);
  g.part(blob(cx, cy + 7, rx + 9, ry + 5, wob), sand, { light: 1, dark: 3 }); g.part(blob(cx, cy + 4, rx + 1, ry + 1, wob), soil, { light: 0, dark: 2 });
  const id = g.part(blob(cx, cy, rx, ry, wob), G, { light: 0, dark: 0 }); void id;
  for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = cx - rx - 6; x < cx + rx + 6; x++) { if (!g.has(x, y) || g.m[y * w + x] !== G) continue; const below = g.m[(y + 1) * w + x] !== G, above = g.m[(y - 1) * w + x] !== G; if (below) g.px(x, y, G, 1); else if (above) g.px(x, y, G, 3); }
  // 草的紋路、小花、落葉或雪
  for (let q = 0; q < rx * 0.9; q++) { const [u, v] = [r() * 1.8 - 0.9, r() * 1.7 - 0.85]; if (u * u + v * v > 0.8) continue; const x = Math.round(cx + u * rx), y = Math.round(cy + v * ry); g.px(x, y, G2, 2); g.px(x + 1, y - 1, G2, 2); g.px(x + 2, y, G2, 2); if (q % 7 === 0 && season !== 'winter') { const c = M(season === 'spring' ? ['#F6D3D6', '#FFFDF6'][q % 2] : season === 'summer' ? ['#FFFDF6', '#F7E3A0'][q % 2] : ['#D98873', '#E8B26C'][q % 2]); g.px(x + 4, y, c, 2); g.px(x + 5, y + (season === 'autumn' ? 1 : 0), c, 2); } }
  // 貝殼和海星
  for (const [u, c] of [[-0.82, '#F0B7A8'], [0.72, '#FFFDF6'], [0.2, '#F2C879']]) { const x = Math.round(cx + u * (rx + 2)), y = Math.round(cy + 7 + Math.sqrt(1 - u * u) * (ry + 2)); g.px(x, y, M(c), 2); g.px(x + 1, y, M(c), 1); g.px(x, y - 1, M(c), 3); }
  if (bare === undefined && !N && !wet) { const b = g.mat('#FFFDF6'); for (const [k, y] of [[0.14, 26], [0.2, 22]]) { const x = Math.round(w * k); g.px(x, y, b, 2); g.px(x + 1, y + 1, b, 2); g.px(x + 2, y, b, 2); } }
  return g;
}
/** 一朵雲（自己會飄，所以分開） */
export function drawCloud(big, time = 'day', sky = 'sun') { const g = new Pix(24, 6), T = TIMES[time], wet = sky !== 'sun', c = time === 'night' ? '#6A77A4' : wet ? '#DDE4E7' : mix('#FFFFFF', T.sky[2], 0.25); cloud(g, 0, 0, g.mat(c), big ? 1 : 0); return g; }

// ---------- 小地圖：六座島各自一張 56×46 ----------
const MINI = {
  dawn(g, x, b, M) { g.part(oval(x - 11, b - 12, 7, 7), M('#F7D98A'), { flat: true }); g.part(box(x - 1, b - 9, 13, 10), M('#FBF3E2')); g.part(rows(x + 6, b - 17, [1, 3, 5, 6, 7, 8, 9, 10]), M('#E0A08B'), { rim: true, light: 1, dark: 1 }); g.part(box(x + 4, b - 5, 4, 6), M('#A67B56'), { flat: true }); },
  study(g, x, b, M) { g.part([...rows(x - 7, b - 12, [6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6]), ...rows(x + 7, b - 12, [6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6])], M('#FFFDF6'), { light: 1, dark: 2 }); g.part(box(x - 1, b - 12, 2, 12), M('#C9B99C'), { flat: true }); g.part(box(x - 14, b - 1, 28, 2), M('#8FA9C4'), { rim: true, light: 1, dark: 0 }); for (const y of [9, 7, 5]) for (const s of [-11, 3]) for (let q = 0; q < (y === 5 ? 5 : 8); q++) g.px(x + s + q, b - y, M('#C9C7C4'), 2); },
  forest(g, x, b, M) { for (const [a, h, c] of [[-10, 17, '#8DBB74'], [9, 15, '#8DBB74'], [0, 22, '#7FAE86']]) { g.part(box(x + a - 1, b - 5, 3, 6), M('#A67B56'), { flat: true }); g.part(rows(x + a, b - h, Array.from({ length: h - 4 }, (_, i) => 1 + Math.round((i * 7) / (h - 5)))), M(c), { rim: true, light: 2, dark: 2 }); } },
  moon(g, x, b, M) { const m = M('#F7E6B4'); g.part(oval(x - 0.5, b - 13, 10, 10), m); for (let y = b - 24; y < b; y++) for (let q = x - 12; q < x + 14; q++) if (((q - x - 5) / 8.6) ** 2 + ((y - b + 16) / 8.6) ** 2 < 1) { const i = y * g.w + q; g.m[i] = 0; } g.part(box(x - 8, b - 1, 16, 2), M('#B8B0DF'), { light: 1, dark: 0 }); },
  muse(g, x, b, M) { g.part(path([[x - 9, b, 2], [x - 1, b - 22, 2]]), M('#A67B56'), { flat: true }); g.part(path([[x + 9, b, 2], [x + 1, b - 22, 2]]), M('#A67B56'), { flat: true }); g.part(box(x - 11, b - 18, 22, 14), M('#FFFDF6'), { rim: true, light: 0, dark: 1 }); g.part(rows(x - 3, b - 11, [1, 2, 4, 5, 6]), M('#A9CC8E'), { flat: true }); g.part(oval(x + 5, b - 14, 2, 2), M('#F2C879'), { flat: true }); g.part(box(x - 9, b - 6, 18, 2), M('#A9CBE0'), { flat: true }); },
  fluff(g, x, b, M) { const m = M('#EBC79C'); g.part(oval(x - 0.5, b - 6, 8.6, 6.4), m); for (const [a, y, r] of [[-9.5, 14, 3], [-3.5, 18, 3.2], [3.5, 18, 3.2], [9.5, 14, 3]]) g.part(oval(x + a - 0.5, b - y, r, r + 0.4), m); g.part(oval(x - 0.5, b - 5, 4.4, 3), M('#F6DDBB'), { flat: true }); }
};
export function drawMini(isle, { season = 'spring', time = 'day', theme = 'milk', size = 0, w = 60, h = 48 } = {}) {
  const S = SEASON[season], N = (TIMES[time] || TIMES.day).night, L = LAND[theme] || LAND.milk, g = new Pix(w, h), M = (c) => g.mat(tint(c, N)), cx = w >> 1, wob = edge(isle), tone = TONE[isle], rx = 20 + size * 2.5, w2 = (t) => wob(t) * 0.35, grass = L.grass ? mix(S.grass, L.grass, 0.7) : mix(S.grass, tone[0], season === 'winter' ? 0.1 : tone[1]);
  g.part(blob(cx, h - 12, rx + 5, 9.4, w2), g.mat(N ? '#8D9CC4' : '#EDF6F6'), { flat: true }); g.part(blob(cx, h - 13, rx + 3, 8.4, w2), M(L.sand), { light: 1, dark: 2 }); g.part(blob(cx, h - 15, rx, 6.6, w2), M(grass), { light: 1, dark: 1 });
  const p = new Pix(w, h); MINI[isle](p, cx, h - 14, (c) => p.mat(tint(c, N))); p.outline(); g.draw(p); return g;
}
