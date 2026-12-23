// 筆畫的資料與幾何（純函式，Node 也能跑）。
// 一筆＝{ b 筆種, c 顏色, s 粗細, p 點（壓縮字串，或 [x, y, 筆壓, …]）, t 下筆的時間（毫秒）, d 寫了多久, g 形狀的名字 }
// 打的字也放在同一個清單：{ b:'text', c, s 字高, x, y, w, text, p:[] }。清單的順序就是上下的順序。
// 物件不可變：改動一律換成新的，所以外框、範圍可以安心記住不重算。
import { strokeOutline, outlinePath, toPoints, strokeTouched, cutStroke, lassoStroke } from '../../../canvas/ink.mjs';
import { packPoints } from '../../../canvas/inkpack.mjs';
import { pointsBox, inPolygon, overlaps, unionBoxes } from '../../../canvas/geom.mjs';
import { brushOf, widthOf, radiusOf, lengthOf } from './pens.mjs';

export const isText = (s) => s.b === 'text';
export const makeStroke = ({ b, c, s, t, d, g }, pts) => ({ b, c, s, p: packPoints(pts), ...(t && { t }), ...(d && { d: Math.round(d) }), ...(g && { g }) });

const cache = new WeakMap(), info = (s) => { let i = cache.get(s); if (!i) cache.set(s, i = {}); return i; };
export const pointsOf = (s) => { const i = info(s); return i.pts || (i.pts = isText(s) ? [] : toPoints(s.p || [])); };

// ---------- 打的字：量寬度、換行 ----------
// 量字要用畫布；Node 裡沒有，就用「中文一格、英文半格」估
let gauge = null;
export function measure(text, size, font) {
  if (typeof document === 'undefined') return [...text].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 1 : 0.55), 0) * size;
  gauge ||= document.createElement('canvas').getContext('2d'); gauge.font = `${100}px ${font || 'sans-serif'}`;
  return (gauge.measureText(text).width / 100) * size;
}
export const LEAD = 1.45;
export function textLines(s, font) {
  const i = info(s); if (i.lines && i.font === font) return i.lines;
  const out = [];
  for (const para of String(s.text || '').split('\n')) {
    let line = '';
    // 英文整個字一起換行，中文逐字換
    for (const word of para.match(/[A-Za-z0-9'’.,\-]+|\s+|[^]/gu) || ['']) {
      if (line && measure(line + word, s.s, font) > s.w && word.trim()) { out.push(line.trimEnd()); line = ''; }
      line += word;
    }
    out.push(line.trimEnd());
  }
  i.font = font; i.lines = out; return out;
}

/** 這一筆佔的範圍（含粗細） */
export function boxOf(s) {
  const i = info(s); if (i.box) return i.box;
  if (isText(s)) return (i.box = { x: s.x, y: s.y, w: s.w, h: textLines(s).length * s.s * LEAD });
  const pts = pointsOf(s), b = pointsBox(pts); if (!b) return (i.box = { x: 0, y: 0, w: 0, h: 0 });          // 壞掉的一筆：不佔地方，也不讓整頁打不開
  const width = widthOf(s), pad = pts.reduce((m, q) => Math.max(m, radiusOf(s.b, width, q.p, q.k)), 0.5) + 0.6;
  return (i.box = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 });
}
export const boxOfAll = (list) => (list.length ? unionBoxes(list.map(boxOf)) : null);

// ---------- 外框 ----------
/** 點 → 外框的路徑（SVG 的 d）。粗細由筆種決定，跟力道、傾斜走 */
export function outlineOf(pts, b, width) {
  const top = width * brushOf(b).top * 1.02;
  return outlinePath(strokeOutline(pts.map((q) => ({ x: q.x, y: q.y, p: Math.min(1, radiusOf(b, width, q.p, q.k) / top) })), { size: top, thinning: 1, taper: 0 }));
}
/** 鉛筆壓重的地方比較黑：同一筆裡面再畫一條窄的 */
export const coreOf = (pts, b, width) => outlineOf(pts.map((q) => ({ x: q.x, y: q.y, p: q.p * 0.9, k: (q.k || 0) * 0.5 })), b, width * 0.72);
const f = (v) => Math.round(v * 100) / 100;
/** 中心線（螢光筆用）：平頭，點一下也有一小段 */
export function centerline(pts, width) {
  if (!pts.length) return '';
  if (lengthOf(pts) < width * 0.3) { const q = pts[0]; return `M${f(q.x - width * 0.2)} ${f(q.y)}L${f(q.x + width * 0.2)} ${f(q.y)}`; }
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; d += `Q${f(a.x)} ${f(a.y)} ${f((a.x + b.x) / 2)} ${f((a.y + b.y) / 2)}`; }
  const z = pts[pts.length - 1]; return d + `L${f(z.x)} ${f(z.y)}`;
}
export const pathOf = (s) => { const i = info(s); return i.d ?? (i.d = brushOf(s.b).flat ? centerline(pointsOf(s), widthOf(s)) : outlineOf(pointsOf(s), s.b, widthOf(s))); };
export const corePathOf = (s) => { const i = info(s); return i.core ?? (i.core = coreOf(pointsOf(s), s.b, widthOf(s))); };
/** 平均力道：鉛筆寫得輕就淡 */
export const forceOf = (s) => { const i = info(s); if (i.force === undefined) { const l = pointsOf(s); i.force = l.length ? l.reduce((n, q) => n + q.p, 0) / l.length : 0.5; } return i.force; };
export const leanOf = (s) => { const i = info(s); if (i.lean === undefined) { const l = pointsOf(s); i.lean = l.length ? l.reduce((n, q) => n + (q.k || 0), 0) / l.length : 0; } return i.lean; };

