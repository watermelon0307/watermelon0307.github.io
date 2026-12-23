// 手帳裡所有「畫出來的東西」共用的小工具：座標取小數、固定的亂數、包成 SVG。
// 紙的大小固定是 400×560（5:7）。畫面只是把它放大縮小，匯出時才放大成高解析度。
export const W = 400, H = 560;
export const f = (n) => Math.round(n * 100) / 100;
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
/** 固定種子的亂數：同一片撕邊、同一條膠帶每次畫都要一樣 */
export function rng(seed = 1) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const seedOf = (s) => { let h = 7; for (const c of String(s)) h = (Math.imul(h, 31) + c.codePointAt(0)) >>> 0; return h % 99991; };
let n = 0;
/** 放進同一份文件的 SVG 會互相搶 id，每次都要新的 */
export const uid = () => 'jn' + (++n).toString(36);
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const svg = (w, h, body, { vb = `0 0 ${f(w)} ${f(h)}`, cls = '', more = '' } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}" height="${f(h)}" viewBox="${vb}"${cls ? ` class="${cls}"` : ''}${more} fill="none">${body}</svg>`;
export const dataURL = (s) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
// #RRGGBB ↔ 數字，混色只在這裡用（畫在紙上的顏色不跟著介面主題變）
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const alpha = (h, a) => `rgba(${rgb(h).join(',')},${a})`;
export const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const isDark = (h) => lum(h) < 0.2;
/** 一圈平滑的封閉曲線：點與點之間用中點接起來 */
export function blob(pts) { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let d = ''; pts.forEach((p, i) => { const q = m(p, pts[(i + 1) % pts.length]); if (!i) { const s = m(pts.at(-1), p); d = `M${f(s[0])} ${f(s[1])}`; } d += `Q${f(p[0])} ${f(p[1])} ${f(q[0])} ${f(q[1])}`; }); return d + 'Z'; }
/** 折線的平滑版（不封口） */
export function curve(pts) { if (pts.length < 3) return 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L'); let d = `M${f(pts[0][0])} ${f(pts[0][1])}`; for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], last = i === pts.length - 2; d += `Q${f(a[0])} ${f(a[1])} ${f(last ? b[0] : (a[0] + b[0]) / 2)} ${f(last ? b[1] : (a[1] + b[1]) / 2)}`; } return d; }
/** 撕過的一條邊：從 a 走到 b，左右抖動。amp 是毛邊的深度 */
export function tornEdge(a, b, amp, r, step = 6) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(2, Math.round(L / step)), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, out = []; let drift = 0; for (let i = 1; i < k; i++) { const t = i / k; drift = clamp(drift + (r() - 0.5) * amp * 0.9, -amp * 0.7, amp * 0.7); const o = drift + (r() - 0.5) * amp * 0.7; out.push([a[0] + (b[0] - a[0]) * t + nx * o, a[1] + (b[1] - a[1]) * t + ny * o]); } return [...out, b]; }
export const poly = (pts, close = true) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + (close ? 'Z' : '');
export const rrect = (x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); return `M${f(x + r)} ${f(y)}H${f(x + w - r)}a${r} ${r} 0 0 1 ${r} ${r}V${f(y + h - r)}a${r} ${r} 0 0 1 ${-r} ${r}H${f(x + r)}a${r} ${r} 0 0 1 ${-r} ${-r}V${f(y + r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`; };
export const circ = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
