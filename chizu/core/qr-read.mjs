// QR Code：照片 → 內容。全部在這台裝置上算，不連網。一張照片裡有好幾個（電子發票是左右兩個）會一起讀。
//   readQR(ImageData) → [{ text, bytes, version, box:{ x, y, w, h } }]　readQRFile(File|Blob) → 同上，自己試幾種大小
// 做法照 ISO/IEC 18004：二值化 → 找三個定位方塊 → 校正歪斜 → 取樣 → 去遮罩 → 里德—所羅門糾錯 → 拆段落。

// ── 二值化：切成小格，每格用附近的平均當門檻，陰影和反光才不會整片變黑 ──
function binarize({ data, width: w, height: h }) {
  const g = new Uint8Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
  const B = 8, bw = Math.ceil(w / B), bh = Math.ceil(h / B), avg = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    let s = 0, n = 0, lo = 255, hi = 0; for (let j = y * B; j < Math.min(h, y * B + B); j++) for (let i = x * B; i < Math.min(w, x * B + B); i++) { const v = g[j * w + i]; s += v; n++; if (v < lo) lo = v; if (v > hi) hi = v; }
    let a = s / n; if (hi - lo <= 24) { a = lo / 2; if (y && x) { const near = (avg[(y - 1) * bw + x] + 2 * avg[y * bw + x - 1] + avg[(y - 1) * bw + x - 1]) / 4; if (lo < near) a = near; } } avg[y * bw + x] = a;
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const cx = Math.min(Math.max(x, 2), Math.max(2, bw - 3)), cy = Math.min(Math.max(y, 2), Math.max(2, bh - 3)); let s = 0, n = 0; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const v = avg[(cy + j) * bw + cx + i]; if (v !== undefined) { s += v; n++; } } const t = s / n; for (let j = y * B; j < Math.min(h, y * B + B); j++) for (let i = x * B; i < Math.min(w, x * B + B); i++) out[j * w + i] = g[j * w + i] <= t ? 1 : 0; }
  return { w, h, at: (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : out[(y | 0) * w + (x | 0)]) };
}

