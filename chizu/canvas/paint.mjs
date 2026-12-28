// 畫連線、遠看時的節點、筆畫。畫面（canvas）和匯出（SVG）用同一套線條：
// 目標可以是 CanvasRenderingContext2D，也可以是 PathText（同樣的方法名，但記成 SVG 的 d 字串）。
import { headsOf, headLength, labelPoint } from './edges.mjs';
import { inflate, overlaps } from './geom.mjs';
import { inkPath } from './ink.mjs';
import { brushOf } from './ink.mjs';

export const EDGE_WIDTH = 1.75;
export const LABEL_SIZE = 12.5;

const n2 = (v) => Math.round(v * 100) / 100;
export class PathText {
  constructor() { this.d = ''; }
  moveTo(x, y) { this.d += `M${n2(x)} ${n2(y)}`; }
  lineTo(x, y) { this.d += `L${n2(x)} ${n2(y)}`; }
  quadraticCurveTo(a, b, x, y) { this.d += `Q${n2(a)} ${n2(b)} ${n2(x)} ${n2(y)}`; }
  bezierCurveTo(a, b, c, d, x, y) { this.d += `C${n2(a)} ${n2(b)} ${n2(c)} ${n2(d)} ${n2(x)} ${n2(y)}`; }
  closePath() { this.d += 'Z'; }
}

export const edgeWidth = (edge) => (Number.isFinite(edge.width) && edge.width > 0 ? edge.width : EDGE_WIDTH);
// dash：true／'dash' 虛線、'dot' 點線、[長,空…] 自訂
export function dashOf(edge, width = edgeWidth(edge)) {
  const d = edge.dash;
  if (!d || d === 'solid') return [];
  if (Array.isArray(d)) return d.filter((v) => v >= 0).slice(0, 6);
  return d === 'dot' ? [0.1, width * 2.6] : [width * 3.4, width * 2.8];
}

// ——— 線身 ———
const shift = (p, from, by) => { const d = Math.hypot(from.x - p.x, from.y - p.y) || 1, k = Math.min(by, d * 0.45) / d; return { x: p.x + (from.x - p.x) * k, y: p.y + (from.y - p.y) * k }; };

// 有箭頭的那端線要短一截，不然粗線會從箭頭尖端戳出來
function trimmed(route, cutA, cutB) {
  const pts = route.pts.map((p) => ({ x: p.x, y: p.y })), n = pts.length;
  if (route.kind === 'curve') {
    const move = (i, k, by) => { if (by) { const p = shift(pts[i], pts[k], by), dx = p.x - pts[i].x, dy = p.y - pts[i].y; pts[i] = p; pts[k] = { x: pts[k].x + dx * 0.4, y: pts[k].y + dy * 0.4 }; } };
    move(0, 1, cutA); move(3, 2, cutB);
    return pts;
  }
  if (cutA) pts[0] = shift(pts[0], pts[1], cutA);
  if (cutB) pts[n - 1] = shift(pts[n - 1], pts[n - 2], cutB);
  return pts;
}

export function traceLine(to, route, cutA = 0, cutB = 0) {
  // 遠看或沒有端點時路徑只讀，直接沿用快取的座標。
  const pts = cutA || cutB ? trimmed(route, cutA, cutB) : route.pts;
  to.moveTo(pts[0].x, pts[0].y);
  if (route.kind === 'curve') return to.bezierCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y, pts[3].x, pts[3].y);
  // 轉折磨圓：半徑不超過相鄰線段的一半
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], p = pts[i], b = pts[i + 1], la = Math.hypot(a.x - p.x, a.y - p.y), lb = Math.hypot(b.x - p.x, b.y - p.y), r = Math.min(10, la / 2, lb / 2);
    if (r < 0.5) { to.lineTo(p.x, p.y); continue; }
    to.lineTo(p.x + ((a.x - p.x) / la) * r, p.y + ((a.y - p.y) / la) * r);
    to.quadraticCurveTo(p.x, p.y, p.x + ((b.x - p.x) / lb) * r, p.y + ((b.y - p.y) / lb) * r);
  }
  const end = pts[pts.length - 1];
  to.lineTo(end.x, end.y);
}

