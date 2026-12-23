// 連線的幾何（純函式）：接在節點的哪裡、線怎麼走、標籤放哪、有沒有被點到。畫出來在 paint。
import { centerOf, fromLocal, toLocal, rotatePoint, clamp, dist, flattenCubic, cubicBox, pointsBox, polylineAt, polylineLength, aabb, inflate, unionBoxes } from './geom.mjs';
import { sidePoint, shapePolygon, outlineHit } from './shapes.mjs';
import { routeElbow } from './route.mjs';

export const SIDES = ['top', 'right', 'bottom', 'left'];
const NORMAL = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } };
const TIP_GAP = 4;               // 箭頭尖端和節點之間留一點空，不要頂在邊線上

// 端點樣式：arrow 是簡單的開關；UML、資料表關聯可以另外指定 headStart／headEnd
export function headsOf(edge) {
  return { start: edge.headStart || (edge.arrow === 'both' ? 'arrow' : 'none'), end: edge.headEnd || (edge.arrow === 'none' ? 'none' : 'arrow') };
}
export const HEADS = ['none', 'arrow', 'open', 'triangle', 'diamond', 'diamond-fill', 'circle', 'bar', 'crow'];
const HEAD_LEN = { none: 0, arrow: 9, open: 0, triangle: 13, diamond: 18, 'diamond-fill': 18, circle: 9, bar: 0, crow: 0 };
export const headLength = (head, width) => (HEAD_LEN[head] || 0) * (0.72 + width * 0.16);

/** 節點某一邊的接點（世界座標）與朝外的方向。node 需要 box 與 shape：{ box, shape?, shapeOpts? } */
export function anchorAt({ box, shape, shapeOpts }, side, t = 0.5, gap = 0) {
  const n = NORMAL[side], l = sidePoint(shape, box.w, box.h, side, t, shapeOpts), dir = box.rot ? rotatePoint(n, { x: 0, y: 0 }, box.rot) : n;
  const p = fromLocal(box, { x: l.x + n.x * gap, y: l.y + n.y * gap });
  return { x: p.x, y: p.y, nx: dir.x, ny: dir.y, side };
}

// 直線連到節點時，停在外形上面向對方的那一點
function floatingAnchor({ box, shape, shapeOpts }, toward, gap) {
  const c = centerOf(box), l = toLocal(box, toward), from = { x: box.w / 2, y: box.h / 2 }, d = Math.hypot(l.x - from.x, l.y - from.y);
  if (d < 1) return null;
  const dir = { x: (l.x - from.x) / d, y: (l.y - from.y) / d }, hit = outlineHit(shapePolygon(shape || 'rect', box.w, box.h, shapeOpts), from, dir);
  if (!hit || Math.hypot(hit.x - from.x, hit.y - from.y) >= d) return null;
  const p = fromLocal(box, { x: hit.x + dir.x * gap, y: hit.y + dir.y * gap }), k = dist(c, toward);
  return { x: p.x, y: p.y, nx: (toward.x - c.x) / k, ny: (toward.y - c.y) / k, side: null };
}

/** 一端可以接的位置：指定了 port 或 side 就只有一個，沒指定就是四邊正中間 */
function choices(end, info, gap) {
  if (end.port) { const p = info.ports?.find((q) => q.id === end.port); if (p) return [{ ...anchorAt(info, p.side || 'right', p.at ?? 0.5, gap), port: p.id }]; }
  if (end.side) return [anchorAt(info, end.side, end.t ?? 0.5, gap)];
  return SIDES.map((s) => anchorAt(info, s, 0.5, gap));
}

// 越近越好；線要一開始就往反方向走的，當作遠很多
function pairCost(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, wrong = Math.max(0, -(dx * a.nx + dy * a.ny)) + Math.max(0, dx * b.nx + dy * b.ny);
  const turn = a.nx * b.nx + a.ny * b.ny;             // 面對面 −1、垂直 0、同向 1
  return Math.hypot(dx, dy) + wrong * 1.6 + (turn + 1) * 14;
}
function bestPair(listA, listB) {
  let best = null, low = Infinity;
  for (const a of listA) for (const b of listB) { const c = pairCost(a, b); if (c < low - 0.01) { low = c; best = [a, b]; } }
  return best;
}