// ── 定位方塊：1:1:3:1:1 ──
const like = (r) => { const s = r[0] + r[1] + r[2] + r[3] + r[4]; if (s < 7) return 0; const u = s / 7, d = u / 1.7; return Math.abs(r[0] - u) < d && Math.abs(r[1] - u) < d && Math.abs(r[2] - 3 * u) < 3 * d && Math.abs(r[3] - u) < d && Math.abs(r[4] - u) < d ? u : 0; };
// 從中心往一個方向量，確認這條線也是 1:1:3:1:1，回傳修正過的中心和一格多大
function cross(m, x, y, dx, dy, max) {
  const r = [0, 0, 0, 0, 0], run = (sx, sy, idx, step) => { let i = step > 0 ? 1 : 0; for (const [k, want] of idx) while (m.at(sx + dx * i * step, sy + dy * i * step) === want && r[k] <= max) { r[k]++; i++; if (sx + dx * i * step < 0 || sy + dy * i * step < 0 || sx + dx * i * step >= m.w || sy + dy * i * step >= m.h) break; } return i; };
  const back = run(x, y, [[2, 1], [1, 0], [0, 1]], -1), mid = r[2], fore = run(x, y, [[2, 1], [3, 0], [4, 1]], 1), u = like(r); if (!u) return null; const half = r[2] - mid; return { u, off: (half - mid + 1) / 2, back, fore };
}
function finders(m) {
  const found = [], step = Math.max(1, Math.floor(m.h / 500));
  for (let y = 0; y < m.h; y += step) {
    const r = [0, 0, 0, 0, 0]; let k = 0;
    for (let x = 0; x <= m.w; x++) {
      const v = x < m.w ? m.at(x, y) : -1; if (v === (k & 1 ? 0 : 1)) { r[k]++; continue; } if (k === 0 && !r[0]) continue;
      if (k < 4) { r[++k] = v < 0 ? 0 : 1; continue; }
      const u = like(r); if (u) { const cx0 = x - r[4] - r[3] - r[2] / 2, a = cross(m, Math.round(cx0), y, 0, 1, u * 5); if (a) { const cy = y + a.off, b = cross(m, Math.round(cx0), Math.round(cy), 1, 0, u * 5); if (b) { const cx = Math.round(cx0) + b.off, s = (a.u + b.u) / 2, same = found.find((f) => Math.abs(f.x - cx) < s * 2 && Math.abs(f.y - cy) < s * 2); if (same) { same.x = (same.x * same.n + cx) / (same.n + 1); same.y = (same.y * same.n + cy) / (same.n + 1); same.u = (same.u * same.n + s) / (same.n + 1); same.n++; } else found.push({ x: cx, y: cy, u: s, n: 1 }); } } }
      r[0] = r[2]; r[1] = r[3]; r[2] = r[4]; r[3] = v < 0 ? 0 : 1; r[4] = 0; k = 3;
    }
  } return found.filter((f) => f.n > 1 || step > 1).sort((a, b) => b.n - a.n).slice(0, 16);
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// 三個一組：大小差不多、兩邊等長、夾角接近直角的先試
function triples(l) {
  const out = []; for (let i = 0; i < l.length; i++) for (let j = 0; j < l.length; j++) for (let k = j + 1; k < l.length; k++) { if (i === j || i === k) continue; const c = l[i]; let a = l[j], b = l[k]; const u = [a.u, b.u, c.u], big = Math.max(...u), small = Math.min(...u); if (big > small * 1.6) continue; const da = dist(c, a), db = dist(c, b), ratio = Math.max(da, db) / Math.min(da, db), cos = Math.abs(((a.x - c.x) * (b.x - c.x) + (a.y - c.y) * (b.y - c.y)) / (da * db)), m = (big + small) / 2; if (ratio > 1.5 || cos > 0.42 || da < m * 12 || da > m * 180) continue; if ((a.x - c.x) * (b.y - c.y) - (a.y - c.y) * (b.x - c.x) < 0) [a, b] = [b, a]; out.push({ tl: c, tr: a, bl: b, bad: ratio - 1 + cos * 2 + (big / small - 1) }); }
  return out.sort((a, b) => a.bad - b.bad).slice(0, 40);
}

// ── 投影：格子座標 ↔ 照片座標 ──
const square = (x0, y0, x1, y1, x2, y2, x3, y3) => { const dx3 = x0 - x1 + x2 - x3, dy3 = y0 - y1 + y2 - y3; if (!dx3 && !dy3) return [x1 - x0, y1 - y0, 0, x2 - x1, y2 - y1, 0, x0, y0, 1]; const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, d = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / d, h = (dx1 * dy3 - dx3 * dy1) / d; return [x1 - x0 + g * x1, y1 - y0 + g * y1, g, x3 - x0 + h * x3, y3 - y0 + h * y3, h, x0, y0, 1]; };
const adj = ([a, b, c, d, e, f, g, h, i]) => [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
const mul = (p, q) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(q[r * 3] * p[c] + q[r * 3 + 1] * p[3 + c] + q[r * 3 + 2] * p[6 + c]); return o; };
function mapper(from, to) { const M = mul(square(...to), adj(square(...from))); return (x, y) => { const d = M[2] * x + M[5] * y + M[8]; return [(M[0] * x + M[3] * y + M[6]) / d, (M[1] * x + M[4] * y + M[7]) / d]; }; }
// 右下角的小方塊（校正用）。在預估的位置附近找 1:1:1
function align(m, x, y, u) {
  const R = u * 5; let best = null; for (let j = -R; j <= R; j += Math.max(1, u / 3)) for (let i = -R; i <= R; i += Math.max(1, u / 3)) { const cx = x + i, cy = y + j; if (!m.at(cx, cy)) continue; let ok = 0; for (let a = 0; a < 8; a++) { const c = Math.cos((a * Math.PI) / 4), s = Math.sin((a * Math.PI) / 4), k = a & 1 ? Math.SQRT2 : 1; if (!m.at(cx + c * u * k, cy + s * u * k)) ok++; if (m.at(cx + c * u * 2 * k, cy + s * u * 2 * k)) ok++; } const far = Math.hypot(i, j) / u, sc = ok - far * 0.35; if (ok >= 14 && (!best || sc > best.sc)) best = { sc, x: cx, y: cy, n: 1 }; else if (best && ok >= 14 && Math.abs(sc - best.sc) < 0.6 && Math.hypot(cx - best.x, cy - best.y) < u) { best.x = (best.x * best.n + cx) / (best.n + 1); best.y = (best.y * best.n + cy) / (best.n + 1); best.n++; } } return best;
}
function size1(m, a, b) { // 沿著兩個定位方塊的連線量一格多大
  const L = dist(a, b), dx = (b.x - a.x) / L, dy = (b.y - a.y) / L, go = (p, s) => { let want = 1, n = 0, t = 0; for (; t < L; t++) { const v = m.at(p.x + dx * t * s, p.y + dy * t * s); if (v !== want) { if (++n === 3) break; want = v; } } return t; }; const f = (p) => { const x = go(p, 1) + go(p, -1); return x / 7; }; return (f(a) + f(b)) / 2;
}
function sample(m, t) {
  const { tl, tr, bl } = t, u = (size1(m, tl, tr) + size1(m, tl, bl)) / 2 || (tl.u + tr.u + bl.u) / 3, raw = Math.round((dist(tl, tr) + dist(tl, bl)) / 2 / u) + 7, near = [0, 4, -4].map((d) => { let n = raw + d; n = Math.round((n - 1) / 4) * 4 + 1; return n; }), out = [];
  for (const N of new Set(near)) {
    if (N < 21 || N > 177) continue; const ex = tr.x - tl.x + bl.x, ey = tr.y - tl.y + bl.y, k = 1 - 3 / (N - 7), ax = tl.x + (ex - tl.x) * k, ay = tl.y + (ey - tl.y) * k, a = N > 21 ? align(m, ax, ay, dist(tl, tr) / (N - 7)) : null;
    for (const br of [a && [a.x, a.y, N - 6.5], [ex, ey, N - 3.5]].filter(Boolean)) { const f = mapper([3.5, 3.5, N - 3.5, 3.5, br[2], br[2], 3.5, N - 3.5], [tl.x + 0.5, tl.y + 0.5, tr.x + 0.5, tr.y + 0.5, br[0] + 0.5, br[1] + 0.5, bl.x + 0.5, bl.y + 0.5]), g = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [px, py] = f(x + 0.5, y + 0.5); g[y * N + x] = m.at(Math.floor(px), Math.floor(py)); } out.push({ N, g, at: f }); }
  } return out;
}

