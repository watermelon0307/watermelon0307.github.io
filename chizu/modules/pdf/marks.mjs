// 批註怎麼畫在頁面上、點到哪一個、怎麼搬動。都用頁面座標，縮放和旋轉交給外面那一層。
import { strokeOutline, toPoints, outlinePath, strokeTouched } from '../../canvas/ink.mjs';
import { packPoints } from '../../canvas/inkpack.mjs';
import { FILL, colorOf, arrowHead } from './ink.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const r = (v) => Math.round(v * 100) / 100, esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rect = ([a, b, c, d], more = '') => `<rect x="${r(a)}" y="${r(b)}" width="${r(c - a)}" height="${r(d - b)}" ${more}/>`;
export const strokePath = (pts, size) => outlinePath(strokeOutline(Array.isArray(pts) && typeof pts[0] === 'object' ? pts : toPoints(pts), { size, thinning: .45 }));

/** 批註佔的範圍 [x1, y1, x2, y2] */
export function boundsOf(m) {
  if (m.quads?.length) return m.quads.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])], [1e9, 1e9, -1e9, -1e9]);
  if (m.strokes?.length) { let b = [1e9, 1e9, -1e9, -1e9]; for (const s of m.strokes) for (const p of toPoints(s.pts)) b = [Math.min(b[0], p.x), Math.min(b[1], p.y), Math.max(b[2], p.x), Math.max(b[3], p.y)]; return b.map(r); }
  if (m.box) return [Math.min(m.box[0], m.box[2]), Math.min(m.box[1], m.box[3]), Math.max(m.box[0], m.box[2]), Math.max(m.box[1], m.box[3])];
  if (m.at) return [m.at[0], m.at[1] - NOTE, m.at[0] + NOTE, m.at[1]]; return [0, 0, 0, 0];
}
export const NOTE = 22, canMove = (m) => !!m && !m.quads && m.type !== 'bookmark', canSize = (m) => ['box', 'arrow', 'stamp', 'sign'].includes(m?.type);

/** → { under, over }：螢光筆要和紙上的字混在一起，得放在另一層 */
export function drawMarks(marks, v, { finds = [], flash = null, on = null, draft = '' } = {}) {
  const t = `transform="matrix(${v.transform.map((x) => Math.round(x * 1e4) / 1e4).join(' ')})"`, under = [], line = [], flat = [];
  const seen = (b) => { const [x1, y1] = v.convertToViewportPoint(b[0], b[1]), [x2, y2] = v.convertToViewportPoint(b[2], b[3]); return [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)]; };
  for (const f of finds) under.push(`<g fill="${f.on ? FILL.strawberry : FILL.cheese}">${f.quads.map((q) => rect(q, 'rx="1"')).join('')}</g>`);
  for (const m of marks) {
    const c = colorOf(m), w = m.width || 2; if (m.type === 'highlight') { under.push(`<g fill="${c}">${(m.quads || []).map((q) => rect(q, 'rx="1.5"')).join('')}</g>`); if (m.note && m.quads?.length) { const b = seen(m.quads[0]); flat.push(`<circle cx="${r(b[0] - 1)}" cy="${r(b[1] - 1)}" r="2.6" fill="${colorOf({ ...m, type: 'ink' })}"/>`); } }
    else if (m.type === 'underline' || m.type === 'strike') line.push(`<path d="${(m.quads || []).map((q) => { const y = r(m.type === 'strike' ? q[1] + (q[3] - q[1]) * .45 : q[1] + .6); return `M${r(q[0])} ${y}H${r(q[2])}`; }).join('')}" stroke="${c}" stroke-width="1.4" fill="none"/>`);
    else if (m.type === 'ink' || m.type === 'sign') line.push(`<path d="${(m.strokes || []).map((s) => strokePath(s.pts, s.size || w)).join('')}" fill="${c}"/>`);
    else if (m.type === 'box') line.push(rect(boundsOf(m), `fill="none" stroke="${c}" stroke-width="${w}" rx="1"`));
    else if (m.type === 'arrow') { const [a, b, x, y] = m.box, h = arrowHead(m.box, w); line.push(`<path d="M${r(a)} ${r(b)}L${r(x)} ${r(y)}M${h.map((p) => p.map(r).join(' ')).join('L')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`); }
    else if (m.type === 'note' && m.at) { const [x, y] = v.convertToViewportPoint(...m.at); flat.push(`<g transform="translate(${r(x)} ${r(y)})"><path d="M3 1.5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 5v-5h-3a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2z" fill="${c}" stroke="#4a4038" stroke-width="1.1" stroke-linejoin="round"/><path d="M5.5 6.5h11M5.5 10.5h7" stroke="#4a4038" stroke-width="1.2" stroke-linecap="round"/></g>`); }
    else if (m.type === 'stamp' && m.box) { const b = seen(boundsOf(m)), h = b[3] - b[1], bw = Math.max(1.2, h * .05); flat.push(rect([b[0] + bw / 2, b[1] + bw / 2, b[2] - bw / 2, b[3] - bw / 2], `fill="none" stroke="${c}" stroke-width="${r(bw)}" rx="${r(h * .16)}"`), `<text x="${r((b[0] + b[2]) / 2)}" y="${r((b[1] + b[3]) / 2 + h * .19)}" text-anchor="middle" font-size="${r(h * .54)}" font-weight="700" fill="${c}" textLength="${r((b[2] - b[0]) - h * .7)}" lengthAdjust="spacingAndGlyphs">${esc(m.stamp?.text || '')}</text>`); }
  }
  if (on && canMove(on)) { const b = seen(boundsOf(on)); flat.push(rect([b[0] - 4, b[1] - 4, b[2] + 4, b[3] + 4], 'class="pf-on" rx="3"')); if (canSize(on)) { const e = on.type === 'arrow' ? v.convertToViewportPoint(on.box[2], on.box[3]) : [b[2] + 4, b[3] + 4]; flat.push(`<circle class="pf-knob" cx="${r(e[0])}" cy="${r(e[1])}" r="6"/>`); } }
  if (flash?.length) under.push(`<g class="pf-flash">${flash.map((q) => rect([q[0] - 2, q[1] - 2, q[2] + 2, q[3] + 2], 'rx="2"')).join('')}</g>`);
  return { under: `<g ${t}>${under.join('')}</g>`, over: `<g ${t}>${line.join('')}${draft}</g>${flat.join('')}` };
}