// ——— 端點 ———
// 形狀寫在「尖端在原點、朝右」的座標裡；fill：'line' 填線的顏色、'paper' 填底色（空心）、null 只描線
const HEAD_SHAPES = {
  arrow: (l) => ({ fill: 'line', polys: [[[0, 0], [-l, -l * 0.46], [-l * 0.78, 0], [-l, l * 0.46]]] }),
  open: () => ({ fill: null, lines: [[[-9, -5.5], [0, 0], [-9, 5.5]]] }),
  triangle: (l) => ({ fill: 'paper', polys: [[[0, 0], [-l, -l * 0.52], [-l, l * 0.52]]] }),
  diamond: (l) => ({ fill: 'paper', polys: [[[0, 0], [-l / 2, -l * 0.3], [-l, 0], [-l / 2, l * 0.3]]] }),
  'diamond-fill': (l) => ({ fill: 'line', polys: [[[0, 0], [-l / 2, -l * 0.3], [-l, 0], [-l / 2, l * 0.3]]] }),
  circle: (l) => ({ fill: 'paper', polys: [Array.from({ length: 16 }, (_, i) => [-l / 2 + (Math.cos((i * Math.PI) / 8) * l) / 2, (Math.sin((i * Math.PI) / 8) * l) / 2])] }),
  bar: () => ({ fill: null, lines: [[[-3, -6], [-3, 6]]] }),
  crow: () => ({ fill: null, lines: [[[0, -6.5], [-11, 0], [0, 6.5]], [[-11, 0], [0, 0]]] })
};
// 線身要縮短多少：箭頭是凹的，縮到凹進去的地方就好
const CUT = { arrow: 0.74, triangle: 1, diamond: 1, 'diamond-fill': 0.9, circle: 1 };
const cutOf = (head, width) => (CUT[head] ? headLength(head, width) * CUT[head] : 0);

function headAt(route, which) {
  const p = which === 'end' ? route.b : route.a, pts = route.pts, n = pts.length;
  if (route.kind !== 'straight') return { x: pts[which === 'end' ? n - 1 : 0].x, y: pts[which === 'end' ? n - 1 : 0].y, angle: Math.atan2(-dirOf(route, which).y, -dirOf(route, which).x) };
  const a = which === 'end' ? pts[0] : pts[n - 1], b = which === 'end' ? pts[n - 1] : pts[0];
  return { x: p.x, y: p.y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}
// 線離開端點的方向：直接看第一段（最後一段）朝哪，轉折拉直過也不會歪
function dirOf(route, which) {
  const pts = route.pts, a = which === 'end' ? pts[pts.length - 1] : pts[0], b = which === 'end' ? pts[pts.length - 2] : pts[1], d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}

/** 一條連線拆成可以畫的零件（世界座標）：{ cutA, cutB, heads:[{ fill, polys?, lines? }] } */
export function edgeParts(edge, route) {
  const width = edgeWidth(edge), heads = headsOf(edge), out = { cutA: cutOf(heads.start, width), cutB: cutOf(heads.end, width), heads: [] };
  for (const which of ['start', 'end']) {
    const make = HEAD_SHAPES[heads[which]];
    if (!make) continue;
    const at = headAt(route, which), h = make(headLength(heads[which], width)), c = Math.cos(at.angle), s = Math.sin(at.angle);
    const place = (list) => list?.map((poly) => poly.map(([x, y]) => ({ x: at.x + x * c - y * s, y: at.y + x * s + y * c })));
    out.heads.push({ fill: h.fill, polys: place(h.polys), lines: place(h.lines) });
  }
  return out;
}
export function tracePoly(to, pts, close) { pts.forEach((p, i) => (i ? to.lineTo(p.x, p.y) : to.moveTo(p.x, p.y))); if (close) to.closePath(); }

/** 把同樣樣式的線併成一次 stroke：兩千條線大多長一樣，併起來只剩幾次繪圖呼叫。
 *  items：[{ edge, route, color, width, dash, dim }]，ctx 已經套好世界座標的轉換；paperAt(點)：空心箭頭裡面要填什麼顏色 */
export function paintEdges(ctx, items, { zoom, paperAt, heads = zoom > 0.22 }) {
  const batches = new Map(), thin = 0.9 / zoom;
  let previous;
  for (const it of items) {
    const width = Math.max(it.width, thin);
    // 大片相同的實線可直接加到同一組，保留原本的畫圖次序。
    if (previous && !it.dash.length && !previous.dash.length && previous.color === it.color &&
        previous.width === width && previous.dim === it.dim) {
      previous.list.push(it);
      continue;
    }
    const key = `${it.color}|${width}|${it.dash.length?it.dash.join():''}|${it.dim ? 1 : 0}`;
    let b = batches.get(key);
    if (!b) batches.set(key, (b = { ...it, width, list: [] }));
    b.list.push(it);
    previous = b;
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const b of batches.values()) {
    const parts = heads ? b.list.map((it) => edgeParts(it.edge, it.route)) : null;
    ctx.globalAlpha = b.dim ? 0.25 : 1;
    ctx.strokeStyle = b.color; ctx.lineWidth = b.width; ctx.setLineDash(b.dash);
    ctx.beginPath();
    b.list.forEach((it, i) => traceLine(ctx, it.route, parts?.[i].cutA, parts?.[i].cutB));
    ctx.stroke();
    ctx.setLineDash([]);
    if (parts) paintHeads(ctx, parts, b.color, paperAt);
  }
  ctx.globalAlpha = 1;
}
function paintHeads(ctx, parts, color, paperAt) {
  const groups = new Map();
  for (const h of parts.flatMap((p) => p.heads)) { const key = h.fill === 'line' ? color : h.fill === 'paper' ? paperAt(h.polys[0][0]) : '', k = (h.fill || 'open') + key, g = groups.get(k); if (g) g.list.push(h); else groups.set(k, { fill: key, line: h.fill !== 'line', list: [h] }); }
  for (const { fill, line, list } of groups.values()) {
    ctx.beginPath();
    for (const h of list) { for (const p of h.polys || []) tracePoly(ctx, p, true); for (const l of h.lines || []) tracePoly(ctx, l, false); }
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) ctx.stroke();
  }
}

