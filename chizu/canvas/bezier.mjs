// 貝茲路徑節點的資料與編輯（純函式，回傳新的 data，不改原本的）。
// data = { points:[{ x, y, in?:{x,y}, out?:{x,y}, smooth? }], closed, bw, bh }
// 座標是節點剛做好時的尺寸 bw×bh；節點被拉大縮小時等比換算，存檔裡的點不用跟著改。
// in／out 是把手的位置（和錨點同一套座標）；沒有就是直的那一側。
import { dist, pointsBox, cubicAt, cubicBox, clamp, fromLocal, nearestOnSegment, round2 } from './geom.mjs';

const pt = (p) => ({ x: round2(p.x), y: round2(p.y) });
const cleanPoint = (p) => ({ ...pt(p), ...(p.in ? { in: pt(p.in) } : {}), ...(p.out ? { out: pt(p.out) } : {}), ...(p.smooth ? { smooth: true } : {}) });
const swap = (data, i, point) => ({ ...data, points: data.points.map((p, k) => (k === i ? cleanPoint(point) : p)) });

// 第 i 段的四個控制點
export function segment(data, i) {
  const a = data.points[i], b = data.points[(i + 1) % data.points.length];
  return [a, a.out || a, b.in || b, b];
}
export const segmentCount = (data) => Math.max(0, data.points.length - (data.closed ? 0 : 1));

// 路徑指令（和 shapes 同一種），給 w、h 就換算成節點現在的大小
export function pathCommands(data, w = data.bw, h = data.bh) {
  if (!data.points?.length) return [];
  const kx = w / (data.bw || 1), ky = h / (data.bh || 1), s = (p) => [p.x * kx, p.y * ky], out = [['M', ...s(data.points[0])]];
  for (let i = 0; i < segmentCount(data); i++) {
    const [a, b, c, d] = segment(data, i);
    out.push(a === b && c === d ? ['L', ...s(d)] : ['C', ...s(b), ...s(c), ...s(d)]);
  }
  if (data.closed) out.push(['Z']);
  return out;
}

export function pathBox(data) {
  const n = segmentCount(data);
  if (!n) return pointsBox(data.points);
  const boxes = Array.from({ length: n }, (_, i) => cubicBox(...segment(data, i)));
  return pointsBox(boxes.flatMap((b) => [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y + b.h }]));
}

// 編輯後外框會變：把點平移回 0,0 起算，並算出節點的新框（旋轉過的節點，中心也要跟著換位置，畫面上的線才不會跳）
export function refit(node, data) {
  const kx = node.w / (data.bw || 1), ky = node.h / (data.bh || 1);
  const abs = { points: data.points.map((p) => mapPoint(p, (q) => ({ x: q.x * kx, y: q.y * ky }))), closed: data.closed };
  const b = pathBox(abs), w = Math.max(b.w, 1), h = Math.max(b.h, 1), c = fromLocal(node, { x: b.x + w / 2, y: b.y + h / 2 });
  return {
    box: { x: round2(c.x - w / 2), y: round2(c.y - h / 2), w: round2(w), h: round2(h), rot: node.rot || 0 },
    data: { ...data, points: abs.points.map((p) => cleanPoint(mapPoint(p, (q) => ({ x: q.x - b.x, y: q.y - b.y })))), bw: round2(w), bh: round2(h) }
  };
}
const mapPoint = (p, fn) => ({ ...p, ...fn(p), ...(p.in ? { in: fn(p.in) } : {}), ...(p.out ? { out: fn(p.out) } : {}) });

export function movePoint(data, i, x, y) {
  const p = data.points[i], dx = x - p.x, dy = y - p.y;
  return swap(data, i, mapPoint(p, (q) => ({ x: q.x + dx, y: q.y + dy })));
}

// 拉把手：平滑的點另一側會跟著轉（長度不變）；free（按住 Alt）就只動這一側，順便變成尖角
export function moveHandle(data, i, which, x, y, { free = false } = {}) {
  const p = data.points[i], other = which === 'in' ? 'out' : 'in', next = { ...p, [which]: { x, y } };
  if (free) delete next.smooth;
  else if (p.smooth && p[other]) {
    const len = dist(p, p[other]), d = Math.hypot(x - p.x, y - p.y) || 1;
    next[other] = { x: p.x - ((x - p.x) / d) * len, y: p.y - ((y - p.y) / d) * len };
  }
  return swap(data, i, next);
}

