// 去背的計算，和畫面分開才好測。
// 只比相鄰兩點的顏色會從柔和的邊緣一路漏進去，所以先認出四周背景有哪幾種顏色，再從邊緣往內擦。

// 亮度的差別算輕一點：同一面牆的影子只有亮度不同
const Y = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
function toYC({ data }, n) { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], y = Y(r, g, b); o[i * 3] = y * 0.62; o[i * 3 + 1] = (b - y) * 0.9; o[i * 3 + 2] = (r - y) * 1.1; } return o; }
const far = (c, i, p) => { const a = c[i * 3] - p[0], b = c[i * 3 + 1] - p[1], d = c[i * 3 + 2] - p[2]; return Math.sqrt(a * a + b * b + d * d); };

/** 上、左、右三邊出現的顏色，最多八種。底邊不算，寵物常常被切在那裡 */
function backdrop(c, w, h) {
  const l = [], band = Math.max(1, Math.round(Math.min(w, h) * 0.02)); for (let k = 0; k < band; k++) { for (let x = 0; x < w; x += 2) l.push(k * w + x); for (let y = 0; y < h * 0.9; y += 2) l.push(y * w + k, y * w + w - 1 - k); }
  const g = []; for (const i of l) { let best = null, d = 16; for (const p of g) { const e = far(c, i, p); if (e < d) { d = e; best = p; } } if (best) { const n = ++best.n; for (let k = 0; k < 3; k++) best[k] += (c[i * 3 + k] - best[k]) / n; } else { const p = [c[i * 3], c[i * 3 + 1], c[i * 3 + 2]]; p.n = 1; g.push(p); } }
  return g.filter((p) => p.n > l.length * 0.03).sort((a, b) => b.n - a.n).slice(0, 8);
}

/** 回傳遮罩（1＝留下）。tol 6–40：越大擦得越多 */
export function erase(img, tol) {
  const { width: w, height: h } = img, n = w * h, c = toYC(img, n), bg = backdrop(c, w, h), m = new Uint8Array(n).fill(1), q = new Int32Array(n); let a = 0, b = 0; if (!bg.length) return m;
  const near = tol * 0.9, edge = tol * 1.9, step = 2 + tol * 0.12, dist = (i) => { let d = 1e9; for (const p of bg) { const e = far(c, i, p); if (e < d) d = e; } return d; }, add = (i) => { m[i] = 0; q[b++] = i; }, seed = (i) => { if (m[i] && dist(i) < near) add(i); };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); } for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (a < b) { const i = q[a++], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (j < 0 || j >= n || !m[j]) continue; const d = dist(j); if (d < near || (d < edge && far(c, j, [c[i * 3], c[i * 3 + 1], c[i * 3 + 2]]) < step)) add(j); } }
  return tidy(m, w, h);
}

/** 收掉零星的碎塊，邊緣往內收一點，不留一圈背景色 */
function tidy(m, w, h) {
  const n = w * h, id = new Int32Array(n), q = new Int32Array(n), size = [0]; let k = 0;
  for (let s = 0; s < n; s++) { if (!m[s] || id[s]) continue; k++; let a = 0, b = 0; q[b++] = s; id[s] = k; while (a < b) { const i = q[a++], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && m[j] && !id[j]) { id[j] = k; q[b++] = j; } } size[k] = b; }
  const big = size.reduce((x, y) => Math.max(x, y), 0), o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = m[i] && size[id[i]] >= big * 0.12 ? 1 : 0;
  for (let t = 0; t < 2; t++) { const p = o.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!p[i]) continue; let s = 0, all = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const X = x + u, V = y + v; if (X < 0 || V < 0 || X >= w || V >= h) continue; all++; s += p[V * w + X]; } if (s < all * 0.7) o[i] = 0; } }
  return o;
}