// ── 規格表 ── 每個區塊的糾錯字數、區塊數（L M Q H，版本 1–40）
const EC = ['7,10,15,20,26,18,20,24,30,18,20,24,26,30,22,24,28,30,28,28,28,28,30,30,26,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30', '10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28', '13,22,18,26,18,24,18,22,20,24,28,26,24,20,30,24,28,28,26,30,28,30,30,30,30,28,30,30,30,30,30,30,30,30,30,30,30,30,30,30', '17,28,22,16,22,28,26,26,24,28,24,28,22,24,24,30,28,28,26,28,30,24,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30,30'].map((s) => s.split(',').map(Number));
const NB = ['1,1,1,1,1,2,2,2,2,4,4,4,4,4,6,6,6,6,7,8,8,9,9,10,12,12,12,13,14,15,16,17,18,19,19,20,21,22,24,25', '1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,35,37,38,40,43,45,47,49', '1,1,2,2,4,4,6,6,8,8,8,10,12,16,12,17,16,18,21,20,23,23,25,27,29,34,34,35,38,40,43,45,48,51,53,56,59,62,65,68', '1,1,2,4,4,4,5,6,8,8,11,11,16,16,18,16,19,21,25,25,25,34,30,32,35,37,40,42,45,48,51,54,57,60,63,66,70,74,77,81'].map((s) => s.split(',').map(Number));
const alignAt = (v) => { if (v === 1) return []; const n = Math.floor(v / 7) + 2, size = v * 4 + 17, step = v === 32 ? 26 : Math.ceil((size - 13) / (n * 2 - 2)) * 2, o = [6]; for (let p = size - 7; o.length < n; p -= step) o.splice(1, 0, p); return o; };
const MASK = [(y, x) => (y + x) % 2, (y) => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2, (y, x) => ((y * x) % 2) + ((y * x) % 3), (y, x) => (((y * x) % 2) + ((y * x) % 3)) % 2, (y, x) => (((y + x) % 2) + ((y * x) % 3)) % 2];
const FORMATS = Array.from({ length: 32 }, (_, d) => { let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); return ((d << 10) | r) ^ 0x5412; }), bits = (n) => { let c = 0; while (n) { n &= n - 1; c++; } return c; };