// 尖角 ↔ 平滑：把手方向取前後兩點的連線，長度取到鄰點距離的三分之一
export function toggleSmooth(data, i) {
  const p = data.points[i], n = data.points.length;
  if (p.smooth || p.in || p.out) return swap(data, i, { x: p.x, y: p.y });
  const a = data.points[data.closed ? (i + n - 1) % n : i - 1], b = data.points[data.closed ? (i + 1) % n : i + 1], from = a || p, to = b || p, d = dist(from, to) || 1, ux = (to.x - from.x) / d, uy = (to.y - from.y) / d;
  const next = { x: p.x, y: p.y, smooth: true };
  if (a) next.in = { x: p.x - (ux * dist(a, p)) / 3, y: p.y - (uy * dist(a, p)) / 3 };
  if (b) next.out = { x: p.x + (ux * dist(b, p)) / 3, y: p.y + (uy * dist(b, p)) / 3 };
  return swap(data, i, next);
}

// 在第 i 段的 t 處插一個點，線的形狀完全不變（de Casteljau 切割）
export function insertPoint(data, i, t) {
  const [a, b, c, d] = segment(data, i), n = data.points.length, k = (p, q) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const points = [...data.points], j = (i + 1) % n;
  if (a === b && c === d) { points.splice(i + 1, 0, cleanPoint(k(a, d))); return { data: { ...data, points }, index: i + 1 }; }
  const ab = k(a, b), bc = k(b, c), cd = k(c, d), abc = k(ab, bc), bcd = k(bc, cd), mid = k(abc, bcd);
  // 原本沒有把手的那一側維持沒有，不要多出一根疊在錨點上的
  if (a !== b) points[i] = cleanPoint({ ...a, out: ab });
  if (c !== d) points[j] = cleanPoint({ ...d, in: cd });
  points.splice(i + 1, 0, cleanPoint({ ...mid, in: abc, out: bcd, smooth: true }));
  return { data: { ...data, points }, index: i + 1 };
}

// 刪點；剩不到兩點（封閉的剩不到三點就打開）回 null，代表整條該刪
export function removePoint(data, i) {
  const points = data.points.filter((_, k) => k !== i);
  if (points.length < 2) return null;
  return { ...data, points, closed: data.closed && points.length > 2 };
}

// 離某點最近的位置 → { seg, t, x, y, d }；先粗掃再細修
export function nearestOnPath(data, p) {
  let best = null;
  for (let i = 0; i < segmentCount(data); i++) {
    const [a, b, c, d] = segment(data, i);
    if (a === b && c === d) { const n = nearestOnSegment(p, a, d); if (!best || n.d < best.d) best = { seg: i, ...n }; continue; }
    let t = 0, dd = Infinity;
    for (let k = 0; k <= 24; k++) { const e = dist(cubicAt(a, b, c, d, k / 24), p); if (e < dd) { dd = e; t = k / 24; } }
    for (let step = 1 / 48; step > 1e-5; step /= 2) for (const s of [t - step, t + step]) { const u = clamp(s, 0, 1), e = dist(cubicAt(a, b, c, d, u), p); if (e < dd) { dd = e; t = u; } }
    if (!best || dd < best.d) best = { seg: i, t, ...cubicAt(a, b, c, d, t), d: dd };
  }
  return best;
}

export function flattenPath(data, w, h, steps = 14) {
  const kx = (w ?? data.bw) / (data.bw || 1), ky = (h ?? data.bh) / (data.bh || 1), out = [];
  if (data.points.length) out.push({ x: data.points[0].x * kx, y: data.points[0].y * ky });
  for (let i = 0; i < segmentCount(data); i++) {
    const [a, b, c, d] = segment(data, i), n = a === b && c === d ? 1 : steps;
    for (let k = 1; k <= n; k++) { const q = cubicAt(a, b, c, d, k / n); out.push({ x: q.x * kx, y: q.y * ky }); }
  }
  return out;
}

// 新畫好的路徑（世界座標的點）→ 節點的框與 data
export function pathFrom(points, closed) {
  const raw = { points, closed: closed && points.length > 2, bw: 1, bh: 1 }, b = pathBox(raw), w = Math.max(b.w, 1), h = Math.max(b.h, 1);
  return { box: { x: round2(b.x), y: round2(b.y), w: round2(w), h: round2(h), rot: 0 }, data: { ...raw, points: points.map((p) => cleanPoint(mapPoint(p, (q) => ({ x: q.x - b.x, y: q.y - b.y })))), bw: round2(w), bh: round2(h) } };
}