const freeEnd = (p) => ({ x: p.x, y: p.y, nx: 0, ny: 0, side: null, free: true });
// 自由端點沒有「朝外」，讓線順著對方過來的方向進來
function aimFree(p, other, axis) {
  if (!p.free) return p;
  const dx = other.x - p.x, dy = other.y - p.y, d = Math.hypot(dx, dy) || 1;
  if (axis) return Math.abs(dx) >= Math.abs(dy) ? { ...p, nx: Math.sign(dx) || 1, ny: 0 } : { ...p, nx: 0, ny: Math.sign(dy) || 1 };
  return { ...p, nx: dx / d, ny: dy / d };
}

function anchors(edge, A, B) {
  const heads = headsOf(edge), ga = heads.start === 'none' ? 0 : TIP_GAP, gb = heads.end === 'none' ? 0 : TIP_GAP;
  if (edge.kind === 'straight') {
    const at = (end, info) => (info ? (end.port || end.side ? choices(end, info, 0)[0] : centerOf(info.box)) : end), pa = at(edge.from, A), pb = at(edge.to, B);
    const a = A ? (edge.from.port || edge.from.side ? choices(edge.from, A, ga)[0] : floatingAnchor(A, pb, ga)) : freeEnd(edge.from);
    const b = B ? (edge.to.port || edge.to.side ? choices(edge.to, B, gb)[0] : floatingAnchor(B, pa, gb)) : freeEnd(edge.to);
    if (a && b) return [a, b];
  }
  return bestPair(A ? choices(edge.from, A, ga) : [freeEnd(edge.from)], B ? choices(edge.to, B, gb) : [freeEnd(edge.to)]);
}

function curvePoints(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  // 對方在背後時把手要拉長，線才會繞出一個圓弧，不會折成尖角
  const reach = (n, vx, vy) => { const f = vx * n.nx + vy * n.ny; return f >= 0 ? clamp(Math.max(f * 0.5, d * 0.28), 12, 220) : clamp(34 + d * 0.3 + -f * 0.55, 40, 320); };
  const ka = reach(a, dx, dy), kb = reach(b, -dx, -dy);
  return [a, { x: a.x + a.nx * ka, y: a.y + a.ny * ka }, { x: b.x + b.nx * kb, y: b.y + b.ny * kb }, b].map((p) => ({ x: p.x, y: p.y }));
}

const axis = (a) => (Math.abs(a.nx) >= Math.abs(a.ny) ? { ...a, nx: Math.sign(a.nx) || 1, ny: 0 } : { ...a, nx: 0, ny: Math.sign(a.ny) || 1 });

// 高低只差一點點的兩個節點，拉直比扭一下、折一個小階梯好看。只動沒有指定位置的那一端，而且仍然貼著外形
const ALMOST = 10;
function level(edge, a, b, A, B) {
  const flat = Math.abs(a.nx) > 0.99 && Math.abs(b.nx) > 0.99, tall = Math.abs(a.ny) > 0.99 && Math.abs(b.ny) > 0.99, key = flat ? 'y' : 'x', size = flat ? 'h' : 'w', gap = Math.abs(a[key] - b[key]);
  if ((!flat && !tall) || a.nx * b.nx + a.ny * b.ny > 0 || gap < 0.01 || gap > ALMOST) return [a, b];
  const loose = (end, info) => info && !info.box.rot && !end.port && !end.side, la = loose(edge.from, A), lb = loose(edge.to, B), v = la && lb ? (a[key] + b[key]) / 2 : la ? b[key] : a[key];
  const slide = (e, info) => { const t = (v - info.box[key]) / info.box[size], n = NORMAL[e.side]; return t < 0.12 || t > 0.88 ? null : { ...anchorAt(info, e.side, t, Math.hypot(e.x - anchorAt(info, e.side).x, e.y - anchorAt(info, e.side).y)), nx: n.x, ny: n.y }; };
  const p = la ? slide(a, A) : a, q = lb ? slide(b, B) : b;
  return (la || lb) && p && q ? [p, q] : [a, b];
}

const elbowPoints = (a, b, A, B, others) => routeElbow(axis(a), axis(b), { ownA: A && aabb(A.box), ownB: B && aabb(B.box), others });

function loopPoints(info, edge) {
  // 自己連自己：從右邊出去、繞一圈從上面回來
  const a = anchorAt(info, edge.from.side || 'right', edge.from.t ?? 0.35), b = anchorAt(info, edge.to.side || 'top', edge.to.t ?? 0.65, edge.arrow === 'none' ? 0 : TIP_GAP), k = clamp(Math.min(info.box.w, info.box.h) * 0.6, 36, 90);
  return { a, b, pts: [a, { x: a.x + a.nx * k, y: a.y + a.ny * k }, { x: b.x + b.nx * k, y: b.y + b.ny * k }, b].map((p) => ({ x: p.x, y: p.y })) };
}