/** 標籤：線中間一小塊底色蓋住線，再寫字。measure 給 { w, lines } */
export function paintLabels(ctx, items, { theme, font, paperAt }) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `500 ${LABEL_SIZE}px ${font}`;
  for (const it of items) {
    const p = labelPoint(it.route, it.edge), lines = String(it.edge.label).split('\n').slice(0, 3), w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12, h = lines.length * 17 + 4;
    ctx.globalAlpha = it.dim ? 0.3 : 1;
    ctx.fillStyle = paperAt(p);
    roundRectPath(ctx, p.x - w / 2, p.y - h / 2, w, h, 7);
    ctx.fill();
    ctx.fillStyle = it.labelColor || theme.color('var(--ink-2)');
    lines.forEach((l, i) => ctx.fillText(l, p.x, p.y + (i - (lines.length - 1) / 2) * 17 + 0.5));
  }
  ctx.globalAlpha = 1;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const q = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + q, y); ctx.lineTo(x + w - q, y); ctx.quadraticCurveTo(x + w, y, x + w, y + q); ctx.lineTo(x + w, y + h - q); ctx.quadraticCurveTo(x + w, y + h, x + w - q, y + h);
  ctx.lineTo(x + q, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - q); ctx.lineTo(x, y + q); ctx.quadraticCurveTo(x, y, x + q, y); ctx.closePath();
}

// ——— 筆畫 ———
const paths = new WeakMap();
// 位置變了但筆跡沒變時沿用同一條路徑：用 data 當鑰匙，拖曳幾百筆字才不會每幀重算外框
export function inkPath2D(node, box = node) {
  let c = paths.get(node.data);
  const size = node.style.size;
  if (!c || c.w !== box.w || c.h !== box.h || c.size !== size) { c = { w: box.w, h: box.h, size, path: new Path2D(inkPath(box === node ? node : { ...node, w: box.w, h: box.h })) }; paths.set(node.data, c); }
  return c.path;
}
export const inkOpacity = (node) => node.style.opacity ?? brushOf(node.data.brush).opacity;

