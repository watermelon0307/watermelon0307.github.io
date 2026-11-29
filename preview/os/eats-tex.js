/* WARMTH EATS 程序貼圖：用 canvas 畫出食物、器皿、包裝的表面（顏色、紋理、凹凸），給 3D 材質用。全部是程式畫的原創圖案。 */
import * as T from '../vendor/three/three.min.js';

const cache = new Map();
export function hx(c) { c = String(c || '#000000'); if (c[0] !== '#') return [0, 0, 0]; if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; const n = parseInt(c.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function toHex(r) { return '#' + r.map((v) => { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
export function mix(a, b, k) { const A = hx(a), B = hx(b); return toHex([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]); }
export const lt = (c, k) => mix(c, '#FFFFFF', k), dk = (c, k) => mix(c, '#24140C', k);
export function rgba(c, a) { const A = hx(c); return `rgba(${A[0]},${A[1]},${A[2]},${a})`; }
export function rng(seed) { let s = (seed | 0) || 7; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return ((s >>> 0) % 1000003) / 1000003; }; }
export function hash(str) { let h = 2166136261; str = String(str); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; }
// 2D 值雜訊（貼圖用）
function vnoise(seed) {
  const r = rng(seed), P = new Float32Array(256 * 256); for (let i = 0; i < P.length; i++) P[i] = r();
  const at = (x, y) => P[((y & 255) << 8) | (x & 255)], sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = sm(xf), v = sm(yf); return at(xi, yi) * (1 - u) * (1 - v) + at(xi + 1, yi) * u * (1 - v) + at(xi, yi + 1) * (1 - u) * v + at(xi + 1, yi + 1) * u * v; };
}
const N = vnoise(1234);
function fbm(x, y, o) { let a = 0, f = 1, w = 0.5, t = 0; for (let i = 0; i < (o || 4); i++) { a += N(x * f, y * f) * w; t += w; f *= 2; w *= 0.5; } return a / t; }
export { fbm };

function mk(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); return c; }
function tex(key, w, h, draw, o = {}) {
  if (cache.has(key)) return cache.get(key);
  const t = new T.CanvasTexture(mk(w, h, draw));
  t.colorSpace = o.linear ? T.NoColorSpace : T.SRGBColorSpace;
  t.anisotropy = 4;
  if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(o.repeat[0], o.repeat[1]); }
  if (o.wrapS) t.wrapS = T.RepeatWrapping;
  cache.set(key, t); return t;
}
// 雜訊貼圖（顏色在 a、b 之間），可當 color map 或 bump map
function noiseFill(g, w, h, a, b, sc, oct, seed) {
  const img = g.createImageData(w, h), A = hx(a), B = hx(b), off = (seed || 0) * 13.7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fbm(x / sc + off, y / sc + off, oct); const i = (y * w + x) * 4; img.data[i] = A[0] + (B[0] - A[0]) * v; img.data[i + 1] = A[1] + (B[1] - A[1]) * v; img.data[i + 2] = A[2] + (B[2] - A[2]) * v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
}
const TAU = Math.PI * 2;
function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); }

