// 對齊吸附（純函式）：邊、中線、等距、格線。回傳要補的位移和提示線，畫線由 overlay 負責。
// 提示線：{ kind:'line', axis:'x'|'y', at, from, to }（axis:'x'＝直線 x=at）
//         { kind:'gap',  axis, spans:[{ from, to, at }] }（同一排裡一樣寬的間隔）
import { inflate, overlaps } from './geom.mjs';

const EPS = 0.05;

// boxes：畫面上不會動的節點（正框）。先排好序，拖曳每一幀只要二分搜尋
export function buildSnap(boxes) {
  const xs = [], ys = [];
  for (const b of boxes) {
    for (const at of [b.x, b.x + b.w / 2, b.x + b.w]) xs.push({ at, lo: b.y, hi: b.y + b.h });
    for (const at of [b.y, b.y + b.h / 2, b.y + b.h]) ys.push({ at, lo: b.x, hi: b.x + b.w });
  }
  const byAt = (a, b) => a.at - b.at;
  return { boxes, xs: xs.sort(byAt), ys: ys.sort(byAt) };
}

function lowerBound(lines, v) {
  let lo = 0, hi = lines.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (lines[m].at < v) lo = m + 1; else hi = m; }
  return lo;
}

// 幾個候選位置裡，離任何一條線最近的位移（超出 tol 就 null）
function bestLine(lines, positions, tol) {
  let best = null;
  for (const p of positions) {
    const i = lowerBound(lines, p);
    for (const l of [lines[i - 1], lines[i]]) if (l && Math.abs(l.at - p) <= tol && (best === null || Math.abs(l.at - p) < Math.abs(best) - 1e-9)) best = l.at - p;
  }
  return best;
}

// 把 x、y 兩軸寫成同一套：lo／hi 是沿著這條軸的起訖
const AXES = {
  x: { lo: (b) => b.x, hi: (b) => b.x + b.w, size: (b) => b.w, side: (b) => b.y, sideEnd: (b) => b.y + b.h },
  y: { lo: (b) => b.y, hi: (b) => b.y + b.h, size: (b) => b.h, side: (b) => b.x, sideEnd: (b) => b.x + b.w }
};

function rowOf(boxes, box, A) {
  return boxes.filter((b) => A.side(b) < A.sideEnd(box) && A.side(box) < A.sideEnd(b)).sort((a, b) => A.lo(a) - A.lo(b));
}
function gapsIn(row, A) {
  const out = [];
  for (let i = 1; i < row.length; i++) { const g = A.lo(row[i]) - A.hi(row[i - 1]); if (g > 1) out.push({ size: g, a: row[i - 1], b: row[i] }); }
  return out;
}

// 等距：夾在兩個中間、或延續同一排已經有的間隔
function bestGap(boxes, box, axis, tol) {
  const A = AXES[axis], row = rowOf(boxes, box, A), size = A.size(box), at = A.lo(box);
  const before = row.filter((b) => A.hi(b) <= at + tol).pop(), after = row.find((b) => A.lo(b) >= at + size - tol);
  const want = [];
  if (before && after && A.lo(after) - A.hi(before) >= size) want.push((A.hi(before) + A.lo(after) - size) / 2);
  for (const g of gapsIn(row, A)) { if (before) want.push(A.hi(before) + g.size); if (after) want.push(A.lo(after) - g.size - size); }
  let best = null;
  for (const w of want) if (Math.abs(w - at) <= tol && (best === null || Math.abs(w - at) < Math.abs(best))) best = w - at;
  return best;
}

const span = (a, b, A) => ({ from: A.hi(a), to: A.lo(b), at: (Math.max(A.side(a), A.side(b)) + Math.min(A.sideEnd(a), A.sideEnd(b))) / 2 });

function gapGuide(boxes, box, axis) {
  const A = AXES[axis], row = [...rowOf(boxes, box, A), box].sort((a, b) => A.lo(a) - A.lo(b)), gaps = gapsIn(row, A);
  const mine = gaps.filter((g) => g.a === box || g.b === box);
  for (const m of mine) {
    const equal = gaps.filter((g) => Math.abs(g.size - m.size) < EPS * 4);
    if (equal.length > 1) return { kind: 'gap', axis, spans: equal.map((g) => span(g.a, g.b, A)) };
  }
  return null;
}

