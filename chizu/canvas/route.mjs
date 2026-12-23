// 轉折連線的走線（純函式）：只走水平與垂直，避開兩端節點和路上的其他節點。
// 大多數連線用一個 Z 或 L 就能到，先試最簡單的；被擋住才用 A* 在「各節點邊緣外側」織成的小格網上找路。
import { inBox } from './geom.mjs';

const BEND = 46;                 // 多轉一個彎相當於多走這麼長，才不會為了省幾像素繞來繞去
const MAX_OBSTACLES = 14;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const grow = (b, m) => ({ l: b.x - m, t: b.y - m, r: b.x + b.w + m, b: b.y + b.h + m });
const inside = (p, o) => p.x > o.l && p.x < o.r && p.y > o.t && p.y < o.b;

function hits(p, q, o) {
  return Math.min(p.x, q.x) < o.r && Math.max(p.x, q.x) > o.l && Math.min(p.y, q.y) < o.b && Math.max(p.y, q.y) > o.t;
}
const clear = (pts, walls) => { for (let i = 1; i < pts.length; i++) for (const o of walls) if (hits(pts[i - 1], pts[i], o)) return false; return true; };

// 併掉同方向的連續線段和重複的點
export function straighten(pts) {
  const out = [];
  for (const p of pts) {
    const a = out[out.length - 1], b = out[out.length - 2];
    if (a && Math.abs(a.x - p.x) < 0.01 && Math.abs(a.y - p.y) < 0.01) continue;
    if (a && b && ((Math.abs(a.x - b.x) < 0.01 && Math.abs(a.x - p.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(a.y - p.y) < 0.01))) out.pop();
    out.push({ x: p.x, y: p.y });
  }
  return out;
}

// 往回走（180 度回頭）看起來像線打結
const doublesBack = (pts) => {
  for (let i = 2; i < pts.length; i++) {
    const a = pts[i - 2], b = pts[i - 1], c = pts[i];
    if ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < -0.01) return true;
  }
  return false;
};

/** a、b＝{ x, y, nx, ny }：接點與離開節點的方向（四個正方向之一）
 *  ownA／ownB：兩端節點的正框（自由端點給 null）；others：可能擋路的其他節點正框
 *  stub：離開節點先直走多遠再轉彎；margin：離障礙物多遠 → 回傳折點（含頭尾） */
export function routeElbow(a, b, { ownA = null, ownB = null, others = [], stub = 24, margin = 16 } = {}) {
  const along = (b.x - a.x) * a.nx + (b.y - a.y) * a.ny, facing = a.nx === -b.nx && a.ny === -b.ny && along > 0;
  const s = facing ? Math.min(stub, along / 2) : stub, m = Math.min(margin, Math.max(2, s - 1));
  const p = { x: a.x + a.nx * s, y: a.y + a.ny * s }, q = { x: b.x + b.nx * s, y: b.y + b.ny * s };
  const own = [ownA && !inBox(b, ownA) && ownA, ownB && !inBox(a, ownB) && ownB].filter(Boolean);
  const walls = [...own.map((o) => wallFor(o, m, p, q)), ...nearest(others, a, b).map((o) => wallFor(o, m, p, q))].filter(Boolean);
  const simple = simpleRoute(a, b, p, q, facing, walls);
  if (simple) return simple;
  const found = search(p, q, a, b, walls, m) || search(p, q, a, b, own.map((o) => wallFor(o, m, p, q)).filter(Boolean), m);
  if (found) return straighten([a, ...found, b]);
  // 兩端疊在一起、完全沒有空隙：照方向硬連，至少線還在
  return straighten([a, p, a.nx ? { x: p.x, y: q.y } : { x: q.x, y: p.y }, q, b]);
}

// 起訖點本來就貼著障礙物時，縮小那個障礙物的外圍，不然一出門就算撞牆
function wallFor(box, m, p, q) {
  for (const k of [m - 0.5, 1]) { const w = grow(box, k); if (!inside(p, w) && !inside(q, w)) return w; }
  return null;
}
function nearest(others, a, b) {
  if (others.length <= MAX_OBSTACLES) return others;
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  return others.map((o) => [Math.abs(o.x + o.w / 2 - cx) + Math.abs(o.y + o.h / 2 - cy), o]).sort((u, v) => u[0] - v[0]).slice(0, MAX_OBSTACLES).map((r) => r[1]);
}