export function paintInk(ctx, nodes, { theme, boxOf, dimmed }) {
  for (const node of nodes) {
    const b = boxOf(node.id);
    ctx.save();
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
    if (b.rot) ctx.rotate((b.rot * Math.PI) / 180);
    ctx.translate(-b.w / 2, -b.h / 2);
    ctx.globalAlpha = inkOpacity(node) * (dimmed?.(node.id) ? 0.25 : 1);
    ctx.fillStyle = theme.color(node.style.color, 'var(--ink)') || theme.color('var(--ink)');
    ctx.fill(inkPath2D(node, b));
    ctx.restore();
  }
}

/** 遠看時的節點：只畫色塊，字用幾條淡線代表。looks(node) → { fill, stroke, bars, image, round } */
export function paintBoxes(ctx, nodes, { boxOf, looks, zoom, dimmed, area }) {
  if (nodes.length === 0) return;
  const visible = area && inflate(area, 2 / zoom);
  const fills = new Map(), strokes = new Map(), bars = new Map(), images = [];
  const add = (map, key, item) => { if (!key) return; const l = map.get(key); if (l) l.push(item); else map.set(key, [item]); };
  for (const node of nodes) {
    const b = boxOf(node.id);
    // 空間索引預取的範圍比畫布大。保留描邊的邊界，旋轉物件仍交給畫布裁切。
    if (visible && !b.rot && !overlaps(b, visible)) continue;
    const look = looks(node), dim = dimmed?.(node.id) ? '1' : '0';
    if (look.image) { images.push([b, look.image, node]); continue; }
    if (look.fill || look.stroke) {
      const box = { b, round: look.round };
      if (look.fill) add(fills, dim + look.fill, box);
      if (look.stroke) add(strokes, dim + look.stroke, box);
    }
    if (look.bars && b.h * zoom > 9) add(bars, dim + look.bars, b);
  }
  const each = (map, fn) => { for (const [key, list] of map) { ctx.globalAlpha = key[0] === '1' ? 0.25 : 1; fn(key.slice(1), list); } ctx.globalAlpha = 1; };
  each(fills, (color, list) => { ctx.fillStyle = color; ctx.beginPath(); for (const box of list) traceBox(ctx, box.b, box.round); ctx.fill(); });
  each(strokes, (color, list) => { ctx.strokeStyle = color; ctx.lineWidth = 1 / zoom; ctx.beginPath(); for (const box of list) traceBox(ctx, box.b, box.round); ctx.stroke(); });
  each(bars, (color, list) => { ctx.fillStyle = color; ctx.beginPath(); for (const b of list) traceBars(ctx, b); ctx.globalAlpha *= 0.32; ctx.fill(); });
  for (const [b, img, node] of images) paintThumb(ctx, b, img, node);
}
function traceBox(ctx, b, round) {
  if (!b.rot && !round) { ctx.rect(b.x, b.y, b.w, b.h); return; }
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, a = ((b.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), at = (x, y) => [cx + x * c - y * s, cy + x * s + y * c], w = b.w / 2, h = b.h / 2;
  if (round) { ctx.moveTo(...at(w, 0)); ctx.ellipse(cx, cy, w, h, a, 0, Math.PI * 2); return; }
  ctx.moveTo(...at(-w, -h)); ctx.lineTo(...at(w, -h)); ctx.lineTo(...at(w, h)); ctx.lineTo(...at(-w, h)); ctx.closePath();
}
function traceBars(ctx, b) {
  const pad = Math.min(b.w, b.h) * 0.14, line = Math.min(14, b.h * 0.12), n = Math.min(4, Math.floor((b.h - pad * 2 + line) / (line * 2)));
  for (let i = 0; i < n; i++) ctx.rect(b.x + pad, b.y + pad + i * line * 2, (b.w - pad * 2) * (i === n - 1 && n > 1 ? 0.55 : 1), line);
}
function paintThumb(ctx, b, img, node) {
  const c = node.data.crop || { x: 0, y: 0, w: 1, h: 1 }, W = img.width || img.naturalWidth, H = img.height || img.naturalHeight;
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  if (b.rot) ctx.rotate((b.rot * Math.PI) / 180);
  ctx.scale(node.data.flipX ? -1 : 1, node.data.flipY ? -1 : 1);
  try { ctx.drawImage(img, c.x * W, c.y * H, Math.max(1, c.w * W), Math.max(1, c.h * H), -b.w / 2, -b.h / 2, b.w, b.h); } catch { /* 圖還沒解完就先空著 */ }
  ctx.restore();
}
