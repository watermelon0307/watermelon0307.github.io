// 選取框的幾何：八個縮放手把、旋轉、多選一起縮放（純函式）。畫手把和收事件在 overlay／tools。
import { aabb, unionBoxes, toLocal, fromLocal, centerOf, rotatePoint, normDeg, clamp, DEG, corners, convexOverlap, containsBox } from './geom.mjs';

// 每個手把往哪邊拉：hx、hy ∈ −1、0、1
export const HANDLES = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };

// 選取的外框：單選跟著節點轉，多選一律用正的
export function selectionBox(boxes) {
  if (!boxes.length) return null;
  if (boxes.length === 1) { const b = boxes[0]; return { x: b.x, y: b.y, w: b.w, h: b.h, rot: b.rot || 0 }; }
  return { ...unionBoxes(boxes), rot: 0 };
}

export function handlePoint(box, name) {
  const [hx, hy] = HANDLES[name];
  return fromLocal(box, { x: (box.w * (hx + 1)) / 2, y: (box.h * (hy + 1)) / 2 });
}

const CURSORS = ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'];
// 旋轉過的框，手把的游標方向也要跟著轉
export function handleCursor(name, rot = 0) {
  const [hx, hy] = HANDLES[name], deg = (Math.atan2(hx, -hy) / DEG + rot + 720) % 180;
  return CURSORS[Math.round(deg / 45) % 4];
}

/** 拉手把後的新框。p＝手把現在的世界座標；對邊（或中心）固定不動。
 *  opts：ratio 鎖比例、fromCenter 從中心、minW/minH/maxW/maxH */
export function resizeBox(box, name, p, { ratio = false, fromCenter = false, minW = 1, minH = 1, maxW = Infinity, maxH = Infinity } = {}) {
  const [hx, hy] = HANDLES[name], l = toLocal(box, p), k = fromCenter ? 2 : 1;
  const wantW = hx ? (hx > 0 ? l.x : box.w - l.x) * k - (fromCenter ? box.w : 0) : box.w;
  const wantH = hy ? (hy > 0 ? l.y : box.h - l.y) * k - (fromCenter ? box.h : 0) : box.h;
  let w = clamp(wantW, minW, maxW), h = clamp(wantH, minH, maxH);
  if (ratio) {
    const lo = Math.max(minW / box.w, minH / box.h), hi = Math.max(lo, Math.min(maxW / box.w, maxH / box.h));
    const s = clamp(hx && hy ? Math.max(wantW / box.w, wantH / box.h) : hx ? wantW / box.w : wantH / box.h, lo, hi);
    w = box.w * s; h = box.h * s;
  }
  // 新的中心在舊框座標裡的位置，再轉回世界座標：對邊才會真的釘住
  const cx = fromCenter || !hx ? box.w / 2 : hx > 0 ? w / 2 : box.w - w / 2;
  const cy = fromCenter || !hy ? box.h / 2 : hy > 0 ? h / 2 : box.h - h / 2;
  const c = fromLocal(box, { x: cx, y: cy });
  return { x: c.x - w / 2, y: c.y - h / 2, w, h, rot: box.rot || 0 };
}

const quarterTurn = (rot) => Math.abs((((rot || 0) % 90) + 90) % 90) < 0.01;
// 有斜放的節點時，不等比縮放會把它拉歪，只能鎖比例
export const needsRatio = (boxes) => boxes.some((b) => !quarterTurn(b.rot));

/** 多選整體縮放：from → to 是外框的變化。items：[{ id, box, fixed?, minW, minH }]，fixed＝不能改大小，只跟著移位 */
export function scaleBoxes(items, from, to) {
  const sx = to.w / Math.max(from.w, 1e-6), sy = to.h / Math.max(from.h, 1e-6), out = new Map();
  for (const { id, box, fixed } of items) {
    const c = centerOf(box), cx = to.x + (c.x - from.x) * sx, cy = to.y + (c.y - from.y) * sy;
    const side = Math.abs(normDeg(box.rot || 0)), swapped = side > 45 && side < 135;
    const w = fixed ? box.w : box.w * (swapped ? sy : sx), h = fixed ? box.h : box.h * (swapped ? sx : sy);
    out.set(id, { x: cx - w / 2, y: cy - h / 2, w, h, rot: box.rot || 0 });
  }
  return out;
}
// 整組最多能縮多小：最先碰到最小尺寸的那個節點說了算
export function groupLimits(items, from) {
  let s = 0;
  for (const { box, fixed, minW = 1, minH = 1 } of items) if (!fixed) s = Math.max(s, minW / box.w, minH / box.h);
  return { minW: Math.max(1, from.w * Math.min(1, s)), minH: Math.max(1, from.h * Math.min(1, s)) };
}

export function rotateBoxes(items, pivot, deg) {
  const out = new Map();
  for (const { id, box } of items) {
    const c = rotatePoint(centerOf(box), pivot, deg);
    out.set(id, { x: c.x - box.w / 2, y: c.y - box.h / 2, w: box.w, h: box.h, rot: normDeg((box.rot || 0) + deg) });
  }
  return out;
}

// 轉到的角度：step＝Shift 的 15 度一格；magnet＝靠近水平垂直時輕輕吸住
export function snapAngle(deg, { step = 0, magnet = 0 } = {}) {
  if (step) return normDeg(Math.round(deg / step) * step);
  const near = Math.round(deg / 90) * 90;
  return normDeg(Math.abs(deg - near) <= magnet ? near : deg);
}
export const angleFrom = (c, p) => Math.atan2(p.y - c.y, p.x - c.x) / DEG;

// 框選：mode 'contain' 要整個包住，'touch' 碰到就算
export function marqueeHits(box, area, mode) {
  if (mode === 'contain') return containsBox(area, aabb(box));
  return convexOverlap(corners(box), corners(area));
}
