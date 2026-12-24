// 聊天背景：安靜的紙和風景，全部用畫布現畫（不用下載圖）；換成夜的配色會自己畫成晚上。照片背景也從這裡拿。
//   backdrop(設定) → 一個會填滿父層的節點；設定 { k:'photo', m:圖, blur, dim } 或 { k:紙, c:色調 }。
//   thumb(設定, 寬, 高) → 小圖（畫布），跟真的同一套畫法，只是縮小。
import { lch, mix, of } from './paint.mjs';
import { mediaURL } from '../../social/media.mjs';
import { h } from '../../social/dom.mjs';

const rng = (a) => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const cellar = (seed) => { const r = rng(seed), v = Float32Array.from({ length: 4096 }, r); return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w), at = (p, q) => v[((p & 63) + (q & 63) * 64)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
const fbm = (n, x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += n(x, y) * a; x *= 2.03; y *= 2.03; a *= .5; } return s; };
const alpha = (c, a) => c + Math.round(Math.min(1, Math.max(0, a)) * 255).toString(16).padStart(2, '0');
const down = (g, w, y0, y1, stops) => { const d = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([t, c]) => d.addColorStop(t, c)); g.fillStyle = d; g.fillRect(0, y0, w, y1 - y0); };
/** 柔邊：畫在畫面外、只留影子（iPhone 的畫布沒有 filter） */
const soft = (g, k, blur, colour, draw) => { g.save(); g.shadowColor = colour; g.shadowBlur = blur * k; g.shadowOffsetX = 6000; g.translate(-6000 / k, 0); g.fillStyle = '#000'; g.strokeStyle = '#000'; draw(); g.restore(); };
/** 一個色調 → 這張紙要用的幾個顏色。a 上面的底、b 下面的底、m 記號、d 最深、w 最亮 */
function paint(c, dark) {
  const [, C0, h] = lch(c), C = Math.min(C0, .07);
  return dark ? { dark, h, C, a: of(.262, C * .3, h), b: of(.205, C * .3, h), m: of(.52, C * .7, h), d: of(.15, C * .3, h), w: of(.82, C * .4, h), at: (L, k = .6) => of(L, C * (.24 + k * .56), h) }
    : { dark, h, C, a: of(.972, C * .2, h), b: of(.925, C * .45, h), m: of(.66, C * .95, h), d: of(.5, C, h), w: of(.992, C * .08, h), at: (L, k = .6) => of(L, C * k * (L > .84 ? .6 : .82), h) };   // 越亮的地方彩度收得越多，才像紙不像螢幕
}

