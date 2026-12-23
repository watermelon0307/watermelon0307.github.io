// 筆。一筆＝{ b 筆刷, c 顏色, w 粗細, p 點（壓縮過的字串） }，每一種筆刷把點變成 SVG。
// 會寫字的筆用 canvas/ink.mjs 的筆壓外框；花邊類的沿著筆跡等距離放圖案。
import { smoothInput, simplify, strokeOutline, outlinePath, strokeTouched } from '../../canvas/ink.mjs';
import { packPoints, unpackPoints } from '../../canvas/inkpack.mjs';
import { f, rng, circ, poly, mix, isDark } from './draw.mjs';

const line = (d, c, w, more = '') => `<path d="${d}" stroke="${c}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`, fill = (d, c, o) => `<path d="${d}" fill="${c}"${o ? ` opacity="${o}"` : ''}/>`;
/** 沿著筆跡每隔 s 取一點：{ x, y, a 角度, i } */
function steps(pts, s, from = 0) { const out = []; let left = from; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.y - a.y); if (!L) continue; const g = Math.atan2(b.y - a.y, b.x - a.x); while (left <= L) { out.push({ x: a.x + ((b.x - a.x) * left) / L, y: a.y + ((b.y - a.y) * left) / L, a: g, i: out.length }); left += s; } left -= L; } return out.length ? out : [{ x: pts[0].x, y: pts[0].y, a: 0, i: 0 }]; }
/** 平滑的折線路徑；off 是往左右偏多少（可以是函式） */
function path(pts, off = 0) { const g = steps(pts, 3), q = typeof off === 'function' ? off : () => off, P = g.map((o) => { const k = q(o); return [o.x - Math.sin(o.a) * k, o.y + Math.cos(o.a) * k]; }); if (P.length < 2) P.push([P[0][0] + 0.1, P[0][1]]); let d = `M${f(P[0][0])} ${f(P[0][1])}`; for (let i = 1; i < P.length - 1; i++) d += `Q${f(P[i][0])} ${f(P[i][1])} ${f((P[i][0] + P[i + 1][0]) / 2)} ${f((P[i][1] + P[i + 1][1]) / 2)}`; return d + `L${f(P.at(-1)[0])} ${f(P.at(-1)[1])}`; }
const pen = (thinning, taper = 0) => (pts, c, w) => fill(outlinePath(strokeOutline(pts, { size: w, thinning, taper })), c);
const put = (o, w, body) => `<g transform="translate(${f(o.x)} ${f(o.y)}) rotate(${f((o.a * 180) / Math.PI)}) scale(${f(w)})">${body}</g>`;
// 蠟筆、粉筆、鉛筆：好幾條細線疊起來，線會斷斷續續，看得到紙
function dry(n, spread, gap, o, thin) { return (pts, c, w) => { const r = rng(Math.round(pts[0].x * 7 + pts[0].y * 3 + pts.length)); let s = ''; for (let i = 0; i < n; i++) { const k = ((i + 0.5) / n - 0.5) * w * spread + (r() - 0.5) * w * 0.12, ph = r() * 6; s += line(path(pts, (q) => k + Math.sin(q.i * 0.7 + ph) * w * 0.05), c, (w / n) * thin, `stroke-dasharray="${[0, 0, 0].map(() => `${f(2 + r() * gap)} ${f(0.4 + r() * 2)}`).join(' ')}" opacity="${f(o * (0.75 + r() * 0.35))}"`); } return s; }; }
function water(pts, c, w) { const r = rng(Math.round(pts[0].x + pts.length * 13)), P = strokeOutline(pts, { size: w, thinning: 0.35, taper: w * 0.6 }), wob = (amp) => P.map((p, i) => { const k = Math.sin(i * 0.9 + r()) * amp + (r() - 0.5) * amp; return Array.isArray(p) ? [p[0] + k, p[1] + k * 0.6] : { ...p, x: p.x + k, y: p.y + k * 0.6 }; }); return [w * 0.05, w * 0.025, 0].map((a) => fill(outlinePath(wob(a)), c, 0.15)).join('') + line(outlinePath(wob(0)), c, Math.max(0.5, w * 0.03), 'opacity=".2"'); }
const LEAF = 'M0 0C1.200-2.400 4.600-2.600 6 0C4.600 1.800 1.200 1.600 0 0Z', HEART = 'M0 2.200C-3.400-.300-2.500-3 0-1.300C2.500-3 3.400-.300 0 2.200Z', STAR = poly(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 1.15 : 2.6; return [Math.cos(a) * q, Math.sin(a) * q]; }));
export const BRUSHES = [
  { id: 'fountain', name: '鋼筆', size: 2.6, max: 9, draw: pen(0.62, 4) }, { id: 'ball', name: '原子筆', size: 1.5, max: 5, draw: pen(0.16) }, { id: 'pencil', name: '鉛筆', size: 2.2, max: 8, draw: dry(3, 0.9, 16, 0.62, 1.1) }, { id: 'brush', name: '毛筆', size: 6.5, max: 20, draw: pen(0.86, 12) },
  { id: 'marker', name: '麥克筆', size: 5, max: 18, draw: pen(0.06) }, { id: 'hilite', name: '螢光筆', size: 13, max: 30, light: true, draw: (p, c, w) => `<g opacity=".42">${line(path(p), c, w).replace('stroke-linecap="round"', 'stroke-linecap="butt"')}</g>` }, { id: 'water', name: '水彩', size: 18, max: 44, light: true, draw: water },
  { id: 'crayon', name: '蠟筆', size: 7, max: 20, draw: dry(7, 1, 7, 0.72, 1.35) }, { id: 'chalk', name: '粉筆', size: 7, max: 20, draw: dry(8, 1.05, 3.4, 0.66, 1.05) },
  { id: 'gold', name: '金線', size: 2.4, max: 8, tone: '#C79B45', draw: (p, c, w) => pen(0.4, 3)(p, c, w) + line(path(p, -w * 0.14), mix(c, '#FFFFFF', 0.62), w * 0.24, 'opacity=".9"') },
  { id: 'dash', name: '虛線', size: 1.6, max: 6, draw: (p, c, w) => line(path(p), c, w, `stroke-dasharray="${f(w * 3.6)} ${f(w * 3.2)}"`) }, { id: 'dots', name: '圓點', size: 2.4, max: 8, draw: (p, c, w) => fill(steps(p, w * 2.7).map((o) => circ(o.x, o.y, w / 2)).join(''), c) }, { id: 'double', name: '雙線', size: 5, max: 14, draw: (p, c, w) => line(path(p, w / 2), c, Math.max(0.8, w * 0.2)) + line(path(p, -w / 2), c, Math.max(0.8, w * 0.2)) },
  { id: 'wave', name: '波浪', size: 5, max: 14, draw: (p, c, w) => line(path(p, (o) => Math.sin((o.i * 3) / (w * 0.72)) * w * 0.42), c, Math.max(0.9, w * 0.24)) }, { id: 'stitch', name: '縫線', size: 3, max: 9, draw: (p, c, w) => steps(p, w * 3).map((o) => put(o, w, `<path d="M-.9-.500L.9.500M-.9.500L.9-.500" stroke="${c}" stroke-width=".36" stroke-linecap="round"/>`)).join('') },
  { id: 'rope', name: '麻繩', size: 5, max: 12, tone: '#B08A5C', draw: (p, c, w) => line(path(p), c, w * 0.74) + steps(p, w * 0.62).map((o) => put(o, w, `<path d="M-.3.360C0 .1 0-.1.300-.360" stroke="${mix(c, '#3A2A1A', 0.42)}" stroke-width=".13" stroke-linecap="round"/>`)).join('') },
  { id: 'lace', name: '蕾絲', size: 11, max: 24, draw: (p, c, w) => line(path(p, -w * 0.36), c, w * 0.09) + line(path(p, -w * 0.2), c, w * 0.05) + steps(p, w * 0.62).map((o) => put(o, w, `<path d="M-.31-.180C-.340.300-.120.430 0 .430S.340.300.310-.180" stroke="${c}" stroke-width=".075"/><circle cx="0" cy=".160" r=".085" stroke="${c}" stroke-width=".05"/><circle cx=".310" cy="-.050" r=".045" fill="${c}"/>`)).join('') },
  { id: 'vine', name: '藤蔓', size: 5, max: 12, tone: '#7D9668', draw: (p, c, w) => line(path(p, (o) => Math.sin(o.i * 0.35) * w * 0.12), c, w * 0.17) + steps(p, w * 1.25, w * 0.4).map((o) => put({ ...o, a: o.a + (o.i % 2 ? 0.86 : -0.86) }, w * 0.24, fill(LEAF, o.i % 3 ? c : mix(c, '#FFFFFF', 0.24)))).join('') },
  { id: 'hearts', name: '愛心', size: 6, max: 16, tone: '#E07D88', draw: (p, c, w) => steps(p, w * 1.7).map((o) => put({ ...o, a: (o.i % 2 ? 0.2 : -0.2) }, w * 0.24, fill(HEART, c))).join('') }, { id: 'stars', name: '星星', size: 6, max: 16, tone: '#D9AE4C', draw: (p, c, w) => steps(p, w * 1.6).map((o) => put({ ...o, a: o.i * 0.7 }, w * (o.i % 3 ? 0.15 : 0.24), fill(STAR, c))).join('') },
  { id: 'petals', name: '小花', size: 7, max: 18, tone: '#E9A3A8', draw: (p, c, w) => steps(p, w * 1.75).map((o) => put({ ...o, a: o.i * 0.9 }, w * 0.2, [0, 72, 144, 216, 288].map((a) => fill(circ(Math.sin((a * Math.PI) / 180) * 1.35, -Math.cos((a * Math.PI) / 180) * 1.35, 0.98), c)).join('') + fill(circ(0, 0, 0.72), '#F3CF77'))).join('') },
  { id: 'beads', name: '珠鍊', size: 5, max: 12, tone: '#BFB3E0', draw: (p, c, w) => line(path(p), mix(c, '#5A4A3A', 0.35), w * 0.1) + steps(p, w * 1.12).map((o) => fill(circ(o.x, o.y, w * (o.i % 4 ? 0.42 : 0.54)), o.i % 4 ? c : mix(c, '#FFFFFF', 0.45)) + fill(circ(o.x - w * 0.13, o.y - w * 0.14, w * 0.11), '#FFFFFF', 0.85)).join('') },
  { id: 'paw', name: '印章筆', size: 9, max: 20, draw: (p, c, w) => steps(p, w * 1.7).map((o) => put({ ...o, a: o.a + Math.PI / 2 }, w * 0.1, fill('M0 1C-2.600 1-4 3-3.500 4.700C-3 6.300-1.300 5.900 0 5.900S3 6.300 3.500 4.700C4 3 2.600 1 0 1Z' + circ(-3.9, 0.2, 1.25) + circ(-1.5, -1.9, 1.35) + circ(1.5, -1.9, 1.35) + circ(3.9, 0.2, 1.25), c, 0.86))).join('') }
];
const byId = new Map(BRUSHES.map((b) => [b.id, b]));
export const brushOf = (id) => byId.get(id) || BRUSHES[0];
/** 剛畫好的原始點 → 存起來的一筆 */
export function makeStroke(raw, { b, c, w }, real = false) { return { b, c, w, p: packPoints(simplify(smoothInput(raw, { size: w, streamline: 0.45, simulate: !real }), 0.25)) }; }
/** 畫到一半的樣子（還沒壓縮） */
export const liveStroke = (raw, { b, c, w }, real = false) => brushOf(b).draw(smoothInput(raw, { size: w, streamline: 0.45, simulate: !real, last: false }), c, w);
const done = new WeakMap();
const pointsOf = (s) => { const p = typeof s.p === 'string' ? unpackPoints(s.p) : s.p; return p.length === 1 ? [p[0], { ...p[0], x: p[0].x + 0.4 }] : p; };
export function strokeSVG(s) { let r = done.get(s); if (r === undefined) { try { r = brushOf(s.b).draw(pointsOf(s), s.c, s.w); } catch { r = ''; } done.set(s, r); } return r; }
/** 一疊筆畫的外圍 */
export function strokesBox(list) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const s of list) { const m = s.w * 0.8 + 1; for (const p of pointsOf(s)) { a = Math.min(a, p.x - m); b = Math.min(b, p.y - m); c = Math.max(c, p.x + m); d = Math.max(d, p.y + m); } } return a > c ? null : { x: f(a), y: f(b), w: f(c - a), h: f(d - b) }; }
/** 把筆畫搬家：存成一個元素時，點要從元素左上角算起 */
export const shiftStroke = (s, dx, dy, k = 1) => ({ ...s, w: f(s.w * k), p: packPoints(pointsOf(s).map((p) => ({ ...p, x: (p.x + dx) * k, y: (p.y + dy) * k }))) });
export const touched = (s, a, b, r) => strokeTouched(pointsOf(s), a, b, r + s.w / 2);
/** 深色紙上，預設的墨色要換成淺的 */
export const inkFor = (c, paper) => (paper.dark && isDark(c) ? paper.ink : c);
