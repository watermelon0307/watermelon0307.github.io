// 皮和毛：照著身材把每一根毛種好。毛色問 coat，答案跟站著時的位置有關，所以斑紋會跟著身體走。
import { PARTS, MASKS, solve } from './bones.mjs';
import { add, sub, mul, dot, cross, unit, len, lerp, dice, clamp, tint } from './math.mjs';

const at4 = (a, i) => [a[i * 4], a[i * 4 + 1], a[i * 4 + 2]];
/** 一點離身體多遠，和往外的方向；mask 只看跟這一截長在一起的部位 */
export function field(body, i, p, K0, masks = MASKS) {
  const { A, B, S } = body, n = A.length / 4, K = clamp(Math.max(A[i * 4 + 3], B[i * 4 + 3]) * .45, .25, K0); let sum = 0, g = [0, 0, 0];
  for (let j = 0; j < n; j++) {
    if (!((masks[i * 2 + (j >> 5)] >>> (j & 31)) & 1)) continue; const a = at4(A, j), ba = sub(at4(B, j), a), s = at4(S, j), k = S[j * 4 + 3] - 1; let q = sub(p, a); q = add(q, s, dot(q, s) * k);
    const t = clamp(dot(q, ba) / Math.max(dot(ba, ba), 1e-4)), d = sub(q, mul(ba, t)), l = len(d) + 1e-5, e = l - lerp(A[j * 4 + 3], B[j * 4 + 3], t); let v = mul(d, 1 / l); v = add(v, s, dot(v, s) * k); const x = Math.exp(-e / K); sum += x; g = add(g, v, x);
  }
  return [-K * Math.log(sum), mul(g, 1 / sum)];
}
export function frame(body, i) { const ax = unit(sub(at4(body.B, i), at4(body.A, i))), s0 = at4(body.S, i), s = unit(sub(s0, mul(ax, dot(s0, ax)))); return { ax, s, u: cross(s, ax) }; }
/** 骨頭上的一點往外走到皮膚 */
export function land(body, i, t, way, K, masks, turns = 3) { const { ax, s, u } = frame(body, i), o = add(add(mul(ax, way[0]), u, way[1]), s, way[2] / body.S[i * 4 + 3]); let p = add([0, 1, 2].map((c) => lerp(body.A[i * 4 + c], body.B[i * 4 + c], t)), o, lerp(body.A[i * 4 + 3], body.B[i * 4 + 3], t)), g; for (let k = 0; k < turns; k++) { const [d, v] = field(body, i, p, K, masks); p = add(p, v, -clamp(d / dot(v, v), -9, 9)); g = v; } return { p, n: unit(turns > 1 ? field(body, i, p, K, masks)[1] : g) }; }

