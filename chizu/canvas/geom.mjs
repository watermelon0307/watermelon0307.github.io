// 幾何小工具（純函式）。座標都是世界座標、y 軸朝下，角度是順時針的度數。
// 「框」＝ { x, y, w, h, rot? }：x、y 是還沒旋轉時的左上角，rot 繞框的中心轉。

export const DEG = Math.PI / 180;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// 存檔只留兩位小數：拖曳後的 123.00000000000001 會讓檔案變大、比對變難。後面的 || 0 把 -0 變成 0。
export const round2 = (v) => Math.round(v * 100) / 100 || 0;

export function normDeg(deg) {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d || 0;
}

export function rotatePoint(p, c, deg) {
  if (!deg) return { x: p.x, y: p.y };
  const s = Math.sin(deg * DEG), k = Math.cos(deg * DEG), dx = p.x - c.x, dy = p.y - c.y;
  return { x: c.x + dx * k - dy * s, y: c.y + dx * s + dy * k };
}

export const centerOf = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

// 四個角：左上、右上、右下、左下（跟著旋轉）
export function corners(b) {
  const pts = [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
  if (!b.rot) return pts;
  const c = centerOf(b);
  return pts.map((p) => rotatePoint(p, c, b.rot));
}

// 旋轉後剛好包住的正框
export function aabb(b) {
  if (!b.rot) return { x: b.x, y: b.y, w: b.w, h: b.h };
  const s = Math.abs(Math.sin(b.rot * DEG)), k = Math.abs(Math.cos(b.rot * DEG));
  const w = b.w * k + b.h * s, h = b.w * s + b.h * k;
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - h / 2, w, h };
}

export function unionBoxes(boxes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const raw of boxes) {
    const b = raw.rot ? aabb(raw) : raw;
    if (b.x < x0) x0 = b.x;
    if (b.y < y0) y0 = b.y;
    if (b.x + b.w > x1) x1 = b.x + b.w;
    if (b.y + b.h > y1) y1 = b.y + b.h;
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function pointsBox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export const inflate = (b, n, m = n) => ({ x: b.x - n, y: b.y - m, w: b.w + n * 2, h: b.h + m * 2 });
export const overlaps = (a, b) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
export const containsBox = (outer, b) => b.x >= outer.x && b.y >= outer.y && b.x + b.w <= outer.x + outer.w && b.y + b.h <= outer.y + outer.h;
export const inBox = (p, b, pad = 0) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;
// 由任兩個對角點組成的框（框選、畫形狀時往哪個方向拉都行）
export const boxFrom = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

// 世界座標 ↔ 框自己的座標（左上角是 0,0，不受旋轉影響）
export function toLocal(b, p) {
  const q = b.rot ? rotatePoint(p, centerOf(b), -b.rot) : p;
  return { x: q.x - b.x, y: q.y - b.y };
}
export function fromLocal(b, p) {
  const q = { x: b.x + p.x, y: b.y + p.y };
  return b.rot ? rotatePoint(q, centerOf(b), b.rot) : q;
}
export function inRotBox(p, b, pad = 0) {
  const l = toLocal(b, p);
  return l.x >= -pad && l.y >= -pad && l.x <= b.w + pad && l.y <= b.h + pad;
}

function separated(polyA, polyB) {
  for (let i = 0; i < polyA.length; i++) {
    const a = polyA[i], b = polyA[(i + 1) % polyA.length], nx = a.y - b.y, ny = b.x - a.x;
    if (!nx && !ny) continue;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const p of polyA) { const d = p.x * nx + p.y * ny; if (d < a0) a0 = d; if (d > a1) a1 = d; }
    for (const p of polyB) { const d = p.x * nx + p.y * ny; if (d < b0) b0 = d; if (d > b1) b1 = d; }
    if (a1 < b0 || b1 < a0) return true;
  }
  return false;
}
// 兩個凸多邊形有沒有碰到（旋轉過的節點和框選範圍要用這個，拿正框比會誤選）
export const convexOverlap = (polyA, polyB) => !separated(polyA, polyB) && !separated(polyB, polyA);

export function nearestOnSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1) : 0;
  const x = a.x + dx * t, y = a.y + dy * t;
  return { x, y, t, d: Math.hypot(p.x - x, p.y - y) };
}

