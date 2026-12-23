// 畫完停一下：手畫的圓、方、線、箭頭變成整齊的形狀（純函式）。認形狀的是畫布引擎，這裡把結果換回筆畫，之後照樣能擦、能套索。
import { recognize } from '../../../canvas/recognize.mjs';
import { rotatePoint } from '../../../canvas/geom.mjs';
import { lengthOf } from './pens.mjs';

export const SHAPE_NAMES = { line: '直線', arrow: '箭頭', rect: '方形', ellipse: '圓形', diamond: '菱形', triangle: '三角形', hexagon: '六角形' };
const P = 0.5, at = (x, y) => ({ x, y, p: P });

/** 一筆的點 → { name, make(點) } 或 null。make 給「現在筆尖在哪」，回傳新的點：停住之後還沒提筆可以繼續拉大小 */
export function shapeFrom(pts, { minSize = 26 } = {}) {
  const got = recognize(pts, { minSize }); if (!got || got.score < 0.35 || got.shape === 'path') return null;
  const start = pts[pts.length - 1];
  if (got.kind === 'line') return { name: 'line', make: (q) => line(got.from, q && dist(q, start) > 3 ? straighten(got.from, q) : got.to) };
  if (got.kind === 'arrow') return { name: 'arrow', make: (q) => arrow(got.from, q && dist(q, start) > 3 ? straighten(got.from, q) : got.to) };
  const c = { x: got.box.x + got.box.w / 2, y: got.box.y + got.box.h / 2 }, base = Math.max(8, dist(start, c));
  return { name: got.shape, make: (q) => outline(got.shape, got.box, c, q && dist(q, start) > 3 ? Math.max(0.15, dist(q, c) / base) : 1) };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** 接近水平、垂直、45 度就吸過去 */
export function straighten(a, b, near = 4) {
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, snap = Math.round(deg / 45) * 45; if (Math.abs(deg - snap) > near) return b;
  const d = dist(a, b), r = (snap * Math.PI) / 180; return { x: a.x + Math.cos(r) * d, y: a.y + Math.sin(r) * d };
}
export const line = (a, b) => [at(a.x, a.y), at(b.x, b.y)];
export function arrow(a, b) {
  const d = dist(a, b), r = Math.atan2(b.y - a.y, b.x - a.x), len = Math.min(34, Math.max(12, d * 0.22)), wing = (turn) => at(b.x - Math.cos(r + turn) * len, b.y - Math.sin(r + turn) * len);
  return [at(a.x, a.y), at(b.x, b.y), wing(0.5), at(b.x, b.y), wing(-0.5)];
}
const CORNERS = { rect: [[-1, -1], [1, -1], [1, 1], [-1, 1]], diamond: [[0, -1], [1, 0], [0, 1], [-1, 0]], triangle: [[0, -1], [1, 1], [-1, 1]], hexagon: [[-0.5, -1], [0.5, -1], [1, 0], [0.5, 1], [-0.5, 1], [-1, 0]] };
function outline(shape, box, c, k) {
  const w = (box.w * k) / 2, h = (box.h * k) / 2, turn = (x, y) => { const q = rotatePoint({ x: c.x + x, y: c.y + y }, c, box.rot || 0); return at(q.x, q.y); };
  if (shape === 'ellipse') { const n = Math.max(24, Math.min(72, Math.round((w + h) / 4))); return Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return turn(Math.cos(a) * w, Math.sin(a) * h); }); }
  const list = CORNERS[shape] || CORNERS.rect; return [...list, list[0]].map(([x, y]) => turn(x * w, y * h));
}
export { lengthOf };
