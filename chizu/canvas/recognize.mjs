// 手繪形狀修正（純函式）：一筆畫的圓、方、三角、菱形、六角、直線、箭頭 → 標準形狀。
// 作法：先看面積比和「轉彎集中在幾個角」篩出候選（怎麼轉、多大都不影響），再拿候選形狀的外框和筆跡比距離。
// 沒把握就回 null：把塗鴉硬改成方塊，比不改更討厭。
import { convexHull, polygonArea, pointsBox, polylineLength, polylineDist, dist, nearestOnSegment, rotatePoint, normDeg, DEG, round2, clamp } from './geom.mjs';

const N = 72;

export function resample(pts, n = N) {
  const total = polylineLength(pts), step = total / (n - 1), out = [{ x: pts[0].x, y: pts[0].y }];
  if (!total) return out;
  let need = step;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = dist(a, b);
    let used = 0;
    while (d - used >= need && out.length < n) { used += need; out.push({ x: a.x + ((b.x - a.x) * used) / d, y: a.y + ((b.y - a.y) * used) / d }); need = step; }
    need -= d - used;
  }
  if (out.length < n) out.push({ x: pts[pts.length - 1].x, y: pts[pts.length - 1].y });
  return out;
}

// 起筆收筆常常多一小段勾，封閉形狀先把交叉後多出來的尾巴剪掉
function trimTails(pts) {
  const n = pts.length, reach = Math.floor(n * 0.2);
  let best = { d: dist(pts[0], pts[n - 1]), i: 0, j: n - 1 };
  for (let i = 0; i < reach; i++) for (let j = n - 1; j > n - 1 - reach; j--) { const d = dist(pts[i], pts[j]) + (i + (n - 1 - j)) * 0.02; if (d < best.d) best = { d, i, j }; }
  return pts.slice(best.i, best.j + 1);
}

function largestTriangle(hull) {
  let best = 0, tri = null;
  const area = (a, b, c) => Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
  for (let i = 0; i < hull.length; i++) {
    let k = i + 2;
    for (let j = i + 1; j < hull.length; j++) {
      if (k <= j) k = j + 1;
      while (k + 1 < hull.length && area(hull[i], hull[j], hull[k + 1]) > area(hull[i], hull[j], hull[k])) k++;
      if (k < hull.length) { const s = area(hull[i], hull[j], hull[k]); if (s > best) { best = s; tri = [hull[i], hull[j], hull[k]]; } }
    }
  }
  return { area: best, tri };
}

// 最小外接矩形：一定有一邊貼著凸包的邊
function smallestRect(hull) {
  let best = null;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length], deg = Math.atan2(b.y - a.y, b.x - a.x) / DEG, box = pointsBox(hull.map((p) => rotatePoint(p, { x: 0, y: 0 }, -deg)));
    if (!best || box.w * box.h < best.area) { const c = rotatePoint({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, { x: 0, y: 0 }, deg); best = { area: box.w * box.h, w: box.w, h: box.h, cx: c.x, cy: c.y, deg }; }
  }
  // 角度收到 −45～45，寬高跟著對調，之後判斷「有沒有歪」才直覺
  let { w, h, deg } = best;
  deg = normDeg(deg);
  while (deg > 45) { deg -= 90; [w, h] = [h, w]; }
  while (deg <= -45) { deg += 90; [w, h] = [h, w]; }
  return { ...best, w, h, deg };
}

const ring = (poly) => [...poly, poly[0]];
// 筆跡離候選外框的平均距離，加上「外框有沒有被畫滿」：少畫一邊的ㄇ字不該變成方形
function misfit(pts, poly, size) {
  const edge = ring(poly), out = pts.reduce((s, p) => s + polylineDist(p, edge), 0) / pts.length, gaps = resample(edge, 48).map((p) => polylineDist(p, ring(pts))).sort((a, b) => a - b);
  return (out + gaps.reduce((s, d) => s + d, 0) / gaps.length + gaps[45] * 0.25) / size;
}
const ellipsePoly = (cx, cy, rx, ry, deg = 0) => Array.from({ length: 40 }, (_, i) => rotatePoint({ x: cx + Math.cos((i * Math.PI) / 20) * rx, y: cy + Math.sin((i * Math.PI) / 20) * ry }, { x: cx, y: cy }, deg));
const boxPoly = (r) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => rotatePoint({ x: r.cx + (x * r.w) / 2, y: r.cy + (y * r.h) / 2 }, { x: r.cx, y: r.cy }, r.deg));

