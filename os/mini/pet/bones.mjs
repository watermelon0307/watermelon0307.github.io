// 四隻腳的骨架。姿勢只寫「身體在哪、腳踩在哪、尾巴怎麼彎」，手肘膝蓋的位置由骨頭長度算出來，
// 所以腳不會忽長忽短，兩個姿勢之間也接得起來。x 往前、y 往上、z 是牠的右邊。
import { add, sub, mul, dot, cross, unit, len, lerp, RAD } from './math.mjs';

/** 兩段骨頭中間的關節：從 a 到 b，彎向 pole 那一側 */
export function joint(a, b, l1, l2, pole) {
  const d = sub(b, a), l = Math.min(Math.max(len(d), Math.abs(l1 - l2) + .3), l1 + l2 - .3), ax = unit(d), p = unit(sub(pole, mul(ax, dot(pole, ax)))), c = (l1 * l1 + l * l - l2 * l2) / (2 * l * l1), s = Math.sqrt(Math.max(0, 1 - c * c));
  return add(add(a, ax, l1 * c), p, l1 * s);
}
const turn = (v, yaw) => [v[0] * Math.cos(yaw) - v[2] * Math.sin(yaw), v[1], v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw)];

/** 每一截的名字，順序固定；毛色和花紋都照名字認 */
export const PARTS = ['rump', 'belly', 'chest', 'neck', 'skull', 'cheekL', 'cheekR', 'muzzle', 'chin', 'earL', 'earR', 'earL2', 'earR2', 'bladeL', 'bladeR', 'armL', 'armR', 'foreL', 'foreR', 'pawL', 'pawR', 'thighL', 'thighR', 'shinL', 'shinR', 'metaL', 'metaR', 'toeL', 'toeR', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'nose', 'tongue'];
const NO = Object.fromEntries(PARTS.map((n, i) => [n, i]));
const KNOTS = [['rump', 'belly'], ['belly', 'chest'], ['chest', 'neck'], ['rump', 'chest'], ['belly', 'neck'], ['neck', 'skull'], ['neck', 'cheekL'], ['neck', 'cheekR'], ['skull', 'cheekL'], ['skull', 'cheekR'], ['skull', 'muzzle'], ['muzzle', 'cheekL'], ['muzzle', 'cheekR'], ['muzzle', 'chin'], ['skull', 'chin'], ['chin', 'cheekL'], ['chin', 'cheekR'], ['cheekL', 'cheekR'], ['neck', 'chin'], ['muzzle', 'nose'], ['tail1', 'rump'], ['tail1', 'tail2'], ['tail2', 'tail3'], ['tail3', 'tail4'], ['tail4', 'tail5'], ['tail5', 'tail6'],
  ...['L', 'R'].flatMap((s) => [['skull', 'ear' + s], ['ear' + s, 'ear' + s + '2'], ['blade' + s, 'chest'], ['blade' + s, 'belly'], ['blade' + s, 'neck'], ['blade' + s, 'arm' + s], ['arm' + s, 'chest'], ['arm' + s, 'belly'], ['arm' + s, 'fore' + s], ['fore' + s, 'paw' + s], ['thigh' + s, 'rump'], ['thigh' + s, 'belly'], ['thigh' + s, 'shin' + s], ['shin' + s, 'meta' + s], ['meta' + s, 'toe' + s]])];
export const MASKS = (() => { const w = new Uint32Array(PARTS.length * 2), put = (a, b) => { const i = NO[a], j = NO[b]; w[i * 2 + (j >> 5)] |= 1 << (j & 31); w[j * 2 + (i >> 5)] |= 1 << (i & 31); }; PARTS.forEach((n) => put(n, n)); KNOTS.forEach(([a, b]) => put(a, b)); return w; })();

