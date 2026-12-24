// 填色：從點下去的地方往外流，碰到線就停；線有一點小缺口也不會漏出去。
// 算出來的是「輪廓」，不是一塊像素：對方照著輪廓塗，兩台裝置的線條畫得有一點點不同也不會變成兩種結果。
import { packRings } from './pack.mjs';

const LIMIT = 21000;   // 一筆最多這麼長的字（一列最多 24 KB）
/** img：{ data, width, height }（紙加上看得到的圖層）；(sx, sy) 點下去的像素；k：一個像素是幾個單位。回傳輪廓（單位座標）或 null */
export function flood(img, sx, sy, { k = 2, tol = 34, x0 = 0, y0 = 0 } = {}) {
  const { data: d, width: w, height: h } = img, n = w * h; sx = Math.max(0, Math.min(w - 1, sx | 0)); sy = Math.max(0, Math.min(h - 1, sy | 0));
  const at = (sy * w + sx) * 4, R = d[at], G = d[at + 1], B = d[at + 2], wall = new Uint8Array(n), hard = new Uint8Array(n);   // hard：真的是另一個顏色；介於中間的是線的毛邊，最後一格可以蓋過去
  for (let i = 0, j = 0; i < n; i++, j += 4) { const e = Math.max(Math.abs(d[j] - R), Math.abs(d[j + 1] - G), Math.abs(d[j + 2] - B)); if (e > tol) { wall[i] = 1; if (e > tol * 2.6) hard[i] = 1; } }
  const seed = sy * w + sx;
  for (const gap of [3, 2, 1, 0]) {   // 先把線加粗去堵缺口；點的地方太窄就少堵一點
    const thick = gap ? grow(wall, w, h, gap) : wall; if (thick[seed]) continue;
    const got = spill(thick, w, h, seed); if (gap && got.n < 40) continue;
    let r = got.map; for (let i = 0; i < gap; i++) r = creep(r, wall, w, h);   // 長回線的邊邊
    return trace(close(creep(r, hard, w, h), w, h), w, h, k, x0, y0);
  }
  return null;
}
function grow(a, w, h, r) {   // 每個像素往外長 r 格（先橫後直）
  const b = new Uint8Array(a.length), c = new Uint8Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) if (a[i]) for (let e = Math.max(0, x - r); e <= Math.min(w - 1, x + r); e++) b[y * w + e] = 1;
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) if (b[i]) for (let e = Math.max(0, y - r); e <= Math.min(h - 1, y + r); e++) c[e * w + x] = 1;
  return c;
}
const flip = (a) => { const b = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) b[i] = a[i] ? 0 : 1; return b; };
const close = (a, w, h) => flip(grow(flip(grow(a, w, h, 1)), w, h, 1));   // 蠟筆那種小白點也一起填掉
function creep(a, wall, w, h) { const b = a.slice(); for (let i = 0; i < a.length; i++) { if (!a[i]) continue; const x = i % w; if (x && !wall[i - 1]) b[i - 1] = 1; if (x < w - 1 && !wall[i + 1]) b[i + 1] = 1; if (i >= w && !wall[i - w]) b[i - w] = 1; if (i < a.length - w && !wall[i + w]) b[i + w] = 1; } return b; }
function spill(wall, w, h, seed) {
  const map = new Uint8Array(wall.length), todo = [seed]; let n = 0;
  while (todo.length) {
    let i = todo.pop(); if (map[i] || wall[i]) continue; const y = Math.floor(i / w), a = y * w, z = a + w - 1; let l = i, r = i;
    while (l > a && !wall[l - 1] && !map[l - 1]) l--; while (r < z && !wall[r + 1] && !map[r + 1]) r++;
    let up = false, dn = false;
    for (i = l; i <= r; i++) { map[i] = 1; n++; if (y > 0) { const o = !wall[i - w] && !map[i - w]; if (o && !up) todo.push(i - w); up = o; } if (y < h - 1) { const o = !wall[i + w] && !map[i + w]; if (o && !dn) todo.push(i + w); dn = o; } }
  }
  return { map, n };
}
/** 沿著像素的邊走一圈一圈，再把鋸齒拉直 */
function trace(a, w, h, k, x0, y0) {
  const W = w + 1, dirs = new Uint8Array(W * (h + 1)), DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], loops = [];
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) if (a[i]) {   // 裡面永遠在右手邊
    if (!y || !a[i - w]) dirs[y * W + x] |= 1; if (x === w - 1 || !a[i + 1]) dirs[y * W + x + 1] |= 2;
    if (y === h - 1 || !a[i + w]) dirs[(y + 1) * W + x + 1] |= 4; if (!x || !a[i - 1]) dirs[(y + 1) * W + x] |= 8;
  }
  for (let v = 0; v < dirs.length; v++) while (dirs[v]) {
    const loop = []; let x = v % W, y = Math.floor(v / W), dir = [0, 1, 2, 3].find((q) => dirs[v] & (1 << q)), u = v;
    for (;;) { dirs[u] &= ~(1 << dir); loop.push([x, y]); x += DX[dir]; y += DY[dir]; u = y * W + x; const next = [(dir + 1) % 4, dir, (dir + 3) % 4].find((q) => dirs[u] & (1 << q)); if (next == null) break; dir = next; }
    if (Math.abs(area(loop)) >= 5) loops.push(loop);
  }
  if (!loops.length) return null;
  for (let e = .8; ; e *= 1.6) { const rings = loops.map((l) => thin(l, e)).filter((l) => l.length > 2).map((l) => l.map(([x, y]) => [x * k + x0, y * k + y0])), p = packRings(rings); if (p.length <= LIMIT) return rings.length ? { p, rings } : null; if (e > 40) return null; }
}
const area = (l) => { let s = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return s / 2; };
function thin(loop, e) {   // 拿掉不影響形狀的點（Douglas–Peucker）；從離起點最遠的地方分成兩半
  const n = loop.length; if (n < 4) return loop; let far = 0, best = -1; for (let i = 0; i < n; i++) { const q = (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2; if (q > best) { best = q; far = i; } }
  const keep = new Uint8Array(n + 1), pts = [...loop, loop[0]]; keep[0] = keep[far] = keep[n] = 1; const todo = [[0, far], [far, n]];
  while (todo.length) { const [a, b] = todo.pop(); if (b - a < 2) continue; const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1; let m = -1, md = e; for (let i = a + 1; i < b; i++) { const q = L > 1e-9 && (dx || dy) ? Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / L : Math.hypot(pts[i][0] - ax, pts[i][1] - ay); if (q > md) { md = q; m = i; } } if (m > 0) { keep[m] = 1; todo.push([a, m], [m, b]); } }
  return pts.filter((_, i) => keep[i] && i < n);
}