// ---------- 紙 ----------
function xuan(g, w, H, p, k) {
  const n = cellar(7), r = rng(11); down(g, w, 0, H, [[0, p.a], [1, p.dark ? p.b : mix(p.a, p.b, .7)]]);
  for (let y = 0; y < H; y += 26) for (let x = 0; x < w; x += 26) { const v = fbm(n, x / 90, y / 90, 3) - .43; soft(g, k, 34, alpha(v > 0 ? p.m : p.w, Math.abs(v) * (p.dark ? .22 : .26)), () => g.fillRect(x, y, 30, 30)); }
  g.lineCap = 'round'; for (let i = 0; i < 520; i++) { const x = r() * w, y = r() * H, a = r() * 6.28, l = 5 + r() * 24, b = (r() - .5) * 14; g.strokeStyle = alpha(r() < .55 ? p.w : p.m, .1 + r() * (p.dark ? .16 : .3)); g.lineWidth = .35 + r() * .6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + b, y + Math.sin(a) * l / 2 - b, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
}
function grid(g, w, H, p) {
  down(g, w, 0, H, [[0, p.a], [1, mix(p.a, p.b, .55)]]); const s = 15, x0 = (w % s) / 2;
  for (const [step, a, lw] of [[s, p.dark ? .16 : .24, .6], [s * 5, p.dark ? .3 : .42, .8]]) { g.strokeStyle = alpha(p.m, a); g.lineWidth = lw; g.beginPath(); for (let x = x0; x <= w; x += step) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = 9; y <= H; y += step) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke(); }
}
function linen(g, w, H, p) {
  const r = rng(5); down(g, w, 0, H, [[0, p.a], [1, p.b]]);
  for (const [len, max, flip] of [[H, w, 1], [w, H, 0]]) for (let i = 0; i < max; i += 1.5) { const a = r() * (p.dark ? .1 : .17); g.fillStyle = alpha(r() < .5 ? p.m : p.w, a); if (flip) g.fillRect(i, 0, .8, len); else g.fillRect(0, i, len, .8); if (r() < .05) { const at = r() * len, l = 20 + r() * 90; g.fillStyle = alpha(p.m, p.dark ? .16 : .24); if (flip) g.fillRect(i, at, 1.3, l); else g.fillRect(at, i, l, 1.3); } }
}
function topo(g, w, H, p) {
  down(g, w, 0, H, [[0, p.a], [1, mix(p.a, p.b, .6)]]); const n = cellar(23), s = 6, W = Math.ceil(w / s) + 1, R = Math.ceil(H / s) + 1, f = new Float32Array(W * R); for (let y = 0; y < R; y++) for (let x = 0; x < W; x++) f[y * W + x] = fbm(n, x * s / 150 + 3, y * s / 150 + 9, 3);
  for (let i = 0; i < 17; i++) {   // 每一條等高線：格子四邊找交點連起來
    const v = .16 + i * .034, big = i % 4 === 1; g.strokeStyle = alpha(p.m, (big ? .62 : .34) * (p.dark ? .72 : 1)); g.lineWidth = big ? 1.1 : .7; g.beginPath();
    for (let y = 0; y < R - 1; y++) for (let x = 0; x < W - 1; x++) { const a = f[y * W + x], b = f[y * W + x + 1], c = f[(y + 1) * W + x + 1], d = f[(y + 1) * W + x], e = []; if (a > v !== b > v) e.push([x + (v - a) / (b - a), y]); if (b > v !== c > v) e.push([x + 1, y + (v - b) / (c - b)]); if (c > v !== d > v) e.push([x + (v - d) / (c - d), y + 1]); if (d > v !== a > v) e.push([x, y + (v - a) / (d - a)]); for (let j = 0; j + 1 < e.length; j += 2) { g.moveTo(e[j][0] * s, e[j][1] * s); g.lineTo(e[j + 1][0] * s, e[j + 1][1] * s); } }
    g.stroke();
  }
}

