// 用算的做出立體的東西：轉盤拉出來的碗和盆、捏出來的面、木條。每一個頂點自己帶顏色，也可以貼圖。
import { cross, sub, unit, rgb, clamp } from './math.mjs';

/** f(u, v) 回傳 { p 位置, c 顏色, g 亮度, uv }，兩個方向各切幾格；close 表示 u 頭尾相接 */
export function surface(nu, nv, f, { two = false } = {}) {
  const pos = [], nor = [], col = [], uv = [], idx = [], P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
  const at = (i, j) => P[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)], e = 1e-3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const q = at(i, j), u0 = f(Math.max(0, i / nu - e), j / nv).p, u1 = f(Math.min(1, i / nu + e), j / nv).p, v0 = f(i / nu, Math.max(0, j / nv - e)).p, v1 = f(i / nu, Math.min(1, j / nv + e)).p; let n = cross(sub(u1, u0), sub(v1, v0)); if (Math.hypot(...n) < 1e-9) { const u = i / nu, v = j ? 1 - .02 : .02; n = cross(sub(f(u + e, v).p, f(u - e, v).p), sub(f(u, v + e).p, f(u, v - e).p)); }   // 收成一點的地方：用旁邊一圈的方向
    pos.push(...q.p); nor.push(...unit(q.n || n)); const c = rgb(q.c || '#FFFFFF'); col.push(...c.map((x) => clamp(Math.round(x * 255), 0, 255)), clamp(Math.round((q.g || 0) * 255), 0, 255)); uv.push(...(q.uv || [i / nu, j / nv]));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Uint8Array(col), uv: new Float32Array(uv), idx: new Uint16Array(idx), two };
}
/** 轉盤：line 是一條側面線 [[半徑, 高, 顏色, 亮]…]，繞一圈 */
export function lathe(line, { turns = 40, sx = 1, sz = 1 } = {}) {
  const L = []; let all = 0; for (let i = 0; i < line.length; i++) { if (i) all += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]); L.push(all); }
  const at = (v) => { const d = v * all; let i = 1; while (i < line.length - 1 && L[i] < d) i++; const a = line[i - 1], b = line[i], t = clamp((d - L[i - 1]) / Math.max(L[i] - L[i - 1], 1e-6)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, t < .5 ? a[2] : b[2], a[3] || 0]; };
  return surface(turns, Math.min(60, line.length * 4), (u, v) => { const [r, y, c, g] = at(v), a = -u * Math.PI * 2; return { p: [Math.cos(a) * r * sx, y, Math.sin(a) * r * sz], c, g }; });
}
/** 把幾個形狀併成一個，畫的時候只要一次 */
export function join(...list) {
  let base = 0; const o = { pos: [], nor: [], col: [], uv: [], idx: [] }; for (const m of list) { o.pos.push(...m.pos); o.nor.push(...m.nor); o.col.push(...m.col); o.uv.push(...(m.uv || new Array(m.pos.length / 3 * 2).fill(0))); for (const i of m.idx) o.idx.push(i + base); base += m.pos.length / 3; }
  return { pos: new Float32Array(o.pos), nor: new Float32Array(o.nor), col: new Uint8Array(o.col), uv: new Float32Array(o.uv), idx: new Uint16Array(o.idx) };
}
/** 搬、轉、縮一個形狀 */
export function put(m, M4, point, dir) { const pos = new Float32Array(m.pos.length), nor = new Float32Array(m.nor.length); for (let i = 0; i < pos.length; i += 3) { const p = point(M4, [m.pos[i], m.pos[i + 1], m.pos[i + 2]]), n = unit(dir(M4, [m.nor[i], m.nor[i + 1], m.nor[i + 2]])); pos.set(p, i); nor.set(n, i); } return { ...m, pos, nor }; }
/** 方塊：中心、半邊長、顏色 */
export function box([x, y, z], [a, b, c], color, g = 0) {
  const pos = [], nor = [], col = [], idx = [], k = rgb(color).map((v) => Math.round(v * 255)); [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach((n, f) => { const u = n[0] ? [0, 0, 1] : [1, 0, 0], v = n[1] ? [0, 0, 1] : [0, 1, 0]; for (const [s, t] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { pos.push(x + (n[0] + u[0] * s + v[0] * t) * a, y + (n[1] + u[1] * s + v[1] * t) * b, z + (n[2] + u[2] * s + v[2] * t) * c); nor.push(...n); col.push(...k, Math.round(g * 255)); } const o = f * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); });
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Uint8Array(col), idx: new Uint16Array(idx) };
}
/** 球：f(方向) 可以改半徑和顏色 */
export const ball = (r, color, { nu = 24, nv = 16, g = 0, f } = {}) => surface(nu, nv, (u, v) => { const a = -u * Math.PI * 2, b = v * Math.PI, d = [Math.sin(b) * Math.cos(a), -Math.cos(b), Math.sin(b) * Math.sin(a)], q = f?.(d) || {}, k = q.r ?? 1; return { p: [d[0] * r * k, d[1] * r * k, d[2] * r * k], c: q.c || color, g: q.g ?? g, uv: [u, v] }; });
/** 一條管子：沿著點走，粗細可以一路變。側面的方向一節一節傳下去，轉彎的地方不會扭斷 */
export function tube(pts, r, color, { sides = 8, g = 0, n = 0 } = {}) {
  const P = n ? Array.from({ length: n + 1 }, (_, i) => curve(pts, i / n)) : pts, R = typeof r === 'function' ? r : () => r, C = typeof color === 'function' ? color : () => color, last = P.length - 1, dir = P.map((_, i) => unit(sub(P[Math.min(last, i + 1)], P[Math.max(0, i - 1)]))), side = []; let s = unit(cross(Math.abs(dir[0][1]) > .9 ? [1, 0, 0] : [0, 1, 0], dir[0]));
  for (const d of dir) { const k = s[0] * d[0] + s[1] * d[1] + s[2] * d[2]; s = unit([s[0] - d[0] * k, s[1] - d[1] * k, s[2] - d[2] * k]); side.push(s); }
  return surface(sides, last, (u, v) => { const x = v * last, i = Math.min(last - 1, Math.floor(x)), t = x - i, m = (q) => q[i].map((a, j) => a + (q[i + 1][j] - a) * t), c = m(P), z = unit(m(side)), w = cross(unit(m(dir)), z), k = R(v), e = -u * Math.PI * 2, o = [0, 1, 2].map((j) => z[j] * Math.cos(e) + w[j] * Math.sin(e)); return { p: c.map((a, j) => a + o[j] * k), c: C(v, u), g, uv: [u, v] }; });
}
/** 平滑的曲線上的一點 */
export function curve(p, t) { const n = p.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)]; return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); }