function simpleRoute(a, b, p, q, facing, walls) {
  const tries = [];
  if (facing) {
    if (a.nx) { const x = (p.x + q.x) / 2; tries.push([a, { x, y: a.y }, { x, y: b.y }, b]); } else { const y = (p.y + q.y) / 2; tries.push([a, { x: a.x, y }, { x: b.x, y }, b]); }
  } else if (a.nx ? b.ny : b.nx) tries.push([a, p, a.nx ? { x: q.x, y: p.y } : { x: p.x, y: q.y }, q, b]);
  // 同方向出去（U 形）
  else if (a.nx === b.nx && a.ny === b.ny) { const x = a.nx > 0 ? Math.max(p.x, q.x) : Math.min(p.x, q.x), y = a.ny > 0 ? Math.max(p.y, q.y) : Math.min(p.y, q.y); tries.push(a.nx ? [a, { x, y: a.y }, { x, y: b.y }, b] : [a, { x: a.x, y }, { x: b.x, y }, b]); }
  for (const t of tries) { const pts = straighten(t); if (!doublesBack(pts) && clear(pts.length > 2 ? trimEnds(pts, a, b, p, q) : pts, walls)) return pts; }
  return null;
}
// 頭尾那一小段一定貼著自己的節點，檢查碰撞時從 stub 之後算起
function trimEnds(pts, a, b, p, q) {
  const out = pts.slice();
  const cut = (i, k, s) => { const e = pts[i], n = pts[k]; if (Math.hypot(n.x - e.x, n.y - e.y) > Math.hypot(s.x - e.x, s.y - e.y)) out[i] = s; else out[i] = n; };
  cut(0, 1, p); cut(pts.length - 1, pts.length - 2, q);
  return out;
}

const uniq = (list) => { const s = list.sort((x, y) => x - y), out = []; for (const v of s) if (!out.length || v - out[out.length - 1] > 0.01) out.push(v); return out; };
const at = (list, v) => { let best = 0; for (let i = 1; i < list.length; i++) if (Math.abs(list[i] - v) < Math.abs(list[best] - v)) best = i; return best; };

function search(p, q, a, b, walls, m) {
  const midX = (p.x + q.x) / 2, midY = (p.y + q.y) / 2, gap = 0.5;
  const xs = uniq([p.x, q.x, midX, ...walls.flatMap((o) => [o.l - gap, o.r + gap])]), ys = uniq([p.y, q.y, midY, ...walls.flatMap((o) => [o.t - gap, o.b + gap])]);
  const nx = xs.length, ny = ys.length, hWall = new Uint8Array(nx * ny), vWall = new Uint8Array(nx * ny);
  for (const o of walls) {
    for (let j = 0; j < ny; j++) if (ys[j] > o.t && ys[j] < o.b) for (let i = 0; i < nx - 1; i++) if (xs[i] < o.r && xs[i + 1] > o.l) hWall[j * nx + i] = 1;
    for (let i = 0; i < nx; i++) if (xs[i] > o.l && xs[i] < o.r) for (let j = 0; j < ny - 1; j++) if (ys[j] < o.b && ys[j + 1] > o.t) vWall[j * nx + i] = 1;
  }
  const cost = new Float64Array(nx * ny * 4).fill(Infinity), from = new Int32Array(nx * ny * 4).fill(-1), heap = new Heap();
  const goalI = at(xs, q.x), goalJ = at(ys, q.y), d0 = DIRS.findIndex(([x, y]) => x === a.nx && y === a.ny), back = DIRS.findIndex(([x, y]) => x === b.nx && y === b.ny);
  const start = (at(ys, p.y) * nx + at(xs, p.x)) * 4 + d0, guess = (i, j) => Math.abs(xs[i] - q.x) + Math.abs(ys[j] - q.y);
  const midI = at(xs, midX), midJ = at(ys, midY);
  cost[start] = 0; heap.push(guess(at(xs, p.x), at(ys, p.y)), start);
  let end = -1, best = Infinity;
  while (heap.size) {
    const [f, s] = heap.pop();
    if (f >= best) break;
    const d = s & 3, cell = s >> 2, i = cell % nx, j = (cell - i) / nx, g = cost[s];
    if (i === goalI && j === goalJ && d !== back) { const total = g + (d === (back + 2) % 4 ? 0 : BEND); if (total < best) { best = total; end = s; } continue; }
    for (let k = 0; k < 4; k++) {
      if (k === (d + 2) % 4) continue;
      const ni = i + DIRS[k][0], nj = j + DIRS[k][1];
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      if (k === 0 ? hWall[cell] : k === 2 ? hWall[cell - 1] : k === 1 ? vWall[cell] : vWall[cell - nx]) continue;
      const len = Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]);
      // 一樣長時偏好走在正中間那條，Z 形的轉折才會居中
      const c = g + len * ((k & 1 ? i === midI : j === midJ) ? 1 : 1.02) + (k === d ? 0 : BEND), n = (nj * nx + ni) * 4 + k;
      if (c < cost[n] - 1e-6) { cost[n] = c; from[n] = s; heap.push(c + guess(ni, nj), n); }
    }
  }
  if (end < 0) return null;
  const pts = [];
  for (let s = end; s >= 0; s = from[s]) { const cell = s >> 2, i = cell % nx; pts.push({ x: xs[i], y: ys[(cell - i) / nx] }); }
  return pts.reverse();
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const { k, v } = this;
    let i = k.length;
    k.push(key); v.push(val);
    while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const { k, v } = this, top = [k[0], v[0]], key = k.pop(), val = v.pop(), n = k.length;
    let i = 0;
    while (n) {
      let c = i * 2 + 1;
      if (c >= n) break;
      if (c + 1 < n && k[c + 1] < k[c]) c++;
      if (k[c] >= key) break;
      k[i] = k[c]; v[i] = v[c]; i = c;
    }
    if (n) { k[i] = key; v[i] = val; }
    return top;
  }
}