// ---------- 風景 ----------
const ridge = (g, w, H, y, fill) => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= w + 3; x += 3) g.lineTo(x, y(x)); g.lineTo(w, H); g.closePath(); g.fillStyle = fill; g.fill(); };
function hills(g, w, H, p, k) {
  const n = cellar(31); down(g, w, 0, H, p.dark ? [[0, p.at(.2)], [.5, p.at(.27)], [1, p.at(.22)]] : [[0, p.at(.955, .5)], [.42, p.at(.985, .2)], [1, p.at(.94, .5)]]);
  soft(g, k, p.dark ? 30 : 26, alpha(p.w, p.dark ? .28 : .9), () => { g.beginPath(); g.arc(w * .7, H * .2, 34, 0, 7); g.fill(); }); g.fillStyle = p.dark ? alpha(p.w, .82) : alpha(of(.93, .045, 1.1), .9); g.beginPath(); g.arc(w * .7, H * .2, p.dark ? 15 : 21, 0, 7); g.fill();
  const L = p.dark ? [.31, .285, .255, .225, .19] : [.92, .885, .85, .805, .75]; [[.44, 92, 150], [.53, 104, 118], [.63, 88, 96], [.75, 78, 84], [.88, 60, 70]].forEach(([base, amp, wide], i) => { const top = (x) => H * base - amp * (fbm(n, x / wide + i * 11, i * 5.3, 5) * 1.7 - .42), d = g.createLinearGradient(0, H * base - amp, 0, H * (base + .17)); d.addColorStop(0, p.at(L[i], .95)); d.addColorStop(1, i === 4 ? p.at(L[i] - (p.dark ? .02 : .03), 1) : alpha(p.at(p.dark ? .26 : .97, .3), .96)); ridge(g, w, H, top, d); });
}
function sea(g, w, H, p, k) {
  const r = rng(9), y0 = H * .45, warm = p.dark ? of(.45, .04, 1.05) : of(.95, .04, 1.15); down(g, w, 0, y0, p.dark ? [[0, p.at(.19)], [.7, p.at(.27)], [1, mix(p.at(.33), warm, .4)]] : [[0, p.at(.93, .7)], [.62, p.at(.965, .35)], [1, warm]]);
  down(g, w, y0, H, p.dark ? [[0, p.at(.29)], [.3, p.at(.235)], [1, p.at(.19)]] : [[0, p.at(.88, .75)], [.35, p.at(.915, .7)], [1, p.at(.945, .5)]]);
  soft(g, k, 40, alpha(p.dark ? p.w : '#ffffff', p.dark ? .16 : .8), () => g.fillRect(w * .52, y0 - 26, w * .3, 24));
  g.lineCap = 'round'; for (let i = 0; i < 620; i++) { const t = r() ** 1.7, y = y0 + 2 + t * (H - y0), c = w * .67 + (r() - .5) * w * (.28 + t * 1.5), near = Math.abs(c - w * .67) < w * (.1 + t * .16), l = (3 + t * 34) * (.4 + r()); g.strokeStyle = alpha(near ? p.w : r() < .5 ? p.m : p.w, (near ? .5 : .2) * (p.dark ? .5 : 1) * (1 - t * .35)); g.lineWidth = .5 + t * 1.3; g.beginPath(); g.moveTo(c - l / 2, y); g.lineTo(c + l / 2, y); g.stroke(); }
  ridge(g, w * .4, y0, (x) => y0 - 13 * Math.max(0, Math.sin(Math.PI * Math.min(1, (x + 30) / (w * .4)))) * (1 - x / (w * .42)) - .5, p.at(p.dark ? .245 : .8, .9)); g.fillStyle = p.at(p.dark ? .16 : .56, .9); g.beginPath(); g.moveTo(w * .8, y0 + 5); g.lineTo(w * .8 + 17, y0 + 5); g.lineTo(w * .8 + 13, y0 + 9); g.lineTo(w * .8 + 4, y0 + 9); g.fill(); g.fillStyle = p.dark ? p.at(.55) : '#ffffff'; g.beginPath(); g.moveTo(w * .8 + 9, y0 - 17); g.quadraticCurveTo(w * .8 + 19, y0 - 6, w * .8 + 17, y0 + 3); g.lineTo(w * .8 + 9, y0 + 3); g.fill();
}
function river(g, w, H, p, k) {
  const r = rng(17), y0 = H * .4, lamp = of(p.dark ? .8 : .86, p.dark ? .09 : .1, 1.25); down(g, w, 0, y0, p.dark ? [[0, p.at(.19)], [.75, p.at(.28)], [1, p.at(.33, 1)]] : [[0, p.at(.91, .9)], [.7, p.at(.95, .5)], [1, of(.95, .03, 1.1)]]); down(g, w, y0, H, p.dark ? [[0, p.at(.25)], [.4, p.at(.205)], [1, p.at(.18)]] : [[0, p.at(.84, .9)], [.4, p.at(.9, .75)], [1, p.at(.93, .6)]]);
  const lamps = []; for (const [L, up, wide] of [[p.dark ? .255 : .85, 30, 26], [p.dark ? .185 : .74, 17, 34]]) for (let x = -10; x < w; x += 0) { const b = wide * (.6 + r()), t = up * (.35 + r()); g.fillStyle = p.at(L, 1); g.fillRect(x, y0 - t, b, t + 1); if (r() < .3) { g.beginPath(); g.moveTo(x - 2, y0 - t); g.lineTo(x + b / 2, y0 - t - 7); g.lineTo(x + b + 2, y0 - t); g.fill(); } if (up < 20 && r() < .72) lamps.push([x + b * (.2 + r() * .6), y0 - t * (.3 + r() * .4), .5 + r() * .5]); x += b + (up < 20 ? r() * 10 : 0); }
  for (const [x, y, a] of lamps) { soft(g, k, 13, alpha(lamp, a * (p.dark ? .9 : .7)), () => g.fillRect(x - 2, y - 2, 4, 4)); g.fillStyle = p.dark ? of(.93, .06, 1.35) : '#fffdf2'; g.fillRect(x - 1.1, y - 1.3, 2.2, 2.6); const len = 60 + a * 150; for (let i = 0; i < len; i += 3.2) { const t = i / len, s = (2 + t * 7) * (.5 + r()); g.fillStyle = alpha(lamp, (1 - t) * a * (p.dark ? .5 : .62)); g.fillRect(x - s / 2 + (r() - .5) * 5 * t, y0 + 3 + i, s, 1.5); } }
  g.lineCap = 'round'; for (let i = 0; i < 240; i++) { const t = r(), y = y0 + 3 + t * t * (H - y0), l = 6 + t * 40, x = r() * w; g.strokeStyle = alpha(r() < .5 ? p.w : p.m, p.dark ? .07 : .2); g.lineWidth = .5 + t; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke(); }
}
function twigs(g, x, y, a, l, wd, r, out, depth = 0) { if (l < 7 || depth > 8) { out?.push([x, y]); return; } const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.lineWidth = Math.max(.5, wd); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (r() - .5) * l * .22, (y + y2) / 2 + (r() - .5) * l * .22, x2, y2); g.stroke(); const n = depth < 1 ? 2 : r() < .72 ? 2 : 1; for (let i = 0; i < n; i++) twigs(g, x2, y2, a + (i ? 1 : -1) * (.2 + r() * .5) * (n === 1 ? .5 : 1), l * (.66 + r() * .2), wd * .68, r, out, depth + 1); }
function snow(g, w, H, p, k) {
  const r = rng(44), y0 = H * .5, S = (x) => y0 + 16 * Math.sin(x / w * 2.6 + .4) + 3 * Math.sin(x / 31); down(g, w, 0, H, p.dark ? [[0, p.at(.2)], [.52, p.at(.29)], [1, p.at(.29)]] : [[0, p.at(.905, .8)], [.5, p.at(.95, .5)], [1, p.at(.95, .5)]]);
  for (let i = 0; i < 9; i++) { const x = w * (.02 + i * .075) + r() * 14, t = 15 + r() * 26; g.fillStyle = p.at(p.dark ? .245 : .85, .9); g.beginPath(); g.moveTo(x, S(x) - t); g.lineTo(x + t * .26, S(x) + 3); g.lineTo(x - t * .26, S(x) + 3); g.fill(); }
  const d = g.createLinearGradient(0, y0, 0, H); d.addColorStop(0, p.dark ? p.at(.345, .5) : '#ffffff'); d.addColorStop(1, p.dark ? p.at(.255, .6) : p.at(.95, .55)); ridge(g, w, H, S, d); soft(g, k, 40, alpha(p.m, p.dark ? .12 : .2), () => { g.beginPath(); g.ellipse(w * .2, H * .78, w * .5, 40, -.12, 0, 7); g.fill(); });
  g.strokeStyle = p.at(p.dark ? .15 : .52, 1); g.lineCap = 'round'; twigs(g, w * .83, S(w * .83) + 7, -1.63, 58, 5.6, rng(3)); soft(g, k, 9, alpha(p.m, p.dark ? .22 : .32), () => { g.beginPath(); g.ellipse(w * .75, S(w * .83) + 15, 58, 5, -.1, 0, 7); g.fill(); });
  for (let i = 0; i < 26; i++) { const t = i / 25, y = y0 + 30 + t ** 1.6 * (H - y0 - 60), x = w * (.72 - .5 * t + .1 * Math.sin(t * 5)) + (i % 2 ? 1 : -1) * (2 + t * 9), s = 1.4 + t * 5; g.fillStyle = alpha(p.m, p.dark ? .34 : .42); g.beginPath(); g.ellipse(x, y, s * .62, s, .35, 0, 7); g.fill(); g.fillStyle = alpha(p.w, p.dark ? .14 : .9); g.beginPath(); g.ellipse(x + s * .3, y + s * .35, s * .5, s * .8, .35, 0, 7); g.fill(); }
  for (let i = 0; i < 130; i++) { g.fillStyle = alpha(p.w, (p.dark ? .5 : .95) * (.3 + r() * .7)); g.beginPath(); g.arc(r() * w, r() * H * .86, .7 + r() * 1.5, 0, 7); g.fill(); }
}
function field(g, w, H, p, k) {
  const y0 = H * .47, sun = p.dark ? of(.6, .07, .95) : of(.94, .055, 1.05), r = rng(8), n = cellar(3); down(g, w, 0, y0, p.dark ? [[0, p.at(.2)], [.7, p.at(.29)], [1, mix(p.at(.36), sun, .35)]] : [[0, p.at(.935, .7)], [.6, p.at(.965, .5)], [1, sun]]);
  soft(g, k, 34, alpha(p.dark ? sun : '#ffffff', p.dark ? .5 : .95), () => { g.beginPath(); g.arc(w * .33, y0 - 18, 30, 0, 7); g.fill(); }); g.fillStyle = p.dark ? of(.72, .07, 1) : '#fffaf0'; g.beginPath(); g.arc(w * .33, y0 - 14, 17, 0, 7); g.fill();
  ridge(g, w, y0 + 1, (x) => y0 - 26 * fbm(n, x / 80, 2, 3) + 4, p.at(p.dark ? .24 : .86, .9)); down(g, w, y0, H, p.dark ? [[0, p.at(.27, 1)], [1, p.at(.2, .9)]] : [[0, p.at(.885, 1)], [1, p.at(.93, .8)]]);
  g.save(); g.beginPath(); g.rect(0, y0, w, H - y0); g.clip(); for (let i = -26; i <= 26; i++) { const x1 = w * .33 + i * 5, x2 = w * .33 + i * 74, e = 9; g.fillStyle = alpha(i % 2 ? p.m : p.w, (p.dark ? .16 : .34) * (i % 2 ? .8 : 1)); g.beginPath(); g.moveTo(x1, y0); g.lineTo(x1 + 1, y0); g.quadraticCurveTo((x1 + x2) / 2 + e, (y0 + H) / 2 - 40, x2 + 30, H); g.lineTo(x2 - 4, H); g.quadraticCurveTo((x1 + x2) / 2, (y0 + H) / 2 - 40, x1, y0); g.fill(); } g.restore();
  g.lineCap = 'round'; for (let i = 0; i < 90; i++) { const x = r() * w, y = H - r() * 26, l = 26 + r() * 62, b = (r() - .4) * 20; g.strokeStyle = alpha(p.at(p.dark ? .15 : .7, 1), .75); g.lineWidth = .9; g.beginPath(); g.moveTo(x, y + 20); g.quadraticCurveTo(x, y - l / 2, x + b, y - l); g.stroke(); for (let j = 0; j < 4; j++) { g.save(); g.translate(x + b * (1 - j * .07), y - l + j * 5); g.rotate(.5 * (j % 2 ? 1 : -1) + b / 60); g.fillStyle = alpha(p.at(p.dark ? .17 : .74, 1), .9); g.beginPath(); g.ellipse(0, 0, 1.3, 3.4, 0, 0, 7); g.fill(); g.restore(); } }
}

