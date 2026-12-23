// 形狀的外形（純函式）。每種形狀都先產生同一份「路徑指令」，畫面、匯出、點選判定、連線接點全部從它算，才不會各長各的。
// 指令：['M',x,y] ['L',x,y] ['Q',cx,cy,x,y] ['C',ax,ay,bx,by,x,y] ['Z']
import { clamp, inPolygon, polylineDist, cubicAt, segmentCross } from './geom.mjs';

export const SHAPES = [
  { name: 'rect', label: '矩形', icon: 'rectangle' }, { name: 'round', label: '圓角矩形', icon: 'square' }, { name: 'pill', label: '開始／結束', icon: 'toggle-left' },
  { name: 'ellipse', label: '圓', icon: 'circle' }, { name: 'diamond', label: '菱形（判斷）', icon: 'diamond' }, { name: 'triangle', label: '三角形', icon: 'triangle' },
  { name: 'parallelogram', label: '平行四邊形（輸入輸出）', icon: 'polygon' }, { name: 'hexagon', label: '六角形', icon: 'hexagon' }, { name: 'cylinder', label: '圓柱（資料庫）', icon: 'cylinder' },
  { name: 'document', label: '文件', icon: 'file-text' }, { name: 'cloud', label: '雲', icon: 'cloud' }, { name: 'star', label: '星形', icon: 'star' },
  { name: 'lane', label: '泳道', icon: 'columns' }, { name: 'class', label: '類別（UML）', icon: 'rows' }, { name: 'actor', label: '角色（UML）', icon: 'person' }, { name: 'folder', label: '套件（UML）', icon: 'folder' }
];
const NAMES = new Set(SHAPES.map((s) => s.name));
export const shapeName = (v) => (NAMES.has(v) ? v : 'rect');
export const LANE_HEAD = 34;

const K = 0.5523;                // 四段貝茲近似四分之一圓

function roundRect(x, y, w, h, r) {
  const q = clamp(r, 0, Math.min(w, h) / 2), c = q * (1 - K), x1 = x + w, y1 = y + h;
  if (!q) return [['M', x, y], ['L', x1, y], ['L', x1, y1], ['L', x, y1], ['Z']];
  return [
    ['M', x + q, y], ['L', x1 - q, y], ['C', x1 - c, y, x1, y + c, x1, y + q], ['L', x1, y1 - q], ['C', x1, y1 - c, x1 - c, y1, x1 - q, y1],
    ['L', x + q, y1], ['C', x + c, y1, x, y1 - c, x, y1 - q], ['L', x, y + q], ['C', x, y + c, x + c, y, x + q, y], ['Z']
  ];
}
function ellipse(cx, cy, rx, ry) {
  const a = rx * K, b = ry * K;
  return [['M', cx, cy - ry], ['C', cx + a, cy - ry, cx + rx, cy - b, cx + rx, cy], ['C', cx + rx, cy + b, cx + a, cy + ry, cx, cy + ry],
    ['C', cx - a, cy + ry, cx - rx, cy + b, cx - rx, cy], ['C', cx - rx, cy - b, cx - a, cy - ry, cx, cy - ry], ['Z']];
}
// 角稍微磨圓的多邊形，線條比較柔
function softPoly(pts, r) {
  const out = [];
  pts.forEach((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ka = Math.min(r / la, 0.4), kb = Math.min(r / lb, 0.4);
    out.push([out.length ? 'L' : 'M', p[0] + (a[0] - p[0]) * ka, p[1] + (a[1] - p[1]) * ka], ['Q', p[0], p[1], p[0] + (b[0] - p[0]) * kb, p[1] + (b[1] - p[1]) * kb]);
  });
  return [...out, ['Z']];
}

const soft = (w, h) => Math.min(7, w * 0.08, h * 0.08);
const CLOUD = [['M', 25, 64], ['C', 11, 64, 0, 54, 0, 42], ['C', 0, 31, 8, 23, 18, 22], ['C', 20, 9, 31, 0, 44, 0], ['C', 55, 0, 64, 6, 68, 16], ['C', 70, 15, 73, 15, 75, 15], ['C', 89, 15, 100, 26, 100, 40], ['C', 100, 54, 89, 64, 75, 64], ['Z']];

function star(w, h) {
  return Array.from({ length: 10 }, (_, i) => { const a = (Math.PI * i) / 5 - Math.PI / 2, r = i % 2 ? 0.46 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; })
    .map(([x, y]) => [((x + 0.9511) / 1.9021) * w, ((y + 1) / 1.809) * h]);
}

