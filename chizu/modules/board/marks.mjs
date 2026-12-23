// 畫在圖上的筆跡和箭頭：記在那張圖自己身上（用原圖的座標，寬度當作 1000），搬動、縮放、裁切、翻轉都會跟著。
import { toLocal } from '../../canvas/geom.mjs';
import { inkPath } from '../../canvas/ink.mjs';
export const UNIT = 1000;
const cropOf = (n) => n.data.crop || { x: 0, y: 0, w: 1, h: 1 }, tallOf = (n) => { const c = cropOf(n); return UNIT * ((n.h / c.h) / (n.w / c.w)); }, r2 = (v) => Math.round(v * 100) / 100;
/** 板子上的一點 → 這張圖的座標 */
export function toPicture(n, p) { const l = toLocal(n, p), c = cropOf(n); let u = l.x / n.w, v = l.y / n.h; if (n.data.flipX) u = 1 - u; if (n.data.flipY) v = 1 - v; return { x: (c.x + u * c.w) * UNIT, y: (c.y + v * c.h) * tallOf(n) }; }
const outOf = (n, x, y) => { const t = ((n.rot || 0) * Math.PI) / 180, dx = x - n.w / 2, dy = y - n.h / 2; return { x: n.x + n.w / 2 + dx * Math.cos(t) - dy * Math.sin(t), y: n.y + n.h / 2 + dx * Math.sin(t) + dy * Math.cos(t) }; };
export function inkMark(ink, pic) { const at = (x, y) => toPicture(pic, outOf(ink, x, y)), o = at(0, 0), a = at(100, 0), b = at(0, 100); return { d: inkPath(ink), m: [(a.x - o.x) / 100, (a.y - o.y) / 100, (b.x - o.x) / 100, (b.y - o.y) / 100, o.x, o.y].map((v) => Math.round(v * 1e4) / 1e4), color: ink.style.color || '#ff5a47', o: ink.style.opacity ?? (ink.data.brush === 'highlighter' ? 0.4 : 1) }; }
/** 一支箭頭的外形，粗細跟著長度，看得到指在哪裡 */
export function arrowMark(from, to, pic, color, width) { const a = toPicture(pic, from), b = toPicture(pic, to), k = UNIT / (pic.w / cropOf(pic).w), len = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = Math.min(width * k, len / 5), h = Math.min(w * 4.6, len * 0.6), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, at = (l, s) => `${r2(a.x + ux * l - uy * s)} ${r2(a.y + uy * l + ux * s)}`; return { d: `M${at(0, w * 0.3)}L${at(len - h * 0.86, w * 0.5)}L${at(len - h, h * 0.5)}L${at(len, 0)}L${at(len - h, -h * 0.5)}L${at(len - h * 0.86, -w * 0.5)}L${at(0, -w * 0.3)}Z`, color, o: 1 }; }
const NS = 'http://www.w3.org/2000/svg';
/** 疊在圖上面，不受調整（模糊、灰階）影響 */
export function paintMarks(n, el) {
  const list = n.data.marks || []; let box = el.querySelector(':scope > .rb-marks'); if (!list.length) { box?.remove(); el.rbMarks = null; return; } if (!box) { box = document.createElement('div'); box.className = 'rb-marks'; box.append(document.createElementNS(NS, 'svg')); el.append(box); el.rbMarks = null; }
  const c = cropOf(n), svg = box.firstChild, w = n.w / c.w, h = n.h / c.h; box.style.transform = n.data.flipX || n.data.flipY ? `scale(${n.data.flipX ? -1 : 1}, ${n.data.flipY ? -1 : 1})` : ''; Object.assign(svg.style, { left: -c.x * w + 'px', top: -c.y * h + 'px', width: w + 'px', height: h + 'px' }); svg.setAttribute('viewBox', `0 0 ${UNIT} ${tallOf(n)}`); svg.setAttribute('preserveAspectRatio', 'none');
  if (el.rbMarks === list) return; el.rbMarks = list; svg.replaceChildren(...list.map((m) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', m.d); if (m.m) p.setAttribute('transform', `matrix(${m.m.join(' ')})`); p.setAttribute('fill', m.color); p.setAttribute('fill-opacity', m.o); return p; }));
}
export function drawMarks(g, n, w) { const k = w / UNIT; for (const m of n.data.marks || []) { g.save(); g.scale(k, k); if (m.m) g.transform(...m.m); g.globalAlpha = m.o; g.fillStyle = m.color; g.fill(new Path2D(m.d)); g.restore(); } }
/** 橡皮擦碰到了哪幾筆 */
export function hitMarks(n, p, reach) { const at = toPicture(n, p), g = document.createElement('canvas').getContext('2d'), k = UNIT / (n.w / cropOf(n).w), out = []; (n.data.marks || []).forEach((m, i) => { const path = new Path2D(); path.addPath(new Path2D(m.d), m.m ? new DOMMatrix(m.m) : undefined); g.lineWidth = reach * k; if (g.isPointInPath(path, at.x, at.y) || g.isPointInStroke(path, at.x, at.y)) out.push(i); }); return out; }