const HEAD = /skull|cheek|muzzle|chin|nose/;
const byte = (v) => clamp(Math.round(v * 255), 0, 255);
/** 種毛。k 身材、stand 站著的姿勢、coat(q) 回傳 { c 顏色, len 長度, lift 翹多高, wide, bare 沒有毛 } */
export function grow(k, stand, coat, { hairs = 20000, seed = 7, flow = {}, faces = [], parts = PARTS, masks = MASKS, spare } = {}) {
  const body = (k.solve || solve)(k, stand), r = dice(seed), K = k.blend, n = body.A.length / 4, J = body.J, H = J.head, hd = k.head.k, S = { at: [], way: [], col: [], idx: [] }, sizes = [], L = [];
  const where = (i, t, way, p, nor) => { const d = sub(p, H); return { part: parts[i], base: parts[i].replace(/[LR]?\d?$/, ''), side: /L\d?$/.test(parts[i]) ? -1 : 1, t, way, p, n: nor, h: [dot(d, J.f) / hd, dot(d, J.u) / hd, dot(d, J.s) / hd], hn: [dot(nor, J.f), dot(nor, J.u), dot(nor, J.s)] }; };
  // 站著時藏起來的部位（張開的翅膀）用另一個姿勢來種
  if (spare) { const o = (k.solve || solve)(k, spare); for (let i = 0; i < n; i++) if (body.A[i * 4 + 3] < .16) for (const x of ['A', 'B', 'S']) body[x].set(o[x].slice(i * 4, i * 4 + 4), i * 4); }
  for (let i = 0; i < n; i++) {
    const a = at4(body.A, i), b = at4(body.B, i), ra = body.A[i * 4 + 3], rb = body.B[i * 4 + 3], l = len(sub(b, a)), small = l < .5; L.push([l, ra, rb]); sizes.push((ra + rb) * Math.PI * (l + ra + rb) / Math.sqrt(body.S[i * 4 + 3]));
    // 皮：毛和毛之間露出來的底色
    const COL = 16, rows = []; for (let q = 0; q <= 4; q++) rows.push([0, -Math.cos(q / 4 * Math.PI / 2), Math.sin(q / 4 * Math.PI / 2)]); const mids = small ? 0 : Math.max(2, Math.min(9, Math.round(l / 6))); for (let q = 1; q < mids; q++) rows.push([q / mids, 0, 1]); for (let q = 0; q <= 4; q++) rows.push([1, Math.sin(q / 4 * Math.PI / 2), Math.cos(q / 4 * Math.PI / 2)]);
    const first = S.at.length / 4; rows.forEach(([t, x, c]) => { for (let j = 0; j <= COL; j++) { const w = j / COL * Math.PI * 2, way = [x, Math.cos(w) * c, Math.sin(w) * c], s = land(body, i, t, way, K, masks), o = coat(where(i, t, way, s.p, s.n)), col = o.bare ? o.c : tint(o.c, -.04); S.at.push(i, t, 0, 0); S.way.push(...way, 0); S.col.push(byte(col[0]), byte(col[1]), byte(col[2]), byte(o.bare || 0)); } });
    for (let q = 0; q < rows.length - 1; q++) for (let j = 0; j < COL; j++) { const a0 = first + q * (COL + 1) + j, b0 = a0 + COL + 1; S.idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
  }
  // 毛：每一截照大小分，被別的部位包住的地方不用種
  const total = sizes.reduce((a, b) => a + b, 0), D = { at: [], way: [], how: [], col: [] }, more = k.dense || {};
  for (let i = 0; i < n; i++) {
    const [l, ra, rb] = L[i], base = parts[i].replace(/[LR]?\d?$/, ''), want = Math.round(hairs * sizes[i] / total * (more[base] || 1)), f = flow[base] ?? 1;
    for (let q = 0; q < want; q++) {
      const s = r() * (l + ra + rb) - ra, w = r() * Math.PI * 2; let t, way; if (s < 0 || s > l) { const c = Math.sqrt(r()), x = Math.sqrt(1 - c * c); t = s < 0 ? 0 : 1; way = [s < 0 ? -x : x, Math.cos(w) * c, Math.sin(w) * c]; } else { t = s / l; way = [0, Math.cos(w), Math.sin(w)]; }
      const { ax, s: sd, u } = frame(body, i), o = add(add(mul(ax, way[0]), u, way[1]), sd, way[2] / body.S[i * 4 + 3]), p0 = add([0, 1, 2].map((c) => lerp(body.A[i * 4 + c], body.B[i * 4 + c], t)), o, lerp(ra, rb, t)); let deep = false;
      for (let j = 0; j < n && !deep; j++) if (j !== i && ((masks[i * 2 + (j >> 5)] >>> (j & 31)) & 1)) { const a = at4(body.A, j), ba = sub(at4(body.B, j), a), z = at4(body.S, j); let v = sub(p0, a); v = add(v, z, dot(v, z) * (body.S[j * 4 + 3] - 1)); const h = clamp(dot(v, ba) / Math.max(dot(ba, ba), 1e-4)), rr = lerp(body.A[j * 4 + 3], body.B[j * 4 + 3], h); if (len(sub(v, mul(ba, h))) < rr * .72) deep = true; }
      if (deep && r() > .12) continue; const e = land(body, i, t, way, K, masks, HEAD.test(base) ? 3 : 1), c = coat(where(i, t, way, e.p, e.n), r); if (!c || c.bare || !(c.len > 0)) continue;
      const g = c.c, v = .5 + (r() - .5) * (c.vary ?? 1); D.at.push(i, t, c.flow ?? f, c.droop ?? k.droop ?? .25); D.way.push(...way, c.lean || 0); D.how.push(c.len * (.7 + r() * .6), (c.wide ?? .56) * (.8 + r() * .4), c.lift ?? .24, (c.skew ?? 0) + (r() - .5) * (c.mess ?? .5)); D.col.push(byte(g[0]), byte(g[1]), byte(g[2]), byte(v));
      if (c.also) for (const x of c.also) { D.at.push(i, t, x.flow ?? f, x.droop ?? 0); D.way.push(...way, 0); D.how.push(x.len, x.wide, x.lift, x.skew); D.col.push(...x.c.map(byte), 128); }
    }
  }
  const F = (a) => new Float32Array(a), patch = (q) => { const at = [], way = [], idx = [], m = 20; for (let y = 0; y <= m; y++) for (let x = 0; x <= m; x++) { at.push(q.part, 0, 0, 0); way.push(x / m * 2 - 1, y / m * 2 - 1, q.off ?? .15, 0); } for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const a = y * (m + 1) + x; idx.push(a, a + 1, a + m + 1, a + m + 1, a + 1, a + m + 2); } return { at: F(at), way: F(way), idx: new Uint16Array(idx) }; };
  return { masks, blend: K, blunt: k.blunt || 0, skin: { at: F(S.at), way: F(S.way), col: new Uint8Array(S.col), idx: new Uint16Array(S.idx) }, hair: { at: F(D.at), way: F(D.way), how: F(D.how), col: new Uint8Array(D.col) }, faces: faces.map(patch) };
}