const boxed = (cx, cy, w, h, rot = 0) => ({ x: round2(cx - w / 2), y: round2(cy - h / 2), w: round2(w), h: round2(h), rot: round2(rot) });
// 很接近正圓、正方就給正的
const evenOut = (w, h, tol) => (Math.abs(w - h) <= Math.max(w, h) * tol ? [(w + h) / 2, (w + h) / 2] : [w, h]);

/** pts：[{x,y}]（世界座標，一筆）→ null 或
 *  { kind:'shape', shape:'rect'|'ellipse'|'diamond'|'triangle'|'hexagon'|'path', box:{x,y,w,h,rot}, points?, score }
 *  { kind:'line'|'arrow', from:{x,y}, to:{x,y}, score }
 *  score 0–1 越高越有把握；minSize：比這還小的當作寫字，不處理 */
export function recognize(pts, { minSize = 24 } = {}) {
  if (!pts || pts.length < 2) return null;
  const box = pointsBox(pts), size = Math.hypot(box.w, box.h);
  if (size < minSize) return null;
  const line = resample(pts), length = polylineLength(line);
  return straight(line, length) || arrow(line, length) || closedShape(line, size, length);
}

function straight(line, length) {
  const a = line[0], b = line[line.length - 1], chord = dist(a, b);
  if (chord < length * 0.9) return null;
  const off = line.map((p) => nearestOnSegment(p, a, b).d), worst = Math.max(...off) / chord, mean = off.reduce((s, d) => s + d, 0) / off.length / chord;
  if (worst > 0.075 || mean > 0.035) return null;
  return { kind: 'line', from: tidyPoint(a), to: level(a, b), score: clamp(1 - worst * 6, 0, 1) };
}
const tidyPoint = (p) => ({ x: round2(p.x), y: round2(p.y) });
// 差不到 4 度的水平垂直線，順手拉平
function level(a, b) {
  const deg = Math.atan2(b.y - a.y, b.x - a.x) / DEG, near = Math.round(deg / 90) * 90;
  if (Math.abs(deg - near) > 4) return tidyPoint(b);
  return tidyPoint(near % 180 === 0 ? { x: b.x, y: a.y } : { x: a.x, y: b.y });
}

// 第一次明顯往回走的地方就是尖端。常見畫法會回到尖端再畫另一撇，第二次常常衝過頭，不能直接拿最遠的點
function firstTip(line) {
  const far = line.map((p) => dist(line[0], p));
  let tip = 0;
  for (let i = 1; i < line.length; i++) { if (far[i] > far[tip]) tip = i; else if (far[i] < far[tip] * 0.94 && tip > 4) break; }
  return tip;
}
// 一筆箭頭：直直畫到尖端，再往回畫兩撇
function arrow(line, length) {
  const a = line[0], tip = firstTip(line), shaft = line.slice(0, tip + 1), rest = line.slice(tip), len = dist(a, line[tip]);
  if (rest.length < 5 || len < length * 0.34) return null;
  const off = Math.max(...shaft.map((p) => nearestOnSegment(p, a, line[tip]).d)) / len, back = Math.max(...rest.map((p) => dist(p, line[tip]))) / len;
  if (off > 0.09 || back > 0.55 || back < 0.07) return null;
  const ux = (line[tip].x - a.x) / len, uy = (line[tip].y - a.y) / len;
  let left = 0, right = 0, behind = 0;
  for (const p of rest) { const dx = p.x - line[tip].x, dy = p.y - line[tip].y, s = (ux * dy - uy * dx) / len; left = Math.max(left, s); right = Math.max(right, -s); behind = Math.max(behind, -(dx * ux + dy * uy) / len); }
  // 兩撇要往回、要往兩邊張開；只有一邊的多半是寫字的勾（J、亅）
  if (behind < 0.05 || Math.max(left, right) < 0.06 || Math.min(left, right) < 0.03 || Math.max(left, right) > 0.5) return null;
  const end = rest.reduce((best, p) => (dist(a, p) > dist(a, best) ? p : best));
  return { kind: 'arrow', from: tidyPoint(a), to: level(a, dist(end, line[tip]) < len * 0.2 ? end : line[tip]), score: clamp(1 - off * 5, 0, 1) };
}