// 兩線段的交點（沒有就 null）；t、u 是各自的位置 0–1
export function segmentCross(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + rx * t, y: a.y + ry * t, t, u } : null;
}

export function polylineDist(p, pts) {
  if (pts.length === 1) return dist(p, pts[0]);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) { const d = nearestOnSegment(p, pts[i - 1], pts[i]).d; if (d < best) best = d; }
  return best;
}

export function polylineLength(pts) {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) sum += dist(pts[i - 1], pts[i]);
  return sum;
}

// 折線上 0–1 的位置（依實際長度），連同那裡的方向角（弧度）
export function polylineAt(pts, t) {
  let left = polylineLength(pts) * clamp(t, 0, 1);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = dist(a, b);
    if (left <= d || i === pts.length - 1) {
      const k = d ? Math.min(1, left / d) : 0;
      return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    left -= d;
  }
  return { x: pts[0].x, y: pts[0].y, angle: 0 };
}

export function polylineHitsBox(pts, box) {
  const poly = corners(box);
  for (let i = 0; i < pts.length; i++) {
    if (inRotBox(pts[i], box)) return true;
    if (i) for (let k = 0; k < 4; k++) if (segmentCross(pts[i - 1], pts[i], poly[k], poly[(k + 1) % 4])) return true;
  }
  return false;
}

export function inPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function polygonArea(poly) {
  let sum = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) sum += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y);
  return Math.abs(sum) / 2;
}

export function cubicAt(a, b, c, d, t) {
  const u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
  return { x: a.x * k0 + b.x * k1 + c.x * k2 + d.x * k3, y: a.y * k0 + b.y * k1 + c.y * k2 + d.y * k3 };
}

// 彎得越厲害切越細；上限讓一條很長的線不會切出幾千段
export function flattenCubic(a, b, c, d, step = 9) {
  const rough = dist(a, b) + dist(b, c) + dist(c, d), n = clamp(Math.ceil(rough / step), 4, 48), out = [];
  for (let i = 0; i <= n; i++) out.push(cubicAt(a, b, c, d, i / n));
  return out;
}

function cubicExtremes(a, b, c, d) {
  const A = -a + 3 * b - 3 * c + d, B = 2 * (a - 2 * b + c), C = b - a;
  if (Math.abs(A) < 1e-9) return Math.abs(B) < 1e-9 ? [] : [-C / B];
  const q = B * B - 4 * A * C;
  return q < 0 ? [] : [(-B + Math.sqrt(q)) / (2 * A), (-B - Math.sqrt(q)) / (2 * A)];
}
export function cubicBox(a, b, c, d) {
  const pts = [a, d];
  for (const t of [...cubicExtremes(a.x, b.x, c.x, d.x), ...cubicExtremes(a.y, b.y, c.y, d.y)]) if (t > 0 && t < 1) pts.push(cubicAt(a, b, c, d, t));
  return pointsBox(pts);
}

// 凸包（單調鏈）
export function convexHull(points) {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list) => {
    const out = [];
    for (const p of list) { while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop(); out.push(p); }
    out.pop();
    return out;
  };
  return [...half(pts), ...half(pts.reverse())];
}

// 改大小但釘住上緣的某一點（ax：0 左、0.5 中、1 右）；旋轉過的框也不會跑位
export function sizeFromTop(box, w, h, ax = 0) {
  const c = fromLocal(box, { x: box.w * ax + w * (0.5 - ax), y: h / 2 });
  return { x: c.x - w / 2, y: c.y - h / 2, w, h, rot: box.rot || 0 };
}

// 折線上離某點最近的位置，回傳 0–1（依實際長度）；標籤沿著線滑動用
export function polylineNearest(p, pts) {
  const total = polylineLength(pts) || 1;
  let best = { d: Infinity, t: 0.5 }, run = 0;
  for (let i = 1; i < pts.length; i++) {
    const n = nearestOnSegment(p, pts[i - 1], pts[i]), len = dist(pts[i - 1], pts[i]);
    if (n.d < best.d) best = { d: n.d, t: (run + len * n.t) / total };
    run += len;
  }
  return best;
}