/** 姿勢 + 身材 → 每一截的位置。回傳 { A, B, S, joints }，A、B 是兩端和粗細，S 是側面方向和扁的程度 */
export function solve(k, p) {
  const roll = p.roll || 0, [yp, yc] = p.turn || [0, 0], sideOf = (y) => turn([0, Math.sin(roll), Math.cos(roll)], y), upOf = (y) => turn([0, Math.cos(roll), -Math.sin(roll)], y), side = sideOf(yc), back = sideOf(yp), v3 = (q) => [q[0], q[1], q[2] || 0], J = {}, out = { A: new Float32Array(PARTS.length * 4), B: new Float32Array(PARTS.length * 4), S: new Float32Array(PARTS.length * 4), J };
  const put = (name, a, b, r, s = side) => { const i = NO[name] * 4, [ra, rb, flat = 1] = r; out.A.set([...a, ra], i); out.B.set([...b, rb], i); out.S.set([...unit(s), 1 / flat], i); };
  const P = (J.hip = v3(p.hip)), Q = (J.mid = v3(p.mid)), C = (J.chest = v3(p.chest)), N = (J.neck = v3(p.neck)), H = (J.head = v3(p.head)), breath = 1 + (p.breath || 0), R = k.r, sw = (d) => [d[0] * breath, d[1] * breath, d[2]];
  put('rump', P, Q, R.rump, back); put('belly', Q, C, sw(R.belly), sideOf((yp + yc) / 2)); put('chest', C, N, sw(R.chest), side);
  // 頭：轉、低、歪
  const [yaw, nod, tilt = 0] = p.face, f = turn([Math.cos(nod), Math.sin(nod), 0], yaw + yc), s0 = turn([0, 0, 1], yaw + yc), u0 = cross(s0, f), hs = add(mul(s0, Math.cos(tilt)), u0, Math.sin(tilt)), hu = cross(hs, f), hd = k.head, at = (x, y, z) => add(add(add(H, f, x * hd.k), hu, y * hd.k), hs, z * hd.k), hr = (r) => [r[0] * hd.k, r[1] * hd.k, r[2]];
  J.f = f; J.u = hu; J.s = hs; J.at = at; put('neck', N, at(...hd.nape), R.neck);
  put('skull', at(...hd.skull[0]), at(...hd.skull[1]), hr(hd.skullR), hs); const jaw = (p.jaw || 0) * 4;
  put('muzzle', at(...hd.muzzle[0]), at(...hd.muzzle[1]), hr(hd.muzzleR), hs); put('chin', at(hd.chin[0][0], hd.chin[0][1] - jaw * .4, 0), at(hd.chin[1][0] - jaw * .3, hd.chin[1][1] - jaw, 0), hr(hd.chinR), hs);
  put('nose', at(...hd.nose[0]), at(...hd.nose[1]), hr(hd.noseR), hs); const lick = p.lick || 0; put('tongue', at(hd.chin[0][0], hd.chin[0][1] + 2 - jaw * .3, 0), at(hd.chin[1][0] + (hd.tongue || 5) * lick, hd.chin[1][1] + 2.4 - jaw * .8 - 3 * lick, 0), hr([1.6, 2, 1.1]), hs);
  for (const [n, z] of [['L', -1], ['R', 1]]) { const c = hd.cheek; put('cheek' + n, at(c[0][0], c[0][1], c[0][2] * z), at(c[1][0], c[1][1], c[1][2] * z), hr(hd.cheekR).map((r, i) => (i < 2 ? r * (1 + (p.cheek || 0)) : r)), hs); }
  // 耳朵：base 在頭上，ear 是 [往外倒, 往前轉] 的角度，第二節是垂下來或尖端
  for (const [n, z] of [['L', -1], ['R', 1]]) {
    const e = k.ear, w = p.ears?.[n] || p.ears?.both || [0, 0], out1 = e.out + (w[0] || 0), fwd = e.fwd + (w[1] || 0), base = at(e.at[0], e.at[1], e.at[2] * z), dir = (o, g) => add(add(mul(hu, Math.cos(o) * Math.cos(g)), hs, Math.sin(o) * z), f, Math.sin(g) * Math.cos(o)), d1 = unit(dir(out1, fwd)), tip = add(base, d1, e.len[0] * hd.k), face = unit(add(add(mul(f, Math.cos(e.open)), hs, Math.sin(e.open) * z), d1, -dot(add(mul(f, Math.cos(e.open)), hs, Math.sin(e.open) * z), d1)));
    put('ear' + n, base, tip, hr(e.r), face); const o2 = out1 + e.bend + (w[2] || 0), d2 = unit(dir(o2, fwd + (e.drop || 0))), face2 = unit(sub(face, mul(d2, dot(face, d2)))); put('ear' + n + '2', tip, add(tip, d2, e.len[1] * hd.k), hr(e.r2), face2); J['ear' + n] = tip;
  }
  // 前腳：肩胛到肩膀，肩膀到手肘，手肘到手腕，腳掌
  for (const [n, z] of [['L', -1], ['R', 1]]) {
    const q = p.fore[n], b = k.fore, fc = turn([1, 0, 0], yc), o = (v) => add(add(add(C, fc, v[0]), upOf(yc), v[1]), side, v[2] * z), top = o(b.blade), sh = o(b.shoulder), toe = [q[0], q[1], q[2] ?? b.z * z], lift = q[3] ?? 0, wrist = add(toe, turn([-Math.cos(b.paw[1] + lift) * b.paw[0], Math.sin(b.paw[1] + lift) * b.paw[0], 0], q[6] ?? yc)), far = len(sub(wrist, sh)), w2 = far > b.arm + b.fore - .5 ? add(sh, unit(sub(wrist, sh)), b.arm + b.fore - .5) : wrist, el = joint(sh, w2, b.arm, b.fore, add(turn([-1, q[4] ?? .1, 0], yc), side, z * (q[5] ?? .25))); el[1] = Math.max(el[1], R.fore[0]);
    J['sh' + n] = sh; J['el' + n] = el; J['wr' + n] = w2; J['toe' + n] = add(toe, sub(w2, wrist));
    put('blade' + n, top, sh, R.blade, side); put('arm' + n, sh, el, R.arm, side); put('fore' + n, el, w2, R.fore, side); put('paw' + n, w2, J['toe' + n], R.paw, side);
  }
  // 後腳：髖到膝，膝到跗，跗到腳掌
  for (const [n, z] of [['L', -1], ['R', 1]]) {
    const q = p.hind[n], b = k.hind, yf = q[6] ?? yp, hp = add(add(add(P, turn([1, 0, 0], yp), b.hip[0]), upOf(yp), b.hip[1]), back, b.hip[2] * z), toe = [q[0], q[1], q[2] ?? b.z * z], a = q[3] ?? b.meta[1], ball = add(toe, turn([-b.toe, 0, 0], yf)), hock = add(ball, turn([-Math.cos(a) * b.meta[0], Math.sin(a) * b.meta[0], 0], yf)), far = len(sub(hock, hp)), h2 = far > b.thigh + b.shin - .5 ? add(hp, unit(sub(hock, hp)), b.thigh + b.shin - .5) : hock, kn = joint(hp, h2, b.thigh, b.shin, add(turn([1, q[4] ?? .15, 0], yp), back, z * (q[5] ?? .3))); kn[1] = Math.max(kn[1], R.shin[0]);
    J['hip' + n] = hp; J['knee' + n] = kn; J['hock' + n] = h2; const dd = sub(h2, hock); J['foot' + n] = add(toe, dd);
    put('thigh' + n, hp, kn, R.thigh, back); put('shin' + n, kn, h2, R.shin, back); put('meta' + n, h2, add(ball, dd), R.meta, back); put('toe' + n, add(ball, dd), add(toe, dd), R.toe, back);
  }
  // 尾巴：每一節接著上一節彎。tail 是 [往上的角度, 往旁邊的角度] 的清單
  let t0 = add(add(P, turn([1, 0, 0], yp), k.tail.at[0]), upOf(yp), k.tail.at[1]), T = k.tail, m = 6;
  for (let i = 0; i < m; i++) { const [e, y = 0] = p.tail[i], d = [-Math.cos(e) * Math.cos(y), Math.sin(e), -Math.cos(e) * Math.sin(y)], l = T.len / m, t1 = add(t0, d, l), r = (q) => lerp(T.r[0], T.r[1], q / m) * (T.fat ? 1 + T.fat * Math.sin(Math.PI * q / m) : 1); put('tail' + (i + 1), t0, t1, [r(i), r(i + 1), 1], [Math.sin(y), 0, Math.cos(y)]); t0 = t1; }
  J.tip = t0; return out;
}
/** 兩個姿勢中間 */
export function between(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b; const v = (x, y) => { if (typeof x === 'number' || typeof y === 'number') return lerp(x ?? 0, y ?? 0, t); if (Array.isArray(x)) { const n = Math.max(x.length, y?.length || 0), o = []; for (let i = 0; i < n; i++) o.push(x[i] == null && y?.[i] == null ? undefined : x[i] == null ? y[i] : y?.[i] == null ? x[i] : v(x[i], y[i])); return o; } if (x && y) { const o = {}; for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) o[k] = v(x[k], y[k]); return o; } return t < .5 ? x : y; }; return v(a, b);
}
/** 把一節一節的角度寫短一點：起點、終點、往旁邊擺多少 */
export const tail = (from, to, sway = 0, curl = 0) => Array.from({ length: 6 }, (_, i) => [lerp(from, to, i / 5) * RAD, (sway * (i + 1) / 6 + curl * i / 5) * RAD]);
