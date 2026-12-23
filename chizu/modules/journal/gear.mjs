// 排版用的幾何：點到誰、對齊線、縮放、旋轉。全部是紙上的座標（400×560），不碰畫面，所以可以單獨測。
import { f, clamp, W, H } from './draw.mjs';
import { roughLines } from './data.mjs';

const R = Math.PI / 180;
/** 印在紙上的預設就鎖著；自己鎖過或解開過的照自己的 */
export const isLocked = (e) => !!(e.lock ?? e.d);
export const spin = (x, y, deg) => { const a = deg * R, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
export const center = (e) => [e.x + e.w / 2, e.y + e.h / 2];
export const normR = (r) => { const v = ((((r + 180) % 360) + 360) % 360) - 180; return Math.abs(v) < 0.05 ? 0 : f(v); };
/** 大大的空白文字框只有「有字的那幾行」點得到，不然點哪裡都會選到它 */
const solidH = (e) => (e.t === 'text' && e.role && !e.bg && !e.vert && !e.mid ? Math.min(e.h, Math.max(e.lh, roughLines(e.text || '', e.w - 2 * (e.px || 0), e.size) * e.lh)) : e.h);
export function inside(e, x, y, tol = 0) { const [cx, cy] = center(e), [a, b] = spin(x - cx, y - cy, -(e.r || 0)), h = solidH(e); return Math.abs(a) <= e.w / 2 + tol && b >= -e.h / 2 - tol && b <= -e.h / 2 + h + tol; }
/** 這一點底下有誰，上面的排前面。印在紙上的排最後，而且要小的才算，不然怎麼點都是底圖 */
export function under(list, x, y, tol = 3) {
  const free = [], fixed = []; for (const e of list) { if (e.hide || !inside(e, x, y, Math.max(tol, (26 - Math.min(e.w, e.h)) / 2))) continue; if (!isLocked(e)) free.unshift(e.id); else if (e.w * e.h < 60000 && !(e.t === 'shape' && e.w * e.h > 9000)) fixed.unshift(e.id); } return [...free, ...fixed];
}
export function bounds(list) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const e of list) { const [x, y] = center(e), k = Math.abs(Math.cos((e.r || 0) * R)), s = Math.abs(Math.sin((e.r || 0) * R)), w = (e.w * k + e.h * s) / 2, h = (e.w * s + e.h * k) / 2; a = Math.min(a, x - w); b = Math.min(b, y - h); c = Math.max(c, x + w); d = Math.max(d, y + h); } return { x: a, y: b, w: c - a, h: d - b }; }