export const TEX = {
  noise(a, b, sc = 24, oct = 4, seed = 0, size = 256, rep) { return tex(`n${a}${b}${sc}${oct}${seed}${size}${rep}`, size, size, (g, w, h) => noiseFill(g, w, h, a, b, sc, oct, seed), { repeat: rep || [1, 1] }); },
  bump(sc = 12, seed = 0, size = 256, rep) { return tex(`b${sc}${seed}${size}${rep}`, size, size, (g, w, h) => noiseFill(g, w, h, '#000000', '#FFFFFF', sc, 4, seed), { linear: true, repeat: rep || [1, 1] }); },
  // 器皿：外側的花紋帶（v 從碗底到碗口）
  band(base, band, pat, v0 = 0.12, v1 = 0.42) {
    return tex(`band${base}${band}${pat}${v0}${v1}`, 1024, 512, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const y0 = h * v0, y1 = h * v1;
      g.fillStyle = band;
      if (pat === 'wave') { g.fillRect(0, y0 - 10, w, 6); g.fillRect(0, y1 + 4, w, 6); g.strokeStyle = band; g.lineWidth = 3; for (let row = 0; row < 3; row++) for (let i = -1; i < 22; i++) { const cx = i * 48 + (row % 2) * 24, cy = y0 + 14 + row * ((y1 - y0 - 14) / 3); for (let r = 22; r > 4; r -= 7) { g.beginPath(); g.arc(cx, cy + 22, r, Math.PI, TAU); g.stroke(); } } }
      else if (pat === 'dots') { g.fillRect(0, y0, w, 5); g.fillRect(0, y1, w, 5); for (let i = 0; i < 40; i++) { ell(g, i * 26 + 13, (y0 + y1) / 2, 6, 6); g.fill(); } }
      else if (pat === 'stripe') { for (let i = 0; i < 4; i++) g.fillRect(0, y0 + i * ((y1 - y0) / 4), w, (y1 - y0) / 9); }
      else if (pat === 'rabbit') { g.fillRect(0, y0, w, 4); g.fillRect(0, y1, w, 4); for (let i = 0; i < 12; i++) { const cx = i * 86 + 40, cy = (y0 + y1) / 2 + 6; ell(g, cx, cy, 16, 12); g.fill(); ell(g, cx - 6, cy - 18, 4, 11, -0.2); g.fill(); ell(g, cx + 4, cy - 19, 4, 11, 0.2); g.fill(); ell(g, cx + 30, cy + 2, 6, 6); g.fill(); } }
      else if (pat === 'rose') { g.fillRect(0, y0, w, 3); g.fillRect(0, y1, w, 3); g.strokeStyle = band; g.lineWidth = 2.5; for (let i = 0; i < 14; i++) { const cx = i * 74 + 30, cy = (y0 + y1) / 2; for (let r = 4; r < 18; r += 4) { g.beginPath(); g.arc(cx, cy, r, i + r, i + r + 4.2); g.stroke(); } } }
      else if (pat === 'stars') { for (let i = 0; i < 60; i++) { const r = rng(i + 3); const cx = r() * w, cy = y0 + r() * (y1 - y0); star(g, cx, cy, 6 + r() * 5, 2.6, 5); g.fill(); } }
      else if (pat === 'checker') { const s = (y1 - y0) / 3; for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < w / s; xx++) if ((xx + yy) % 2) g.fillRect(xx * s, y0 + yy * s, s, s); }
      else if (pat === 'line') { g.fillRect(0, y0, w, 8); g.fillRect(0, y0 + 16, w, 3); }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.06)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  },
  wood(c = '#B98250', seed = 1) { return tex(`wood${c}${seed}`, 512, 512, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); const r = rng(seed); for (let i = 0; i < 70; i++) { const y = r() * h, a = 0.05 + r() * 0.12; g.strokeStyle = rgba(dk(c, 0.5), a); g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / 70 + i) * 6 + (r() - 0.5) * 3); g.stroke(); } }, { repeat: [1, 1] }); },
  marble(c = '#F3EFEA', v = '#C9C0B8') { return tex(`marble${c}${v}`, 512, 512, (g, w, h) => { noiseFill(g, w, h, c, lt(c, 0.4), 60, 3, 5); g.strokeStyle = rgba(v, 0.45); for (let i = 0; i < 14; i++) { const r = rng(i * 7); g.lineWidth = 0.6 + r() * 2; g.beginPath(); let x = r() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (fbm(x / 40, y / 40) - 0.5) * 30; y += 12; g.lineTo(x, y); } g.stroke(); } }); },
  // 湯：油花
  broth(c, oil = 1) { return tex(`broth${c}${oil}`, 512, 512, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); gr.addColorStop(0, lt(c, 0.08)); gr.addColorStop(1, dk(c, 0.12)); g.fillStyle = gr; g.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 140 * oil; i++) { const x = r() * w, y = r() * h, s = 2 + r() * r() * 22; ell(g, x, y, s, s * (0.7 + r() * 0.3)); g.fillStyle = rgba(lt(c, 0.35), 0.35); g.fill(); g.lineWidth = 1; g.strokeStyle = rgba(dk(c, 0.2), 0.25); g.stroke(); ell(g, x - s * 0.3, y - s * 0.3, s * 0.3, s * 0.2); g.fillStyle = 'rgba(255,255,255,.35)'; g.fill(); } }); },
  // 叉燒切面：粉紅肉、白色油花、焦邊
  chashu() { return tex('chashu', 256, 256, (g, w, h) => { const cx = w / 2, cy = h / 2; ell(g, cx, cy, w / 2, h / 2); g.fillStyle = '#7A3A1E'; g.fill(); ell(g, cx, cy, w * 0.45, h * 0.45); g.fillStyle = '#E8B49A'; g.fill(); g.strokeStyle = '#FFF2E2'; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.lineWidth = 10 - i * 2.5; g.beginPath(); for (let a = 0; a < TAU * 1.6; a += 0.1) { const r = 14 + a * 16 + i * 8; g.lineTo(cx + Math.cos(a + i) * r, cy + Math.sin(a + i) * r * 0.9); } g.stroke(); } const r = rng(3); for (let i = 0; i < 300; i++) { g.fillStyle = rgba('#B8664A', 0.25); g.fillRect(r() * w, r() * h, 2, 2); } ell(g, cx, cy, w * 0.47, h * 0.47); g.lineWidth = 8; g.strokeStyle = 'rgba(140,60,25,.55)'; g.stroke(); }); },
  // 蛋的切面
  yolk(kind = 'jammy') { return tex('yolk' + kind, 256, 256, (g, w, h) => { const cx = w / 2, cy = h / 2; g.fillStyle = kind === 'boiled' ? '#FFF8EC' : '#FFF4E4'; g.fillRect(0, 0, w, h); ell(g, cx, cy, w * 0.5, h * 0.5); g.fillStyle = kind === 'marinated' ? '#E9B47C' : '#FFF6EA'; g.fill(); ell(g, cx, cy, w * 0.43, h * 0.43); g.fillStyle = '#FFF8EE'; g.fill(); const yr = w * 0.27; const gr = g.createRadialGradient(cx, cy, 2, cx, cy, yr); if (kind === 'boiled') { gr.addColorStop(0, '#FFD45A'); gr.addColorStop(1, '#F2B22E'); } else { gr.addColorStop(0, '#FF8A0A'); gr.addColorStop(0.65, '#FF9F1E'); gr.addColorStop(1, '#F7B640'); } ell(g, cx, cy, yr, yr); g.fillStyle = gr; g.fill(); ell(g, cx - yr * 0.3, cy - yr * 0.3, yr * 0.35, yr * 0.2); g.fillStyle = 'rgba(255,255,255,.4)'; g.fill(); }); },
  naruto() { return tex('naruto', 256, 256, (g, w, h) => { const cx = w / 2, cy = h / 2; g.fillStyle = '#FFFDF8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#F06A8C'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); for (let a = 0; a < TAU * 2.2; a += 0.08) { const r = 6 + a * 13; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.stroke(); }); },
  rice(c = '#FFFDF6') { return tex('rice' + c, 512, 512, (g, w, h) => { g.fillStyle = dk(c, 0.04); g.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 1400; i++) { const x = r() * w, y = r() * h, a = r() * Math.PI; ell(g, x, y, 9, 4.2, a); g.fillStyle = lt(c, 0.5); g.fill(); g.lineWidth = 0.8; g.strokeStyle = rgba(dk(c, 0.25), 0.5); g.stroke(); } }, { repeat: [2, 2] }); },
  riceBump() { return tex('riceB', 512, 512, (g, w, h) => { g.fillStyle = '#404040'; g.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 1400; i++) { const x = r() * w, y = r() * h, a = r() * Math.PI; const gr = g.createRadialGradient(x, y, 0, x, y, 9); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#404040'); ell(g, x, y, 9, 4.2, a); g.fillStyle = gr; g.fill(); } }, { linear: true, repeat: [2, 2] }); },
  crust(a, b, seed = 2, sc = 30) { return tex(`crust${a}${b}${seed}${sc}`, 256, 256, (g, w, h) => { noiseFill(g, w, h, a, b, sc, 4, seed); const r = rng(seed); for (let i = 0; i < 90; i++) { ell(g, r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); g.fillStyle = rgba(dk(b, 0.3), 0.35); g.fill(); } }); },
  sponge(c = '#F7D9A0', seed = 3) { return tex(`sponge${c}${seed}`, 256, 256, (g, w, h) => { noiseFill(g, w, h, lt(c, 0.12), dk(c, 0.04), 18, 3, seed); const r = rng(seed); for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, s = 1 + r() * 3.5; ell(g, x, y, s, s * 0.7); g.fillStyle = rgba(dk(c, 0.35), 0.35); g.fill(); ell(g, x + 0.6, y + 0.6, s * 0.6, s * 0.4); g.fillStyle = rgba(lt(c, 0.5), 0.6); g.fill(); } }); },
  // 蛋糕切面：layers 由下往上 [{ c, h, k }]，k：sponge 海綿、cream 奶油、berry 草莓夾層、jam 果醬、choc 巧克力、mousse 慕斯、crust 餅底
  layers(list, key) {
    return tex('lay' + (key || JSON.stringify(list)), 512, 512, (g, w, h) => {
      const tot = list.reduce((a, l) => a + l.h, 0); let y = h;
      list.forEach((l, i) => {
        const lh = l.h / tot * h, y0 = y - lh;
        if (l.k === 'sponge' || l.k === 'choc') { const sp = l.k === 'choc' ? '#5A3324' : l.c; noiseFill2(g, 0, y0, w, lh, lt(sp, 0.12), dk(sp, 0.06), 16, i + 3); const r = rng(i + 9); for (let k = 0; k < lh * 3; k++) { const xx = r() * w, yy = y0 + r() * lh, s = 1 + r() * 3; ell(g, xx, yy, s, s * 0.7); g.fillStyle = rgba(dk(sp, 0.35), 0.4); g.fill(); } }
        else if (l.k === 'berry') { g.fillStyle = l.c || '#FFF9F2'; g.fillRect(0, y0, w, lh); const n = 5; for (let k = 0; k < n; k++) { const cx = (k + 0.5) * w / n, cy = y0 + lh / 2, rr = Math.min(lh * 0.45, w / n * 0.42); g.beginPath(); g.moveTo(cx, cy + rr); g.bezierCurveTo(cx - rr * 1.15, cy + rr * 0.1, cx - rr * 0.8, cy - rr, cx, cy - rr * 0.85); g.bezierCurveTo(cx + rr * 0.8, cy - rr, cx + rr * 1.15, cy + rr * 0.1, cx, cy + rr); g.fillStyle = '#E33A4D'; g.fill(); g.beginPath(); g.moveTo(cx, cy + rr * 0.6); g.bezierCurveTo(cx - rr * 0.6, cy, cx - rr * 0.4, cy - rr * 0.6, cx, cy - rr * 0.5); g.bezierCurveTo(cx + rr * 0.4, cy - rr * 0.6, cx + rr * 0.6, cy, cx, cy + rr * 0.6); g.fillStyle = '#FFC9D0'; g.fill(); } }
        else if (l.k === 'jam') { g.fillStyle = l.c; g.fillRect(0, y0, w, lh); g.fillStyle = rgba(lt(l.c, 0.4), 0.4); for (let k = 0; k < 30; k++) g.fillRect(Math.random() * w, y0 + Math.random() * lh, 4, 2); }
        else if (l.k === 'crust') { noiseFill2(g, 0, y0, w, lh, lt(l.c, 0.1), dk(l.c, 0.15), 8, i); }
        else { const gr = g.createLinearGradient(0, y0, 0, y0 + lh); gr.addColorStop(0, lt(l.c, 0.15)); gr.addColorStop(1, l.c); g.fillStyle = gr; g.fillRect(0, y0, w, lh); if (l.k === 'fruit') { const r = rng(i + 4); for (let k = 0; k < 14; k++) { ell(g, r() * w, y0 + r() * lh, 8 + r() * 10, 5 + r() * 6, r()); g.fillStyle = ['#E33A4D', '#FFB347', '#7DBA3C', '#5B3F8C'][k % 4]; g.fill(); } } }
        y = y0;
      });
    });
  },
  strawberry() { return tex('straw', 256, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#C8102E'); gr.addColorStop(0.75, '#E8324A'); gr.addColorStop(1, '#F7A4AE'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let y = 10; y < h - 20; y += 18) for (let x = (y / 18 % 2) * 9; x < w; x += 18) { ell(g, x, y, 2.4, 3.2); g.fillStyle = '#F7D774'; g.fill(); ell(g, x, y + 2.5, 3.5, 2); g.fillStyle = 'rgba(120,0,20,.35)'; g.fill(); } }); },
  // 鳳梨麵包的格紋酥皮
  grid(c = '#F2C27A') { return tex('grid' + c, 256, 256, (g, w, h) => { noiseFill(g, w, h, lt(c, 0.12), dk(c, 0.12), 20, 3, 7); g.strokeStyle = rgba(dk(c, 0.35), 0.8); g.lineWidth = 3; for (let i = -10; i < 20; i++) { g.beginPath(); g.moveTo(i * 28, 0); g.lineTo(i * 28 + h, h); g.stroke(); g.beginPath(); g.moveTo(i * 28, h); g.lineTo(i * 28 + h, 0); g.stroke(); } const r = rng(3); for (let i = 0; i < 200; i++) { g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(r() * w, r() * h, 2, 2); } }, { repeat: [2, 2] }); },
  waffle(c = '#E3A75A') { return tex('waffle' + c, 256, 256, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); g.strokeStyle = dk(c, 0.3); g.lineWidth = 5; for (let i = -8; i < 16; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + h, h); g.stroke(); g.beginPath(); g.moveTo(i * 32, h); g.lineTo(i * 32 + h, 0); g.stroke(); } }, { repeat: [3, 3] }); },
  crumb(c = '#FBEFD6') { return tex('crumb' + c, 256, 256, (g, w, h) => { noiseFill(g, w, h, lt(c, 0.2), dk(c, 0.05), 10, 3, 5); const r = rng(4); for (let i = 0; i < 300; i++) { ell(g, r() * w, r() * h, 1 + r() * 4, 1 + r() * 2.5, r() * 3); g.fillStyle = rgba(dk(c, 0.2), 0.3); g.fill(); } }); },
  // 液體：由下往上的分層（混合程度 mix），可加黑糖掛壁
  liquid(layers, mixK = 0.15, tiger, cloud, key) {
    return tex('liq' + (key || JSON.stringify([layers, mixK, tiger, cloud])), 64, 512, (g, w, h) => {
      const tot = layers.reduce((a, l) => a + l.h, 0) || 1, avg = layers.reduce((acc, l) => mix(acc, l.c, l.h / tot), layers[0] ? layers[0].c : '#ffffff');
      let y = h;
      const gr = g.createLinearGradient(0, h, 0, 0), stops = [];
      let acc = 0;
      layers.forEach((l, i) => { const a = acc / tot, b = (acc + l.h) / tot, bl = Math.min((b - a) * 0.45, 0.015 + mixK * 0.3), col = mix(l.c, avg, mixK * mixK); stops.push([Math.min(1, a + (i ? bl : 0)), col]); stops.push([Math.max(0, b - (i < layers.length - 1 ? bl : 0)), col]); acc += l.h; });
      stops.sort((p, q) => p[0] - q[0]).forEach((s) => gr.addColorStop(Math.max(0, Math.min(1, s[0])), s[1]));
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      if (cloud) { const r = rng(5); for (let i = 0; i < 30; i++) { ell(g, r() * w, r() * h, 6 + r() * 18, 10 + r() * 40); g.fillStyle = rgba(cloud, 0.18 * (1 - mixK)); g.fill(); } }
      if (tiger) { g.strokeStyle = rgba(tiger, 0.85 * (1 - mixK * 0.7)); g.lineCap = 'round'; for (let i = 0; i < 7; i++) { g.lineWidth = 2 + (i % 3) * 2; const x0 = i * 9 + 3; g.beginPath(); g.moveTo(x0, h * 0.2 + i * 12); g.bezierCurveTo(x0 + 6, h * 0.45, x0 - 6, h * 0.65, x0 + 3, h * 0.95); g.stroke(); } }
    }, { wrapS: true });
  },
  slice(kind = 'lemon') { return tex('slc' + kind, 256, 256, (g, w, h) => { const col = { lemon: ['#FFE36A', '#FFF7C9'], orange: ['#FF9F3D', '#FFD9A0'], lime: ['#8FD45A', '#E5F7C9'], peach: ['#FFB38A', '#FFE2CF'], kiwi: ['#7DBA3C', '#D8F0A8'], grapefruit: ['#FF7A6B', '#FFD0C4'], apple: ['#E84A4A', '#FFF6DC'], tomato: ['#E53A2E', '#FF8A6A'], cucumber: ['#4F8F3A', '#DDF0C8'], radish: ['#F2D6A0', '#FBEFD2'] }[kind] || ['#FFE36A', '#FFF7C9']; const cx = w / 2, cy = h / 2; g.fillStyle = col[0]; g.fillRect(0, 0, w, h); ell(g, cx, cy, w * 0.44, h * 0.44); g.fillStyle = col[1]; g.fill(); if (kind === 'kiwi') { ell(g, cx, cy, 26, 26); g.fillStyle = '#F6F9E0'; g.fill(); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; ell(g, cx + Math.cos(a) * 44, cy + Math.sin(a) * 44, 3, 6, a); g.fillStyle = '#2A2A1A'; g.fill(); } return; } if (kind === 'tomato') { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; ell(g, cx + Math.cos(a) * 40, cy + Math.sin(a) * 40, 30, 20, a); g.fillStyle = '#C42A20'; g.fill(); } return; } if (kind === 'cucumber' || kind === 'radish' || kind === 'apple') return; g.strokeStyle = rgba(col[0], 0.85); g.lineWidth = 4; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * w * 0.42, cy + Math.sin(a) * h * 0.42); g.stroke(); } }); },
  // 掛壁水果片（透明底，給杯壁上的水果片用 alphaTest 裁形）：圓片類有果皮、果瓣；蜜桃是月牙；草莓是縱切的心形
  wallFruit(kind = 'lemon') { return tex('wf' + kind, 256, 256, (g, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.47;
    const W = { lemon: ['#F2C81F', '#FFF3A8', '#FFFBE0'], orange: ['#F28A1E', '#FFC46B', '#FFE7C2'], lime: ['#5FA83A', '#CDEBA0', '#F1FAE0'], grapefruit: ['#F2795E', '#FF9C8A', '#FFE0D8'], kiwi: ['#8A6A3A', '#8DC63F', '#F4F7D6'] }[kind];
    if (W) {
      ell(g, cx, cy, r, r); g.fillStyle = W[0]; g.fill();                       // 果皮
      ell(g, cx, cy, r * 0.9, r * 0.9); g.fillStyle = '#FFFDF2'; g.fill();      // 白色內皮
      if (kind === 'kiwi') { ell(g, cx, cy, r * 0.86, r * 0.86); g.fillStyle = W[1]; g.fill(); ell(g, cx, cy, r * 0.3, r * 0.26); g.fillStyle = W[2]; g.fill(); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; ell(g, cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42, 3, 6.5, a); g.fillStyle = '#1E1A10'; g.fill(); } return; }
      const n = kind === 'grapefruit' ? 12 : 10;
      for (let i = 0; i < n; i++) { const a0 = i / n * TAU + 0.05, a1 = (i + 1) / n * TAU - 0.05; g.beginPath(); g.moveTo(cx + Math.cos((a0 + a1) / 2) * r * 0.1, cy + Math.sin((a0 + a1) / 2) * r * 0.1); g.arc(cx, cy, r * 0.84, a0, a1); g.closePath(); const gr = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 0.84); gr.addColorStop(0, W[2]); gr.addColorStop(1, W[1]); g.fillStyle = gr; g.fill(); }
      const rr = rng(hash(kind)); for (let i = 0; i < 90; i++) { const a = rr() * TAU, d = r * (0.2 + rr() * 0.6); ell(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.2 + rr() * 2.2, 0.8, a); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); }   // 果肉的反光顆粒
      ell(g, cx, cy, r * 0.08, r * 0.08); g.fillStyle = W[2]; g.fill();
      return;
    }
    if (kind === 'peach') {   // 月牙形的蜜桃片：外緣一圈粉紅果皮，往內是杏色果肉
      const ox = cx + r * 0.3, ix = cx + r * 0.95;
      g.beginPath(); g.arc(ox, cy, r * 0.98, Math.PI * 0.58, Math.PI * 1.42); g.arc(ix, cy, r * 0.86, Math.PI * 1.3, Math.PI * 0.7, true); g.closePath();
      const gr = g.createLinearGradient(ox - r * 0.98, 0, ix - r * 0.86, 0); gr.addColorStop(0, '#D93A4E'); gr.addColorStop(0.1, '#F2645A'); gr.addColorStop(0.3, '#FF9A66'); gr.addColorStop(0.7, '#FFC27E'); gr.addColorStop(1, '#FFE0A8'); g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3; g.beginPath(); g.arc(ox, cy, r * 0.8, Math.PI * 0.68, Math.PI * 1.32); g.stroke(); return;
    }
    if (kind === 'strawberry') {   // 縱切草莓：紅色外圈、白色中心放射紋、蒂頭那邊平
      g.beginPath(); g.moveTo(cx, cy + r * 0.95); g.bezierCurveTo(cx - r * 1.05, cy + r * 0.2, cx - r * 0.85, cy - r * 0.9, cx, cy - r * 0.78); g.bezierCurveTo(cx + r * 0.85, cy - r * 0.9, cx + r * 1.05, cy + r * 0.2, cx, cy + r * 0.95); g.closePath(); g.fillStyle = '#E0243E'; g.fill();
      g.save(); g.clip(); const gr = g.createRadialGradient(cx, cy - r * 0.05, r * 0.05, cx, cy, r * 0.8); gr.addColorStop(0, '#FFF2F0'); gr.addColorStop(0.55, '#FF9AA6'); gr.addColorStop(0.85, '#F04A5E'); gr.addColorStop(1, '#E0243E'); ell(g, cx, cy + r * 0.02, r * 0.72, r * 0.78); g.fillStyle = gr; g.fill();
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.28; g.beginPath(); g.moveTo(cx, cy - r * 0.55); g.quadraticCurveTo(cx + Math.cos(a) * r * 0.2, cy, cx + Math.cos(a + Math.PI) * r * 0.05 + (i - 4) * r * 0.08, cy + r * 0.6); g.stroke(); } g.restore(); return;
    }
    ell(g, cx, cy, r, r); g.fillStyle = '#FFE36A'; g.fill();
  }); },
  kimbap() { return tex('kimbap', 256, 256, (g, w, h) => { const cx = w / 2, cy = h / 2; g.fillStyle = '#1C2A1E'; g.fillRect(0, 0, w, h); ell(g, cx, cy, w * 0.46, h * 0.46); g.fillStyle = '#FFFDF4'; g.fill(); const r = rng(2); for (let i = 0; i < 260; i++) { ell(g, cx + (r() - 0.5) * w * 0.86, cy + (r() - 0.5) * h * 0.86, 4, 2, r() * 3); g.fillStyle = 'rgba(210,200,180,.5)'; g.fill(); } [['#F5C33B', -26, -18], ['#E86A2C', 18, -22], ['#3E8E3A', 26, 14], ['#C94A6A', -20, 22], ['#8A5A3A', 0, 0]].forEach((f) => { g.fillStyle = f[0]; g.fillRect(cx + f[1] - 14, cy + f[2] - 9, 28, 18); }); }); },
  daifuku() { return tex('daifuku', 256, 256, (g, w, h) => { const cx = w / 2, cy = h / 2; g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h); ell(g, cx, cy, w * 0.37, h * 0.37); g.fillStyle = '#5B2E35'; g.fill(); ell(g, cx, cy, w * 0.33, h * 0.33); g.fillStyle = '#FFF5EF'; g.fill(); g.beginPath(); g.moveTo(cx, cy + 66); g.bezierCurveTo(cx - 80, cy + 10, cx - 50, cy - 70, cx, cy - 56); g.bezierCurveTo(cx + 50, cy - 70, cx + 80, cy + 10, cx, cy + 66); g.fillStyle = '#E8324A'; g.fill(); g.beginPath(); g.moveTo(cx, cy + 40); g.bezierCurveTo(cx - 40, cy + 6, cx - 26, cy - 40, cx, cy - 32); g.bezierCurveTo(cx + 26, cy - 40, cx + 40, cy + 6, cx, cy + 40); g.fillStyle = '#FFD1D7'; g.fill(); }); },
  speckle(c, d, key) { return tex('spk' + c + d + (key || ''), 256, 256, (g, w, h) => { noiseFill(g, w, h, lt(c, 0.1), dk(c, 0.08), 14, 3, 2); const r = rng(8); for (let i = 0; i < 160; i++) { ell(g, r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 1.5); g.fillStyle = rgba(d, 0.6); g.fill(); } }); },
  powder() { return tex('powder', 256, 256, (g, w, h) => { g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h); const r = rng(6); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(230,225,220,${0.2 + r() * 0.3})`; g.fillRect(r() * w, r() * h, 2, 2); } }); },
  // 液面拉花（預設圖案或玩家畫的 canvas）
  // 斜條紋吸管
  stripe(c) { return tex('strw' + c, 64, 256, (g, w, h) => { g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, h); g.strokeStyle = c; g.lineWidth = 13; for (let y = -w; y < h + w; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + w * 0.7); g.stroke(); } }); },
  // 透明度漸層（alphaMap 用綠色通道）：底部 a0、到高度 k 以上變成 a1
  alphaRamp(a0, a1, k) { return tex('aramp' + a0 + a1 + k, 4, 256, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgb(0,' + Math.round(a0 * 255) + ',0)'); gr.addColorStop(Math.max(0.01, k * 0.6), 'rgb(0,' + Math.round(a0 * 255) + ',0)'); gr.addColorStop(Math.min(0.99, k), 'rgb(0,' + Math.round(a1 * 255) + ',0)'); gr.addColorStop(1, 'rgb(0,' + Math.round(a1 * 255) + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }); },
  latte(pat = 'heart', base = '#B7804E', foam = '#FFF4E4') {
    return tex('latte' + pat + base + foam, 256, 256, (g, w, h) => {
      const cx = w / 2, cy = h / 2; g.fillStyle = base; g.fillRect(0, 0, w, h);
      const gr = g.createRadialGradient(cx, cy, 10, cx, cy, w / 2); gr.addColorStop(0, rgba(lt(base, 0.15), 1)); gr.addColorStop(1, rgba(dk(base, 0.2), 1)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = foam; g.strokeStyle = foam; g.lineCap = 'round';
      LATTE[pat] ? LATTE[pat](g, cx, cy, w) : LATTE.heart(g, cx, cy, w);
    });
  },
  canvas(c, key) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; },
  // 包裝印刷：紙袋、杯膜、貼紙
  print(o) {
    return tex('print' + JSON.stringify(o), 512, 512, (g, w, h) => {
      g.fillStyle = o.bg || '#E9DCC6'; g.fillRect(0, 0, w, h);
      if (o.pat === 'stripes') { g.fillStyle = rgba(o.c2 || '#FFFFFF', 0.85); for (let i = 0; i < 20; i++) g.fillRect(i * 52, 0, 26, h); }
      if (o.pat === 'dots') { g.fillStyle = rgba(o.c2 || '#FFFFFF', 0.7); for (let i = 0; i < 100; i++) { ell(g, (i % 10) * 54 + (Math.floor(i / 10) % 2) * 27 + 10, Math.floor(i / 10) * 54 + 20, 8, 8); g.fill(); } }
      if (o.pat === 'check') { g.fillStyle = rgba(o.c2 || '#FFFFFF', 0.28); for (let i = 0; i < 12; i++) { g.fillRect(0, i * 46, w, 22); g.fillRect(i * 46, 0, 22, h); } }
      if (o.pat === 'wave') { g.strokeStyle = rgba(o.c2 || '#FFFFFF', 0.55); g.lineWidth = 5; for (let row = 0; row < 12; row++) for (let i = -1; i < 13; i++) { g.beginPath(); g.arc(i * 44 + (row % 2) * 22, row * 44 + 22, 20, Math.PI, TAU); g.stroke(); } }
      if (o.pat === 'neon') { g.strokeStyle = o.c2 || '#5CF2FF'; g.lineWidth = 8; g.strokeRect(30, 30, w - 60, h - 60); g.strokeStyle = o.c3 || '#FF4FD8'; g.strokeRect(50, 50, w - 100, h - 100); }
      if (o.pat === 'stars') { g.fillStyle = rgba(o.c2 || '#FFE38A', 0.85); const r = rng(4); for (let i = 0; i < 40; i++) { star(g, r() * w, r() * h, 6 + r() * 10, 3, 5); g.fill(); } }
      if (o.pat === 'rose') { g.strokeStyle = rgba(o.c2 || '#B0304A', 0.5); g.lineWidth = 3; for (let i = 0; i < 16; i++) { const x = (i % 4) * 130 + 60, y = Math.floor(i / 4) * 130 + 60; for (let r = 6; r < 34; r += 7) { g.beginPath(); g.arc(x, y, r, i + r, i + r + 4.4); g.stroke(); } } }
      if (o.img) { try { g.drawImage(o.img, w / 2 - 110, h / 2 - 170, 220, 220); } catch (e) { /* 圖片還沒載好 */ } }
      if (o.mark) { g.fillStyle = o.ink || '#2F2420'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${o.size || 60}px "Zen Old Mincho", "Noto Serif TC", serif`; g.fillText(o.mark, w / 2, h * (o.my || 0.52)); if (o.sub) { g.font = '600 26px sans-serif'; g.fillStyle = rgba(o.ink || '#2F2420', 0.75); g.fillText(o.sub, w / 2, h * (o.my || 0.52) + 58); } }
    });
  },
  // 冰塊、玻璃上的水珠（alpha + bump）
  drops() { return tex('drops', 256, 512, (g, w, h) => { g.fillStyle = '#000000'; g.fillRect(0, 0, w, h); const r = rng(11); for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h, s = 1.5 + r() * r() * 7; const gr = g.createRadialGradient(x - s * 0.3, y - s * 0.3, 0, x, y, s); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, '#202020'); ell(g, x, y, s * 0.8, s); g.fillStyle = gr; g.fill(); } }, { linear: true, repeat: [3, 1] }); },
  star: () => null
};
function noiseFill2(g, x0, y0, w, h, a, b, sc, seed) { if (h <= 0) return; const img = g.getImageData(x0, Math.floor(y0), w, Math.ceil(h)), A = hx(a), B = hx(b); for (let y = 0; y < img.height; y++) for (let x = 0; x < w; x++) { const v = fbm(x / sc + seed * 7, (y + y0) / sc, 3), i = (y * w + x) * 4; img.data[i] = A[0] + (B[0] - A[0]) * v; img.data[i + 1] = A[1] + (B[1] - A[1]) * v; img.data[i + 2] = A[2] + (B[2] - A[2]) * v; img.data[i + 3] = 255; } g.putImageData(img, x0, Math.floor(y0)); }
export function star(g, cx, cy, ro, ri, n) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = -Math.PI / 2 + i * Math.PI / n; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.closePath(); }
export function heartPath(g, cx, cy, s) { g.beginPath(); g.moveTo(cx, cy + s * 0.9); g.bezierCurveTo(cx - s * 1.4, cy - s * 0.1, cx - s * 0.7, cy - s * 1.2, cx, cy - s * 0.45); g.bezierCurveTo(cx + s * 0.7, cy - s * 1.2, cx + s * 1.4, cy - s * 0.1, cx, cy + s * 0.9); g.closePath(); }
// 拉花圖案（畫在 256×256 的奶泡上）
export const LATTE = {
  heart(g, cx, cy) { heartPath(g, cx, cy + 6, 62); g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(160,100,60,.5)'; g.beginPath(); g.moveTo(cx, cy - 40); g.lineTo(cx, cy + 58); g.stroke(); },
  tulip(g, cx, cy) { for (let i = 0; i < 4; i++) { const yy = cy + 40 - i * 26, r = 40 - i * 6; g.beginPath(); g.ellipse(cx, yy, r, r * 0.5, 0, Math.PI, TAU); g.ellipse(cx, yy, r * 0.75, r * 0.32, 0, TAU, Math.PI, true); g.fill(); } g.fillRect(cx - 2, cy - 50, 4, 100); },
  leaf(g, cx, cy) { for (let i = 0; i < 9; i++) { const yy = cy - 64 + i * 15, w2 = 18 + (4 - Math.abs(i - 4)) * 9; g.beginPath(); g.ellipse(cx, yy, w2, 6, 0, 0, Math.PI); g.lineWidth = 6; g.strokeStyle = g.fillStyle; g.stroke(); } g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy - 74); g.lineTo(cx, cy + 74); g.stroke(); },
  swan(g, cx, cy) { g.beginPath(); g.ellipse(cx + 10, cy + 20, 56, 28, -0.2, 0, TAU); g.fill(); g.lineWidth = 12; g.strokeStyle = g.fillStyle; g.beginPath(); g.moveTo(cx - 36, cy + 10); g.bezierCurveTo(cx - 70, cy - 40, cx - 20, cy - 70, cx - 20, cy - 40); g.stroke(); ell(g, cx - 18, cy - 44, 10, 8); g.fill(); },
  bear(g, cx, cy) { ell(g, cx, cy + 6, 48, 44); g.fill(); ell(g, cx - 38, cy - 34, 16, 16); g.fill(); ell(g, cx + 38, cy - 34, 16, 16); g.fill(); g.fillStyle = 'rgba(150,95,55,.85)'; ell(g, cx - 16, cy - 2, 5, 6); g.fill(); ell(g, cx + 16, cy - 2, 5, 6); g.fill(); ell(g, cx, cy + 16, 8, 6); g.fill(); },
  bunny(g, cx, cy) { ell(g, cx, cy + 16, 44, 40); g.fill(); ell(g, cx - 18, cy - 44, 12, 34, -0.15); g.fill(); ell(g, cx + 18, cy - 44, 12, 34, 0.15); g.fill(); g.fillStyle = 'rgba(150,95,55,.85)'; ell(g, cx - 14, cy + 10, 4, 5); g.fill(); ell(g, cx + 14, cy + 10, 4, 5); g.fill(); },
  cat(g, cx, cy) { ell(g, cx, cy + 10, 50, 44); g.fill(); g.beginPath(); g.moveTo(cx - 46, cy - 10); g.lineTo(cx - 36, cy - 62); g.lineTo(cx - 12, cy - 30); g.fill(); g.beginPath(); g.moveTo(cx + 46, cy - 10); g.lineTo(cx + 36, cy - 62); g.lineTo(cx + 12, cy - 30); g.fill(); g.fillStyle = 'rgba(150,95,55,.85)'; ell(g, cx - 16, cy + 4, 5, 6); g.fill(); ell(g, cx + 16, cy + 4, 5, 6); g.fill(); },
  rose(g, cx, cy) { g.lineWidth = 9; g.strokeStyle = g.fillStyle; for (let r = 10; r < 70; r += 12) { g.beginPath(); g.arc(cx, cy, r, r * 0.1, r * 0.1 + 4.6); g.stroke(); } },
  sakura(g, cx, cy) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - Math.PI / 2; g.save(); g.translate(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(0, 30); g.bezierCurveTo(-30, 10, -20, -26, -4, -22); g.lineTo(0, -14); g.lineTo(4, -22); g.bezierCurveTo(20, -26, 30, 10, 0, 30); g.fill(); g.restore(); } },
  snow(g, cx, cy) { g.lineWidth = 7; g.strokeStyle = g.fillStyle; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 70, cy + Math.sin(a) * 70); g.stroke(); g.beginPath(); g.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); g.lineTo(cx + Math.cos(a + 0.5) * 56, cy + Math.sin(a + 0.5) * 56); g.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); g.lineTo(cx + Math.cos(a - 0.5) * 56, cy + Math.sin(a - 0.5) * 56); g.stroke(); } },
  rosetta(g, cx, cy) { for (let i = 0; i < 8; i++) { const yy = cy - 60 + i * 16, w2 = 22 + (4 - Math.abs(i - 4)) * 8; g.beginPath(); g.ellipse(cx, yy, w2, 7, 0, 0, Math.PI); g.lineWidth = 7; g.strokeStyle = g.fillStyle; g.stroke(); } heartPath(g, cx, cy - 72, 12); g.fill(); g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy - 70); g.lineTo(cx, cy + 70); g.stroke(); },
  none() {}
};
TEX.star = star;