// 轉彎都集中在幾個角，還是平均分散？圓形幾乎沒有直的地方，多邊形的彎全在角上。
// 先把長寬拉成一樣再量：扁的橢圓才不會因為兩側很平，被當成有直邊
function turnProfile(pts, rect) {
  const unit = pts.map((p) => { const q = rotatePoint(p, { x: rect.cx, y: rect.cy }, -rect.deg); return { x: ((q.x - rect.cx) / rect.w) * 100, y: ((q.y - rect.cy) / rect.h) * 100 }; });
  const even = resample([...unit, unit[0]], N + 1).slice(0, N), W = 4, turn = even.map((b, i) => {
    const a = even[(i - W + N) % N], c = even[(i + W) % N];
    return Math.abs(normDeg((Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)) / DEG));
  });
  const corners = [], used = new Set();
  for (;;) {
    let top = -1;
    for (let i = 0; i < N; i++) if (!used.has(i) && (top < 0 || turn[i] > turn[top])) top = i;
    if (top < 0 || turn[top] < 30) break;
    corners.push(turn[top]);
    for (let j = -5; j <= 5; j++) used.add((top + j + N) % N);
  }
  return { flat: turn.filter((d) => d < 9).length / N, corners: corners.length };
}

// 沿著線走一圈總共轉了幾度，以及其中有多少是轉反方向的（凹進去的地方）
function turning(line, step = 3) {
  const dir = [];
  for (let i = 0; i + step < line.length; i += step) dir.push(Math.atan2(line[i + step].y - line[i].y, line[i + step].x - line[i].x) / DEG);
  let right = 0, left = 0;
  for (let i = 1; i < dir.length; i++) { const d = normDeg(dir[i] - dir[i - 1]); if (d > 0) right += d; else left -= d; }
  return { total: Math.abs(right - left), wrong: Math.min(right, left) };
}

function closedShape(line, size, length) {
  const gap = dist(line[0], line[line.length - 1]), pts = trimTails(line), hole = dist(pts[0], pts[pts.length - 1]);
  if (Math.min(gap, hole) > size * 0.24) return null;
  const hull = convexHull(pts), area = polygonArea(hull), around = polylineLength(ring(hull));
  if (hull.length < 3 || area < size * size * 0.035) return null;
  // 周長比凸包長很多：雲朵、星星、塗來塗去的線都有凹進去的地方，標準形狀沒有
  if (length > around * 1.3 || polylineLength(pts) > around * 1.05) return null;
  // 一圈是 360 度；螺旋會轉更多。圓幾乎不會往回彎，雲朵的每個凹處都會
  const turn = turning(line);
  if (turn.total > 470) return null;
  const rect = smallestRect(hull), found = candidates(pts, area, rect, largestTriangle(hull), turnProfile(pts, rect), size).filter((c) => c.miss <= c.limit && !(c.shape === 'ellipse' && turn.wrong > 60)).sort((a, b) => a.miss - b.miss);
  if (!found.length) return null;
  const { miss, limit, ...shape } = found[0];
  return { kind: 'shape', ...shape, score: round2(clamp(1 - miss / limit, 0, 1) * 0.6 + 0.4) };
}