// ── 里德—所羅門（GF(256)，0x11D）──
const EXP = new Uint8Array(512), LOG = new Uint8Array(256); for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11D : 0); }
const gm = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0), inv = (a) => EXP[255 - LOG[a]], ev = (p, x) => p.reduce((s, c) => gm(s, x) ^ c, 0);
function correct(block, ec) {
  const syn = Array.from({ length: ec }, (_, i) => ev(block, EXP[i])); if (syn.every((s) => !s)) return block;
  let C = [1], B = [1], L = 0, m = 1, b = 1;   // Berlekamp–Massey，係數由低到高
  for (let n = 0; n < ec; n++) { let d = syn[n]; for (let i = 1; i <= L; i++) d ^= gm(C[i] || 0, syn[n - i]); if (!d) { m++; continue; } const T = [...C], k = gm(d, inv(b)); for (let i = 0; i < B.length; i++) C[i + m] = (C[i + m] || 0) ^ gm(k, B[i]); if (2 * L <= n) { L = n + 1 - L; B = T; b = d; m = 1; } else m++; }
  C = Array.from(C, (x) => x || 0); if (L * 2 > ec) return null; const pos = []; for (let i = 0; i < block.length; i++) { const x = EXP[(255 - i) % 255]; if (!C.reduce((s, c, j) => s ^ gm(c, EXP[(LOG[x] * j) % 255]), 0)) pos.push(i); } if (pos.length !== L) return null;
  const om = Array.from({ length: ec }, (_, i) => { let s = 0; for (let j = 0; j <= i; j++) s ^= gm(C[j] || 0, syn[i - j]); return s; }), out = [...block];
  for (const p of pos) { const X = EXP[p], Xi = inv(X); let num = 0, den = 0; om.forEach((c, i) => { num ^= gm(c, EXP[(LOG[Xi] * i) % 255]); }); for (let i = 1; i < C.length; i += 2) den ^= gm(C[i], EXP[(LOG[Xi] * (i - 1)) % 255]); if (!den) return null; out[out.length - 1 - p] ^= gm(X, gm(num, inv(den))); }
  return Array.from({ length: ec }, (_, i) => ev(out, EXP[i])).every((s) => !s) ? out : null;
}

// ── 格子 → 內容 ──
export function decodeGrid(g, N) {
  const v = (N - 17) / 4, at = (y, x) => g[y * N + x], pull = (l) => l.reduce((n, [y, x]) => (n << 1) | at(y, x), 0);
  const f1 = pull([[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]]), f2 = pull([...Array.from({ length: 7 }, (_, i) => [N - 1 - i, 8]), ...Array.from({ length: 8 }, (_, i) => [8, N - 8 + i])]);
  let best = [9, 0]; FORMATS.forEach((c, d) => { const e = Math.min(bits(c ^ f1), bits(c ^ f2)); if (e < best[0]) best = [e, d]; }); if (best[0] > 3) return null; const lv = [1, 0, 3, 2][best[1] >> 3], mask = MASK[best[1] & 7];
  const fn = new Uint8Array(N * N), box = (y, x, h, w) => { for (let j = Math.max(0, y); j < Math.min(N, y + h); j++) for (let i = Math.max(0, x); i < Math.min(N, x + w); i++) fn[j * N + i] = 1; }; box(0, 0, 9, 9); box(0, N - 8, 9, 8); box(N - 8, 0, 8, 9); box(6, 0, 1, N); box(0, 6, N, 1); const A = alignAt(v); for (const y of A) for (const x of A) if (!((y === 6 && x === 6) || (y === 6 && x === N - 7) || (y === N - 7 && x === 6))) box(y - 2, x - 2, 5, 5); if (v >= 7) { box(0, N - 11, 6, 3); box(N - 11, 0, 3, 6); }
  const words = []; let cur = 0, n = 0, up = true; for (let c = N - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < N; i++) { const y = up ? N - 1 - i : i; for (let k = 0; k < 2; k++) { const x = c - k; if (fn[y * N + x]) continue; cur = (cur << 1) | (at(y, x) ^ (mask(y, x) ? 0 : 1)); if (++n === 8) { words.push(cur & 255); cur = 0; n = 0; } } } up = !up; }
  const ec = EC[lv][v - 1], nb = NB[lv][v - 1], total = words.length, short = nb - (total % nb), len = Math.floor(total / nb), blocks = Array.from({ length: nb }, () => []); let p = 0; for (let i = 0; i <= len - ec; i++) for (let b = 0; b < nb; b++) if (i < len - ec || b >= short) blocks[b].push(words[p++]); for (let i = 0; i < ec; i++) for (let b = 0; b < nb; b++) blocks[b].push(words[p++]);
  const bytes = []; for (const b of blocks) { const o = correct(b, ec); if (!o) return null; bytes.push(...o.slice(0, o.length - ec)); } return segments(bytes, v);
}
const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
function segments(d, v) {
  let i = 0; const left = () => d.length * 8 - i, take = (n) => { let r = 0; for (let k = 0; k < n; k++, i++) r = r * 2 + ((d[i >> 3] >> (7 - (i & 7))) & 1); return r; }, wide = v < 10 ? 0 : v < 27 ? 1 : 2, all = []; let text = '', run = [], eci = null;
  const flush = () => { if (run.length) { text += words(run, eci); run = []; } };
  while (left() >= 4) {
    const mode = take(4); if (!mode) break;
    if (mode === 7) { flush(); let n = take(8); if ((n & 0xC0) === 0x80) n = ((n & 0x3F) << 8) | take(8); else if ((n & 0xE0) === 0xC0) n = ((n & 0x1F) << 16) | take(16); eci = n; continue; }
    if (mode === 3) { take(16); continue; } if (mode === 5) continue; if (mode === 9) { take(8); continue; }
    const n = take({ 1: [10, 12, 14], 2: [9, 11, 13], 4: [8, 16, 16], 8: [8, 10, 12] }[mode]?.[wide] ?? 0); if (!n) return null;
    if (mode === 4) { if (left() < n * 8) return null; for (let k = 0; k < n; k++) { const b = take(8); run.push(b); all.push(b); } continue; } flush(); let s = '';
    if (mode === 1) { for (let k = n; k > 0; k -= 3) s += String(take(k >= 3 ? 10 : k === 2 ? 7 : 4)).padStart(Math.min(3, k), '0'); } else if (mode === 2) { for (let k = n; k > 0; k -= 2) { if (k > 1) { const x = take(11); s += ALNUM[Math.floor(x / 45)] + ALNUM[x % 45]; } else s += ALNUM[take(6)]; } } else if (mode === 8) { const b = []; for (let k = 0; k < n; k++) { let x = take(13); x = (Math.floor(x / 0xC0) << 8) | x % 0xC0; x += x < 0x1F00 ? 0x8140 : 0xC140; b.push(x >> 8, x & 255); } s = say(b, 'shift_jis'); } else return null; text += s; for (const c of s) all.push(c.charCodeAt(0) & 255);
  } flush(); return { text, bytes: Uint8Array.from(all) };
}
const say = (b, enc) => { try { return new TextDecoder(enc, { fatal: true }).decode(Uint8Array.from(b)); } catch { return null; } };
// 沒標明編碼：先當 UTF-8，不行再當大五碼（舊的電子發票），再不行當日文
const words = (b, eci) => (eci === 26 ? say(b, 'utf-8') : eci === 20 ? say(b, 'shift_jis') : eci === 28 ? say(b, 'big5') : null) ?? say(b, 'utf-8') ?? say(b, 'big5') ?? say(b, 'shift_jis') ?? String.fromCharCode(...b);