// lid＝圓柱上蓋的半高、wave＝文件底部的波浪高
const MAKERS = {
  rect: (w, h) => ({ outline: roundRect(0, 0, w, h, Math.min(3, w / 8, h / 8)) }),
  round: (w, h) => ({ outline: roundRect(0, 0, w, h, Math.min(16, w / 4, h / 4)) }),
  pill: (w, h) => ({ outline: roundRect(0, 0, w, h, Math.min(w, h) / 2) }),
  ellipse: (w, h) => ({ outline: ellipse(w / 2, h / 2, w / 2, h / 2) }),
  diamond: (w, h) => ({ outline: softPoly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]], soft(w, h)) }),
  triangle: (w, h) => ({ outline: softPoly([[w / 2, 0], [w, h], [0, h]], soft(w, h)) }),
  parallelogram: (w, h) => { const s = Math.min(w * 0.22, h * 0.6); return { outline: softPoly([[s, 0], [w, 0], [w - s, h], [0, h]], soft(w, h)) }; },
  hexagon: (w, h) => { const s = Math.min(w * 0.22, h * 0.5); return { outline: softPoly([[s, 0], [w - s, 0], [w, h / 2], [w - s, h], [s, h], [0, h / 2]], soft(w, h)) }; },
  star: (w, h) => ({ outline: softPoly(star(w, h), soft(w, h) * 0.6) }),
  cloud: (w, h) => ({ outline: CLOUD.map(([c, ...v]) => [c, ...v.map((n, i) => (i % 2 ? (n / 64) * h : (n / 100) * w))]) }),
  cylinder: (w, h) => {
    const r = Math.min(h * 0.16, w * 0.2, 26), a = (w / 2) * K, b = r * K;
    return {
      outline: [['M', 0, r], ['C', 0, r - b, w / 2 - a, 0, w / 2, 0], ['C', w / 2 + a, 0, w, r - b, w, r], ['L', w, h - r], ['C', w, h - r + b, w / 2 + a, h, w / 2, h], ['C', w / 2 - a, h, 0, h - r + b, 0, h - r], ['Z']],
      detail: [['M', w, r], ['C', w, r + b, w / 2 + a, r * 2, w / 2, r * 2], ['C', w / 2 - a, r * 2, 0, r + b, 0, r]]
    };
  },
  document: (w, h) => {
    const v = Math.min(h * 0.16, 22);
    return { outline: [['M', 0, 4], ['Q', 0, 0, 4, 0], ['L', w - 4, 0], ['Q', w, 0, w, 4], ['L', w, h - v], ['C', w * 0.74, h - v * 2.3, w * 0.42, h + v * 1.15, 0, h - v * 0.62], ['Z']] };
  },
  lane: (w, h, { dir = 'col', heads = 0 } = {}) => {
    const head = Math.min(LANE_HEAD, (dir === 'row' ? w : h) * 0.4), detail = dir === 'row' ? [['M', head, 0], ['L', head, h]] : [['M', 0, head], ['L', w, head]];
    // 多條泳道：平均切開
    for (let i = 1; i < heads; i++) detail.push(...(dir === 'row' ? [['M', 0, (h * i) / heads], ['L', w, (h * i) / heads]] : [['M', (w * i) / heads, 0], ['L', (w * i) / heads, h]]));
    return { outline: roundRect(0, 0, w, h, Math.min(8, w / 8, h / 8)), detail };
  },
  class: (w, h) => ({ outline: roundRect(0, 0, w, h, Math.min(6, w / 8, h / 8)) }),
  folder: (w, h) => { const t = Math.min(16, h * 0.2), l = Math.min(w * 0.42, 90); return { outline: softPoly([[0, 0], [l, 0], [l + t * 0.6, t], [w, t], [w, h], [0, h]], 4), detail: [['M', 0, t], ['L', l + t * 0.6, t]] }; },
  actor: (w, h) => {
    const r = Math.min(w * 0.22, h * 0.13), cx = w / 2, neck = r * 2, hip = h * 0.52, foot = h * 0.78, arm = h * 0.36, s = Math.min(w * 0.36, h * 0.24);
    return { outline: ellipse(cx, r, r, r), detail: [['M', cx, neck], ['L', cx, hip], ['M', cx - s, arm], ['L', cx + s, arm], ['M', cx, hip], ['L', cx - s * 0.85, foot], ['M', cx, hip], ['L', cx + s * 0.85, foot]] };
  }
};

export function shapeCommands(name, w, h, opts) { return MAKERS[shapeName(name)](Math.max(w, 1), Math.max(h, 1), opts); }