function candidates(pts, area, rect, big, turns, size) {
  const out = [], b = pointsBox(pts), cx = b.x + b.w / 2, cy = b.y + b.h / 2, tilt = Math.abs(rect.deg), triShare = big.area / area, rectShare = area / (rect.w * rect.h);
  const add = (shape, poly, box, limit, extra) => out.push({ shape, box, limit, miss: misfit(pts, poly, size), ...extra });
  const thin = Math.min(rect.w, rect.h) / Math.max(rect.w, rect.h);
  if (turns.flat <= 0.26 && triShare < 0.66 && rectShare > 0.64 && rectShare < 0.92) {
    const upright = thin > 0.8 || tilt < 9, [w, h] = upright ? evenOut(b.w, b.h, 0.14) : [rect.w, rect.h];
    add('ellipse', upright ? ellipsePoly(cx, cy, b.w / 2, b.h / 2) : ellipsePoly(rect.cx, rect.cy, rect.w / 2, rect.h / 2, rect.deg), upright ? boxed(cx, cy, w, h) : boxed(rect.cx, rect.cy, w, h, rect.deg), 0.1);
    return out;
  }
  if (triShare < 0.74 && rectShare > 0.7 && turns.corners <= 5) {
    const flat = tilt < 11, r = flat ? { cx, cy, w: b.w, h: b.h, deg: 0 } : rect, [w, h] = evenOut(r.w, r.h, 0.1);
    // 斜 45 度左右的方形，人想畫的其實是菱形
    if (tilt < 28 || thin < 0.55) add('rect', boxPoly(r), boxed(r.cx, r.cy, w, h, r.deg), 0.13);
  }
  const diamond = [{ x: cx, y: b.y }, { x: b.x + b.w, y: cy }, { x: cx, y: b.y + b.h }, { x: b.x, y: cy }];
  if (triShare < 0.74 && turns.corners <= 5 && area / (b.w * b.h) < 0.68) add('diamond', diamond, boxed(cx, cy, ...evenOut(b.w, b.h, 0.1)), 0.09);
  if (triShare > 0.68 && turns.corners <= 4) add(...triangle(big.tri, b));
  if (turns.corners >= 5 && turns.corners <= 7 && rectShare > 0.62 && rectShare < 0.9) add(...hexagon(pts, b, size));
  return out;
}

// 六角形有「尖端朝左右」和「尖端朝上下」兩種畫法，哪個貼得近就用哪個
function hexagon(pts, b, size) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, flat = (w, h) => [[-0.28, -0.5], [0.28, -0.5], [0.5, 0], [0.28, 0.5], [-0.28, 0.5], [-0.5, 0]].map(([x, y]) => ({ x: cx + x * w, y: cy + y * h }));
  const side = flat(b.w, b.h), up = flat(b.h, b.w).map((p) => rotatePoint(p, { x: cx, y: cy }, 90));
  return misfit(pts, side, size) <= misfit(pts, up, size) ? ['hexagon', side, boxed(cx, cy, b.w, b.h), 0.085] : ['hexagon', up, boxed(cx, cy, b.h, b.w, 90), 0.085];
}

// 端正的三角形用標準形狀；歪的就保留三個角，做成路徑
function triangle(tri, b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, tol = Math.max(b.w, b.h) * 0.17;
  for (const [rot, w, h] of [[0, b.w, b.h], [180, b.w, b.h], [90, b.h, b.w], [-90, b.h, b.w]]) {
    const ideal = [{ x: cx, y: cy - h / 2 }, { x: cx + w / 2, y: cy + h / 2 }, { x: cx - w / 2, y: cy + h / 2 }].map((p) => rotatePoint(p, { x: cx, y: cy }, rot));
    if (ideal.every((p) => tri.some((q) => dist(p, q) < tol))) return ['triangle', tri, boxed(cx, cy, w, h, rot), 0.1];
  }
  return ['path', tri, boxed(cx, cy, b.w, b.h), 0.09, { points: tri.map(tidyPoint) }];
}