function lineGuides(lines, positions, axis, lo, hi) {
  const out = [];
  for (const p of positions) {
    let from = lo, to = hi, hit = false;
    for (let i = lowerBound(lines, p - EPS); i < lines.length && lines[i].at <= p + EPS; i++) { hit = true; from = Math.min(from, lines[i].lo); to = Math.max(to, lines[i].hi); }
    if (hit) out.push({ kind: 'line', axis, at: p, from, to });
  }
  // 一樣大的框對齊時兩邊和中線會同時吻合，三條都畫太吵：兩邊都有就不畫中線
  return out.length === 3 ? [out[0], out[2]] : out;
}

const thirds = (lo, size) => [lo, lo + size / 2, lo + size];
const toGrid = (v, grid) => Math.round(v / grid) * grid - v;

/** 搬動：box 是跟著游標走的框 → { dx, dy, guides }。
 *  opts：tol 吸附距離（世界座標）、grid 格子大小或 0、lines／gaps 要不要用 */
export function snapMove(snap, box, { tol, grid = 0, lines = true, gaps = true }) {
  const one = (axis, list, at, size) => {
    const line = lines ? bestLine(list, thirds(at, size), tol) : null, gap = gaps ? bestGap(snap.boxes, box, axis, tol) : null;
    if (line !== null && (gap === null || Math.abs(line) <= Math.abs(gap))) return { d: line };
    if (gap !== null) return { d: gap, gap: true };
    return { d: grid ? toGrid(at, grid) : 0 };
  };
  const x = one('x', snap.xs, box.x, box.w), y = one('y', snap.ys, box.y, box.h), end = { ...box, x: box.x + x.d, y: box.y + y.d };
  const guides = lines ? [...lineGuides(snap.xs, thirds(end.x, end.w), 'x', end.y, end.y + end.h), ...lineGuides(snap.ys, thirds(end.y, end.h), 'y', end.x, end.x + end.w)] : [];
  if (gaps) for (const [axis, r] of [['x', x], ['y', y]]) { const g = r.gap && gapGuide(snap.boxes, end, axis); if (g) guides.push(g); }
  return { dx: x.d, dy: y.d, guides };
}

/** 縮放：只吸正在動的那條邊。hx、hy 是手把方向 → { dx, dy, guides(框) }；沒吸到就是 null */
export function snapResize(snap, box, hx, hy, { tol, grid = 0, lines = true }) {
  const one = (dir, list, at, size) => {
    if (!dir) return null;
    const edge = dir > 0 ? at + size : at, line = lines ? bestLine(list, [edge], tol) : null;
    return line !== null ? line : grid ? toGrid(edge, grid) : null;
  };
  return {
    dx: one(hx, snap.xs, box.x, box.w), dy: one(hy, snap.ys, box.y, box.h),
    guides: (end) => (lines ? [
      ...(hx ? lineGuides(snap.xs, [hx > 0 ? end.x + end.w : end.x], 'x', end.y, end.y + end.h) : []),
      ...(hy ? lineGuides(snap.ys, [hy > 0 ? end.y + end.h : end.y], 'y', end.x, end.x + end.w) : [])
    ] : [])
  };
}

// 離拖曳中的東西最近的那些才拿來對齊：全部都比，線會多到到處亂吸
export function nearestBoxes(boxes, focus, max = 160) {
  if (boxes.length <= max) return boxes;
  const cx = focus.x + focus.w / 2, cy = focus.y + focus.h / 2, near = inflate(focus, focus.w, focus.h);
  const score = (b) => (overlaps(b, near) ? -1e9 : 0) + Math.abs(b.x + b.w / 2 - cx) + Math.abs(b.y + b.h / 2 - cy);
  return boxes.map((b) => [score(b), b]).sort((a, b) => a[0] - b[0]).slice(0, max).map((r) => r[1]);
}