const r2 = (v) => Math.round(v * 100) / 100;
// inset：線寬的一半，讓描邊留在框裡面，不會被旁邊蓋掉半條
export function toPath(cmds, { inset = 0, w = 0, h = 0, x = 0, y = 0 } = {}) {
  const kx = inset && w ? (w - inset * 2) / w : 1, ky = inset && h ? (h - inset * 2) / h : 1;
  return cmds.map(([c, ...v]) => c + v.map((n, i) => r2(i % 2 ? n * ky + inset + y : n * kx + inset + x)).join(' ')).join('');
}

// 攤平成多邊形（點選判定、直線連線要停在外形上）
export function toPolygon(cmds, steps = 10) {
  const out = [];
  let p = { x: 0, y: 0 };
  for (const [c, ...v] of cmds) {
    if (c === 'M' || c === 'L') out.push((p = { x: v[0], y: v[1] }));
    else if (c === 'Q') { const [a, b, x, y] = v, e = { x, y }, s = p; for (let i = 1; i <= 3; i++) { const t = i / 3, u = 1 - t; out.push({ x: u * u * s.x + 2 * u * t * a + t * t * x, y: u * u * s.y + 2 * u * t * b + t * t * y }); } p = e; } else if (c === 'C') {
      const s = p, a = { x: v[0], y: v[1] }, b = { x: v[2], y: v[3] }, e = { x: v[4], y: v[5] };
      for (let i = 1; i <= steps; i++) out.push(cubicAt(s, a, b, e, i / steps));
      p = e;
    }
  }
  return out;
}

export const shapePolygon = (name, w, h, opts) => {
  // 角色的外形只有一顆頭，連線和點選要用整個人的範圍
  if (shapeName(name) === 'actor') return [{ x: w * 0.12, y: 0 }, { x: w * 0.88, y: 0 }, { x: w * 0.88, y: h }, { x: w * 0.12, y: h }];
  return toPolygon(shapeCommands(name, w, h, opts).outline);
};

// 從框裡一點往某方向打出去，碰到外形的位置
export function outlineHit(poly, from, dir) {
  const far = { x: from.x + dir.x * 1e5, y: from.y + dir.y * 1e5 };
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const c = segmentCross(from, far, poly[i], poly[(i + 1) % poly.length]);
    if (c && (!best || c.t > best.t)) best = c;
  }
  return best && { x: best.x, y: best.y };
}

const OUT = { top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 } };
// 某一邊的接點（節點自己的座標）；t＝沿著那一邊的位置，0.5 是正中間
export function sidePoint(name, w, h, side, t = 0.5, opts) {
  const flat = { top: { x: w * t, y: 0 }, right: { x: w, y: h * t }, bottom: { x: w * t, y: h }, left: { x: 0, y: h * t } }[side];
  if (!name || name === 'rect' || name === 'round' || name === 'lane' || name === 'class') return flat;
  const vertical = side === 'top' || side === 'bottom', from = vertical ? { x: w * t, y: h / 2 } : { x: w / 2, y: h * t };
  return outlineHit(shapePolygon(name, w, h, opts), from, OUT[side]) || flat;
}

// 文字可以放的範圍
export function textBox(name, w, h, opts = {}) {
  const f = {
    ellipse: [0.15, 0.15, 0.7, 0.7], diamond: [0.22, 0.25, 0.56, 0.5], triangle: [0.24, 0.46, 0.52, 0.48], parallelogram: [0.18, 0.06, 0.64, 0.88], hexagon: [0.16, 0.06, 0.68, 0.88],
    cloud: [0.14, 0.26, 0.72, 0.62], star: [0.28, 0.34, 0.44, 0.36], cylinder: [0.06, 0.3, 0.88, 0.58], document: [0.06, 0.06, 0.88, 0.72], actor: [0, 0.8, 1, 0.2], folder: [0.05, 0.24, 0.9, 0.7]
  }[shapeName(name)];
  if (name === 'lane') return opts.dir === 'row' ? { x: 0, y: 0, w: Math.min(LANE_HEAD, w * 0.4), h } : { x: 0, y: 0, w, h: Math.min(LANE_HEAD, h * 0.4) };
  if (f) return { x: f[0] * w, y: f[1] * h, w: f[2] * w, h: f[3] * h };
  const p = Math.min(12, w * 0.1, h * 0.1);
  return { x: p, y: p, w: w - p * 2, h: h - p * 2 };
}

// 點有沒有落在形狀上：'fill' 在裡面｜'edge' 在邊線附近｜null
export function shapeHit(name, w, h, p, pad = 0, opts) {
  const poly = shapePolygon(name, w, h, opts);
  if (polylineDist(p, [...poly, poly[0]]) <= pad) return 'edge';
  return inPolygon(p, poly) ? 'fill' : null;
}
