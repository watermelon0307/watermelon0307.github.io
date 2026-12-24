// 牠住的地方：用水彩的方法一層一層染，邊緣暈進紙裡，不是一個方框。光照著當地的時間走：
// 早上從窗戶斜進來、傍晚變橘、晚上點一盞燈，睡著了燈就關小。
import { lerp, clamp, soft, step, dice, paint, css, unit, rgb } from './math.mjs';
import { Camera } from './fur.mjs';

// ---------- 光 ----------
const KEYS = [   // [幾點, 光從哪裡來, 亮處, 暗處, 底光, 窗外的天（上、下）, 屋裡多亮, 燈]
  [0, [.5, .72, .48], [1.1, .95, .76], [.38, .36, .5], .7, ['#131A30', '#232B47'], .34, 1], [5, [.4, .72, .5], [1.08, .96, .8], [.4, .38, .52], .7, ['#1D2643', '#3C4468'], .4, 1],
  [6.3, [-.62, .5, .5], [1.2, 1.02, .86], [.5, .47, .62], .76, ['#7C8FB8', '#F2C2A4'], .72, .2], [8, [-.6, .66, .46], [1.24, 1.14, 1], [.57, .54, .66], .8, ['#A8CBE6', '#F3EBDC'], .95, 0], [12, [-.36, .84, .42], [1.22, 1.17, 1.08], [.6, .57, .66], .82, ['#9CC8E8', '#E4F0F4'], 1, 0],
  [15.5, [-.55, .68, .48], [1.24, 1.13, .98], [.57, .53, .63], .8, ['#A6C9E2', '#F6E7CD'], .96, 0], [17.4, [-.7, .42, .5], [1.26, .98, .76], [.5, .43, .58], .74, ['#8A93BE', '#F4AE7E'], .78, .25], [18.6, [.34, .7, .55], [1.14, .97, .78], [.42, .38, .52], .7, ['#2E3A62', '#A97F8E'], .5, .9], [20, [.5, .72, .48], [1.13, .97, .78], [.39, .36, .5], .7, ['#161E38', '#2A3355'], .4, 1], [24, [.5, .72, .48], [1.1, .95, .76], [.38, .36, .5], .7, ['#131A30', '#232B47'], .34, 1],
];
const v3 = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
/** hour 0–24；sleeping 關燈睡覺 */
export function lightAt(hour, { dark = 0, sleeping = 0 } = {}) {
  let i = 1; while (i < KEYS.length - 1 && KEYS[i][0] < hour) i++; const a = KEYS[i - 1], b = KEYS[i], t = soft((hour - a[0]) / (b[0] - a[0])), night = lerp(a[7], b[7], t), off = sleeping * night, dim = (1 - dark * .14) * (1 - off * .38);
  return { key: unit(v3(a[1], b[1], t)), warm: v3(v3(a[2], b[2], t), [.78, .84, 1.02], off * .75).map((x) => x * dim), cool: v3(v3(a[3], b[3], t), [.34, .37, .56], off * .75).map((x) => x * dim), amb: lerp(a[4], b[4], t), sky: [paint(a[5][0], b[5][0], t), paint(a[5][1], b[5][1], t)], room: lerp(a[6], b[6], t) * (1 - off * .3) * (1 - dark * .1), lamp: night * (1 - off), night, shadow: v3([.24, .19, .2], [.07, .07, .14], night), hour };
}

// ---------- 水彩 ----------
let grain = null;
function paper() { if (grain) return grain; const n = 192, cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d'), im = g.createImageData(n, n), r = dice(31); for (let i = 0; i < n * n; i++) { const v = r() * r(); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = r() > .5 ? 255 : 40; im.data[i * 4 + 3] = v * 22; } g.putImageData(im, 0, 0); return (grain = cv); }
/** 一塊顏色：邊緣微微不齊，疊三層，像顏料自己暈開 */
function wash(g, pts, c, a = 1, r = Math.random, rough = 1.2) {
  for (let k = 0; k < 3; k++) { g.beginPath(); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(d / 16)); for (let j = 0; j < n; j++) { const t = j / n, x = lerp(p[0], q[0], t) + (r() - .5) * rough * (1 + k), y = lerp(p[1], q[1], t) + (r() - .5) * rough * (1 + k); g[i + j ? 'lineTo' : 'moveTo'](x, y); } }); g.closePath(); g.fillStyle = css(c, a * [.62, .3, .22][k]); g.fill(); }
}
const line = (g, a, b, c, w, al = 1) => { g.strokeStyle = css(c, al); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };

/** 一叢葉子：一筆一筆點上去，下面暗、左上亮 */
function leafy(g, x, y, rx, ry, [dark, mid, lite], r, n = 90, a = .9) {
  for (let i = 0; i < n; i++) { const q = r() * 6.283, d = Math.sqrt(r()), u = Math.cos(q) * d, v = Math.sin(q) * d, k = clamp(.5 - v * .42 - u * .16 + (r() - .5) * .5 + (i / n - .5) * .5), c = k < .5 ? paint(dark, mid, k * 2) : paint(mid, lite, k * 2 - 1), s = Math.min(rx, ry) * (.16 + r() * .16); g.fillStyle = css(c, a * (.55 + r() * .4)); g.beginPath(); g.ellipse(x + u * rx, y + v * ry, s * 1.25, s * .8, r() * 3, 0, 7); g.fill(); }
}
/** 住的地方。day 是一起過了幾天才有 */
export const ROOMS = {
  window: { name: '窗邊', day: 1, wall: '#EFE6D6', low: '#E2D4BE', floor: ['#C99F70', '#B98B5C'], kind: 'wood' },
  tatami: { name: '和室', day: 14, wall: '#E9E2CF', low: '#CDBB98', floor: ['#C4BE8A', '#B4AE79'], kind: 'mat' },
  study: { name: '書房', day: 28, wall: '#8FA09A', low: '#6F827C', floor: ['#8A6346', '#775338'], kind: 'wood', shelf: true },
  balcony: { name: '陽台', day: 49, wall: '#DDE3DE', low: '#C6CFC8', floor: ['#C7B7A4', '#B8A692'], kind: 'tile', open: true },
};
const BACK = -118;
/** 把房間畫到 cv 上。near 是小動物的桌上：東西比較大、背景比較糊 */
export function paintRoom(cv, { w, h, d, room, light, x, y, near = 1, seed = 1, out = 0, plain = false, mask = false }) {
  if (mask) { const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); return finish(g, w, h, dice(seed), true); }
  const R = ROOMS[room] || ROOMS.window, g = cv.getContext('2d'), r = dice(seed * 7 + 3), cam = new Camera({ w, h, s: 1.42 * near, at: [0, 0, 0], x, y, pitch: 10 }), P = (a, b, c) => cam.spot([a, b, c]).slice(0, 2), L = light.room, tone = (c, k = 0) => { const q = rgb(c), n = light.night; return paint(paint(q.map((v, i) => v * lerp(.42, 1, L) * lerp(1, [.86, .9, 1.12][i], n)), [1, .98, .94], k), [1, .97, .9], 0); };
  cv.width = Math.round(w * d); cv.height = Math.round(h * d); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); if (near > 1 && 'filter' in g) g.filter = `blur(${1.3 * near}px)`;
  const W = 260 / near + 60, top = 300, wl = (a, b) => P(a, b, BACK);
  if (out) return outside(g, { w, h, P, light, tone, r, plain });
  // 牆
  wash(g, [wl(-W, 0), wl(W, 0), wl(W, top), wl(-W, top)], tone(R.wall), 1, r, 0); const glow = g.createLinearGradient(0, 0, w, 0); glow.addColorStop(0, css([1, .97, .88], .34 * L * (1 - light.night))); glow.addColorStop(.55, css([1, .97, .9], 0)); glow.addColorStop(1, css([.2, .18, .3], .16)); g.fillStyle = glow; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const a = lerp(-W, W, r()), b = r() * 200, n = 20 + r() * 60; wash(g, [wl(a, b), wl(a + n, b + r() * 10), wl(a + n * .8, b + 20 + r() * 30), wl(a - 8, b + 16 + r() * 24)], tone(R.wall, r() > .5 ? .2 : 0), .08, r, 5); }
  if (room === 'study') { wash(g, [wl(-W, 0), wl(W, 0), wl(W, 44), wl(-W, 44)], tone(R.low), .9, r, 1); line(g, wl(-W, 45), wl(W, 45), tone('#E8E0CF'), 2.2, .5); }
  // 窗戶
  const paper0 = room === 'tatami', X0 = R.open ? -150 : -146, X1 = R.open ? 60 : -34, Y0 = R.open ? 0 : 58, Y1 = R.open ? 186 : 176, sky = g.createLinearGradient(0, wl(0, Y1)[1], 0, wl(0, Y0)[1]); sky.addColorStop(0, css(light.sky[0])); sky.addColorStop(1, css(light.sky[1]));
  g.save(); g.beginPath(); [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](...wl(a, b))); g.closePath(); g.fillStyle = paper0 ? css(paint(tone('#F6EFDC'), [1, .96, .84], .3 * (1 - light.night))) : sky; g.fill(); g.clip();
  if (!paper0) { const hues = (k) => [paint(light.sky[1], '#3F5F4C', k), paint(light.sky[1], '#64865F', k), paint(light.sky[1], '#A3B87E', k)], span = X1 - X0; for (let i = 0; i < 6; i++) leafy(g, ...wl(X0 + (i + .3 + r() * .5) * span / 6, Y0 + 20 + r() * 20), (18 + r() * 9) * near, (22 + r() * 12) * near, hues(.34 + .1 * light.night), r, 60, .8); for (let i = 0; i < 5; i++) leafy(g, ...wl(X0 + (i + .2 + r() * .6) * span / 5, Y0 - 2 + r() * 10), (20 + r() * 9) * near, (20 + r() * 9) * near, hues(.68), r, 80, .9); if (light.night > .6) { for (let i = 0; i < 8; i++) { const q = wl(X0 + r() * (X1 - X0), Y0 + 60 + r() * 60); g.fillStyle = 'rgba(255,246,220,.75)'; g.beginPath(); g.arc(...q, .8 * near, 0, 7); g.fill(); } } }
  g.restore(); const frame = tone(paper0 ? '#8A6A48' : R.open ? '#F4F2EC' : '#F8F4EA', .1), fr = (a, b, t) => line(g, a, b, frame, t * near, 1), vx = (X0 + X1) / 2, vy = lerp(Y0, Y1, .56);
  if (paper0) { for (let i = 0; i <= 4; i++) fr(wl(lerp(X0, X1, i / 4), Y0), wl(lerp(X0, X1, i / 4), Y1), i % 4 ? 1.1 : 3.4); for (let i = 0; i <= 5; i++) fr(wl(X0, lerp(Y0, Y1, i / 5)), wl(X1, lerp(Y0, Y1, i / 5)), i % 5 ? 1.1 : 3.4); }
  else { fr(wl(X0, Y0), wl(X1, Y0), 5); fr(wl(X0, Y1), wl(X1, Y1), 4.4); fr(wl(X0, Y0), wl(X0, Y1), 4.4); fr(wl(X1, Y0), wl(X1, Y1), 4.4); fr(wl(vx, Y0), wl(vx, Y1), 3); if (!R.open) { fr(wl(X0, vy), wl(X1, vy), 2.2); wash(g, [wl(X0 - 8, Y0 - 5), wl(X1 + 8, Y0 - 5), wl(X1 + 8, Y0 + 1), wl(X0 - 8, Y0 + 1)], frame, .95, r, .6); } }
  if (room === 'window') for (const [a, way] of [[X0 - 16, 1], [X1 + 16, -1]]) { const n = 26; for (let i = 0; i < 6; i++) { const u = a + way * i * n / 6; wash(g, [wl(u, Y1 + 8), wl(u + way * 5, Y1 + 8), wl(u + way * (6 - i * .3), Y0 - 26), wl(u + way * .4, Y0 - 26)], tone('#F3EBDB', i % 2 ? .3 : 0), .82, r, 1); } line(g, wl(X0 - 24, Y1 + 9), wl(X1 + 24, Y1 + 9), tone('#7B5E43'), 2.4 * near); }
  // 牆上的東西
  if (R.shelf) { const y0 = 96; for (const yy of [y0, y0 + 44]) { wash(g, [wl(14, yy), wl(150, yy), wl(150, yy + 4), wl(14, yy + 4)], tone('#6B4A32'), 1, r, .5); let a = 18; while (a < 144) { const t = 4 + r() * 6, k = 20 + r() * 14; wash(g, [wl(a, yy + 4), wl(a + t, yy + 4), wl(a + t, yy + 4 + k), wl(a, yy + 4 + k)], tone(['#A8553F', '#D6B77E', '#5E7886', '#E5DAC2', '#6F7F56', '#8A4A4E', '#C98B4E'][Math.floor(r() * 7)]), .92, r, .6); a += t + .8; if (r() > .9) a += 10; } } }
  else if (room !== 'balcony') { const a = 46, b = 104; wash(g, [wl(a, b), wl(a + 46, b), wl(a + 46, b + 58), wl(a, b + 58)], tone('#F9F5EA'), 1, r, .5); const gl = (q, e) => line(g, q, e, tone('#8C6A48'), 2 * near); gl(wl(a, b), wl(a + 46, b)); gl(wl(a, b + 58), wl(a + 46, b + 58)); gl(wl(a, b), wl(a, b + 58)); gl(wl(a + 46, b), wl(a + 46, b + 58)); for (let i = 0; i < 7; i++) { const q = wl(a + 23 + (r() - .5) * 18, b + 24 + i * 4); g.fillStyle = css(tone(i % 2 ? '#7E9A74' : '#5E7F62'), .7); g.beginPath(); g.ellipse(...q, 5 * near, 2.4 * near, (r() - .5) * 2, 0, 7); g.fill(); } line(g, wl(a + 23, b + 12), wl(a + 23, b + 44), tone('#6B7F58'), 1 * near, .8); }
  // 踢腳板、地板
  wash(g, [wl(-W, 0), wl(W, 0), wl(W, 9), wl(-W, 9)], tone(R.kind === 'mat' ? '#8A6A48' : '#F6F0E4'), .85, r, .6); const front = 330;
  g.fillStyle = css(tone(R.floor[0])); g.beginPath(); [P(-W, 0, BACK), P(W, 0, BACK), P(W, 0, front), P(-W, 0, front)].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.fill();
  if (R.kind === 'wood') { const n = 22; for (let i = 0; i < n * 2; i++) { const a = (i - n) * 24, tint0 = r(); let z = BACK - r() * 90; while (z < 250) { const e = z + 90 + r() * 60; wash(g, [P(a, 0, Math.max(BACK, z)), P(a + 23.4, 0, Math.max(BACK, z)), P(a + 23.4, 0, e), P(a, 0, e)], paint(tone(R.floor[0]), tone(R.floor[1]), clamp(tint0 + (r() - .5) * .5)), .6, r, .5); for (let q = 0; q < 2; q++) line(g, P(a + 5 + r() * 14, 0, z + 8), P(a + 5 + r() * 14, 0, e - 8), tone('#7A5534'), .5 * near, .14); line(g, P(a, 0, e), P(a + 23.4, 0, e), tone('#5C3E26'), .8 * near, .34); z = e; } line(g, P(a, 0, BACK), P(a, 0, front), tone('#5C3E26'), .8 * near, .34); } }
  else if (R.kind === 'mat') { for (let i = -3; i < 3; i++) { const a = i * 120 + 40; for (let j = 0; j < 40; j++) { const z = lerp(BACK, front, j / 40); line(g, P(a, 0, z), P(a + 120, 0, z), tone(j % 2 ? '#A9A46C' : '#D3CE9C'), .7 * near, .32); } wash(g, [P(a - 4, 0, BACK), P(a + 4, 0, BACK), P(a + 4, 0, front), P(a - 4, 0, front)], tone('#4E5B48'), .9, r, .5); } wash(g, [P(-W, 0, -22), P(W, 0, -22), P(W, 0, -15), P(-W, 0, -15)], tone('#4E5B48'), .9, r, .5); }
  else { for (let i = -10; i < 10; i++) for (let j = 0; j < 7; j++) { const a = i * 36, z = BACK + j * 36; wash(g, [P(a + 1, 0, z + 1), P(a + 35, 0, z + 1), P(a + 35, 0, z + 35), P(a + 1, 0, z + 35)], paint(tone(R.floor[0]), tone(R.floor[1]), r()), .7, r, .6); } }
  // 窗戶的光落在地上：早上斜到右邊，中午短，傍晚拉長
  const sun = (1 - light.night) * step(6, 8, light.hour) * step(18, 16.6, light.hour); if (sun > .04) { const k = (light.hour - 12) / 6, long = lerp(1, 1.75, k * k), shift = lerp(62, 96, k * k), warm = paint([1, .95, .8], [1, .72, .42], step(15.5, 17.6, light.hour)); g.globalCompositeOperation = 'soft-light'; for (let i = 0; i < 2; i++) { const a = (X0 + i * (X1 - X0) / 2) * .82 + shift + 3, b = a + (X1 - X0) / 2 * .8 - 6, z0 = -84, z1 = z0 + 74 * long; wash(g, [P(a, 0, z0), P(b, 0, z0), P(b + 34 * long, 0, z1), P(a + 34 * long, 0, z1)], warm, .95 * sun, r, 2.4); } g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 2; i++) { const a = (X0 + i * (X1 - X0) / 2) * .82 + shift + 3, b = a + (X1 - X0) / 2 * .8 - 6, z0 = -84, z1 = z0 + 74 * long; wash(g, [P(a, 0, z0), P(b, 0, z0), P(b + 34 * long, 0, z1), P(a + 34 * long, 0, z1)], warm, .2 * sun, r, 2.4); } }
  // 晚上的燈
  if (light.lamp > .05) { const q = P(120, 118, -70), f = g.createRadialGradient(q[0], q[1], 4, q[0], q[1], w * .8); f.addColorStop(0, css([1, .82, .52], .5 * light.lamp)); f.addColorStop(.3, css([1, .74, .44], .2 * light.lamp)); f.addColorStop(1, css([1, .7, .4], 0)); g.fillStyle = f; g.fillRect(0, 0, w, h); if (near === 1) { line(g, P(120, 0, -70), P(120, 104, -70), tone('#5B4633'), 2.4); wash(g, [P(104, 104, -70), P(136, 104, -70), P(129, 130, -70), P(111, 130, -70)], paint([1, .9, .68], [1, .8, .5], .3), .96, r, .6); g.fillStyle = css(tone('#5B4633')); g.beginPath(); g.ellipse(...P(120, 0, -70), 12, 3.4, 0, 0, 7); g.fill(); } } else if (near === 1 && room !== 'balcony') { line(g, P(120, 0, -70), P(120, 104, -70), tone('#6B543E'), 2.4); wash(g, [P(104, 104, -70), P(136, 104, -70), P(129, 130, -70), P(111, 130, -70)], tone('#EFE3C8'), .96, r, .6); g.fillStyle = css(tone('#6B543E')); g.beginPath(); g.ellipse(...P(120, 0, -70), 12, 3.4, 0, 0, 7); g.fill(); }
  finish(g, w, h, r);
}
/** 散步的地方：公園的小路。畫一長條，走的時候往後捲 */
function outside(g, { w, h, P, light, tone, r, plain }) {
  const f = g.createLinearGradient(0, 0, 0, h * .6); f.addColorStop(0, css(light.sky[0])); f.addColorStop(1, css(light.sky[1])); g.fillStyle = f; g.fillRect(0, 0, w, h); const B = -200, far = (a, b) => P(a, b, B), roll = (a, step0) => a * step0 - 260;
  const mix = (k, l) => l.map((c) => paint(light.sky[1], tone(c), k)); for (let i = 0; i < 26; i++) leafy(g, ...far(roll(i, 46) + r() * 20, 26 + r() * 22), 40 + r() * 20, 36 + r() * 18, mix(.42, ['#5F7F66', '#83A17C', '#B3C596']), r, 90, .7);
  g.fillStyle = css(tone('#A7B77F')); g.beginPath(); g.rect(0, far(0, 0)[1], w, h); g.fill(); for (let i = 0; i < 520; i++) { const q = P(-300 + r() * 1300, 0, -190 + r() * 340); g.fillStyle = css(tone(['#90A66A', '#B9C78E', '#7F985E', '#C6CE97'][i % 4]), .3); g.beginPath(); g.ellipse(...q, 8 + r() * 18, 1.4 + r() * 2.4, 0, 0, 7); g.fill(); }
  for (let i = 0; i < 9; i++) { const a = roll(i, 128) + r() * 46, z = -128 + r() * 24, k = .86 + r() * .4, b = P(a, 0, z), c = P(a + (r() - .5) * 14, 86 * k, z); g.fillStyle = css(tone('#5C6B45'), .2); g.beginPath(); g.ellipse(b[0] + 18, b[1] + 1, 40 * k, 5, 0, 0, 7); g.fill(); for (let j = 0; j < 3; j++) line(g, [b[0] + (j - 1) * 1.8, b[1]], [c[0] + (j - 1) * (5 + r() * 6), c[1] - 20], tone(['#5E4736', '#7A5E47', '#8F7258'][j]), (6 - j) * k, .9); leafy(g, c[0] + 5, c[1] - 26, 48 * k, 40 * k, [tone('#4F7049'), tone('#7C9B5E'), tone('#BCCB86')], r, 230, .92); }
  wash(g, [P(-400, 0, -34), P(1100, 0, -34), P(1100, 0, 60), P(-400, 0, 60)], tone('#D8C7A6'), 1, r, 2); for (let i = 0; i < 90; i++) { const a = roll(i, 12), z = -80 + r() * 200; if (z > -36 && z < 62) continue; const q = P(a, 0, z); line(g, q, [q[0] + (r() - .5) * 5, q[1] - 6 - r() * 5], tone(r() > .5 ? '#7F9A5C' : '#A9BC7C'), 1.4, .8); } for (let i = 0; i < 30; i++) { const a = roll(i, 36), q = P(a, 0, -28 + r() * 80); g.fillStyle = css(tone('#B7A380'), .5); g.beginPath(); g.ellipse(...q, 3 + r() * 3, 1.2, 0, 0, 7); g.fill(); }
  if (!plain) finish(g, w, h, r);
}
/** 紙的顆粒，和暈開的邊 */
function finish(g, w, h, r, bare) {
  g.filter = 'none'; if (!bare) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = g.createPattern(paper(), 'repeat'); g.fillRect(0, 0, w, h); } g.globalCompositeOperation = 'destination-in'; const m = document.createElement('canvas'); m.width = Math.round(w); m.height = Math.round(h); const q = m.getContext('2d'), wide = w > 460 ? 44 : 0;
  const top = q.createLinearGradient(0, 0, 0, h); top.addColorStop(0, 'rgba(0,0,0,0)'); top.addColorStop(.14, 'rgba(0,0,0,.42)'); top.addColorStop(.3, '#000'); top.addColorStop(1, '#000'); q.fillStyle = top; q.beginPath(); q.moveTo(wide, 0); q.lineTo(w - wide, 0); if (wide) for (let i = 0; i <= 14; i++) q.lineTo(w - wide + (r() - .3) * 26, i / 14 * h * .93); for (let i = 0; i <= 26; i++) { const x = lerp(w - (wide ? wide : -8), wide || -8, i / 26); q.lineTo(x, h * (.955 - Math.abs(i / 26 - .5) * .05) + (r() - .5) * 9); } if (wide) for (let i = 14; i >= 0; i--) q.lineTo(wide + (r() - .7) * 26, i / 14 * h * .93); q.closePath(); q.filter = 'blur(5px)'; q.fill(); g.drawImage(m, 0, 0, w, h); g.globalCompositeOperation = 'source-over';
}