// ---------- 橡皮、套索、變形 ----------
const reach = (a, b, r) => ({ x: Math.min(a.x, b.x) - r, y: Math.min(a.y, b.y) - r, w: Math.abs(a.x - b.x) + r * 2, h: Math.abs(a.y - b.y) + r * 2 });
/** 橡皮從 a 滑到 b。part：只擦碰到的那一段；whole：整筆。→ { list 剩下的, gone 碰到的 }；沒碰到任何一筆回 null */
export function rub(list, a, b, r, { mode = 'part', only = false } = {}) {
  const area = reach(a, b, r), out = [], gone = [];
  for (const s of list) {
    if ((only && s.b !== 'highlighter') || !overlaps(area, boxOf(s))) { out.push(s); continue; }
    if (isText(s)) { (mode === 'whole' ? gone : out).push(s); continue; }
    const pts = pointsOf(s), edge = r + widthOf(s) * 0.35;
    if (mode === 'whole') { (strokeTouched(pts, a, b, edge) ? gone : out).push(s); continue; }
    const rest = cutStroke(pts, a, b, edge); if (!rest) { out.push(s); continue; }
    gone.push(s); const { g, ...plain } = s; for (const run of rest) out.push({ ...plain, p: packPoints(withLean(run, pts)) });
  }
  return gone.length ? { list: out, gone } : null;
}
// 切開時補的點沒有傾斜的資料，拿最近的那一點
const withLean = (run, pts) => (pts.some((q) => q.k) ? run.map((q) => (q.k === undefined ? { ...q, k: nearest(pts, q).k } : q)) : run);
const nearest = (pts, q) => pts.reduce((m, x) => (Math.hypot(x.x - q.x, x.y - q.y) < Math.hypot(m.x - q.x, m.y - q.y) ? x : m), pts[0]);

/** 圈起來的有哪些 */
export const inLoop = (list, loop) => list.filter((s) => (isText(s) ? inPolygon({ x: s.x + s.w / 2, y: s.y + boxOf(s).h / 2 }, loop) : lassoStroke(loop, pointsOf(s), 0.62)));
/** 點到的那一筆（最上面的） */
export function strokeAt(list, p, r = 10) {
  for (let i = list.length - 1; i >= 0; i--) { const s = list[i], b = boxOf(s); if (p.x < b.x - r || p.x > b.x + b.w + r || p.y < b.y - r || p.y > b.y + b.h + r) continue; if (isText(s) || strokeTouched(pointsOf(s), p, p, r + widthOf(s) / 2)) return s; }
  return null;
}
/** 搬動與縮放：以 (ox, oy) 為準放大 k 倍，再移 (dx, dy)。粗細跟著變，字看起來才是同一個字 */
export function moved(s, { dx = 0, dy = 0, k = 1, ox = 0, oy = 0 }) {
  const X = (x) => ox + (x - ox) * k + dx, Y = (y) => oy + (y - oy) * k + dy, size = k === 1 ? s.s : f(s.s * k);
  return isText(s) ? { ...s, x: f(X(s.x)), y: f(Y(s.y)), w: f(s.w * k), s: size } : { ...s, s: size, p: packPoints(pointsOf(s).map((q) => ({ ...q, x: X(q.x), y: Y(q.y) }))) };
}
/** 只拿出前面一部分（回放寫到一半的那一筆） */
export function partOf(s, share) {
  const pts = pointsOf(s); if (share >= 1 || pts.length < 2) return pts;
  const goal = lengthOf(pts) * Math.max(0, share), out = [pts[0]];
  for (let i = 1, run = 0; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.y - a.y);
    if (run + d >= goal) { const t = d ? (goal - run) / d : 0; out.push({ ...b, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, p: a.p + (b.p - a.p) * t }); break; }
    out.push(b); run += d;
  }
  return out;
}
/** 內容最低到哪裡 */
export const lowest = (list) => list.reduce((m, s) => { const b = boxOf(s); return Math.max(m, b.y + b.h); }, 0);