/** 算出一條連線怎麼走。
 *  ctx.info(id) → { box, shape?, shapeOpts?, ports? } 或 null（節點不在或被隱藏）
 *  ctx.others(area, edge) → 擋路的節點正框（只有 elbow 用；沒給就只避開兩端）
 *  → { kind, pts, poly, box, a, b } 或 null。pts：straight 2 點、curve 4 點、elbow 折點；poly 是攤平後的折線 */
export function routeEdge(edge, ctx) {
  const A = edge.from.node ? ctx.info(edge.from.node) : null, B = edge.to.node ? ctx.info(edge.to.node) : null;
  if ((edge.from.node && !A) || (edge.to.node && !B)) return null;
  if (A && edge.from.node === edge.to.node) { const l = loopPoints(A, edge); return finish('curve', l.pts, l.a, l.b); }
  let [a, b] = anchors(edge, A, B);
  const right = edge.kind === 'elbow';
  a = aimFree(a, b, right); b = aimFree(b, a, right);
  if (edge.kind !== 'straight') [a, b] = level(edge, a, b, A, B);
  if (right) {
    const area = inflate(unionBoxes([pointsBox([a, b]), ...[A, B].filter(Boolean).map((i) => aabb(i.box))]), 40);
    return finish('elbow', elbowPoints(a, b, A, B, ctx.others ? ctx.others(area, edge) : []), a, b);
  }
  return finish(edge.kind, edge.kind === 'curve' ? curvePoints(a, b) : [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], a, b);
}

function finish(kind, pts, a, b) {
  return { kind, pts, poly: kind === 'curve' ? flattenCubic(...pts) : pts, box: kind === 'curve' ? cubicBox(...pts) : pointsBox(pts), a, b };
}

// 標籤的大小（估計值：全形字一個字寬，半形約一半）
function labelSize(edge) {
  const lines = String(edge.label || '').split('\n').slice(0, 3);
  return { w: Math.max(...lines.map((l) => [...l].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e7f ? 12.5 : 7), 0))) + 12, h: lines.length * 17 + 4 };
}
/** 標籤放哪：有拖過就照指定的位置，沒有就放正中間。線太短、標籤會把整條線蓋掉時，改放在線的旁邊 */
export function labelPoint(route, edge) {
  const p = labelSpot(route, edge), { w, h } = labelSize(edge), c = Math.abs(Math.cos(p.angle || 0)), s = Math.abs(Math.sin(p.angle || 0));
  if (c * w + s * h + 22 <= polylineLength(route.poly)) return p;
  return c >= s ? { ...p, y: p.y - h / 2 - 5 } : { ...p, x: p.x + w / 2 + 5 };
}
// 轉折線放在最長那一段的中間：標籤才不會把轉角蓋住，看起來像斷掉
function labelSpot(route, edge) {
  if (Number.isFinite(edge.labelAt) || route.kind !== 'elbow') return polylineAt(route.poly, Number.isFinite(edge.labelAt) ? edge.labelAt : 0.5);
  const mid = polylineAt(route.poly, 0.5);
  let best = null;
  for (let i = 1; i < route.pts.length; i++) {
    const a = route.pts[i - 1], b = route.pts[i], c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, score = dist(a, b) - dist(c, mid) * 0.35;
    if (!best || score > best.score) best = { ...c, angle: Math.atan2(b.y - a.y, b.x - a.x), score };
  }
  return best || mid;
}

/** 標籤佔的範圍，點選和拖曳用 */
export function labelBox(route, edge) { const p = labelPoint(route, edge), { w, h } = labelSize(edge); return { x: p.x - w / 2 - 2, y: p.y - h / 2 - 1, w: w + 4, h: h + 2 }; }

/** 拉線時要接到節點的哪裡：靠近某個接點就用它，否則看離哪一邊近；在正中間附近放手就讓它自動選邊 */
export function dropEnd(id, info, p, { reach = 26 } = {}) {
  if (info.ports?.length) {
    let best = null;
    for (const q of info.ports) { const a = anchorAt(info, q.side || 'right', q.at ?? 0.5), d = dist(a, p); if (!best || d < best.d) best = { d, port: q.id }; }
    return { node: id, port: best.port };
  }
  const l = toLocal(info.box, p), { w, h } = info.box, near = [['left', l.x], ['right', w - l.x], ['top', l.y], ['bottom', h - l.y]].sort((a, b) => a[1] - b[1])[0];
  return near[1] <= Math.min(reach, Math.min(w, h) * 0.28) ? { node: id, side: near[0] } : { node: id };
}