// ---------- 變形：都回傳要改的欄位 ----------
export const moved = (e, dx, dy) => ({ x: f(e.x + dx), y: f(e.y + dy) });
/** 以 [fx,fy] 不動，等比例放大。文字連字級、行高一起 */
export function scaled(e, k, [fx, fy]) {
  const [cx, cy] = center(e), w = e.w * k, h = e.h * k, out = { x: f(fx + (cx - fx) * k - w / 2), y: f(fy + (cy - fy) * k - h / 2), w: f(w), h: f(h) }; if (e.t !== 'text') return out;
  for (const p of ['size', 'lh', 'ls', 'px', 'py', 'h0']) if (e[p]) out[p] = f(e[p] * k); if (e.grow) out.grow = f(fy + (e.grow - fy) * k); return out;
}
/** 放大縮小的範圍：小到還抓得到、大到不會離譜，字也不能小到看不見 */
export const okScale = (list, k) => { let lo = 0.05, hi = 20; for (const e of list) { const m = Math.max(e.w, e.h); lo = Math.max(lo, 12 / m); hi = Math.min(hi, 1100 / m); if (e.t === 'text') { lo = Math.max(lo, 7 / e.size); hi = Math.min(hi, 170 / e.size); } } return clamp(k, Math.min(lo, 1), Math.max(hi, 1)); };
export function turned(e, deg, [ox, oy]) { const [cx, cy] = center(e), [a, b] = spin(cx - ox, cy - oy, deg); return { x: f(ox + a - e.w / 2), y: f(oy + b - e.h / 2), r: normR((e.r || 0) + deg) }; }
/** 拉右邊或下面：左上角不動（轉過的也一樣） */
export function stretched(e, dw, dh) { const w = clamp(e.w + dw, 10, 1000), h = clamp(e.h + dh, e.t === 'shape' ? 2 : 10, 1000), [cx, cy] = center(e), [dx, dy] = spin((w - e.w) / 2, (h - e.h) / 2, e.r || 0); return { x: f(cx + dx - w / 2), y: f(cy + dy - h / 2), w: f(w), h: f(h), ...(e.t === 'text' && dh && { h0: undefined, grow: undefined }) }; }
/** 轉到接近 0、45、90 度時吸過去 */
export const snapAngle = (r) => { const n = Math.round(r / 45) * 45; return Math.abs(r - n) < 3.2 ? normR(n) : normR(r); };
/** 移動時對齊：頁面中線、邊界、別的東西的邊和中心。回傳要補的位移和要畫的線 */
export function snapMove(box, others, tol) {
  const best = (vals, lines) => { let r = null; for (const v of vals) for (const [at, w] of lines) { const d = Math.abs(at - v); if (d <= tol && (!r || d - w < r.d)) r = { d: d - w, by: at - v, at }; } return r; };
  const X = [[200, 1.5], [24, 0.5], [376, 0.5]], Y = [[280, 1], [24, 0.5], [536, 0.5]]; for (const o of others) { X.push([o.x, 0], [o.x + o.w / 2, 0], [o.x + o.w, 0]); Y.push([o.y, 0], [o.y + o.h / 2, 0], [o.y + o.h, 0]); }
  const x = best([box.x + box.w / 2, box.x, box.x + box.w], X), y = best([box.y + box.h / 2, box.y, box.y + box.h], Y); return { dx: x?.by || 0, dy: y?.by || 0, gx: x ? x.at : null, gy: y ? y.at : null };
}
/** 換疊放順序。to：'top' 'up' 'down' 'bottom' */
export function reorder(list, ids, to) {
  const on = new Set(ids), pick = list.filter((e) => on.has(e.id)), rest = list.filter((e) => !on.has(e.id)); if (to === 'top') return [...rest, ...pick]; if (to === 'bottom') return [...pick, ...rest];
  const l = list.slice(), step = to === 'up' ? 1 : -1, idx = l.map((e, i) => (on.has(e.id) ? i : -1)).filter((i) => i >= 0); if (step > 0) idx.reverse(); for (const i of idx) { const j = i + step; if (j < 0 || j >= l.length || on.has(l[j].id)) continue; [l[i], l[j]] = [l[j], l[i]]; } return l;
}
export function aligned(list, how) {
  const b = bounds(list), one = list.length < 2, box = one ? { x: 24, y: 24, w: 352, h: 512 } : b, out = {}; for (const e of list) { const q = bounds([e]), dx = { left: box.x - q.x, center: box.x + box.w / 2 - q.x - q.w / 2, right: box.x + box.w - q.x - q.w }[how] ?? 0, dy = { top: box.y - q.y, middle: box.y + box.h / 2 - q.y - q.h / 2, bottom: box.y + box.h - q.y - q.h }[how] ?? 0; out[e.id] = moved(e, dx, dy); } return out;
}
/** 拖到紙外面的話拉回來一點：至少留一角在紙上，才抓得回來 */
export function landed(list, next, m = 20) {
  const all = list.map((e) => ({ ...e, ...next[e.id] })), b = bounds(all), into = (at, size, max) => (at > max - m ? max - m - at : at + size < m ? m - at - size : 0), dx = into(b.x, b.w, W), dy = into(b.y, b.h, H);
  return dx || dy ? Object.fromEntries(all.map((e) => [e.id, { ...next[e.id], ...moved(e, dx, dy) }])) : next;
}