// ---------- 光影 ----------
const leaf = (g, x, y, l, a, fat = .3) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * .28, -l * fat, l * .72, -l * fat * .9, l, 0); g.bezierCurveTo(l * .72, l * fat * .9, l * .28, l * fat, 0, 0); g.fill(); g.restore(); };
const spray = (g, x, y, a, len, l, r, bend = .2) => { const n = Math.round(len / (l * .42)); for (let i = 0; i <= n; i++) { const t = i / n, q = a + bend * t * t, X = x + Math.cos(q) * len * t, Y = y + Math.sin(q) * len * t; leaf(g, X, Y, l * (1.05 - t * .5) * (.85 + r() * .3), q + (i % 2 ? .95 : -.95) * (1 - t * .45)); if (i === n) leaf(g, X, Y, l * .7, q); } g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2, x + Math.cos(a + bend) * len, y + Math.sin(a + bend) * len); g.stroke(); };
function windows(g, w, H, p, k) {
  const r = rng(6); down(g, w, 0, H, p.dark ? [[0, p.at(.235)], [1, p.at(.2)]] : [[0, p.at(.915, .7)], [1, p.at(.9, .8)]]); const glow = p.dark ? alpha(of(.62, .04, 4.3), .34) : alpha('#fffdf6', .92), q = (x, y) => [w * .12 + x * w * .66 + y * w * .12, H * .1 + y * H * .56 + x * H * .1];
  soft(g, k, 13, glow, () => { for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const m = .035, a = q(i / 2 + m, j / 3 + m * .6), b = q((i + 1) / 2 - m, j / 3 + m * .6), c = q((i + 1) / 2 - m, (j + 1) / 3 - m * .6), d = q(i / 2 + m, (j + 1) / 3 - m * .6); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.lineTo(...d); g.fill(); } });
  const shade = p.dark ? alpha(p.at(.2), .92) : alpha(p.at(.9, .8), .95); soft(g, k, 7, shade, () => { spray(g, w * .1, H * .69, -1.05, 240, 54, r, .34); spray(g, w * .2, H * .72, -1.35, 190, 46, r, .22); }); soft(g, k, 17, shade, () => spray(g, w * .02, H * .6, -.62, 210, 60, r, .3));
}
function leaves(g, w, H, p, k) {
  const r = rng(12); down(g, w, 0, H, p.dark ? [[0, p.at(.29)], [1, p.at(.215)]] : [[0, p.at(.985, .3)], [1, p.at(.95, .6)]]); const c = (a) => (p.dark ? alpha(p.at(.13, .8), a * 1.5) : alpha(p.at(.62, 1), a));
  soft(g, k, 30, c(.24), () => { spray(g, w * 1.06, -20, 2.25, 420, 118, r, .3); spray(g, w * 1.1, H * .2, 2.7, 330, 104, r, .2); }); soft(g, k, 14, c(.27), () => { spray(g, w * .9, -26, 1.95, 330, 84, r, .36); spray(g, w * 1.05, H * .1, 2.5, 280, 78, r, .24); }); soft(g, k, 5, c(.25), () => spray(g, w * 1.04, -10, 2.4, 220, 62, r, .4)); soft(g, k, 20, c(.2), () => spray(g, -14, H * 1.02, -.7, 250, 88, r, -.3));
}
function rain(g, w, H, p, k) {
  const r = rng(27); down(g, w, 0, H, p.dark ? [[0, p.at(.225)], [.6, p.at(.285)], [1, p.at(.2)]] : [[0, p.at(.875, .9)], [.6, p.at(.925, .7)], [1, p.at(.89, .85)]]);
  for (let i = 0; i < 15; i++) { const x = r() * w, y = H * (.3 + r() * .45), s = 15 + r() * 27, c = of(p.dark ? .66 : .965, r() < .55 ? .06 : .03, r() < .6 ? 1.2 : 4.2); soft(g, k, 7, alpha(c, p.dark ? .16 : .5), () => { g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }); }
  const drop = (x, y, s) => { const d = g.createLinearGradient(0, y - s, 0, y + s); d.addColorStop(0, alpha(p.at(p.dark ? .15 : .72, .9), .5)); d.addColorStop(1, alpha(p.w, p.dark ? .4 : .95)); g.fillStyle = d; g.beginPath(); g.ellipse(x, y, s * .82, s, 0, 0, 7); g.fill(); g.fillStyle = alpha('#ffffff', p.dark ? .5 : .95); g.beginPath(); g.ellipse(x - s * .28, y - s * .38, s * .2, s * .26, 0, 0, 7); g.fill(); };
  for (let i = 0; i < 7; i++) { const x = w * (.06 + r() * .9), y = r() * H * .5, l = 90 + r() * 260, d = g.createLinearGradient(0, y, 0, y + l); d.addColorStop(0, alpha(p.w, 0)); d.addColorStop(1, alpha(p.w, p.dark ? .16 : .62)); g.strokeStyle = d; g.lineWidth = 2 + r() * 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 4, y + l * .3, x - 5, y + l * .7, x + 1, y + l); g.stroke(); drop(x + 1, y + l, 4 + r() * 2); }
  for (let i = 0; i < 260; i++) drop(r() * w, r() * H, .8 + r() ** 4 * 7);
}
function stars(g, w, H, p) {
  const r = rng(77); down(g, w, 0, H, p.dark ? [[0, p.at(.18, .9)], [1, p.at(.25, .9)]] : [[0, p.at(.95, .7)], [1, p.at(.975, .4)]]); const cx = w * .3, cy = H * .36, line = (a) => alpha(p.m, a * (p.dark ? .8 : 1));
  for (let i = 1; i < 8; i++) { g.strokeStyle = line(i % 3 ? .26 : .5); g.lineWidth = .7; g.beginPath(); g.arc(cx, cy, i * 74, 0, 7); g.stroke(); } for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + .16; g.strokeStyle = line(.2); g.beginPath(); g.moveTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74); g.lineTo(cx + Math.cos(a) * 1200, cy + Math.sin(a) * 1200); g.stroke(); }
  g.strokeStyle = line(.42); g.beginPath(); for (let i = 0; i < 144; i++) { const a = i * Math.PI / 72, R = 222, l = i % 12 ? (i % 6 ? 3 : 5) : 8; g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(a) * (R + l), cy + Math.sin(a) * (R + l)); } g.stroke(); g.save(); g.setLineDash([2, 5]); g.strokeStyle = line(.5); g.beginPath(); g.arc(cx + 56, cy + 40, 222, 0, 7); g.stroke(); g.restore();
  const star = (x, y, s, a = 1) => { g.fillStyle = alpha(p.dark ? p.w : p.d, a); g.beginPath(); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, R = i % 2 ? s * .34 : s; g.lineTo(x + Math.cos(q) * R, y + Math.sin(q) * R); } g.fill(); };
  for (let i = 0; i < 170; i++) { g.fillStyle = alpha(p.dark ? p.w : p.d, .25 + r() * .4); g.beginPath(); g.arc(r() * w, r() * H, .4 + r() * .9, 0, 7); g.fill(); }
  for (const [ox, oy, pts, links] of [[.52, .12, [[0, 0], [38, 14], [70, 10], [104, 30], [98, 66], [142, 74], [136, 34]], [0, 1, 2, 3, 4, 5, 6, 3]], [.12, .62, [[0, 0], [26, 34], [54, 20], [86, 52], [120, 38]], [0, 1, 2, 3, 4]], [.6, .72, [[0, 40], [22, 0], [58, 12], [46, 52], [76, 88], [18, 92]], [0, 1, 2, 3, 0, 5, 4, 3]]]) { const P = pts.map(([x, y]) => [w * ox + x * .9, H * oy + y * .9]); g.strokeStyle = line(.75); g.lineWidth = .8; g.beginPath(); links.forEach((i, j) => g[j ? 'lineTo' : 'moveTo'](...P[i])); g.stroke(); P.forEach(([x, y], i) => star(x, y, 3.2 + (i * 7 % 3), .9)); }
}
function branch(g, w, H, p, k) {
  const r = rng(15), tips = []; down(g, w, 0, H, p.dark ? [[0, p.at(.25)], [1, p.at(.215)]] : [[0, p.at(.975, .35)], [1, p.at(.955, .55)]]); g.strokeStyle = p.dark ? p.at(.42, .8) : of(.46, .022, .6); g.lineCap = 'round';
  const arm = (x, y, a, l, wd, d) => { let px = x, py = y; const n = Math.ceil(l / 24); for (let i = 0; i < n; i++) { a += (r() - .5) * .42; const nx = px + Math.cos(a) * 24, ny = py + Math.sin(a) * 24; g.lineWidth = Math.max(.9, wd * (1 - i / n * .62)); g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); if (d && r() < .5) arm(nx, ny, a + (r() < .5 ? -1 : 1) * (.55 + r() * .5), l * (.24 + r() * .28), wd * .48, d - 1); if (r() < (d > 1 ? .2 : .42)) tips.push([nx + (r() - .5) * 11, ny + (r() - .5) * 11, 5.5 + r() * 5]); px = nx; py = ny; } tips.push([px, py, 4 + r() * 3]); };
  arm(w * 1.05, H * .1, 2.72, w * .98, 7.5, 2); arm(w * 1.04, H * .2, 2.36, w * .5, 4.5, 1); arm(-14, H * .93, -.5, w * .4, 4, 1);
  const rose = p.dark ? of(.68, .045, .1) : of(.905, .035, .2), deep = p.dark ? of(.5, .07, .1) : of(.7, .085, .2); soft(g, k, 9, alpha(p.at(p.dark ? .14 : .8, .8), .4), () => tips.forEach(([x, y, s]) => { g.beginPath(); g.arc(x + 3, y + 5, s, 0, 7); g.fill(); }));
  for (const [x, y, s] of tips) { if (s < 6.3) { g.fillStyle = deep; g.beginPath(); g.arc(x, y, s * .55, 0, 7); g.fill(); continue; } const a0 = r() * 6; for (let i = 0; i < 5; i++) { const a = a0 + i * 1.2566; g.fillStyle = mix(rose, p.dark ? p.at(.3) : '#ffffff', i % 2 ? .12 : .32); g.beginPath(); g.arc(x + Math.cos(a) * s * .58, y + Math.sin(a) * s * .58, s * .56, 0, 7); g.fill(); } g.strokeStyle = deep; g.lineWidth = .6; for (let i = 0; i < 7; i++) { const a = a0 + i * .9, l = s * .52; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); g.fillStyle = p.dark ? of(.75, .08, 1.4) : of(.82, .1, 1.4); g.fillRect(x + Math.cos(a) * l - .7, y + Math.sin(a) * l - .7, 1.4, 1.4); } }
}