const inside = (b, x, y, t) => x >= b[0] - t && x <= b[2] + t && y >= b[1] - t && y <= b[3] + t;
const nearLine = ([a, b, c, d], x, y) => { const l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.min(1, Math.max(0, ((x - a) * (c - a) + (y - b) * (d - b)) / l)) : 0; return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };
/** 這一點（或這一小段）有沒有碰到 */
export function touches(m, x, y, t = 4) {
  if (m.quads) return m.quads.some((q) => inside(q, x, y, t * .6)); if (m.type === 'ink') return inside(boundsOf(m), x, y, t + 4) && m.strokes.some((s) => strokeTouched(toPoints(s.pts), { x, y }, { x, y }, t + (s.size || 2) / 2));
  if (m.type === 'arrow') return nearLine(m.box, x, y) < t + 3; if (m.type === 'box') { const b = boundsOf(m); return inside(b, x, y, t) && !inside(b, x, y, -t - 3); } return inside(boundsOf(m), x, y, t);
}
export const hitMark = (marks, n, x, y, t) => { for (let i = marks.length - 1; i >= 0; i--) if (marks[i].page === n && marks[i].type !== 'bookmark' && touches(marks[i], x, y, t)) return marks[i]; return null; };
/** 搬動、改大小：回傳要改的欄位 */
export function moved(m, dx, dy) {
  const out = {}; if (m.at) out.at = [r(m.at[0] + dx), r(m.at[1] + dy)]; if (m.box) out.box = [r(m.box[0] + dx), r(m.box[1] + dy), r(m.box[2] + dx), r(m.box[3] + dy)]; if (m.strokes) out.strokes = m.strokes.map((s) => ({ ...s, pts: packPoints(toPoints(s.pts).map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }))) })); return { ...out, top: r((m.top || 0) + dy) };
}
export function sized(m, x, y, v) {
  if (m.type === 'arrow') return { box: [m.box[0], m.box[1], r(x), r(y)], top: r(Math.max(m.box[1], y)) }; const b = boundsOf(m), side = (v.rotation || 0) % 180 !== 0;
  // 右下角的把手：照看到的方向，左上角不動；圖章和簽名維持比例
  const [vx1, vy1] = [v.convertToViewportPoint(b[0], b[1]), v.convertToViewportPoint(b[2], b[3])].reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1])], [1e9, 1e9]), [ex, ey] = v.convertToViewportPoint(x, y); let w = Math.max(12, ex - vx1), h = Math.max(8, ey - vy1); if (m.type !== 'box') { const k = side ? (b[3] - b[1]) / (b[2] - b[0]) : (b[2] - b[0]) / (b[3] - b[1]); h = Math.max(8, Math.max(h, w / k)); w = h * k; }
  const p = v.convertToPdfPoint(vx1, vy1), q = v.convertToPdfPoint(vx1 + w, vy1 + h), nb = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])].map(r), out = { box: nb, top: nb[3] };
  if (m.strokes) { const kx = (nb[2] - nb[0]) / (b[2] - b[0] || 1), ky = (nb[3] - nb[1]) / (b[3] - b[1] || 1); out.strokes = m.strokes.map((s) => ({ size: r((s.size || 2) * kx), pts: packPoints(toPoints(s.pts).map((p) => ({ ...p, x: nb[0] + (p.x - b[0]) * kx, y: nb[1] + (p.y - b[1]) * ky }))) })); } return out;
}