export function readQR(image) {
  const m = binarize(image), F = finders(m), out = [], used = new Set();
  for (const t of triples(F)) {
    if (used.has(t.tl) || used.has(t.tr) || used.has(t.bl)) continue; let hit = null;
    for (const s of sample(m, t)) { let r = decodeGrid(s.g, s.N); if (!r) { const f = new Uint8Array(s.g.length); for (let y = 0; y < s.N; y++) for (let x = 0; x < s.N; x++) f[x * s.N + y] = s.g[y * s.N + x]; r = decodeGrid(f, s.N); } if (r) { const c = [s.at(0, 0), s.at(s.N, 0), s.at(s.N, s.N), s.at(0, s.N)], X = c.map((p) => p[0]), Y = c.map((p) => p[1]); hit = { ...r, version: (s.N - 17) / 4, box: { x: Math.min(...X), y: Math.min(...Y), w: Math.max(...X) - Math.min(...X), h: Math.max(...Y) - Math.min(...Y) } }; break; } }
    if (hit) { out.push(hit); used.add(t.tl); used.add(t.tr); used.add(t.bl); }
  } return out.sort((a, b) => a.box.x - b.box.x);
}
/** 照片可能很大也可能很小，換幾種大小試；讀到最多個的那次為準 */
export async function readQRFile(file, { want = 2 } = {}) {
  const img = await createImageBitmap(file), big = Math.max(img.width, img.height); let best = [];
  for (const k of [1400, 900, 2200, 600]) { const s = Math.min(k > big ? 2 : 1, k / big); if (s === 2 && big * 2 > k * 1.5) continue; const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); const r = readQR(x.getImageData(0, 0, c.width, c.height)); if (r.length > best.length) best = r; if (best.length >= want) break; await new Promise((ok) => setTimeout(ok)); }
  img.close?.(); return best;
}