/** k＝存進資料庫的代號；c＝原本的色調 */
export const PAPERS = [
  { k: 'xuan', name: '宣紙', c: '#d9cfb8', draw: xuan }, { k: 'grid', name: '方格', c: '#a9bccb', draw: grid }, { k: 'linen', name: '亞麻', c: '#cbbfa9', draw: linen }, { k: 'topo', name: '等高線', c: '#9fb8a6', draw: topo },
  { k: 'hills', name: '遠山', c: '#93adc4', draw: hills }, { k: 'sea', name: '海平線', c: '#8fb4c9', draw: sea }, { k: 'river', name: '河岸燈火', c: '#8c9cc0', draw: river }, { k: 'snow', name: '雪地', c: '#9db1cc', draw: snow }, { k: 'field', name: '麥田', c: '#c9b083', draw: field },
  { k: 'window', name: '窗影', c: '#c9b49a', draw: windows }, { k: 'leaves', name: '葉影', c: '#a3b89a', draw: leaves }, { k: 'rain', name: '雨窗', c: '#8ea6b4', draw: rain }, { k: 'stars', name: '星圖', c: '#7f8fc0', draw: stars }, { k: 'branch', name: '花枝', c: '#c2b0b4', draw: branch }
];
export const TINTS = [['#93adc4', '霧藍'], ['#8fb9b0', '青'], ['#a3b89a', '草'], ['#cbb98f', '麥'], ['#cfa58d', '陶'], ['#c79aa6', '玫瑰'], ['#a79bc7', '藤'], ['#a9adb3', '灰']];
const BY = Object.fromEntries(PAPERS.map((x) => [x.k, x]));
export const paperOf = (k) => BY[k];
const isDark = () => document.documentElement.classList.contains('wk-night');
/** 畫在一張畫布上。w、h 是畫面的大小，k 是解析度倍率 */
function onto(canvas, cfg, w, H, k, dark) { const s = BY[cfg.k]; if (!s) return; canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(H * k)); const g = canvas.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); s.draw(g, w, H, paint(/^#[0-9a-f]{6}$/.test(cfg.c || '') ? cfg.c : s.c, dark), k); }

const small = new Map(), queue = []; let busy = 0;
const pump = () => { const job = queue.shift(); if (!job) { busy = 0; return; } if (job.c.isConnected || !job.late) job.go(); busy = requestAnimationFrame(pump); };
/** 縮圖：排隊一格畫面畫一張，一打開不會卡住 */
export function thumb(cfg, w, H, { base = 390, dark = isDark() } = {}) {
  const key = [cfg.k, cfg.c, w, H, dark].join(), c = h('canvas.sk-thumb', { key, 'aria-hidden': 'true' }), have = small.get(key), k = w * Math.min(2, devicePixelRatio || 1) / base, put = (src) => { c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); };
  if (have) { put(have); return c; } c.width = Math.round(base * k); c.height = Math.round(base * k * H / w);
  queue.push({ c, late: true, go: () => { const src = document.createElement('canvas'); onto(src, cfg, base, base * H / w, k, dark); small.set(key, src); if (small.size > 60) small.delete(small.keys().next().value); put(src); } }); if (!busy) busy = requestAnimationFrame(pump); return c;
}
/** 整面背景：自己量大小、自己跟著日夜重畫；el.wear(新設定) 換一張；photo 讀不到就回到素底。z：縮小成幾倍（小張的預覽用），day：永遠畫白天的 */
export function backdrop(cfg, { z = 1, day = false } = {}) {
  const el = h('div.sk-bgd', { 'aria-hidden': 'true' }); let now = null, seen = '', n = 0;
  const draw = () => { if (!now || now.k === 'photo' || !BY[now.k]) return; const w = el.clientWidth, H = el.clientHeight, dark = !day && isDark(), key = [now.k, now.c, w, H, dark].join(); if (!w || !H || key === seen) return; seen = key; const c = document.createElement('canvas'); onto(c, now, w / z, H / z, z * Math.min(2, devicePixelRatio || 1), dark); el.replaceChildren(c); };
  const photo = async (c, turn) => { let src; try { src = c.src || await mediaURL(c.m); } catch { if (turn === n) el.replaceChildren(); return; } if (turn !== n) return; const im = h('img', { alt: '', src, style: { filter: c.blur ? 'blur(' + c.blur * z + 'px)' : '', transform: c.blur ? 'scale(' + (1 + c.blur / 130) + ')' : '' } }); el.replaceChildren(im, h('i', { style: { opacity: (c.dim || 0) / 100 } })); };
  el.wear = (next) => { const was = now; now = next && (next.k === 'photo' || BY[next.k]) ? next : null; if (now?.k === 'photo' && was?.k === 'photo' && was.m === now.m && was.src === now.src && el.firstChild) { const [im, veil] = el.children; if (im) { im.style.filter = now.blur ? 'blur(' + now.blur * z + 'px)' : ''; im.style.transform = now.blur ? 'scale(' + (1 + now.blur / 130) + ')' : ''; } if (veil) veil.style.opacity = (now.dim || 0) / 100; return; } n++; seen = ''; if (!now) el.replaceChildren(); else if (now.k === 'photo') photo(now, n); else draw(); };
  let wait = 0; const later = () => { cancelAnimationFrame(wait); wait = requestAnimationFrame(draw); }; if ('ResizeObserver' in window) new ResizeObserver(later).observe(el);
  new MutationObserver((_, me) => { if (!el.isConnected && seen) { me.disconnect(); return; } later(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-wos-tone'] });
  el.wear(cfg); return el;
}
