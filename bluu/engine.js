'use strict';
/* 布嚕 BLUU · 數學工具：向量、四元數、矩陣、緩動、隨機 */
const PI = Math.PI, TAU = PI * 2, DEG = PI / 180;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const wrapAng = a => { a = (a + PI) % TAU; return (a < 0 ? a + TAU : a) - PI; };
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
/* 可重複的假隨機，佈景擺放用 */
const seeded = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

/* 緩動曲線 */
const ease = {
  lin: t => t,
  io: t => t * t * (3 - 2 * t),
  i: t => t * t,
  o: t => 1 - (1 - t) * (1 - t),
  o3: t => 1 - Math.pow(1 - t, 3),
  back: t => { const c = 1.9; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; },
  soft: t => { const c = 1.0; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; },
  el: t => t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -9 * t) * Math.sin((t * 8 - .75) * TAU / 3) + 1,
  bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; }
};
/* 關鍵影格取樣：k=[[時間,值,緩動?],...]，緩動寫在「到達」的那一格 */
const kf = (t, k) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t < k[i][0]) {
    const a = k[i - 1], b = k[i], u = (t - a[0]) / (b[0] - a[0]);
    return a[1] + (b[1] - a[1]) * (ease[b[2] || 'io'])(u);
  }
  return k[k.length - 1][1];
};
/* 梯形包絡：a→b 升起，c→d 收回 */
const env = (t, a, b, c, d) => t <= a || t >= d ? 0 : t < b ? ease.io((t - a) / (b - a)) : t > c ? ease.io((d - t) / (d - c)) : 1;
const osc = (t, f = 1, p = 0) => Math.sin((t * f + p) * TAU);

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};

/* 四元數 [x,y,z,w] */
const Q = {
  id: () => [0, 0, 0, 1],
  axis: (a, r) => { const s = Math.sin(r / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(r / 2)]; },
  x: r => [Math.sin(r / 2), 0, 0, Math.cos(r / 2)],
  y: r => [0, Math.sin(r / 2), 0, Math.cos(r / 2)],
  z: r => [0, 0, Math.sin(r / 2), Math.cos(r / 2)],
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  mulAll: (...q) => q.reduce((a, b) => Q.mul(a, b)),
  inv: q => [-q[0], -q[1], -q[2], q[3]],
  norm: q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
  rot: (q, v) => {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
  },
  /* 偏航→俯仰→翻滾 */
  ypr: (y, p, r) => Q.mul(Q.mul(Q.y(y), Q.x(p)), Q.z(r)),
  from: (a, b) => { /* 由單位向量 a 轉到 b 的最短旋轉 */
    const d = V.dot(a, b);
    if (d < -.99999) { const c = Math.abs(a[0]) > .9 ? [0, 1, 0] : [1, 0, 0]; return Q.axis(V.norm(V.cross(a, c)), PI); }
    const c = V.cross(a, b); return Q.norm([c[0], c[1], c[2], 1 + d]);
  },
  slerp: (a, b, t) => {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
    if (d < 0) { d = -d; s = -1; }
    if (d > .9995) return Q.norm([lerp(a[0], b[0] * s, t), lerp(a[1], b[1] * s, t), lerp(a[2], b[2] * s, t), lerp(a[3], b[3] * s, t)]);
    const o = Math.acos(d), k = 1 / Math.sin(o), p = Math.sin((1 - t) * o) * k, q = Math.sin(t * o) * k * s;
    return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q, a[3] * p + b[3] * q];
  },
  /* 由三軸（單位正交）得到四元數 */
  basis: (x, y, z) => {
    const t = x[0] + y[1] + z[2]; let s;
    if (t > 0) { s = .5 / Math.sqrt(t + 1); return [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, .25 / s]; }
    if (x[0] > y[1] && x[0] > z[2]) { s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return [.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
    if (y[1] > z[2]) { s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, .25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
    s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, .25 * s, (x[1] - y[0]) / s];
  }
};

/* 4x4 矩陣，欄優先 */
const M = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  trs: (t, q, s = 1, o = new Float32Array(16)) => {
    const sx = s.length ? s[0] : s, sy = s.length ? s[1] : s, sz = s.length ? s[2] : s;
    const x = q[0], y = q[1], z = q[2], w = q[3];
    o[0] = (1 - 2 * (y * y + z * z)) * sx; o[1] = 2 * (x * y + z * w) * sx; o[2] = 2 * (x * z - y * w) * sx; o[3] = 0;
    o[4] = 2 * (x * y - z * w) * sy; o[5] = (1 - 2 * (x * x + z * z)) * sy; o[6] = 2 * (y * z + x * w) * sy; o[7] = 0;
    o[8] = 2 * (x * z + y * w) * sz; o[9] = 2 * (y * z - x * w) * sz; o[10] = (1 - 2 * (x * x + y * y)) * sz; o[11] = 0;
    o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1; return o;
  },
  mul: (a, b, o = new Float32Array(16)) => {
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  inv: m => { /* 一般反矩陣 */
    const o = new Float32Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, n, p, q, r] = m;
    const A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g;
    const G = i * p - j * n, H = i * q - k * n, I = i * r - l * n, J = j * q - k * p, K = j * r - l * p, L = k * r - l * q;
    const t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
    o[0] = (f * L - g * K + h * J) * t; o[1] = (c * K - b * L - d * J) * t; o[2] = (p * F - q * E + r * D) * t; o[3] = (k * E - j * F - l * D) * t;
    o[4] = (g * I - e * L - h * H) * t; o[5] = (a * L - c * I + d * H) * t; o[6] = (q * C - n * F - r * B) * t; o[7] = (i * F - k * C + l * B) * t;
    o[8] = (e * K - f * I + h * G) * t; o[9] = (b * I - a * K - d * G) * t; o[10] = (n * E - p * C + r * A) * t; o[11] = (j * C - i * E - l * A) * t;
    o[12] = (f * H - e * J - g * G) * t; o[13] = (a * J - b * H + c * G) * t; o[14] = (p * B - n * D - q * A) * t; o[15] = (i * D - j * B + k * A) * t;
    return o;
  },
  pt: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]],
  dir: (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]],
  persp: (fy, as, n, f, ox = 0, oy = 0) => { /* ox、oy：畫面主點位移，讓面板打開時角色不被擋住 */
    const t = 1 / Math.tan(fy / 2);
    return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, ox, oy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  },
  ortho: (l, r, b, t, n, f) => new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]),
  look: (e, c, u = [0, 1, 0]) => {
    const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(u, z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]);
  }
};

/* 顏色 */
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const lin = c => c.map(v => Math.pow(v, 2.2));
const hexLin = h => lin(hex(h));
const mixc = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t) * 255).toString(16).padStart(2, '0')).join(''); };

/* 布嚕 BLUU · 造型工具：圓角方塊、膠囊、車床、管狀，以及「黏土融合」用的距離場網格化 */

/* —— 距離場基本形 —— */
const D = {
  ell: (x, y, z, a, b, c) => {
    const px = x / a, py = y / b, pz = z / c, k0 = Math.sqrt(px * px + py * py + pz * pz);
    const qx = px / a, qy = py / b, qz = pz / c, k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
  },
  sph: (x, y, z, r) => Math.sqrt(x * x + y * y + z * z) - r,
  /* 兩端半徑可不同的膠囊 */
  cap: (x, y, z, a, b, r0, r1) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r0 + (r1 - r0) * h);
  },
  box: (x, y, z, a, b, c, r) => {
    const qx = Math.abs(x) - a + r, qy = Math.abs(y) - b + r, qz = Math.abs(z) - c + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
  },
  smin: (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k); return b + (a - b) * h - k * h * (1 - h); }
};

/* 表面網格化（surface nets），再把頂點貼回真正的表面，得到黏土般平順的模型 */
// Both the offline asset tools and the app run the same construction passes.
// Only the app hands control back to the browser between passes.
function runSetup(steps) {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
function sdfMesh(f, mn, mx, h, relax = 2) {
  return runSetup(meshPasses(f, mn, mx, h, relax));
}
function* meshPasses(f, mn, mx, h, relax = 2) {
  const nx = Math.ceil((mx[0] - mn[0]) / h) + 1, ny = Math.ceil((mx[1] - mn[1]) / h) + 1, nz = Math.ceil((mx[2] - mn[2]) / h) + 1;
  const g = new Float32Array(nx * ny * nz), B = 4, half = h * B * .5, diag = half * 1.7321 * 2.1;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const c = f(mn[0] + bx * h + half, mn[1] + by * h + half, mn[2] + bz * h + half), far = Math.abs(c) > diag;
    for (let z = bz; z < Math.min(bz + B, nz); z++) for (let y = by; y < Math.min(by + B, ny); y++) for (let x = bx; x < Math.min(bx + B, nx); x++)
      g[x + nx * (y + ny * z)] = far ? c : f(mn[0] + x * h, mn[1] + y * h, mn[2] + z * h);
  }
  yield 'surface';
  // Adjacent cells share four corners. As x advances, carry the upper
  // x bits (1,3,5,7) into the lower ones and sample the new column only.
  const vi = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], quads = [];
  const stride=nx*ny, st = [1, nx, stride];
  const o = [0,1,nx,nx+1,stride,stride+1,stride+nx,stride+nx+1];
  const E = [0,1,2,3,4,5,6,7,0,2,1,3,4,6,5,7,0,4,1,5,2,6,3,7];
  const column = b => (g[b]<0?2:0) | (g[b+nx]<0?8:0)
    | (g[b+stride]<0?32:0) | (g[b+stride+nx]<0?128:0);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) {
    const row = (y + z * ny) * nx;
    let m = column(row);
    for (let x = 0; x < nx - 1; x++) {
      const b = row+x;
      m = ((m & 0xaa) >> 1) | column(b+1);
      if (m === 0 || m === 255) continue;
      let sx=0,sy=0,sz=0,n=0;
      for(let k=0;k<E.length;k+=2) {
        const i=E[k],j=E[k+1];
        if(!(((m>>i)^(m>>j))&1)) continue;
        const a=g[b+o[i]], c=g[b+o[j]], t=a/(a-c);
        sx+=(i&1)+((j&1)-(i&1))*t;
        sy+=(i>>1&1)+((j>>1&1)-(i>>1&1))*t;
        sz+=(i>>2)+((j>>2)-(i>>2))*t;
        n++;
      }
      vi[b]=P.length/3;
      P.push(mn[0]+(x+sx/n)*h,mn[1]+(y+sy/n)*h,mn[2]+(z+sz/n)*h);
      // The three other cells of every quad precede b in traversal order.
      if(x && y && z) for(let a=0;a<3;a++) if((m^(m>>(1<<a)))&1) {
        const u=st[(a+1)%3],v=st[(a+2)%3];
        const j=vi[b-u],k=vi[b-u-v],l=vi[b-v];
        if(j>=0 && k>=0 && l>=0) quads.push(vi[b],j,k,l);
      }
    }
  }
  yield 'surface';
  const nv = P.length / 3, N = new Array(P.length), e = h * .25;
  const project = () => {
    for (let i = 0; i < nv; i++) for (let k = 0; k < 2; k++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], d = f(x, y, z);
      const a = (f(x + e, y, z) - f(x - e, y, z)) / (2 * e), b = (f(x, y + e, z) - f(x, y - e, z)) / (2 * e), c = (f(x, y, z + e) - f(x, y, z - e)) / (2 * e), l = a * a + b * b + c * c || 1;
      P[i * 3] -= d * a / l; P[i * 3 + 1] -= d * b / l; P[i * 3 + 2] -= d * c / l;
      if (k) { const s = 1 / Math.sqrt(l); N[i * 3] = a * s; N[i * 3 + 1] = b * s; N[i * 3 + 2] = c * s; }
    }
  };
  yield 'surface';
  project();
  // A flat face list and a compressed row per vertex keep the temporary
  // smoothing graph off the object heap. Each corner contributes exactly
  // two edges. Keep forward edges before reverse edges, including repeats,
  // so sums round in the same order as the original per-vertex lists.
  const offsets = new Uint32Array(nv + 1);
  for (let i = 0; i < quads.length; i++) offsets[quads[i] + 1] += 2;
  for (let i = 1; i <= nv; i++) offsets[i] += offsets[i - 1];
  const cursor = offsets.slice(), adjacent = new Uint32Array(offsets[nv]);
  for (let i = 0; i < quads.length; i++) {
    const j = (i & 3) === 3 ? i - 3 : i + 1;
    adjacent[cursor[quads[i]]++] = quads[j] * 3;
  }
  for (let i = 0; i < quads.length; i++) {
    const j = (i & 3) === 3 ? i - 3 : i + 1;
    adjacent[cursor[quads[j]]++] = quads[i] * 3;
  }
  const original = new Float64Array(P.length);
  for (let r = 0; r < relax; r++) {
    original.set(P);
    for (let i = 0; i < nv; i++) {
      const begin = offsets[i], end = offsets[i + 1], degree = end - begin;
      if (!degree) continue;
      let sx = 0, sy = 0, sz = 0;
      for (let edge = begin; edge < end; edge++) {
        const p = adjacent[edge];
        sx += original[p];
        sy += original[p + 1];
        sz += original[p + 2];
      }
      const p = i * 3;
      P[p] = lerp(original[p], sx / degree, .7);
      P[p + 1] = lerp(original[p + 1], sy / degree, .7);
      P[p + 2] = lerp(original[p + 2], sz / degree, .7);
    }
    yield 'surface';
    project();
  }
  yield 'surface';
  // Split along the shorter diagonal. Use the sum of the four vertex
  // normals to pick the winding, without allocating temporary vectors.
  for (let q = 0; q < quads.length; q += 4) {
    const a=quads[q]*3,b=quads[q+1]*3,c=quads[q+2]*3,d=quads[q+3]*3;
    const x=P[c]-P[a], y=P[c+1]-P[a+1], z=P[c+2]-P[a+2];
    const u=P[d]-P[b], v=P[d+1]-P[b+1], w=P[d+2]-P[b+2];
    const dot = (y*w-z*v)*(N[a]+N[b]+N[c]+N[d])
              + (z*u-x*w)*(N[a+1]+N[b+1]+N[c+1]+N[d+1])
              + (x*v-y*u)*(N[a+2]+N[b+2]+N[c+2]+N[d+2]);
    const i=quads[q],j=quads[q+(dot<0?3:1)],k=quads[q+2],l=quads[q+(dot<0?1:3)];
    if(Math.hypot(x,y,z)<Math.hypot(u,v,w)) I.push(i,j,k,i,k,l);
    else I.push(j,k,l,j,l,i);
  }
  return { p: P, n: N, i: I };
}

/* —— 參數化零件 —— */
const Part = {
  box(w, h, d, r = .05, s = 3, top = false) {
    const H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0], H[1], H[2]) * .999;
    const ax = H.map(a => { const o = []; for (let i = 0; i <= s; i++) o.push(-a + r - r * Math.tan((1 - i / s) * PI / 4)); return o.concat(o.map(v => -v).reverse()); });
    const p = [], n = [], idx = [], c = 2 * s + 2;
    for (let k = 0; k < 3; k++) for (const sg of [-1, 1]) {
      if (top && (k !== 1 || sg < 0)) continue;
      const u = (k + 1) % 3, v = (k + 2) % 3, b = p.length / 3;
      for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) {
        const q = []; q[k] = sg * H[k]; q[u] = ax[u][i]; q[v] = ax[v][j];
        const t = q.map((x, a) => clamp(x, r - H[a], H[a] - r)), m = V.norm(V.sub(q, t));
        p.push(t[0] + m[0] * r, t[1] + m[1] * r, t[2] + m[2] * r); n.push(m[0], m[1], m[2]);
      }
      for (let j = 0; j < c - 1; j++) for (let i = 0; i < c - 1; i++) {
        const a = b + j * c + i; sg > 0 ? idx.push(a, a + 1, a + c + 1, a, a + c + 1, a + c) : idx.push(a, a + c + 1, a + 1, a, a + c, a + c + 1);
      }
    }
    return { p, n, i: idx };
  },
  /* 只有上表面的圓邊磚片：地板、桌面用 */
  tile(w, d, r = .03, s = 1) {
    const tile = Part.box(w, r * 4, d, r, s, true);
    for(let i=1;i<tile.p.length;i+=3) tile.p[i]-=r*2;
    return tile;
  },
  /* 帶貼圖座標的卡片，正面朝 +Z */
  card(w, h, nx = 1, ny = 1, fn) { const p = [], n = [], i = [], uv = []; for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { const a = (x / nx - .5) * w, b = (y / ny - .5) * h, z = fn ? fn(a, b) : 0, e = .01; p.push(a, b, z); n.push(...(fn ? V.norm([(fn(a - e, b) - fn(a + e, b)) / (2 * e), (fn(a, b - e) - fn(a, b + e)) / (2 * e), 1]) : [0, 0, 1])); uv.push(x / nx, y / ny); } for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const a = y * (nx + 1) + x; i.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); } return { p, n, i, uv }; },
  /* 輪廓旋轉成形；輪廓點 [半徑,高度]，由下往上 */
  lathe(pr, seg = 28) {
    const p = [], n = [], i = [], m = pr.length;
    for (let k = 0; k < m; k++) {
      const a = pr[Math.max(k - 1, 0)], b = pr[Math.min(k + 1, m - 1)]; let nr = b[1] - a[1], ny = a[0] - b[0]; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
      if (pr[k][0] < 1e-4 && (k === 0 || k === m - 1)) { nr = 0; ny = k ? 1 : -1; }
      for (let s = 0; s <= seg; s++) { const t = s / seg * TAU, c = Math.sin(t), d = Math.cos(t); p.push(pr[k][0] * c, pr[k][1], pr[k][0] * d); n.push(nr * c, ny, nr * d); }
    }
    for (let k = 0; k < m - 1; k++) for (let s = 0; s < seg; s++) { const a = k * (seg + 1) + s; i.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
    return { p, n, i };
  },
  /* 圓角圓柱，底部在 y=0 */
  cyl(r0, r1, h, b = .03, seg = 28) {
    b = Math.min(b, h / 2 * .99, Math.min(r0, r1) * .98); const pr = [[0, 0], [r0 - b, 0]], c = 4;
    for (let k = 0; k <= c; k++) { const t = k / c * PI / 2; pr.push([r0 - b + b * Math.sin(t), b - b * Math.cos(t)]); }
    for (let k = 0; k <= c; k++) { const t = k / c * PI / 2; pr.push([r1 - b + b * Math.cos(t), h - b + b * Math.sin(t)]); }
    pr.push([r1 - b, h], [0, h]); return Part.lathe(pr, seg);
  },
  ball(a, b = a, c = a, seg = 24) {
    const p = [], n = [], i = [], r = Math.max(8, seg >> 1);
    for (let k = 0; k <= r; k++) for (let s = 0; s <= seg; s++) {
      const u = k / r * PI, t = s / seg * TAU, x = Math.sin(u) * Math.sin(t), y = -Math.cos(u), z = Math.sin(u) * Math.cos(t), m = V.norm([x / a, y / b, z / c]);
      p.push(x * a, y * b, z * c); n.push(m[0], m[1], m[2]);
    }
    for (let k = 0; k < r; k++) for (let s = 0; s < seg; s++) { const a = k * (seg + 1) + s; i.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
    return { p, n, i };
  },
  torus(R, r, a0 = 0, a1 = TAU, sr = 36, sc = 14, ry = r) {
    const p = [], n = [], i = [];
    for (let k = 0; k <= sr; k++) for (let s = 0; s <= sc; s++) {
      const t = lerp(a0, a1, k / sr), u = s / sc * TAU, c = Math.cos(u), d = Math.sin(u);
      p.push((R + r * c) * Math.sin(t), ry * d, (R + r * c) * Math.cos(t)); const m = V.norm([c / r, d / ry, 0]); n.push(m[0] * Math.sin(t), m[1], m[0] * Math.cos(t));
    }
    for (let k = 0; k < sr; k++) for (let s = 0; s < sc; s++) { const a = k * (sc + 1) + s; i.push(a, a + sc + 1, a + sc + 2, a, a + sc + 2, a + 1); }
    return { p, n, i };
  },
  /* 沿路徑的軟管，兩端圓頭；r 可為函式 */
  tube(pts, r = .03, seg = 10, smoothN = 4) {
    const path = [], R = typeof r === 'function' ? r : () => r;
    if (pts.length < 3) smoothN = 1;
    for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < smoothN; s++) {
      const t = s / smoothN, a = pts[Math.max(k - 1, 0)], b = pts[k], c = pts[k + 1], d = pts[Math.min(k + 2, pts.length - 1)];
      path.push([0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
    path.push(pts[pts.length - 1]);
    const m = path.length, p = [], n = [], i = []; let T0 = V.norm(V.sub(path[1], path[0])), U = V.norm(V.cross(Math.abs(T0[1]) > .9 ? [1, 0, 0] : [0, 1, 0], T0));
    const ring = (c, T, U, W, rad, off, k) => { for (let s = 0; s <= seg; s++) { const t = s / seg * TAU, d = V.add(V.mul(U, Math.cos(t)), V.mul(W, Math.sin(t))), nn = V.norm(V.add(V.mul(d, Math.cos(k)), V.mul(T, Math.sin(k)))); p.push(...V.add(V.add(c, V.mul(d, rad * Math.cos(k))), V.mul(T, rad * Math.sin(k)))); n.push(...nn); } };
    let rings = 0; const cap = 4;
    for (let k = 0; k < m; k++) {
      const T = V.norm(V.sub(path[Math.min(k + 1, m - 1)], path[Math.max(k - 1, 0)])); const q = Q.from(T0, T); U = Q.rot(q, U); T0 = T; const W = V.cross(T, U), rad = R(k / (m - 1));
      if (k === 0) for (let c = 0; c < cap; c++) { ring(path[k], T, U, W, rad, 0, -PI / 2 + c / cap * PI / 2); rings++; }
      ring(path[k], T, U, W, rad, 0, 0); rings++;
      if (k === m - 1) for (let c = 1; c <= cap; c++) { ring(path[k], T, U, W, rad, 0, c / cap * PI / 2); rings++; }
    }
    for (let k = 0; k < rings - 1; k++) for (let s = 0; s < seg; s++) { const a = k * (seg + 1) + s; i.push(a, a + 1, a + seg + 2, a, a + seg + 2, a + seg + 1); }
    return { p, n, i };
  },
  /* 起伏地面 */
  ground(w, d, nx, nz, fn = () => 0) {
    const p = [], n = [], i = [];
    for (let z = 0; z <= nz; z++) for (let x = 0; x <= nx; x++) {
      const a = (x / nx - .5) * w, b = (z / nz - .5) * d, e = .05; p.push(a, fn(a, b), b);
      n.push(...V.norm([(fn(a - e, b) - fn(a + e, b)) / (2 * e), 1, (fn(a, b - e) - fn(a, b + e)) / (2 * e)]));
    }
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const a = z * (nx + 1) + x; i.push(a, a + nx + 1, a + nx + 2, a, a + nx + 2, a + 1); }
    return { p, n, i };
  },
  sdf: sdfMesh
};

/* 組件堆疊器：把零件加進同一個網格。選項：rot 角度、gloss 光澤、emi 自發光、sheen 絨感、wind 隨風、scale */
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.w = []; this.b = []; this.uv = []; this.T = null; }
  // 各種家具沿用房間內的原始網格、材質與鉸鏈。分段只發生在初始化時。
  section(piece){
    (this.sections??=[]).push({v:this.p.length/3,i:this.i.length,piece})
  }
  partition(push){
    if (!this.sections) { push(this,''); return }
    // Most pieces are built in their own turn. Avoid slicing all attribute
    // arrays and rebasing a zero offset just to give one mesh its name.
    const first=this.sections[0];
    if (this.sections.length===1 && !first.v && !first.i) {
      if(this.i.length) push(this, first.piece);
      return;
    }
    this.section('');
    let start={v:0,i:0,piece:''};
    for(const next of this.sections){
      if(next.i>start.i){
        const part=new Geo();
        for(const [key,k] of [['p',3],['n',3],['c',4],['m',4],['uv',2]]){
          part[key]=this[key].slice(start.v*k,next.v*k)
        }
        part.i=this.i.slice(start.i,next.i).map(i=>i-start.v);
        push(part,start.piece)
      }
      start=next
    }
  }
  /* 在 fn 內加入的零件都套用同一個擺放變換 */
  group(at, rot, fn, s = 1) { const o = this.T, t = M.trs(at, Q.ypr((rot[1] || 0) * DEG, (rot[0] || 0) * DEG, (rot[2] || 0) * DEG), s); this.T = o ? M.mul(o, t) : t; fn(this); this.T = o; return this; }
  add(part, at = [0, 0, 0], col = '#ffffff', o = {}) {
    const r=o.rot, q=o.q || (r && Q.ypr(r[1]*DEG, r[0]*DEG, r[2]*DEG));
    const s = o.scale || 1, S = s.length ? s : [s, s, s];
    const base = this.p.length / 3, nv = part.p.length / 3, cf = typeof col === 'function' ? col : null, C = cf ? null : hex(col), T = this.T;
    if (!cf && !q && o.bone === undefined && typeof o.wind !== 'function') {
      this.staticPart(part, at, S, C, o);
    } else for (let k = 0; k < nv; k++) {
      const lp = [part.p[k * 3], part.p[k * 3 + 1], part.p[k * 3 + 2]], ln = [part.n[k * 3], part.n[k * 3 + 1], part.n[k * 3 + 2]];
      const point=[lp[0]*S[0],lp[1]*S[1],lp[2]*S[2]],normal=[ln[0]/S[0],ln[1]/S[1],ln[2]/S[2]];
      let P = V.add(q ? Q.rot(q, point) : point, at), N = V.norm(q ? Q.rot(q, normal) : normal);
      if (T) { P = M.pt(T, P); N = V.norm(M.dir(T, N)); }
      this.p.push(P[0], P[1], P[2]); this.n.push(N[0], N[1], N[2]);
      const c = cf ? hex(cf(P, N, lp)) : C; this.c.push(c[0], c[1], c[2], o.gloss || 0);
      this.m.push(o.emi || 0, o.sheen === undefined ? .5 : o.sheen, o.outside ? 0 : 1, typeof o.wind === 'function' ? o.wind(P) : o.wind || 0);
      if (typeof o.bone === 'function') this.addWeights(o.bone(P, lp));
      else if (o.bone !== undefined) {
        this.b.push(o.bone, 0, 0, 0);
        this.w.push(1, 0, 0, 0);
      }
    }
    if (part.uv) this.uv.push(...part.uv);
    for (const k of part.i) this.i.push(base + k);
    return this;
  }
  // Retain the four strongest influences in stable order. Equal weights
  // must keep their original order when packed to bytes for the GPU.
  addWeights(list) {
    let a,b,c,d;
    for (const entry of list) {
      if (!a || entry[1]>a[1]) { d=c; c=b; b=a; a=entry }
      else if (!b || entry[1]>b[1]) { d=c; c=b; b=entry }
      else if (!c || entry[1]>c[1]) { d=c; c=entry }
      else if (!d || entry[1]>d[1]) d=entry
    }
    const wa=a?a[1]:0,wb=b?b[1]:0,wc=c?c[1]:0,wd=d?d[1]:0;
    const total=wa+wb+wc+wd||1;
    this.b.push(a?a[0]:0,b?b[0]:0,c?c[0]:0,d?d[0]:0);
    this.w.push(wa/total,wb/total,wc/total,wd/total);
  }
  // Most room vertices have constant material and no local rotation.
  // Write these directly. Only the parent transform can change direction.
  staticPart(part, at, S, C, o) {
    const {p,n}=part,T=this.T;
    const gloss=o.gloss||0,emi=o.emi||0,sheen=o.sheen===undefined ? .5 : o.sheen;
    const indoors=o.outside?0:1,wind=o.wind||0;
    for(let i=0;i<p.length;i+=3) {
      const x=p[i]*S[0]+at[0],y=p[i+1]*S[1]+at[1],z=p[i+2]*S[2]+at[2];
      let a=n[i]/S[0],b=n[i+1]/S[1],c=n[i+2]/S[2];
      const length=Math.hypot(a,b,c)||1;
      a/=length; b/=length; c/=length;
      if (T) {
        const v=M.pt(T,[x,y,z]),u=V.norm(M.dir(T,[a,b,c]));
        this.p.push(v[0],v[1],v[2]); this.n.push(u[0],u[1],u[2]);
      } else {
        this.p.push(x,y,z); this.n.push(a,b,c);
      }
      this.c.push(C[0],C[1],C[2],gloss);
      this.m.push(emi,sheen,indoors,wind);
    }
  }
  detail(o,base,cap) {
    const v=o&&o.seg||base;
    return Geo.scenery?Math.min(v,cap):v
  }
  box(at, sz, r, col, o) { return this.add(Part.box(sz[0], sz[1], sz[2], r, this.detail(o,3,1)), at, col, o); }
  ball(at, r, col, o) { return this.add(r.length ? Part.ball(r[0], r[1], r[2], this.detail(o,24,14)) : Part.ball(r, r, r, this.detail(o,24,14)), at, col, o); }
  cyl(at, r0, r1, h, b, col, o) { return this.add(Part.cyl(r0, r1, h, b, this.detail(o,28,19)), at, col, o); }
  lathe(at, pr, col, o) { return this.add(Part.lathe(pr, this.detail(o,28,19)), at, col, o); }
  torus(at, R, r, col, o = {}) { return this.add(Part.torus(R, r, o.a0 || 0, o.a1 === undefined ? TAU : o.a1, o.sr || 36, o.sc || 14, o.ry || r), at, col, o); }
  tube(pts, r, col, o) { return this.add(Part.tube(pts, r, this.detail(o,10,8), o && o.sm || 4), [0, 0, 0], col, o); }
  cap(a, b, r0, r1, col, o) { return this.add(Part.tube([a, b], t => lerp(r0, r1, t), this.detail(o,14,9), 1), [0, 0, 0], col, o); }
  sdf(f, mn, mx, h, col, o) { return this.add(sdfMesh(f, mn, mx, h, 1), o && o.at || [0, 0, 0], col, o); }
  get count() { return this.p.length / 3; }
  bounds() {
    const c=[0,0,0],half=[0,0,0],p=this.p;
    if(!p.length)return {c,half,r:0};
    const a=[Infinity,Infinity,Infinity],b=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<p.length;i++){
      const k=i%3;a[k]=Math.min(a[k],p[i]);b[k]=Math.max(b[k],p[i])
    }
    for(let k=0;k<3;k++){c[k]=(a[k]+b[k])*.5;half[k]=(b[k]-a[k])*.5}
    let r2=0;
    for(let i=0;i<p.length;i+=3){
       const x=p[i]-c[0],y=p[i+1]-c[1],z=p[i+2]-c[2];
       r2=Math.max(r2,x*x+y*y+z*z)
    }
    return {c,r:Math.sqrt(r2),half}
  }
}

/* 布嚕 BLUU · 著色器：霧面軟膠／黏土材質、接觸變硬的柔和陰影、環境光遮蔽、後製 */
const NB = 64; /* 骨骼上限 */

// Shared by the staged loader and the renderer. Always request the
// actual scene canvas, never a second test context or a hidden surface.
function openStageGL(canvas) {
  return canvas.getContext('webgl2', { antialias: false, alpha: canvas.id==='gl', powerPreference: 'high-performance', preserveDrawingBuffer: false });
}

const GLSL_VERT = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNor;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aMat;
uniform mat4 uVP; uniform vec4 uBend; uniform float uTime;
#ifdef SKIN
#ifdef REPLAY
uniform bool uPosed;
#endif
layout(location=4) in vec4 aBi; layout(location=5) in vec4 aBw;
uniform vec4 uB[${NB * 3}];
uniform vec4 uFit[13]; // 頸口 24 個方向、下襬、袖長和側袋受力點
float seam(int i){return uFit[i/4][i%4];}
float easeRadius(float y,vec2 sc){
  // 布嚕上身的徑向剖面擬合，低於腰身保持原始版型。
  float t=clamp((y-.62)*5.,-.945,1.1);
  vec3 r=vec3(.22851,.26520,.22647)+t*(vec3(-.07046,-.05324,-.05553)+t*(vec3(-.027,-.00602,-.02106)+t*(vec3(.02780,.02219,.02196)+t*vec3(-.00682,-.023,-.00918))));
  return mix(mix(r.z,r.x,.5+.5*sc.y),r.y,sc.x*sc.x);
}
vec3 fitChest(vec3 v){
  vec2 d=v.xz-vec2(0.,.02),sc=d/max(.001,length(d));
  float a=fract(atan(sc.x,sc.y)*.15915494309)*24.;
  int i=min(int(a),23);
  float k=mix(seam(i),seam((i+1)%24),fract(a));
  float hem=uFit[6].x+.056*sc.x*sc.x+(.525-uFit[6].x)*pow(max(0.,-sc.y),7.);
  float neck=.791-.063*pow(max(sc.y,0.),3.);
  float u=clamp((v.y-hem)/(neck-hem),0.,1.);
  float y=v.y-k*u;
  v.xz+=sc*(easeRadius(y,sc)-easeRadius(v.y,sc)+.038*k*u);
  v.y=y;
  return v;
}
uniform vec4 uSoft; /* 地面高度、外擴、柔軟厚度 */
/* 後腿：大腿橢圓球＋小腿＋帶三趾的腳掌融成一體，頂點直接貼到這個外形上，怎麼彎都圓潤 */
uniform vec4 uLg[16]; uniform vec4 uTb[25]; /* 手與尾巴：沿平滑曲線的一串圓球管 */
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
float smn(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float cp(vec3 p,vec3 a,vec3 b,float r,float s){vec3 d=b-a;float h=clamp(dot(p-a,d)/max(dot(d,d),1e-6),0.,1.);return length(p-a-d*h)-mix(r,s,h);}
// Coordinates are normalized by the radius at the wrist. X crosses the
// three digits, Y points towards the fingertips, Z out of the palm.
vec3 pawBasis(vec3 p,int side){
 int o=side==0?6:13;
 vec3 offset=(p-uTb[o].xyz)/uTb[o].w;
 vec3 digit=uTb[21+side*2].xyz,sole=uTb[22+side*2].xyz;
 return vec3(dot(offset,cross(digit,sole)),dot(offset,digit),dot(offset,sole));
}
float padShape(vec2 p){
 vec2 u=vec2(abs(p.x),p.y);
 float heart=length((u-vec2(.124,-.218-.07*smoothstep(.0,.32,u.x)))*vec2(.84,1.05))-.277;
 float tips=min(length((u-vec2(.420,.236))*vec2(1.04,.90))-.160,length((p-vec2(0.,.408))*vec2(.99,.91))-.168);
 return min(heart,tips);
}
float pawSurface(vec3 b){
 float x=abs(b.x),y=b.y;
 float core=length(b*vec3(.963,1.085,1.03))-1.;
 float lateral=length((vec3(x,y,b.z)-vec3(.521,.524,.015))*vec3(1.07,.98,1.03))-.442;
 float center=length((b-vec3(0.,.695,.03))*vec3(1.02,1.,1.04))-.454;
 float shape=smn(core,smn(lateral,center,.088),.22);
 float pad=(1.-smoothstep(-.16,.06,padShape(b.xy)))*smoothstep(.61,.88,b.z);
 return shape-.068*pad;
}
void frontPaw(inout vec3 p,inout vec3 n,int side){
 int o=side==0?6:13;
 vec4 center=uTb[o];
 vec3 axis=normalize(center.xyz-uTb[o-1].xyz),rel=p-center.xyz;
 float forward=dot(rel,axis)/center.w;
 if(forward<-.50||length(rel)>1.32*center.w)return;
 vec3 b=pawBasis(p,side);
 // Keep the fitted sleeve surface untouched. Widen the three distal lobes
 // and gently taper the wrist without splitting the leg at the joint.
 float atTip=smoothstep(-.47,.18,forward),shift=pawSurface(b);
 float fit=smoothstep(.020,.081,dot(rel,axis)+uTb[21+2*side].w);
 vec3 tip=uTb[21+side*2].xyz,sole=uTb[22+side*2].xyz;
 vec3 small=vec3(.004,0.,0.);
 vec3 gr=vec3(pawSurface(b+small.xyy),pawSurface(b+small.yxy),pawSurface(b+small.yyx))-shift;
 vec3 dir=normalize(mat3(cross(tip,sole),tip,sole)*gr);
 float weight=atTip*fit;
 p-=n*clamp(shift,-.17,.068)*center.w*weight;
 n=normalize(mix(n,dir,.72*weight));
}
vec3 backBasis(vec3 p,int o){
 vec3 f=qr(vec4(-uLg[o+6].xyz,uLg[o+6].w),p-uLg[o+5].xyz);
 return vec3(f.x/.139,(f.z-.037)/.178,-f.y/.071);
}


float legF(vec3 p,int o){
  vec4 A=uLg[o],R=uLg[o+2],S=uLg[o+3],E=uLg[o+4],F=uLg[o+5],K=uLg[o+7]; float w=A.w;
  vec3 a=qr(vec4(-uLg[o+1].xyz,uLg[o+1].w),p-A.xyz); float l=length(a/R.xyz), d=l*(l-1.)/max(length(a/(R.xyz*R.xyz)),1e-3);
  d=smn(d,cp(p,S.xyz,E.xyz,S.w-.004,E.w-.014*(1.-w)),K.x);
  vec3 f=qr(vec4(-uLg[o+6].xyz,uLg[o+6].w),p-F.xyz);
  vec2 q=vec2(length(f.xz-vec2(0.,K.y))-F.w,abs(f.y+.072-K.z)-K.z)+.06; float hl=min(max(q.x,q.y),0.)+length(max(q,0.))-.06;
  float x=abs(f.x), zb=mix(-.048,.036,w), rb=mix(.069,.066,w), t=smn(cp(vec3(x,f.yz),vec3(mix(.0635,.050,w),-.002,zb),vec3(.073,-.006,.106),rb,.062),cp(f,vec3(0.,-.002,zb),vec3(0.,-.006,.133),rb,.066),.013);
  vec3 b=abs(f-vec3(0.,-.036,mix(.026,.052,w)))-vec3(mix(.101,.084,w),.031,mix(.111,.076,w))+.032; t=smn(t,length(max(b,0.))+min(max(b.x,max(b.y,b.z)),0.)-.032,.02);
  return smn(smn(d,hl,K.w),t,mix(.029,.041,w));
}
// Separate the lighting frame from the sleeve contact surface. Blend the normals
// of nearby segments at the bend, with no change to the tested wrist or cuff.
vec3 armNormal(vec3 p, int o){
 vec3 sum=vec3(0.);
 for(int j=0;j<6;j++){
  vec4 A=uTb[o+j],B=uTb[o+j+1];
  vec3 d=B.xyz-A.xyz,v=p-A.xyz;
  float len=max(.00001,dot(d,d)),s=clamp(dot(d,v)/len,0.,1.);
  vec3 rel=v-s*d;
  float r=mix(A.w,B.w,s),h=length(rel)-r;
  float slope=(B.w-A.w)/len;
  vec3 normal=rel/max(.0001,length(rel))-d*slope*(1.-smoothstep(.29,.51,abs(s-.50)));
  sum+=normal*exp2(-max(-.05,h)*101.);
 }
 return sum/max(.00001,length(sum));
}
float tubF(vec3 p,int o){ float d=cp(p,uTb[o].xyz,uTb[o+1].xyz,uTb[o].w,uTb[o+1].w); for(int i=1;i<6;i++) d=smn(d,cp(p,uTb[o+i].xyz,uTb[o+i+1].xyz,uTb[o+i].w,uTb[o+i+1].w),.006); return d; }
#else
layout(location=6) in vec2 aUV;
uniform mat4 uModel;
#endif
#ifndef DEPTH
out vec3 vP; out vec3 vN; out vec4 vC; out vec4 vM; out vec3 vB; out vec2 vUV;
#endif
void main(){
#ifdef SKIN
#ifdef REPLAY
  if (uPosed) {
#ifndef DEPTH
    vP=aPos; vN=aNor; vC=aCol; vM=aMat; vB=aBi.xyz;
#endif
    vec2 q=aPos.xz-uBend.xy; vec3 S=aPos; S.y-=dot(q,q)*uBend.z;
    gl_Position=uVP*vec4(S,1.);
    return;
  }
#endif
  ivec4 b=ivec4(aBi+.5)*3; vec4 p=vec4(aPos,1.);
  if(aMat.w>.785&&aMat.w<.815&&uFit[6].y>.5)p.xyz=fitChest(aPos);
  vec4 r0=uB[b.x]*aBw.x+uB[b.y]*aBw.y+uB[b.z]*aBw.z+uB[b.w]*aBw.w;
  vec4 r1=uB[b.x+1]*aBw.x+uB[b.y+1]*aBw.y+uB[b.z+1]*aBw.z+uB[b.w+1]*aBw.w;
  vec4 r2=uB[b.x+2]*aBw.x+uB[b.y+2]*aBw.y+uB[b.z+2]*aBw.z+uB[b.w+2]*aBw.w;
  vec3 P=vec3(dot(r0,p),dot(r1,p),dot(r2,p));
  vec3 N=normalize(vec3(dot(r0.xyz,aNor),dot(r1.xyz,aNor),dot(r2.xyz,aNor)));
  vec2 e2=vec2(.004,0.); int pt=int(aMat.w*10.+.5);
  if(pt==1||pt==2){ int o=pt*8-8; for(int i=0;i<4;i++){ float d0=legF(P,o); vec3 g=vec3(legF(P+e2.xyy,o),legF(P+e2.yxy,o),legF(P+e2.yyx,o))-d0; float gl=max(length(g),1e-5); N=g/gl; P-=N*clamp(d0*.004/gl,-.12,.12); } }
  else if(pt>2&&pt<6){ int o=pt*7-21; for(int i=0;i<3;i++){ float d0=tubF(P,o); vec3 g=vec3(tubF(P+e2.xyy,o),tubF(P+e2.yxy,o),tubF(P+e2.yyx,o))-d0; float gl=max(length(g),1e-5); N=g/gl; P-=N*clamp(d0*.004/gl,-.12,.12); } }
  else if(pt==6||pt==7){
    int o=(pt-6)*7;
    float allowance=.070*aMat.z;
    // 等弧長布料座標。讓每個袖口在前肢曲線的同一個法平面上成環，
    // 不逐點趨近最近的膠囊端點，避免彎肘時內側錯黏到另一截手臂。
    float side=pt==6?1.:-1.;
    vec3 rest=vec3(.186*side,.048,.002);
    float len=length(rest);
    rest/=len;
    vec3 v=aPos-vec3(.232*side,.704,.008);
    float l=dot(v,rest);
    vec3 local=v-l*rest;
    float cuff=uFit[6][pt-4];
    bool trim=aCol.g>.5;
    float s=trim?cuff:l/len;
    float f=clamp(s*6.,0.,5.999);
    if(!trim&&f<1.) f=clamp((l+.012)/(len/6.+.012),0.,1.);
    int i=int(f);
    int j=o+i;
    float t=fract(f);
    vec4 A=uTb[j],B=uTb[j+1],line=mix(A,B,t);
    vec3 left=A.xyz-uTb[o+max(0,i-1)].xyz,right=uTb[o+min(6,i+2)].xyz-B.xyz;
    vec3 axis=normalize((B.xyz-A.xyz)+mix(left,right,t));
    vec3 mapped=vec3(dot(r0.xyz,local),dot(r1.xyz,local),dot(r2.xyz,local));
    vec3 radial=normalize(mapped-axis*dot(mapped,axis));
    float along=trim?l-cuff*len:min(0.,l+.012);
    vec3 outward=radial;
    if(along<0.&&!trim)outward=normalize(radial*length(local)+axis*along);
    P=line.xyz+outward*(line.w+allowance)+(trim?axis*along:vec3(0.));
    // 精修圓弧、轉折處的鬆量，滾邊保留內側法線。
    N=outward;
    for(int k=0;k<3;k++){
      float D=tubF(P,o);
      vec3 g=vec3(tubF(P+e2.xyy,o),tubF(P+e2.yxy,o),tubF(P+e2.yyx,o))-D;
      float magnitude=max(length(g),1e-5);
      N=g/magnitude;
      P-=N*clamp((D-allowance)*.004/magnitude,-.03,.03);
    }
    if(trim) N=normalize(radial*dot(aNor,normalize(local))+axis*dot(aNor,rest));
    else if(uFit[7].w>0.){
      // 摺起的口袋邊固定在衣身上。上袖貼近時壓低蓬鬆量，內側仍保留
      // 手臂活動空間，收口處與回折滾邊繼續相接。
      int k=pt==6?7:10;
      float edge=min(cp(P,uFit[k].xyz,uFit[k+1].xyz,0.,0.),cp(P,uFit[k+1].xyz,uFit[k+2].xyz,0.,0.));
      float slack=mix(.009,.016,smoothstep(cuff-.054,cuff,s));
      float yieldAmount=.020*(1.-smoothstep(.028,.081,edge));
      P-=N*min(yieldAmount,max(0.,allowance-slack));
    }
  }
  else if(pt==8&&aMat.w>.805&&aMat.w<.815&&aMat.z>0.){
    // 側袋只在同側袖口靠近時受壓，以實際的袖口環計算距離。
    int o=aPos.x>0.?0:7;
    float f=clamp((o==0?uFit[6].z:uFit[6].w)*6.,1.,4.999);
    int i=int(f),j=o+i;
    float t=fract(f);
    vec4 A=uTb[j],B=uTb[j+1],line=mix(A,B,t);
    vec3 axis=normalize((B.xyz-A.xyz)+mix(A.xyz-uTb[j-1].xyz,uTb[j+2].xyz-B.xyz,t));
    vec3 delta=P-line.xyz;
    float ax=dot(delta,axis);
    float nearCuff=length(vec2(length(delta-axis*ax)-line.w-.020,ax));
    float pressure=1.-smoothstep(.024,.068,nearCuff);
    vec3 toward=normalize(vec3(aPos.x,0.,aPos.z-.020));
    vec3 vecPressure=vec3(dot(r0.xyz,toward),dot(r1.xyz,toward),dot(r2.xyz,toward));
    P-=vecPressure*(.0125*aMat.z*pressure);
  }
  vec3 groundN=N;
  if(pt==3||pt==4){
    vec3 normal=armNormal(P,(pt-3)*7);
    float w=dot(normal,N);
    frontPaw(P,N,pt-3);groundN=N;
    float distal=smoothstep(-.25,.60,pawBasis(P,pt-3).y);
    N=normalize(mix(N,normal,smoothstep(.18,.62,w)*(.91-.84*distal)));
  }
  else if(pt==1||pt==2){
    vec3 b=backBasis(P,(pt-1)*8);
    P+=N*(.006*smoothstep(.50,.83,b.z)*(1.-smoothstep(-.156,.08,padShape(b.xy))));
#ifndef DEPTH
    int o=(pt-1)*8;
    vec3 h=vec3(.020,0.,0.);
    vec3 softN=vec3(legF(P+h.xyy,o)-legF(P-h.xyy,o),legF(P+h.yxy,o)-legF(P-h.yxy,o),legF(P+h.yyx,o)-legF(P-h.yyx,o));
    N=normalize(mix(N,normalize(softN),.84-.50*smoothstep(.24,.87,b.y)));
#endif
  }
  /* 軟墊感：貼到地面的部位會攤平並往外鼓 */
  float d=P.y-uSoft.x, s=uSoft.z;
  if(aMat.w>.9) P.y=max(uSoft.x+.001,P.y+.026*(1.-smoothstep(.03,.10,d))); /* 肉墊踩地時縮進腳掌 */
  else if(uSoft.w>.5&&d<s){ float e=s*exp(d/s-1.), g=e-d; P.y=uSoft.x+e; vec2 o=groundN.xz/(length(groundN.xz)+.25); P.xz+=o*g*uSoft.y; N=normalize(mix(N,vec3(N.x*.3,N.y<0.?-1.:N.y,N.z*.3),clamp(g/s*.6,0.,.75))); }
#else
  vec4 w=uModel*vec4(aPos,1.); vec3 P=w.xyz; vec3 N=normalize(mat3(uModel)*aNor);
  if(aMat.w>0.){ float t=uTime*1.7+P.x*1.3+P.z*.9; P.x+=aMat.w*.09*(sin(t)+.4*sin(t*2.3+1.)); P.z+=aMat.w*.05*cos(t*.8); }
#endif
#ifndef DEPTH
  vP=P; vN=N; vC=aCol; vM=aMat; vB=aPos;
#ifdef SKIN
  if(pt==3||pt==4)vB=pawBasis(P,pt-3);
  if(pt==1||pt==2)vB=backBasis(P,(pt-1)*8);
#endif
#ifndef SKIN
  vUV=aUV;
#endif
#endif
  vec2 q=P.xz-uBend.xy; vec3 S=P; S.y-=dot(q,q)*uBend.z;
  gl_Position=uVP*vec4(S,1.);
}`;

const GLSL_LIGHT = `
precision highp float; precision highp int; precision highp sampler2DShadow; precision highp sampler3D;
uniform vec3 uEye,uSunDir,uSunCol,uSky,uGnd,uRim;
uniform mat4 uShM; uniform sampler2DShadow uShC; uniform highp sampler2D uShD; uniform vec4 uShP; uniform float uShQ; /* 深度範圍、光源大小、法線偏移、強度；每單位貼圖對應的深度 */
uniform vec4 uPL[3]; uniform vec3 uPC[3];
uniform vec4 uWin[2]; uniform vec4 uWinD; uniform vec3 uWinC; /* 窗光：窗框、方向+牆面z、顏色 */
uniform vec4 uFog; uniform vec2 uFogR; uniform float uExpo;
uniform sampler3D uNoise; uniform sampler2D uBlue;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec2 vogel(int i,int n,float a){float r=sqrt((float(i)+.5)/float(n));float t=float(i)*2.39996+a;return r*vec2(cos(t),sin(t));}
float shadowAt(vec3 P,vec3 N,float nl){
  vec3 q=(uShM*vec4(P+N*uShP.z*(1.6-clamp(nl,0.,1.)),1.)).xyz;
  vec2 ed=smoothstep(vec2(0.),vec2(.04),q.xy)*smoothstep(vec2(0.),vec2(.04),1.-q.xy); float f=ed.x*ed.y;
  if(f<=0.||q.z>=1.) return 1.;
  float c=clamp(nl,.16,1.), sl=uShQ*sqrt(1.-c*c)/c; /* 斜面自動加大偏移，避免自我陰影條紋 */
#if PCF<=8
  // On small GPUs use a stable tent PCF. Four comparison lookups combine
  // adjacent pairs of bilinear taps. No blocker search or dither at rest.
  vec2 scale=vec2(textureSize(uShC,0)),tex=q.xy*scale-.5;
  vec2 i=floor(tex),t=tex-i,b=(i+.5)/scale;
  vec2 wa=3.-2.*t,wb=1.+2.*t;
  vec2 lo=b-(1.-t)/(wa*scale),hi=b+(1.+t/wb)/scale;
  float z=q.z-.00086-1.08*sl/scale.x;
  float s0=wa.x*texture(uShC,vec3(lo.x,lo.y,z))+wb.x*texture(uShC,vec3(hi.x,lo.y,z));
  float s1=wa.x*texture(uShC,vec3(lo.x,hi.y,z))+wb.x*texture(uShC,vec3(hi.x,hi.y,z));
  return 1.-uShP.w*f*(1.-(s0*wa.y+s1*wb.y)*.0625);
#else
  float a=texelFetch(uBlue,ivec2(gl_FragCoord.xy)&63,0).r*6.2832, pen=.0016;
#if BLK>0
  float zb=0.,n=0.;
  // The blocker search sets penumbra width and coverage. Restrict its
  // rotation to a fraction of one angular interval to keep both continuous.
  float b=.436+a*(.20/float(BLK));
  float ws=1./(uShQ*uShP.x); /* 世界長度→貼圖座標 */
  for(int i=0;i<BLK;i++){ vec2 o=vogel(i,BLK,b)*uShP.y*.15*ws; float d=texture(uShD,q.xy+o).r; if(d<q.z-.0016-length(o)*sl){zb+=d;n+=1.;} }
  if(n<.5) return 1.; float few=smoothstep(0.,.5,n/float(BLK)); /* 只碰到零星遮擋時淡一點，陰影邊緣才不會有顆粒 */
  pen=clamp((q.z-zb/n)*uShP.x*uShP.y*.27,.010,.13)*ws;
#endif
  a=1.43+a*(1.25/float(PCF));
  /* 先取外圈，全亮或全暗就提早結束，只有半影才多取樣 */
  float s=0.; const int O=PCF/3;
  for(int i=PCF-O;i<PCF;i++){ vec2 o=vogel(i,PCF,a)*pen; s+=texture(uShC,vec3(q.xy+o,q.z-.0009-length(o)*sl)); }
  if(s>.02&&s<float(O)-.02){ for(int i=0;i<PCF-O;i++){ vec2 o=vogel(i,PCF,a)*pen; s+=texture(uShC,vec3(q.xy+o,q.z-.0009-length(o)*sl)); } } else s*=float(PCF)/float(O);
#if BLK>0
  f*=few;
#endif
  return mix(1.,mix(1.,smoothstep(0.,1.,s/float(PCF)),f),uShP.w);
#endif
}
vec3 neutral(vec3 c){ const float s=.80,d=.15; float p=max(c.r,max(c.g,c.b)); if(p<s) return c; float e=1.-s; float np=1.-e*e/(p+e-s); c*=np/p; float g=1.-1./(d*(p-np)+1.); return mix(c,vec3(np),g); }
vec3 toLin(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}
vec3 toS(vec3 c){c=max(c,0.);return max(1.055*pow(c,vec3(.416666667))-.055,0.);}
// GLSL ES leaves reversed smoothstep edges undefined. Evaluate ordered
// ramps, then complement for a falloff on WebGL, ANGLE and mobile Metal.
float winPatch(vec3 P,vec4 w){
  if(w.z<=0.) return 0.; float t=(uWinD.w-P.z)/uWinD.z; if(t<0.) return 0.;
  vec2 h=P.xy+uWinD.xy*t-w.xy; float s=.03+t*.035; vec2 e=(1.-smoothstep(w.zw-s,w.zw+s,abs(h))); float m=smoothstep(.02,.02+s*1.4,abs(h.x))*smoothstep(.02,.02+s*1.4,abs(h.y-w.w*.15)); return e.x*e.y*mix(1.,m,.75)*(1.-smoothstep(2.,7.,t));
}
/* 黏土光照：包覆漫射＋暗部加飽和＋絨邊＋寬鬆高光 */
uniform float uGlowK;
#ifdef SKIN
uniform float uPortrait;
#endif
vec3 clay(vec3 P,vec3 N,vec3 G,vec3 alb,float gloss,float sheen,float emi,float sh){
  vec3 Vv=normalize(uEye-P); float nl=dot(N,uSunDir),nv=max(dot(N,Vv),0.);
  float w=.34, d=clamp((nl+w)/(1.+w),0.,1.); d=d*d*(1.6-.6*d);
  float lit=d*mix(1.,sh,smoothstep(.0,.30,nl));
  vec3 L=uSunCol*lit;
  vec3 amb=mix(uGnd,uSky,N.y*.5+.5);
  for(int i=0;i<3;i++){ if(uPL[i].w<=0.) continue; vec3 q=uPL[i].xyz-P; float r=length(q)/uPL[i].w; float at=clamp(1.-r*r,0.,1.); L+=uPC[i]*at*at/(1.+r*r*6.)*clamp((dot(N,q)/(r*uPL[i].w+1e-4)+.4)/1.4,0.,1.); }
  float wp=max(winPatch(P,uWin[0]),winPatch(P,uWin[1])); L+=uWinC*wp*clamp((dot(N,uWinD.xyz)+.25)/1.25,0.,1.);
#ifdef SKIN
  /* 角色光：黃昏或燈光再暖，布嚕也保持自己的藍 */
  L=mix(L,vec3(dot(L,vec3(.30,.55,.15))),.62); amb=mix(amb,vec3(dot(amb,vec3(.30,.55,.15))),.42);
  // Broad reflected fill from the room. Lift the muzzle and ears more
  // than the top of the head, retaining the natural key-light gradient.
  float bounce=clamp(.405+.54*nv+.24*dot(N.xz,vec2(-Vv.z,Vv.x))+.12*N.y,.12,1.07);
  L+=vec3(.99,.975,.945)*uPortrait*bounce*clamp(1.-L.g*.84,.38,1.);
#endif
  float lum=clamp(dot(L+amb,vec3(.333)),0.,1.2);
  vec3 a=pow(alb,vec3(1.+.17*(1.-min(lum,1.))));
  vec3 c=a*(L+amb);
  float fr=pow(1.-nv,3.2); c+=uRim*fr*sheen*(.35+.65*clamp(N.y*.6+.5,0.,1.))*(.35+.65*lum)*mix(vec3(1.),alb,.45);
  vec3 H=normalize(uSunDir+Vv); float nh=max(dot(N,H),0.);
  c+=uSunCol*mix(.05*pow(nh,14.),.55*pow(nh,160.)+.10*pow(nh,24.),gloss)*mix(1.,sh,.9);
  if(gloss>.35){ vec3 Rr=reflect(-Vv,N); vec3 e=mix(uGnd*.6,uSky*1.1,smoothstep(-.3,.6,Rr.y)); vec2 b=Rr.xy/max(Rr.z+1.05,.05)-vec2(-.42,.52); float box=(1.-smoothstep(.09,.17,abs(b.x)))*(1.-smoothstep(.12,.22,abs(b.y))); c+=(e*(.04+.5*pow(1.-nv,4.))+uSunCol*box*.75)*(gloss-.35)*1.4; }
  c=mix(c,alb*(1.+emi*1.3*uGlowK),emi);
  return c;
}
vec3 finish(vec3 c,vec3 P){
  float f=smoothstep(uFogR.x,uFogR.y,length(uEye-P))*uFog.a; c=mix(c,uFog.rgb,f);
  c=toS(neutral(c*uExpo)); return c+(ign(gl_FragCoord.xy+3.7)-.5)/255.;
}`;

const GLSL_FRAG = `
in vec3 vP; in vec3 vN; in vec4 vC; in vec4 vM; in vec3 vB; in vec2 vUV;
layout(location=0) out vec4 o;
uniform float uAlpha; uniform float uStudioShadow; uniform vec4 uTint; uniform float uBump;
#ifdef SKIN
uniform vec4 uGleam[2];
uniform int uPart; uniform vec4 uCloth; uniform vec4 uThread; uniform vec4 uBlush; uniform vec4 uFur; uniform vec4 uMark; /* 部位、腮紅、淋濕 */
float el(vec2 p,vec2 c,vec2 r){vec2 q=(p-c)/r; float k=length(q); return (k-1.)*min(r.x,r.y);}
float el3(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r)); return a*(a-1.)/b;}
float sm(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
#else
uniform sampler2D uTex; uniform float uTexOn; uniform vec2 uMir; uniform vec4 uSection;
// Paw centres are the final world-space IK targets. Narrow shadows fade
// as each pad lifts. Broad occlusion follows the trunk, even on a bed.
// No extra render pass and no actor data baked into the room shadow map.
uniform vec4 uPads[5];
float seat(vec3 P,vec3 G){
  vec3 d=P-uPads[4].xyz;
  if(uPads[4].w==0.||G.y<.18||d.y>.075||d.y< -1.28||dot(d.xz,d.xz)>2.25)return 1.;
  vec2 b=d.xz*(1.55+.52*clamp(d.y+.42,0.,1.));
  float shade=.192*max(0.,1.-dot(b,b))*smoothstep(-1.25,-.14,d.y);
  float dark=0.;
  for(int i=0;i<4;i++){
    vec3 h=P-uPads[i].xyz;
    // Contact disc and soft penumbra. The sole may be on a raised mat.
    float v=max(0.,-h.y);
    float s=dot(h.xz,h.xz)*30.;
    float r=max(1.-s,0.);
    dark+=r*r*(1.-smoothstep(.015,.21,v))*(1.-smoothstep(.016,.072,h.y));
  }
  return 1.-min(.59,shade+.358*dark)*uPads[4].w*smoothstep(.18,.75,G.y);
}
#endif
void main(){
  vec3 G=normalize(vN); if(!gl_FrontFacing) G=-G;
  vec3 alb=toLin(vC.rgb); float a=uAlpha, gloss=vC.a, sheen=vM.y, emi=vM.x;
#ifdef SKIN
  if(uPart==4){
    // The glint lives in the deformed surface. It shares the pupil's depth,
    // silhouette and bone, even for a wink seen from behind the cheek.
    // Only the lip rim and brows share fur pigments. Preserve the eye,
    // inner mouth and tongue colours across all four silhouettes.
    if(uFur.y>0.){
      if(distance(vC.rgb,vec3(.710,.851,.945))<.022)alb=toLin(uMark.a==1.?vec3(1.,.951,.823):uFur.yzw);
      if(distance(vC.rgb,vec3(.231,.525,.698))<.018)alb=toLin(uMark.rgb*.76);
    }
    vec4 lens=vB.x>0.?uGleam[0]:uGleam[1];
    float r=length(vB.xy-lens.xy);
    float aa=max(.00035,.5*fwidth(r));
    if(vM.w>.01 && vM.w<.03){
      float glint=(1.-smoothstep(lens.z-aa,lens.z+aa,r))*smoothstep(.0,max(aa,.008),lens.z);
      alb=mix(toLin(vec3(.106,.125,.149)),alb,lens.w);
      alb=mix(alb,toLin(vec3(.984,.992,1.)),glint);
      emi=.5*glint;
    }
  } else if(uPart==1 || (uPart==0 && sheen>.59 && sheen<.65 && vC.b>.8 && vC.r>.6)){ /* 頭：右眼周圍的深色斑（形狀照三視圖），邊緣有一圈細亮線；害羞時才有腮紅 */
    vec3 q=vB-vec3(0.,1.23,0.); float aa=.55*(fwidth(q.x)+fwidth(q.y))+.0005;
    float p=sm(sm(el(q.xy,vec2(-.302,-.100),vec2(.192,.208)),el(q.xy,vec2(-.164,.018),vec2(.119,.163)),.045),el(q.xy,vec2(-.170,-.115),vec2(.105,.105)),.05);
    p=-sm(-p,length(q.xy-vec2(-.150,-.315))-.050,.035); /* 鼻子旁邊那道小凹口 */
    float on=step(.0,q.z);
    if(uPart==1&&uFur.y>0.){
      alb=toLin(uFur.yzw);
      if(uMark.a==1.){
        // Shiba's cream urajiro follows the jaw, with paired tan brows.
        float line=-.187-.064*exp(-pow(abs(abs(q.x)-.22)*9.,2.))+.024*cos(q.x*13.);
        float mask=(1.-smoothstep(line-.016,line+.012,q.y))*smoothstep(-.22,.34,q.z);
        float brow=1.-smoothstep(.064,.077,length((abs(q.xy-vec2(0.,.056))-vec2(.201,0.))*vec2(1.,1.69)));
        alb=mix(alb,toLin(vec3(1.,.951,.823)),max(mask,brow*on));
      }
      alb=mix(alb,toLin(uMark.rgb),(1.-smoothstep(-aa,aa,p))*on*(uMark.a==1.?.54:.92));
    }else alb=mix(alb,toLin(vec3(.352,.59,.757)),(1.-smoothstep(-aa,aa,p))*on);
    alb=mix(alb,vec3(1.),(1.-smoothstep(.0006,.0036+aa,abs(p)))*on*.13);
    vec2 bl=vec2(abs(q.x)-.305,q.y+.245); float bb=(1.-smoothstep(.0,.098,length(bl*vec2(1.,1.35))))*step(.0,q.z);
    alb=mix(alb,toLin(uBlush.rgb),bb*uBlush.a);
  } else if(uPart==2){ /* 身體：奶白肚皮、腳趾縫 */
    if(uFur.y>0.)alb=toLin(uFur.yzw);
    int kind=int(vM.w*10.+.5);
    if(kind>=1&&kind<=4){
      bool hind=kind<=2;
      vec3 b=vB;vec2 u=vec2(abs(b.x),b.y);
      // A broad pad and three separate toe beans on the sole, subtle grooves
      // on top. Feather the boundaries to one pixel at thumbnail scale.
      float fuzz=clamp(.68*(fwidth(b.x)+fwidth(b.y)),.018,.125);
      float heart=length((u-vec2(.124,-.218-.07*smoothstep(.0,.32,u.x)))*vec2(.84,1.05))-.277;
      float tips=min(length((u-vec2(.420,.236))*vec2(1.04,.90))-.160,length((b.xy-vec2(0.,.408))*vec2(.99,.91))-.168);
      float pad=min(heart,tips);
      float sole=smoothstep(.49,.76,b.z)*(1.-smoothstep(-fuzz,fuzz,pad));
      vec3 jelly=mix(vec3(.40,.65,.82),vec3(.60,.795,.916),smoothstep(-.035,.21,-pad));
      if(uMark.a>0.)jelly=mix(vec3(.81,.50,.47),vec3(.998,.733,.705),smoothstep(-.035,.21,-pad));
      alb=mix(alb,toLin(jelly),sole);
      float curve=(hind?.267:.266)+.029*(1.-b.y);
      float groove=(1.-smoothstep(.001,.054+fuzz*.46,abs(u.x-curve)))*smoothstep(hind?.414:.57,hind?.73:.88,b.y);
      groove*=smoothstep(-.95,-.56,b.z)*(1.-smoothstep(.42,.89,b.z));
      alb*=1.-.158*groove;
      sheen*=1.-.25*sole;
      gloss+=.085*sole;
    }else{
      vec3 q=vB; float aa=.55*(fwidth(q.x)+fwidth(q.y))+.0005;
      float e=el(q.xy,vec2(0.,.549),vec2(.156,.191)), on=smoothstep(.10,.13,q.z);
      alb=mix(alb,toLin(vec3(1.,.966,.895)),(1.-smoothstep(-aa,aa,e))*on); alb=mix(alb,vec3(1.),(1.-smoothstep(.0006,.0036+aa,abs(e)))*on*.25);
    }

  } else if(uPart==5){
    // Each accessory mesh stores blend weights, never a garment tint.
    vec3 ear=uMark.a==0.?uMark.rgb:vC.r*uFur.yzw+vC.g*uMark.rgb+vC.b*vec3(1.,.718,.663);
    alb=toLin(ear);
  } else if(uPart==3){ /* 獨立縫製的外衣。色版只作用於衣片，絕不套到角色皮膚。 */
      vec3 q=vB;
      float b=.55*(fwidth(q.x)+fwidth(q.y))+.0005;
      float kind=uCloth.w;
      vec3 dye=toLin(uCloth.xyz), thread=toLin(uThread.xyz);
      vec3 plain=dye;
      vec2 a=vec2(atan(q.x,q.z+.001)*.244,q.y-.5);
      float design=0.;
      if(kind<1.5){ // 垂直接縫與黃銅圓扣
        dye*=.98+.02*cos(a.x*12.);
      }else if(kind<2.5){ // 星星
        vec2 p=fract(a*vec2(6.5,6.7)+vec2(mod(floor(a.y*6.7),2.)*.5,.0))-.5;
        float rr=.19+.065*cos(atan(p.x,p.y)*5.);
        design=1.-smoothstep(rr-.028,rr+.028,length(p));
      }else if(kind<3.5){ // 小花
        vec2 p=fract(a*7.7)-.5;
        float r=.195+.065*cos(atan(p.x,p.y)*5.);
        design=1.-smoothstep(r-.036,r+.035,length(p));
        if(length(p)<.076)thread=toLin(vec3(1.,.77,.32));
      }else if(kind<4.5){ // 夜空
        float d=length(a*vec2(1.,1.25));
        float moon=max(length(a)-.099,.09-length(a-vec2(.039,.035)));
        float s=length(fract(a*7.)-.5);
        design=max(1.-smoothstep(-b,b,moon),step(.16,d)*(1.-smoothstep(.048,.107,s)));
      }else if(kind<5.5){ // 草莓籽
        vec2 p=fract(a*vec2(10.,8.)+vec2(mod(floor(a.y*8.),2.)*.5,.0))-.5;
        design=1.-smoothstep(.084,.132,length(p*vec2(1.1,.66)));
      }else if(kind<6.5){ // 細條紋
        design=1.-smoothstep(.19,.22,abs(fract(a.y*9.)-.5));
      }else{
        design=.12*(1.-smoothstep(.06,.11,length(fract(a*9.)-.5)));
      }
      alb=mix(dye,thread,design)*vC.r+thread*vC.g+plain*.92*vC.b;
      gloss=uThread.w;
  }
  gloss=mix(gloss,.42,uFur.x);
#else
  // 剖視鏡頭。保留地板和道具，僅切開擋在鏡頭與布嚕之間的牆面、家具與窗外佈景。
  if(uSection.w>.0 && vP.y>.027 && dot(vP.xz,uSection.xy)>uSection.z)discard;
  if(uTexOn>1.5){ /* 鏡子：以螢幕座標取反射畫面 */ vec3 t=texture(uTex,gl_FragCoord.xy*uMir.xy).rgb; float e=length(vUV*2.-1.); t=mix(t,vec3(.90,.95,1.),.10+.18*smoothstep(.75,1.,e)); t+=.10*(1.-smoothstep(.0,.05,abs(vUV.x+vUV.y-1.25)-.05)); o=vec4(t,1.); return; }
  if(uTexOn>.5){ vec4 t=texture(uTex,vUV); alb=toLin(t.rgb)*alb; a*=t.a; }
#endif
  vec3 n0=texture(uNoise,vB*.55).xyz-.5, n1=texture(uNoise,vB*2.3+.37).xyz-.5;
  vec3 N=normalize(G+(n0*.16+n1*.07)*uBump*(1.-gloss));
  alb*=1.+(n0.x+n1.y)*.05*uBump; alb=mix(alb,toLin(uTint.rgb),uTint.a);
  if(a<.004) discard;
#ifdef SKIN
  float vis=shadowAt(vP,G,dot(G,uSunDir));
#else
  // Trees behind the window receive direct sky light.
  float vis=vM.z<.5?1.:shadowAt(vP,G,dot(G,uSunDir));
#endif
#if PCF>8
  // Resolve only shadow coverage within a derivative quad. Reuse the
  // neighbouring visibility on a penumbra, never its albedo or normals.
  // Cutaway or alpha-tested surfaces can have nonuniform discard above.
#ifndef SKIN
  if(uSection.w<=0.&&uTexOn<.5)
#endif
  {
    vec2 parity=1.-2.*mod(floor(gl_FragCoord.xy),2.);
    vec2 dv=vec2(dFdx(vis),dFdy(vis))*parity;
    vec2 w=1.-smoothstep(vec2(.25),vec2(.64),abs(dv));
    vis=clamp(vis+.31*dot(dv,w),0.,1.);
  }
#endif
  vec3 c=finish(clay(vP,N,G,alb,gloss,sheen,emi,vis),vP);
#ifndef SKIN
  float occlusion=seat(vP,G);
  c*=occlusion;
#endif
  if(uStudioShadow>.5 && a>=.999){
    // The daylight studio uses the fourth channel for lost direct light.
    // Blur just this term instead of the eyes, clothing and food textures.
    float d=0.;
    if(vis<.999){
      vec3 full=finish(clay(vP,N,G,alb,gloss,sheen,emi,1.),vP);
#ifndef SKIN
      // Contact follows the soles and is independent of the light blur.
      full*=occlusion;
#endif
      d=max(0.,dot(full-c,vec3(.265,.593,.142)));
    }
    o=vec4(c,1.-2.*d);
  }else o=vec4(c*a,a<.999?a*(1.-emi*uGlowK):1.-emi*.98*min(uGlowK,1.));
}`;

const GLSL_FULL = `#version 300 es
out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,1.,1.); }`;

const GLSL_BG = `
in vec2 uv; layout(location=0) out vec4 o;
uniform vec3 uTop,uMid,uBot; uniform vec4 uBgP; /* 地平線、星星、月亮/太陽 */ uniform vec3 uOrb; uniform vec4 uOrbC; uniform float uAsp; uniform float uTime;
float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
void main(){
  float y=uv.y; vec3 c=y>uBgP.x?mix(uMid,uTop,smoothstep(uBgP.x,1.,y)):mix(uMid,uBot,(1.-smoothstep(0.,uBgP.x,y)));
  float glow=0.;
  if(uBgP.y>0.){ vec2 g=uv*vec2(uAsp,1.)*26.; vec2 i=floor(g),f=fract(g)-.5; float r=h2(i); vec2 j=(vec2(h2(i+3.),h2(i+7.))-.5)*.7; float s=(1.-smoothstep(.0,.055*r+.012,length(f-j)))*step(.62,r)*(.6+.4*sin(uTime*(1.+r*2.)+r*40.)); c+=s*uBgP.y*vec3(1.,.97,.86)*smoothstep(uBgP.x,uBgP.x+.2,y); glow+=s*uBgP.y; }
  if(uOrbC.a>0.){ float d=length((uv-uOrb.xy)*vec2(uAsp,1.)); float m=(1.-smoothstep(uOrb.z-.004,uOrb.z,d)); c=mix(c,uOrbC.rgb,m*uOrbC.a); c+=uOrbC.rgb*exp(-d*7.)*.22*uOrbC.a; glow+=m*.6*uOrbC.a; }
  o=vec4(c+(ign(gl_FragCoord.xy)-.5)/255.,1.-clamp(glow,0.,1.)*.9);
}`;

/* 粒子：雨、雪、光塵、水花、泡泡、螢火蟲 */
const GLSL_FX_V = `#version 300 es
layout(location=0) in vec2 aQ; layout(location=1) in vec4 aP; layout(location=2) in vec4 aC; layout(location=3) in vec4 aS;
uniform mat4 uVP; uniform vec3 uRt,uUp; uniform vec4 uBend; out vec2 q; out vec4 c; flat out float k;
void main(){ float s=sin(aS.x),t=cos(aS.x); vec2 r=vec2(aQ.x*t-aQ.y*s*aS.y,aQ.x*s+aQ.y*t*aS.y); vec3 P=aP.xyz+(uRt*r.x+uUp*r.y)*aP.w; vec2 z=P.xz-uBend.xy; P.y-=dot(z,z)*uBend.z; gl_Position=uVP*vec4(P,1.); q=aQ; c=aC; k=aS.z; }`;
const GLSL_FX_F = `#version 300 es
precision highp float; in vec2 q; in vec4 c; flat in float k; layout(location=0) out vec4 o;
void main(){ float d=length(q),a; if(k<.5) a=(1.-smoothstep(.0,1.,d)); else if(k<1.5) a=(1.-smoothstep(.82,1.,d)); else if(k<2.5) a=(1.-smoothstep(.88,1.,d))*(.16+.75*smoothstep(.62,1.,d))+(1.-smoothstep(.1,.2,length(q-vec2(-.4,.45)))); else if(k<3.5) a=(1.-smoothstep(.2,1.,abs(q.x)))*(1.-smoothstep(.6,1.,abs(q.y))); else if(k<4.5){ vec2 e=abs(q); a=(1.-smoothstep(.0,.1,e.x*e.y*6.+d*.06))*(1.-smoothstep(.3,1.,d)); } else { a=(1.-smoothstep(.0,.16,abs(d-.84))); }
  a=clamp(a,0.,1.)*c.a; o=vec4(c.rgb*a,k>3.5&&k<4.5?0.:a*.999); }`;

const GLSL_AO = `#version 300 es
precision highp float; in vec2 uv; layout(location=0) out vec4 o; uniform highp sampler2D uD; uniform vec4 uPr; uniform vec2 uPx; uniform vec4 uAoP; uniform vec2 uOff;
/* 對齊到像素中心再取深度，斜面才不會出現條紋 */
vec3 pos(vec2 u){ vec2 n=1./uPx; vec2 i=clamp(floor(u*n),vec2(0.),n-1.); float d=texelFetch(uD,ivec2(i),0).r*2.-1.; float z=uPr.w/(d+uPr.z); u=(i+.5)*uPx; return vec3((u*2.-1.+uOff)*uPr.xy*z,-z);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  vec2 uv0=(floor(gl_FragCoord.xy)*2.+.5)*uPx; vec3 P=pos(uv0); float z=-P.z; if(z>uAoP.w){o=vec4(1.);return;}
  vec3 a=pos(uv0+vec2(uPx.x,0.))-P,b=P-pos(uv0-vec2(uPx.x,0.)),c=pos(uv0+vec2(0.,uPx.y))-P,d=P-pos(uv0-vec2(0.,uPx.y));
  vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
  float R=uAoP.x, rp=R/(z*uPr.y)*.5, ang=ign(gl_FragCoord.xy)*6.2832, s=0.; vec2 asp=vec2(uPr.y/uPr.x,1.);
  for(int i=0;i<AON;i++){ float t=(float(i)+.6)/float(AON); float r=t*rp; float g=float(i)*2.39996+ang; vec2 u=uv0+vec2(cos(g),sin(g))*r*asp; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) continue; vec3 q=pos(u)-P; float l=dot(q,q), f=max(R*R-l,0.)/(R*R); s+=f*f*max(dot(q,N)/sqrt(l+1e-5)-uAoP.z,0.); }
  float ao=clamp(1.-s*uAoP.y*2./float(AON),0.,1.); o=vec4(ao,z/uAoP.w,0.,1.);
}`;
const GLSL_BLUR = `#version 300 es
precision highp float; in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uT; uniform vec2 uDir;
void main(){ vec2 c=texture(uT,uv).rg; float s=c.r*.24,w=.24; for(int i=1;i<=4;i++){ float g=exp(-float(i*i)*.11)*.22; for(int k=-1;k<=1;k+=2){ vec2 t=texture(uT,uv+uDir*float(i*k)).rg; float ww=g*exp(-abs(t.g-c.g)*260.); s+=t.r*ww; w+=ww; } } o=vec4(s/w,c.g,0.,1.); }`;
/* 泛光：只取發亮物件（alpha 記錄亮度） */
const GLSL_BLOOM = `#version 300 es
precision highp float; in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uT; uniform vec2 uDir; uniform float uPick;
void main(){ vec3 s=vec3(0.); if(uPick>.5){ for(int i=0;i<4;i++){ vec2 u=uv+uDir*(vec2(i&1,i>>1)*2.-1.)*.5; vec4 t=texture(uT,u); s+=t.rgb*clamp(1.-t.a,0.,1.); } o=vec4(s*.25,1.); return; }
  float w=0.; for(int i=-5;i<=5;i++){ float g=exp(-float(i*i)*.085); s+=texture(uT,uv+uDir*float(i)).rgb*g; w+=g; } o=vec4(s/w,1.); }`;
const GLSL_FINAL = `#version 300 es
precision highp float; in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uT,uAo,uBl; uniform vec4 uG; uniform vec3 uAoC; uniform vec3 uFade; uniform float uFadeA;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}

float studioLoss(vec4 v){return (1.-v.a)*.5;}
vec3 unshaded(vec4 v){return v.rgb+vec3(studioLoss(v));}
void collect(vec2 pos,vec3 target,float g,inout vec2 acc){
  vec4 q=texture(uT,pos);
  vec3 d=unshaded(q)-target;
  float w=g/(1.+dot(d,d)*247.);
  acc+=vec2(w,w*studioLoss(q));
}
vec3 guided(vec4 v){
  vec2 step1=1./vec2(textureSize(uT,0));
  vec3 base=unshaded(v);
  vec2 s=vec2(.66,.66*studioLoss(v));
  for(int j=-1;j<=1;j+=2){
    float h=float(j);
    collect(uv+step1*vec2(1.5*h,.5),base,1.,s);
    collect(uv+step1*vec2(-.5,1.5*h),base,1.,s);
    collect(uv+step1*vec2(1.5*h,-1.5),base,.84,s);
    collect(uv+step1*vec2(.69,1.51*h),base,.91,s);
    if(uG.w<1.5)continue;
    collect(uv+step1*vec2(2.76*h,1.98*h),base,.55,s);
    collect(uv+step1*vec2(-1.98*h,2.76*h),base,.53,s);
  }
  vec3 smoothShadow=base-vec3(s.y/s.x);
  if(uG.w<1.5)return smoothShadow;
  // Filter a fraction of the near half-pixels along a high contrast edge.
  // Spatially uniform surfaces keep the original diffuse texture.
  vec3 nw=unshaded(texture(uT,uv+step1*vec2(-.66,.66)));
  vec3 ne=unshaded(texture(uT,uv+step1*vec2(.66,.66)));
  vec3 sw=unshaded(texture(uT,uv+step1*vec2(-.66,-.66)));
  vec3 se=unshaded(texture(uT,uv+step1*vec2(.66,-.66)));
  const vec3 W=vec3(.299,.587,.114);
  vec2 normal=vec2(dot(ne+se-nw-sw,W),dot(ne+nw-se-sw,W));
  float edge=length(normal);
  if(edge>.046){
     vec2 tangent=step1*(vec2(-normal.y,normal.x)/edge)*.695;
     vec3 ax=.5*(unshaded(texture(uT,uv+tangent))+unshaded(texture(uT,uv-tangent)));
     vec3 crossfilter=.25*(nw+ne+sw+se);
     vec3 change=mix(ax,crossfilter,.32)-base;
     smoothShadow+=change*.764*smoothstep(.046,.195,edge);
  }
  return smoothShadow;
}
// Resolve only high-contrast silhouettes in single-sample rooms. Use both
// sides of a step, including edges crossing a derivative quad boundary.
uniform float uEdge;
vec3 edgeResolve(vec3 c){
   const vec3 k=vec3(.276,.594,.13);
   vec2 h=.58/vec2(textureSize(uT,0));
   vec3 a=texture(uT,uv+h).rgb,b=texture(uT,uv-h).rgb,
        d=texture(uT,uv+vec2(-h.x,h.y)).rgb,e=texture(uT,uv+vec2(h.x,-h.y)).rgb;
   float u=dot(a-b,k),v=dot(d-e,k);
   vec2 delta=vec2(u-v,u+v);
   float w=max(abs(delta.x),abs(delta.y));
   if(w<.093)return c;
   // On diagonals sample along the local tangent. Do not blur horizontal
   // or vertical lines more than necessary, or swallow the smile.
   float angle=min(abs(delta.x),abs(delta.y))/w;
   vec2 tangent=h*vec2(-delta.y,delta.x)*(1.31/w);
   vec3 t=.5*(textureLod(uT,uv+tangent,0.).rgb+textureLod(uT,uv-tangent,0.).rgb);
   return mix(c,mix(.25*(a+b+d+e),t,.6),
      smoothstep(.093,.31,w)*(.55+.43*angle));
}
void main(){ vec4 t=texture(uT,uv); vec3 c=uG.w>0.?guided(t):t.rgb;
 if(uEdge>.5&&uG.w==0.) c=edgeResolve(c);
 // An isolated object resolves against transparent black. Undo the MSAA
 // coverage before saving straight-alpha pixels for a transparent PNG.
 if(uG.w<0.) c=t.rgb/max(t.a,1./255.);
  float a=mix(1.,texture(uAo,uv).r,uG.x*(uG.w>0.?1.:smoothstep(.0,.6,t.a))); c*=mix(uAoC,vec3(1.),a); c+=texture(uBl,uv).rgb*uG.y; vec2 v=uv-.5; c*=1.-dot(v,v)*uG.z; c=mix(c,uFade,uFadeA); o=vec4(c+(ign(gl_FragCoord.xy+9.)-.5)/255.,uG.w<0.?t.a:1.); }`;

/* 布嚕 BLUU · 繪圖核心（WebGL2，沒有外部函式庫） */
let gl = null;
const G = {
  q: { ms: 4, sh: 2048, ao: 1, pcf: 30, blk: 16, aon: 12, dpr: 2 }, /* 畫質 */
  prog: {}, w: 0, h: 0, tris: 0, draws: 0, time: 0,
  env: null, /* 目前光線設定，由場景寫入 */

  init(canvas,beforeShaders,context,overlap=false) {
    // The onscreen pass outputs alpha=1. A cleared swap surface on WebKit
    // lets the room poster show through until a frame has been composited.
    // Avoid retaining a second full-size canvas buffer just for startup.
    gl = context || openStageGL(canvas);
    if (!gl) return false;
    // A local feature check only. Never persist or transmit GPU details.
    G.software=false;
    try{
      const ext=gl.getExtension('WEBGL_debug_renderer_info');
      G.software=!!ext&&/SwiftShader|software rasterizer|llvmpipe|softpipe/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
    }catch{}
    beforeShaders?.(G.software);
    G.canvas = canvas; G.start(overlap); return true;
  },
  /* 建立所有共用資源；手機把畫面收走再還回來時，也從這裡重建 */
  start(overlap=false) {
    G.build(overlap); G.noise(); G.sampC = gl.createSampler(); G.sampD = gl.createSampler();
    for (const s of [G.sampC, G.sampD]) { gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    gl.samplerParameteri(G.sampC, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.samplerParameteri(G.sampC, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.samplerParameteri(G.sampC, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.samplerParameteri(G.sampC, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.samplerParameteri(G.sampD, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.samplerParameteri(G.sampD, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    G.empty = gl.createVertexArray();
    G.white = G.tex(1, 1, new Uint8Array([255, 255, 255, 255]));
    G.fxInit();
  },
  restore() { G.bodyStream=null; G.roomDepth=null; G.prog = {}; G.w = G.h = 0; for (const k of ['cT', 'dT', 'aT', 'bT', 'gT', 'eT', 'msF', 'reF', 'aF', 'bF', 'gF', 'eF', 'cR', 'dR','fallbackR', 'shT', 'shF', 'mF', 'mT', 'mR', 'shM']) G[k] = null; G.start(); for (const m of G.ms) G.load(m); for (const t of G.tx) G.canvasTex(t.cv, t, 1); },
  ms: [], tx: [],
  // Queue all programs before the first blocking status query. On first
  // use we can build the actor on the CPU while the GPU links its shaders.
  compile(v, f, name, varyings) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const o = gl.createShader(t);
      gl.shaderSource(o, s); gl.compileShader(o);
      gl.attachShader(p, o); gl.deleteShader(o);
    }
    if(varyings)gl.transformFeedbackVaryings(p,varyings,gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p);
    return { p, name, u: null };
  },
  *uniforms() {
    for (const k in G.prog) {
      const target = G.prog[k];
      if (target.u) continue;
      const p = target.p;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
        if (k==='pose') { gl.deleteProgram(p); delete G.prog[k]; continue; }
        const info = (gl.getAttachedShaders(p) || []).map(o => gl.getShaderInfoLog(o)).join(' ');
        throw new Error(target.name + ' link: ' + gl.getProgramInfoLog(p) + ' ' + info);
      }
      const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const a = gl.getActiveUniform(p, i);
        if (!a && gl.isContextLost()) break;
        u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name);
      }
      target.u = u;
      yield 'program';
    }
  },
  build(overlap=false) {
    const q = G.q, H = '#version 300 es\nprecision highp float; precision highp int;\n', d = `#define PCF ${q.pcf}\n#define BLK ${q.blk}\n`, E = '#version 300 es\nprecision mediump float; void main(){}';
    const reuse=G.software&&typeof gl.createTransformFeedback==='function';
    const extra=reuse?'#define REPLAY\n':'';
    for (const k in G.prog) gl.deleteProgram(G.prog[k].p);
    G.prog = {
      rigid: G.compile(H + GLSL_VERT, '#version 300 es\n' + d + GLSL_LIGHT + GLSL_FRAG, 'rigid'),
      skin: G.compile(H + extra + '#define SKIN\n' + GLSL_VERT.replace('out vec2 vUV;', ''), '#version 300 es\n#define SKIN\n' + d + GLSL_LIGHT + GLSL_FRAG.replace('in vec2 vUV;', ''), 'skin'),
      rigidD: G.compile(H + '#define DEPTH\n' + GLSL_VERT, E, 'rigidD'),
      skinD: G.compile(H + extra + '#define DEPTH\n#define SKIN\n' + GLSL_VERT, E, 'skinD'),
      bg: G.compile(GLSL_FULL, '#version 300 es\n' + d + GLSL_LIGHT + GLSL_BG, 'bg'),
      fx: G.compile(GLSL_FX_V, GLSL_FX_F, 'fx'),
      ao: G.compile(GLSL_FULL, GLSL_AO.replace(/AON/g, String(q.aon)), 'ao'),
      blur: G.compile(GLSL_FULL, GLSL_BLUR, 'blur'), bloom: G.compile(GLSL_FULL, GLSL_BLOOM, 'bloom'), final: G.compile(GLSL_FULL, GLSL_FINAL, 'final')
    };
    if(reuse)G.prog.pose=G.compile(H+'#define SKIN\n'+GLSL_VERT.replace('out vec2 vUV;', ''),E,'pose',['vP','vN','vB']);
    if (!overlap) runSetup(G.uniforms());
  },
  setQuality(q) { G.releaseDepth(); Object.assign(G.q, q); G.build(); G.w = 0; if (G.shT) { gl.deleteTexture(G.shT); gl.deleteFramebuffer(G.shF); G.shT = null; } },
  /* 可平鋪的柔和 3D 雜訊，做出手捏黏土的微小起伏 */
  noise() {
    const n = 32, r = seeded(7), L = [4, 8].map(m => { const a = []; for (let i = 0; i < m * m * m * 3; i++) a.push(r()); return { m, a }; }), d = new Uint8Array(n * n * n * 4);
    const s = (l, x, y, z, c) => { const m = l.m, X = x * m / n, Y = y * m / n, Z = z * m / n, i = X | 0, j = Y | 0, k = Z | 0, f = ease.io(X - i), g = ease.io(Y - j), h = ease.io(Z - k), A = (a, b, e) => l.a[(((a % m) + m * ((b % m) + m * (e % m))) * 3) + c]; return lerp(lerp(lerp(A(i, j, k), A(i + 1, j, k), f), lerp(A(i, j + 1, k), A(i + 1, j + 1, k), f), g), lerp(lerp(A(i, j, k + 1), A(i + 1, j, k + 1), f), lerp(A(i, j + 1, k + 1), A(i + 1, j + 1, k + 1), f), g), h); };
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (x + n * (y + n * z)) * 4; for (let c = 0; c < 3; c++) d[o + c] = 255 * clamp(s(L[0], x, y, z, c) * .62 + s(L[1], x, y, z, c) * .38); d[o + 3] = 255; }
    /* 藍噪聲：讓柔和陰影的顆粒分布均勻、幾乎看不見 */
    { const N = 64, R = seeded(3); let a = Array.from({ length: N * N }, () => R()); const kx = [], ks = []; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { kx.push([x, y]); ks.push(Math.exp(-(x * x + y * y) / 3.4)); } const sum = ks.reduce((p, q) => p + q, 0);
      for (let it = 0; it < 7; it++) { const b = a.map((v, i) => { const x = i % N, y = i / N | 0; let q = 0; for (let k = 0; k < kx.length; k++) q += ks[k] * a[((x + kx[k][0]) & 63) + N * ((y + kx[k][1]) & 63)]; return v - q / sum; }), o = b.map((v, i) => i).sort((p, q) => b[p] - b[q]); a = new Array(N * N); o.forEach((i, r) => a[i] = r / (N * N)); }
      G.blue = G.tex(N, N, new Uint8Array(a.map(v => v * 255)), { i: gl.R8, f: gl.RED, near: 1 }); }
    const t = G.nT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  },
  tex(w, h, data, o = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, o.i || gl.RGBA8, w, h, 0, o.f || gl.RGBA, o.t || gl.UNSIGNED_BYTE, data || null);
    const m = o.near ? gl.NEAREST : gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, m); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, m);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  },
  /* 把 2D 畫布變成貼圖（卡片、書頁、電視畫面） */
  canvasTex(cv, old, fresh) {
    const o = old || { t: null, cv }; if (!old) G.tx.push(o); o.cv = cv; if (!o.t || fresh) o.t = gl.createTexture(); const t = o.t; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return o;
  },
  /* Geo → GPU。dyn：每格更新（表情網格） */
  meshSerial:0,
  mesh(g, dyn, handle) {
    let wind=0;
    const n = g.p.length / 3, sk = g.b.length > 0, st = sk ? 32 : 24, b = new ArrayBuffer(n * st), f = new Float32Array(b), u = new Uint8Array(b), s = new Int8Array(b);
    for (let i = 0; i < n; i++) {
      const o = i * st, k = o >> 2; f[k] = g.p[i * 3]; f[k + 1] = g.p[i * 3 + 1]; f[k + 2] = g.p[i * 3 + 2];
      for (let c = 0; c < 3; c++) s[o + 12 + c] = Math.round(clamp(g.n[i * 3 + c], -1, 1) * 127);
      for (let c = 0; c < 4; c++) { u[o + 16 + c] = Math.round(clamp(g.c[i * 4 + c]) * 255); u[o + 20 + c] = Math.round(clamp(g.m[i * 4 + c]) * 255); }
      if(!sk && u[o+23]>wind)wind=u[o+23];
      if (sk) { let t = 255; for (let c = 0; c < 4; c++) { u[o + 24 + c] = g.b[i * 4 + c]; const w = Math.round(g.w[i * 4 + c] * 255); u[o + 28 + c] = w; t -= w; } u[o + 28] = clamp(u[o + 28] + t, 0, 255); }
    }
    const big = n > 65535, bd = g.bounds(), m = { handleId:++G.meshSerial, vao: null, vb: null, ib: null, n: g.i.length, ty: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, st, sk, dyn: !!dyn, buf: b, f: dyn ? f : null, s8: dyn ? s : null, ix: big ? new Uint32Array(g.i) : new Uint16Array(g.i), uv: g.uv.length ? new Float32Array(g.uv) : null, bc: bd.c, br: bd.r, half:bd.half, wind:wind/255, nv: n };
    if(handle){
      // Keep the same identity in the renderer and the album so that
      // context restoration updates the existing handle in place.
      Object.defineProperties(handle,Object.getOwnPropertyDescriptors(m));
      delete handle.prepare;
      G.ms.push(handle);G.load(handle);return handle
    }
    G.ms.push(m); G.load(m); return m;
  },
  load(m) {
    m.vao = gl.createVertexArray(); gl.bindVertexArray(m.vao); m.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferData(gl.ARRAY_BUFFER, m.buf, m.dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    const at = (l, c, t, nm, o) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, t, nm, m.st, o); };
    at(0, 3, gl.FLOAT, false, 0); at(1, 3, gl.BYTE, true, 12); at(2, 4, gl.UNSIGNED_BYTE, true, 16); at(3, 4, gl.UNSIGNED_BYTE, true, 20);
    if (m.sk) { at(4, 4, gl.UNSIGNED_BYTE, false, 24); at(5, 4, gl.UNSIGNED_BYTE, true, 28); }
    if (m.uv) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m.uv, gl.STATIC_DRAW); gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 2, gl.FLOAT, false, 8, 0); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib=gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
  },
  update(m) { gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.buf); },

  resize(w, h) {
    if (w === G.w && h === G.h) return; G.w = w; G.h = h; const q = G.q;
    for (const k of ['cT', 'dT', 'aT', 'bT', 'gT', 'eT']) if (G[k]) gl.deleteTexture(G[k]);
    for (const k of ['msF', 'reF', 'aF', 'bF', 'gF', 'eF']) if (G[k]) gl.deleteFramebuffer(G[k]);
    for (const k of ['cR', 'dR', 'fallbackR']) if (G[k]) { gl.deleteRenderbuffer(G[k]); G[k] = null; }
    const fb = (...a) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (const [p, t] of a) gl.framebufferTexture2D(gl.FRAMEBUFFER, p, gl.TEXTURE_2D, t, 0); return f; };
    G.cT = G.tex(w, h); G.dT = G.tex(w, h, null, { i: gl.DEPTH_COMPONENT24, f: gl.DEPTH_COMPONENT, t: gl.UNSIGNED_INT, near: 1 });
    const good = () => gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE || gl.isContextLost();
    G.reF = fb([gl.COLOR_ATTACHMENT0, G.cT], [gl.DEPTH_ATTACHMENT, G.dT]);
    /* 少數手機不支援深度貼圖：改用一般深度緩衝，省略接觸陰影 */
    if (!good()) { G.noAO = 1; gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0); const r = G.fallbackR = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
    G.msN = G.noMS ? 0 : Math.min(q.ms, gl.getParameter(gl.MAX_SAMPLES));
    if (G.msN > 1) {
      G.cR = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.cR); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, G.msN, gl.RGBA8, w, h);
      G.dR = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.dR); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, G.msN, gl.DEPTH_COMPONENT24, w, h);
      G.msF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.msF); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, G.cR); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.dR);
      if (!good()) { gl.deleteFramebuffer(G.msF); G.msF = null; G.noMS = 1; }
    } else G.msF = null;
    const aw = G.aw = Math.max(1, w >> 1), ah = G.ah = Math.max(1, h >> 1), gw = G.gw = Math.max(1, w >> 2), gh = G.gh = Math.max(1, h >> 2), rg = { i: gl.RG8, f: gl.RG };
    G.aT = G.tex(aw, ah, null, rg); G.aF = fb([gl.COLOR_ATTACHMENT0, G.aT]); G.bT = G.tex(aw, ah, null, rg); G.bF = fb([gl.COLOR_ATTACHMENT0, G.bT]);
    G.gT = G.tex(gw, gh); G.gF = fb([gl.COLOR_ATTACHMENT0, G.gT]); G.eT = G.tex(gw, gh); G.eF = fb([gl.COLOR_ATTACHMENT0, G.eT]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  },
  shadowTarget() {
    if (G.shT) return; const s = G.q.sh; G.shT = G.tex(s, s, null, { i: gl.DEPTH_COMPONENT24, f: gl.DEPTH_COMPONENT, t: gl.UNSIGNED_INT, near: 1 });
    G.shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, G.shT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.tex(s, s), 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); }
  },

  // Only on software WebGL. Solve leg contacts and paws per unique vertex
  // once. The light and eye still project that geometry independently.
  skinUniforms(p, bones) {
    const u=p.u;
    gl.uniform4fv(u.uB, bones.mat); gl.uniform4fv(u.uSoft, bones.soft);
    gl.uniform4fv(u.uLg, bones.lg); gl.uniform4fv(u.uTb, bones.tb);
    if(bones.coatRoom)gl.uniform4fv(u.uFit,bones.coatRoom);
  },
  poseForFrame(list, bones) {
    const target=G.prog.pose;
    if(!target || target.unavailable || gl.isContextLost())return;
    const row=list.find(x=>x.m===W.skin?.mb&&!x.w&&!x.blend&&
        x.soft!==0&&!(x.alpha<.999)&&x.cast!==0);
    if(!row)return;
    const m=row.m;
    if(G.bodyStream?.ref!==m.vao) {
      G.releasePose();
      const vao=gl.createVertexArray(),buffer=gl.createBuffer(),feedback=gl.createTransformFeedback();
      const stride=36;
      G.bodyStream={ref:m.vao,vao,buffer,feedback};
      if(buffer){
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,m.nv*stride,gl.DYNAMIC_COPY);
      }
      if(!buffer||!vao||!feedback||
          gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE)!==m.nv*stride){
        gl.bindBuffer(gl.ARRAY_BUFFER,null);
        G.releasePose();target.unavailable=true;
        return;
      }
      gl.bindVertexArray(vao);
      // Posed point, normal and paw coordinates occupy aPos, aNor and aBi.
      for(const [loc,offset] of [[0,0],[1,12],[4,24]]) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc,3,gl.FLOAT,false,stride,offset);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,m.vb);
      for(const loc of [2,3]){
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc,4,gl.UNSIGNED_BYTE,true,m.st,loc===2?16:20);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,null);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.ib);
      gl.bindVertexArray(null);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,feedback);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,null);
    }
    gl.useProgram(target.p);
    G.skinUniforms(target,bones);
    gl.bindVertexArray(m.vao);
    gl.enable(gl.RASTERIZER_DISCARD);
    try {
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,G.bodyStream.feedback);
      gl.beginTransformFeedback(gl.POINTS);
      try {gl.drawArrays(gl.POINTS,0,m.nv);G.draws++}
      finally {gl.endTransformFeedback()}
    } finally {
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.bindVertexArray(null);
    }
    return row;
  },
  releasePose() {
    const s=G.bodyStream;
    if(!s)return;
    gl.deleteVertexArray(s.vao);gl.deleteBuffer(s.buffer);
    gl.deleteTransformFeedback(s.feedback);
    G.bodyStream=null;
  },

  // Cache only the opaque room's *depth* at economical quality settings.
  // Deformed, animated and wind-affected meshes still cast every frame.
  // Compare all transforms exactly. When lighting or placement changes, draw
  // everything once before trying to reuse depth. No colour frame is cached.
  releaseDepth(){
     const c=G.roomDepth;G.roomDepth=null;
     if(c?.f)gl.deleteFramebuffer(c.f);
     if(c?.r)gl.deleteRenderbuffer(c.r)
  },
  roomCasters(casters,light,env,bones){
     const size=G.q.sh;
     if(size>1024||env.bend||G.roomDepth?.disabled)return casters;
     const still=[],live=[];
     for(const x of casters){
       (x.stagePiece&&x.w&&x.m.handleId&&!x.m.wind&&!x.m.dyn?still:live).push(x)
     }
     if(still.length<3)return casters;
     const c=G.roomDepth??={matrix:new Float64Array(0),n:0};
     const count=16+20*still.length;
     if(c.matrix.length<count)c.matrix=new Float64Array(count+80);
     const a=c.matrix;
     let same=c.n===count&&c.size===size,i=0;
     const compare=v=>{if(a[i]!==v)same=false;a[i++]=v};
     for(let j=0;j<16;j++)compare(light[j]);
     for(const x of still){
       compare(x.m.handleId);compare(+!!x.two);compare(x.n||x.m.n);compare(x.indexByteOffset||0);
       for(let j=0;j<16;j++)compare(x.w[j])
     }
     c.n=count;c.size=size;
     // Validate this attachment beside the other shadow targets. Waiting
     // until the second frame would force a CPU/GPU sync immediately after
     // the driver's first expensive draw. Still reuse only on an exact match.
     if(!c.f){
       c.f=gl.createFramebuffer();c.r=gl.createRenderbuffer();
       if(c.f&&c.r){
         gl.bindFramebuffer(gl.FRAMEBUFFER,c.f);
         gl.bindRenderbuffer(gl.RENDERBUFFER,c.r);
         gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,size,size);
         gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,c.r);
         gl.bindRenderbuffer(gl.RENDERBUFFER,null);
         gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)
       }
       if(!c.f||!c.r||gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
         G.releaseDepth();G.roomDepth={disabled:true};gl.bindFramebuffer(gl.FRAMEBUFFER,G.shF);return casters
       }
       gl.bindFramebuffer(gl.FRAMEBUFFER,G.shF);
     }
     if(!same){c.ready=false;return casters}
     if(!c.ready){
       gl.bindFramebuffer(gl.FRAMEBUFFER,c.f);gl.clear(gl.DEPTH_BUFFER_BIT);
       G.pass(still,G.prog.rigidD,G.prog.skinD,light,null,env,bones,true);
       c.ready=true
     }
     gl.bindFramebuffer(gl.READ_FRAMEBUFFER,c.f);
     gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,G.shF);
     gl.blitFramebuffer(0,0,size,size,0,0,size,size,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
     gl.bindFramebuffer(gl.FRAMEBUFFER,G.shF);
     return live
  },
  /* —— 每格繪製 ——
     list: [{m 網格, w 世界矩陣 | bones 骨骼, cast, alpha, tint, tex, part, bump, top}] */
  frame(list, cam, env, bones) {
    const q = G.q; G.tris = 0; G.draws = 0; G.shadowTarget();
    /* 陰影相機：正交投影包住焦點，貼齊像素避免閃爍 */
    const r = env.shR || 4.2, L = V.norm(env.sun), f0 = env.focus, eye = V.mad(f0, L, 12), lv = M.look(eye, f0, Math.abs(L[1]) > .97 ? [0, 0, 1] : [0, 1, 0]);
    const o = M.pt(lv, [0, 0, 0]), px = 2 * r / q.sh; lv[12] -= o[0] - Math.round(o[0] / px) * px; lv[13] -= o[1] - Math.round(o[1] / px) * px;
    const range = 24, lp = M.ortho(-r, r, -r, r, 1, range), lvp = M.mul(lp, lv), shM = M.mul(new Float32Array([.5, 0, 0, 0, 0, .5, 0, 0, 0, 0, .5, 0, .5, .5, .5, 1]), lvp);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.shF); gl.viewport(0, 0, q.sh, q.sh); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    const casters=list.filter(x=>x.cast!==0&&!(x.alpha<.6));
    const active=G.roomCasters(casters,lvp,env,bones);
    const posed=G.poseForFrame(list,bones);
    G.pass(active, G.prog.rigidD, G.prog.skinD, lvp, null, env, bones, true, posed);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    /* 主畫面 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.msF || G.reF); gl.viewport(0, 0, G.w, G.h); gl.clear(gl.DEPTH_BUFFER_BIT);
    if (env.cutout) {
      gl.clearBufferfv(gl.COLOR, 0, G.noTint);
    } else {
    gl.disable(gl.DEPTH_TEST); let p = G.prog.bg; gl.useProgram(p.p); gl.bindVertexArray(G.empty);
    gl.uniform3fv(p.u.uTop, env.top); gl.uniform3fv(p.u.uMid, env.mid); gl.uniform3fv(p.u.uBot, env.bot); gl.uniform4f(p.u.uBgP, env.hor || .5, env.stars || 0, 0, 0); gl.uniform3fv(p.u.uOrb, env.orb || [0, 0, 0]); gl.uniform4fv(p.u.uOrbC, env.orbC || [0, 0, 0, 0]); gl.uniform1f(p.u.uAsp, G.w / G.h); gl.uniform1f(p.u.uTime, G.time);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
    }
    const vp = M.mul(cam.P, cam.V); G.shM = shM; G.range = range; G.shQ = 2 * r / range; G.vp = vp;
    const solid = [], glass = [], top = []; for (const x of list) (x.top ? top : x.alpha !== undefined && x.alpha < .999 || x.blend ? glass : solid).push(x);
    G.encodeShadow=!!env.studioShadow;
    G.pass(solid, G.prog.rigid, G.prog.skin, vp, cam, env, bones, false, posed);
    G.encodeShadow=false;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    glass.sort((a, b) => (a.order || 0) - (b.order || 0)); G.pass(glass, G.prog.rigid, G.prog.skin, vp, cam, env, bones, false);
    if (!env.cutout) G.fxDraw(vp, cam, env);
    if (top.length) { gl.disable(gl.DEPTH_TEST); G.pass(top, G.prog.rigid, G.prog.skin, vp, cam, env, bones, false); gl.enable(gl.DEPTH_TEST); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    G.post(cam, env);
  },
  /* 鏡面：把鏡頭對稱到鏡子另一側，只畫布嚕與地板 */
  reflect(list, cam, env, bones, mir, size = 1) {
    const w = G.w, h = G.h; if (!G.mF || G.mW !== w || G.mH !== h) { if (G.mF) { gl.deleteFramebuffer(G.mF); gl.deleteTexture(G.mT); gl.deleteRenderbuffer(G.mR); } G.mW = w; G.mH = h; G.mT = G.tex(w, h); G.mR = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, G.mR); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); G.mF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.mF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.mT, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.mR); }
    const n = mir.nrm, d = V.dot(n, mir.c), Rm = new Float32Array([1 - 2 * n[0] * n[0], -2 * n[0] * n[1], -2 * n[0] * n[2], 0, -2 * n[0] * n[1], 1 - 2 * n[1] * n[1], -2 * n[1] * n[2], 0, -2 * n[0] * n[2], -2 * n[1] * n[2], 1 - 2 * n[2] * n[2], 0, 2 * d * n[0], 2 * d * n[1], 2 * d * n[2], 1]);
    const cv = M.mul(cam.V, Rm), eye = M.pt(Rm, cam.eye), Pm = new Float32Array(cam.P);
    /* 斜切近平面：鏡子後面的牆不會擋住倒影 */
    { const N = V.norm(M.dir(cv, n)), pt = M.pt(cv, V.mad(mir.c, n, .012)), w0 = -V.dot(N, pt), sg = v => v < 0 ? -1 : 1, q = [(sg(N[0]) + Pm[8]) / Pm[0], (sg(N[1]) + Pm[9]) / Pm[5], -1, (1 + Pm[10]) / Pm[14]], k = 2 / (N[0] * q[0] + N[1] * q[1] + N[2] * q[2] + w0 * q[3]); Pm[2] = N[0] * k; Pm[6] = N[1] * k; Pm[10] = N[2] * k + 1; Pm[14] = w0 * k; }
    const vp = M.mul(Pm, cv); G.shadowTarget(); if (!G.shM) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.mF); gl.viewport(0, 0, w, h); const c = env.mirC || [.95, .92, .88]; gl.clearColor(c[0], c[1], c[2], 1); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW); gl.disable(gl.BLEND);
    /* 只畫鏡子附近的範圍，省效能 */
    const p4 = p => { const q = M.pt(G.vp, p), W = G.vp[3] * p[0] + G.vp[7] * p[1] + G.vp[11] * p[2] + G.vp[15]; return [(q[0] / W * .5 + .5) * w, (q[1] / W * .5 + .5) * h]; }; let a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (const x of [-(mir.hw || .55), mir.hw || .55]) for (const y of [-(mir.hh || 1), mir.hh || 1]) { const q = p4([mir.c[0] + x, mir.c[1] + y, mir.c[2]]); a = Math.min(a, q[0]); e = Math.max(e, q[0]); b = Math.min(b, q[1]); f = Math.max(f, q[1]); } a = clamp(a - 4, 0, w); b = clamp(b - 4, 0, h); e = clamp(e + 4, 0, w); f = clamp(f + 4, 0, h);
    if (e - a > 2 && f - b > 2) { gl.enable(gl.SCISSOR_TEST); gl.scissor(a, b, e - a, f - b); G.pass(list, G.prog.rigid, G.prog.skin, vp, { eye, V: cv, P: cam.P, obl: 1 }, env, bones, false); gl.disable(gl.SCISSOR_TEST); }
    gl.frontFace(gl.CCW); gl.disable(gl.CULL_FACE); mir.tex = G.mT;
  },
  frustum(vp) { const m = vp, P = []; for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const p = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(p[0], p[1], p[2]); P.push(p.map(v => v / l)); } return P; },
  // Project the local box onto each frustum plane, retaining reflections,
  // rotated/non-uniform furniture and meshes whose wind reaches the frame.
  // Skin, mutable buffers, and curved park geometry have different bounds.
  inView(x,planes,curve,count){
    const w=x.w,m=x.m;
    if(m.dyn||!m.bc)return true;
    const a=m.bc,px=w[0]*a[0]+w[4]*a[1]+w[8]*a[2]+w[12],
       py=w[1]*a[0]+w[5]*a[1]+w[9]*a[2]+w[13],
       pz=w[2]*a[0]+w[6]*a[1]+w[10]*a[2]+w[14],h=m.half;
    if(!h||curve){
       const r=Math.max(Math.hypot(w[0],w[1],w[2]),Math.hypot(w[4],w[5],w[6]),Math.hypot(w[8],w[9],w[10]))*m.br*1.05+
          (curve?1.5:.3);
       for(let i=0;i<count;i++){
          const f=planes[i];if(f[0]*px+f[1]*py+f[2]*pz+f[3]<-r)return false
       }
       return true
    }
    for(let i=0;i<count;i++){
       const [u,v,t,b]=planes[i],dist=u*px+v*py+t*pz+b;
       if(dist>=0)continue;
       const extent=h[0]*Math.abs(u*w[0]+v*w[1]+t*w[2])
         +h[1]*Math.abs(u*w[4]+v*w[5]+t*w[6])
         +h[2]*Math.abs(u*w[8]+v*w[9]+t*w[10]);
       // Vertex displacement is applied in world units, after the transform.
       const sway=m.wind*(Math.abs(u)*.126+Math.abs(t)*.05);
       if(dist+extent+sway<-.002)return false
    }
    return true
  },
  pass(list, pr, ps, vp, cam, env, bones, depth, posed) {
    const F = G.frustum(vp); let cur = null, cull = true;
    for (const x of list) {
      const m = x.m, sk = !x.w, p = sk ? ps : pr;
      if (!sk && !G.inView(x,F,depth?null:env.bend?env:null,cam?.obl?4:6))continue;
      if (p !== cur) { cur = p; gl.useProgram(p.p); G.common(p, vp, cam, env, depth); if (sk) G.skinUniforms(p,bones); }
      const u = p.u;
      if (!sk) gl.uniformMatrix4fv(u.uModel, false, x.w);
      if (!depth) {
        gl.uniform1f(u.uAlpha, x.alpha === undefined ? 1 : x.alpha); gl.uniform4fv(u.uTint, x.tint || G.noTint); gl.uniform1f(u.uBump, x.bump === undefined ? 1 : x.bump); gl.uniform1f(u.uGlowK, x.glow === undefined ? 1 : x.glow);
        if (sk && x.part===4) gl.uniform4fv(u.uGleam,m.gleam || BLUU.gleamBase);
        if (sk) { gl.uniform1i(u.uPart, x.part || 0);gl.uniform4fv(u.uCloth,W.jacket?.fabric||G.noTint);gl.uniform4fv(u.uThread,W.jacket?.trim||G.noTint); gl.uniform4f(u.uSoft, bones.soft[0], bones.soft[1], bones.soft[2], x.soft === 0 ? 0 : bones.soft[3]); gl.uniform4fv(u.uBlush, bones.blush); const fur=W.pelt;gl.uniform4f(u.uFur,bones.wet||0,fur?.coat[0]||0,fur?.coat[1]||0,fur?.coat[2]||0);gl.uniform4fv(u.uMark,fur?.mark||G.noTint); }
        else { gl.uniform4fv(u.uSection,!cam.obl&&x.stagePiece&&env.slice?env.slice:G.noTint); gl.uniform1f(u.uTexOn, x.mir && x.tex ? 2 : x.tex ? 1 : 0); if (x.mir) gl.uniform2f(u.uMir, 1 / G.w, 1 / G.h); if (x.tex) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, x.tex.t || x.tex); } }
      }
      const two = !!x.two; if (two === cull) { cull = !two; cull ? gl.enable(gl.CULL_FACE) : gl.disable(gl.CULL_FACE); }
      if(sk&&u.uPosed)gl.uniform1i(u.uPosed,x===posed?1:0);
      gl.bindVertexArray(x===posed?G.bodyStream.vao:m.vao); gl.drawElements(gl.TRIANGLES, x.n || m.n, m.ty, x.indexByteOffset || 0); G.draws++; if (!depth) G.tris += (x.n || m.n) / 3;
    }
    if (!cull) gl.enable(gl.CULL_FACE); gl.bindVertexArray(null);
  },
  noTint: new Float32Array(4),
  _pads:new Float32Array(20),_blankPads:new Float32Array(20),
  contact(rig){
    const u=G._pads;
    u.set(rig.at('Paw.Front.L'),0);u.set(rig.at('Paw.Front.R'),4);
    u.set(rig.at('Paw.Hind.L'),8);u.set(rig.at('Paw.Hind.R'),12);
    for(let i=0;i<4;i++)u[i*4+1]-=i<2?HAND_Y:FOOT_Y;
    u.set(rig.at('Spine'),16);u[19]=G.q.ao?.79:1;
    return u
  }, _pl: new Float32Array(12), _pc: new Float32Array(9), _w: new Float32Array(8),
  common(p, vp, cam, env, depth) {
    const u = p.u; gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform4f(u.uBend, env.focus[0], env.focus[2], depth ? 0 : env.bend || 0, 0); gl.uniform1f(u.uTime, G.time); if (depth) return;
    gl.uniform1f(u.uStudioShadow, G.encodeShadow ? 1 : 0);
    if(u.uPortrait)gl.uniform1f(u.uPortrait,env.portrait||0);
    if(u.uPads)gl.uniform4fv(u.uPads,env.pads||G._blankPads);
    gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uSunDir, V.norm(env.sun)); gl.uniform3fv(u.uSunCol, env.sunC); gl.uniform3fv(u.uSky, env.sky); gl.uniform3fv(u.uGnd, env.gnd); gl.uniform3fv(u.uRim, env.rim);
    gl.uniformMatrix4fv(u.uShM, false, G.shM); gl.uniform1f(u.uShQ, G.shQ); gl.uniform4f(u.uShP, G.range, env.soft || 1, .022, env.shA === undefined ? 1 : env.shA);
    const a = G._pl, c = G._pc; a.fill(0); c.fill(0); (env.lamps || []).slice(0, 3).forEach((l, i) => { a.set([l.p[0], l.p[1], l.p[2], l.r], i * 4); c.set(l.c, i * 3); }); gl.uniform4fv(u.uPL, a); gl.uniform3fv(u.uPC, c);
    const w = G._w; w.fill(0); (env.wins || []).slice(0, 2).forEach((v, i) => w.set(v, i * 4)); gl.uniform4fv(u.uWin, w); const wd = V.norm(env.winD || [0, .5, -1]); gl.uniform4f(u.uWinD, wd[0], wd[1], wd[2], env.winZ === undefined ? -2 : env.winZ); gl.uniform3fv(u.uWinC, env.winC || [0, 0, 0]);
    gl.uniform4fv(u.uFog, env.fog || [1, 1, 1, 0]); gl.uniform2fv(u.uFogR, env.fogR || [10, 30]); gl.uniform1f(u.uExpo, env.expo || 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.shT); gl.bindSampler(0, G.sampC); gl.uniform1i(u.uShC, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.shT); gl.bindSampler(1, G.sampD); if (u.uShD) gl.uniform1i(u.uShD, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, G.nT); gl.uniform1i(u.uNoise, 2);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, G.blue); if (u.uBlue) gl.uniform1i(u.uBlue, 4);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, G.white); if (u.uTex) gl.uniform1i(u.uTex, 3);
  },
  post(cam, env) {
    const q = G.q, full = (f, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); }, T = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.bindSampler(i, null); };
    if (G.msF) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, G.msF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.reF); gl.blitFramebuffer(0, 0, G.w, G.h, 0, 0, G.w, G.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (q.ao && !G.noAO) { const t = !G.tried; if (t) for (let i = 0; i < 9 && gl.getError(); i++); gl.blitFramebuffer(0, 0, G.w, G.h, 0, 0, G.w, G.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); if (t) { G.tried = 1; if (gl.getError() && !gl.isContextLost()) G.noAO = 1; } } }
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(G.empty); let p; const ao = q.ao && !G.noAO;
    if (ao) {
      const P = cam.P; p = G.prog.ao; gl.useProgram(p.p); T(0, G.dT); gl.uniform1i(p.u.uD, 0); gl.uniform4f(p.u.uPr, 1 / P[0], 1 / P[5], P[10], P[14]); gl.uniform2f(p.u.uOff, P[8], P[9]); gl.uniform2f(p.u.uPx, 1 / G.w, 1 / G.h); gl.uniform4f(p.u.uAoP, env.aoR || .42, env.aoK || 1.5, .06, env.aoFar || 40); full(G.aF, G.aw, G.ah);
      p = G.prog.blur; gl.useProgram(p.p); gl.uniform1i(p.u.uT, 0); T(0, G.aT); gl.uniform2f(p.u.uDir, 1.3 / G.aw, 0); full(G.bF, G.aw, G.ah); T(0, G.bT); gl.uniform2f(p.u.uDir, 0, 1.3 / G.ah); full(G.aF, G.aw, G.ah);
    }
    if (!env.studioShadow && !env.cutout) {
      p = G.prog.bloom; gl.useProgram(p.p); gl.uniform1i(p.u.uT, 0); T(0, G.cT); gl.uniform1f(p.u.uPick, 1); gl.uniform2f(p.u.uDir, 1 / G.gw, 1 / G.gh); full(G.gF, G.gw, G.gh); gl.uniform1f(p.u.uPick, 0);
      for (let k = 0; k < 2; k++) { const s = 1.2 + k * 1.6; T(0, G.gT); gl.uniform2f(p.u.uDir, s / G.gw, 0); full(G.eF, G.gw, G.gh); T(0, G.eT); gl.uniform2f(p.u.uDir, 0, s / G.gh); full(G.gF, G.gw, G.gh); }
    }
    p = G.prog.final; gl.useProgram(p.p); T(0, G.cT); T(1, G.aT); T(2, env.studioShadow || env.cutout ? G.white : G.gT); gl.uniform1i(p.u.uT, 0); gl.uniform1i(p.u.uAo, 1); gl.uniform1i(p.u.uBl, 2);
    if(p.u.uEdge)gl.uniform1f(p.u.uEdge,G.msF?0:1);
    gl.uniform4f(p.u.uG, ao ? (env.aoA === undefined ? 1 : env.aoA) : 0, env.studioShadow || env.cutout ? 0 : env.bloom === undefined ? .55 : env.bloom, env.vig === undefined ? .28 : env.vig, env.cutout ? -1 : env.studioShadow || 0); gl.uniform3fv(p.u.uAoC, env.aoC || [.40, .50, .66]); gl.uniform3fv(p.u.uFade, env.fadeC || [1, 1, 1]); gl.uniform1f(p.u.uFadeA, env.fade || 0);
    if (env.cutout) full(env.cutout, G.w, G.h);
    else full(null, G.canvas.width, G.canvas.height);
    gl.bindVertexArray(null);
  },

  /* —— 粒子 —— kind：0 柔光點 1 圓片 2 泡泡 3 雨絲 4 星芒 5 漣漪 */
  fx: [], FXN: 900,
  fxInit() {
    G.fxB = new Float32Array(G.FXN * 12); G.fxVA = gl.createVertexArray(); gl.bindVertexArray(G.fxVA);
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    G.fxVB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.fxVB); gl.bufferData(gl.ARRAY_BUFFER, G.fxB.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k + 1); gl.vertexAttribPointer(k + 1, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(k + 1, 1); } gl.bindVertexArray(null);
  },
  fxDraw(vp, cam, env) {
    const n = Math.min(G.fx.length, G.FXN); if (!n) return; const b = G.fxB;
    for (let i = 0; i < n; i++) { const f = G.fx[i], o = i * 12; b[o] = f.p[0]; b[o + 1] = f.p[1]; b[o + 2] = f.p[2]; b[o + 3] = f.s; b[o + 4] = f.c[0]; b[o + 5] = f.c[1]; b[o + 6] = f.c[2]; b[o + 7] = f.a; b[o + 8] = f.r || 0; b[o + 9] = f.y || 1; b[o + 10] = f.k || 0; b[o + 11] = 0; }
    const p = G.prog.fx; gl.useProgram(p.p); gl.bindVertexArray(G.fxVA); gl.bindBuffer(gl.ARRAY_BUFFER, G.fxVB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, b, 0, n * 12);
    const v = cam.V; gl.uniformMatrix4fv(p.u.uVP, false, vp); gl.uniform3f(p.u.uRt, v[0], v[4], v[8]); gl.uniform3f(p.u.uUp, v[1], v[5], v[9]); gl.uniform4f(p.u.uBend, env.focus[0], env.focus[2], env.bend || 0, 0);
    gl.disable(gl.CULL_FACE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.enable(gl.CULL_FACE); gl.bindVertexArray(null); G.draws++;
  }
};

/* 布嚕 BLUU · 角色模型，比例依三視圖量測（總高 1.675 單位）
   綁定姿勢＝三視圖的站姿：雙腳著地、雙手平舉。座標：Y 向上、Z 向前、+X 是布嚕自己的左邊 */

const BONES = ['Root', 'Pelvis', 'Spine', 'Chest', 'Neck', 'Head', 'Belly',
  ...['Ear.L', 'Ear.R'].flatMap(n => [1, 2, 3, 4, 5].map(i => `${n}.0${i}`)),
  /* 四肢用四節軟骨頭＋腳掌：沿著平滑曲線彎，不會折出尖角 */
  ...[['FrontLeg.L', 'Paw.Front.L'], ['FrontLeg.R', 'Paw.Front.R'], ['HindLeg.L', 'Paw.Hind.L'], ['HindLeg.R', 'Paw.Hind.R']].flatMap(([n, p]) => [...[1, 2, 3, 4].map(i => `${n}.0${i}`), p]),
  'Tail.01', 'Tail.02', 'Tail.03', 'Tail.04', 'Eye.L', 'Eye.R', 'Jaw', 'Cheek.L', 'Cheek.R', 'Nose', 'Brow.L', 'Brow.R',
  'Accessory.Hat', 'Accessory.Face', 'Accessory.Neck', 'Accessory.Back', 'Accessory.Hand.L', 'Accessory.Hand.R', 'Accessory.Mouth',
  'Cap.01', 'Cap.02', 'Cap.03', 'Scarf.L.01', 'Scarf.L.02', 'Scarf.R.01', 'Scarf.R.02'];
const BI = {}; BONES.forEach((b, i) => BI[b] = i);
const PARENT = { Pelvis: 'Root', Spine: 'Pelvis', Chest: 'Spine', Neck: 'Chest', Head: 'Neck', Belly: 'Spine', 'FrontLeg.L.01': 'Chest', 'FrontLeg.R.01': 'Chest', 'HindLeg.L.01': 'Pelvis', 'HindLeg.R.01': 'Pelvis', 'Tail.01': 'Pelvis', 'Accessory.Neck': 'Chest', 'Accessory.Back': 'Chest', 'Accessory.Hand.L': 'Paw.Front.L', 'Accessory.Hand.R': 'Paw.Front.R', 'Paw.Front.L': 'FrontLeg.L.04', 'Paw.Front.R': 'FrontLeg.R.04', 'Paw.Hind.L': 'HindLeg.L.04', 'Paw.Hind.R': 'HindLeg.R.04', 'Cap.01': 'Accessory.Hat', 'Scarf.L.01': 'Accessory.Neck', 'Scarf.R.01': 'Accessory.Neck' };
for (const b of BONES) if (!PARENT[b] && b !== 'Root') { const m = b.match(/^(.*\.)0([2-9])$/); PARENT[b] = m ? m[1] + '0' + (m[2] - 1) : 'Head'; }

/* 顏色：取自三視圖 */
const COL = { body: '#b5d9f1', ear: '#568fbe', belly: '#fff5e1', dark: '#1b2026', line: '#1a1e24', pad: '#8cc4e4', brow: '#3b86b2' };

/* 尺寸 */
const DIM = {
  pel: [0, .40, .02], spi: [0, .52, .02], che: [0, .64, .012], head: [0, 1.23, 0], neckLocal: [0, -.30, -.03], seg: .12,
  headR: [.470, .445, .432],
  /* 耳朵中心線（頭部座標，左耳）與關節 */
  earPath: [[.262, .384, -.030], [.322, .342, -.036], [.406, .240, -.050], [.484, .070, -.068], [.538, -.126, -.082], [.556, -.300, -.090]], earJ: [[.270, .380, -.030], [.406, .240, -.050], [.515, -.008, -.075], [.555, -.266, -.090]],
  tailPath: [[0, .428, -.140], [0, .434, -.205], [0, .450, -.262], [0, .486, -.296], [0, .536, -.308], [0, .592, -.299]], tailJ: [[0, .431, -.180], [0, .444, -.244], [0, .470, -.284], [0, .512, -.304], [0, .568, -.303]]
};
/* 過四個關節的平滑曲線：耳朵沿著它彎 */
const spline4 = (p, u) => { const n = p.length - 1, x = clamp(u) * n, i = Math.min(x | 0, n - 1), f = x - i, b = p[i], c = p[i + 1], a = i ? p[i - 1] : V.mad(b, V.sub(c, b), -1), d = i < n - 1 ? p[i + 2] : V.mad(c, V.sub(c, b), 1), o = [0, 0, 0], t = [0, 0, 0]; for (let j = 0; j < 3; j++) { const k1 = c[j] - a[j], k2 = 2 * a[j] - 5 * b[j] + 4 * c[j] - d[j], k3 = 3 * b[j] - a[j] - 3 * c[j] + d[j]; o[j] = .5 * (2 * b[j] + k1 * f + k2 * f * f + k3 * f * f * f); t[j] = k1 + 2 * k2 * f + 3 * k3 * f * f; } return [o, V.norm(t)]; };
DIM.earC = Array.from({ length: 16 }, (_, i) => spline4(DIM.earJ, i / 15)[0]); DIM.earB = [0, 1, 2, 3, 4].map(i => spline4(DIM.earJ, i / 5));
DIM.earL = [0, 1, 2].map(i => V.dist(DIM.earJ[i], DIM.earJ[i + 1])); DIM.earD = [0, 1, 2].map(i => V.norm(V.sub(DIM.earJ[i + 1], DIM.earJ[i])));
DIM.tailL = [0, 1, 2, 3].map(i => V.dist(DIM.tailJ[i], DIM.tailJ[i + 1])); DIM.tailD = [0, 1, 2, 3].map(i => V.norm(V.sub(DIM.tailJ[i + 1], DIM.tailJ[i])));

/* 四肢：關節、末端（掌心）、半徑、手肘方向 */
const LIMBS = {
  fl: { n: 'FrontLeg.L', paw: 'Paw.Front.L', sd: 1, j: [.232, .704, .008], e: [.418, .752, .010], r: .099, par: 'Chest', pole: V.norm([.5, -.6, -.5]) },
  fr: { n: 'FrontLeg.R', paw: 'Paw.Front.R', sd: -1, j: [-.232, .704, .008], e: [-.418, .752, .010], r: .099, par: 'Chest', pole: V.norm([-.5, -.6, -.5]) },
  hl: { n: 'HindLeg.L', paw: 'Paw.Hind.L', sd: 1, j: [.146, .355, -.024], e: [.180, .072, -.022], r: .127, par: 'Pelvis', pole: V.norm([.45, .55, .6]) },
  hr: { n: 'HindLeg.R', paw: 'Paw.Hind.R', sd: -1, j: [-.146, .355, -.024], e: [-.180, .072, -.022], r: .127, par: 'Pelvis', pole: V.norm([-.45, .55, .6]) }
};
const DOWN = [0, -1, 0];
for (const k in LIMBS) { const L = LIMBS[k]; L.d = V.norm(V.sub(L.e, L.j)); L.len = V.dist(L.e, L.j); L.l = [L.len * .5, L.len * .5]; L.pc = L.e; L.rb = Q.from(DOWN, L.d); L.rbp = k[0] === 'h' ? Q.id() : L.rb; }
const FOOT_Y = .072, HAND_Y = .092;

/* —— 距離場 —— */
const torsoSDF = (x, y, z) => D.smin(D.ell(x, y - .500, z - .024, .287, .232, .250), D.ell(x, y - .735, z - .014, .222, .215, .168), .15);
/* 頭：接近球形、下半部飽滿，臉的下緣微微往前 */
const headSDF = (x, y, z) => {
  const s = x < 0 ? -x : x; let d = D.ell(s, y, z + .008, .466, .445, .414);
  d = D.smin(d, D.ell(s - .190, y + .165, z + .010, .276, .238, .270), .13);
  return D.smin(d, D.ell(s, y + .195, z - .196, .206, .208, .250), .10);
};
/* 腿：圓柱加上三趾腳掌，腳底平 */
const legSDF = (x, y, z) => {
  /* 頂端是以髖關節為中心的圓球，腿怎麼轉都不會有尖角凸出來 */
  const t = clamp((.355 - y) / .355), cx = lerp(.146, .178, t), rx = Math.hypot(x - cx, z + .030) - (.124 + .006 * t), hy = -y, rr = .05;
  let d = y > .355 ? Math.hypot(x - .146, y - .355, z + .030) - .124 : Math.min(Math.max(rx + rr, hy + rr), 0) + Math.hypot(Math.max(rx + rr, 0), Math.max(hy + rr, 0)) - rr;
  const f = x - .180, toe = (o, l) => D.cap(f, y, z, [o * .92, .070, -.07], [o, .068, l], .069, .067);
  let g = D.smin(D.smin(toe(-.069, .088), toe(.069, .088), .02), toe(0, .108), .020);
  g = D.smin(g, D.box(f, y - .036, z - .004, .112, .034, .135, .032), .02);
  return D.smin(d, g, .034);
};
/* 下巴只帶動下唇以下的皮膚；上唇到下唇之間留給口腔，張嘴時皮膚才不會蓋到嘴巴裡 */
const jawR = (x, y, z) => smooth(.23, .06, Math.hypot(x * .85, (y + .40) * 1.1, (z - .30) * .7)), jawMask = (x, y, z) => jawR(x, y, z) * smooth(-.345, -.418, y);
/* 臉頰鼓起時避開眼睛，眼睛才不會被皮膚蓋住 */
const cheekMask = (x, y, z, sd) => smooth(.20, .02, Math.hypot(x - sd * .300, y + .225, (z - .23) * .8)) * smooth(.066, .138, Math.hypot(x - sd * .205, y + .134));

/* 沿曲線放樣：每一圈是橢圓，兩端自然收圓 */
function loft(path, prof, n, m, wAxis) {
  const L = path.length - 1, cr = t => { const u = clamp(t) * L, i = Math.min(u | 0, L - 1), f = u - i, a = path[Math.max(i - 1, 0)], b = path[i], c = path[i + 1], d = path[Math.min(i + 2, L)]; return [0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f)); };
  const pt = (u, v) => { const t = (1 - Math.cos(clamp(u) * PI)) / 2, c = cr(t), T = V.norm(V.sub(cr(t + .01), cr(t - .01))), wv = wAxis(t), W = V.norm(V.sub(wv, V.mul(T, V.dot(wv, T)))), N = V.cross(T, W), [w, h] = prof(t), a = v * TAU; return V.add(c, V.add(V.mul(W, Math.cos(a) * w), V.mul(N, Math.sin(a) * h))); };
  const p = [], nn = [], i = [], e = .004;
  for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) {
    const u = a / n, v = b / m, P = pt(u, v); let N;
    if (a === 0 || a === n) N = V.norm(V.sub(cr(a ? 1 : 0), cr(a ? .97 : .03))); else { N = V.norm(V.cross(V.sub(pt(u, v + e), pt(u, v - e)), V.sub(pt(u + e, v), pt(u - e, v)))); if (V.dot(N, V.sub(P, cr((1 - Math.cos(u * PI)) / 2))) < 0) N = V.mul(N, -1); }
    p.push(...P); nn.push(...N);
  }
  const q = pt(.5, 0), q1 = pt(.5 + 1 / n, 0), q2 = pt(.5, 1 / m), c0 = cr(.5), flip = V.dot(V.cross(V.sub(q1, q), V.sub(q2, q)), V.sub(q, c0)) < 0;
  for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) { const k = a * (m + 1) + b; flip ? i.push(k, k + 1, k + m + 2, k, k + m + 2, k + m + 1) : i.push(k, k + m + 2, k + 1, k, k + m + 1, k + m + 2); }
  return { p, n: nn, i };
}
/* 剖面表：[位置,值]，平滑曲線插值 */
const table = (t, k) => { const n = k.length; if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < n; i++) if (t <= k[i][0]) { const a = k[i - 1], b = k[i], h = b[0] - a[0], s = (b[1] - a[1]) / h, p = i > 1 ? (b[1] - k[i - 2][1]) / (b[0] - k[i - 2][0]) : s, q = i < n - 1 ? (k[i + 1][1] - a[1]) / (k[i + 1][0] - a[0]) : s, u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u; return a[1] * (2 * u3 - 3 * u2 + 1) + b[1] * (3 * u2 - 2 * u3) + h * (p * (u3 - 2 * u2 + u) + q * (u3 - u2)); } return k[n - 1][1]; };
const round2 = (t, a, b) => Math.sqrt(Math.max(0, t < a ? 1 - ((a - t) / a) ** 2 : t > 1 - b ? 1 - ((t - 1 + b) / b) ** 2 : 1));
const mirror = (P, sd) => P.map(p => [p[0] * sd, p[1], p[2]]);
const earMesh = (sd, k) => loft(mirror(DIM.earPath, sd), t => { const r = round2(t, .13, .27); return [table(t, [[0, .088], [.1, .108], [.2, .133], [.36, .171], [.56, .205], [.78, .216], [1, .205]]) * r, table(t, [[0, .058], [.1, .067], [.25, .091], [.42, .118], [.62, .144], [.8, .153], [1, .147]]) * r]; }, Math.round(26 * k), Math.round(26 * k), () => [-.24 * sd, 0, -.97]);
const armMesh = (sd, k) => { const L = LIMBS[sd > 0 ? 'fl' : 'fr'], a = V.mad(L.j, L.d, -.090), b = V.mad(L.e, L.d, .103), l = V.dist(a, b); return loft([a, V.lerp(a, b, .33), V.lerp(a, b, .66), b], t => { const w = table(t, [[0, .090], [.45, .096], [.8, .103], [1, .104]]) * round2(t, .090 / l, .110 / l); return [w, w]; }, Math.round(35 * k), Math.round(28 * k), () => [0, 0, 1]); };
const tailMesh = k => loft(DIM.tailPath, t => { const w = table(t, [[0, .060], [.3, .066], [.55, .066], [.75, .054], [.9, .038], [1, .028]]) * round2(t, .10, .10); return [w * 1.05, w]; }, Math.round(20 * k), Math.round(16 * k), () => [1, 0, 0]);

/* A local frame follows the slope of the muzzle. The outer loops sit on the
   original SDF. The inner loops turn inwards into the oral cavity. */
const Muzzle = (()=>{
  const cy=-.318,cz=.39845,U=.75,F=Math.sqrt(1-U*U),rx=.168,ry=.145;
  const pt=(x,v,d)=>[x,cy+v*U-d*F,cz+v*F+d*U];
  const local=([x,y,z])=>[x,(y-cy)*U+(z-cz)*F,(z-cz)*U-(y-cy)*F];
  function depth(x,v){
    let d=0;
    for(let i=0;i<9;i++){
      const e=headSDF(...pt(x,v,d));d-=e;
      if(Math.abs(e)<.00001)break
    }
    return d
  }
  function seat(mesh){
    const p=mesh.p;
    for(let i=0;i<p.length;i+=3){
      if(Math.abs(p[i])>rx||p[i+1]>-.157||p[i+2]<.146)continue;
      const [x,v,d]=local(p.slice(i,i+3)),r=Math.hypot(x/rx,v/ry);
      if(r>=.99||d<-.118)continue;
      const dip=.075*smooth(.99,.63,r);
      p[i+1]+=F*dip;p[i+2]-=U*dip
    }
    return mesh
  }
  return {pt,local,rx,ry,depth,seat}
})();

const BLUU = { keys: [], keyIx: {} };

/* 臉部表面位置與法線（從正前方投影） */
const faceSurf = (x, y) => {
  y = Math.max(y, -.408); let z = .66; for (let i = 0; i < 30; i++) { const d = headSDF(x, y, z); if (d < .0004) break; z -= d * .9; if (z < -.2) break; }
  const e = .004, n = V.norm([headSDF(x + e, y, z) - headSDF(x - e, y, z), headSDF(x, y + e, z) - headSDF(x, y - e, z), headSDF(x, y, z + e) - headSDF(x, y, z - e)]);
  return { p: [x, y, z], n };
};

/* —— 組裝皮膚網格。h 為網格大小：數字越小越細 —— */
function buildSkin(h) {
  return runSetup(stageSkin(h));
}
// Only the modelling tools need the editable Geo objects. In the app,
// finish one section, upload it and drop the temporary arrays before
// starting the next. G.mesh retains the packed data for context restore.
function* stageSkin(h, upload = false) {
  const t = {}, k = clamp(.026 / h, .6, 1.5), I = n => BI[n]; let g = new Geo();
  /* 軀幹 */
  g.add(yield* meshPasses(torsoSDF, [-.34, .22, -.30], [.34, 1.0, .34], h), [0, 0, 0], COL.body, { sheen: 1, bone: P => { const y = P[1], c = smooth(.52, .72, y), p = 1 - smooth(.38, .56, y), s = Math.max(1 - c - p, 0), b = .7 * smooth(.26, .03, Math.hypot(P[0], y - .52)) * smooth(.05, .22, P[2]), r = 1 - b; return [[I('Belly'), b], [I('Chest'), r * c], [I('Pelvis'), r * p], [I('Spine'), r * s]]; } });
  /* 四肢的權重：相鄰兩節平順交接；腳掌整塊跟著腳掌骨 */
  const limbW = (L, u, end, pw = 0) => { const n = i => I(L.n + '.0' + (i + 1)); let o = [[I(L.paw), 1]]; if (u <= 0) o = [[n(0), 1]]; else for (let i = 0; i < 4; i++) { const a = i / 4, b = i < 3 ? (i + 1) / 4 : end; if (u < b) { let f = clamp((u - a) / (b - a)); f = lerp(f, f * f * (3 - 2 * f), .5); o = [[n(i), 1 - f], [i < 3 ? n(i + 1) : I(L.paw), f]]; break; } } if (pw > 0) { o = o.map(([k, w]) => [k, w * (1 - pw)]); const q = o.find(x => x[0] === I(L.paw)); q ? q[1] += pw : o.push([I(L.paw), pw]); } return o; };
  yield 'body';
  /* 手 */
  for (const c of ['fl', 'fr']) { const L = LIMBS[c]; g.add(armMesh(L.sd, k), [0, 0, 0], COL.body, { sheen: 1, wind: c === 'fl' ? .3 : .4, bone: P => limbW(L, V.dot(V.sub(P, L.j), L.d) / L.len, 1) }); }
  yield 'body';
  /* 腿 */
  const lm = yield* meshPasses(legSDF, [0, -.04, -.22], [.36, .51, .24], h * .78);
  for (const c of ['hl', 'hr']) { const L = LIMBS[c], m = c === 'hl' ? lm : { p: lm.p.map((v, i) => i % 3 ? v : -v), n: lm.n.map((v, i) => i % 3 ? v : -v), i: lm.i.map((v, i, a) => i % 3 === 0 ? v : i % 3 === 1 ? a[i + 1] : a[i - 1]) }; g.add(m, [0, 0, 0], COL.body, { sheen: 1, wind: c === 'hl' ? .1 : .2, bone: P => limbW(L, (L.j[1] - P[1]) / L.len, .86, smooth(.03, .085, P[2]) * smooth(.175, .135, P[1])) }); }
  yield 'body';
  /* 尾巴 */
  { const J = DIM.tailJ, w = P => { const o = []; for (let i = 0; i < 4; i++) { const m = V.lerp(J[i], J[i + 1], .5), d = V.dist(P, m); o.push([I('Tail.0' + (i + 1)), Math.exp(-d * d / .0022)]); } return o; }; g.add(tailMesh(k), [0, 0, 0], COL.body, { sheen: 1, wind: .5, bone: w }); }
  if (upload) t.mb = G.mesh(g); else t.body = g;
  g = null;
  yield 'body';
  /* 頭 */
  g = new Geo(); g.add(Muzzle.seat(yield* meshPasses(headSDF, [-.54, -.50, -.49], [.54, .50, .52], h)), DIM.head, COL.body, { sheen: 1, bone: (P, p) => { const j = jawMask(...p), a = cheekMask(p[0], p[1], p[2], 1), b = cheekMask(p[0], p[1], p[2], -1); return [[I('Head'), Math.max(1 - j - a - b, .0001)], [I('Jaw'), j], [I('Cheek.L'), a], [I('Cheek.R'), b]]; } });
  if (upload) t.mh = G.mesh(g); else t.head = g;
  g = null;
  yield 'body';
  /* 耳朵與肉墊 */
  g = new Geo();
  for (const sd of [1, -1]) {
    const S = sd > 0 ? 'L' : 'R', C = mirror(DIM.earC, sd), N = C.length - 1;
    g.add(earMesh(sd, k), DIM.head, COL.ear, { sheen: .9, bone: (P, p) => { let b = 9, v = 0; for (let i = 0; i < N; i++) { const d = V.sub(C[i + 1], C[i]), u = clamp(V.dot(V.sub(p, C[i]), d) / V.dot(d, d), i ? 0 : -1, i < N - 1 ? 1 : 2), e = V.dist(p, V.mad(C[i], d, u)); if (e < b) { b = e; v = (i + u) / N; } } const u = clamp(v * 5, 0, 4), i = Math.min(u | 0, 3), f = u - i; return [[I(`Ear.${S}.0${i + 1}`), 1 - f], [I(`Ear.${S}.0${i + 2}`), f]]; } });
  }
  if (upload) t.me = G.mesh(g); else t.ears = g;
  return t;
}

/* —— 表情網格：眼、眉、人中、嘴，以 Shape Key 變形 —— */
function buildFace() {
  return runSetup(stageFace());
}
function* stageFace() {
  const g = new Geo(), K = {}, a0 = a => 1 - a;
  const patch = (nu, nv, base, keys, fn, col, o) => {
    const eva = q => { const P = [], c = (nu + 1) * (nv + 1); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [x, y, l] = fn(i / nu * 2 - 1, j / nv * 2 - 1, q), s = faceSurf(x, y); P.push(V.mad(s.p, s.n, l)); }
      const N = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = P[j * (nu + 1) + Math.min(i + 1, nu)], b = P[j * (nu + 1) + Math.max(i - 1, 0)], d = P[Math.min(j + 1, nv) * (nu + 1) + i], e = P[Math.max(j - 1, 0) * (nu + 1) + i]; let n = V.cross(V.sub(a, b), V.sub(d, e)); if (V.len(n) < 1e-9) n = faceSurf(P[j * (nu + 1) + i][0], P[j * (nu + 1) + i][1]).n; n = V.norm(n); if (n[2] < 0) n = V.mul(n, -1); N.push(n); } return { P, N, c }; };
    const B = eva(base), idx = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); }
    const off = g.count;
    g.add({ p: B.P.flat(), n: B.N.flat(), i: idx }, DIM.head, typeof col === 'function' ? (() => { let k = 0; return () => { const i = k % (nu + 1), j = k / (nu + 1) | 0; k++; return col(i / nu * 2 - 1, j / nv * 2 - 1); }; })() : col, Object.assign({ sheen: 0 }, o));
    for (const k in keys) { const E = eva(Object.assign({}, base, keys[k])), d = []; for (let i = 0; i < B.c; i++) d.push(...V.sub(E.P[i], B.P[i]), ...V.sub(E.N[i], B.N[i])); (K[k] = K[k] || []).push({ off, d: new Float32Array(d) }); }
  };
  /* 眼睛：三視圖量得間距 ±0.205、半徑約 0.072 */
  const EY = -.134, EX = .205;
  BLUU.gleamBase=new Float32Array(8);
  BLUU.lenses=[];
  for (const sd of [1, -1]) {
    yield 'eye';
    const S = sd > 0 ? '_L' : '_R', bone = BI['Eye.' + S[1]];
    const base = { w: .0705, h: .0745, c: 0, lt: 9, ls: 0, lb: -9, lc: 0, th: 0, d: .017, y: 0, ch: 0 };
    const keys = {
      ['Eye_Blink' + S]: { w: .076, h: 0, c: -.042, th: .0112, d: .007, y: -.016 },
      ['Eye_Happy' + S]: { w: .076, h: 0, c: .064, th: .0122, d: .007, y: .002 },
      ['Eye_Half' + S]: { w: .074, h: .068, lt: .010, ls: -.013 * sd, y: -.008, d: .013 },
      ['Eye_Wide' + S]: { w: .080, h: .091 },
      ['Eye_Slant' + S]: { w: .073, h: .070, lt: .023, ls: .038 * sd, d: .014, y: -.005 },
      ['Eye_Sad' + S]: { w: .072, h: .073, lt: .030, ls: -.034 * sd, d: .015, y: -.004 },
      ['Eye_Tight' + S]: { ch: 1, th: .0126, d: .007 },
      ['Eye_Squint' + S]: { w: .075, h: .070, lb: -.058, lc: .046, d: .014, y: -.002 },
      ['Eye_Drowsy'+S]: {w:.073,h:.061,lt:-.008,ls:-.005*sd,y:-.005,d:.012 },
      ['Eye_Focus'+S]: {w:.062,h:.066,lt:.049,lb:-.062,d:.019 },
      ['Eye_Sparkle' + S]: { w: .077, h: .083 }
    };
    const eye = (u, v, q) => {
      const X = Math.sin(u * PI / 2), C = Math.cos(u * PI / 2);
      if (q.ch) { const a = Math.abs(u), g = clamp(u * 6, -1, 1), t = q.th * Math.pow(1 - Math.pow(a, 10), .5) * v; return [sd * EX + sd * (.046 - .090 * a0(a)) - .42 * t * lerp(2, 1, Math.abs(g)), EY - .004 + .042 * u + sd * g * .91 * t, .003 + q.d * Math.sqrt(1 - v * v)]; }
      let t = Math.min(q.h * C, q.lt + q.ls * X), b = Math.max(-q.h * C, q.lb + q.lc * (1 - X * X)); if (t < b) t = b = (t + b) / 2;
      const hh = Math.max((t - b) / 2, q.th * Math.pow(C, .45)), y = (t + b) / 2 + q.c * (1 - X * X) - q.c * .5 + q.y;
      return [sd * EX + q.w * X, EY + y + v * hh, .003 + q.d * Math.sqrt(Math.max(1 - X * X - v * v * C * C, 0))];
    };
    /* 左上眼神光黏在眼面。下緣保留一點窗光，閉眼時收回。 */
    const off=g.count, at=BLUU.lenses.length*4;
    patch(24,12,base,keys,eye,COL.dark,{gloss:.34,bone,wind:.02}); // surface tag below the first IK range
    for(let j=0;j<=12;j++)for(let i=0;i<=24;i++){
      const u=(i/24-.5)*PI,x=Math.sin(u),y=Math.cos(u)*(j/6-1);
      const r=Math.hypot(x,y);
      const light=smooth(.46,.75,r)*smooth(1,.77,r)*smooth(.04,-.65,y);
      const k=4*(off+j*25+i);
      g.c[k]+=.074*light;g.c[k+1]+=.149*light;g.c[k+2]+=.209*light;
    }
    const anchor=off+8*25+10;
    BLUU.lenses.push({off,at,anchor,key:'Eye_Sparkle'+S});
    BLUU.gleamBase.set([g.p[anchor*3],g.p[anchor*3+1],.0255,1],at);
    /* 眉毛：平常藏在皮膚下，需要表情時才浮出來 */
    const bw = { vis: 0, y: .02, r: 0, c: .012 }, bk = { ['Brow_Round'+S]: {vis:1,y:.027,r:.06,c:.030}, ['Brow_Level'+S]: {vis:1,y:.017,r:0,c:.003}, ['Brow_Up' + S]: { vis: 1, y: .050, r: -.10, c: .022 }, ['Brow_Angry' + S]: { vis: 1, y: .010, r: .40, c: .004 }, ['Brow_Sad' + S]: { vis: 1, y: .030, r: -.42, c: .008 } };
    patch(12, 4, bw, bk, (u, v, q) => { const L = .044 * (.3 + .7 * q.vis), t = .0118 * Math.sqrt(1 - Math.pow(Math.abs(u), 5)) * v * (.2 + .8 * q.vis), a = q.r * sd, x = u * L, y = q.c * (1 - u * u); return [sd * (EX + .002) + x * Math.cos(a) - (y + t) * Math.sin(a), EY + .112 + q.y + x * Math.sin(a) + (y + t) * Math.cos(a), q.vis ? .003 + .006 * Math.sqrt(1 - v * v) : -.022]; }, COL.brow, { bone: BI['Brow.' + S[1]] });
  }
  yield 'face';
  /* 嘴：人中短直線接兩道淺弧，嘴角略高。張嘴時上緣從 ω 形漸漸變成橢圓，下緣永遠是平順的 U */
  const MY = -.304, mb = { W: .098, D: .031, k: 1, cu: .003, tc: 0, O: 0, sp: .5, wv: 0, as: 0, th: .0080, tl: .0064, tg: 0, bl: 0, y: 0 };
  const mk = {
    Mouth_Rest:{W:.090,D:.015,cu:.006,y:-.003,th:.0066},
    Mouth_Lick:{W:.072,D:.015,k:.37,cu:.003,O:.011,y:-.004,lick:1},
    Mouth_Beam:{W:.112,D:.032,O:.040,cu:.035,y:.004,tg:.33},
    Mouth_Sigh:{W:.036,D:.003,k:0,tc:.012,O:.015,cu:0,y:-.012,tg:.05},
    Mouth_A: { W: .082, D: .020, O: .056, cu: .008, y: .002, tg: .2 }, Mouth_I: { W: .112, D: .027, O: .015, cu: .018, y: .002 }, Mouth_U: { W: .030, D: .001, k: 0, cu: 0, tc: .021, O: .027, y: -.020, th: .0062, tl: .0062 },
    Mouth_E: { W: .098, D: .023, O: .036, cu: .014, y: .002, tg: .1 }, Mouth_O: { W: .045, D: .001, k: 0, cu: 0, tc: .032, O: .048, y: -.024, th: .0064, tl: .0064 },
    Mouth_Smile: { W: .114, D: .036, cu: .024 }, Mouth_Laugh: { W: .110, D: .026, O: .066, cu: .022, tg: .35, y: .004 }, Mouth_Frown: { W: .074, D: -.018, cu: -.020, y: -.020 },
    Mouth_Pout: { W: .050, D: -.017, cu: -.004, y: -.022, th: .0078 }, Mouth_Wavy: { W: .084, D: .004, cu: .004, wv: .012, y: -.014 }, Mouth_Flat: { W: .058, D: .002, cu: .002, y: -.016 },
    Mouth_Smirk_L: { W: .100, D: .028, cu: .010, as: .024 }, Mouth_Smirk_R: { W: .100, D: .028, cu: .010, as: -.024 },
    Mouth_Yawn: { W: .066, D: .001, k: 0, cu: 0, tc: .042, O: .066, y: -.034, tg: .30, th: .0066, tl: .0066 }, Mouth_Blep: { bl: 1 },
    Mouth_M: { W: .070, D: .013, cu: .002, y: -.012, th: .0074 }, Mouth_Grin: { W: .124, D: .030, O: .028, cu: .032, y: .006 }, Mouth_Kiss: { W: .019, D: .001, k: 0, cu: 0, tc: .014, O: .017, y: -.022, th: .0066, tl: .0066 }, Mouth_Chew: { W: .074, D: .017, cu: .004, as: .013, y: -.008, th: .0084 }
  };
  /* No hidden lines. Both lips bound one continuous opening even at 1% smile.
     The chin carries a progressively larger share of the lower loops. */
  const {pt,depth,rx,ry}=Muzzle;
  const oral=(q)=>{
    const open=q.O>0||q.bl||q.lick;
    const oo=q.bl?.029:q.lick?.026:q.O;
    const w=q.bl?.091:q.lick?.078:q.W;
    const yy=.018+(q.bl?.002:q.y*1.07);
    const ring=u=>{
      const t=Math.abs(u),h=Math.sqrt(Math.max(0,1-u*u));
      const offset=yy+1.17*(q.cu+Math.sign(u)*q.as)*t*t;
      const cup=Math.sqrt(Math.max(0,4*t*(1-t)));
      const arch=(q.bl?.020:q.lick?.015:q.D*q.k*(open?.62:.93))*1.18;
      const top=offset-arch*cup+q.tc*1.08*h+q.wv*Math.sin(u*PI*2.4);
      const btm=open?Math.min(top-.003*h,offset-(oo*1.11+Math.max(q.D,0)*.76)*Math.pow(h,2*q.sp)):top;
      return [top,btm]
    };
    return {w,yy,ring,open,oo}
  };
  // One topology for every key. Side walls share positions with the rolled lip.
  const N=80,rows=22,JA=BI.Jaw,HD=BI.Head;
  function* keysPart(make,opt){
    const base=make(mb),off=g.count,len=base.p.length/3;
    let c=0,b=0;
    g.add(base,DIM.head,()=>base.color[c++],{sheen:opt.sheen,gloss:opt.gloss,emi:opt.emi,
      bone:()=>{const j=base.jaw[b++];return [[HD,1-j],[JA,j]]}});
    for(const name in mk){
      const t=make({...mb,...mk[name]}),d=new Float32Array(len*6);
      for(let i=0;i<len;i++)for(let k=0;k<3;k++){
        d[6*i+k]=t.p[3*i+k]-base.p[3*i+k];
        d[6*i+3+k]=t.n[3*i+k]-base.n[3*i+k]
      }
      (K[name]??=[]).push({off,d});
      yield 'expressionKey'
    }
    return {off,len}
  }
  function geometry(){
    const p=[],i=[],color=[],jaw=[];
    function put(a,col,j=0){p.push(...a);color.push(col);jaw.push(j)}
    function stitch(count,j,reverse=false){
      for(let k=0;k<count;k++){
        const a=j*count+k,b=j*count+(k+1)%count;
        if(!reverse)i.push(a,a+count,b,b,a+count,b+count);
        else i.push(a,b,a+count,b,b+count,a+count)
      }
    }
    function finish(){
      const n=new Array(p.length).fill(0);
      for(let h=0;h<i.length;h+=3){
        const a=i[h]*3,b=i[h+1]*3,c=i[h+2]*3;
        const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
        const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
        for(const q of [a,b,c]){n[q]+=nx;n[q+1]+=ny;n[q+2]+=nz}
      }
      for(let a=0;a<p.length;a+=3){
        const l=Math.hypot(n[a],n[a+1],n[a+2]);if(l<1e-14){n[a+2]=1;continue}
        n[a]/=l;n[a+1]/=l;n[a+2]/=l
      }
      return {p,i,n,jaw,color}
    }
    return {p,i,put,stitch,finish}
  }
  const skinLoop=8;
  const mouthMesh=q=>{
    const m=geometry(),s=oral(q),edges=[],cols=['#2e2630','#24212c','#25202a','#2c1d29','#321f2b','#582637','#622439','#541929','#421a2c','#381725','#321522','#321522','#321522','#321522'];
    for(let k=0;k<N;k++){
      const a=k*TAU/N,u=Math.cos(a),v=Math.sin(a),t=Math.abs(u),c=Math.abs(v),[top,bot]=s.ring(u);
      const y=(k<=N/2?top:bot),margin=(q.th+.0013)*(q.k===0?.87:1);
      const rim=[u*s.w,y+(k<=N/2?1:-1)*(s.open?.0004:-.0011)*c];
      const vec=V.norm([u*(.32+1.9*t**8),v*2,0]);
      const outer=[rx*u,ry*v],end=pt(...outer,depth(...outer));
      const jaw=jawMask(...end),jawRing=.70*(k<=N/2?0:Math.pow(c,1.1));
      edges.push({u,v,c,rim,outer,margin,vec,jaw,jawRing})
    }
    for(let j=0;j<rows;j++){
      for(const {u,v,c,rim,outer,margin,vec,jaw,jawRing} of edges){
        let x,y,d,jw,col;
        if(j<skinLoop){
          const a=[1.114,1.02,.93,.77,.59,.38,.19,.042][j];
          x=lerp(rim[0]+margin*vec[0],outer[0],a);
          y=lerp(rim[1]+margin*vec[1],outer[1],a);
          d=depth(x,y)+[-.0033,.00065,.0009,.001,.0012,.0017,.0022,.0016][j];
          jw=lerp(jawRing,jaw,smooth(0,.9,a));col=COL.body
        }else{
          const r=j-skinLoop;
          const radius=[1.04,.84,.54,.21,.06,0,0,0,0,0,0,0,0,0][r]*margin;
          const amt=[0,0,0,0,0,.005,.019,.05,.12,.25,.44,.67,.86,.972][r];
          x=(rim[0]+radius*vec[0])*(1-amt);
          y=lerp(rim[1]+radius*vec[1],s.yy-.028,amt);
          d=depth(x,y)+[.0016,.0022,.0027,.0028,.0024,-.001,-.005,-.012,-.019,-.026,-.032,-.035,-.037,-.038][r];
          jw=lerp(jawRing,.34,amt);
          col=r<4?cols[r]:mixc(cols[r],'#b24b5d',clamp(-v)*(.65-.6*amt))
        }
        m.put(pt(x,y,d),col,jw)
      }
      if(j)m.stitch(N,j-1,true)
    }
    const center=m.p.length/3;m.put(pt(0,s.yy-.028,-.038),'#321522',.34);
    for(let k=0;k<N;k++)m.i.push((rows-1)*N+k,(rows-1)*N+(k+1)%N,center);
    const out=m.finish();
    for(let i=0;i<N*2;i++){
      const [x,y,z]=out.p.slice(i*3,i*3+3),e=.002;
      const n=V.norm([headSDF(x+e,y,z)-headSDF(x-e,y,z),headSDF(x,y+e,z)-headSDF(x,y-e,z),headSDF(x,y,z+e)-headSDF(x,y,z-e)]);
      for(let k=0;k<3;k++)out.n[i*3+k]=n[k]
    }
    return out
  };
  BLUU.oral=yield* keysPart(mouthMesh,{sheen:.62,gloss:.02,emi:.010});
  // Short, rounded philtrum. The root is buried in the nose, the foot in the lip.
  const bridge=q=>{
    const s=oral(q),m=geometry(),n=10;
    for(let j=0;j<=8;j++){
      const t=j/8,v=lerp(s.ring(0)[0]+.004,.071,t);
      for(let k=0;k<n;k++){
        const a=k*TAU/n,r=lerp(.0064,.0075,t);
        m.put(pt(r*Math.cos(a),v,depth(0,v)+.0008+r*.55*Math.sin(a)),COL.line)
      }
      if(j)m.stitch(n,j-1,false)
    }
    return m.finish()
  };
  yield* keysPart(bridge,{sheen:.13,gloss:.13,emi:0});
  yield 'face';
  /* A volumetric tongue with a rolled tip, dark root and shallow median sulcus.
     Moving along an arc lets a lick pass over the nose instead of turning a
     single-sided patch inside out. */
  const tong=q=>{
    const s=oral(q),m=geometry(),n=32,l=22,[top,bot]=s.ring(0),height=top-bot;
    const grow=q.bl||q.lick,lick=q.lick;
    const path=t=>{
      if(lick){
        const v=smooth(.21,1,t);
        // Roll around the nose pad. Add clearance on the exposed side
        // while keeping the tongue attached just inside the lower lip.
        const clearance=0.01035*smooth(.40,.88,t);
        return [.029*v,lerp(top-.022,.135,v)+.6614378*clearance,
          -.018+.054*smooth(0,.45,t)+.013*smooth(.33,.79,t)-.016*smooth(.75,1,t)+.75*clearance]
      }
      if(q.bl){
        return [.005*Math.sin(t*PI),top-.024-.067*smooth(.21,1,t),-.015+.038*smooth(0,.51,t)+.005*Math.sin(t*PI)]
      }
      if(!s.open)return [0,-.043+.029*t,-.043+.025*t];
      const scale=Math.max(.002,height);
      return [0,bot+scale*(.05+(.38+.16*q.tg)*t),-.023+(.017-.021*(1-smooth(0,.034,height)))*smooth(.02,1,t)]
    };
    for(let j=0;j<=l;j++){
      const t=j/l,p=path(t),b=path(t-.002),a=path(t+.002);
      const dy=a[1]-b[1],dz=a[2]-b[2],len=Math.hypot(dy,dz)||1;
      let cap=Math.sqrt(Math.max(.0004,1-Math.max(0,(t-(grow?.59:.35))/(grow?.41:.65))**2));
      const w=(grow?(lick?.030:.034)*(.84+.16*smooth(0,.5,t)):s.w*(s.open?.68:.15))*cap;
      const thick=(grow?.0105:.009)*cap;
      for(let k=0;k<n;k++){
        const angle=k*TAU/n,u=Math.cos(angle),v=Math.sin(angle);
        const groove=Math.exp(-u*u*38)*smooth(.06,.5,t)*(1-smooth(.84,1,t))*(grow?(q.bl?v<0:v>0):v>0);
        const r=v*thick*(1-.21*groove);
        const x=p[0]+u*w,y=p[1]-dz/len*r,d=p[2]+dy/len*r-.007*u*u*cap*(grow?.35:1);
        const shade=mixc('#ad4058','#ff97a8',.14+.86*smooth(.12,.84,t));
        m.put(pt(x,y,d),mixc(shade,'#d75c71',groove*.58),grow?.27:.54)
      }
      if(j)m.stitch(n,j-1,false)
    }
    for(const end of [0,l]){const id=m.p.length/3;m.put(pt(...path(end/l)),end?'#ffa2af':'#ae4758',grow?.27:.54);
      for(let k=0;k<n;k++){
        const a=end*n+k,b=end*n+(k+1)%n;
        m.i.push(id,end?b:a,end?a:b)
      }}
    return m.finish()
  };
  BLUU.tongue=yield* keysPart(tong,{sheen:.21,gloss:.21,emi:.115});
  // Project intermediate shapes back onto the snout in its tangent frame.
  // Linear interpolation of two widths otherwise sinks the rim under the chin.
  yield 'face';
  const res=48,sy=res+1,cache=new Float32Array(sy*sy);
  for(let j=0;j<=res;j++)for(let i=0;i<=res;i++)cache[i+sy*j]=depth((i/res-.5)*.36,(j/res-.5)*.32);
  const project=(x,y)=>{
    const t=clamp((x/.36+.5)*res,0,res-.0001),u=clamp((y/.32+.5)*res,0,res-.0001);
    const i=t|0,j=u|0,b=i+sy*j;
    return lerp(lerp(cache[b],cache[b+1],t-i),lerp(cache[b+sy],cache[b+sy+1],t-i),u-j)
  };
  const oralZ=Array.from({length:rows},(_,j)=>{
    const k=3*(BLUU.oral.off+j*N+N/4);
    const [x,y,d]=Muzzle.local(V.sub(g.p.slice(k,k+3),DIM.head));
    return d-depth(x,y)
  });
  const lipA=Array.from({length:N},(_,k)=>1-smooth(0,.64,Math.abs(Math.cos(k*TAU/N))));
  const cup=Array.from({length:rows},(_,j)=>Math.min(1,smooth(1,8,j)*1.15)*(1-smooth(13,22,j)));
  const blendTongue=tong(mb);
  const strong={};
  for(const k of ['Mouth_Lick','Mouth_Blep']){
    const part=K[k].find(c=>c.off===BLUU.tongue.off);
    const goal=tong({...mb,...mk[k]});
    const t=new Float32Array(part.d.length);
    // On the way out the tongue must clear the rolled lip first, before
    // pointing upwards for the lick or dropping down for the blep.
    const drop=k==='Mouth_Blep',mid=drop?geometry():null;
    for(let i=0;i<BLUU.tongue.len;i++){
      const b=i*3,j=i*6,fan=i>=23*32,row=fan?(i%2?22:0):i>>5;
      const f=row/22,wt=smooth(.14,.76,f);
      const [x,y,d]=Muzzle.local(V.lerp(blendTongue.p.slice(b,b+3),goal.p.slice(b,b+3),.5));
      let adj=drop?pt(x*1.39,y-.012*wt,d+.024*wt):pt(x*1.30,y-.012*wt,d+.022*wt);
      if(drop){
        // The rest and extended tips point in opposing directions. Sweep
        // round cross-sections over the lip instead of flattening them
        // between those keys. Compute this corrective once per face rig.
        if(row>5){
          const s=(row-8)/14,dy=-.033-.006*s,dz=.070-.106*s+.024*s*s;
          const yc=-.02525-s*(.033+.003*s),dc=-.0004+s*(.070-s*(.053-.008*s));
          const cap=Math.sqrt(Math.max(.0004,1-Math.max(0,(f-.59)/.41)**2));
          const angle=(i%32)*TAU/32,u=fan?0:Math.cos(angle),v=fan?0:Math.sin(angle);
          const groove=v<0?Math.exp(-38*u*u)*(1-smooth(.84,1,f)):0;
          const r=v*.012*cap*(1-.15*groove)/Math.hypot(dy,dz);
          adj=V.lerp(adj,pt(x*1.39,yc-dz*r,dc+dy*r-.0021*u*u*cap),smooth(5,10,row))
        }
        mid.p.push(...adj)
      }
      for(let c=0;c<3;c++)t[j+c]=adj[c]-blendTongue.p[b+c]-.5*part.d[j+c]
    }
    if(mid){
      mid.i.push(...goal.i);
      const {n}=mid.finish();
      for(let i=0;i<n.length;i++){
        const j=6*(i/3|0)+3+i%3;
        t[j]=n[i]-blendTongue.n[i]-.5*part.d[j]
      }
    }
    strong[k]=t
  }
  // Shape the lower rim before the tip arrives. A closed smile has a
  // central cusp which otherwise cuts through the emerging tongue.
  const lower=oral({...mb,...mk.Mouth_Blep});
  const gap=Array.from({length:N},(_,k)=>lower.ring(Math.cos(k*TAU/N))[1]-.006);
  const clearance=new Float32Array(N);
  BLUU.tongueCorrectives=strong;
  BLUU.fitMouth=(T,w)=>{
    let level=0,open=0,max=0;
    for(const k in w){
      const a=w[k];if(!(a>.0019)||!mk[k])continue;
      level+=a;max=Math.max(max,a);
      if(mk[k].O||mk[k].bl||mk[k].lick)open+=a;
    }
    if(level<.002||(max>.999&&level<1.0001))return;
    const f=clamp(open),taper=f*(1-f)*.081;
    const U=.75,F=Math.sqrt(1-U*U),drop=w.Mouth_Blep||0;
    const reach=smooth(.005,.205,drop)*(1-smooth(.35,.7,drop));
    const raise=.0135*smooth(0,.16,drop)*(1-smooth(.26,.59,drop));
    const rim=6*(BLUU.oral.off+11*N);
    if(reach)for(let k=N/2+1;k<N;k++){
      const i=rim+k*6,base=(T[i+1]-.912)*U+(T[i+2]-.39845)*F;
      clearance[k]=reach*lipA[k]*Math.min(0,gap[k]-base+taper*lipA[k])
    }
    for(let j=2;j<rows;j++){
      const fall=cup[j]*taper;
      let o=6*(BLUU.oral.off+j*N);
      for(let k=0;k<N;k++,o+=6){
        const x=T[o],h=T[o+1]-1.23+.318,z=T[o+2]-.39845;
        let y=h*U+z*F-(k>N/2?fall*lipA[k]:0);
        if(reach&&k>N/2)y+=cup[j]*clearance[k];
        const d=project(x,y)+oralZ[j];
        T[o+1]=.912+y*U-d*F;T[o+2]=.39845+y*F+d*U
      }
    }
    for(const k in strong){
      const a=w[k];if(!(a>.002))continue;
      const adj=strong[k],o=BLUU.tongue.off*6,amt=4*a*(1-a);
      for(let i=0;i<adj.length;i++)T[o+i]+=adj[i]*amt;
      if(raise)for(let i=o+1;i<o+adj.length;i+=6){T[i]+=U*raise;T[i+1]+=F*raise}
    }
  };
  yield 'face';
  /* 鼻子：圓角倒三角，上寬下窄 */
  BLUU.noseSDF = (x, y, z) => { const s = Math.abs(x); const d = D.smin(D.ell(s - .038, y - .018, z, .056, .043, .048), D.ell(x, y + .020, z + .003, .048, .042, .044), .050); return D.smin(d, D.ell(x, y - .020, z, .056, .041, .047), .03); };
  const nz = faceSurf(0, -.205).p[2], nose = yield* meshPasses(BLUU.noseSDF, [-.13, -.09, -.075], [.13, .09, .075], .0125);
  g.add(nose, V.add(DIM.head, [0, -.217, nz + .020]), COL.dark, { q: Q.x(-.10), gloss: .44, sheen: .5, bone: BI.Nose });
  BLUU.noseZ = nz; BLUU.keys = Object.keys(K); BLUU.keys.forEach((k, i) => BLUU.keyIx[k] = i); BLUU.K = K; BLUU.face = g;
  BLUU._b = BLUU._t = null;
  return g;
}

// Keep the neutral positions and smooth normals at the same precision as
// the morph pass. Colour, weights and indices are already in G.mesh.
function neutralFace(g) {
  const n = g.count, b = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    b[i * 6 + c] = g.p[i * 3 + c];
    b[i * 6 + 3 + c] = g.n[i * 3 + c];
  }
  return b;
}

/* 套用表情權重 */
function applyFace(mesh, w) {
  const f = mesh.f, s = mesh.s8, st = mesh.st, g = BLUU.face, n = g.count, T = BLUU._t || (BLUU._t = new Float32Array(n * 6)), B = BLUU._b || (BLUU._b = neutralFace(g));
  T.set(B);
  for (const k in w) { const v = w[k]; if (Math.abs(v) < .002 || !BLUU.K[k]) continue; for (const p of BLUU.K[k]) { const d = p.d, o = p.off * 6; for (let i = 0; i < d.length; i++) T[o + i] += d[i] * v; } }
  // Measure the opening after blending, so even a partial blink over
  // a second expression uses the actual eyelid, independently per eye.
  const gleam=mesh.gleam||(mesh.gleam=new Float32Array(8));
  for(const {anchor,at,key} of BLUU.lenses){
    const a=anchor*6,h=T[a+4*25*6+1]-T[a-8*25*6+1];
    const open=smooth(.030,.071,h);
    gleam[at]=T[a];gleam[at+1]=T[a+1];
    gleam[at+2]=open*Math.max(0,Math.min(.224*h,.0255+.080*(h-.148)+.0115*clamp(w[key]||0)));
    gleam[at+3]=smooth(.034,.101,h);
  }
  BLUU.fitMouth?.(T,w);
  for (let i = 0; i < n; i++) { const o = i * 6, b = i * st, q = b >> 2; f[q] = T[o]; f[q + 1] = T[o + 1]; f[q + 2] = T[o + 2]; const l = 127 / (Math.hypot(T[o + 3], T[o + 4], T[o + 5]) || 1); s[b + 12] = T[o + 3] * l; s[b + 13] = T[o + 4] * l; s[b + 14] = T[o + 5] * l; }
}

/* 布嚕 BLUU · 骨架求解：控制參數 → 腳掌 IK → 骨骼；耳朵、尾巴、帽尖、圍巾用彈簧延遲跟隨 */

/* 控制參數（角度為度）。所有動作都只改這些數字 */
const POSE0 = {
  px: 0, py: .27, pz: 0, pitch: 0, lean: 0, twist: 0, roll: 0, bend: 0, side: 0, coil: 0, sq: 0, breath: 0, belly: 0, lift: 0,
  hp: 0, hy: 0, hr: 0, hx: 0, hh: 0, hz: 0, hsq: 0, look: 1,
  tu: 0, ts: 0, wag: 0, wf: 2.4, tc: 0, el: 0, er: 0, elf: 0, erf: 0,
  gx: 0, gy: 0, jaw: 0, ckl: 0, ckr: 0, cku: 0, nx: 0, ny: 0, blush: 0, soft: 1
};
for (const k of ['fl', 'fr', 'hl', 'hr']) for (const c of ['x', 'y', 'z', 'u', 'v', 'w', 's', 'p', 't', 'a']) POSE0[k + '_' + c] = 0;
const PKEYS = Object.keys(POSE0);
const newPose = () => Object.assign({ face: {}, emo: {} }, POSE0);
const copyPose = (a, b) => { for (const k of PKEYS) b[k] = a[k]; b.face = Object.assign({}, a.face); b.emo = Object.assign({}, a.emo); return b; };
const mixMap = (a, b, t) => { const o = {}; for (const k in a) o[k] = a[k] * (1 - t); for (const k in b) o[k] = (o[k] || 0) + b[k] * t; return o; };

/* 超過上限的一半後慢慢趨緩 */
const softMax = (v, m) => v <= m * .5 ? v : m * .5 + m * .5 * (1 - Math.exp(-(v - m * .5) / (m * .5)));

/* 彈簧鏈 */
class Chain {
  constructor(lens, o) { this.l = lens; this.o = Object.assign({ k: 190, z: .26, g: 0, couple: .35 }, o); this.t = null; }
  reset() { this.t = null; }
  run(base, rest, dt, col) {
    const n = this.l.length; if (!this.t || V.dist(this.b, base) > .8) { this.t = []; this.v = []; let r = base; for (let i = 0; i < n; i++) { r = V.mad(r, rest[i], this.l[i]); this.t.push(r); this.v.push([0, 0, 0]); } this.b = base; }
    const h = 1 / 120, left = Math.min(dt, .1), b0 = this.b, steps = Math.max(1, Math.ceil(left / h)), s = left / steps, o = this.o, c = 2 * o.z * Math.sqrt(o.k); if (dt <= 0) return this.t;
    for (let q = 1; q <= steps; q++) {
      let r = V.lerp(b0, base, q / steps), pd = null;
      for (let i = 0; i < n; i++) {
        const rd = pd ? V.norm(V.lerp(rest[i], pd, o.couple)) : rest[i], T = V.mad(r, rd, this.l[i]), p = this.t[i], v = this.v[i], k = o.k * (1 - i * .13);
        const nv = [0, 1, 2].map(a => v[a] + (k * (T[a] - p[a]) - c * v[a] - (a === 1 ? o.g : 0)) * s); let np = V.mad(p, nv, s);
        let d = V.sub(np, r); const L = V.len(d) || 1e-5; d = V.mul(d, 1 / L);
        /* 限制每節彎折角度，避免折成一團 */
        const ref = pd ? V.norm(V.add(pd, V.sub(rest[i], rest[i - 1]))) : rest[i], cs = V.dot(d, ref), lim = pd ? o.lim || .76 : -.35; if (cs < lim) { const sd = V.norm(V.mad(d, ref, -cs)); d = V.add(V.mul(ref, lim), V.mul(sd, Math.sqrt(1 - lim * lim))); }
        np = V.mad(r, d, this.l[i] * clamp(L / this.l[i], o.lo || .94, o.hi || 1.10));
        if (col) np = col(np, i) || np;
        this.v[i] = V.mul(V.sub(np, p), 1 / s); const vl = V.len(this.v[i]); if (vl > 14) this.v[i] = V.mul(this.v[i], 14 / vl);
        this.t[i] = np; pd = V.norm(V.sub(np, r)); r = np;
      }
    }
    this.b = base; return this.t;
  }
}

class Rig {
  constructor() {
    const n = BONES.length; this.n = n; this.p = []; this.q = []; this.s = []; this.bp = []; this.bq = [];
    for (let i = 0; i < n; i++) { this.p.push([0, 0, 0]); this.q.push(Q.id()); this.s.push([1, 1, 1]); this.bp.push([0, 0, 0]); this.bq.push(Q.id()); }
    const B = (nm, p, q) => { this.bp[BI[nm]] = p; if (q) this.bq[BI[nm]] = q; }, H = DIM.head, h = (x, y, z) => V.add(H, [x, y, z]);
    B('Pelvis', DIM.pel); B('Spine', DIM.spi); B('Chest', DIM.che); B('Neck', [0, .80, -.01]); B('Head', V.add(H, DIM.neckLocal)); B('Belly', [0, .52, .15]);
    for (const sd of [1, -1]) {
      const S = sd > 0 ? 'L' : 'R'; for (let k = 0; k < 5; k++) { const c = DIM.earB[k][0]; B(`Ear.${S}.0${k + 1}`, V.add(H, [c[0] * sd, c[1], c[2]])); }
      B('Eye.' + S, h(0, -.12, 0)); B('Cheek.' + S, h(sd * .30, -.225, .23)); B('Brow.' + S, h(sd * .205, -.02, .36));
      B(`Scarf.${S}.01`, [sd * .055 + .09, .775, .205]); B(`Scarf.${S}.02`, [sd * .055 + .09, .645, .245]);
    }
    for (const k in LIMBS) { const L = LIMBS[k]; for (let i = 0; i < 4; i++) B(`${L.n}.0${i + 1}`, V.lerp(L.j, L.e, i / 4), L.rb); B(L.paw, L.pc, L.rbp); }
    for (let k = 0; k < 4; k++) B('Tail.0' + (k + 1), DIM.tailJ[k]);
    B('Jaw', h(0, -.24, .05)); B('Nose', h(0, -.209, .46)); B('Accessory.Hat', h(0, .425, 0)); B('Accessory.Face', h(0, -.134, .42)); B('Accessory.Neck', [0, .80, .004]); B('Accessory.Back', [0, .655, -.185]);
    B('Accessory.Hand.L', LIMBS.fl.pc, LIMBS.fl.rb); B('Accessory.Hand.R', LIMBS.fr.pc, LIMBS.fr.rb); B('Accessory.Mouth', h(0, -.335, .45));
    for (let k = 0; k < 3; k++) B('Cap.0' + (k + 1), h(0, .52 + .14 * k, -.02));
    this.mat = new Float32Array(NB * 12); this.lg = new Float32Array(64); this.tb = new Float32Array(100); this.soft = new Float32Array([0, .30, .030, 1]); this.blush = new Float32Array([1, .55, .62, 0]); this.wet = 0;
    const EO = { k: 190, z: .33, g: 1.6, couple: .5, lim: .90, lo: .97, hi: 1.05 }; this.ear = [new Chain(DIM.earL, EO), new Chain(DIM.earL, EO)];
    this.tail = new Chain(DIM.tailL, { k: 520, z: .22, couple: .45 });
    this.cap = new Chain([.15, .15, .14], { k: 26, z: .30, g: 9, couple: .2 });
    this.scarf = [new Chain([.13, .13], { k: 60, z: .3, g: 5, couple: .3 }), new Chain([.13, .13], { k: 60, z: .3, g: 5, couple: .3 })];
    this.root = { x: 0, y: 0, z: 0, yaw: 0 }; this.phase = 0; this.capRest = [0, 1, 0];
  }
  resetSprings() { this.cuffHistory=null;for (const c of [...this.ear, this.tail, this.cap, ...this.scarf]) c.reset(); }
  set(nm, p, q, s) { const i = BI[nm]; this.p[i] = p; this.q[i] = q; this.s[i] = s || [1, 1, 1]; }
  at(nm) { return this.p[BI[nm]]; }

  /* 防穿模：用幾顆橢圓球代表肚子、胸口和頭，把點推到表面外 */
  push(p, r, head = 1) { for (const c of this.cols) if (!c.h || head) p = this.pushE(p, r, c); return p; }
  pushE(p, r, c) {
    { const l = Q.rot(c.i, V.sub(p, c.c)), a = Math.hypot(l[0] / c.r[0], l[1] / c.r[1], l[2] / c.r[2]) || 1e-3, g = [l[0] / (c.r[0] * c.r[0]), l[1] / (c.r[1] * c.r[1]), l[2] / (c.r[2] * c.r[2])], b = V.len(g) || 1e-3, d = a * (a - 1) / b; if (d < r) p = V.mad(p, Q.rot(c.q, V.mul(g, 1 / b)), r - d); }
    return p;
  }
  /* 接地後再測法線，避免把腳掌朝地板或另一個碰撞體推入。 */
  clearPoint(point, radius, floor, obstacles, spheres, lateral) {
    let p = point.slice();
    for (let pass = 0; pass < 6; ++pass) {
      const start = p;
      for (const c of obstacles) {
        let q = this.pushE(p, radius, c);
        if (q === p) continue;
        if (q[1] < floor && q[1] < p[1]) {
          const along = V.sub(q, p);
          along[1] = 0;
          const n = V.len(along);
          const tangent = n > .0005 ? V.mul(along, 1/n) : lateral;
          q = V.mad(p, tangent, Math.min(.08, V.dist(p,q)*1.25));
        }
        p = q;
      }
      for (const [center, min] of spheres) {
        const v = V.sub(p, center), n = V.len(v);
        if (n < min) p = V.mad(center, n < .0001 ? lateral : V.mul(v, 1/n), min);
      }
      if (p[1] < floor) p = [p[0],floor,p[2]];
      if (p===start) return p;
      if (V.dist(p,start)<.0001 && pass<5) {
        // Two opposing normals can trap the joint at a stationary point.
        if(!spheres.length||!obstacles.some(c=>this.pushE(p,radius-.001,c)!==p))return p;
      }
    }
    // In a very tight curl, slide along a common tangent of the contacting
    // surfaces. Choose the nearest feasible point, keeping ground contact.
    if(spheres.length&&obstacles.some(c=>this.pushE(p,radius-.001,c)!==p)){
      let best=null,bestDistance=Infinity;
      const x=V.norm([lateral[0],0,lateral[2]]),y=[0,1,0],z=[-x[2],0,x[0]];
      for(const dir of [x,z,V.mul(z,-1),y,V.mul(x,-1)]){
        let q=V.mad(p,dir,.018);
        for(let i=0;i<18;i++){
          for(const [center,min] of spheres){
            const v=V.sub(q,center),d=V.len(v);
            if(d<min)q=V.mad(center,d<1e-5?dir:V.mul(v,1/d),min);
          }
          for(const c of obstacles)q=this.pushE(q,radius,c);
          q[1]=Math.max(floor,q[1]);
          if(!obstacles.some(c=>this.pushE(q,radius-.0005,c)!==q)&&spheres.every(([center,min])=>V.dist(center,q)>min-.0005)){
            const d=V.dist(p,q)+.18*V.dist(q,point);
            if(d<bestDistance){bestDistance=d;best=q}
            break;
          }
          q=V.mad(q,dir,.004);
        }
      }
      if(best)return best;
      // At the mattress the head, palm and floor may meet at a narrow angle.
      // Search feasible arcs on this same side instead of pushing through the head.
      const clear=candidate=>candidate[1]>=floor &&
        spheres.every(([a,d])=>V.dist(candidate,a)>=d-.0004) &&
        obstacles.every(c=>this.pushE(candidate,radius-.0004,c)===candidate);
      const lateralAxis=V.len(x)>.9?x:[1,0,0];
      const forward=[-lateralAxis[2],0,lateralAxis[0]];
      for(let radiusStep=.006;radiusStep<.52;radiusStep*=1.28){
        for(let a=0;a<16;a++){
          const theta=TAU*a/16;
          const d=V.mad(V.mul(lateralAxis,Math.cos(theta)),forward,Math.sin(theta));
          for(const up of [0,.48,-.48,1.5]){
            const q=V.mad(p,V.norm(V.mad(d,y,up)),radiusStep);
            if(!clear(q))continue;
            const v=V.sub(q,p);let lo=0,hi=1;
            for(let j=0;j<8;j++){let t=(lo+hi)/2;if(clear(V.mad(p,v,t)))hi=t;else lo=t}
            const hit=V.mad(p,v,hi);
            const cost=V.dist(hit,p)+.18*V.dist(hit,point);
            if(cost<bestDistance){best=hit;bestDistance=cost}
          }
        }
        if(best)return best;
      }
    }
    return p;
  }
  // 袖山在下巴、後膝之間要留出弧度。只調整著衣時的肩關節及袖管，
  // 頭部與袖子都使用角色原來的曲面，不隱藏手臂或遮掉網格。
  shoulderSeat(point,lateral,floor,lap){
    const box=this.cols[2],s=this.s[BI.Head];
    let p=point;
    for(let j=0;j<5;j++){
      const start=p;
      const q=Q.rot(box.i,V.sub(p,this.hc)),x=q[0]/s[0],y=q[1]/s[1],z=q[2]/s[2],d=headSDF(x,y,z);
      if(d<.151){
        const g=Q.rot(box.q,V.norm([headSDF(x+.002,y,z)-d,headSDF(x,y+.002,z)-d,headSDF(x,y,z+.002)-d]));
        const v=V.norm(V.mad(g,lateral,-.58*V.dot(g,lateral)));
        p=V.mad(p,v,(.151-d)/Math.max(.66,V.dot(v,g)))
      }
      for(let i=0;i<4;i++)p=this.pushE(p,i&1?.168:.143+.021*lap,this.haunch[i]);
      if(p[1]<floor)p=[p[0],floor,p[2]];
      if(start===p||V.dist(start,p)<.0005)break
    }
    return p
  }
  // 取樣袖口中線與頭、軀幹及大腿的距離，保留滾邊的半徑和裁片厚度。
  // 彎曲量受手臂長度控制，避免肘部曲率比袖管半徑更大。
  sleeveFit(shoulder,goal,out,near,y,side,dt,stepWeight){
    const u=this.cuffRatio||.55, floor=y+.091;
    const [b,c,h]=this.cols,cs=this.s[BI.Chest],hs=this.s[BI.Head];
    const sitting=smooth(.56,.92,Q.rot(c.q,[0,1,0])[1])*(1-smooth(.39,.56,c.c[1]-y));
    const head=v=>{
      const p=Q.rot(h.i,V.sub(v,this.hc));
      return headSDF(p[0]/hs[0],p[1]/hs[1],p[2]/hs[2])-.026
    };
    const shell=v=>{
      const s=Q.rot(b.i,V.sub(v,b.c)),t=Q.rot(c.i,V.sub(v,c.c));
      const w=smooth(.50,.73,.50+s[1]/cs[1]);
      const x=lerp(s[0],t[0],w)/cs[0],z=lerp(.024+s[2]/cs[2],.014+t[2]/cs[2],w);
      const y=lerp(.50+s[1]/cs[1],.735+t[1]/cs[1],w);
      const f=smooth(.55,.69,y);
      const extra=.021*f+.021*(1-smooth(.42,.54,y))+.032*f*smooth(.11,.22,z);
      const badge=this.chestTrim*smooth(.16,.219,z)*smooth(.24,.088,Math.abs(x))*smooth(.163,.081,Math.abs(.570-y));
      const bare=torsoSDF(x,y,z)-this.cuffLoose;
      const nearWaist=Math.max(smooth(.358,.394,this.cuffHem),smooth(.046,.055,this.cuffFlare||0))*smooth(.335,.42,y)*(1-smooth(.552,.647,y));
      const original=bare-.021-extra-badge-.034*nearWaist;
      // 袖口伸向前方時，外擴的下襬比身體更寬。以同一份版型算出當下角度
      // 的衣長、折邊與裙襬寬度，避免袖口陷入腰際。只在接近布料時修正。
      if(forward>.075&&this.cuffHem&&y<.60&&bare<.17){
        const cs=(z-.02)/Math.max(.001,Math.hypot(x,z-.02));
        const side=1-cs*cs;
        const edge=BluuTailor.hemHeight(this.cuffHem,cs,side);
        const down=1-smooth(edge,Math.max(.524,edge+.08),y);
        const border=1-smooth(.021,.060,y-edge);
        const loose=down*(this.cuffFlare+this.cuffFold+.025*side)+.004*Math.max(0,cs);
        const margin=.016+loose+.016*border;
        const amount=smooth(.075,.20,forward)*smooth(edge-.056,edge-.016,y)*(1-smooth(.518,.596,y));
        return original-amount*Math.max(0,margin-extra-badge)
      }
      return original
    };
    const legs=v=>{
      let d=1;
      for(let i=0;i<4;i++){
        const a=this.haunch[i];
        const p=Q.rot(a.i,V.sub(v,a.c));
        d=Math.min(d,D.ell(p[0],p[1],p[2],a.r[0],a.r[1],a.r[2])-(i%2===0?.038:.063))
      }
      return d
    };
    const test=[shell,head,legs];
    let paw=goal.slice(),off=[0,0,0];
    const extend=Q.rot(c.q,[0,0,1]);
    const forward=V.dot(V.sub(goal,shoulder),extend);
    const onLap=sitting*smooth(.08,.27,forward);
    const reach=smooth(.108,.263,forward)*smooth(.29,.76,Q.rot(c.q,[0,1,0])[1]);
    const up=Q.rot(c.q,[0,1,0]);
    off[1]=.018*onLap;
    // 將上一幀的接觸量轉到本幀胸腔座標，防止左右腿在彎肘處交替推擠。
    const history=this.cuffHistory??={};
    const old=history[side];
    if(old&&dt>0&&dt<.15){
      const ori=Q.mul(c.q,old.inv);
      const prev=V.add(shoulder,Q.rot(ori,old.end));
      const prevGoal=V.add(shoulder,Q.rot(ori,old.goal));
      const move=V.sub(goal,prevGoal);
      const t=Math.exp(-dt*23)*(1-stepWeight);
      const aim=V.mad(prev,move,Math.min(.68,dt*1.02/Math.max(.001,V.len(move))));
      paw=V.lerp(goal,aim,t);
      paw[1]=lerp(paw[1],floor,1-smooth(floor,floor+.04,goal[1]));
      paw=this.clearPoint(paw,.105,floor,this.cols,near,out);
      off=V.lerp(off,Q.rot(ori,old.off),t)
    }
    const limit=(shift,dir,len)=>{
      const perp=V.mad(shift,dir,-V.dot(shift,dir));
      const max=Math.min(.096,len*len/(8*.150));
      return V.mul(perp,Math.min(1,max/(V.len(perp)||1)))
    };
    const circle=this.sleeveCircle??=Array.from({length:12},(_,j)=>[Math.cos(TAU*j/12),Math.sin(TAU*j/12)]);
    for(let pass=0;pass<12;pass++){
      const delta=V.sub(paw,shoulder),len=V.len(delta)||.001,dir=V.mul(delta,1/len);
      off=limit(off,dir,len);
      const center=V.mad(V.lerp(shoulder,paw,u),off,4*u*(1-u));
      const axis=V.norm(V.mad(delta,off,4-8*u));
      const roll=clamp((.098+.007*u)*Math.pow(Math.max(.5,len/.192),-.3),.091,.111)+.022;
      const r=V.norm(V.cross(axis,Math.abs(axis[1])<.85?[0,1,0]:[1,0,0])),s=V.cross(axis,r);
      const dist=[0,0,0],min=[null,null,null];
      let gap=0;
      for(const [x,z] of circle){
        const v=V.mad(V.mad(center,r,x*roll),s,z*roll);
        for(let k=0;k<3;k++){
          const d=test[k](v);
          if(d<dist[k]){dist[k]=d;min[k]=v}
        }
        gap=Math.max(gap,y+.014-v[1])
      }
      let corr=[0,gap,0];
      for(let k=0;k<3;k++)if(min[k]){
        const a=min[k],d=dist[k],fn=test[k];
        const g=V.norm([fn([a[0]+.002,a[1],a[2]])-d,fn([a[0],a[1]+.002,a[2]])-d,fn([a[0],a[1],a[2]+.002])-d]);
        const v=k===2?V.norm(V.lerp(g,extend,.60*onLap)):g;
        corr=V.mad(corr,v,Math.max(0,-d-V.dot(corr,g)))
      }
      // 在接近上臂的兩個截面額外檢查肩膀和前臂之間的曲率。
      if(pass<7){
        for(const k of [.215,.40]){
          const z=4*k*(1-k),m=V.mad(V.lerp(shoulder,paw,k),off,z);
          const slack=clamp(.095*Math.pow(Math.max(.5,len/.192),-.3),.089,.106);
          const d=head(m)-slack-.020;
          if(d<-.0001){
            const base=d+slack+.020;
            const g=V.norm([head([m[0]+.002,m[1],m[2]])-base,head([m[0],m[1]+.002,m[2]])-base,head([m[0],m[1],m[2]+.002])-base]);
            corr=V.mad(corr,g,Math.max(0,-d/z-V.dot(g,corr)))
          }
          for(let j=0;j<4;j++){
            const hit=this.pushE(m,slack+(j%2?.071:.051),this.haunch[j]);
            if(hit!==m){
              const v=V.sub(hit,m),g=V.norm(v);
              corr=V.mad(corr,g,Math.max(0,V.len(v)/z-V.dot(g,corr)))
            }
          }
        }
      }
      if(reach>0&&pass<10){
        // 抱物／寫字時手肘從身側繞往胸前。避免上臂取最短路徑穿過
        // 前襟、領結或短領巾，也保留手腕向中央靠攏的空間。
        for(const k of [.315,.491,u]){
          const z=4*k*(1-k);
          const v=V.sub(V.mad(V.lerp(shoulder,paw,k),off,z),c.c);
          const x=V.dot(v,out),f=V.dot(v,extend),h=V.dot(v,up);
          const span=this.neckTrim?.258:.218;
          const extra=(this.neckTrim===2?.025:0)*smooth(.115,.23,f);
          const width=lerp(.284,span,smooth(.085,.21,f))+extra;
          const d=width*(1-smooth(.247,.406,f))-x;
          if(d>.0001){
            const force=reach*smooth(-.041,.037,f)*smooth(.191,.094,h)*smooth(-.354,-.234,h);
            if(force>.001)corr=V.mad(corr,out,force*Math.max(0,d/z-V.dot(out,corr)));
          }
        }
      }
      if(V.len(corr)<.0006)break;
      const next=limit(V.mad(off,corr,lerp(.83,1,stepWeight)),dir,len);
      const move=V.mad(corr,V.sub(next,off),-4*u*(1-u));
      off=next;
      const step=V.mul(move,(pass<3?.38:.70)/u);
      if(goal[1]<floor+.031&&step[1]>.0)step[1]*=.04;
      paw=this.clearPoint(V.add(paw,step),.109,floor,this.cols,near,out)
    }
    const mid=V.add(V.lerp(shoulder,paw,.5),off);
    history[side]={inv:c.i,end:V.sub(paw,shoulder),goal:V.sub(goal,shoulder),off};
    return {paw,mid}
  }
  solve(P, dt) {
    if(this.wearingCoat&&P.lift<-.014){
      // 探頭時留在紙張後方，別讓肘部和大腿被地板壓在一起。
      const shy=smooth(.04,.69,-P.lift);
      P={...P,lift:Math.max(-.014,P.lift),py:P.py-.089*shy,sq:P.sq-.124*shy,hh:P.hh-.040*shy,hp:P.hp+11*shy};
    }
    const curled=this.wearingCoat?smooth(2,28,P.side)*smooth(50,109,-P.twist)*smooth(60,89,P.pitch)*(1-smooth(18,51,Math.abs(P.roll))):0;
    const inLap=this.wearingCoat?smooth(.26,.151,P.py)*(1-smooth(12,37,Math.abs(P.pitch))):0;
    const low=this.wearingCoat?smooth(.205,.126,P.py)*smooth(12,32,P.pitch)*(1-smooth(50,63,P.pitch)):0;
    const squash=low*smooth(.025,.185,-P.sq);
    if(curled||inLap||low){
      P={...P,hy:P.hy+17*curled,hx:P.hx-.116*curled,hz:P.hz+.031*curled,
        hh:P.hh+.048*inLap+.025*low+.057*squash,sq:P.sq+.068*inLap+.038*squash}
    }
    const R = this.root, R0 = Q.y(R.yaw), O = [R.x, R.y + P.lift, R.z], W = v => V.add(O, Q.rot(R0, v)), d2 = DEG;
    const qb = Q.mulAll(R0, Q.y(P.twist * d2), Q.z(-P.lean * d2), Q.x(P.pitch * d2), Q.y(P.roll * d2));
    const st = Math.max(.55, 1 + P.sq), b = 1 / Math.sqrt(st), S = [b, st, b], half = Q.mulAll(Q.x(P.bend * .5 * d2), Q.z(-P.side * .5 * d2), Q.y(P.coil * .5 * d2)), sg = DIM.seg;
    const pel = W([P.px, P.py, P.pz]), qs = Q.mul(qb, half), qc = Q.mul(qs, half), spi = V.add(pel, Q.rot(qb, [0, sg * st, 0])), che = V.add(spi, Q.rot(qs, [0, sg * st, -.008]));
    const br = P.breath; this.set('Root', O, R0); this.set('Pelvis', pel, qb, S); this.set('Spine', spi, qs, [S[0] * (1 + br * .4), S[1], S[2] * (1 + br * .4)]); this.set('Chest', che, qc, [S[0] * (1 + br * .35), S[1], S[2] * (1 + br * .45)]);
    const bs = 1 + br * .6 + P.belly; this.set('Belly', V.add(spi, Q.rot(qs, [0, 0, (.13 + br * .10 + P.belly * .1) * b])), qs, [S[0] * bs, S[1] * bs, S[2] * bs]);
    /* 頭：方向以世界為準，身體怎麼傾斜都看得穩；四足時脖子往前上方移 */
    const k = clamp(P.pitch / 82, -.6, 1.15), kp = Math.max(k, 0), nk = V.add(V.add(che, Q.rot(qc, [0, (.29 - .03 * kp) * st, -.042 - .073 * kp])), Q.rot(R0, [P.hx, P.hh, P.hz]));
    // 頸口和背帶需要活動空間。四足時略伸展脖子，站立、側睡保持原姿態。
    this.neckEase=damp(this.neckEase||0,this.clothesOn?1:0,17,dt);
    if(this.neckEase>.0005){
      const forward=Q.rot(R0,[0,0,1]),ax=Q.rot(qc,[0,1,0]);
      const dl=this.neckEase*.140*smooth(.68,.975,V.dot(ax,forward))*(1-smooth(12,70,Math.abs(P.roll)));
      const off=V.mul(forward,dl);
      for(let j=0;j<3;j++)nk[j]+=off[j]
    }
    const qh = Q.mul(R0, Q.ypr(P.hy * d2, P.hp * d2, -P.hr * d2)), hs = 1 + P.hsq, HS = [1 / Math.sqrt(hs), hs, 1 / Math.sqrt(hs)];
    if(this.wearingCoat){
      // 蜷睡與歪頭時，依兩邊肩線的空間分攤到頸部，避免硬拉袖口。
      const a=DIM.neckLocal;
      const center=V.add(nk,Q.rot(qh,[-a[0]*HS[0],-a[1]*HS[1],-a[2]*HS[2]]));
      const axis=V.norm(V.sub(center,che)),inv=Q.inv(qh);
      let d=0;
      for(const sd of [1,-1]){
        const pt=V.add(che,Q.rot(qc,[sd*.282*b,.064*st,.016*b]));
        const q=Q.rot(inv,V.sub(pt,center));
        const dist=headSDF(q[0]/HS[0],q[1]/HS[1],q[2]/HS[2]);
        const need=(.124+.029*low+.026*squash-dist)/Math.max(.73,V.dot(axis,V.norm(V.sub(center,pt))));
        d=Math.max(d,need);
      }
      // Right before a curl opens into a low prone pose, the cuff passes
      // directly under the jaw. Leave room for the top seam as well as the roll.
      const under=smooth(82,95,P.pitch)*smooth(.327,.246,P.py)*(1-smooth(9,38,Math.abs(P.roll)))*(1-smooth(19,64,Math.abs(P.twist)));
      const move=V.mul(axis,Math.min(.135+.055*low,d)*.94+.027*under);
      for(let j=0;j<3;j++)nk[j]+=move[j]
    }
    this.set('Neck', V.lerp(che, nk, .6), Q.slerp(qc, qh, .5)); this.set('Head', nk, qh, HS);
    /* 頭很重，但不會陷進地板 */
    if (P.lift > -.05) { const N1 = DIM.neckLocal, a = [.468 * HS[0], .445 * HS[1], .430 * HS[2]], cy = nk[1] + Q.rot(qh, [-N1[0] * HS[0], -N1[1] * HS[1], -N1[2] * HS[2]])[1], ex = Math.hypot(Q.rot(qh, [a[0], 0, 0])[1], Q.rot(qh, [0, a[1], 0])[1], Q.rot(qh, [0, 0, a[2]])[1]), up = R.y + ex - .022 - cy; if (up > 0) nk[1] += up; }
    const N0 = DIM.neckLocal, hl = v => V.add(nk, Q.rot(qh, [(v[0] - N0[0]) * HS[0], (v[1] - N0[1]) * HS[1], (v[2] - N0[2]) * HS[2]])), hc = hl([0, 0, 0]); this.hc = hc; this.qh = qh; this.hl = hl;
    const eg = Q.ypr(P.gx * d2, -P.gy * d2, 0); for(const sd of [1,-1])this.set(sd>0?'Eye.L':'Eye.R',hl([0,-.12,0]),Q.mul(qh,P.crossEye?Q.mul(eg,Q.y(-sd*.082*P.crossEye)):eg),HS);
    this.set('Jaw', hl([0, -.24 - P.jaw * .015, .05 - P.jaw * .004]), Q.mul(qh, Q.x(P.jaw * .041)), HS);
    this.set('Cheek.L', hl([.30 + P.ckl * .035, -.225 + P.cku * .022, .23 + P.ckl * .035 + P.cku * .014]), qh, HS); this.set('Cheek.R', hl([-.30 - P.ckr * .035, -.225 + P.cku * .022, .23 + P.ckr * .035 + P.cku * .014]), qh, HS);
    this.set('Nose', hl([P.nx * .012, -.209 + P.ny * .010, .46]), Q.mul(qh, Q.z(-P.nx * .12)), HS); this.set('Brow.L', hl([.205, -.02, .36]), qh, HS); this.set('Brow.R', hl([-.205, -.02, .36]), qh, HS);
    /* 四肢：短手短腳，不夠長時軟軟地拉長；整條沿平滑曲線彎，並避開肚子和頭 */
    this.cols = [{ c: V.add(spi, Q.rot(qs, [0, -.02 * st, .004])), q: qs, i: Q.inv(qs), r: [.287 * b * (1 + P.belly * .5), .232 * st, .250 * b * (1 + br * .5 + P.belly * .6)] }, { c: V.add(che, Q.rot(qc, [0, .095 * st, .002])), q: qc, i: Q.inv(qc), r: [.222 * b, .215 * st, .168 * b] }, { h: 1, c: hl([0, -.035, .004]), q: qh, i: Q.inv(qh), r: [.468 * HS[0], .440 * HS[1], .430 * HS[2]] }];
    const dressed=this.wearingCoat?1:0;
    if(!dressed)this.cuffHistory=null;
    const LM = {};
    for (const c in LIMBS) {
      const L = LIMBS[c], par = L.par === 'Chest', qp = par ? qc : qb, qi = Q.inv(qp), pj = par ? che : pel, pb = par ? DIM.che : DIM.pel, g = P[c + '_s'], at = (sh, dz = 0) => V.add(pj, Q.rot(qp, [(L.j[0] - pb[0] - sh * L.sd) * b, (L.j[1] - pb[1] + (par ? 0 : .055 * kp)) * st, (L.j[2] - pb[2] + dz) * b]));
      let J = at(0), T = W([P[c + '_x'], P[c + '_y'], P[c + '_z']]), fw = 0; if (P.feet && P.feet[c]) { fw = P.feetW; T = V.lerp(T, P.feet[c], fw); }
      if (g > 0) T = V.lerp(T, V.add(J, Q.rot(qp, [P[c + '_u'], P[c + '_v'], P[c + '_w']])), g);
      /* 手往前伸時肩膀跟著往內收，四足站立才不會聳肩 */
      { const f = Q.rot(qi, V.norm(V.sub(T, J))); J = par ? at(lerp(.050*smooth(.25,.95,f[2]),-.058+.004*smooth(.25,.95,f[2]),dressed),clamp(f[2]*.093,-.053,.085)*dressed*lerp(1,.14,smooth(.64,.975,kp))) : at(0, .034 * smooth(.2, .9, 1 + f[1])); }
      if(!par&&dressed){
        const seated=(1-smooth(.16,.30,P.py))*(1-smooth(11,33,Math.abs(P.pitch)))*smooth(.06,.138,P[c+'_y']);
        T=V.add(T,Q.rot(R0,[.035*L.sd*seated,0,-.096*seated]));
        const prone=smooth(.354,.240,P.py)*smooth(64,88,P.pitch)*(1-smooth(12,40,Math.abs(P.roll)));
        const roll=smooth(4,18,Math.abs(P.twist))*smooth(.35,.22,P.py)*(1-smooth(34,76,Math.abs(P.roll)));
        const arc=low*smooth(.23,.338,L.sd*P[c+'_x'])*smooth(.077,.158,P[c+'_y']);
        const relax=smooth(.42,.29,P.py)*(1-smooth(48,70,P.pitch))*(1-smooth(0,.16,g));
        T=V.add(T,Q.rot(qb,[-.037*L.sd*prone,-.166*prone-.114*roll,.005*prone]));
        T=V.add(T,Q.rot(R0,[.016*L.sd*relax+.08*curled+.188*arc*L.sd,0,-.052*relax-.048*L.sd*curled-.011*arc]))
      }
      if (par) { T = this.push(T, .080); T[1] = Math.max(T[1], R.y + .080); } else if (fw < .5) { T = this.push(T, .070, 0); T[1] = Math.max(T[1], R.y + .060); }
      LM[c] = { L, par, qp, qi, J, T, g };
    }
    /* 兩隻手靠在一起時輕輕碰著，不互相穿過 */
    { const a = LM.fl, z = LM.fr, d = V.sub(a.T, z.T), l = V.len(d), m = .211; if (l < m) { const n = l > .02 ? V.mul(d, 1 / l) : Q.rot(qc, [1, 0, 0]); a.T = V.mad(a.T, n, (m - l) / 2); z.T = V.mad(z.T, n, (l - m) / 2); } }
    { const a = LM.hl, z = LM.hr, d = V.sub(a.T, z.T), l = V.len(d), m = .212; if (l < m) { const n = l > .02 ? V.mul(d, 1 / l) : Q.rot(qb, [1, 0, 0]); a.T = V.mad(a.T, n, (m - l) / 2); z.T = V.mad(z.T, n, (l - m) / 2); } }
    this.hands = []; this.haunch = [];this.shoulders=[];
    for (const c of ['hl', 'hr', 'fl', 'fr']) {
      let fitted=null;const { L, par, qp, qi, g } = LM[c]; let J=LM[c].J,T = LM[c].T;
      if(par&&dressed)J=this.shoulderSeat(J,Q.rot(qp,[L.sd,0,0]),R.y+.124,Math.max(inLap,smooth(78,93,P.pitch)*(1-smooth(10,47,Math.abs(P.roll)))*(1-smooth(17,39,Math.abs(P.twist))))); if (par) for (let k = 0; k < 2; k++) { for (const e of this.haunch) T = this.pushE(T, .080, e); T = this.push(T, .080); T[1] = Math.max(T[1], R.y + .080); }
      const maxReach = L.len * (par ? 2.5 : 1.6);
      const goal = V.sub(T,J);
      if (V.len(goal)>maxReach) T=V.mad(J,V.norm(goal),maxReach);
      if (par) {
        const tangent = Q.rot(R0,[L.sd,0,0]);
        const near = this.hands.length ? [[this.hands[0],.214]] : [];
        const radius = clamp(.105 * Math.pow(Math.max(.01,V.dist(T,J)/L.len),-.30),.095,.116);
        T = this.clearPoint(T,radius+.004,R.y+.091,this.cols,near,tangent);
        if(dressed>.01){
          const out=Q.rot(qp,[L.sd,0,0]);
          fitted=this.sleeveFit(J,T,out,near,R.y,c,dt,P.feet?.[c]?P.feetW:0);
          T=V.lerp(T,fitted.paw,dressed)
        }
      }
      const d = V.sub(T,J), len = V.len(d)||1e-4, dh = V.mul(d,1/len);
      const x = len / L.len, c0 = x >= 1 ? 1 : clamp(.80 + .20 * x, 0, 1), sc = x / c0, al = Math.acos(clamp(c0, 0, 1)), po = Q.rot(qp, L.pole), pp = V.norm(V.mad(po, dh, -V.dot(po, dh)));
      let K = V.mad(J, V.norm(V.add(V.mul(dh, Math.cos(al)), V.mul(pp, Math.sin(al)))), L.l[0] * sc); K = this.push(K, par ? .062 : .045, par ? 1 : 0); if (par) K[1] = Math.max(K[1], R.y + .078);
      if(fitted)K=V.lerp(K,fitted.mid,dressed)
      const gq = Q.mulAll(R0, Q.y(P[c + '_t'] * d2), Q.x(P[c + '_p'] * d2)), C = V.mad(V.mul(K, 2), V.add(J, T), -.5), B1 = V.lerp(J, C, 2 / 3), mix = clamp(g + P[c + '_a']); let B2 = V.lerp(T, C, 2 / 3);
      const aq0 = Q.mulAll(Q.mul(qp, Q.from(DOWN, Q.rot(qi, V.norm(V.sub(T, K))))), Q.y(P[c + '_t'] * d2), Q.x(P[c + '_p'] * d2));
      let qpaw; if (!par) { qpaw = Q.slerp(gq, aq0, mix); /* 小腿從腳掌正上方接下來 */ B2 = V.lerp(B2, V.mad(T, Q.rot(qpaw, DOWN), -Math.max(V.dist(B2, T), L.len * .22)), .72); }
      const bz = t => { const u = 1 - t, a = u * u * u, e = 3 * u * u * t, f = 3 * u * t * t, h = t * t * t; return [0, 1, 2].map(i => a * J[i] + e * B1[i] + f * B2[i] + h * T[i]); };
      /* 依弧長平均取點 */
      const Z = [J], A = [0]; for (let i = 1; i <= 16; i++) { Z.push(bz(i / 16)); A.push(A[i - 1] + V.dist(Z[i], Z[i - 1])); } const tot = A[16], pick = s => { const v = s * tot; let i = 1; while (i < 16 && A[i] < v) i++; return (i - 1 + (v - A[i - 1]) / (A[i] - A[i - 1] || 1)) / 16; };
      const S = tot / L.len, w = clamp(Math.pow(S, -.30), .90, 1.10), ref = par ? L.d : DOWN, frame = u => { const q = Q.mul(qp, Q.from(ref, Q.rot(qi, u))); return par ? Q.mul(q, L.rb) : q; }, tan = t => V.norm(V.sub(bz(Math.min(t + .02, 1)), bz(Math.max(t - .02, 0))));
      const qe = frame(tan(1)); let tw = 0; if (par) qpaw = Q.mul(qe, Q.x(clamp(P[c + '_p'], -70, 70) * .35 * d2 * mix)); else { const r = Q.mul(Q.inv(qe), qpaw); tw = 2 * Math.atan2(r[1], r[3]); if (tw > PI) tw -= TAU; if (tw < -PI) tw += TAU; }
      /* 後腿蜷起來時，大腿鼓成圓圓一團 */
      const fold = par ? 0 : smooth(.25, .95, 1 + Q.rot(qi, V.norm(V.sub(B1, J)))[1]) * smooth(1.25, .8, x);
      for (let i = 0; i < 4; i++) { const t = pick(i / 4); let q = frame(i ? tan(t) : V.norm(V.sub(B1, J))); if (tw) q = Q.mul(q, Q.y(tw * i / 4)); const e = i === 1 ? 1 + .15 * fold : i ? 1 : 1 - .10 * fold; this.set(`${L.n}.0${i + 1}`, i ? bz(t) : J, q, [w * e, i ? S : 1, w * e]); }
      this.set(L.paw, T, qpaw); this[c + 'q'] = Q.slerp(gq, aq0, mix); if (par) { this.hands.push(T, bz(.5));if(dressed)this.shoulders.push(J,bz(.24),bz(.684)); const o = L.sd > 0 ? 0 : 28, rr = [.094, .096, .098, .101, .104, .105, .105]; for (let i = 0; i < 7; i++) this.tb.set([...(i ? bz(pick(i / 6)) : V.mad(J, V.norm(V.sub(B1, J)), -.012)), rr[i] * w], o + i * 4);
        // The paws bend at the wrist. Grounded pads face the floor and rotate
        // forwards on a raised foreleg. No look-at-camera constraint.
        const fwd=Q.rot(R0,[0,0,1]),lat=Q.rot(R0,[1,0,0]),up=[0,1,0];
        const away=V.norm(V.sub(T,J)),spread=V.dot(away,lat);
        const upness=smooth(-.28,.36,away[1])*smooth(.215,.493,T[1]-R.y);
        const ground=smooth(.35,.149,T[1]-R.y);
        const angle=PI*.5*upness;
        const normal=V.norm(V.add(V.mul(fwd,Math.sin(angle)),[0,-Math.cos(angle),0]));
        const sidebend=clamp(.83*spread*upness+.47*ground*P[c+'_t']*d2,-.99,.99);
        const fingers=V.norm(V.add(V.mul(lat,Math.sin(sidebend)),V.mul(V.add(V.mul(fwd,Math.cos(angle)),[0,Math.sin(angle),0]),Math.cos(sidebend))));
        const free=dressed?Math.max(.025,tot*(1-(this.cuffRatio||.60))-.016):.136;
        this.tb.set([...fingers,free,...normal,1],L.sd>0?84:92);

      }
      else {
        /* 後腿外形：站直時是圓柱，一彎起來大腿就鼓成一顆橢圓、小腿變細 */
        const v = V.sub(T, J), ln = V.len(v) || 1e-3, u = V.mul(v, 1 / ln), h = smooth(-.94, -.30, Q.rot(qi, u)[1]), qt = Q.mul(qp, Q.from(DOWN, Q.rot(qi, u))), sq = clamp(ln / L.len, .55, 1.15), hz = h * smooth(.95, .45, Math.abs(u[1])), rt = [lerp(.124, .124, h) + .010 * hz, lerp(.124, .150, h) * lerp(1, sq, .4 * h) + .022 * hz, lerp(.124, .146, h) + .036 * hz];
        const ex = Math.hypot(Q.rot(qt, [rt[0], 0, 0])[1], Q.rot(qt, [0, rt[1], 0])[1], Q.rot(qt, [0, 0, rt[2]])[1]), ct = V.mad(J, u, ln * lerp(.20, .13, hz) * h); ct[1] = Math.max(ct[1], R.y + ex * .975);
        const an = V.add(T, Q.rot(qpaw, [0, lerp(.063, .026, h), lerp(-.008, -.018, h)])), s0 = V.mad(ct, u, rt[1] * .35 * h), r1 = Math.min(lerp(.130, .090, h) - .010 * hz, Math.max(.06, an[1] - R.y)), r0 = Math.min(lerp(.124, .110, h) - .008 * hz, Math.max(.07, s0[1] - R.y)), o = L.sd > 0 ? 0 : 32, g = this.lg; this.haunch.push({ c: ct, q: qt, i: Q.inv(qt), r: rt }, { c: V.add(T, Q.rot(qpaw, [0, -.004, .045])), q: qpaw, i: Q.inv(qpaw), r: [.112, .066, .130] });
        g.set([...ct, h, ...qt, ...rt, 0, ...s0, r0, ...an, r1, ...T, lerp(.130, .084, h), ...qpaw, lerp(.02, .08, h), lerp(-.008, .006, h), lerp(.066, .044, h), lerp(.02, .06, h)], o);
      }
    }
    /* 尾巴：以三視圖的彎度為基準，再加上抬高與搖擺 */
    if (dt > 0) this.phase += dt * P.wf;
    { const tj = DIM.tailJ[0], tb = V.add(pel, Q.rot(qb, [0, (tj[1] - DIM.pel[1]) * st, (tj[2] - DIM.pel[2]) * b])), rd = []; for (let i = 0; i < 4; i++) { const w = P.ts * d2 * (.6 + i * .25) + P.wag * d2 * Math.sin((this.phase - i * .06) * TAU) * (.7 + i * .25); rd.push(Q.rot(qb, Q.rot(Q.y(w), Q.rot(Q.x((P.tu + P.tc * i) * d2), DIM.tailD[i])))); }
      const t = this.tail.run(tb, rd, dt, (p, i) => { let o = this.pushE(p, .055, this.cols[2]); if (i) for (let k = 0; k < 2; k++) o = this.pushE(o, .045, this.cols[k]); return o[1] < R.y + .05 ? [o[0], R.y + .05, o[2]] : o; }), qi = Q.inv(qb); let r = tb; for (let i = 0; i < 4; i++) { this.set('Tail.0' + (i + 1), r, Q.mul(qb, Q.from(DIM.tailD[i], Q.rot(qi, V.norm(V.sub(t[i], r)))))); r = t[i]; } this.tailTip = r; const pt = [tb, ...t], rr = [.060, .058, .055, .050, .043, .034, .025]; for (let i = 0; i < 7; i++) this.tb.set([...spline4(pt, i / 6)[0], rr[i]], 56 + i * 4); }
    /* 耳朵：靜止時貼在頭側，傾斜與晃動時受重力影響 */
    const qhi = Q.inv(qh), fl = R.y + .07, fe = R.y + .115;
    // 在雙耳整條彈簧鏈上共用本幀袖子與爪子的碰撞點。
    const sleeveZone=dressed?[...this.hands.map((h,k)=>[h,k%2?.366:.297]),...this.shoulders.map(h=>[h,.384])]:this.hands.map(h=>[h,.20]);
    [1, -1].forEach((sd, e) => {
      const N = sd > 0 ? 'Ear.L.0' : 'Ear.R.0', rs = softMax(P[sd > 0 ? 'el' : 'er'], this.brim ? 8 : 40), fw = P[sd > 0 ? 'elf' : 'erf'] * d2, J = DIM.earJ, base = hl([J[0][0] * sd, J[0][1], J[0][2]]), rd = [], gm = clamp(1 - Math.abs(rs) / 60, .1, 1), up = Q.rot(qh, [0, 1, 0])[1], g0 = clamp(1 - up) * 1.1;
      for (let i = 0; i < 3; i++) { const D0 = DIM.earD[i], v = Q.rot(Q.mul(Q.z(rs * d2 * sd * (1 + i * .04)), Q.x(-fw)), [D0[0] * sd, D0[1], D0[2]]); let w = Q.rot(qh, v); w = V.norm(V.lerp(w, [0, -1, 0], clamp((.12 + i * .22) * gm * g0, 0, .8))); rd.push(w); }
      /* 耳根與頭相連，下半段須同時避開頭、前爪和坐姿後腿。 */
      const lateral=Q.rot(qh,[sd,0,0]);
      const chain=this.ear[e],pull=clamp((sd>0?P.earPullL:P.earPullR)||0,0,.095);
      chain.l=pull?DIM.earL.map((n,i)=>n*(1+pull*(i+1)/3)):DIM.earL;
      const t = chain.run(base, rd, dt, (p,j) => {
        let o=p;
        for (const k of [0,2]) o=this.pushE(o,.085,this.haunch[k]);
        const side=Q.rot(qhi,V.sub(o,hc));
        if (side[0]*sd < .14) o=V.mad(o,lateral,.14-side[0]*sd);
        return this.clearPoint(o,j===0?.006:.068,fe,this.cols,sleeveZone,lateral);
      });
      const pts = [base, t[0], t[1], t[2]]; for (let i = 0; i < 5; i++) { const D0 = DIM.earB[i][1], [c, u] = spline4(pts, i / 5); this.set(N + (i + 1), c, Q.mul(qh, Q.from([D0[0] * sd, D0[1], D0[2]], Q.rot(qhi, u)))); } this['earTip' + e] = t[2];
    });
    /* 配件掛點 */
    this.set('Accessory.Hat', hl([0, .425, 0]), qh, HS); this.set('Accessory.Face', hl([0, -.134, .42]), qh, HS); this.set('Accessory.Mouth', hl([0, -.335 - P.jaw * .02, .45]), qh, HS);
    const qn = Q.slerp(qc, qh, .30); this.nq = qn; this.set('Accessory.Neck', V.add(che, Q.rot(qc, [0, (.16 + .01 * kp) * st, -.008 - .03 * kp])), qn, [b, 1, b]); this.set('Accessory.Back', V.add(che, Q.rot(qc, [0, .015 * st, -.197 * b])), qc, S);
    this.set('Accessory.Hand.L', this.at('Paw.Front.L'), this.flq); this.set('Accessory.Hand.R', this.at('Paw.Front.R'), this.frq);
    if (this.useCap) { const cb = hl([0, .52, -.02]), up = Q.rot(qh, V.norm(this.capRest)), t = this.cap.run(cb, [up, V.norm(V.lerp(up, [0, -1, 0], .35)), V.norm(V.lerp(up, [0, -1, 0], .75))], dt, p => { const l = Q.rot(qhi, V.sub(p, hc)), m = Math.hypot(l[0] / .55, l[1] / .52, l[2] / .51); return m < 1 ? V.add(hc, Q.rot(qh, V.mul(l, 1 / m))) : p[1] < fl ? [p[0], fl, p[2]] : null; }); let r = cb; for (let i = 0; i < 3; i++) { this.set('Cap.0' + (i + 1), r, Q.mul(qh, Q.from([0, 1, 0], Q.rot(qhi, V.norm(V.sub(t[i], r)))))); r = t[i]; } }
    if (this.useScarf) [1, -1].forEach((sd, e) => { const S1 = `Scarf.${sd > 0 ? 'L' : 'R'}.0`, sb = V.add(this.at('Accessory.Neck'), Q.rot(qn, [sd * .055 + .09, -.025, .221+(this.wearingCoat?.019:0)])), f = Q.rot(qc, [sd * .15, -.8, .35]), dn = V.norm(V.lerp(f, [0, -1, 0], .4)), t = this.scarf[e].run(sb, [dn, dn], dt, p => this.clearPoint(p,this.wearingCoat?.080:.043,fl,this.cols.slice(0,2),this.hands.map(h=>[h,.128]),Q.rot(qc,[0,0,1]))); let r = sb; const qi = Q.inv(qc), D0 = V.norm([0, -.13, .04]); for (let i = 0; i < 2; i++) { this.set(S1 + (i + 1), r, Q.mul(qc, Q.from(D0, Q.rot(qi, V.norm(V.sub(t[i], r)))))); r = t[i]; } });
    this.soft[0] = R.y; this.soft[3] = P.soft; this.blush[3] = clamp(P.blush, 0, 1);
    this.bake();
  }
  bake() {
    const o = this.mat, m = this._m || (this._m = new Float32Array(16)), r = this._r || (this._r = new Float32Array(16)), a = this._a || (this._a = new Float32Array(16));
    for (let i = 0; i < this.n; i++) {
      M.trs(this.p[i], this.q[i], this.s[i], m); const b = this.bp[i], q = this.bq[i], k = i * 12;
      if (q[3] < .9999) { M.trs(DIM.zero, Q.inv(q), 1, r); M.mul(m, r, a); m.set(a); }
      o[k] = m[0]; o[k + 1] = m[4]; o[k + 2] = m[8]; o[k + 3] = m[12] - (m[0] * b[0] + m[4] * b[1] + m[8] * b[2]);
      o[k + 4] = m[1]; o[k + 5] = m[5]; o[k + 6] = m[9]; o[k + 7] = m[13] - (m[1] * b[0] + m[5] * b[1] + m[9] * b[2]);
      o[k + 8] = m[2]; o[k + 9] = m[6]; o[k + 10] = m[10]; o[k + 11] = m[14] - (m[2] * b[0] + m[6] * b[1] + m[10] * b[2]);
    }
  }
  /* 掛在某根骨頭上的物件矩陣 */
  attach(nm, at = [0, 0, 0], q = Q.id(), s = 1) { const i = BI[nm]; return M.mul(M.trs(this.p[i], this.q[i], this.s[i].map(v => clamp(v, .8, 1.25))), M.trs(at, q, s)); }
}
DIM.zero = [0, 0, 0];

/* 布嚕 BLUU · 基本姿勢：四足站、坐、趴、癱、蜷睡、側躺、仰躺；雙足站、熊坐 */
const paw = (P, c, x, y, z, p = 0, t = 0) => { P[c + '_x'] = x; P[c + '_y'] = y; P[c + '_z'] = z; P[c + '_p'] = p; P[c + '_t'] = t; P[c + '_s'] = 0; P[c + '_a'] = 0; };
const paws4 = (P, fx, fz, hx, hz, fy = HAND_Y, hy = FOOT_Y) => { paw(P, 'fl', fx, fy, fz); paw(P, 'fr', -fx, fy, fz); paw(P, 'hl', hx, hy, hz, 0, 8); paw(P, 'hr', -hx, hy, hz, 0, -8); };
/* 手勢：以肩膀為中心，前伸角、外張角、長度比例；w 為混入比重 */
const arm = (P, c, flex, abd, len = 1, w = 1, pit = 0, tw = 0) => {
  const L = LIMBS[c], q = Q.mul(Q.z(L.sd * abd * DEG), Q.x(-flex * DEG)), d = Q.rot(q, DOWN), r = L.len * len, s = P[c + '_s'], k = s < .001 ? 1 : w;
  P[c + '_u'] = lerp(P[c + '_u'], d[0] * r, k); P[c + '_v'] = lerp(P[c + '_v'], d[1] * r, k); P[c + '_w'] = lerp(P[c + '_w'], d[2] * r, k);
  P[c + '_s'] = lerp(s, 1, w); P[c + '_p'] = lerp(P[c + '_p'], pit, w); P[c + '_t'] = lerp(P[c + '_t'], tw, w);
};
/* 把腳掌伸到指定位置（以地面為準），手臂會自然拉長 */
const reach = (P, c, x, y, z, w = 1, pit = 0, tw = 0) => { const o = { _x: x, _y: y, _z: z, _a: 1, _p: pit, _t: tw, _s: 0 }; for (const k in o) P[c + k] = lerp(P[c + k], o[k], w); };
const arms = (P, flex, abd, len, w, pit) => { arm(P, 'fl', flex, abd, len, w, pit); arm(P, 'fr', flex, abd, len, w, pit); };

const POSTURE = {
  stand(P) { P.py = .345; P.pz = -.20; P.pitch = 84; P.bend = 2; paws4(P, .185, .15, .178, -.215); P.tu = -30; P.hp = -3; },
  sit(P) { P.py = .146; P.pz = -.15; P.pitch = 38; P.bend = 8; paws4(P, .172, .160, .272, .020); P.hl_t = 26; P.hr_t = -26; P.tu = -14; P.hp = -3; },
  lie(P) { P.py = .240; P.pz = -.22; P.pitch = 97; P.bend = -4; paws4(P, .215, .27, .326, -.055, .090, .070); P.hl_t = 24; P.hr_t = -24; P.hh = -.062; P.hz = .02; P.tu = -44; P.hp = 0; },
  rest(P) { POSTURE.lie(P); P.hh = -.240; P.hz = .075; P.hp = 3; paws4(P, .345, .35, .326, -.055, .088, .070); P.hl_t = 24; P.hr_t = -24; P.fl_t = 24; P.fr_t = -24; },
  flop(P) { P.py = .222; P.pz = -.24; P.pitch = 90; P.sq = -.05; P.belly = .06; paws4(P, .60, .10, .24, -.50, .078, .080); P.fl_t = 80; P.fr_t = -80; P.el = 26; P.er = 26; P.hl_t = 0; P.hr_t = 0; P.hl_p = P.hr_p = 160; P.hh = -.245; P.hz = .05; P.hp = 3; P.hsq = -.07; P.tu = -52; },
  /* 蜷成一圈：頭在左前、身體橫在右邊，後腳與尾巴往前收 */
  curl(P) { P.py = .256; P.px = .50; P.pz = .06; P.twist = -112; P.pitch = 90; P.roll = 14; P.side = 30; P.bend = 6; paw(P, 'fl', -.02, .085, .50, 0, -70); paw(P, 'fr', -.30, .085, -.22, 0, -60); paw(P, 'hl', .30, .070, .38, 0, -84); paw(P, 'hr', .56, .070, -.24, 0, -96); P.hx = -.24; P.hh = -.225; P.hz = .30; P.hy = 15; P.hr = -8; P.hp = 1; P.tu = -56; P.ts = 74; P.look = 0; },
  /* 側躺：肚子朝向鏡頭 */
  side(P) { P.py = .272; P.px = .24; P.pz = -.14; P.twist = -90; P.pitch = 88; P.roll = 84; P.bend = 6; for (const [c, x, y, z] of [['fl', -.07, .33, .20], ['fr', -.05, .11, .24], ['hl', .40, .37, .18], ['hr', .42, .13, .22]]) { paw(P, c, x, y, z); P[c + '_a'] = .9; } P.hh = .10; P.hz = .10; P.hx = -.02; P.hr = -70; P.hp = -4; P.hy = 4; P.tu = -30; P.look = .35; },
  /* 仰躺露肚皮 */
  back(P) { P.py = .268; P.px = .25; P.pz = -.06; P.twist = -76; P.pitch = 92; P.roll = 172; P.bend = 4; arm(P, 'fl', 92, 26, 1.05); arm(P, 'fr', 92, 26, 1.05); arm(P, 'hl', 78, 24, .96); arm(P, 'hr', 78, 24, .96); P.hh = .11; P.hz = .06; P.hx = -.04; P.hr = -84; P.hp = -44; P.tu = -20; P.look = .25; },
  stand2(P) { P.py = .400; P.pz = .02; P.pitch = 0; paws4(P, .3, .2, .180, 0); arms(P, 10, 42, 1.05, 1); P.hl_t = 6; P.hr_t = -6; P.tu = 0; P.hp = -1; },
  /* 三視圖姿勢：雙手平舉 */
  tpose(P) { POSTURE.stand2(P); P.hl_t = P.hr_t = 0; P.hp = 0; P.look = 0; for (const c of ['fl', 'fr']) { const L = LIMBS[c]; P[c + '_u'] = L.e[0] - L.j[0]; P[c + '_v'] = L.e[1] - L.j[1]; P[c + '_w'] = L.e[2] - L.j[2]; } },
  sit2(P) { P.py = .136; P.pz = -.12; P.pitch = -3; P.bend = 6; paws4(P, .3, .2, .205, .150, .09, .152); P.hl_p = -76; P.hr_p = -76; P.hl_t = 8; P.hr_t = -8; arms(P, 34, 28, 1.05, 1); P.tu = 14; P.hp = -1; }
};

/* 布嚕 BLUU · 演員：把動作、步態、情緒、視線、眨眼、呼吸、果凍彈性一層層疊起來 */

/* 表情權重的簡寫 */
const FACE2 = {drowsy:'Eye_Drowsy',focus:'Eye_Focus',browRound:'Brow_Round',browLevel:'Brow_Level',blink: 'Eye_Blink', happy: 'Eye_Happy', half: 'Eye_Half', wide: 'Eye_Wide', slant: 'Eye_Slant', sad: 'Eye_Sad', tight: 'Eye_Tight', squint: 'Eye_Squint', spark: 'Eye_Sparkle', browUp: 'Brow_Up', browAngry: 'Brow_Angry', browSad: 'Brow_Sad' };
const FACE1 = {restM:'Mouth_Rest',lick:'Mouth_Lick',beam:'Mouth_Beam',sigh:'Mouth_Sigh',smile: 'Mouth_Smile', laugh: 'Mouth_Laugh', frown: 'Mouth_Frown', pout: 'Mouth_Pout', wavy: 'Mouth_Wavy', flat: 'Mouth_Flat', smirkL: 'Mouth_Smirk_L', smirkR: 'Mouth_Smirk_R', yawn: 'Mouth_Yawn', blep: 'Mouth_Blep', M: 'Mouth_M', grin: 'Mouth_Grin', kiss: 'Mouth_Kiss', chew: 'Mouth_Chew', A: 'Mouth_A', I: 'Mouth_I', U: 'Mouth_U', E: 'Mouth_E', O: 'Mouth_O' };
const F = (P, o, w = 1) => { for (const k in o) { const v = o[k] * w; if (!v) continue; const side = k.endsWith('L') && FACE2[k.slice(0, -1)] ? '_L' : k.endsWith('R') && FACE2[k.slice(0, -1)] ? '_R' : ''; if (side) { const n = FACE2[k.slice(0, -1)] + side; P.face[n] = (P.face[n] || 0) + v; } else if (FACE2[k]) for (const s of ['_L', '_R']) P.face[FACE2[k] + s] = (P.face[FACE2[k] + s] || 0) + v; else { const n = FACE1[k]; P.face[n] = (P.face[n] || 0) + v; } } };
const EYE_G = ['Eye_Drowsy','Eye_Focus','Eye_Blink', 'Eye_Happy', 'Eye_Half', 'Eye_Wide', 'Eye_Slant', 'Eye_Sad', 'Eye_Tight', 'Eye_Squint'], BROW_G = ['Brow_Level','Brow_Round','Brow_Up', 'Brow_Angry', 'Brow_Sad'], MOUTH_G = Object.values(FACE1).filter(k => k !== 'Mouth_Blep');

/* 八種情緒：眼皮、眉、嘴、臉頰、耳朵、頭與尾巴一起動 */
const EMO = {
  happy: { n: '開心', f: { happy: 1, laugh: .85 }, p: { cku: 1, blush: .35, el: 14, er: 14, wag: 26, wf: .8, hp: -4 } },
  surprised: { n: '驚訝', f: { wide: 1, browUp: 1, O: .85 }, p: { el: 46, er: 46, sq: .05, hh: .025, tu: 22, hp: -5 } },
  sleepy: { n: '睏睏', f: { half: 1, browSad: .25, flat: .5 }, p: { hp: 9, hr: 6, el: -5, er: -5, hh: -.02, tu: -14 } },
  tsundere: { n: '傲嬌', f: { slant: .85, browAngry: 1, pout: 1 }, p: { hy: 30, hp: -11, ckl: .9, ckr: .9, blush: .45, gx: -6.5, tu: 16, wag: 7, wf: .6, el: -4, er: -4 } },
  confused: { n: '困惑', f: { wideL: .55, halfR: .35, browUpL: 1, browSadR: 1, wavy: 1 }, p: { hr: 19, hp: 2, el: 40, er: -4, tc: 8 } },
  shy: { n: '害羞', f: { sad: .45, browSad: .8, smile: .35 }, p: { hp: 15, hy: -15, hr: -7, blush: .75, elf: 14, erf: 14, el: -8, er: -8, gx: 4.5, gy: 2, wag: 7, wf: .7, tu: -12, sq: -.03 } },
  relaxed: { n: '放鬆', f: { blink: 1, smile: .75 }, p: { blush: .15, hr: 4, hp: -3, wag: 9, wf: -1.5, el: -2, er: -2, cku: .4, breath: .01 } },
  playful: { n: '調皮', f: { happyL: 1, wideR: .25, browUpR: 1, blep: 1, smile: .45 }, p: { hr: -13, hp: -2, el: 22, er: 4, wag: 30, wf: 1.1, cku: .5, blush: .2 } },
  // 圖鑑與表情面板共用，在載入模型之前也能讀取。
  curious:{n:'好奇',im:'confused',f:{focus:.38,browRoundL:.88,browUpR:.27,restM:.7},p:{hr:16,hy:6,hz:.038,el:15,wag:14}},
  proud:{n:'得意',im:'happy',f:{blink:.92,smirkL:.88},p:{hp:-12,hh:.035,er:15,tu:15,wag:12}},
  intent:{n:'專注',im:'avatar',f:{focus:.9,browLevel:.72,restM:.6},p:{hp:3,hz:.043,el:9,er:9,wag:3}},
  pondering:{n:'思考',im:'shy',f:{browRoundR:.82,half:.42,restM:.75},p:{hp:-10,hr:15,gy:4,gx:4.5,er:4,tu:10}},
  quiet:{n:'安靜',im:'relaxed',f:{drowsy:.23,restM:.95},p:{wag:5,wf:-1.8,el:-4,er:-4,breath:.026}},
  downcast:{n:'失落',im:'sleepy',f:{sad:.83,browSad:.93,frown:.6},p:{hp:11,hh:-.016,el:-8,er:-8,tu:-16}}
};

/* 步態：各腳相位、著地比例、步頻、抬腳高度 */
const GAIT = {
  slow: { v: .30, off: { hl: 0, fl: .25, hr: .5, fr: .75 }, duty: .70, f: v => 1.0 + v * .9, h: .045 },
  walk: { v: .62, off: { hl: 0, fl: .25, hr: .5, fr: .75 }, duty: .64, f: v => 1.25 + v * .75, h: .062 },
  trot: { v: 1.25, off: { hl: 0, fr: .02, hr: .5, fl: .52 }, duty: .48, f: v => 2.0 + v * .32, h: .085 },
  run: { v: 2.5, off: { hl: 0, hr: .06, fl: .44, fr: .50 }, duty: .34, f: v => 2.2 + v * .16, h: .11 },
  biped: { v: .5, off: { hl: 0, hr: .5, fl: .5, fr: 0 }, duty: .60, f: v => 1.5 + v * .7, h: .06 }
};

/* 姿勢之間怎麼銜接：只能沿著這張圖一步步換，避免穿模 */
const LINKS = { stand: ['sit', 'stand2', 'lie'], sit: ['stand', 'lie', 'sit2'], lie: ['sit', 'rest', 'flop', 'curl', 'side', 'stand'], rest: ['lie'], flop: ['lie'], curl: ['lie'], side: ['lie', 'back'], back: ['side'], stand2: ['stand', 'sit2'], sit2: ['sit', 'back', 'stand2'] };
const TRANS = {
  'stand>sit': [.52, (P, u) => { P.hp += 8 * Math.sin(u * PI); }], 'sit>stand': [.46, (P, u) => { const s = Math.sin(u * PI); P.hz += .05 * s; P.hp += 6 * s; }],
  'sit>lie': [.78, (P, u) => { P.hp += 10 * Math.sin(u * PI); }], 'lie>sit': [.62, (P, u) => { const s = Math.sin(u * PI); P.hh -= .03 * s; P.hp += 6 * s; }],
  'stand>stand2': [.66, (P, u) => { const s = env(u, 0, .22, .30, .55); P.py -= .07 * s; P.sq -= .08 * s; P.sq += .10 * env(u, .4, .6, .65, 1); P.hp -= 10 * env(u, .3, .5, .6, 1); }], 'stand2>stand': [.52, (P, u) => { P.sq -= .08 * env(u, .55, .8, .85, 1); P.hp += 8 * Math.sin(u * PI); }],
  'sit>sit2': [.60, (P, u) => { P.lift += .11 * Math.sin(clamp((u - .12) / .62) * PI); P.sq += -.07 * env(u, 0, .1, .12, .25) + .07 * env(u, .2, .35, .5, .7); }], 'sit2>sit': [.60, (P, u) => { P.lift += .10 * Math.sin(clamp((u - .12) / .62) * PI); }],
  /* 站著直接坐下、坐著直接站起來，頭不會往前栽 */
  'stand2>sit2': [.72, (P, u) => { const s = env(u, .55, .74, .78, 1); P.hp += 7 * Math.sin(u * PI); P.pitch += 12 * Math.sin(u * PI); P.sq -= .07 * s; P.lift += .03 * env(u, .1, .3, .35, .6); }], 'sit2>stand2': [.70, (P, u) => { P.pitch += 18 * env(u, 0, .3, .4, .9); P.hp += 8 * env(u, 0, .25, .4, .8); P.sq += -.06 * env(u, 0, .12, .16, .3) + .06 * env(u, .5, .7, .75, 1); }],
  'stand>lie': [.85, () => { }], 'lie>stand': [.70, (P, u) => { P.hp += 6 * Math.sin(u * PI); }], 'lie>rest': [.9, () => { }], 'rest>lie': [.7, () => { }], 'lie>flop': [.95, () => { }], 'flop>lie': [.7, () => { }],
  'lie>curl': [1.1, () => { }], 'curl>lie': [.9, () => { }], 'lie>side': [.85, () => { }], 'side>lie': [.8, () => { }], 'side>back': [.7, () => { }], 'back>side': [.65, () => { }], 'sit2>back': [.8, () => { }], 'back>sit2': [.8, () => { }]
};
const wob = (t, s) => Math.sin(t * .71 + s) * .5 + Math.sin(t * 1.13 + s * 2.3) * .32 + Math.sin(t * 1.93 + s * 4.1) * .18;

class Actor {
  constructor() {
    this.rig = new Rig(); this.root = this.rig.root; this.posture = 'stand'; this.clip = null; this.ct = 0; this.time = rnd(50);
    this.last = newPose(); POSTURE.stand(this.last); this.off = null; this.fade = .3; this.ft = 9; this.emoT = {}; this.emo = {};
    this.blinkT = 1.5; this.blinkP = 9; this.look = null; this.lk = { y: 0, p: 0, ey: 0, ep: 0 }; this.lookK = 1; this.soft = 1; this.rate = 1;
    this.loco = { on: false, v: 0, w: 0, vT: 0, wT: 0, kind: 'walk', ph: 0, feet: {}, still: true, W: 0, steps: 0, lead: 0 };
    this.jel = { x: 0, v: 0, py: null, vy: 0, hx: 0, hv: 0 }; this.talk = null; this.wet = 0; this.sleep = 0; this.onStep = null; this.prevPaw = null; this.lw = { fl: 0, fr: 0, hl: 0, hr: 0 };
    this.X = { at: (t, f) => { if (this.ct >= t && this.cp < t) f(); }, every: (p, f, o = 0) => { const a = Math.floor((this.cp - o) / p), b = Math.floor((this.ct - o) / p); if (b > a && b >= 0) f(b); }, prop: () => { }, icon: () => { }, sfx: () => { }, puff: () => { }, r: 0, A: this };
  }
  /* 播放一段動作 */
  play(c, o = {}) { if (typeof c === 'string') c = CLIPS[c]; this.startBlend(o.fade || c.fade || .3); this.clip = c; this.ct = 0; this.cp = -1; this.speed = o.speed || 1; this.X.r = Math.random(); this.X.o = o; this.posture = c.base || this.posture; this.dur = o.dur || c.dur; }
  stopClip(f = .35) { if (this.clip) { this.startBlend(f); this.clip = null; } }
  startBlend(f) { this.snap = copyPose(this.last, this.snap || newPose()); this.off = null; this.fade = f; this.ft = 0; }

  basePose(dt) {
    const P = this._P || (this._P = newPose()); copyPose(POSE0, P); P.face = {}; P.emo = {};
    const t = this.time, L = this.loco;
    if (this.clip) {
      const c = this.clip; if (c.base) POSTURE[c.base](P); this.cp = this.ct; this.ct += dt * this.speed; const T = c.loop ? this.ct : Math.min(this.ct, this.dur); this.X.dt = dt; this.X.u = this.dur ? clamp(T / this.dur) : 0; this.X.dur = this.dur; c.fn(P, T, this.X);
    } else POSTURE[this.posture](P);
    /* 微小的重心飄移，避免看起來像定格 */
    const id = this.sleep > .5 ? .15 : this.clip ? .5 : 1; P.hr += wob(t, 1) * 1.6 * id; P.hy += wob(t * .8, 5) * 2.6 * id; P.hp += wob(t * .9, 9) * 1.2 * id; P.side += wob(t * .6, 3) * 1.1 * id;
    if (L.on || L.W > .01) this.gait(P, dt);
    L.freshGround=false;
    return P;
  }
  neutral(c, kind) {
    // 穿外套時前腿自然張開，踏點本身就應留出布料所需的空間。
    if(this.rig.wearingCoat&&kind!=='biped'&&c[0]==='f')return [.380*LIMBS[c].sd,kind==='run'?.250:.267];
    const N = kind === 'biped' ? { fl: [.3, .2], fr: [-.3, .2], hl: [.172, 0], hr: [-.172, 0] } : kind === 'run' ? { fl: [.150, .16], fr: [-.150, .16], hl: [.212, -.215], hr: [-.212, -.215] } : { fl: [.185, .15], fr: [-.185, .15], hl: [.178, -.215], hr: [-.178, -.215] }; return N[c]; }
  toWorld(x, z) { const r = this.root, s = Math.sin(r.yaw), c = Math.cos(r.yaw); return [r.x + x * c + z * s, r.z - x * s + z * c]; }
  gait(P, dt) {
    const L = this.loco, G0 = GAIT[L.kind], r = this.root; L.W = damp(L.W, L.on ? 1 : 0, L.on ? 14 : 9, dt); if (!L.on && L.W < .02) { L.W = 0; L.feet = {}; P.feet = null; return; }
    if (L.on) {
      // Ease down, settle each paw, then continue to the same waypoint.
      // Never replace the generator or freeze a hop with a touch reaction.
      const attention=window.BluuTouch?.stride?.(this)??1,travel=L.vT*attention;
      L.v = damp(L.v, travel, travel > L.v ? 4.5 : 7, dt); L.w = damp(L.w, L.wT*attention, 9, dt); if (Math.abs(L.v) < .004) L.v = 0; if (Math.abs(L.w) < .01) L.w = 0;
      r.yaw = wrapAng(r.yaw + L.w * dt); r.x += Math.sin(r.yaw) * L.v * dt; r.z += Math.cos(r.yaw) * L.v * dt;
    }
    // A quick turn needs more, shorter steps or the grounded hind paw can
    // rotate forward across its own wrist before the next swing.
    const angular=L.kind==='biped'?0:smooth(1.55,3.13,Math.abs(L.w));
    const f = G0.f(Math.max(Math.abs(L.v), Math.abs(L.w) * .22))+.82*angular, move = Math.abs(L.v) > .02 || Math.abs(L.w) > .06, fl = r.y; let settled = true;
    const run = L.on && (move || !L.still); if (run) L.ph += f * dt;
    for (const c of ['fl', 'fr', 'hl', 'hr']) {
      const n = this.neutral(c, L.kind), hi = c[0] === 'h' ? FOOT_Y : HAND_Y; let q = L.feet[c];
      if (!q) {
        // 轉場當幀骨架仍記著上一間房的世界座標。從新朝向的踏點起步，
        // 避免用舊腳印把四肢往門外拉，連帶將袖口拉進下襬。
        const p=this.rig.at(LIMBS[c].paw);
        const use=L.freshGround || (L.kind==='biped' && c[0]==='f') ? this.toWorld(...n) : [p[0],p[2]];
        q=L.feet[c]={x:use[0],z:use[1],y:fl+hi,pl:true,a:0}
      }
      if (!run) continue;
      const ph = ((L.ph + G0.off[c]) % 1 + 1) % 1, sw = 1 - G0.duty;
      if (ph < G0.duty) { if (!q.pl) { q.pl = true; q.y = fl + hi; q.a = 0; L.steps++; if (this.onStep) this.onStep(q, L.kind, c); } }
      else {
        const s = (ph - G0.duty) / sw; if (q.pl) { if (!move) { const w = this.toWorld(n[0], n[1]); if (Math.hypot(w[0] - q.x, w[1] - q.z) < .035) { q.skip = true; } } if (!q.skip) { q.pl = false; q.fx = q.x; q.fz = q.z; } }
        if (!q.pl) { const rem = (1 - s) * sw / f, st = G0.duty / f * .5, ya = r.yaw + L.w * (rem + st), si = Math.sin(ya), co = Math.cos(ya), k = L.v * (rem + st), tx = r.x + si * k + n[0] * co + n[1] * si, tz = r.z + co * k - n[0] * si + n[1] * co, e = ease.io(s); q.x = lerp(q.fx, tx, e); q.z = lerp(q.fz, tz, e); q.y = fl + hi + G0.h * Math.sin(s * PI); q.a = Math.sin(s * PI) * (c[0] === 'h' ? 26 : 30) * (1 - s * .7); settled = false; }
      }
      if (ph < G0.duty) q.skip = false;
      const w = this.toWorld(n[0], n[1]); if (Math.hypot(w[0] - q.x, w[1] - q.z) > .05) settled = false;
    }
    L.still = !move && settled; if (L.still) L.ph = Math.round(L.ph * 4) / 4;
    P.feet = {}; for (const c in L.feet) { if (L.kind === 'biped' && c[0] === 'f') continue; const q = L.feet[c]; P.feet[c] = [q.x, q.y, q.z]; P[c + '_p'] = lerp(P[c + '_p'], q.a, L.W); } P.feetW = L.W;
    /* 身體隨步伐起伏 */
    const a = clamp(Math.abs(L.v) / .4 + Math.abs(L.w) * .25) * L.W, p = L.ph * TAU, S = Math.sin, tr = L.w * L.W;
    P.side += clamp(tr * 7, -16, 16); P.twist += clamp(tr * 2.5, -6, 6); P.lean += clamp(-tr * L.v * 3, -8, 8);
    if (L.kind === 'walk' || L.kind === 'slow') { P.py += .010 * S(2 * p + .6) * a; P.lean += 2.6 * S(p + 1.1) * a; P.twist += 4.0 * S(p) * a; P.coil -= 6 * S(p) * a; P.hr += 2.2 * S(p + 1.4) * a; P.hh += .008 * S(2 * p + 2.4) * a; P.hp += 1.8 * S(2 * p) * a; P.wag += 9 * a; P.wf = 1.6; P.tu += 6 * a; }
    if (L.kind === 'trot') { const j = Math.abs(S(p + .5)); P.lift += .040 * j * a; P.sq += (.05 * j - .025) * a; P.pitch -= 3 * a; P.hh += (.03 * j) * a; P.hp += (-4 + 3 * S(2 * p)) * a; P.lean += 2 * S(p) * a; P.wag += 16 * a; P.wf = 2.6; P.tu += 10 * a; F(P, { smile: .8 * a }); P.cku += .4 * a; }
    if (L.kind === 'run') { const j = S(p - .3); P.lift += .075 * Math.max(0, S(p * 1 + 1.2)) * a; P.bend += 17 * j * a; P.pitch += 5 * S(p + .7) * a; P.sq += .09 * S(p - 1.5) * a; P.pz += .02 * j * a; P.hz += .04 * a; P.hp += (-3 - 6 * S(p + .4)) * a; P.hh += .03 * S(p + .3) * a; P.el += 26 * a; P.er += 26 * a; P.tu += 14 * a; P.wag += 8 * a; P.wf = 3; P.el -= 13 * a; P.er -= 13 * a; F(P, { laugh: .55 * a, smile: .3 * a }); }
    if (L.kind === 'biped') { P.lift += .018 * Math.abs(S(p)) * a; P.lean += 6 * S(p + .5) * a; P.side -= 5 * S(p + .5) * a; P.hr -= 4 * S(p + .5) * a; arm(P, 'fl', 20 + 30 * S(p), 30, .84, a); arm(P, 'fr', 20 - 30 * S(p), 30, .84, a); P.wag += 10 * a; }
    P.hy += clamp(L.lead / DEG * .8, -48, 48) * L.W;
  }

  update(dt) {
    // 跳到新片段首幀時不延用上一個動作的手臂避讓量。
    if(this.clip&&this.ct===0&&this.ft>=this.fade)this.rig.cuffHistory=null;
    dt *= this.rate; this.time += dt; const P = this.basePose(dt), t = this.time;
    // 後爪抓耳朵要從袖山後方繞過，特別保留澎袖的縫份。
    if(this.rig.wearingCoat&&this.clip===CLIPS.scratch_ear)P.hl_z-=.035*smooth(.17,.33,P.hl_y);
    // 靜坐時前爪在膝蓋兩邊攤開，後肢收在坐墊上，避免袖口被膝蓋推向下巴。
    if(this.rig.wearingCoat&&this.clip===CLIPS.h_meditate){
      P.hl_x=.211;P.hr_x=-.211;P.hl_z=P.hr_z=.119;
      P.fl_x=.436;P.fr_x=-.436;
      P.fl_y+=.046;P.fr_y+=.046;P.fl_z=P.fr_z=.19
    }
    // 側彎時，下側前臂順著衣襬外移，保留滾邊的圓度。
    // 姿勢差值在這一步之後才加入，回到待機時手臂會跟著放鬆。
    if(this.rig.wearingCoat&&(this.clip===CLIPS.mv_side||this.clip===CLIPS.co_chair)){
      const chair=this.clip===CLIPS.co_chair;
      const reach=smooth(1,chair?16:18,Math.abs(P.side));
      arm(P,P.side>0?'fl':'fr',10,chair?98:103,chair?1.33:1.42,reach)
    }
    /* 動作銜接：保留新動作本身的運動，只讓差距慢慢消失 */
    if (this.ft < this.fade) {
      if (!this.off) { this.off = {}; for (const k of PKEYS) this.off[k] = this.snap[k] - P[k]; }
      this.ft += dt; const s = ease.io(clamp(this.ft / this.fade)), k = 1 - s; if (this.trans) this.trans(P, clamp(this.ft / this.fade));
      for (const q of PKEYS) P[q] += this.off[q] * k; P.face = mixMap(this.snap.face, P.face, s);
    }
    // 著衣翻身時把重心移到抬起的那一側。先抬胸和下巴，讓原本
    // 在身體底下的前爪從地面繞出，最後再放下胸口。兩個方向共用曲線。
    if(this.trans&&this.rig.wearingCoat&&(this.trans===TRANS['lie>side'][1]||this.trans===TRANS['side>lie'][1])){
      const f=clamp(this.ft/this.fade),u=this.trans===TRANS['side>lie'][1]?f:1-f;
      const rise=smooth(0,.375,u)*(1-smooth(.66,1,u));
      P.py+=.180*rise;P.hh+=.132*rise;
      P.fr_x-=.232*rise;P.fl_x+=.01*rise
    }
    copyPose(P, this.last);
    /* 腳掌移動時自動抬起，看起來像踏步而不是滑行 */
    const cur = {}; for (const c of ['fl', 'fr', 'hl', 'hr']) { cur[c] = [P[c + '_x'], P[c + '_z']]; let v = 0; if (this.prevPaw && dt > 0) v = Math.hypot(cur[c][0] - this.prevPaw[c][0], cur[c][1] - this.prevPaw[c][1]) / dt; this.lw[c] = damp(this.lw[c], Math.min(.085, v * .085), 20, dt); P[c + '_y'] += this.lw[c] * (1 - P[c + '_s']); } this.prevPaw = cur;
    /* 呼吸 */
    const slow = this.sleep, bf = lerp(.25, .19, slow), br = Math.sin(t * TAU * bf); P.breath += br * lerp(.030, .055, slow); P.hh += br * .006; P.el += br * 1.3; P.er += br * 1.3;
    /* 情緒層 */
    for (const k in this.emoT) this.emo[k] = damp(this.emo[k] || 0, this.emoT[k], 6.5, dt); for (const k in P.emo) this._add(P, k, P.emo[k]); for (const k in this.emo) { if (this.emo[k] > .004) this._add(P, k, this.emo[k]); else if (!this.emoT[k]) { delete this.emo[k]; delete this.emoT[k]; } }
    /* 看向目標：眼睛先到，頭再跟上 */
    let ty = 0, tp = 0; if (this.look && this.rig.hc && P.look > .01) { const d = Q.rot(Q.y(-this.root.yaw), V.sub(this.look, this.rig.hc)); ty = Math.atan2(d[0], d[2]) / DEG; tp = -Math.atan2(d[1], Math.hypot(d[0], d[2])) / DEG; if (Math.abs(ty) > 118) { ty = 0; tp = 0; } else { ty = clamp(ty - P.hy, -58, 58); tp = clamp(tp - P.hp, -34, 30); } ty *= P.look * this.lookK; tp *= P.look * this.lookK; }
    const l = this.lk; l.ey = damp(l.ey, ty, 16, dt); l.ep = damp(l.ep, tp, 16, dt); l.y = damp(l.y, ty * .86, 5.2, dt); l.p = damp(l.p, tp * .86, 5.2, dt); P.hy += l.y; P.hp += l.p; P.gx += clamp((l.ey - l.y) * .30, -6.5, 6.5); P.gy += clamp(-(l.ep - l.p) * .28, -5, 5); P.hr += clamp(l.y * -.07, -4, 4);
    /* 眨眼 */
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkP = 0; this.blinkT = Math.random() < .18 ? .28 : rnd(1.8, 5.2); } this.blinkP += dt; const bl = env(this.blinkP, 0, .06, .09, .20);
    /* 說話 */
    if (this.talk) this.talk(P, dt);
    // 睡眠片段淡入、換姿勢時讓眼瞼維持閉合。
    if(window.BluuCooking?.active)BluuCooking.pose(this,P,dt);
    window.BluuTouch?.pose(this,P,dt);
    this.normFace(P,this.sleep>.85?1-(P.dreamPeek||0):bl);
    /* 果凍感：身體上下加速時自動擠壓拉伸 */
    const J = this.jel, h = P.py + P.lift + this.root.y; if (J.py === null || dt <= 0 || Math.abs(h - J.py) > .6) { J.py = h; J.vy = 0; } else { const v = (h - J.py) / dt, ac = clamp((v - J.vy) / dt, -40, 40); J.py = h; J.vy = v; const s = Math.max(1, Math.ceil(dt / .008)), q = dt / s; for (let i = 0; i < s; i++) { J.v += (-310 * J.x - 11 * J.v - ac * 1.0) * q; J.x += J.v * q; J.hv += (-420 * J.hx - 13 * J.hv - ac * .8) * q; J.hx += J.hv * q; } J.x = clamp(J.x, -.2, .2); J.hx = clamp(J.hx, -.14, .14); }
    P.sq += J.x * .9 * this.soft; P.hsq += J.hx * .5 * this.soft; P.belly -= J.x * .4 * this.soft;
    this.rig.wet = this.wet; this.pose = P; this.rig.solve(P, dt);
    if (this.face) { applyFace(this.face, P.face); G.update(this.face); }
  }
  _add(P, k, w) { const e = EMO[k]; if (!e) return; F(P, e.f, w); for (const q in e.p) P[q] += e.p[q] * w; }
  normFace(P, bl) {
    const f = P.face;
    /* 緊閉眼先經過「閉眼」再變成「＞＜」，中途才不會出現怪形狀 */
    for(const s of ['_L','_R']){
      for(const k of ['Eye_Blink','Eye_Happy']){
        const q=f[k+s];
        if(q>0&&q<1)f[k+s]=smooth(.12,.80,q);
      }
      const w=f['Eye_Tight'+s]||0;
      if(w>0){
        const shut=smooth(0,.58,w),fold=smooth(.58,1,w);
        for(const k of EYE_G)if(f[k+s])f[k+s]*=1-shut;
        f['Eye_Tight'+s]=fold;
        f['Eye_Blink'+s]=(f['Eye_Blink'+s]||0)+shut-fold;
      }
      // 自然眨眼只替換仍張開的部分。保留原來的笑眼和瞇眼，
      // 否則睡著前的半瞇眼會在眨眼最高點反而重新睜開。
      let t=0;
      for(const k of EYE_G)t+=f[k+s]||0;
      const q=t>1?1/t:1;
      const shut=clamp(((f['Eye_Happy'+s]||0)+(f['Eye_Tight'+s]||0)+(f['Eye_Blink'+s]||0))*q);
      for(const k of EYE_G)if(f[k+s]){
        const closed=k==='Eye_Happy'||k==='Eye_Tight'||k==='Eye_Blink';
        f[k+s]*=q*(closed?1:1-bl);
      }
      f['Eye_Blink'+s]=(f['Eye_Blink'+s]||0)+bl*(1-shut);
      if(f['Eye_Sparkle'+s])f['Eye_Sparkle'+s]*=(1-shut)*(1-bl);
      let r=0;
      for(const k of BROW_G)r+=f[k+s]||0;
      if(r>1)for(const k of BROW_G)if(f[k+s])f[k+s]/=r;
    }
    // The two directions of the same tongue have to pass through rest.
    // A speech or yawning aperture already contributes its own inner tongue.
    if(f.Mouth_Blep>0||f.Mouth_Lick>0){
      const lift=clamp(f.Mouth_Lick||0)-clamp(f.Mouth_Blep||0);
      const raised=(f.Mouth_A||0)+(f.Mouth_I||0)+(f.Mouth_O||0)+(f.Mouth_E||0)+(f.Mouth_U||0)
        +(f.Mouth_Laugh||0)+(f.Mouth_Yawn||0)+(f.Mouth_Grin||0)+(f.Mouth_Beam||0)
        +(f.Mouth_Kiss||0)+(f.Mouth_Sigh||0);
      const room=1-smooth(0,0.32,raised);
      f.Mouth_Lick=Math.max(0,lift)*room;
      f.Mouth_Blep=Math.max(0,-lift)*room
    }
    let m = 0; for (const k of MOUTH_G) m += f[k] || 0; if (m > 1) for (const k of MOUTH_G) if (f[k]) f[k] /= m;
    if(f.Mouth_Lick>.46){
      const still=1-smooth(.46,.712,f.Mouth_Lick);
      P.nx*=still;P.ny*=still
    }
    P.jaw = clamp(P.jaw + (f.Mouth_Yawn || 0) * 1.15 + (f.Mouth_A || 0) * .5 + (f.Mouth_Laugh || 0) * .55 + (f.Mouth_O || 0) * .4, 0, 1.6); if (f.Mouth_Blep) f.Mouth_Blep = clamp(f.Mouth_Blep, 0, 1);
  }
  mood(o) { for (const k in this.emoT) this.emoT[k] = 0; for (const k in o) this.emoT[k] = o[k]; }

  /* —— 行為用的協程（每個 yield 等一格） —— */
  *wait(t) { while (t > 0) { t -= this.dt; yield; } }
  *run(c, o) { this.play(c, o); while (this.ct < this.dur) yield; this.stopClip(o && o.out || .35); }
  path(a, b) { if (a === b) return []; const q = [[a]], seen = { [a]: 1 }; while (q.length) { const p = q.shift(); for (const n of LINKS[p[p.length - 1]] || []) { if (seen[n]) continue; seen[n] = 1; const r = p.concat(n); if (n === b) return r.slice(1); q.push(r); } } return [b]; }
  *to(p, quick = 1) {
    if (this.loco.on) { this.loco.vT = this.loco.wT = 0; this.loco.lead = 0; let g = 0; while (!this.loco.still && g++ < 90) yield; this.loco.on = false; }
    if (this.clip) this.stopClip(.3);
    for (const n of this.path(this.posture, p)) { const T = TRANS[this.posture + '>' + n] || [.6, () => { }]; this.startBlend(T[0] / quick); this.trans = T[1]; this.posture = n; while (this.ft < this.fade) yield; this.trans = null; }
  }
  *walk(x, z, o = {}) {
    const biped = o.gait === 'biped'; yield* this.to(biped ? 'stand2' : 'stand', 1.25); const L = this.loco, r = this.root; L.kind = o.gait || 'walk'; if (!L.on) { L.on = true; L.feet = {}; L.still = false; L.v = 0; L.w = 0; }
    const vm = o.v || GAIT[L.kind].v; let g = 0;
    while (g++ < 2400) { const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz); if (d < (o.near || .07)) break; const e = wrapAng(Math.atan2(dx, dz) - r.yaw); L.vT = Math.min(vm, d * 2.4 + .10) * clamp(1.2 - Math.abs(e) / 1.1, d < .5 ? 0 : .06, 1); L.wT = clamp(e * 4.4, -2.9, 2.9); L.lead = damp(L.lead, clamp(e, -1, 1), 8, this.dt); if (o.each) o.each(d); yield; }
    L.vT = 0; L.lead = 0; L.wT = 0; if (o.yaw !== undefined) yield* this.turn(o.yaw); if (!o.keep) { let k = 0; while (!L.still && k++ < 80) yield; L.on = false; }
  }
  *turn(yaw) {
    const L = this.loco, r = this.root; if (!L.on) { yield* this.to(this.posture === 'stand2' ? 'stand2' : 'stand', 1.2); L.kind = this.posture === 'stand2' ? 'biped' : 'walk'; if (Math.abs(wrapAng(yaw - r.yaw)) < .06) return; L.on = true; L.feet = {}; L.still = false; L.v = L.w = 0; } L.vT = 0; let g = 0;
    while (g++ < 400) { const e = wrapAng(yaw - r.yaw); if (Math.abs(e) < .035) break; L.wT = clamp(e * 5, -3.2, 3.2); L.lead = damp(L.lead, clamp(e, -.9, .9), 9, this.dt); yield; }
    L.wT = 0; L.lead = 0; let k = 0; while (!L.still && k++ < 80) yield; L.on = false;
  }
  /* 倒退走：身體退進帳篷、讓位給家具時用 */
  *back(d, o = {}) { yield* this.to(o.biped ? 'stand2' : 'stand', 1.25); const L = this.loco, r = this.root, x = r.x, z = r.z; L.kind = o.biped ? 'biped' : 'slow'; L.on = true; L.feet = {}; L.still = false; L.v = L.w = L.wT = L.lead = 0; let g = 0; while (g++ < 900) { const q = Math.hypot(r.x - x, r.z - z); if (q > d - .03) break; L.vT = -Math.min(o.v || .34, (d - q) * 2 + .10); yield; } L.vT = 0; let k = 0; while (!L.still && k++ < 80) yield; L.on = false; }
  /* 跳上／跳下家具；biped：雙腳站著輕輕跳上去 */
  *hop(x, y, z, yaw, o = {}) {
    yield* this.to(o.biped ? 'stand2' : 'stand', 1.3); this.hopping = true; const r = this.root, a = { x: r.x, y: r.y, z: r.z, w: r.yaw }, d = o.dur || .62, dw = yaw === undefined ? 0 : wrapAng(yaw - r.yaw), H = o.h || .22 + Math.max(0, y - r.y) * .5; this.play(o.biped ? CLIPS._hop2 : CLIPS._hop, { dur: d + .5 }); let t = 0;
    while (t < d + .5) { const u = clamp((t - .2) / d); const e = ease.io(u); r.x = lerp(a.x, x, u); r.z = lerp(a.z, z, u); r.yaw = wrapAng(a.w + dw * e); r.y = lerp(a.y, y, ease.io(clamp(u * 1.25))); this.hopLift = H * 4 * u * (1 - u); if (u >= 1 && !this._ld) { this._ld = 1; if (o.land) o.land(); } t += this.dt; yield; }
    this._ld = 0; this.hopLift = 0; this.hopping = false; r.x = x; r.y = y; r.z = z; if (yaw !== undefined) r.yaw = yaw; this.stopClip(.25);
  }
}

/* 布嚕 BLUU · 小道具、服裝配件與飄出來的立體圖示 */
const mk = f => { const g = new Geo(); f(g); return G.mesh(g); };
// Build a catalog entry without tessellating it. The very first access to
// its bounds, vertices or GPU handle resolves the same mesh used by mk().
// Only static props and album pedestals use this path. Dynamic face buffers,
// apparel fitting and the initial room remain eager.
const propFields={};
for(const field of ['vao','vb','ib','n','ty','st','sk','dyn','buf','f','s8','ix','uv','bc','br','nv']){
  Object.defineProperty(propFields,field,{get(){
    const g=new Geo();
    this.prepare(g);
    G.mesh(g,false,this);
    return this[field]
  }})
}
function onDemandProp(f){
  const handle=Object.create(propFields);
  handle.prepare=f;
  return handle
}
const PAL = { cream: '#fbf1e2', white: '#fffaf3', coral: '#f29a86', peach: '#f7c3a5', butter: '#f6d68a', navy: '#303c50', blue: '#8fb8e6', sky: '#cfe4f7', oak: '#dcb088', walnut: '#b98a63', sage: '#aecbb0', pink: '#f6b8c0', red: '#e2675f', brass: '#e2b765', slate: '#75839a' };

/* 用 2D 畫布畫貼圖：提醒卡、紀錄板、地圖、書頁…… */
const paint = (w, h, fn, bg = '#ffffff') => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineCap = x.lineJoin = 'round'; if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } fn(x, w, h); return c; };
const FONT = (s, w = 700) => `${w} ${s}px "Chiron GoRound TC","PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif`;
const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
const texMesh = (w, h, cv, o = {}) => { const g = new Geo(); g.add(Part.card(w, h, o.nx || 1, o.ny || 1, o.fn), o.at || [0, 0, 0], '#ffffff', { sheen: .2, emi: o.emi || 0, rot: o.rot }); return { m: G.mesh(g), tex: G.canvasTex(cv) }; };

/* 帽子掛點座標下的頭頂高度；圓角交集 */
const headTop = (x, z) => .445 * Math.sqrt(Math.max(0, 1 - (x / .466) ** 2 - ((z + .008) / .414) ** 2)) - .425, smaxP = (a, b, k) => -D.smin(-a, -b, k);
const PROPS = {}; /* id → [{m,tex,alpha,two}] 一個道具可由多片組成 */
const ICONS = {};

function buildProps(mkProp=mk) {
  return runSetup(stageProps(mkProp));
}
function* stageProps(mkProp) {
  const P = (id, ...parts) => PROPS[id] = parts.map(p => p.prepare || p.vao ? { m: p } : p);
  const heartF = (s = 1) => (x, y, z) => { const a = Math.abs(x); return D.cap(a / s, y / s, z * 1.45 / s, [0, -.42, 0], [.27, .20, 0], .20, .31) * s * .75; };
  /* 立體圖示 */
  const ic = (id, col, f, r = .75, h = .065, o) => ICONS[id] = { m: mkProp(g => g.sdf(f, [-r, -r, -.45], [r, r, .45], h, col, Object.assign({ sheen: .8, emi: .10 }, o))) };
  ic('heart', '#ff8ea2', heartF(1), .78);
  ic('star', '#ffd469', (x, y, z) => { let d = 9; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; d = D.smin(d, D.cap(x, y, z * 1.5, [0, 0, 0], [Math.sin(a) * .56, Math.cos(a) * .56, 0], .30, .085), .10); } return d * .7; });
  ic('spark', '#ffe9a8', (x, y, z) => { const a = Math.abs(x), b = Math.abs(y); return D.smin(D.cap(a, b, z * 1.5, [0, 0, 0], [.6, 0, 0], .17, .03), D.cap(a, b, z * 1.5, [0, 0, 0], [0, .66, 0], .17, .03), .14) * .7; }, .75, .06, { emi: .45 });
  ic('note', '#5f86d8', (x, y, z) => Math.min(D.ell(x + .2, y + .42, z, .25, .19, .17), D.cap(x, y, z, [.02, -.38, 0], [.02, .50, 0], .055, .055), D.cap(x, y, z, [.02, .50, 0], [.34, .26, 0], .085, .06)), .75, .05);
  ic('z', '#8dbdf0', (x, y, z) => Math.min(D.cap(x, y, z, [-.36, .42, 0], [.36, .42, 0], .125, .125), D.cap(x, y, z, [.36, .42, 0], [-.36, -.42, 0], .125, .125), D.cap(x, y, z, [-.36, -.42, 0], [.36, -.42, 0], .125, .125)), .65, .055);
  ic('bang', '#ff9b5c', (x, y, z) => Math.min(D.cap(x, y, z, [0, .5, 0], [0, -.12, 0], .20, .10), D.sph(x, y + .52, z, .15)), .78, .055);
  ic('ask', '#6fb0ea', (x, y, z) => { const r = Math.hypot(x, y - .28) - .27, a = Math.atan2(x, y - .28); const arc = a > -1.75 ? Math.hypot(r, z) - .115 : 9; const e = [Math.sin(-1.75) * .27, .28 + Math.cos(-1.75) * .27]; return Math.min(arc, D.sph(x - e[0], y - e[1], z, .115), D.cap(x, y, z, [0, .01, 0], [0, -.18, 0], .115, .11), D.sph(x, y + .50, z, .135)); }, .75, .05);
  ic('drop', '#8fd3f8', (x, y, z) => D.cap(x, y, z, [0, -.22, 0], [0, .52, 0], .34, .04), .75, .065, { gloss: .5 });
  ic('petal', '#ffbccb', (x, y, z) => D.ell(x, y, z - x * x * .5, .30, .46, .09), .6, .055);
  ic('flake', '#eef6ff', (x, y, z) => { let d = 9; for (let i = 0; i < 3; i++) { const a = i / 3 * PI, s = Math.sin(a), c = Math.cos(a); d = Math.min(d, D.cap(x, y, z, [-s * .5, -c * .5, 0], [s * .5, c * .5, 0], .07, .07)); } return d; }, .65, .05, { emi: .3 });

  /* —— 帽子（原點在頭頂掛點，略低於頂端） —— */
  P('nurse', mkProp(g => { g.sdf((x, y, z) => { const t = clamp((y + .06) / .22), w = lerp(.155, .205, t); return D.box(x, y - .045, z - .02 * Math.abs(x) , w, .095, .085 + .02 * t, .05); }, [-.26, -.12, -.16], [.26, .22, .16], .024, '#ffffff', { sheen: .8 }); g.box([0, -.035, .006], [.345, .05, .20], .022, PAL.blue); g.add(sdfMesh((x, y, z) => heartF(.075)(x, y - .055, z - .098), [-.09, -.03, .02], [.09, .14, .17], .012, 1), [0, 0, 0], '#6fa6e6', { sheen: .6 }); }));
  P('santa', mkProp(g => { const ring = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU, x = Math.sin(a) * .178, z = Math.cos(a) * .215; ring.push([x, headTop(x, z) + .040, z]); } g.tube(ring, .050, '#fffaf5', { seg: 14, sm: 2, sheen: 1 }); g.group([0, 0, 0], [0, 0, 0], q => q.tube([[0, -.02, 0], [0, .13, -.01], [.05, .28, -.02], [.17, .34, -.02], [.27, .27, -.01]], t => lerp(.205, .035, Math.pow(t, .8)), '#e0564f', { seg: 22, sm: 6, sheen: .9 }), [.88, 1, 1]); g.ball([.255, .23, -.01], .070, '#fffaf5', { sheen: 1 }); }));
  /* 小草帽：帽簷在耳朵那兩側往上翹，剛好讓開耳根 */
  P('straw', mkProp(g => { const yb = (x, z) => { const r = Math.hypot(x, z) || 1e-3, sd = (x / r) ** 2; return .002 + .052 * sd * smooth(.15, .25, r) - .030 * (1 - sd) * smooth(.18, .33, r); }; g.sdf((x, y, z) => { const e = (Math.hypot(x / .305, z / .345) - 1) * .30; return smaxP(Math.abs(y - yb(x, z)) - .010, e, .010) * .8; }, [-.33, -.07, -.37], [.33, .10, .37], .017, P => { const r = Math.hypot(P[0], P[2]), w = Math.sin(r * 190) * .5 + .5; return mixc('#efd49a', '#e0bf7f', w * .55); }, { sheen: .5 }); g.lathe([0, 0, 0], [[.188, -.045], [.190, .02], [.183, .095], [.162, .142], [.105, .166], [0, .170]], P => mixc('#f2d9a2', '#e3c486', (Math.sin(P[1] * 210) * .5 + .5) * .5), { seg: 40, sheen: .5 }); g.lathe([0, 0, 0], [[.190, .010], [.198, .014], [.197, .055], [.188, .060]], PAL.coral, { seg: 40, sheen: .7 }); }));
  P('crown', mkProp(g => { for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, x = Math.sin(a) * .160, z = Math.cos(a) * .215, y = headTop(x, z) + .030, sd = 1 - .22 * Math.sin(a) ** 2, c = ['#ffb3c1', '#fff3da', '#ffd27a', '#c9b7f2'][i % 4], n = V.norm([x / .22, y + .7, z / .17]), q = Q.from([0, 1, 0], n), at = v => V.add([x, y, z], Q.rot(q, V.mul(v, sd))); for (let k = 0; k < 5; k++) { const b = k / 5 * TAU + i; g.ball(at([Math.sin(b) * .036, .004, Math.cos(b) * .036]), [.027 * sd, .015 * sd, .027 * sd], c, { seg: 12, sheen: .7, q }); } g.ball(at([0, .014, 0]), .017 * sd, '#f2b84b', { seg: 10 }); const a2 = a + .28, x2 = Math.sin(a2) * .162, z2 = Math.cos(a2) * .217; g.ball([x2, headTop(x2, z2) + .016, z2], [.036, .013, .024], i % 2 ? '#9cc79a' : '#86b98a', { seg: 10, rot: [0, a2 / DEG + 90, 0] }); } }));
  yield 'accessory';
  /* 睡帽：帽身跟著彈簧鏈擺動，所以是蒙皮網格（綁定座標＝模型座標） */
  { const g = new Geo(), H = V.add(DIM.head, [0, .37, -.01]); g.add(Part.torus(.255, .056, 0, TAU, 36, 12), H, '#fdf6ea', { sheen: 1, bone: BI['Accessory.Hat'] });
    const b = P => { const y = P[1] - DIM.head[1] - .50, a = 1 - smooth(-.02, .09, y), k1 = smooth(.08, .20, y), k2 = smooth(.22, .34, y); return [[BI['Accessory.Hat'], a], [BI['Cap.01'], (1 - a) * (1 - k1)], [BI['Cap.02'], (1 - a) * k1 * (1 - k2)], [BI['Cap.03'], (1 - a) * k2]]; };
    g.tube([[0, H[1] + .0, -.01], [0, H[1] + .14, -.015], [0, H[1] + .28, -.02], [0, H[1] + .42, -.02], [0, H[1] + .55, -.02]], t => lerp(.245, .035, Math.pow(t, .85)), '#8fb3e8', { seg: 24, sm: 5, sheen: .9, bone: b });
    for (let i = 0; i < 7; i++) { const y = H[1] + .10 + (i % 3) * .11, a = i * 2.4, r = lerp(.235, .06, (y - H[1]) / .5); g.add(Part.ball(.026, .026, .014, 10), [Math.sin(a) * r, y, -.015 + Math.cos(a) * r], '#fff1c2', { q: Q.y(a), emi: .1, bone: b }); }
    g.ball([0, H[1] + .60, -.02], .082, '#fdf6ea', { sheen: 1, bone: BI['Cap.03'] }); for (let i = 0; i < g.p.length; i += 3) { const k = smooth(1.75, 1.62, g.p[i + 1]); g.p[i] *= 1 - .24 * k; g.p[i + 1] += .018 * k; } PROPS.sleepcap = [{ m: G.mesh(g), skin: 1 }]; }
  yield 'accessory';
  /* 圍巾：頸圈＋兩條會飄的尾巴 */
  { const g = new Geo(), c = '#e9776d', c2 = '#fbe3d2', st = P => Math.floor((P[1] - .3) / .055) % 3 === 0 ? c2 : c; g.add(Part.torus(.222, .066, 0, TAU, 40, 14, .072), [0, .790, .006], c, { sheen: 1, bone: BI['Accessory.Neck'], scale: [1.03, 1, .98] }); g.ball([.09, .772, .222], [.068, .060, .052], c, { sheen: 1, bone: BI['Accessory.Neck'] });
    for (const sd of [1, -1]) { const S = sd > 0 ? 'L' : 'R', b = P => { const k = smooth(.69, .60, P[1]), n = smooth(.75, .79, P[1]); return [[BI['Accessory.Neck'], n], [BI[`Scarf.${S}.01`], (1 - n) * (1 - k)], [BI[`Scarf.${S}.02`], (1 - n) * k]]; }; g.add(loft([[sd * .055 + .09, .775, .215], [sd * .058 + .09, .70, .238], [sd * .062 + .09, .62, .256], [sd * .064 + .09, .53, .268]], t => [table(t, [[0, .040], [.4, .058], [1, .066]]) * round2(t, .08, .05), .017 * round2(t, .08, .05)], 14, 16, () => [1, 0, 0]), [0, 0, 0], st, { sheen: 1, bone: b }); }
    PROPS.scarf = [{ m: G.mesh(g), skin: 1 }]; }
  yield 'accessory';
  /* 蝴蝶結 */
  { const g = new Geo(), B = { bone: BI['Accessory.Neck'], sheen: .9 }; g.add(Part.torus(.218, .030, 0, TAU, 36, 10), [0, .795, .004], '#f3b94f', B); for (const sd of [1, -1]) g.add(sdfMesh((x, y, z) => D.cap(x, y, z * 1.7, [0, 0, 0], [sd * .11, 0, 0], .035, .072) * .7, [-.2, -.09, -.06], [.2, .09, .06], .02, 1), [0, .770, .252], '#f3b94f', B); g.ball([0, .770, .262], .036, '#e79f35', B); PROPS.bow = [{ m: G.mesh(g), skin: 1 }]; }
  /* 眼鏡（原點在兩眼中間） */
  P('glasses', mkProp(g => { for (const sd of [1, -1]) { g.group([sd * .206, 0, -.030], [0, sd * 21, 0], q => { q.add(Part.torus(.112, .0125, 0, TAU, 40, 8), [0, 0, .045], '#3a475e', { rot: [90, 0, 0], gloss: .35 }); }); const P = [[sd * .312, .015, -.045]]; for (let i = 1; i <= 7; i++) { const z = lerp(.33, -.06, i / 7), y = -.115 + .055 * i / 7; let x = .52; for (let k = 0; k < 26; k++) { const d = headSDF(x, y, z); if (d < .008) break; x -= (d - .006) * .8; } P.push([sd * x, y + .134, z - .42]); } g.tube(P, .0105, '#3a475e', { gloss: .3 }); } g.tube([[-.098, .012, .052], [0, .034, .070], [.098, .012, .052]], .0115, '#3a475e', { gloss: .3 }); }),
    { m: mkProp(g => { for (const sd of [1, -1]) g.group([sd * .206, 0, -.030], [0, sd * 21, 0], q => q.add(Part.ball(.106, .106, .006, 24), [0, 0, .045], '#dff0ff', { gloss: .9 })); }), alpha: .20 });
  /* 旅行背包（原點在背上） */
  P('backpack', mkProp(g => { g.sdf((x, y, z) => D.smin(D.box(x, y, z + .10, .175, .19, .10, .085), D.box(x, y + .06, z + .20, .125, .09, .055, .05), .02), [-.24, -.25, -.32], [.24, .25, .06], .028, '#f0a65e', { sheen: .7 }); g.box([0, .115, -.115], [.37, .17, .225], .07, '#e08d45', { sheen: .7 }); g.box([0, .045, -.232], [.07, .085, .03], .013, PAL.cream); g.tube([[-.05, .20, -.10], [0, .255, -.10], [.05, .20, -.10]], .016, '#b86e34'); g.cap([-.17, .245, -.10], [.17, .245, -.10], .062, .062, '#a9cbe8', { sheen: .8 }); for (const s of [-.10, .10]) g.add(Part.torus(.066, .012, 0, TAU, 18, 6), [s, .245, -.10], '#b86e34', { rot: [0, 0, 90] }); }), { m: mkProp(g => { for (const sd of [1, -1]) g.tube([[sd * .155, .155, .01], [sd * .186, .13, .071], [sd * .211, .048, .15], [sd * .211, -.052, .167], [sd * .19, -.16, .094], [sd * .16, -.15, .0]], .021, '#b86e34', { sm: 5 }); }) });
  /* 披風的別針（布料另外模擬） */
  { const g = new Geo(), B = { bone: BI['Accessory.Neck'], sheen: .6 }; g.add(Part.torus(.226, .024, 0, TAU, 36, 10), [0, .800, .0], '#d9574f', B); g.ball([0, .785, .232], [.042, .042, .024], '#ffd469', Object.assign({ gloss: .5 }, B)); PROPS.capepin = [{ m: G.mesh(g), skin: 1 }]; }

  yield 'accessory';
  /* —— 手持道具 —— */
  const pill = (x, a, b, s, c1, c2, r) => { x.save(); x.translate(a, b); x.rotate(r); rr(x, -s, -s * .42, s * 2, s * .84, s * .42); x.fillStyle = c1; x.fill(); x.save(); x.beginPath(); x.rect(0, -s, s * 2, s * 2); x.clip(); rr(x, -s, -s * .42, s * 2, s * .84, s * .42); x.fillStyle = c2; x.fill(); x.restore(); x.restore(); };
  P('card', mkProp(g => g.box([0, 0, -.014], [.50, .37, .028], .05, '#ffffff', { sheen: .5 })), texMesh(.47, .34, paint(512, 370, (x, w, h) => { x.fillStyle = '#f3f9ff'; rr(x, 0, 0, w, h, 44); x.fill(); x.lineWidth = 10; x.strokeStyle = '#a9ccef'; rr(x, 12, 12, w - 24, h - 24, 36); x.stroke(); pill(x, 256, 138, 88, '#ff9aa8', '#ffffff', -.5); x.lineWidth = 7; x.strokeStyle = '#303c50'; x.save(); x.translate(256, 138); x.rotate(-.5); rr(x, -88, -37, 176, 74, 37); x.stroke(); x.beginPath(); x.moveTo(0, -37); x.lineTo(0, 37); x.stroke(); x.restore(); x.fillStyle = '#303c50'; x.font = FONT(62, 800); x.fillText('吃藥時間', 256, 292); }), { at: [0, 0, .0015] }));
  P('board', mkProp(g => { g.box([0, 0, -.018], [.37, .48, .034], .035, '#c99a6b', { sheen: .4 }); g.box([0, .225, .008], [.16, .055, .035], .016, '#9fb0c4', { gloss: .4 }); }), texMesh(.32, .40, paint(384, 480, (x, w, h) => { x.fillStyle = '#ffffff'; rr(x, 0, 0, w, h, 24); x.fill(); x.fillStyle = '#303c50'; x.font = FONT(44, 800); x.fillText('服藥紀錄', w / 2, 66); for (let i = 0; i < 4; i++) { const y = 150 + i * 82; x.fillStyle = '#dfeefb'; rr(x, 40, y - 28, 56, 56, 14); x.fill(); x.fillStyle = '#e6edf4'; rr(x, 122, y - 12, [190, 160, 206, 140][i], 24, 12); x.fill(); x.strokeStyle = '#4f9bd8'; x.lineWidth = 11; x.beginPath(); x.moveTo(53, y); x.lineTo(65, y + 13); x.lineTo(86, y - 14); x.stroke(); } }), { at: [0, -.022, .0012] }));
  P('cup', mkProp(g => { g.lathe([0, 0, 0], [[0, .012], [.088, .012], [.106, .10], [.112, .19], [0, .19]], '#7cc6f2', { gloss: .55, sheen: .3 }); g.tube([[.02, .05, 0], [.045, .30, 0], [.06, .345, 0], [.115, .36, 0]], .0135, '#ff9aa8', { sm: 5 }); }), { m: mkProp(g => g.lathe([0, 0, 0], [[0, 0], [.095, 0], [.108, .012], [.124, .13], [.132, .25], [.120, .252], [.112, .13], [.098, .02], [0, .02]], '#eef8ff', { gloss: .9 })), alpha: .34, two: 1 });
  P('pillow', mkProp(g => g.sdf((x, y, z) => { const c = Math.max(0, 1 - (x * x / .09 + y * y / .042)); return D.box(x, y, z, .285, .185, .045 + .055 * c, .042) - .012 + .02 * smooth(.2, .29, Math.abs(x)) * smooth(.10, .19, Math.abs(y)) * -1; }, [-.33, -.23, -.15], [.33, .23, .15], .026, '#fff6e6', { sheen: 1 })));
  P('hotbag', mkProp(g => { g.sdf((x, y, z) => D.smin(D.box(x, y + .02, z, .165, .185, .062, .06), D.cap(x, y, z, [0, .15, 0], [0, .235, 0], .060, .070), .05), [-.22, -.26, -.11], [.22, .32, .11], .026, '#f58f8c', { sheen: .9 }); g.cyl([0, .245, 0], .062, .056, .062, .018, '#fff3e4'); g.add(sdfMesh((x, y, z) => heartF(.15)(x, y + .02, z - .06), [-.16, -.14, -.0], [.16, .12, .13], .018, 1), [0, 0, 0], '#fff3e4', { sheen: .8 }); }));
  P('diary', mkProp(g => { for (const sd of [1, -1]) { g.group([sd * .004, 0, 0], [0, -sd * 14, 0], q => { q.box([sd * .118, 0, -.012], [.232, .30, .022], .018, '#e98f7d', { sheen: .5 }); q.box([sd * .112, 0, .008], [.212, .278, .024], .010, '#fffaf0', { sheen: .3 }); for (let i = 0; i < 5; i++) q.box([sd * .112, .085 - i * .042, .0205], [.15 - (i === 4 ? .06 : 0), .007, .002], .001, '#c4d2e0'); }); } }));
  P('pen', mkProp(g => { g.cap([0, 0, 0], [0, .19, 0], .013, .016, '#ffd469'); g.lathe([0, -.045, 0], [[0, 0], [.005, .004], [.013, .042]], '#303c50', { seg: 12 }); g.ball([0, .205, 0], .020, '#ff9aa8', { seg: 12 }); }));
  P('book', mkProp(g => { for (const sd of [1, -1]) g.group([0, 0, 0], [0, -sd * 20, 0], q => { q.box([sd * .165, 0, -.012], [.33, .42, .022], .014, '#5f86c9', { sheen: .4 }); q.box([sd * .155, 0, .012], [.300, .388, .036], .014, '#fff8ea', { sheen: .3 }); for (let i = 0; i < 7; i++) q.box([sd * .155, .135 - i * .042, .0305], [.22 - (i % 3) * .035, .0085, .002], .001, '#b9c6d6'); }); g.box([0, 0, -.022], [.03, .42, .02], .008, '#4d73b3'); }));
  P('page', mkProp(g => g.box([.15, 0, 0], [.29, .38, .006], .003, '#fffdf5', { sheen: .4 })));
  P('cloudHug',mkProp(g=>{
    g.sdf((x,y,z)=>D.smin(D.ell(x,y-.045,z,.315,.259,.155),D.ell(Math.abs(x)-.303,y+.035,z,.225,.19,.14),.076),[-.59,-.29,-.21],[.59,.36,.21],.022,'#fffefa',{sheen:1});
    for(const s of [-1,1]){g.ball([s*.094,.013,.15],[.016,.023,.011],'#47668b');g.ball([s*.146,-.024,.141],[.034,.014,.009],'#f4b3b2')}
    g.ball([0,-.013,.157],[.028,.015,.012],'#739ac0')
  }));
  P('sportsBand',mkProp(g=>{
    g.add(Part.torus(.453,.023,0,TAU,64,12),[0,-.278,0],'#ffaf80',{scale:[1.02,1.55,.959],sheen:.9});
    g.ball([0,-.278,.445],[.059,.042,.015],'#fff6e9');
    g.ball([0,-.286,.460],[.017,.011,.005],'#558bb7');
    for(let j=-1;j<=1;j++)g.ball([j*.016,-.266,.459],.0065,'#558bb7');
  }));
  P('cushion', mkProp(g => { g.lathe([0, 0, 0], [[0, .02], [.40, .015], [.50, .05], [.525, .095], [.49, .145], [.34, .172], [0, .155]], '#b9a7dd', { seg: 40, sheen: 1 }); g.add(Part.torus(.518, .012, 0, TAU, 48, 6), [0, .095, 0], '#a48fd0'); g.ball([0, .160, 0], [.03, .012, .03], '#a48fd0', { seg: 12 }); }));
  P('folder', mkProp(g => { g.box([0, 0, -.02], [.42, .32, .02], .02, '#f2c063', { sheen: .5 }); g.box([-.11, .165, -.02], [.17, .05, .02], .012, '#f2c063'); g.box([0, .015, -.004], [.385, .30, .012], .01, '#ffffff'); g.box([0, -.028, .010], [.42, .262, .016], .02, '#f8d083', { sheen: .5 }); }), texMesh(.26, .15, paint(416, 240, (x, w, h) => { [[60, 90, '#8fb8e6'], [140, 140, '#6fa6e6'], [220, 112, '#8fb8e6'], [300, 180, '#4f8fd8']].forEach(([a, k, c]) => { x.fillStyle = c; rr(x, a, h - 20 - k, 52, k, 14); x.fill(); }); x.strokeStyle = '#f07f6d'; x.lineWidth = 12; x.beginPath(); x.moveTo(70, 120); x.lineTo(160, 70); x.lineTo(245, 92); x.lineTo(340, 30); x.stroke(); }, '#f8d083'), { at: [0, -.028, .0195] }));
  P('map', texMesh(.62, .42, paint(620, 420, (x, w, h) => { x.fillStyle = '#fbeed2'; x.fillRect(0, 0, w, h); x.fillStyle = '#c5e3c0'; for (const [a, b, r] of [[120, 120, 110], [470, 320, 130], [330, 60, 70]]) { x.beginPath(); x.ellipse(a, b, r, r * .7, .4, 0, TAU); x.fill(); } x.fillStyle = '#b4dcf4'; x.beginPath(); x.moveTo(0, 330); x.bezierCurveTo(160, 250, 260, 420, 420, 200); x.bezierCurveTo(480, 120, 560, 160, 620, 90); x.lineTo(620, 150); x.bezierCurveTo(560, 210, 510, 170, 450, 240); x.bezierCurveTo(300, 440, 160, 300, 0, 390); x.fill(); x.setLineDash([16, 15]); x.strokeStyle = '#e2675f'; x.lineWidth = 9; x.beginPath(); x.moveTo(95, 300); x.bezierCurveTo(180, 180, 300, 230, 380, 140); x.quadraticCurveTo(440, 80, 520, 90); x.stroke(); x.setLineDash([]); x.fillStyle = '#e2675f'; x.beginPath(); x.arc(522, 78, 22, 0, TAU); x.fill(); x.beginPath(); x.moveTo(502, 88); x.lineTo(522, 124); x.lineTo(542, 88); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(522, 78, 9, 0, TAU); x.fill(); x.strokeStyle = 'rgba(120,90,50,.18)'; x.lineWidth = 3; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(w * i / 4, 0); x.lineTo(w * i / 4, h); x.stroke(); } }), { nx: 24, fn: a => Math.abs(((a / .62 + .5) * 4) % 1 - .5) * .045 }));
  PROPS.map[0].two = 1;
  P('sheet', mkProp(g => g.box([0, 0, 0], [1.5, 1.02, .05], .11, '#ffffff', { sheen: .5 })), texMesh(1.3, .5, paint(832, 320, (x, w, h) => { x.fillStyle = '#e3edf7'; for (const [y, k] of [[60, 520], [130, 640], [200, 420]]) { rr(x, (w - k) / 2, y, k, 34, 17); x.fill(); } x.fillStyle = '#90a4bb'; x.font = FONT(40, 700); x.fillText('這裡還沒有東西', w / 2, 284); }), { at: [0, -.10, .0262] }));
  P('bubble', mkProp(g => { g.ball([0, 0, 0], .045, '#ffffff', { emi: .15 }); g.ball([.10, .115, 0], .07, '#ffffff', { emi: .15 }); g.sdf((x, y, z) => D.smin(D.smin(D.ell(x, y, z, .20, .15, .11), D.ell(x - .16, y - .02, z, .14, .12, .10), .06), D.ell(x + .15, y - .01, z, .13, .11, .10), .06), [-.34, -.2, -.15], [.36, .2, .15], .035, '#ffffff', { at: [.30, .33, 0], emi: .15 }); }), mkProp(g => { for (let i = 0; i < 3; i++) g.ball([.19 + i * .11, .33, .115], .028, '#8fb8e6', { seg: 12 }); }));
  P('ball', mkProp(g => g.add(Part.ball(.17, .17, .17, 28), [0, 0, 0], P => { const a = Math.atan2(P[0], P[2]) / TAU * 6; return Math.abs(P[1]) > .150 ? '#fff6e6' : Math.floor(a + 6) % 2 ? '#ff9a86' : '#ffd77a'; }, { sheen: .6, gloss: .15 })));
  P('can', mkProp(g => { g.lathe([0, 0, 0], [[0, 0], [.115, 0], [.125, .02], [.115, .18], [.10, .195], [.088, .19], [.088, .15], [0, .15]], '#8fc7a8', { gloss: .2 }); g.tube([[.10, .05, 0], [.19, .10, 0], [.27, .215, 0]], t => lerp(.034, .022, t), '#8fc7a8', { gloss: .2 }); g.lathe([.285, .232, 0], [[0, 0], [.022, 0], [.05, .03], [.048, .038], [0, .042]], '#7ab596', { rot: [0, 0, -48], seg: 18 }); g.tube([[-.10, .17, 0], [-.19, .16, 0], [-.20, .07, 0], [-.115, .04, 0]], .016, '#7ab596', { sm: 5 }); }));
  P('stool', mkProp(g => { g.cyl([0, .22, 0], .34, .34, .11, .05, '#f0b394', { sheen: .8, seg: 36 }); for (const [x, z] of [[.2, .2], [-.2, .2], [.2, -.2], [-.2, -.2]]) g.cap([x * 1.15, .03, z * 1.15], [x * .9, .24, z * .9], .034, .042, PAL.oak); }));
  P('duck', mkProp(g => { g.sdf((x, y, z) => D.smin(D.smin(D.ell(x, y, z, .10, .085, .13), D.sph(x, y - .105, z - .06, .072), .04), D.cap(x, y, z, [0, .02, -.10], [0, .075, -.155], .045, .015), .04), [-.14, -.12, -.2], [.14, .21, .18], .02, '#ffd86f', { sheen: .7 }); g.ball([0, .095, .135], [.034, .016, .034], '#ff9d5c', { seg: 12 }); for (const s of [1, -1]) g.ball([s * .034, .125, .115], .0105, '#2a2f3a', { seg: 8, gloss: .8 }); }));
  P('cake', mkProp(g => { g.cyl([0, 0, 0], .20, .20, .13, .03, '#f7d9b4'); g.cyl([0, .115, 0], .205, .20, .055, .025, '#fff7ee', { sheen: .8 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.ball([Math.sin(a) * .14, .185, Math.cos(a) * .14], .032, '#ff8c8c', { seg: 12, gloss: .3 }); } g.cyl([0, .165, 0], .016, .016, .13, .004, '#a9ccef', { seg: 12 }); g.cyl([0, -.02, 0], .27, .27, .022, .01, '#e8f1fa'); }), mkProp(g => g.lathe([0, .295, 0], [[0, 0], [.016, .012], [.02, .03], [.010, .06], [0, .08]], '#ffcf5a', { emi: 1, seg: 12 })));
  P('umbrella', mkProp(g => { const n = 8, R = .62; for (let k = 0; k < n; k++) { const pr = (a, t) => { const r = Math.sin(t * 1.25) * R / Math.sin(1.25), sc = 1 - .07 * Math.sin((a * n / TAU % 1) * PI) * t; return [Math.sin(a) * r * sc, .88 - (1 - Math.cos(t * 1.25)) * .38 - .02 * t * Math.sin((a * n / TAU % 1) * PI), Math.cos(a) * r * sc]; }; const p = [], nn = [], idx = [], A = 6, B = 7; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const a = (k + i / A) / n * TAU, t = j / B; const P0 = pr(a, t); p.push(...P0); nn.push(...V.norm([P0[0] * .9, .55, P0[2] * .9])); } for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; idx.push(a, a + A + 1, a + A + 2, a, a + A + 2, a + 1); } g.add({ p, n: nn, i: idx }, [0, 0, 0], k % 2 ? '#fff6e6' : '#f3a08e', { sheen: .6 }); } g.cap([0, 0, 0], [0, .90, 0], .014, .014, '#b98a63'); g.ball([0, .915, 0], .026, '#b98a63', { seg: 12 }); g.tube([[0, 0, 0], [0, -.06, 0], [.04, -.095, 0], [.08, -.06, 0]], .018, '#b98a63', { sm: 5 }); })); PROPS.umbrella[0].two = 1;
}

/* 布嚕 BLUU · 小屋：運動教室、臥室、客廳、書房、廚房連成一長條娃娃屋。廚房與運動教室在 room2.js */
const ZW = 7.6, ZONES = { gym: { n: '運動教室', x: -ZW * 2 }, bed: { n: '臥室', x: -ZW }, living: { n: '客廳', x: 0 }, study: { n: '書房', x: ZW }, kitchen: { n: '廚房', x: ZW * 2 } };
const HOME = { nodes: [], furn: {}, parts: {}, lamps: [], built: false };

function buildHome() {
  return runSetup(stageHouse());
}
// 一塊帶滾邊的編織毯。圖樣只畫一次，斜視沿用 mipmap，避免布面堆疊閃爍。
function skyRug(){
  return G.canvasTex(paint(768,480,(x,w,h)=>{
    const cream='#fff1d4',lemon='#f4c06c',milk='#fffaea',blue='#729cc6';
    const oval=(a,b,rx,ry,c,r=0)=>{
      x.beginPath();x.ellipse(a,b,rx,ry,r,0,TAU);if(c){x.fillStyle=c;x.fill()}
    };
    const star=(a,b,r,c)=>{
      x.save();x.translate(a,b);x.beginPath();x.moveTo(0,-r);
      for(let i=0;i<4;i++){x.quadraticCurveTo(r*.13,-r*.12,r,0);x.rotate(PI*.5)}
      x.fillStyle=c;x.fill();x.restore()
    };
    const paw=(a,b,s,r,c)=>{
      x.save();x.translate(a,b);x.rotate(r);x.scale(s,s);
      oval(-5,6,8,6,c,-.56);oval(5,6,8,6,c,.56);oval(0,3,8.5,7,c);
      for(const side of [-1,1]){
        oval(side*5,-10,3.75,5.2,c,.22*side);oval(side*13,-4,3.35,4.4,c,.57*side)
      }
      x.restore()
    };
    // 柔軟的撞色包邊、圓頭針腳和雲朵。
    x.translate(w/2,h/2);
    x.fillStyle='#789ec7';x.fillRect(-w/2,-h/2,w,h);
    oval(0,0,379,236,'#98bce0');oval(0,0,370,226);
    x.lineWidth=4.5;x.strokeStyle=milk;x.setLineDash([11,10]);x.lineCap='round';x.stroke();x.setLineDash([]);
    oval(0,0,350,206,'#719cca');oval(0,0,346,202,cream);
    oval(0,0,330,187,'#ffda9e');oval(0,0,318,176,milk);
    oval(0,0,287,147,'#dcebf4');oval(0,0,278,139,'#c5dff0');
    // 繡花跟著織物轉向，中央留給布嚕。
    for(const side of [-1,1]){
      x.save();x.scale(side,1);
      for(const [u,v,t] of [[101,8,102],[154,-8,71],[64,-37,76],[38,16,97],[179,22,53]])
        oval(u,v,t*.96,t*.98,milk);
      paw(250,77,1.69,.42,blue);paw(300,0,1.28,.19,lemon);
      star(280,-84,23,lemon);star(219,-121,14,milk);
      star(170,120,22,lemon);star(197,100,10,milk);
      oval(122,165,6,6,blue);oval(141,-170,5,5,lemon);
      x.restore()
    }
    x.lineWidth=3;x.strokeStyle='#edbb7d';
    for(const side of [-1,1]){
      x.beginPath();x.moveTo(-75,side*158);x.quadraticCurveTo(0,side*173,75,side*158);x.stroke();
      paw(0,side*165,1.24,side<0?PI:0,blue)
    }
  }))
}
function* stageHouse(stream=false, record=null) {
  if (HOME.built) return; HOME.built = true;
  const N = HOME.nodes, F = HOME.furn, X = HOME.parts, bz = -2.1, WH = 3.5;
  // Conservative local x and bounding radius for each single-mesh
  // furnishing. Generated from both detail levels with tools/room-index.js.
  // Textures, grouped sections and near furniture take the normal path.
  const index=/* @room-index */[["",0,6.52],["",0,6.512],["",0,6.481],["",0,20.516],["",0,19.318],["",-4.05,4.267],["",-4.05,4.717],["bed",0.299,1.198],["dress",-2.85,1.638],["mirror",-1.42,1.118],["",0.48,2.165],["dress",0.375,1.145],["dress",-0.375,1.145],["bed",0,0.393],["",-0.001,0.202],["tent",0,1.555],["tent",0,0.907],["window",-1,1.196],["tv",-3,1.072],["pot",0.42,0.368],["sofa",1.86,1.251],["toys",3.26,0.577],0,["",-0.1,3.855],["lamp",0,0.369],["toys",0,0.552],["pot",0.017,0.417],["record",-2.72,0.641],["desk",-0.9,1.013],["case",0.86,0.618],["",0.35,1.172],["files",1.98,0.841],["",0.813,3.279],["",-2.45,0.588],["record",0,0.217],["record",-0.057,0.185],["desk",0,0.167],["desk",0,0.398],["desk",0,0.381],["case",0,0.585],["fridge",0.5,0.771],["fridge",0.5,0.554],["door",0.54,1.241],["",0,0.076],["",0,0.106],0,0,["camera",-1.465,0.288],0,["",0,6.45],["",0.285,14.516],["",0.077,14.745],["",-0.21,2.323],["sink",-1.3,0.513],["stove",0.42,0.707],0,["island",-0.2,1.321],["fridge",-3.02,1.185],["table",2.725,1.124],["",0,0.64],["",0,6.58],["mat",0,1.281],["",-1.62,1.841],["rack",2.05,1.009],0,["",-3.38,0.575],["leafpot",3.402,0.6],["",0.42,0.869],["",0,0.562],["cooler",0,0.803]];
  const lite=Geo.scenery;
  let group=0;
  const defer=(draw,at)=>{
    const row=index?.[group++];
    // The usual 27° home lens frames from about 5.1 units out.
    // Keep the initial camera's culling margin in the cooperative pump.
    if(!stream||!row||Math.abs(at+row[1])<=row[2]+8.5)return;
    const m=onDemandProp(g=>{
      const prev=Geo.scenery;
      try{Geo.scenery=lite;draw(g)}
      finally{Geo.scenery=prev}
    });
    return {m,range:row,piece:row[0]}
  };
  const stat = (x, f, o = {}) => {
    const pending=defer(f,x);
    if(pending){N.push(Object.assign({w:M.trs([x,0,0],Q.id())},pending,o));return}
    const g=new Geo();f(g);
    const begin=N.length;
    g.partition((pieceMesh,piece)=>{
      let tex;
      if(piece==='rug'){
        const p=pieceMesh.p;
        for(let i=0;i<p.length;i+=3)pieceMesh.uv.push(.5+(p[i]-.05)/3.30,.5-(p[i+2]-.60)/2.04);
        tex=skyRug()
      }
      N.push(Object.assign({piece,m:G.mesh(pieceMesh),tex,w:M.trs([x,0,0],Q.id())},o))
    });
    if(record)record.push(N.length===begin+1&&(!g.sections||g.sections.length===1&&!g.sections[0].v&&!g.sections[0].i)?N[begin]:null)
  };
  /* 會動的零件：以鉸鏈點為原點 */
  const part = (id, at, yaw, f, o = {}) => {
    const pending=defer(f,at[0]);
    const m=pending?.m||mk(f);
    const n = Object.assign({ m, at, yaw: yaw * DEG, r: [0, 0, 0], s: 1, w: M.id(), dyn: 1 }, o); n.piece=({pillow:'bed',dressL:'dress',dressR:'dress',shade:'lamp',lid:'toys',flower:'pot',disc:'record',tone:'record',dlamp:'desk',seat:'desk',deskbook:'desk',case:'case',fdoor:'fridge',ftop:'fridge',door:'door'})[id]||''; if(pending)n.range=pending.range;
    X[id]=n;N.push(n);
    if(record)record.push(n);
    return n
  };
  const furn = (id, n, x, z, o) => F[id] = Object.assign({ id, n, x, z, y: 0, box: [.6, .6, .5], cy: .5, spot: [x, z + 1.0, PI] }, o);

  /* —— 屋殼 —— */
  const wall = (g, x0, x1, c, holes) => { let a = x0; for (const h of holes) { if (h.x0 > a) g.box([(a + h.x0) / 2, WH / 2, bz - .13], [h.x0 - a, WH, .26], .02, c, { seg: 1, sheen: .2 }); if (h.y0 > 0) g.box([(h.x0 + h.x1) / 2, h.y0 / 2, bz - .13], [h.x1 - h.x0, h.y0, .26], .02, c, { seg: 1, sheen: .2 }); g.box([(h.x0 + h.x1) / 2, (WH + h.y1) / 2, bz - .13], [h.x1 - h.x0, WH - h.y1, .26], .02, c, { seg: 1, sheen: .2 }); a = h.x1; } g.box([(a + x1) / 2, WH / 2, bz - .13], [x1 - a, WH, .26], .02, c, { seg: 1, sheen: .2 }); };
  const panels = (g, c, c2, skip) => { const n = 8, w = ZW / n; for (let i = 0; i < n; i++) { const x = -ZW / 2 + (i + .5) * w; if (skip && x > skip[0] && x < skip[1]) continue; g.box([x, .54, bz + .012], [w - .11, .66, .04], .035, c2, { seg: 2, sheen: .3 }); } const seg = skip ? [[-ZW / 2, skip[0]], [skip[1], ZW / 2]] : [[-ZW / 2, ZW / 2]]; for (const [a, b] of seg) { if (b - a < .1) continue; g.box([(a + b) / 2, .5, bz], [b - a, 1.0, .03], .01, c, { seg: 1, sheen: .3 }); g.box([(a + b) / 2, 1.0, bz + .02], [b - a, .065, .085], .025, c2, { seg: 2 }); g.box([(a + b) / 2, .075, bz + .02], [b - a, .15, .075], .025, c2, { seg: 2 }); } };
  const planks = (g, cols, w, l, seed) => { const r = seeded(seed), rows = Math.round(7.2 / w); for (let j = 0; j < rows+Math.ceil(2.5/w); j++) { let x = -ZW / 2 - r() * l; const z = -2.1 + (j + .5) * (7.2 / rows); while (x < ZW / 2) { const a = Math.max(x, -ZW / 2), b = Math.min(x + l * (.8 + r() * .4), ZW / 2); if (b - a > .06) g.add(Part.tile(b - a - .012, 7.2 / rows - .012, .012), [(a + b) / 2, 0, z], cols[r() * cols.length | 0], { sheen: .25, gloss: .10 }); x = b + 1e-3; if (b >= ZW / 2) break; } } };
  const winB = { x0: -1.95, x1: -.05, y0: .98, y1: 2.72 }, winA = { x0: -.45, x1: 1.05, y0: 1.42, y1: 2.72 };
  HOME.wins = [[ZONES.living.x + (winB.x0 + winB.x1) / 2, (winB.y0 + winB.y1) / 2, .95, .87], [ZONES.bed.x + (winA.x0 + winA.x1) / 2, (winA.y0 + winA.y1) / 2, .75, .65]];
  yield 'room';
  stat(ZONES.bed.x, g => { wall(g, -ZW / 2, ZW / 2, '#f3dcd2', [winA]); panels(g, '#f9ece5', '#fdf6f1'); planks(g, ['#ead2bf', '#e6ccb7', '#eed8c6'], .42, 1.7, 3); });
  yield 'room';
  stat(ZONES.living.x, g => { wall(g, -ZW / 2, ZW / 2, '#f8ead3', [winB]); panels(g, '#fcf4e7', '#fffaf2', [-2.0, 0]); planks(g, ['#deb48c', '#d9ac82', '#e3bc96', '#dbb089'], .36, 1.9, 5); });
  yield 'room';
  stat(ZONES.study.x, g => { wall(g, -ZW / 2, ZW / 2, '#dce8dc', [{ x0: 2.42, x1: 3.68, y0: 0, y1: 2.32 }]); panels(g, '#eef4ec', '#f8fbf6', [2.3, 3.8]); const n = 12, d = 15; for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) g.add(Part.tile(ZW / n - .014, 4.5 / 7 - .014, .012), [-ZW / 2 + (i + .5) * ZW / n, 0, -2.1 + (j + .5) * 4.5 / 7], (i + j) % 2 ? '#f5eee2' : '#cbdcd8', { sheen: .2, gloss: .22 }); });
  yield 'room';
  stat(0, g => { for (const [x, c] of [[-ZW * 2, '#a9c4cc'], [-ZW, '#cfae95'], [0, '#a9794f'], [ZW, '#a9bdb7'], [ZW * 2, '#d8c3a0']]) g.box([x, -.060, 4.7], [ZW, .10, 13.6], .004, c, { seg: 1, sheen: 0 }); g.box([0, -.212, .16], [ZW * 5 + .5, .36, 5.0], .13, '#f4e4d0', { seg: 4 }); g.box([0, -.44, .1], [ZW * 5 + .1, .16, 4.6], .07, '#e2c4a4', { seg: 2 });
    for (const x of [-ZW * 1.5, -ZW / 2, ZW / 2, ZW * 1.5]) { g.box([x, WH / 2, -1.36], [.2, WH, 1.5], .09, '#fbf1e4', { seg: 3, sheen: .3 }); g.box([x, .075, -1.34], [.26, .15, 1.54], .04, '#fffaf2', { seg: 2 }); }
    for (const x of [-ZW * 2.5, ZW * 2.5]) g.box([x + Math.sign(x) * .1, WH / 2, -.95], [.24, WH, 2.5], .1, '#fbf1e4', { seg: 3, sheen: .3 }); g.box([0, WH + .04, bz - .13], [ZW * 5 + .4, .12, .36], .05, '#fffaf2', { seg: 2 }); });
  // Continue the plaster and subfloor beyond the decorative edge on tall
  // phone displays. No ceiling across the orbit path or extra pick targets.
  yield 'room';
  stat(0,g=>g.box([0,WH+2.6,bz-.19],[ZW*5+.26,5.26,.24],.017,'#f9eddd',{seg:1,sheen:.2}),{cast:0});
  /* 窗框、窗簾、窗外 */
  const frame = (g, w, cx) => { const x = cx + (w.x0 + w.x1) / 2, y = (w.y0 + w.y1) / 2, W = w.x1 - w.x0, H = w.y1 - w.y0, c = '#fffdf8'; for (const s of [-1, 1]) { g.box([x + s * W / 2, y, bz], [.10, H + .16, .20], .035, c); g.box([x, y + s * H / 2, bz], [W + .16, .10, .20], .035, c); } g.box([x, y, bz - .06], [.05, H, .06], .02, c); g.box([x, y + H * .13, bz - .06], [W, .05, .06], .02, c); g.box([x, w.y0 - .07, bz + .08], [W + .30, .07, .26], .03, c); };
  const curtain = (g, w, cx, col) => { for (const s of [-1, 1]) { const x0 = cx + (s < 0 ? w.x0 - .20 : w.x1 + .20), p = [], n = [], idx = [], A = 22, B = 8, top = w.y1 + .24, len = w.y1 - w.y0 + .46; const f = (u, v) => { const e = (v - .66) / .19, k = 1 - .50 * Math.exp(-e * e); return [x0 - s * ((u - .22) * .56 * k - .03 * (1 - k)), top - v * len, bz + .20 + .036 * Math.sin(u * TAU * 3.2) * (.45 + .55 * k)]; }; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const u = i / A, v = j / B, e = .01, a = f(u, v), b = f(u + e, v), d = f(u, v + e); p.push(...a); let m = V.norm(V.cross(V.sub(b, a), V.sub(a, d))); if (m[2] < 0) m = V.mul(m, -1); n.push(...m); } for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; idx.push(a, a + A + 1, a + A + 2, a, a + A + 2, a + 1); } g.add({ p, n, i: idx }, [0, 0, 0], col, { sheen: .9, wind: P => .16 * clamp((top - P[1]) / len) }); } for (const s of [-1, 1]) g.add(Part.torus(.115, .020, 0, TAU, 24, 8), [cx + (s < 0 ? w.x0 - .20 : w.x1 + .20) - s * .055, w.y1 + .24 - (w.y1 - w.y0 + .46) * .66, bz + .20], '#fff3dc', { scale: [1.25, 1.4, .62], sheen: .8 }); g.cap([cx + w.x0 - .5, w.y1 + .26, bz + .20], [cx + w.x1 + .5, w.y1 + .26, bz + .20], .026, .026, '#c99a6b'); for (const s of [w.x0 - .53, w.x1 + .53]) g.ball([cx + s, w.y1 + .26, bz + .20], .05, '#c99a6b', { seg: 14 }); };
  yield 'room';
  stat(0, g => { frame(g, winB, ZONES.living.x); frame(g, winA, ZONES.bed.x); });
  yield 'room';
  stat(0, g => { curtain(g, winB, ZONES.living.x, '#f4b9a2'); curtain(g, winA, ZONES.bed.x, '#c8b6e6'); }, { two: 1 });
  /* 窗外：天空貼圖＋丘陵與樹（壓縮成淺淺的舞台，從上面看不會穿幫） */
  HOME.skyCv = document.createElement('canvas'); HOME.skyCv.width = 1024; HOME.skyCv.height = 256; HOME.sky = { m: null, w: M.trs([-4.2, 1.95, -3.55], Q.id()), tex: null, cast: 0, bump: 0, glow: 0 }; { const g = new Geo(); g.add(Part.card(11.6, 2.9), [0, 0, 0], '#ffffff', { emi: 1, sheen: 0,outside:true }); HOME.sky.m = G.mesh(g); } N.push(HOME.sky);
  // All the shaded layers share the original scenery mesh. Bake the gradient
  // into vertex colours once, so the crowns don't need textures or new passes.
  {
    const g=new Geo(),r=seeded(11);
    const crown=(at,size,dark,pale,seg)=>{
      const start=g.count;
      g.ball(at,size,dark,{seg,sheen:.52,outside:true});
      const s=hex(dark),t=hex(pale);
      for(let k=start;k<g.count;k++){
        const light=clamp(.49+.51*g.n[k*3+1]-.14*g.n[k*3]);
        for(let d=0;d<3;d++)g.c[k*4+d]=lerp(s[d],t[d],light)
      }
    };
    g.box([-4.2,.45,-2.95],[11.6,.5,1],.1,'#8bc69a',{seg:1,outside:true});
    for(let i=0;i<11;i++){
      const x=-9.6+i*1.1+r()*.3,z=-3.15-r()*.2;
      crown([x,.50,z],[.95+r()*.3,.51+r()*.42,.30],
        ['#569995','#599d8f','#70a883'][i%3],['#a0d9bc','#a1dfbf','#ccdfad'][i%3],14)
    }
    const colors=[['#34776c','#80cc90','#99d895'],['#d27888','#faaabb','#ffcad3'],['#549278','#98d19b','#d5db86']];
    for(let i=0;i<13;i++){
      const x=-9.3+i*.82+r()*.3+(i===10?.19:0),z=-2.65-r()*.33,s=.55+r()*.4;
      // Tuck the trunk well inside the leaves even when seen from the side.
      const y=.85+s*.916,[base,mid,tip]=colors[i%3];
      g.cap([x,.615,z],[x,y-.037,z],.044,.026,'#9b6845',{seg:8,outside:true});
      const q=i%2?1:-1;
      crown([x,y+.02*s,z],[.277*s,.407*s,.237*s],base,tip,12);
      crown([x+q*.164*s,y-.065*s,z+.047*s],[.188*s,.244*s,.152*s],base,mid,9);
      crown([x-q*.148*s,y-.115*s,z+.05*s],[.202*s,.223*s,.169*s],base,mid,9);
      if(i%3===1){
        for(const [dx,dy] of [[-.104,.13],[.054,.216],[.183,-.05],[-.188,-.11]]){
          g.ball([x+q*dx*s,y+dy*s,z+.221*s],[.043*s,.044*s,.038*s],'#ffeddb',{seg:7,outside:true})
        }
      }
    }
    N.push({m:G.mesh(g),w:M.id(),cast:0})
  }

  yield 'room';
  /* ───── 臥室 ───── */
  const A = ZONES.bed.x;
  yield 'room';
  const cushion = yield* (function*(){
    const pf = []; for (let i = 0; i < 13; i++) { const a = (i + .5) / 13 * TAU, fr = Math.cos(a), r = lerp(.255, .175, smooth(.35, .95, fr)); pf.push([Math.sin(a) * .93, r * .86, Math.cos(a) * .80, r]); }
    return yield* meshPasses((x, y, z) => { let d = 9; for (const p of pf) d = D.smin(d, D.sph(x - p[0], y - p[1], z - p[2], p[3]), .09); return Math.max(d, -y); }, [-1.28, -.03, -1.14], [1.28, .56, 1.08], .052, 1);
  })();
  stat(A, g => { /* 狗窩 */
    g.section('bed');
    g.group([.30, 0, -.80], [0, 0, 0], q => { q.add(cushion, [0, 0, 0], '#f6c3a4', { sheen: 1 }); q.lathe([0, 0, 0], [[0, .02], [.74, .02], [.80, .10], [.74, .165], [.4, .180], [0, .175]], '#fff4e4', { seg: 40, sheen: 1, scale: [1.1, 1, .94] }); });
  });
  yield 'room';
  stat(A, g => { /* 衣櫃本體 */
    g.section('dress');
    g.group([-2.85, 0, -1.62], [0, 0, 0], q => { const c = '#f7ead9'; q.box([0, 1.26, -.36], [1.56, 2.40, .08], .03, c); for (const s of [-1, 1]) q.box([s * .75, 1.26, 0], [.09, 2.40, .84], .035, c); q.box([0, 2.45, 0], [1.66, .11, .92], .045, '#e9cfae'); q.box([0, .10, 0], [1.60, .16, .86], .04, '#e9cfae'); q.box([0, 1.26, -.30], [1.44, 2.3, .03], .01, '#d9bfa2', { sheen: .1 }); q.cap([-.70, 2.05, -.02], [.70, 2.05, -.02], .020, .020, '#c99a6b'); ['#f29a86', '#8fb8e6', '#f6d68a', '#aecbb0', '#d9a7c7', '#f3e2c8'].forEach((k, i) => { const x = -.52 + i * .208; q.tube([[x, 2.05, -.02], [x, 1.98, -.02]], .008, '#9b7a57'); q.sdf((a, b, d) => D.smin(D.box(a, b + .28, d, .045, .30, .20 + .05 * clamp(-b * 1.4), .04), D.cap(a, b, d, [0, .0, -.15], [0, .0, .15], .045, .045), .05), [-.12, -.68, -.36], [.12, .10, .36], .045, k, { at: [x, 1.92, -.02], sheen: .9 }); }); q.box([.28, 2.62, .02], [.62, .22, .5], .06, '#f2b0a0'); q.box([.28, 2.74, .02], [.66, .07, .54], .03, '#fbd2c4'); });
  });
  yield 'room';
  stat(A, g => { /* 鏡子架 */
    g.section('mirror');
    g.group([-1.42, 0, -1.56], [0, 10, 0], q => { q.group([0, 1.06, 0], [-5, 0, 0], u => u.add(Part.torus(.5, .052, 0, TAU, 56, 12), [0, 0, 0], '#e8bf8f', { rot: [90, 0, 0], sheen: .4, scale: [.96, 1, 1.86] })); for (const s of [-1, 1]) { q.cap([s * .30, .04, .20], [s * .42, .74, -.02], .038, .032, '#d9a978'); q.cap([s * .30, .04, -.24], [s * .42, .74, -.04], .034, .03, '#d9a978'); } });
  });
  yield 'room';
  stat(A, g => { /* 牆上層架、相框、月亮燈座 */
    g.box([-.2, 2.98, bz + .14], [1.5, .06, .28], .025, '#e2b98c'); g.box([-.62, 3.10, bz + .13], [.10, .20, .16], .02, '#8fb8e6'); g.box([-.49, 3.12, bz + .13], [.09, .24, .16], .02, '#f29a86'); g.box([-.38, 3.09, bz + .13], [.08, .18, .16], .02, '#f6d68a'); g.lathe([.15, 3.01, bz + .14], [[0, 0], [.07, 0], [.09, .10], [.075, .11], [0, .10]], '#fffaf2'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.ball([.15 + Math.sin(a) * .06, 3.17 + (i % 2) * .05, bz + .14 + Math.cos(a) * .05], [.05, .07, .05], '#9ccfa4', { seg: 10 }); }
    g.box([1.62, .17, -1.62], [.52, .34, .46], .06, '#f7ead9'); g.box([1.62, .355, -1.62], [.58, .05, .52], .025, '#e2b98c');
  });
  yield 'room';
  part('dressL', [A - 2.85 - .76, 1.27, -1.62 + .44], 0, g => { g.box([.375, 0, 0], [.74, 2.16, .055], .03, '#fdf5ea', { sheen: .3 }); g.box([.375, .50, .022], [.52, .82, .03], .03, '#f5e4cf'); g.box([.375, -.52, .022], [.52, .82, .03], .03, '#f5e4cf'); g.ball([.66, .0, .055], .034, '#e2b765', { gloss: .5, seg: 14 }); });
  yield 'room';
  part('dressR', [A - 2.85 + .76, 1.27, -1.62 + .44], 0, g => { g.box([-.375, 0, 0], [.74, 2.16, .055], .03, '#fdf5ea', { sheen: .3 }); g.box([-.375, .50, .022], [.52, .82, .03], .03, '#f5e4cf'); g.box([-.375, -.52, .022], [.52, .82, .03], .03, '#f5e4cf'); g.ball([-.66, .0, .055], .034, '#e2b765', { gloss: .5, seg: 14 }); });
  { const g = new Geo(), n = 40, p = [0, 0, 0], nn = [0, 0, 1], uv = [.5, .5], idx = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; p.push(Math.sin(a) * .475, Math.cos(a) * .925, 0); nn.push(0, 0, 1); uv.push(.5 + .5 * Math.sin(a), .5 + .5 * Math.cos(a)); if (i < n) idx.push(0, i + 2, i + 1); } g.add({ p, n: nn, i: idx, uv }, [0, 0, 0], '#ffffff', { sheen: 0 }); const q = Q.mul(Q.y(10 * DEG), Q.x(-5 * DEG)); HOME.mirror = { m: G.mesh(g), w: M.trs([A - 1.42, 1.06, -1.55], q), mir: 1, cast: 0, bump: 0, c: [A - 1.42, 1.06, -1.55], nrm: Q.rot(q, [0, 0, 1]) }; N.push(HOME.mirror); }
  yield 'room';
  part('pillow', [A + .30, .33, -1.32], 0, g => g.sdf((x, y, z) => { const c = Math.max(0, 1 - (x * x / .11 + z * z / .045)); return D.box(x, y, z, .33, .045 + .055 * c, .20, .042) - .012; }, [-.38, -.15, -.26], [.38, .15, .26], .032, '#a9ccef', { sheen: 1 })).r = [24, 0, 0];
  yield 'room';
  part('moon', [A + 1.62, .56, -1.62], 0, g => { g.add(sdfMesh((x, y, z) => Math.max(D.sph(x, y, z, .19), -D.sph(x - .11, y - .05, z - .10, .15)), [-.22, -.22, -.22], [.22, .22, .22], .022, 1), [0, 0, 0], '#fff0c4', { emi: .75 }); }, { cast: 0 });
  /* 小帳篷 */
  { const g = new Geo(), f = (a, t) => { const p = 3.4, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), r = 1 / Math.pow(Math.pow(c, p) + Math.pow(s, p), 1 / p), k = Math.pow(1 - t, .92) * .93 + .045; return [Math.sin(a) * r * k, t * 2.0, Math.cos(a) * r * k * .92]; }, B1 = 14, ST = 15, A1 = 5, op = t => t < .80 ? .60 * (1 - Math.pow(t / .80, 1.4)) : 0;
    for (let q = 0; q < ST; q++) { const p = [], n = [], idx = []; for (let j = 0; j <= B1; j++) for (let i = 0; i <= A1; i++) { const t = j / B1, o = op(t), a = lerp(o, TAU - o, (q + i / A1) / ST), e = .01, t0 = Math.min(t, .97), P0 = f(a, t), P1 = f(a, t0), Pa = f(a + e, t0), Pt = f(a, t0 + e); p.push(...P0); let m = V.norm(V.cross(V.sub(Pa, P1), V.sub(Pt, P1))); if (V.dot(m, [P0[0], .05, P0[2]]) < 0) m = V.mul(m, -1); n.push(...m); } for (let j = 0; j < B1; j++) for (let i = 0; i < A1; i++) { const a = j * (A1 + 1) + i; idx.push(a, a + 1, a + A1 + 2, a, a + A1 + 2, a + A1 + 1); } g.add({ p, n, i: idx }, [0, 0, 0], q % 2 ? '#fdf3e2' : '#f7cf8c', { sheen: .8 }); }
    g.ball([0, 1.99, 0], [.075, .05, .07], '#f29a86', { seg: 14 }); N.push({ piece:'tent', m: G.mesh(g), w: M.trs([A + 2.55, 0, -1.02], Q.id()), two: 1 }); }
  yield 'room';
  stat(A + 2.55, g => { g.section("tent");for (const [x, z] of [[.70, .62], [-.70, .62], [.70, -.62], [-.70, -.62]]) g.cap([x * 1.08, 0, -1.02 + z * 1.05], [-x * .13, 2.28, -1.02 - z * .13], .030, .024, '#c99a6b'); g.lathe([0, .0, -1.02], [[0, .035], [.66, .035], [.74, .02], [.74, 0]].reverse(), '#a9ccef', { seg: 32, sheen: 1 }); g.sdf((x, y, z) => D.box(x, y, z, .24, .07, .16, .06), [-.3, -.12, -.22], [.3, .12, .22], .04, '#f29a86', { at: [.28, .11, -1.35], sheen: 1 }); });
  yield 'room';
  stat(A + 2.55, g => { g.section("tent");for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const t = .10 + i * .125, o = .60 * (1 - Math.pow(t / .80, 1.4)) * (k ? 1 : -1), kk = Math.pow(1 - t, .92) * .93 + .045, a = o, r = 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 3.4) + Math.pow(Math.abs(Math.sin(a)), 3.4), 1 / 3.4); g.ball([Math.sin(a) * r * kk * 1.02, t * 2.0, -1.02 + Math.cos(a) * r * kk * .92 + .035], .034, ['#ffe6a3', '#ffc9b0', '#cfe6ff'][i % 3], { emi: .85, seg: 10 }); } }, { cast: 0 });
  furn('bed', '狗窩', A + .30, -.80, { spot: [A + .30, .62, 0], box: [1.05, .35, .95], cy: .3, floor: .165 });
  furn('dress', '衣櫃', A - 2.85, -1.62, { spot: [A - 2.80, -.42, PI], box: [.8, 1.25, .45], cy: 1.25 });
  furn('mirror', '鏡子', A - 1.42, -1.56, { spot: [A - 1.30, -.50, PI + .1], box: [.5, 1.0, .25], cy: 1.05 });
  furn('tent', '小帳篷', A + 2.55, -1.02, { spot: [A + 2.55, .55, PI], box: [.85, 1.0, .8], cy: 1.0, floor: .035 });

  yield 'room';
  /* ───── 客廳 ───── */
  yield 'room';
  stat(0, g => { /* 窗邊臥榻 */
    g.section('window');
    g.box([-1.0, .20, -1.74], [2.12, .40, .66], .05, '#fffaf2'); for (const x of [-1.5, -.5]) g.box([x, .20, -1.405], [.86, .26, .02], .02, '#f3e4cf'); g.box([-1.0, .455, -1.74], [2.02, .13, .60], .06, '#a7c4bd', { sheen: 1 }); g.sdf((x, y, z) => { const c = Math.max(0, 1 - (x * x / .07 + y * y / .05)); return D.box(x, y, z, .22, .20, .035 + .055 * c, .035); }, [-.27, -.25, -.13], [.27, .25, .13], .035, '#f6d68a', { at: [-1.78, .72, -1.90], rot: [-14, 14, 0], sheen: 1 });
    for(const x of [-1.5,-.5]){
      g.ball([x,.204,-1.386],[.076,.047,.022],'#d4ab80',{seg:10});
      g.ball([x,.215,-1.365],[.055,.042,.036],'#ebc08f',{seg:10,gloss:.18})
    }
  });
  yield 'room';
  stat(0, g => { /* 電視櫃與電視 */
    g.section('tv');
    g.group([-3.0, 0, -1.28], [0, 34, 0], q => { q.box([0, .27, 0], [1.34, .42, .52], .05, '#c99a6b', { sheen: .3 }); for (const s of [-1, 1]) { q.box([s * .33, .27, .262], [.58, .30, .015], .012, '#dcb088'); q.ball([s * .08, .27, .28], .024, '#e2b765', { seg: 10, gloss: .4 }); for (const z of [-.18, .18]) q.cap([s * .55, 0, z], [s * .52, .08, z], .028, .034, '#a97b52'); } q.box([0, .92, -.02], [1.22, .86, .44], .13, '#f29a86', { sheen: .4, seg: 4 }); q.box([-.11, .93, .205], [.90, .68, .04], .06, '#fbe9d8'); for (const y of [1.10, .94]) q.cyl([.49, y, .19], .050, .046, .05, .012, '#fbe9d8', { rot: [90, 0, 0], seg: 18 }); for (let i = 0; i < 3; i++) q.box([.49, .80 - i * .035, .20], [.12, .013, .01], .004, '#d17b68'); for (const s of [-1, 1]) { q.cap([s * .03, 1.34, -.02], [s * .27, 1.72, -.06], .010, .008, '#8c96a5', { gloss: .4 }); q.ball([s * .27, 1.72, -.06], .022, '#f6d68a', { seg: 10 }); } });
  });
  yield 'room';
  stat(0, g => { /* 花盆架與盆 */
    g.section('pot');
    g.lathe([.42, 0, -1.42], [[0, 0], [.20, 0], [.225, .02], [.285, .36], [.30, .40], [.285, .425], [.262, .41], [.255, .37], [0, .37]], '#fffaf2', { gloss: .25 }); g.lathe([.42, .355, -1.42], [[0, .02], [.24, .015], [.255, 0]].reverse(), '#8a6a4f'); for (const s of [-1, 1]) g.ball([.42 + s * .075, .235, -1.157], [.016, .022, .01], '#303c50', { seg: 8 }); g.tube([[.392, .185, -1.150], [.42, .172, -1.146], [.448, .185, -1.150]], .0065, '#303c50', { seg: 6 });
  });
  yield 'room';
  stat(0, g => { /* 沙發 */
    g.section('sofa');
    g.group([1.86, 0, -1.34], [0, 0, 0], q => { const c = '#f3bda4', d = '#f8cdb8'; q.box([0, .27, 0], [2.0, .34, .92], .10, c, { sheen: 1 }); q.box([0, .72, -.36], [2.04, .92, .30], .14, c, { sheen: 1, seg: 4 }); for (const s of [-1, 1]) { q.box([s * .98, .44, .02], [.28, .66, .98], .13, c, { sheen: 1, seg: 4 }); q.box([s * .425, .485, .07], [.83, .19, .80], .085, d, { sheen: 1, seg: 4 }); q.box([s * .425, .84, -.19], [.80, .52, .18], .085, d, { sheen: 1, seg: 4, rot: [-9, 0, 0] }); for (const z of [-.32, .34]) q.cap([s * .84, 0, z], [s * .84, .11, z], .036, .044, '#a97b52'); } q.sdf((x, y, z) => { const e = Math.max(0, 1 - (x * x / .07 + y * y / .06)); return D.box(x, y, z, .22, .22, .035 + .055 * e, .035); }, [-.27, -.27, -.13], [.27, .27, .13], .035, '#8fb8e6', { at: [.64, .78, .06], rot: [-16, -14, 6], sheen: 1 }); });
    // Seat piping, upholstery buttons and a daisy applique on the throw.
    // Keep them part of the sofa for the colour editor, album and room.
    for(const x of [1.435,2.285]){
      for(const d of [-.145,.145]){
        g.ball([x+d,.87,-1.423],[.035,.035,.018],'#da9784',{seg:10});
        g.ball([x+d,.875,-1.409],[.026,.026,.016],'#ffe0c5',{seg:8})
      }
      g.cap([x-.337,.506,-.873],[x+.337,.506,-.873],.010,.010,'#ffe6cc',{seg:8})
    }
    g.group([2.50,.78,-1.28],[-16,-14,6],q=>{
      for(let k=0;k<6;k++){
        const a=k*TAU/6;
        q.ball([Math.sin(a)*.054,Math.cos(a)*.054,.088],[.029,.053,.009],'#fff9e9',{seg:10,rot:[0,0,-k*60]})
      }
      q.ball([0,0,.095],[.037,.037,.012],'#ffd07d',{seg:10})
    })
  });
  yield 'room';
  stat(0, g => { /* 玩具箱本體 */
    g.section('toys');
    g.group([3.26, 0, -1.40], [0, -10, 0], q => { const c = '#9dc7d8'; q.box([0, .05, 0], [.86, .07, .56], .025, c); q.box([0, .27, .265], [.86, .46, .055], .025, c); q.box([0, .27, -.265], [.86, .46, .055], .025, c); for (const s of [-1, 1]) q.box([s * .415, .27, 0], [.055, .46, .56], .025, c); for (let i = 0; i < 5; i++) q.ball([-.28 + i * .14, .27 + (i % 2) * .05, .296], [.045, .045, .012], ['#f6d68a', '#fffaf2', '#f29a86', '#fffaf2', '#f6d68a'][i], { seg: 14 }); q.ball([-.20, .42, .02], .15, '#f6d68a', { seg: 18, sheen: .6 }); q.box([.13, .40, -.04], [.22, .22, .22], .04, '#f29a86', { rot: [10, 25, 14] }); q.box([.27, .42, .12], [.15, .15, .15], .03, '#aecbb0', { rot: [0, 40, 20] }); });
  });
  yield 'room';
  stat(0, g => { /* 地毯 */
    g.section('rug');
    g.add(Part.lathe([[1,0],[1,.006],[.996,.012],[.964,.014],[0,.014]],64),[.05,0,.60],'#ffffff',{sheen:1,scale:[1.62,1,1]});
  });
  yield 'room';
  stat(0, g => { /* 落地燈、掛畫、三角旗 */
    g.lathe([2.98, 0, -1.72], [[0, 0], [.17, 0], [.18, .02], [.15, .04], [.022, .06], [.018, 1.95], [0, 1.96]], '#e8c08e', { seg: 24 });
    g.box([1.55, 2.32, bz + .03], [.74, .90, .05], .025, '#dcb088'); g.box([2.42, 2.46, bz + .03], [.52, .62, .05], .025, '#fffaf2'); g.tube([[-3.6, 3.12, bz + .06], [-2.3, 2.94, bz + .08], [-1.0, 3.10, bz + .06], [.4, 2.94, bz + .08], [1.8, 3.12, bz + .06], [3.4, 2.98, bz + .06]], .008, '#c99a6b', { seg: 6 }); for (let i = 0; i < 17; i++) { const x = -3.45 + i * .42, y = 3.03 + .085 * Math.cos((x + 3.6) / 1.35 * PI); g.add({ p: [-.12, 0, 0, 0, -.25, .012, .12, 0, 0, 0, 0, .02], n: [-.2, 0, .98, 0, -.1, .99, .2, 0, .98, 0, .1, .99], i: [0, 1, 3, 3, 1, 2] }, [x, y, bz + .075], ['#f29a86', '#f6d68a', '#8fb8e6', '#aecbb0'][i % 4], { sheen: .8 }); }
  });
  /* 掛畫內容 */
  { const t = texMesh(.62, .78, paint(496, 624, (x, w, h) => { x.fillStyle = '#e8f1fb'; x.fillRect(0, 0, w, h); x.fillStyle = '#f6d68a'; x.beginPath(); x.arc(370, 130, 58, 0, TAU); x.fill(); x.fillStyle = '#bfe0b4'; x.beginPath(); x.ellipse(160, 620, 330, 220, 0, 0, TAU); x.fill(); x.fillStyle = '#a5d1a0'; x.beginPath(); x.ellipse(440, 640, 260, 190, 0, 0, TAU); x.fill(); x.fillStyle = '#6fb1dd'; for (const [a, b, r] of [[248, 330, 62], [170, 250, 30], [222, 214, 32], [282, 216, 32], [330, 256, 30]]) { x.beginPath(); x.ellipse(a, b, r, r * .86, 0, 0, TAU); x.fill(); } })); N.push(Object.assign(t, { w: M.trs([1.55, 2.32, bz + .057], Q.id()), cast: 0 })); const u = texMesh(.42, .52, paint(420, 520, (x, w, h) => { x.fillStyle = '#fdeee4'; x.fillRect(0, 0, w, h); x.fillStyle = '#303c50'; x.font = '800 92px "Chiron GoRound TC","PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif'; x.fillText('bluu.', w / 2, h / 2); })); N.push(Object.assign(u, { w: M.trs([2.42, 2.46, bz + .057], Q.id()), cast: 0 })); }
  yield 'room';
  part('shade', [2.98, 1.98, -1.72], 0, g => g.lathe([0, 0, 0], [[.30, -.20], [.19, .18], [.18, .185], [.285, -.20]], '#fff0cf', { seg: 32, emi: .6 }), { cast: 0, two: 1 });
  yield 'room';
  part('lid', [3.26 - Math.sin(-10 * DEG) * -.27, .505, -1.40 - .27 * Math.cos(-10 * DEG)], -10, g => { g.box([0, .035, .29], [.90, .07, .62], .03, '#b7dbe8'); g.box([0, .03, .61], [.16, .05, .03], .012, '#e2b765', { gloss: .3 }); });
  yield 'room';
  part('flower', [.42, .37, -1.42], 0, g => { const w = P => clamp(P[1] * .55); g.tube([[0, 0, 0], [.03, .2, .02], [-.01, .42, .03], [.02, .60, .04]], .020, '#7fb98a', { wind: w }); for (const [a, y, s] of [[.8, .14, 1], [3.6, .20, .9], [5.2, .10, .85], [2.2, .28, .7]]) g.add(Part.ball(.055 * s, .018, .15 * s, 14), [Math.sin(a) * .13 * s, y + .05, Math.cos(a) * .13 * s], '#8fc79a', { q: Q.mul(Q.y(a), Q.x(-.55)), wind: w }); g.group([.02, .64, .07], [38, 0, 0], q => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; q.add(Part.ball(.058, .022, .092, 14), [Math.sin(a) * .115, 0, Math.cos(a) * .115], '#fff3df', { q: Q.y(a), wind: .33, sheen: .8 }); } q.ball([0, .012, 0], [.070, .042, .070], '#f6b94c', { wind: .33, seg: 16 }); }); });
  { const cv = HOME.tvCv = document.createElement('canvas'); cv.width = 320; cv.height = 240; const g = new Geo(); g.add(Part.card(.80, .585, 12, 8, (x, y) => .035 * (1 - (x * x) / .16 - (y * y) / .0856)), [0, 0, 0], '#ffffff', { emi: .55, sheen: 0, gloss: .4 }); const q = Q.y(34 * DEG), c = V.add([-3.0, .93, -1.28], Q.rot(q, [-.11, 0, .215])); HOME.tv = { m: G.mesh(g), w: M.trs(c, q), tex: G.canvasTex(cv), cast: 0, bump: 0 }; HOME.tv.piece='tv'; N.push(HOME.tv); }
  furn('tv', '電視', -3.0, -1.28, { spot: [-1.42, -.12, -2.20], box: [.7, .9, .45], cy: .9 });
  furn('window', '窗戶', -1.0, -1.74, { spot: [-1.0, -.62, PI], box: [1.05, 1.35, .4], cy: 1.5, floor: .515 });
  furn('pot', '花盆', .42, -1.42, { spot: [.34, -.52, PI], box: [.32, .58, .3], cy: .58 });
  furn('sofa', '沙發', 1.86, -1.34, { spot: [1.86, -.28, 0], box: [1.1, .6, .5], cy: .6, floor: .555 });
  furn('toys', '玩具箱', 3.26, -1.40, { spot: [3.05, -.42, PI], box: [.45, .35, .35], cy: .35 });
  furn('rug', '地毯', .05, .60, { spot: [.05, .60, 0], box: [1.5, .05, .9], cy: .03, flat: 1 });

  yield 'room';
  /* ───── 書房 ───── */
  const Cx = ZONES.study.x;
  yield 'room';
  stat(Cx, g => { /* 唱片機 */
    g.section('record');
    g.group([-2.72, 0, -1.56], [0, 0, 0], q => { q.box([0, .32, 0], [1.02, .50, .62], .05, '#c99a6b', { sheen: .3 }); for (const s of [-1, 1]) { q.box([s * .245, .32, .312], [.45, .38, .015], .012, '#dcb088'); for (const z of [-.22, .22]) q.cap([s * .42, 0, z], [s * .40, .09, z], .028, .034, '#a97b52'); } q.box([0, .645, .02], [.76, .15, .52], .05, '#f6d9a8', { sheen: .4 }); q.cyl([-.10, .72, .03], .222, .222, .018, .008, '#8f98a8', { seg: 36 }); });
  });
  yield 'room';
  stat(Cx, g => { /* 書桌：桌子在前、布嚕坐在後面，看得到臉 */
    g.section('desk');
    g.group([-.90, 0, -.92], [0, 0, 0], q => { q.box([0, .60, 0], [1.72, .075, .74], .03, '#e2b98c', { sheen: .3 }); q.box([0, .49, .30], [1.60, .16, .04], .015, '#eccaa3'); for (const x of [-.78, .78]) for (const z of [-.29, .29]) q.cap([x, .02, z], [x * .985, .58, z * .97], .032, .040, '#d3a475'); q.box([-.60, .665, -.10], [.34, .055, .25], .015, '#8fb8e6'); q.box([-.58, .715, -.10], [.31, .05, .23], .015, '#f29a86', { rot: [0, 8, 0] }); q.box([-.61, .762, -.09], [.28, .045, .21], .015, '#f6d68a', { rot: [0, -6, 0] }); q.lathe([.40, .638, .16], [[0, 0], [.055, 0], [.062, .02], [.066, .14], [.056, .145], [.05, .03], [0, .03]], '#fffaf2'); for (const [a, c] of [[-.25, '#ffd469'], [.15, '#ff9aa8'], [.5, '#8fc7a8']]) q.cap([.40, .68, .16], [.40 + a * .16, .87, .15], .0105, .0105, c); q.lathe([.66, .638, -.10], [[0, 0], [.105, 0], [.11, .02], [.09, .035], [.016, .045], [0, .05]], '#a9ccef'); q.tube([[.66, .66, -.10], [.70, .86, -.12], [.64, 1.04, -.08]], .014, '#a9ccef'); });
  });
  yield 'room';
  stat(Cx, g => { /* 旅行箱本體 */
    g.section('case');
    g.group([.86, 0, -1.52], [0, 6, 0], q => { const c = '#c8875a'; q.box([0, .10, 0], [.98, .19, .66], .055, c, { sheen: .3 }); q.box([0, .175, 0], [.88, .06, .56], .03, '#fbe7cf'); for (const s of [-.27, .27]) q.box([s, .10, .335], [.09, .20, .02], .008, '#8c5a39'); for (const x of [-.44, .44]) for (const z of [-.28, .28]) q.ball([x, .10, z], [.075, .105, .075], '#8c5a39', { seg: 14 }); q.sdf((x, y, z) => D.smin(D.cap(x, y, z, [0, -.02, 0], [0, .05, 0], .055, .075), D.cap(x, y, z, [0, .05, 0], [0, .13, 0], .072, .01), .03), [-.12, -.12, -.12], [.12, .18, .12], .025, '#f6b8c0', { at: [-.26, .27, .04] }); q.box([.04, .235, .04], [.22, .06, .26], .02, '#8fb8e6', { rot: [0, 18, 0] }); q.add(Part.torus(.07, .022, 0, TAU, 20, 8), [.30, .235, .02], '#f6d68a'); q.ball([.30, .25, -.16], [.06, .045, .06], '#aecbb0', { seg: 12 }); });
  });
  yield 'room';
  stat(Cx, g => { /* 圓地毯與矮書櫃 */
    g.lathe([.35, 0, .75], [[0, .022], [.80, .022], [.86, .012], [.86, 0]].reverse(), '#9cc3b4', { seg: 48, sheen: 1, scale: [1.35, 1, .9] }); g.lathe([.35, .004, .75], [[0, .022], [.66, .022]].reverse(), '#e6f0e6', { seg: 48, sheen: 1, scale: [1.35, 1, .9] });
  });
  yield 'room';
  stat(Cx, g => {
    g.section('files');
    g.group([1.98, 0, -1.72], [0, 0, 0], q => { q.box([0, .52, -.02], [.92, 1.02, .40], .04, '#e2b98c'); for (const y of [.30, .76]) q.box([0, y, .17], [.80, .36, .06], .02, '#c89a6c', { sheen: .1 }); const c = ['#f29a86', '#8fb8e6', '#f6d68a', '#aecbb0', '#d9a7c7', '#fffaf2', '#7f9cc9']; for (let k = 0; k < 2; k++) for (let i = 0; i < 7; i++) { const h = .24 + ((i * 5 + k * 3) % 4) * .022; q.box([-.33 + i * .108, .135 + k * .46 + h / 2, .19], [.085, h, .05], .014, c[(i + k * 3) % 7]); } q.lathe([-.22, 1.03, 0], [[0, 0], [.09, 0], [.115, .13], [.10, .135], [0, .12]], '#f29a86', { seg: 20 }); for (let i = 0; i < 8; i++) { const a = i * 2.4; q.ball([-.22 + Math.sin(a) * .09, 1.22 + (i % 3) * .06, Math.cos(a) * .07], [.055, .042, .055], '#8fc79a', { seg: 10 }); } q.box([.22, 1.13, -.02], [.24, .20, .04], .015, '#fffaf2'); q.ball([.22, 1.13, .006], [.055, .05, .012], '#6fb1dd', { seg: 14 }); });
  });
  yield 'room';
  stat(Cx, g => { /* 門框、踏墊、掛勾 */
    for (const s of [-1, 1]) g.box([3.05 + s * .62, 1.14, bz + .02], [.13, 2.30, .34], .05, '#fffaf2'); g.box([3.05, 2.33, bz + .02], [1.40, .15, .36], .06, '#fffaf2'); g.box([3.05, .016, -1.30], [1.02, .03, .62], .013, '#d9a978', { sheen: 1 }); g.box([3.05, .030, -1.30], [.86, .006, .46], .003, '#ecc69b', { sheen: 1 });
    /* 層架與掛鐘 */
    g.box([-1.45, 2.18, bz + .15], [1.35, .06, .28], .025, '#e2b98c'); [['#f29a86', .25], ['#8fb8e6', .30], ['#f6d68a', .22], ['#aecbb0', .28], ['#d9a7c7', .24]].forEach(([c, h], i) => g.box([-1.98 + i * .105, 2.21 + h / 2, bz + .14], [.085, h, .18], .015, c)); g.lathe([-1.12, 2.21, bz + .15], [[0, 0], [.08, 0], [.10, .12], [.085, .125], [0, .11]], '#fffaf2'); for (let i = 0; i < 9; i++) { const a = i * 2.4; g.ball([-1.12 + Math.sin(a) * .09, 2.38 + (i % 3) * .05 - .02, bz + .16 + Math.cos(a) * .06], [.05, .035, .05], '#8fc79a', { seg: 10 }); }
    g.cyl([.62, 2.42, bz + .01], .30, .30, .07, .03, '#fffaf2', { rot: [90, 0, 0], seg: 40 }); g.add(Part.torus(.30, .035, 0, TAU, 44, 10), [.62, 2.42, bz + .055], '#8fb8e6', { rot: [90, 0, 0] }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.ball([.62 + Math.sin(a) * .225, 2.42 + Math.cos(a) * .225, bz + .083], i % 3 ? .010 : .018, '#303c50', { seg: 8 }); } g.ball([.62, 2.42, bz + .09], .022, '#e2675f', { seg: 10 });
  });
  yield 'room';
  stat(Cx, g => { g.add(loft([[-2.42, .70, -1.70], [-2.40, .95, -1.73], [-2.37, 1.12, -1.68], [-2.39, 1.27, -1.52], [-2.45, 1.38, -1.28]], t => { const r = .026 + .33 * Math.pow(t, 2.4); return [r, r]; }, 30, 32, () => [1, 0, 0]), [0, 0, 0], '#f2a48f', { sheen: .7, gloss: .15 }); }, { two: 1 });
  yield 'room';
  part('disc', [Cx - 2.82, .742, -1.53], 0, g => { g.cyl([0, 0, 0], .205, .205, .014, .005, '#2f3644', { seg: 40, gloss: .45 }); for (const r of [.10, .13, .16, .185]) g.add(Part.torus(r, .0022, 0, TAU, 40, 5), [0, .014, 0], '#4b5567', { gloss: .6 }); g.cyl([0, .006, 0], .068, .068, .011, .003, '#f29a86', { seg: 24 }); g.box([.035, .0175, 0], [.045, .002, .012], .001, '#fffaf2'); g.cyl([0, .01, 0], .009, .009, .03, .003, '#e2b765', { seg: 10 }); });
  yield 'room';
  part('tone', [Cx - 2.47, .76, -1.70], 0, g => { g.cyl([0, -.03, 0], .034, .034, .055, .012, '#e2b765', { gloss: .4, seg: 18 }); g.tube([[0, .02, 0], [-.05, .03, .12], [-.12, .012, .235]], .0105, '#e2b765', { gloss: .4 }); g.box([-.13, .008, .245], [.035, .022, .05], .008, '#303c50'); });
  yield 'room';
  part('dlamp', [Cx - .90 + .64, 1.04, -1.0], 0, g => g.lathe([0, 0, 0], [[.135, -.085], [.06, .055], [.03, .07], [0, .072]], '#ffe9bd', { seg: 28, emi: .65 }), { cast: 0, two: 1 }).r = [16, 0, 12];
  yield 'room';
  part('seat', [Cx - .90, 0, -1.55], 0, g => { g.cyl([0, .30, 0], .33, .33, .11, .05, '#f29a86', { sheen: 1, seg: 36 }); for (const [x, z] of [[.2, .2], [-.2, .2], [.2, -.2], [-.2, -.2]]) g.cap([x * 1.1, .03, z * 1.1], [x * .9, .32, z * .9], .030, .038, '#d3a475'); });
  yield 'room';
  part('deskbook', [Cx - .92, .655, -.98], 180, g => { for (const s of [-1, 1]) g.group([0, 0, 0], [0, 0, s * 5], q => { q.box([s * .155, .008, 0], [.31, .016, .42], .007, '#5f86c9'); q.box([s * .148, .026, 0], [.285, .028, .385], .012, '#fff8ea'); for (let i = 0; i < 7; i++) q.box([s * .148, .0405, -.135 + i * .042], [.21 - (i % 3) * .03, .002, .0085], .001, '#b9c6d6'); }); });
  yield 'room';
  part('case', [Cx + .86, .20, -1.52 - .33], 6, g => { g.box([0, .055, .33], [.98, .12, .66], .05, '#d4966a', { sheen: .3 }); for (const s of [-.27, .27]) g.box([s, .058, .33], [.09, .13, .68], .02, '#8c5a39'); g.box([0, .07, .665], [.22, .04, .03], .014, '#8c5a39'); g.cyl([.30, .114, .24], .085, .085, .008, .003, '#f6d68a', { seg: 20 }); g.cyl([-.05, .114, .38], .075, .075, .008, .003, '#8fb8e6', { seg: 20 }); g.box([-.36, .117, .28], [.13, .006, .10], .003, '#f6b8c0'); });
  yield 'room';
  part('fdoor', [ZONES.kitchen.x - 3.02 - .50, .80, -1.56 + .37], 0, g => { g.box([.50, 0, .04], [1.0, 1.20, .10], .05, '#c8e8db', { sheen: .4, seg: 4 }); g.box([.90, .20, .115], [.045, .42, .05], .02, '#e8edf0', { gloss: .5 }); g.box([.40, .10, .095], [.24, .17, .012], .005, '#fff3c9'); g.ball([.40, .185, .102], [.03, .03, .014], '#f29a86', { seg: 12 }); });
  yield 'room';
  part('ftop', [ZONES.kitchen.x - 3.02 - .50, 1.68, -1.56 + .37], 0, g => { g.box([.50, 0, .04], [1.0, .50, .10], .05, '#c8e8db', { sheen: .4, seg: 4 }); g.box([.90, -.08, .115], [.045, .24, .05], .02, '#e8edf0', { gloss: .5 }); });
  yield 'room';
  part('door', [Cx + 3.05 - .54, 0, bz + .02], 0, g => { g.box([.54, 1.13, 0], [1.07, 2.24, .08], .035, '#e8927a', { sheen: .4 }); for (const [y, h] of [[.55, .74], [1.0, .0]]) if (h) g.box([.54, y, .035], [.76, h, .03], .04, '#f0a58f'); g.cyl([.54, 1.62, .012], .25, .25, .06, .02, '#fffaf2', { rot: [90, 0, 0], seg: 32 }); g.cyl([.54, 1.62, .03], .20, .20, .05, .01, '#cfe7fa', { rot: [90, 0, 0], seg: 32, gloss: .7, emi: .2 }); g.ball([.94, 1.02, .085], .045, '#e2b765', { gloss: .5, seg: 16 }); });
  yield 'room';
  part('hour', [Cx + .62, 2.42, bz + .088], 0, g => g.box([0, .055, 0], [.020, .13, .008], .004, '#303c50'), { cast: 0 }); part('min', [Cx + .62, 2.42, bz + .096], 0, g => g.box([0, .08, 0], [.013, .19, .008], .004, '#303c50'), { cast: 0 });
  /* 健康小屋：牆面收納與書桌共用房間座標。場景事件不寫入健康紀錄。 */
  yield 'room';
  stat(Cx, g => {
    g.section('medicine');
    g.group([1.87,1.67,-1.93],[0,0,0],q=>{
      q.box([0,0,0],[.80,.77,.28],.065,'#9dc4e5');
      q.box([0,0,.146],[.75,.71,.092],.045,'#fffaf1');
      q.box([0,0,.20],[.097,.36,.036],.018,'#77ac92');
      q.box([0,0,.20],[.36,.097,.036],.018,'#77ac92');
      q.ball([.30,0,.21],.037,'#d49c74',{seg:12});
    });
    g.section('calendar');
    g.group([.52,1.51,-2.016],[0,0,0],q=>{
      q.box([0,0,0],[.74,.68,.08],.037,'#f1a897');
      q.box([0,-.05,.039],[.7,.55,.028],.012,'#fff7e6');
      for(let i=0;i<15;i++)q.box([-.25+i%5*.125,.073-((i/5)|0)*.13,.062],[.067,.061,.018],.009,i===7?'#f59692':i%5===0?'#ffd086':'#accde4');
      for(const x of [-.23,0,.23])q.cap([x,.28,.05],[x,.40,0],.024,.024,'#7499b3');
    });
    // 桌邊的小電腦，避免與桌面書寫道具共用範圍。
    g.section('computer');
    g.group([-.18,1.28,-1.99],[0,0,0],q=>{
      q.box([0,0,0],[.54,.4,.12],.042,'#fff8ea');
      q.box([0,0,.062],[.48,.327,.035],.017,'#6793bf');
      q.ball([0,-.021,.086],[.069,.054,.014],'#fffaf2',{seg:14});
      for(const x of [-.083,0,.083])q.ball([x,.054-Math.abs(x)*.29,.086],[.026,.035,.014],'#fffaf2',{seg:12});
      q.box([0,-.22,0],[.09,.13,.065],.016,'#b9d4ee');
      q.box([0,-.30,0],[.4,.045,.15],.022,'#fff8ea');
    });
  });
  furn('medicine','藥品櫃',Cx+1.87,-1.93,{spot:[Cx+1.62,-.20,PI],box:[.4,.39,.21],cy:1.67});
  furn('calendar','小日曆',Cx+.52,-2.016,{spot:[Cx+.28,-.20,PI],box:[.37,.36,.08],cy:1.51});
  furn('files','文件櫃',Cx+1.98,-1.72,{spot:[Cx+1.91,-.26,PI],box:[.46,.51,.22],cy:.52});
  furn('computer','小電腦',Cx-.18,-1.99,{spot:[Cx-.42,.16,PI],box:[.29,.32,.10],cy:1.25});
  furn('record', '唱片機', Cx - 2.72, -1.56, { spot: [Cx - 2.72, -.52, PI], box: [.55, .75, .4], cy: .75 });
  furn('desk', '書桌', Cx - .90, -.92, { spot: [Cx - 2.05, -.75, .3], box: [.87, .314, .396], cy: .329, floor: .41 });
  furn('case', '旅行箱', Cx + .86, -1.52, { spot: [Cx + .84, -.50, PI], box: [.55, .35, .4], cy: .3 });
  furn('fridge', '冰箱', ZONES.kitchen.x - 3.02, -1.56, { spot: [ZONES.kitchen.x - 2.98, -.42, PI], box: [.55, 1.0, .45], cy: 1.0 });
  furn('mat', '瑜伽墊', ZONES.gym.x, .55, { spot: [ZONES.gym.x, .55, 0], box: [1.2, .05, .5], cy: .03, flat: 1 });
  furn('door', '門口', Cx + 3.05, bz, { spot: [Cx + 3.05, -.95, PI], box: [.62, 1.15, .3], cy: 1.1 });
  // Tapping these pieces opens the same tools as the list view.
  // Give small objects their own hit volumes, ahead of their backing shelf.
  yield 'room';
  stat(A,g=>{
    g.section('wash');
    g.group([1.22,1.61,-1.96],[0,0,0],q=>{
      q.box([0,0,0],[.83,.87,.21],.064,'#fdf5e9');
      q.box([0,0,.11],[.73,.77,.05],.03,'#8cc4e3');
      q.box([0,-.34,.17],[.84,.07,.22],.03,'#f3c999');
      q.ball([-.23,.05,.15],[.043,.043,.04],'#ffe2a8');
      // Water drop, wave and bubbles on the frosted bathroom door.
      q.ball([.028,.025,.149],[.119,.118,.025],'#ecfbfe',{seg:16});
      q.cap([.028,.063,.15],[.028,.22,.149],.095,.008,'#ecfbfe',{seg:12,scale:[1,1,.23]});
      q.tube([[-.215,-.158,.15],[-.11,-.125,.151],[0,-.16,.151],[.12,-.13,.151],[.22,-.16,.15]],.017,'#e3f6ff',{seg:6});
      for(const [x,y,r] of [[.18,.19,.031],[.228,.10,.046],[-.13,.22,.022]])q.ball([x,y,.15],[r,r,.017],'#eaf8ff',{seg:9})
    });
    g.section('mirror');
    g.group([-1.35,.39,-1.255],[0,10,0],q=>{
      q.box([0,0,0],[.72,.07,.215],.03,'#e8bf8f');
      for(const [x,h,w,tone] of [[-.244,.15,.1,'#f9b7be'],[-.12,.205,.11,'#aee1d6'],[.2,.085,.16,'#faf3d7']]){
        q.cyl([x,.035+h/2,0],w/2,w/2,h,.018,tone,{seg:12});
        q.cyl([x,.054+h,0],w*.41,w*.41,.04,.01,'#fffaf3',{seg:12})
      }
    })
  });
  furn('wash','浴室',A+1.22,-1.82,{box:[.43,.47,.19],cy:1.61});
  yield 'room';
  stat(0,g=>{
    g.section('camera');
    g.group([-1.47,.683,-1.61],[0,12,0],q=>{
      q.box([0,0,0],[.462,.309,.173],.057,'#fff8e8');
      q.box([0,-.012,.05],[.469,.183,.081],.032,'#8dbce3');
      q.box([.059,.161,-.01],[.163,.066,.104],.026,'#f9f2e2');
      q.box([-.137,.159,-.012],[.09,.048,.079],.016,'#f4998a');
      q.box([-.155,.098,.09],[.092,.054,.015],.008,'#ffdf88');
      for(const [z,r,c] of [[.102,.117,'#fcfbf3'],[.129,.096,'#47749a'],[.147,.07,'#283e58']])q.cyl([.044,-.008,z],r,r,.037,.009,c,{seg:20,rot:[90,0,0]});
      q.ball([.063,.021,.168],[.021,.019,.013],'#f4fcff',{seg:10})
    })
  });
  furn('camera','小相機',-1.47,-1.47,{box:[.29,.22,.17],cy:.70});
  yield 'room';
  stat(Cx,g=>{
    g.section('diary');
    g.group([-1.503,.811,-1.015],[0,-10,0],q=>{
      q.box([0,0,0],[.335,.055,.236],.016,'#81aedb');
      q.box([0,0,.011],[.308,.029,.229],.01,'#fff8e9');
      q.box([.09,.028,.019],[.027,.009,.26],.002,'#f5a890');
      q.box([-.042,.028,.01],[.105,.008,.067],.003,'#fffaf0')
    });
    g.section('shelf');
    g.group([-2.853,2.011,-1.884],[0,0,0],q=>{
      q.box([0,0,0],[.89,.737,.31],.06,'#ecc498');
      q.box([0,0,.157],[.79,.641,.032],.018,'#afcdea');
      q.box([0,-.27,.224],[.81,.049,.19],.017,'#fff5e3');
      for(let i=-1;i<2;i++){
        const c=['#978acb','#e59377','#75b6a1'][i+1];
        q.box([i*.209,-.108,.222],[.169,.275,.089],.021,c);
        q.box([i*.209,-.041,.27],[.114,.05,.011],.005,'#fff9e9')
      }
      q.ball([0,.16,.18],[.092,.064,.022],'#fff8e8',{seg:13});
      for(const x of [-1,0,1])q.ball([x*.088,.256-Math.abs(x)*.038,.18],[.035,.04,.018],'#fff8e8',{seg:10})
    })
  });
  furn('shelf','收藏櫃',Cx-2.853,-1.699,{box:[.45,.392,.198],cy:2.011});
  furn('diary','日記本',Cx-1.503,-1.012,{box:[.253,.135,.24],cy:.81});

  yield* buildHome2({ N, F, X, stat, part, furn, wall, panels, planks, frame, curtain, bz, WH });
  HOME.lampDefs = [{ p: [2.98, 1.82, -1.45], r: 5.2, c: [1.9, 1.25, .66], k: 'shade' }, { p: [A + 1.62, .75, -1.3], r: 4.4, c: [1.3, 1.02, .66], k: 'moon' }, { p: [Cx - .30, 1.02, -.80], r: 3.8, c: [1.7, 1.18, .66], k: 'dlamp' }, { p: [ZONES.kitchen.x + .2, 2.05, .35], r: 5.4, c: [1.75, 1.22, .70], k: 'klamp' }, { p: [ZONES.gym.x + 2.9, 1.7, -1.2], r: 5.6, c: [1.5, 1.12, .80], k: 'gym' }];
}

/* 更新會動的零件矩陣 */
function poseParts() { for (const k in HOME.parts) { const n = HOME.parts[k]; M.trs(n.at, Q.mul(Q.y(n.yaw), Q.ypr(n.r[1] * DEG, n.r[0] * DEG, n.r[2] * DEG)), n.s, n.w); } }

/* 窗外天空：依時間與天氣重畫 */
function paintSky(e) {
  // The sky is shared by every window. Fixed seed, even during a fade, so
  // the stars stay in place as the dusk layer dissolves.
  const c=HOME.skyCv,x=c.getContext('2d'),w=c.width,h=c.height,
    css=v=>`rgb(${v.map(k=>Math.round(clamp(k)*255)).join(',')})`,
    g=x.createLinearGradient(0,0,0,h),dark=smooth(.12,.89,e.stars);
  const spark=(px,py,r)=>{
    x.beginPath();
    for(let i=0;i<8;i++){
      const k=i&1?.31*r:r,a=i*TAU/8;
      x.lineTo(px+k*Math.sin(a)*.81,py-k*Math.cos(a))
    }
    x.closePath();x.fill()
  };
  x.save();
  g.addColorStop(0,css(e.skyTop));g.addColorStop(.835,css(e.skyBot));x.fillStyle=g;
  x.fillRect(0,0,w,h);
  if(e.stars>.02){
    const r=seeded(5);
    x.fillStyle='#fffae1';
    for(let i=0;i<130;++i){
      x.globalAlpha=(.33+r()*.67)*e.stars;
      const a=r()*w,b=r()*h*.75,size=.44+r()*1.15;
      if(i%10===0)spark(a,b,size*2.42);
      else{x.beginPath();x.arc(a,b,size,0,TAU);x.fill()}
    }
    x.globalAlpha=e.stars;
    for(const [a,b] of [[766,151],[839,113],[727,84],[192,102],[258,84]])spark(a,b,3.65)
  }
  if(e.orbA>.02)for(const q of [741,210]){
    const y=q>500?127:76;
    x.globalAlpha=e.orbA;
    const light=x.createRadialGradient(q,y,6,q,y,67);
    light.addColorStop(0,'#fff9d991');light.addColorStop(1,'#fff6c400');
    x.fillStyle=light;x.fillRect(q-68,y-68,136,136);
    // Draw a real crescent silhouette with a continuous circular cut, so
    // the gradient, stars and cloud colour remain visible through the gap.
    x.fillStyle=css(e.orbCol);
    const radius=14.4,shift=lerp(28.4,8.7,dark);
    x.save();x.translate(q,y);x.rotate(-.63);x.beginPath();
    if(!dark)x.arc(0,0,radius,0,TAU);
    else{
      const angle=Math.acos(shift/(radius*2));
      x.arc(0,0,radius,angle,TAU-angle);
      x.arc(shift,0,radius,Math.PI+angle,Math.PI-angle,true)
    }
    x.closePath();x.fill();x.restore()
  }
  // Single fill per cloud. Overlapping puffs no longer make bright discs at night.
  for(const [a,b,s] of [[60,80,.8],[235,128,.78],[420,90,1],[610,125,.9],[815,133,.75],[686,113,.59],[960,120,.7],[762,62,.68]]){
    const puff=x.createLinearGradient(0,b-15*s,0,b+12*s);
    puff.addColorStop(0,'#fffef7');puff.addColorStop(1,css(V.lerp(e.skyBot,[1,1,1],.58)));
    x.fillStyle=puff;x.globalAlpha=e.cloud*.905;x.beginPath();
    for(const [u,v,r] of [[-23,4,9],[-11,-4,15],[4,-1,12],[16,3,9],[24,5,6]]){
      x.moveTo(a+(u+r)*s,b+v*s);x.ellipse(a+u*s,b+v*s,r*s,r*s*.78,0,0,TAU)
    }
    x.fill()
  }
  // Two layers of low wooded hills behind the individual 3D trees.
  for(let j=0;j<2;j++){
    const r=seeded(72+j*13);
    x.fillStyle=css(V.lerp(e.skyBot,j?[.34,.61,.65]:[.53,.66,.81],.38));
    x.globalAlpha=(j?.79:.6)*(1.-.51*dark);
    x.beginPath();x.moveTo(-20,h);
    for(let a=-20;a<w+60;a+=51)x.quadraticCurveTo(a+24,124+j*29+r()*34,a+51,162+j*16+r()*27);
    x.lineTo(w+58,h);x.closePath();x.fill()
  }
  x.restore();
  HOME.sky.tex = G.canvasTex(c, HOME.sky.tex); for (const n of HOME.skies || []) n.tex = HOME.sky.tex;
}

/* 布嚕 BLUU · 廚房與運動教室的佈置，以及料理、運動、野餐用的 3D 道具 */
function* buildHome2(E) {
  const { N, F, X, stat, part, furn, wall, panels, frame, curtain, bz, WH } = E, K = ZONES.kitchen.x, Y = ZONES.gym.x;
  const winK = { x0: -2.02, x1: -.58, y0: 1.40, y1: 2.50 }, winG = { x0: 1.15, x1: 2.95, y0: 1.22, y1: 2.62 };
  HOME.wins.push([K + (winK.x0 + winK.x1) / 2, (winK.y0 + winK.y1) / 2, .72, .55], [Y + (winG.x0 + winG.x1) / 2, (winG.y0 + winG.y1) / 2, .90, .70]);
  HOME.sky.w = M.trs([-4.2, 1.95, -3.55], Q.id());
  HOME.skies = [K - 1.3, Y + 2.0].map(x => { const n = { m: HOME.sky.m, w: M.trs([x, 1.95, -3.55], Q.id()), tex: null, cast: 0, bump: 0, glow: 0 }; N.push(n); return n; });
  { const g = new Geo(), r = seeded(19); for (const c of [K - 1.3, Y + 2.0]) { g.box([c, .45, -2.95], [5.0, .5, 1.0], .1, '#b9dca0', { seg: 1 }); for (let i = 0; i < 5; i++) g.ball([c - 2.1 + i * 1.05, .75, -3.15], [.95 + r() * .3, .60 + r() * .45, .30], ['#b4daa2', '#a3cf98', '#c4e2ac'][i % 3], { seg: 18 }); for (let i = 0; i < 5; i++) { const x = c - 2 + i * .95 + r() * .2, z = -2.65 - r() * .3, s = .7 + r() * .4; g.cap([x, .7, z], [x, .85 + s * .6, z], .04, .034, '#b98a63'); g.ball([x, .95 + s * .95, z], [.27 * s + .05, .36 * s + .05, .22 * s], ['#8fc79a', '#f7c0cd', '#a4d49a'][i % 3], { seg: 14, sheen: .8 }); } } N.push({ m: G.mesh(g), w: M.id(), cast: 0 }); }

  yield 'room';
  /* ───── 廚房 ───── */
  yield 'room';
  stat(K, g => { wall(g, -ZW / 2, ZW / 2, '#fbf0da', [winK]); const n = 13, d = 17; for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) g.add(Part.tile(ZW / n - .014, 4.5 / 8 - .014, .012), [-ZW / 2 + (i + .5) * ZW / n, 0, -2.1 + (j + .5) * 4.5 / 8], (i + j) % 2 ? '#fbf3e4' : '#f3d9b6', { sheen: .2, gloss: .22 }); g.box([2.92, .075, bz + .02], [1.74, .15, .075], .025, '#fffaf2', { seg: 2 }); });
  yield 'room';
  stat(0, g => { frame(g, winK, K); frame(g, winG, Y); });
  yield 'room';
  stat(0, g => { curtain(g, winG, Y, '#bfd8ea'); /* 廚房短簾 */ for (const s of [0, 1, 2, 3, 4, 5]) g.sdf((x, y, z) => D.box(x, y - .018 * Math.cos(x * 24), z, .128, .19, .022, .02), [-.17, -.26, -.05], [.17, .24, .05], .035, s % 2 ? '#fff3dc' : '#f4a896', { at: [K - 1.95 + s * .26, 2.44, bz + .16], sheen: 1 }); g.cap([K - 2.16, 2.62, bz + .16], [K - .44, 2.62, bz + .16], .022, .022, '#c99a6b'); }, { two: 1 });
  yield 'room';
  stat(K, g => { /* 櫃體、檯面、磁磚 */
    const c = '#f3c98d', c2 = '#f8dcab', W0 = -2.40, W1 = 1.98; g.box([(W0 + W1) / 2, .39, -1.76], [W1 - W0, .66, .60], .03, c, { seg: 2, sheen: .4 }); g.box([(W0 + W1) / 2, .04, -1.80], [W1 - W0 - .06, .08, .54], .01, '#b98a63', { seg: 1 }); g.box([(W0 + W1) / 2, .765, -1.75], [W1 - W0 + .06, .075, .70], .03, '#fff7ec', { gloss: .18, seg: 3 });
    for (const [x, w] of [[-2.10, .52], [-1.55, .50], [-1.03, .50], [-.45, .56], [1.24, .52], [1.74, .42]]) { g.box([x, .37, -1.452], [w - .05, .52, .03], .03, c2, { seg: 2 }); g.ball([x + (x < -.8 ? .17 : -.17), .54, -1.428], .021, '#e2b765', { seg: 10, gloss: .45 }); }
    for (let i = 0; i < 21; i++) for (let j = 0; j < 3; j++) { const x = W0 + .11 + i * .209; g.box([x, .90 + j * .165, bz + .008], [.194, .150, .03], .014, ['#cfe3ef', '#e2eef5', '#dbe9f1'][(i * 2 + j) % 3], { seg: 1, gloss: .3 }); }
  });
  yield 'room';
  stat(K, g => { /* 水槽 */
    g.section('sink');
    g.box([-1.30, .772, -1.72], [.80, .075, .50], .05, '#dfe8ee', { gloss: .45 }); g.box([-1.30, .806, -1.72], [.66, .03, .37], .04, '#aebfcb', { gloss: .5 }); g.tube([[-1.30, .80, -1.95], [-1.30, 1.10, -1.95], [-1.30, 1.17, -1.86], [-1.30, 1.10, -1.76]], .026, '#cfd9e0', { gloss: .55, sm: 6 }); for (const s of [-1, 1]) g.ball([-1.30 + s * .13, .835, -1.94], [.035, .025, .035], s < 0 ? '#f29a86' : '#8fb8e6', { seg: 12 });
  });
  yield 'room';
  stat(K, g => { /* 爐台與烤箱 */
    g.section('stove');
    g.box([.42, .40, -1.74], [.96, .72, .66], .05, '#ef9a86', { sheen: .4, seg: 4 }); g.box([.42, .775, -1.75], [.98, .05, .68], .025, '#4a5364', { gloss: .35 }); for (const x of [.19, .65]) { g.add(Part.torus(.135, .016, 0, TAU, 30, 8), [x, .806, -1.74], '#2f3644', { gloss: .3 }); g.cyl([x, .797, -1.74], .06, .06, .012, .004, '#e8765f', { seg: 20 }); } g.box([.42, .33, -1.402], [.74, .40, .02], .05, '#fff3e4'); g.box([.42, .33, -1.391], [.60, .27, .02], .04, '#6d5a50', { gloss: .5 }); g.cap([.12, .565, -1.375], [.72, .565, -1.375], .017, .017, '#fff3e4'); for (let i = 0; i < 4; i++) g.cyl([.18 + i * .16, .665, -1.40], .033, .030, .03, .008, '#fff3e4', { rot: [90, 0, 0], seg: 14 });
  });
  yield 'room';
  stat(K, g => { /* 抽油煙機、掛桿 */
    g.sdf((x, y, z) => { const t = clamp((y + .22) / .44), w = lerp(.50, .19, smooth(0, .75, t)); return D.box(x, y, z, w, .22, lerp(.30, .17, smooth(0, .75, t)), .05) * .8; }, [-.58, -.28, -.36], [.58, .28, .36], .045, '#fffaf2', { at: [.42, 1.98, -1.80], sheen: .4 }); g.box([.42, 1.785, -1.80], [1.02, .07, .62], .03, '#ef9a86'); g.box([.42, 2.85, -1.92], [.38, 1.32, .30], .05, '#fffaf2');
    g.cap([-.42, 1.72, bz + .10], [-.10, 1.72, bz + .10], .014, .014, '#c99a6b'); [[-.38, '#e8c08e', 0], [-.26, '#8fb8e6', 1], [-.14, '#f29a86', 2]].forEach(([x, k, i]) => { g.cap([x, 1.71, bz + .12], [x, 1.42, bz + .12], .012, .012, '#c99a6b'); if (i === 0) g.ball([x, 1.36, bz + .13], [.052, .065, .028], k, { seg: 14 }); else if (i === 1) g.box([x, 1.35, bz + .125], [.095, .14, .014], .02, k); else for (let a = 0; a < 3; a++) g.add(Part.torus(.042, .006, 0, TAU, 18, 6, .0), [x, 1.36, bz + .125], k, { rot: [90, 0, a * 60], scale: [1, 1, 1.5] }); });
    /* 層架 */
    for (const y of [1.36, 1.86]) g.box([1.52, y, bz + .16], [.96, .05, .28], .02, '#dcb088'); const jar = (x, y, r, h, k, lid) => { g.lathe([x, y, bz + .16], [[0, 0], [r * .92, 0], [r, .015], [r, h - .02], [r * .86, h], [0, h]], k, { seg: 18, gloss: .4 }); g.cyl([x, y + h - .004, bz + .16], r * .9, r * .9, .035, .01, lid, { seg: 18 }); };
    jar(1.14, 1.385, .062, .16, '#f8e6c4', '#c99a6b'); jar(1.30, 1.385, .062, .20, '#d9825f', '#c99a6b'); jar(1.46, 1.385, .062, .14, '#b7d6a2', '#c99a6b'); jar(1.86, 1.885, .058, .15, '#e8b64e', '#8fb8e6'); for (let i = 0; i < 4; i++) g.lathe([1.75, 1.385 + i * .028, bz + .17], [[0, 0], [.10, 0], [.15, .035], [.145, .042], [0, .02]], i % 2 ? '#fffaf2' : '#cfe1f3', { seg: 28 }); for (const [x, k] of [[1.16, '#8fb8e6'], [1.36, '#f29a86'], [1.56, '#f6d68a']]) { g.lathe([x, 1.885, bz + .16], [[0, 0], [.05, 0], [.062, .02], [.066, .13], [.056, .135], [0, .11]], k, { seg: 18, gloss: .3 }); g.add(Part.torus(.032, .011, 0, TAU, 14, 7), [x + .072, 1.95, bz + .16], k, { rot: [90, 0, 0] }); }
    /* 食品櫃 */
    g.section('pantry');
    g.group([2.95, 0, -1.70], [0, 0, 0], q => { const a = '#8fb8d0'; q.box([0, 1.08, -.30], [1.10, 2.10, .06], .03, a); for (const s of [-1, 1]) q.box([s * .53, 1.08, -.03], [.07, 2.10, .60], .03, a); for (const y of [.06, .62, 1.10, 1.58, 2.10]) q.box([0, y, -.03], [1.06, .05, .58], .02, '#a8cadd'); q.box([0, 2.17, -.02], [1.18, .08, .66], .035, '#7aa7c1'); q.box([0, .335, .255], [.98, .50, .03], .03, '#a8cadd'); for (const s of [-1, 1]) q.ball([s * .06, .42, .28], .022, '#e2b765', { seg: 10, gloss: .4 }); const J = (x, y, r, h, k) => { q.lathe([x, y, .0], [[0, 0], [r * .92, 0], [r, .015], [r, h], [0, h]], k, { seg: 16, gloss: .35 }); q.cyl([x, y + h - .003, 0], r * .92, r * .92, .035, .01, '#c99a6b', { seg: 16 }); }; J(-.36, .65, .085, .26, '#fbe7c0'); J(-.14, .65, .085, .20, '#c87f55'); J(.08, .65, .085, .24, '#f3f0e6'); q.box([.34, .79, 0], [.20, .28, .14], .02, '#f29a86'); q.box([.34, .82, .072], [.13, .10, .01], .01, '#fffaf2'); q.box([-.33, 1.245, 0], [.24, .24, .16], .02, '#f6d68a'); q.box([-.33, 1.26, .082], [.15, .09, .01], .01, '#fffaf2'); J(-.05, 1.125, .075, .22, '#9cc979'); for (let i = 0; i < 3; i++) q.cyl([.18 + i * .145, 1.125, .02], .06, .06, .15, .015, ['#e2675f', '#8fb8e6', '#f6b94c'][i], { seg: 16, gloss: .3 }); q.sdf((x, y, z) => D.smin(D.ell(x, y, z, .17, .15, .13), D.cap(x, y, z, [0, .10, 0], [0, .20, 0], .06, .075), .05), [-.2, -.18, -.16], [.2, .3, .16], .035, '#f3e2c4', { at: [-.28, 1.76, 0], sheen: 1 }); q.sdf((x, y, z) => D.smin(D.ell(x, y, z, .15, .13, .12), D.cap(x, y, z, [0, .08, 0], [0, .17, 0], .05, .065), .05), [-.2, -.16, -.16], [.2, .27, .16], .035, '#e9d3ac', { at: [.06, 1.74, 0], sheen: 1 }); J(.34, 1.605, .08, .24, '#e8c08e'); });
  });
  yield 'room';
  stat(K, g => { /* 中島 */
    g.section('island');
    g.group([-.20, 0, .20], [0, 0, 0], q => { /* 布嚕墊高用的小踏台 */ q.box([0, .135, -.67], [.66, .05, .44], .024, '#f3cf9c', { sheen: .3 }); for (const s of [-1, 1]) q.box([s * .27, .06, -.67], [.06, .12, .38], .02, '#d9a56f'); q.box([0, .30, 0], [2.10, .52, .54], .05, '#fff6e6', { sheen: .4, seg: 3 }); q.box([0, .585, 0], [2.30, .07, .72], .032, '#d9a56f', { gloss: .12, sheen: .3 }); for (const x of [-.70, 0, .70]) q.box([x, .30, .272], [.62, .38, .02], .03, '#fbe3bd'); q.cap([-.98, .47, .30], [-.42, .47, .30], .012, .012, '#c99a6b'); q.box([-.72, .32, .312], [.30, .32, .018], .01, '#8fb8e6', { sheen: 1 }); q.box([-.72, .22, .323], [.30, .03, .004], .002, '#fffaf2'); q.box([-.72, .40, .323], [.30, .02, .004], .002, '#fffaf2');
      q.lathe([.86, .62, -.02], [[0, .01], [.10, .01], [.12, 0], [.20, .09], [.19, .10], [.10, .035], [0, .03]], '#a9ccef', { seg: 28, gloss: .3 }); for (const [x, z, k] of [[.80, .03, '#f2766b'], [.93, .02, '#f6b94c'], [.86, -.10, '#9cc979']]) q.ball([x, .735, z], .073, k, { seg: 16, gloss: .3 }); });
  });
  yield 'room';
  stat(K, g => { /* 冰箱本體 */
    g.section('fridge');
    g.group([-3.02, 0, -1.56], [0, 0, 0], q => { const c = '#b9ddcf'; q.box([0, 1.02, -.36], [1.04, 1.92, .10], .045, c); for (const s of [-1, 1]) q.box([s * .48, 1.02, -.02], [.09, 1.92, .74], .04, c); q.box([0, 1.94, -.02], [1.04, .11, .74], .05, c); q.box([0, .11, -.02], [1.04, .14, .74], .05, c); q.box([0, 1.40, -.02], [.94, .06, .70], .02, '#e9f5ef'); q.box([0, .98, -.31], [.90, 1.74, .03], .01, '#f6fbf8', { emi: .12 }); for (const y of [.62, 1.0]) q.box([0, y, -.04], [.88, .022, .58], .008, '#dcecf5', { gloss: .5 }); q.cyl([-.27, .635, -.02], .07, .07, .20, .025, '#fffaf2'); q.cyl([-.27, .82, -.02], .035, .035, .05, .01, '#8fb8e6'); q.ball([.02, .70, .02], .068, '#f2766b', { seg: 16, gloss: .3 }); q.ball([.16, .695, -.02], .063, '#f6b94c', { seg: 16, gloss: .3 }); q.ball([.30, .70, .02], .066, '#9cc979', { seg: 16, gloss: .3 }); q.box([-.24, 1.075, -.02], [.24, .13, .24], .03, '#ffd469'); q.lathe([.18, 1.01, 0], [[0, 0], [.15, 0], [.16, .015], [.02, .02], [0, .02]], '#ffffff'); q.sdf((x, y, z) => D.box(x, y, z, .10, .06, .10, .03), [-.14, -.1, -.14], [.14, .1, .14], .03, '#f9c6cf', { at: [.18, 1.09, 0] }); q.box([0, .25, .06], [.80, .20, .46], .04, '#dff0ea', { gloss: .4 }); for (const s of [-.4, .4]) q.cap([s, 0, .22], [s, .06, .22], .04, .04, '#8aa79c'); });
  });
  yield 'room';
  stat(K, g => { /* 圓餐桌與椅凳 */
    g.section('table');
    g.group([2.45, 0, .42], [0, 0, 0], q => { q.cyl([0, .455, 0], .70, .70, .06, .028, '#fffaf2', { seg: 48, sheen: .5 }); q.cyl([0, .43, 0], .66, .66, .035, .01, '#dcb088', { seg: 40 }); q.lathe([0, 0, 0], [[0, 0], [.30, 0], [.32, .03], [.10, .09], [.07, .30], [.12, .44], [0, .44]], '#d3a475', { seg: 28 }); for (const [x, z] of [[0, -.98], [.98, .10]]) { q.cyl([x, .24, z], .27, .27, .10, .045, x ? '#f6d68a' : '#f29a86', { sheen: 1, seg: 30 }); for (const [a, b] of [[.15, .15], [-.15, .15], [.15, -.15], [-.15, -.15]]) q.cap([x + a * 1.2, .02, z + b * 1.2], [x + a, .26, z + b], .026, .032, '#d3a475'); } });
  });
  yield 'room';
  part('klamp', [K - .20, 2.72, .05], 0, g => { g.cap([0, 0, 0], [0, .80, 0], .012, .012, '#c99a6b'); g.lathe([0, -.30, 0], [[.34, 0], [.30, .12], [.16, .26], [.05, .32], [0, .325]], '#f29a86', { seg: 32 }); g.ball([0, -.27, 0], .085, '#fff2cf', { emi: .9, seg: 16 }); }, { cast: 0, two: 1 });
  furn('island', '中島', K - .20, .20, { spot: [K - .20, -.46, 0], step: .16, box: [1.15, .34, .36], cy: .32 });
  furn('stove', '爐台', K + .42, -1.74, { spot: [K + .42, -1.02, PI], box: [.5, .5, .36], cy: .5 });
  furn('sink', '水槽', K - 1.30, -1.72, { spot: [K - 1.30, -1.02, PI], box: [.42, .5, .36], cy: .6 });
  furn('pantry', '食品櫃', K + 2.95, -1.70, { spot: [K + 2.90, -.80, PI], box: [.56, 1.08, .36], cy: 1.08 });
  furn('table', '餐桌', K + 2.45, .42, { spot: [K + 2.45, -.56, 0], box: [.70, .28, .70], cy: .30, floor: .335 });

  yield 'room';
  /* ───── 運動教室 ───── */
  yield 'room';
  stat(Y, g => { wall(g, -ZW / 2, ZW / 2, '#dfe9ee', [winG]); g.box([0, .30, bz], [ZW, .60, .03], .01, '#c6dbe4', { seg: 1 }); g.box([0, .61, bz + .02], [ZW, .05, .07], .02, '#f7fbfc', { seg: 2 }); g.box([0, .06, bz + .02], [ZW, .12, .07], .025, '#f7fbfc', { seg: 2 }); const n = 9, d = 11; for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) g.add(Part.tile(ZW / n - .010, 4.5 / 5 - .010, .016), [-ZW / 2 + (i + .5) * ZW / n, 0, -2.1 + (j + .5) * 4.5 / 5], ['#d6e6ea', '#e6eff0', '#cfe0e8'][(i + j * 2) % 3], { sheen: .8 }); });
  yield 'room';
  stat(Y, g => {
    /* 瑜伽墊 */
    g.section('mat');
    g.box([0, .014, .55], [2.35, .028, .98], .012, '#c4b2e4', { sheen: .8 }); g.box([0, .029, .55], [2.18, .004, .82], .002, '#d3c5ec', { sheen: .8 }); g.cap([-1.12, .055, .08], [-1.12, .055, 1.02], .055, .055, '#b3a0d9', { sheen: .8 });
  });
  yield 'room';
  stat(Y, g => { /* 鏡牆框與把桿 */
    g.box([-1.62, 1.30, bz + .02], [3.02, 2.10, .06], .03, '#e2b98c'); for (const x of [-2.95, -1.62, -.30]) { g.cap([x, .98, bz + .03], [x, .98, bz + .22], .022, .022, '#c99a6b'); } g.cap([-3.10, .98, bz + .22], [-.14, .98, bz + .22], .030, .030, '#d9a56f');
  });
  yield 'room';
  stat(Y, g => { /* 器材架 */
    g.section('rack');
    g.group([2.05, 0, -1.76], [0, 0, 0], q => { for (const s of [-1, 1]) q.box([s * .78, .42, 0], [.07, .84, .46], .03, '#e2b98c'); for (const y of [.20, .56]) q.box([0, y, .02], [1.52, .05, .46], .02, '#eccaa3'); q.box([0, .85, 0], [1.66, .05, .50], .022, '#e2b98c'); const db = (x, y, k, s) => { for (const e of [-1, 1]) { q.cyl([x, y, .02 + e * .10], .075 * s, .075 * s, .07, .022, k, { rot: [90, 0, 0], seg: 18 }); } q.cap([x, y, -.10], [x, y, .14], .022, .022, '#f7fbfc'); }; [[-.55, '#f29a86', .8], [-.36, '#f29a86', .8], [-.10, '#f6d68a', .95], [.12, '#f6d68a', .95], [.40, '#8fb8e6', 1.1], [.63, '#8fb8e6', 1.1]].forEach(([x, k, s]) => db(x, .59 + .075 * s, k, s)); for (const [x, y, k] of [[-.50, .30, '#c4b2e4'], [-.50, .445, '#aecbb0'], [-.18, .30, '#f6d68a']]) q.box([x, y, .02], [.27, .14, .30], .03, k, { sheen: .8 }); for (let i = 0; i < 3; i++) q.cap([.14 + i * .23, .30, -.10], [.14 + i * .23, .30, .20], .072, .072, ['#fffaf2', '#a9ccef', '#fbd2c4'][i], { sheen: 1 }); q.lathe([.55, .875, 0], [[0, 0], [.06, 0], [.07, .02], [.07, .17], [.04, .21], [.04, .24], [0, .24]], '#8fc7a8', { gloss: .3, seg: 18 }); q.box([-.45, .905, 0], [.34, .06, .26], .03, '#fffaf2', { sheen: 1 }); q.box([-.45, .955, 0], [.32, .05, .25], .025, '#a9ccef', { sheen: 1 }); });
  });
  yield 'room';
  stat(Y, g => { /* 瑜伽球、滾筒、喇叭、盆栽、掛勾彈力帶 */
    g.section('yball');
    g.add(Part.ball(.40, .385, .40, 36), [3.08, .385, -.72], P => Math.abs(((P[1] - .385) / .385)) < .10 || Math.abs(Math.abs((P[1] - .385) / .385) - .5) < .05 ? '#f8b9aa' : '#f29a86', { sheen: .5, gloss: .12 }); g.section('roller'); g.cap([-3.10, .125, .35], [-2.45, .125, .62], .125, .125, '#8fc7a8', { sheen: .6, seg: 22 });
  });
  yield 'room';
  stat(Y, g => {
    g.group([-3.38, 0, -1.45], [0, 24, 0], q => { q.box([0, .56, 0], [.42, 1.04, .38], .06, '#5b6b84', { sheen: .3 }); for (const [y, r] of [[.78, .10], [.40, .15]]) { q.cyl([0, y, .19], r, r, .02, .008, '#303c50', { rot: [90, 0, 0], seg: 28 }); q.ball([0, y, .205], [r * .45, r * .45, .03], '#a9ccef', { seg: 16 }); q.add(Part.torus(r, .016, 0, TAU, 30, 8), [0, y, .20], '#cfe0ee', { rot: [90, 0, 0] }); } });
  });
  yield 'room';
  stat(Y, g => {
    g.section('leafpot');
    g.lathe([3.42, 0, -1.72], [[0, 0], [.17, 0], [.20, .02], [.24, .36], [.22, .38], [0, .34]], '#fffaf2', { seg: 26 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, b = i % 2 ? .95 : 1.25; g.add(Part.ball(.075, .02, .26, 12), [3.42 + Math.sin(a) * .16, .55 + (i % 3) * .13, -1.72 + Math.cos(a) * .14], ['#8fc79a', '#a4d49a'][i % 2], { q: Q.mul(Q.y(a), Q.x(-b)), wind: .25 }); }
  });
  yield 'room';
  stat(Y, g => {
    for (const [x, k] of [[.18, '#f6d68a'], [.42, '#8fc7a8'], [.66, '#c4b2e4']]) { g.cap([x, 1.80, bz + .02], [x, 1.80, bz + .10], .018, .018, '#c99a6b'); g.add(Part.torus(.13, .013, 0, TAU, 30, 8), [x, 1.58, bz + .09], k, { rot: [90, 0, 0], scale: [.62, 1, 1.55] }); }
    g.box([.42, 2.52, bz + .03], [.92, .62, .05], .03, '#fffaf2');
  });
  { const t = texMesh(.82, .52, paint(656, 416, (x, w, h) => { x.fillStyle = '#5da2c7'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.font = FONT(78, 800); x.fillText('動一動', w / 2, h * .38); x.font = FONT(44, 600); x.fillText('舒服就好', w / 2, h * .68); })); N.push(Object.assign(t, { w: M.trs([Y + .42, 2.52, bz + .057], Q.id()), cast: 0 })); }
  yield 'room';
  part('disco', [Y, 2.95, .35], 0, g => { g.cap([0, 0, 0], [0, .6, 0], .008, .008, '#8c96a5'); for (let i = 0; i < 9; i++) { const u = (i + .5) / 9 * PI, m = Math.max(4, Math.round(16 * Math.sin(u))); for (let j = 0; j < m; j++) { const a = (j + (i % 2) * .5) / m * TAU, d = [Math.sin(u) * Math.sin(a), Math.cos(u), Math.sin(u) * Math.cos(a)]; g.add(Part.box(.085, .085, .02, .008, 1), V.add([0, -.24, 0], V.mul(d, .24)), ['#e8f2fb', '#cfe0ee', '#fbe3ea', '#fdf1cf'][(i * 3 + j) % 4], { q: Q.from([0, 0, 1], d), gloss: .9, emi: .25 }); } } }, { cast: 0 }).s = .001;
  yield 'room';
  stat(Y+.65,g=>{
    g.section('cooler');
    g.group([0,0,-1.77],[0,0,0],q=>{
      q.box([0,.41,0],[.51,.8,.45],.06,'#fffcf4');
      q.box([0,.035,0],[.53,.07,.47],.028,'#82add6');
      q.box([0,.56,.217],[.35,.36,.04],.02,'#badaee');
      q.box([0,.746,.255],[.30,.075,.115],.028,'#6398c4');
      q.cyl([0,.84,0],.188,.188,.096,.027,'#82add6',{seg:20});
      q.cyl([0,1.035,0],.205,.204,.371,.08,'#a4d8f1',{seg:24,gloss:.35});
      q.cyl([0,1.155,0],.209,.209,.051,.016,'#cff2ff',{seg:22});
      q.cyl([0,.39,.28],.062,.08,.14,.015,'#fff3ae',{seg:18});
      q.box([0,.315,.25],[.405,.04,.21],.015,'#82add6');
    });
  });
  furn('cooler','飲水機',Y+.65,-1.77,{spot:[Y+.5,-.57,PI],box:[.28,.62,.31],cy:.61});
  furn('gmirror', '鏡牆', Y - 1.62, bz, { spot: [Y - 1.62, -.75, PI], box: [1.5, 1.05, .1], cy: 1.3 });
  furn('rack', '器材架', Y + 2.05, -1.76, { spot: [Y + 2.0, -.95, PI], box: [.85, .5, .3], cy: .5 });
  furn('yball', '瑜伽球', Y + 3.08, -.72, { spot: [Y + 2.35, -.40, PI / 2], box: [.4, .4, .4], cy: .385 });
  furn('roller', '滾筒', Y - 2.78, .48, { spot: [Y - 2.2, .75, -PI / 2], box: [.42, .13, .3], cy: .125 });
  /* 鏡牆：跟臥室的立鏡一樣是真的反射 */
  { const g = new Geo(), w = 2.86, h = 1.94; g.add({ p: [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], i: [0, 1, 2, 0, 2, 3], uv: [.12, .12, .88, .12, .88, .88, .12, .88] }, [0, 0, 0], '#ffffff', { sheen: 0 }); const c = [Y - 1.62, 1.30, bz + .056]; HOME.gmirror = { m: G.mesh(g), w: M.trs(c, Q.id()), mir: 1, cast: 0, bump: 0, c, nrm: [0, 0, 1], hw: w / 2, hh: h / 2 }; N.push(HOME.gmirror); }
}

/* —— 料理、餐點、運動、野餐道具 —— */
function buildProps2(mkProp=mk) {
  const P = (id, ...parts) => PROPS[id] = parts.map(p => p.prepare || p.vao ? { m: p } : p);
  P('chefhat', mkProp(g => { g.lathe([0, -.075, 0], [[.212, -.014],[.235, -.008],[.239,.017],[.239,.133],[.25,.167],[.247,.216],[.178,.243],[0,.244]], '#ffffff', { seg: 36, sheen: .8 }); g.sdf((x, y, z) => { let d = D.ell(x, y - .23, z, .25, .13, .25); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; d = D.smin(d, D.sph(x - Math.sin(a) * .20, y - .23, z - Math.cos(a) * .20, .125), .05); } return d; }, [-.38, .03, -.38], [.38, .42, .38], .042, '#ffffff', { sheen: 1 }); g.add(Part.torus(.239, .013, 0, TAU, 36, 6), [0, -.045, 0], '#5da2c7'); }));
  P('cutboard', mkProp(g => { g.box([0, .018, 0], [.52, .036, .34], .017, '#e9c79a', { sheen: .3 }); g.box([.30, .018, 0], [.13, .034, .10], .016, '#e9c79a'); g.box([0, .037, 0], [.44, .003, .26], .001, '#f3dab5'); }));
  P('knife', mkProp(g => { g.box([0, 0, .055], [.022, .055, .13], .010, '#5da2c7', { gloss: .2 }); g.sdf((x, y, z) => D.box(x, y - .012 * clamp(-z * 6), z, .006, .036, .115, .005), [-.02, -.06, -.14], [.02, .06, .14], .012, '#eef3f6', { at: [0, -.008, -.115], gloss: .6 }); }));
  P('mixbowl', mkProp(g => g.lathe([0, 0, 0], [[0, .012], [.09, .012], [.10, 0], [.12, 0], [.20, .09], [.235, .19], [.245, .20], [.230, .20], [.19, .10], [.10, .03], [0, .025]], '#f29a86', { seg: 40, gloss: .3 })), mkProp(g => g.lathe([0, .10, 0], [[0, 0], [.186, 0]], '#fbe3a2', { seg: 32, gloss: .25 }))); PROPS.mixbowl[0].two = 1;
  P('whisk', mkProp(g => { g.cap([0, .06, 0], [0, .24, 0], .016, .020, '#5da2c7'); for (let a = 0; a < 4; a++) { const s = Math.sin(a / 4 * PI), c = Math.cos(a / 4 * PI); g.tube([[0, .06, 0], [s * .045, -.02, c * .045], [s * .030, -.085, c * .030], [0, -.10, 0], [-s * .030, -.085, -c * .030], [-s * .045, -.02, -c * .045], [0, .06, 0]], .0048, '#dfe7ec', { gloss: .5, seg: 6 }); } }));
  P('pan', mkProp(g => { g.lathe([0, 0, 0], [[0, 0], [.20, 0], [.245, .055], [.235, .060], [.195, .018], [0, .016]], '#4d5668', { seg: 40, gloss: .25 }); g.cap([.24, .045, 0], [.52, .085, 0], .021, .026, '#d9a56f'); })); PROPS.pan[0].two = 1;
  P('omelet', mkProp(g => { g.sdf((x, y, z) => D.smin(D.ell(x, y, z, .15, .022, .13), D.ell(x - .06, y, z + .07, .07, .02, .06), .04), [-.19, -.05, -.18], [.19, .06, .18], .022, '#fff8ec', { gloss: .2 }); g.ball([.0, .020, .0], [.052, .028, .052], '#ffb937', { seg: 18, gloss: .4 }); }));
  P('stirveg', mkProp(g => { const r = seeded(4), c = ['#8cc97a', '#f29a5c', '#f2766b', '#f6d68a', '#b9dca0']; for (let i = 0; i < 22; i++) { const a = r() * TAU, d = Math.sqrt(r()) * .145; g.box([Math.sin(a) * d, .028 + r() * .02, Math.cos(a) * d], [.05 + r() * .03, .026, .035], .010, c[i % 5], { rot: [r() * 40 - 20, r() * 180, 0], gloss: .2, seg: 2 }); } }));
  P('pot', mkProp(g => { g.lathe([0, 0, 0], [[0, 0], [.20, 0], [.225, .02], [.235, .20], [.225, .205], [.21, .03], [0, .025]], '#5da2c7', { seg: 40, gloss: .3 }); for (const s of [-1, 1]) g.tube([[s * .225, .15, -.05], [s * .30, .155, -.04], [s * .30, .155, .04], [s * .225, .15, .05]], .016, '#4a87a8', { sm: 5 }); }), mkProp(g => { g.lathe([0, .145, 0], [[0, 0], [.216, 0]], '#f0a45a', { seg: 32, gloss: .4 }); for (const [x, z, k] of [[.08, .05, '#f2766b'], [-.09, .02, '#fbe3a2'], [.0, -.10, '#f29a5c'], [-.03, .11, '#8cc97a']]) g.ball([x, .150, z], [.042, .025, .042], k, { seg: 12 }); })); PROPS.pot[0].two = 1;
  P('spatula', mkProp(g => { g.cap([0, .02, 0], [0, .27, 0], .013, .017, '#d9a56f'); g.box([0, -.045, 0], [.10, .13, .016], .014, '#5da2c7'); }));
  P('ladle', mkProp(g => { g.cap([0, 0, 0], [0, .30, 0], .012, .015, '#d9a56f'); g.lathe([0, -.055, .03], [[0, 0], [.04, .008], [.062, .05], [.055, .052], [.034, .016], [0, .010]], '#dfe7ec', { gloss: .5, seg: 20 }); })); PROPS.ladle[0].two = 1;
  P('egg', mkProp(g => g.sdf((x, y, z) => D.cap(x, y, z, [0, 0, 0], [0, .035, 0], .058, .042), [-.08, -.08, -.08], [.08, .10, .08], .016, '#fbe6d2', { sheen: .6 })));
  P('tomato', mkProp(g => { g.ball([0, 0, 0], [.085, .074, .085], '#ee6a5c', { seg: 22, gloss: .45 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.add(Part.ball(.011, .006, .034, 8), [Math.sin(a) * .028, .072, Math.cos(a) * .028], '#7fb96b', { q: Q.y(a) }); } }));
  P('carrot', mkProp(g => { g.tube([[-.13, 0, 0], [0, 0, 0], [.12, 0, 0]], t => lerp(.016, .048, t), '#f2914b', { seg: 14 }); for (const s of [-1, 0, 1]) g.cap([.13, .0, 0], [.21, .02 + .02 * (s ? 0 : 1), s * .035], .014, .008, '#8cc97a'); }));
  P('broccoli', mkProp(g => { g.cap([0, -.05, 0], [0, .03, 0], .030, .038, '#b9dca0'); g.sdf((x, y, z) => { let d = D.sph(x, y - .07, z, .06); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; d = D.smin(d, D.sph(x - Math.sin(a) * .055, y - .055, z - Math.cos(a) * .055, .042), .015); } return d; }, [-.13, -.03, -.13], [.13, .16, .13], .022, '#6fb56a', { sheen: 1 }); }));
  P('leaf', mkProp(g => g.sdf((x, y, z) => { let d = D.sph(x, y, z, .085); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; d = D.smin(d, D.ell(x - Math.sin(a) * .06, y + .005, z - Math.cos(a) * .06, .060, .07, .060), .02); } return d; }, [-.15, -.11, -.15], [.15, .11, .15], .024, '#a9d88f', { sheen: .9 })));
  P('salt', mkProp(g => { g.lathe([0, 0, 0], [[0, 0], [.042, 0], [.046, .02], [.034, .10], [0, .10]], '#ffffff', { seg: 18, gloss: .3 }); g.lathe([0, .098, 0], [[.036, 0], [.036, .018], [.02, .036], [0, .038]], '#5da2c7', { seg: 18 }); }));
  P('cloth', mkProp(g => g.sdf((x, y, z) => D.box(x, y - .010 * Math.sin(x * 34) * Math.sin(z * 30), z, .12, .020, .09, .018), [-.15, -.05, -.12], [.15, .05, .12], .022, '#a9ccef', { sheen: 1 })));
  P('timer', mkProp(g => { g.cyl([0, .10, 0], .105, .105, .055, .02, '#f29a86', { rot: [90, 0, 0], seg: 32 }); g.cyl([0, .10, .045], .085, .085, .018, .006, '#fffaf2', { rot: [90, 0, 0], seg: 28 }); g.box([0, .128, .068], [.010, .055, .006], .003, '#303c50'); g.box([.02, .10, .068], [.045, .010, .006], .003, '#e2675f'); for (const s of [-1, 1]) { g.cap([s * .055, .015, .03], [s * .07, 0, .03], .012, .014, '#d9a56f'); g.ball([s * .06, .20, .03], .030, '#e2b765', { seg: 12, gloss: .4 }); } }));
  /* 餐點 */
  const bowl = (g, c, R = .20, h = .13) => g.lathe([0, 0, 0], [[0, .01], [R * .42, .01], [R * .45, 0], [R * .52, 0], [R * .85, h * .55], [R, h], [R * .955, h + .003], [R * .80, h * .62], [R * .4, .025], [0, .022]], c, { seg: 40, gloss: .3 });
  const plate = (g, c = '#fffdf8', R = .25) => g.lathe([0, 0, 0], [[0, .006], [R * .62, .006], [R * .66, 0], [R * .74, .004], [R, .034], [R * .985, .041], [R * .70, .017], [0, .016]], c, { seg: 44, gloss: .35 });
  const DISH = (id, f, two = 1) => { P(id, mkProp(f)); if (two) PROPS[id][0].two = 1; };
  DISH('d_don', g => { bowl(g, '#5da2c7'); g.ball([0, .095, 0], [.172, .058, .172], '#fffaf0', { seg: 28 }); g.sdf((x, y, z) => D.smin(D.ell(x, y, z, .15, .030, .12), D.ell(x - .05, y, z + .06, .08, .028, .06), .03), [-.18, -.05, -.16], [.18, .05, .16], .024, '#fbcf5e', { at: [0, .143, 0], gloss: .3 }); for (const [x, z] of [[-.06, .02], [.05, -.04], [.02, .06], [-.02, -.07]]) g.ball([x, .165, z], [.038, .026, .03], '#d9955c', { seg: 12, gloss: .3 }); for (let i = 0; i < 6; i++) g.box([Math.sin(i * 2.1) * .07, .182, Math.cos(i * 1.7) * .06], [.030, .006, .012], .003, '#7fb96b', { rot: [0, i * 50, 0], seg: 1 }); });
  DISH('d_curry', g => { plate(g, '#fffdf8', .27); g.ball([-.09, .045, 0], [.115, .062, .135], '#fffaf0', { seg: 24 }); g.sdf((x, y, z) => D.smin(D.ell(x, y, z, .115, .028, .15), D.ell(x + .07, y, z, .07, .024, .11), .04), [-.18, -.05, -.19], [.15, .05, .19], .024, '#b9713a', { at: [.09, .038, 0], gloss: .45 }); for (const [x, z, c] of [[.08, .05, '#f2914b'], [.13, -.04, '#f6d68a'], [.04, -.08, '#f2914b'], [.15, .07, '#8cc97a']]) g.box([x, .066, z], [.05, .04, .05], .012, c, { rot: [0, x * 400, 8], seg: 2 }); });
  DISH('d_pasta', g => { plate(g, '#fffdf8', .27); const r = seeded(8); for (let i = 0; i < 16; i++) { const a = r() * TAU, R = .05 + r() * .06; g.add(Part.torus(R, .0105, 0, TAU, 22, 6), [Math.sin(a) * .045, .040 + i * .0042, Math.cos(a) * .045], i % 3 ? '#f9dc9a' : '#f6cf80', { rot: [r() * 24 - 12, 0, r() * 24 - 12], gloss: .2 }); } g.ball([0, .100, 0], [.075, .026, .070], '#e2675f', { seg: 18, gloss: .3 }); for (let i = 0; i < 4; i++) g.add(Part.ball(.018, .005, .030, 8), [Math.sin(i * 1.6) * .035, .128, Math.cos(i * 1.6) * .035], '#7fb96b', { q: Q.y(i * 1.6) }); });
  DISH('d_soup', g => { bowl(g, '#f6d68a', .19, .12); g.lathe([0, .090, 0], [[0, 0], [.168, 0]], '#f0a45a', { seg: 32, gloss: .45 }); g.add(Part.torus(.06, .008, 0, 5.2, 24, 6), [0, .094, 0], '#fff3dc'); for (const [x, z] of [[.05, .02], [-.06, .05], [-.02, -.06]]) g.ball([x, .096, z], [.022, .012, .022], '#8cc97a', { seg: 10 }); });
  DISH('d_ramen', g => { bowl(g, '#e8765f', .22, .15); g.lathe([0, .112, 0], [[0, 0], [.196, 0]], '#e9b36a', { seg: 32, gloss: .4 }); for (let i = 0; i < 7; i++) g.add(Part.torus(.05 + i * .008, .009, 0, TAU, 22, 6), [-.02, .118 + (i % 2) * .006, .01], '#fbe3a2', { scale: [1, 1, .8] }); g.ball([.09, .128, .05], [.045, .022, .036], '#fffaf0', { seg: 14 }); g.ball([.09, .142, .05], [.022, .014, .020], '#ffb937', { seg: 12 }); g.cyl([-.09, .124, -.06], .050, .050, .016, .006, '#d99a72', { seg: 18 }); g.box([.02, .165, -.12], [.11, .11, .010], .005, '#3f5a48', { rot: [-14, 0, 0], seg: 1 }); for (let i = 0; i < 5; i++) g.cyl([-.08 + i * .025, .126, .09], .012, .012, .012, .003, '#8cc97a', { seg: 8 }); });
  DISH('d_salad', g => { bowl(g, '#fffdf8', .21, .12); const r = seeded(12); for (let i = 0; i < 13; i++) { const a = r() * TAU, d = r() * .12; g.sdf((x, y, z) => D.ell(x, y - x * x * 2, z, .062, .018, .045), [-.08, -.03, -.06], [.08, .05, .06], .022, ['#a9d88f', '#8cc97a', '#c9e6a8'][i % 3], { at: [Math.sin(a) * d, .115 + r() * .035, Math.cos(a) * d], rot: [r() * 60 - 30, r() * 360, r() * 60 - 30] }); } for (const [x, z] of [[.06, .06], [-.08, .02], [.02, -.08]]) g.ball([x, .150, z], .032, '#ee6a5c', { seg: 14, gloss: .4 }); g.ball([-.02, .158, .06], [.036, .024, .030], '#fffaf0', { seg: 14 }); g.ball([-.02, .172, .062], [.019, .013, .017], '#ffb937', { seg: 10 }); });
  DISH('d_toast', g => { plate(g, '#cfe1f3', .25); g.sdf((x, y, z) => D.smin(D.box(x, y, z - .01, .115, .026, .105, .025), D.box(x, y, z + .075, .125, .026, .045, .040), .03), [-.17, -.05, -.17], [.17, .05, .14], .022, '#d99a5c', { at: [0, .045, 0], rot: [0, 12, 0] }); g.box([0, .068, .01], [.185, .012, .185], .02, '#fbe3bd', { rot: [0, 12, 0] }); g.box([.01, .084, .01], [.062, .026, .062], .010, '#ffe28a', { rot: [0, 30, 0], gloss: .3 }); });
  DISH('d_bento', g => { g.box([0, .045, 0], [.44, .09, .30], .035, '#e8765f', { gloss: .2 }); g.box([0, .070, 0], [.40, .05, .26], .025, '#3b3035'); g.sdf((x, y, z) => D.box(x, y, z, .088, .034, .115, .025), [-.12, -.05, -.14], [.12, .05, .14], .026, '#fffaf0', { at: [-.10, .092, 0] }); g.ball([-.10, .128, 0], .022, '#e2675f', { seg: 12 }); for (const [x, z, c] of [[.06, .06, '#fbcf5e'], [.06, -.06, '#fbcf5e'], [.14, .06, '#8cc97a'], [.14, -.05, '#d9955c']]) g.box([x, .108, z], [.065, .05, .095], .018, c, { seg: 2 }); g.ball([.14, .135, .06], .030, '#6fb56a', { seg: 12 }); });
  DISH('d_riceball', g => { plate(g, '#fffdf8', .25); for (const [x, z, a] of [[-.075, .02, 8], [.085, -.01, -10]]) { g.sdf((p, q, t) => { const k = Math.max(Math.abs(p) * .866 + q * .5, -q); return Math.max(k - .062, Math.abs(t) - .030) - .028; }, [-.15, -.12, -.09], [.15, .16, .09], .022, '#fffaf0', { at: [x, .115, z], rot: [0, a, 0] }); g.box([x, .058, z + .004], [.080, .080, .124], .010, '#3f5a48', { rot: [0, a, 0], seg: 2 }); } });
  DISH('d_stew', g => { g.lathe([0, 0, 0], [[0, 0], [.17, 0], [.20, .03], [.215, .11], [.205, .115], [.17, .04], [0, .035]], '#c9805a', { seg: 36, gloss: .3 }); for (const s of [-1, 1]) g.box([s * .235, .095, 0], [.07, .025, .09], .012, '#c9805a'); g.lathe([0, .088, 0], [[0, 0], [.192, 0]], '#f8e4bd', { seg: 32, gloss: .4 }); for (const [x, z, c] of [[.07, .05, '#f2914b'], [-.08, .04, '#d99a72'], [.0, -.08, '#fbe3a2'], [-.03, .09, '#8cc97a'], [.10, -.04, '#d99a72']]) g.box([x, .096, z], [.055, .04, .05], .016, c, { rot: [0, x * 600, 0], seg: 2 }); });
  DISH('d_fish', g => { plate(g, '#a9ccef', .28); g.sdf((x, y, z) => D.smin(D.ell(x, y, z, .16, .034, .072), D.ell(x - .13, y, z, .06, .028, .045), .03), [-.2, -.06, -.1], [.22, .06, .1], .022, '#f29a7c', { at: [-.02, .052, 0], gloss: .3 }); for (let i = 0; i < 3; i++) g.box([-.08 + i * .06, .088, 0], [.012, .006, .10], .003, '#d97a5c', { rot: [0, 20, 0], seg: 1 }); g.ball([.14, .058, .12], [.045, .028, .045], '#8cc97a', { seg: 12 }); g.lathe([.02, .046, .14], [[0, 0], [.034, 0], [.036, .012], [0, .013]], '#fff3a8', { seg: 18 }); });
  DISH('d_cake', g => { plate(g, '#fbd2dc', .24); g.sdf((x, y, z) => { const w = .085 * clamp((z + .13) / .26); return Math.max(D.box(x, y, z, .10, .055, .13, .02), Math.abs(x) - w - .012); }, [-.12, -.08, -.15], [.12, .08, .15], .02, P => P[1] > .105 || (P[1] > .062 && P[1] < .078) ? '#fffaf5' : '#f8dca6', { at: [0, .078, .0] }); g.ball([0, .160, .06], [.036, .042, .036], '#ee6a5c', { seg: 16, gloss: .4 }); g.ball([.02, .143, .085], .020, '#fffaf5', { seg: 10 }); });
  DISH('d_pudding', g => { plate(g, '#cfe1f3', .22); g.lathe([0, .014, 0], [[0, 0], [.115, 0], [.118, .02], [.088, .13], [0, .13]], '#fbd98a', { seg: 32, gloss: .4 }); g.lathe([0, .124, 0], [[.100, -.02], [.092, .010], [.08, .030], [0, .034]], '#b9713a', { seg: 32, gloss: .55 }); });
  DISH('d_pancake', g => { plate(g, '#fffdf8', .25); for (let i = 0; i < 3; i++) g.cyl([(i - 1) * .008, .016 + i * .036, 0], .145, .145, .036, .016, '#e9b36a', { seg: 32 }); g.lathe([0, .122, 0], [[0, .006], [.105, .004], [.118, -.006]].reverse(), '#c9803f', { seg: 28, gloss: .6 }); g.box([.0, .138, 0], [.052, .022, .052], .009, '#ffe28a', { rot: [0, 25, 0] }); for (const [x, z] of [[.07, .05], [-.06, .06]]) g.ball([x, .134, z], .022, '#6d86d6', { seg: 10 }); });
  DISH('d_dumpling', g => { plate(g, '#fffdf8', .26); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; g.sdf((x, y, z) => D.smin(D.ell(x, y, z, .062, .034, .036), D.box(x, y - .028, z, .050, .016, .008, .008), .02), [-.09, -.06, -.06], [.09, .07, .06], .019, '#fbeed6', { at: [Math.sin(a) * .125, .052, Math.cos(a) * .125], rot: [0, a / DEG + 90, 0] }); } g.lathe([0, .016, 0], [[0, 0], [.04, 0], [.048, .026], [.042, .026], [0, .012]], '#5da2c7', { seg: 18 }); g.lathe([0, .034, 0], [[0, 0], [.040, 0]], '#6b4a34', { seg: 16, gloss: .5 }); });
  DISH('d_hotpot', g => { g.lathe([0, 0, 0], [[0, 0], [.20, 0], [.25, .04], [.265, .12], [.255, .126], [.22, .06], [0, .04]], '#6d5a50', { seg: 40, gloss: .25 }); g.lathe([0, .098, 0], [[0, 0], [.24, 0]], '#f3d9a2', { seg: 32, gloss: .4 }); const I = [['#f2914b', .10, .06], ['#a9d88f', -.10, .08], ['#fffaf0', .02, -.12], ['#d99a72', -.13, -.05], ['#c9a27a', .14, -.05], ['#8cc97a', 0, .13], ['#fffaf0', -.02, .02]]; for (const [c, x, z] of I) g.box([x, .110, z], [.075, .045, .065], .018, c, { rot: [0, x * 500, 0], seg: 2 }); });
  P('milk', mkProp(g => { g.lathe([0, 0, 0], [[0, .012], [.058, .012], [.066, .14], [0, .14]], '#ffffff', { seg: 24 }); }), { m: mkProp(g => g.lathe([0, 0, 0], [[0, 0], [.064, 0], [.070, .01], [.080, .19], [.073, .191], [.062, .014], [0, .012]], '#eaf5ff', { seg: 28, gloss: .9 })), alpha: .30, two: 1 });
  P('chop', mkProp(g => { for (const s of [-1, 1]) g.cap([s * .012, 0, .14], [s * .016, 0, -.14], .006, .010, '#c9805a'); }));
  P('spoon', mkProp(g => { g.cap([0, 0, 0], [0, .16, 0], .008, .011, '#dfe7ec', { gloss: .5 }); g.ball([0, -.03, 0], [.026, .036, .010], '#dfe7ec', { seg: 14, gloss: .5 }); }));
  /* 採買、野餐、運動 */
  P('basket', mkProp(g => { g.lathe([0, 0, 0], [[0, 0], [.20, 0], [.215, .02], [.26, .20], [.275, .215], [.25, .22], [.20, .03], [0, .025]], '#d9a56f', { seg: 32, sheen: .5, scale: [1.15, 1, .85] }); for (const y of [.06, .12, .18]) g.add(Part.torus(.222 + y * .20, .009, 0, TAU, 40, 6), [0, y, 0], '#c08a55', { scale: [1.15, 1, .85] }); g.tube([[-.29, .20, 0], [-.22, .42, 0], [0, .50, 0], [.22, .42, 0], [.29, .20, 0]], .019, '#c08a55', { sm: 6 }); g.box([0, .215, .02], [.44, .03, .30], .015, '#f29a86', { sheen: 1 }); g.cap([-.06, .22, -.06], [.20, .30, -.10], .045, .045, '#e0a86c', { sheen: .4 }); g.ball([-.14, .26, .05], .062, '#ee6a5c', { seg: 14, gloss: .4 }); }));
  P('blanket', mkProp(g => { g.box([0, .012, 0], [2.3, .024, 1.6], .010, '#fffaf2', { sheen: 1 }); for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) g.box([-1.15 + (i + .5) * 2.3 / 7, .026, -.8 + (j + .5) * 1.6 / 5], [2.3 / 7 - .004, .004, 1.6 / 5 - .004], .002, '#f4a896', { seg: 1, sheen: 1 }); }));
  P('shopbag', mkProp(g => { g.sdf((x, y, z) => D.box(x, y, z, .15 + .012 * Math.sin(y * 20), .17, .09, .03), [-.19, -.2, -.13], [.19, .2, .13], .028, '#f3e2c4', { at: [0, .17, 0], sheen: .6 }); g.add(sdfMesh((x, y, z) => D.cap(x, y, z, [0, 0, 0], [0, 0, 0], .04, .04), [-.06, -.06, -.06], [.06, .06, .06], .016, 1), [0, .17, .085], '#5da2c7', { scale: [1, .9, .3] }); g.cap([-.06, .30, .0], [-.10, .47, .02], .035, .030, '#e0a86c'); for (const [x, y] of [[.05, .40], [.09, .36], [.03, .35]]) g.ball([x, y, 0], [.055, .06, .05], '#8cc97a', { seg: 12 }); }));
  P('dumbbell', mkProp(g => { for (const s of [-1, 1]) { g.cyl([s * .115, 0, 0], .062, .062, .055, .02, '#f29a86', { rot: [0, 0, 90], seg: 20 }); } g.cap([-.10, 0, 0], [.10, 0, 0], .018, .018, '#f7fbfc'); }));
  P('yblock', mkProp(g => g.box([0, .07, 0], [.24, .14, .16], .025, '#c4b2e4', { sheen: .8 })));
  // 對折的小方巾用連續的圓角布面，以免薄布在等值面取樣中斷裂。
  P('towel',mkProp(g=>{
    g.box([0,0,0],[.149,.039,.524],.018,'#ffefcf',{seg:6,sheen:.95});
    g.box([.002,.011,.001],[.140,.035,.494],.017,'#fff8e6',{seg:5,sheen:.95});
    for(const side of [-1,1]){
      g.box([0,.005,side*.206],[.152,.053,.019],.008,'#8ed7dd',{seg:4,sheen:.95});
      g.box([0,.005,side*.176],[.152,.053,.009],.004,'#8ed7dd',{seg:4,sheen:.95})
    }
  }));
  P('chair', mkProp(g => { g.box([0, .275, 0], [.62, .07, .56], .03, '#eccaa3', { sheen: .4 }); g.box([0, .305, .0], [.56, .05, .50], .024, '#a9ccef', { sheen: 1 }); for (const x of [-.26, .26]) { for (const z of [-.22, .22]) g.cap([x * 1.05, .02, z * 1.05], [x, .27, z], .030, .034, '#d3a475'); g.cap([x, .28, -.25], [x, .86, -.32], .030, .026, '#d3a475'); } g.box([0, .74, -.31], [.60, .20, .05], .025, '#eccaa3', { rot: [-7, 0, 0] }); g.box([0, .50, -.285], [.56, .07, .04], .018, '#eccaa3', { rot: [-7, 0, 0] }); }));
  P('slice', mkProp(g => { g.cyl([0, 0, 0], .044, .044, .016, .005, '#f2914b', { seg: 18 }); g.cyl([0, .012, 0], .020, .020, .006, .002, '#f8b070', { seg: 12 }); }));
  P('band', mkProp(g => g.tube([[-.17, 0, -.02], [-.09, .0, .02], [0, 0, .03], [.09, 0, .02], [.17, 0, -.02]], .020, '#c4b2e4', { sm: 5 })));
  P('rollerp', mkProp(g => g.cap([-.34, 0, 0], [.34, 0, 0], .10, .10, '#8fc7a8', { sheen: .6, seg: 22 })));
  PROPS.flakep = [ICONS.flake].map(i => Object.assign({ k: .16 }, i));
}

/* 布嚕 BLUU · 動畫庫。每段動作只描述「和基本姿勢差多少」，其餘交給骨架與物理 */
const CLIPS = {};
const C = (id, n, cat, o, fn) => { CLIPS[id] = Object.assign({ id, n, cat, fn, dur: 2.5 }, o); };
const S1 = (t, f = 1, p = 0) => Math.sin((t * f + p) * TAU);
/* 單爪揮動、雙爪合攏等常用手勢 */
const lead = c => c === 'fl' ? 1 : -1;

/* 跳躍（上下家具、嚇一跳共用） */
C('_hop', '跳', '', { base: 'stand', dur: 1.1, fade: .16 }, (P, t, X) => { const d = X.dur - .5, u = clamp((t - .2) / d), a = env(t, 0, .12, .17, .27), b = env(u, 0, .15, .55, .95), l = env(t, .18 + d, .24 + d, .28 + d, .48 + d); P.py -= .11 * a + .07 * l; P.sq += -.10 * a + .12 * b - .10 * l; P.lift += X.A.hopLift || 0; P.pitch += -12 * env(u, 0, .2, .3, .6) + 9 * env(u, .5, .75, .85, 1); P.hp += -8 * b + 10 * l; P.fl_z += .10 * b; P.fr_z += .10 * b; P.hl_z -= .10 * b; P.hr_z -= .10 * b; P.fl_p = P.fr_p = -20 * b; P.hl_p = P.hr_p = 40 * b; P.el += 24 * b; P.er += 24 * b; F(P, { wide: .4 * b, happy: .8 * l, smile: 1 }); });

C('_hop2', '跳', '', { base: 'stand2', dur: 1.1, fade: .16 }, (P, t, X) => { const d = X.dur - .5, u = clamp((t - .2) / d), a = env(t, 0, .12, .17, .27), b = env(u, 0, .15, .55, .95), l = env(t, .18 + d, .24 + d, .28 + d, .48 + d); P.py -= .055 * a + .035 * l; P.sq += -.10 * a + .10 * b - .11 * l; P.lift += X.A.hopLift || 0; P.hp += -5 * b + 9 * l; arms(P, 20 + 30 * b, 42 + 44 * b, .95, 1); P.hl_y += .05 * b; P.hr_y += .05 * b; P.hl_p += 26 * b; P.hr_p += 26 * b; P.el += 14 * b; P.er += 14 * b; F(P, { wide: .3 * b, happy: .8 * l, smile: 1 }); });

/* ───────── 招牌動作 ───────── */
C('triple_bounce', '連續糰子跳', '移動', { base: 'sit', dur: 2.7 }, (P, t, X) => {
  const n = 3, T = .72, k = Math.min(Math.floor(t / T), n), u = k < n ? (t - k * T) / T : 1, a = [1, 1.25, .8][k] || 0, up = u > .22 && u < .80 ? Math.sin((u - .22) / .58 * PI) : 0;
  P.lift += .24 * up * a; P.sq += (-.17 * env(u, 0, .14, .17, .27) + .13 * env(u, .2, .32, .42, .6) - .15 * env(u, .78, .84, .88, 1)) * (k < n ? a : 0); P.py -= .035 * (env(u, 0, .14, .17, .27) + env(u, .78, .84, .88, 1)) * (k < n ? 1 : 0);
  P.hp -= 7 * up; P.el += 16 * up; P.er += 16 * up; P.wag = 20; P.wf = 3; P.cku = 1; P.blush += .3; for (const c of ['fl', 'fr', 'hl', 'hr']) P[c + '_p'] += 26 * up; F(P, { happy: env(t, .1, .3, 2.3, 2.6), laugh: env(t, .1, .3, 2.2, 2.6), smile: .5 });
  for (let i = 0; i < n; i++) { X.at(i * T + .16, () => X.sfx('boing', 1 + i * .12)); X.at(i * T + .58, () => { X.sfx('land'); X.puff(6); }); }
});
C('sig_tilt', '啵啵歪頭', '招牌', { base: 'sit', dur: 3 }, (P, t, X) => {
  const b = env(t, .15, .24, .28, .40) + env(t, .48, .56, .60, .72), e = kf(t, [[.75, 0], [.85, -.18], [1.12, 1.1, 'o'], [1.3, .96], [2.45, 1], [2.85, 0]]);
  P.hr += 27 * e; P.hy += 7 * e; P.hp -= 3 * e; P.hx += .02 * e; P.el += 22 * e; P.er -= 4 * e; P.side += 6 * e; F(P, { blink: b, smile: e, wide: .3 * e }); P.wag = 34 * env(t, 1.45, 1.55, 2.3, 2.5); P.wf = 2.35;
  X.at(.2, () => X.sfx('pop', 1.1)); X.at(.52, () => X.sfx('pop', 1.35)); X.at(.95, () => { X.sfx('hm'); X.icon('spark', 2); });
});
C('sig_wave', '小爪揮揮', '招牌', { base: 'sit', dur: 3.1, look: 1 }, (P, t, X) => {
  const e = kf(t, [[.05, 0], [.55, 1, 'soft'], [2.45, 1], [2.95, 0]]), w = S1(t, 2.3) * env(t, .5, .7, 2.2, 2.45);
  reach(P, 'fl', .444 + w * .061, .646 - Math.abs(w) * .022, .257, e, 0, w * 16); P.lean -= 6 * e; P.px -= .025 * e; P.hr -= 11 * e - w * 1.5; P.hx -= .02 * e; P.wag = 20 * e; P.wf = 2.3; P.el += 8 * e; P.blush += .15; F(P, { happy: env(t, .5, .7, 2.3, 2.6), smile: .5 + .5 * e, laugh: .5 * env(t, .6, .8, 2.2, 2.5) }); P.cku = e;
  X.at(.3, () => X.sfx('hello')); X.at(.62, () => X.icon('spark', 2));
});
C('sig_melt', '雲朵趴趴', '招牌', { base: 'flop', dur: 5, fade: .8 }, (P, t, X) => {
  const m = kf(t, [[0, 0], [.5, 1.25, 'o'], [1.0, .92], [4.3, 1], [5, .3]]), b = S1(t, .22) * .5 + .5; P.sq -= .09 * m; P.belly += .10 * m; P.hsq -= .055 * m; P.hh -= .012 * m; P.fl_x += .03 * m; P.fr_x -= .03 * m; P.breath += .03 * b; P.ts = 0; P.wag = 10 * env(t, 1.4, 1.7, 3.6, 4); P.wf = 1.3; P.el += -6; P.er += -6;
  F(P, { blink: env(t, .4, .9, 9, 10), smile: .8 }); P.blush += .3; P.cku = .5; X.at(.35, () => X.sfx('squish')); X.at(1.1, () => X.sfx('sigh')); X.at(1.2, () => X.puff(10));
});

/* ───────── 待機 ───────── */
C('breathe', '基礎呼吸', '待機', { base: 'sit', dur: 8, loop: 1 }, (P, t) => { const b = S1(t, .25, -.25); P.breath += .055 * b; P.sq += .012 * b; P.hh += .012 * b; P.hp -= 1.6 * b; P.el += 3.5 * S1(t, .25, -.12); P.er += 3.5 * S1(t, .25, -.08); });
C('blink', '自然眨眼', '待機', { base: 'sit', dur: 2.6 }, (P, t) => { F(P, { blink: env(t, .4, .47, .50, .60) + env(t, 1.4, 1.46, 1.48, 1.57) + env(t, 1.66, 1.72, 1.75, 1.88) }); });
C('lookaround', '左右張望', '待機', { base: 'sit', dur: 3.4, look: 0 }, (P, t) => { P.look = 0; const e = kf(t, [[.05, 0], [.2, 1, 'o'], [1.15, 1], [1.3, -1, 'o'], [2.5, -1], [2.7, 0]]), h = kf(t, [[.18, 0], [.6, 1, 'soft'], [1.25, 1], [1.8, -1, 'soft'], [2.6, -1], [3.1, 0]]); P.gx += 6 * (e - h * .55); P.hy += 38 * h; P.hr += 5 * h; P.hp -= 3 * Math.abs(h); P.side += 6 * h; P.el += 6 * Math.abs(h); P.er += 6 * Math.abs(h); });
C('tilt', '好奇歪頭', '待機', { base: 'sit', dur: 2.7 }, (P, t, X) => { const e = kf(t, [[.05, 0], [.16, -.12], [.5, 1.12, 'o'], [.72, .95], [2.0, 1], [2.5, 0]]); P.hr += 26 * e; P.hy -= 6 * e; P.er += 8 * e; P.el -= 6 * e; P.hp -= 4 * e; P.side += 5 * e; F(P, { wide: .35 * e, browUp: .5 * e, smile: .3 }); X.at(.25, () => X.sfx('hm')); });
C('wag', '搖尾巴', '待機', { base: 'stand', dur: 4, loop: 1 }, (P, t, X) => { P.wag = 40; P.wf = 2.3; const s = Math.sin(X.A.rig.phase * TAU); P.twist += 6 * s; P.lean += 3.4 * s; P.hr -= 2.5 * s; P.py += .008 * Math.abs(s); P.tu += 8; F(P, { smile: 1, happy: .0 }); P.cku = .5; });
C('pawshift', '小爪移動', '待機', { base: 'sit', dur: 2.3 }, (P, t, X) => { const a = env(t, .1, .35, .4, .7), b = env(t, .75, 1.0, 1.05, 1.35), c = env(t, 1.45, 1.62, 1.66, 1.86); P.fl_y += .11 * a; P.fl_z += .05 * a; P.fl_p += 34 * a; P.fr_y += .11 * b; P.fr_z += .05 * b; P.fr_p += 34 * b; P.lean += -5 * a + 5 * b; P.hr += 4 * a - 4 * b; P.hp += 5 * (a + b); P.py -= .012 * c; P.sq -= .03 * c; P.twist += 3 * c; X.at(.62, () => X.sfx('step')); X.at(1.28, () => X.sfx('step')); });
C('yawn', '打哈欠', '待機', { base: 'sit', dur: 3.4 }, (P, t, X) => { const i = env(t, .1, .7, .8, 1.2), y = env(t, .55, 1.15, 1.9, 2.35), a = env(t, 2.3, 2.45, 2.6, 2.8); P.look *= 1 - y; P.hp += -8 * i - 15 * y + 7 * a; P.hh += .02 * y; P.sq += .03 * y - .03 * a; P.el -= 10 * y; P.er -= 10 * y; P.elf -= 12 * y; P.erf -= 12 * y; P.hr += 3 * y * S1(t, 3); F(P, { yawn: y, blink: env(t, .45, .7, 2.4, 2.75), browSad: .6 * y }); F(P, { A: .3 * a }); P.breath += .06 * i; X.at(.6, () => X.sfx('yawn')); X.at(1.7, () => X.icon('drop', 1)); });
C('stretch', '伸懶腰', '待機', { base: 'stand', dur: 4.2 }, (P, t, X) => {
  const a = env(t, .1, .8, 1.7, 2.2), b = env(t, 2.1, 2.7, 3.2, 3.8); P.look *= 1 - a; P.pitch += 25 * a - 14 * b; P.py += .02 * a - .015 * b; P.pz -= .07 * a; P.pz += .12 * b; P.sq += .11 * a + .10 * b; P.bend -= 18 * a - 0 * b; P.fl_z += .17 * a - .02 * b; P.fr_z += .17 * a - .02 * b; P.fl_x += .02 * a; P.fr_x -= .02 * a; P.hh -= .02 * a; P.hp += -12 * a - 14 * b; P.hz += .02 * a;
  const c = env(t, 2.35, 2.6, 2.8, 3.05), d = env(t, 2.95, 3.2, 3.35, 3.6); P.hl_z -= .13 * c; P.hl_y += .06 * c; P.hl_p += 60 * c; P.hr_z -= .13 * d; P.hr_y += .06 * d; P.hr_p += 60 * d; P.tu += 24 * a - 20 * b; P.el -= 8 * a; P.er -= 8 * a; const q = S1(t, 13) * .4 * env(t, .9, 1.1, 1.5, 1.8); P.hr += q * 2; P.lean += q;
  F(P, { tight: .9 * env(t, .5, .9, 1.7, 2), blink: env(t, 2.2, 2.6, 3.1, 3.5), smile: 1, A: .5 * a }); X.at(.6, () => X.sfx('stretch')); X.at(2.0, () => X.sfx('sigh'));
});
C('earshake', '抖抖耳朵', '待機', { base: 'sit', dur: 1.5 }, (P, t, X) => { const e = env(t, .08, .2, .72, .98), s = S1(t, 6.2); P.look *= 1 - e; P.hr += 15 * s * e; P.hy += 13 * S1(t, 6.2, .22) * e; P.coil += 9 * S1(t, 6.2, -.1) * e; P.hp += 7 * e; P.el += 22 * e; P.er += 22 * e; P.wag = 10 * e; F(P, { tight: e, smile: .6 }); P.ckl += .6 * s * e; P.ckr -= .6 * s * e; X.at(.12, () => X.sfx('flap')); });
C('sniffair', '聞聞空氣', '待機', { base: 'sit', dur: 2.6 }, (P, t, X) => { const e = env(t, .05, .4, 2.0, 2.5), s = env(t, .4, .5, .9, 1.0) + env(t, 1.15, 1.25, 1.8, 1.9); P.look *= 1 - e; P.hp -= 15 * e; P.hy += 9 * S1(t, .45) * e; P.hh += .015 * e; P.ny += 1.1 * s * S1(t, 7); P.nx += .6 * s * S1(t, 5.3); P.hp += 1.6 * s * S1(t, 7); P.breath += .03 * s; P.cku = .35 * s; F(P, { blink: .85 * env(t, 1.0, 1.2, 1.9, 2.1), smile: .4 }); X.at(.42, () => X.sfx('sniff')); X.at(1.17, () => X.sfx('sniff')); });
C('bored', '無聊發呆', '待機', { base: 'lie', dur: 5.4, fade: .5 }, (P, t, X) => { const d = kf(t, [[.6, 0], [2.6, 1]]), a = env(t, .3, 1, 4.6, 5.3); P.look *= .15; P.hh -= .165 * d; P.hz += .07 * d; P.hp += 4 * d - 4 * (1 - d); P.hr += 9 * d; P.gx -= 5 * a; P.gy += 2 * a; P.fl_x += .07 * d; P.fr_x -= .07 * d; P.wag = 5 * env(t, 3.2, 3.4, 4, 4.4); P.wf = .9; P.breath += .05 * env(t, 1.6, 2.1, 2.2, 2.9); F(P, { half: .8 * a, flat: a }); P.ckl += .5 * env(t, 1.9, 2.1, 2.5, 2.8); P.ckr += .5 * env(t, 1.9, 2.1, 2.5, 2.8); X.at(2.2, () => X.sfx('sigh')); });

/* ───────── 移動中的定點演出 ───────── */
C('lookback', '回頭觀察', '移動', { base: 'stand', dur: 3 }, (P, t, X) => { const e = kf(t, [[.05, 0], [.55, 1, 'soft'], [2.2, 1], [2.75, 0]]); P.look *= 1 - e; P.hy += 112 * e; P.side += 24 * e; P.coil += 12 * e; P.hp -= 2 * e; P.hx += .05 * e; P.hz -= .05 * e; P.el += 14 * e; P.er += 4 * e; P.gx += 5 * env(t, .1, .2, 1.2, 1.5); P.wag = 10 * e; F(P, { wide: .3 * e, browUp: .4 * e }); X.at(.4, () => X.sfx('hm')); });
C('sniffground', '聞聞地面', '移動', { base: 'stand', dur: 3.4 }, (P, t, X) => { const e = env(t, .05, .55, 2.8, 3.3), s = env(t, .6, .7, 2.6, 2.8); P.look *= 1 - e; P.pitch += 13 * e; P.py -= .02 * e; P.hh -= .16 * e; P.hz += .10 * e; P.hp += 30 * e; P.hy += 20 * S1(t, .42, -.1) * e; P.hx += .04 * S1(t, .42, -.1) * e; P.ny += s * S1(t, 7.5); P.hp += 1.6 * s * S1(t, 7.5); P.tu += 8 * e; P.wag = 14 * e; P.fl_z += .05 * e; P.fr_z += .02 * e; F(P, { flat: .4 * e }); X.every(.85, () => X.sfx('sniff'), .6); });
C('sniffflower', '聞花朵', '移動', { base: 'stand', dur: 3.6 }, (P, t, X) => { const e = env(t, .05, .6, 2.9, 3.5), s = env(t, .7, .85, 1.7, 1.9); P.look *= 1 - e; P.hp += 13 * e - 12 * env(t, 1.9, 2.2, 2.6, 3); P.hz += .08 * e; P.hh -= .05 * e; P.pitch += 5 * e; P.ny += .8 * s * S1(t, 6); P.breath += .05 * env(t, .7, 1.7, 1.9, 2.4); P.wag = 16 * env(t, 1.8, 2.1, 3, 3.4); P.blush += .3 * e; F(P, { blink: env(t, .5, .9, 2.6, 2.9), smile: env(t, 1.6, 2, 3, 3.5) }); P.cku = .7 * env(t, 1.7, 2.1, 2.8, 3.2); X.at(.75, () => X.sfx('sniff')); X.at(1.95, () => { X.sfx('sigh'); X.icon('petal', 4); }); });
C('restsit', '坐下休息', '移動', { base: 'sit', dur: 4 }, (P, t, X) => { const e = env(t, .1, .5, 3.4, 3.9); P.sq -= .05 * env(t, 0, .2, .3, .7); P.breath += .05 * S1(t, .7) * e; P.hh += .012 * S1(t, .7) * e; P.hp -= 4 * e; P.jaw += .2; P.tu -= 8 * e; P.wag = 8 * e; P.wf = 1.2; F(P, { blep: e, smile: .6 * e, happy: env(t, 1.8, 2, 3, 3.3) }); X.at(.15, () => X.sfx('land')); X.every(.72, () => X.sfx('pant'), .5); });
C('shakeoff', '甩甩水', '移動', { base: 'stand', dur: 1.9 }, (P, t, X) => { const e = env(t, .1, .28, 1.1, 1.45), s = S1(t, 5.6); P.look *= 1 - e; P.hr += 17 * s * e; P.hy += 11 * S1(t, 5.6, .2) * e; P.coil += 22 * S1(t, 5.6, -.12) * e; P.roll += 11 * S1(t, 5.6, -.2) * e; P.hp += 8 * e; P.el += 30 * e; P.er += 30 * e; P.py -= .02 * e; F(P, { tight: e, smile: .4 }); P.wag = 14 * e; X.at(.14, () => X.sfx('flap')); X.at(.2, () => X.puff(16, 'water')); X.at(.6, () => X.puff(16, 'water')); });

/* ───────── 觸摸回應 ───────── */
C('t_head', '點擊頭部', '觸摸', { base: 'sit', dur: 1.9 }, (P, t, X) => { const e = kf(t, [[0, 0], [.08, 1, 'o'], [.3, .7], [1.4, .8], [1.8, 0]]), b = env(t, 0, .06, .1, .3); P.hsq -= .08 * b; P.hh -= .03 * b; P.sq -= .05 * b; P.hr += 15 * e; P.hp += 3 * e; P.el += 9 * e; P.er -= 4 * e; P.wag = 20 * e; P.blush += .3 * e; P.cku = .7 * e; F(P, { happy: e, smile: e }); X.at(.02, () => X.sfx('squeak')); });
C('t_pet', '輕摸頭部', '觸摸', { base: 'sit', dur: 60, loop: 1 }, (P, t, X) => { const e = ease.io(clamp(t / .4)), s = X.A.petX || 0; P.look = 0; P.hy += 9 * s * e; P.hr += -10 * s * e + 2 * S1(t, .5); P.hp += -4 * e; P.hh -= .012 * e; P.hsq -= .025 * e; P.el -= 9 * e; P.er -= 9 * e; P.elf -= 10 * e; P.erf -= 10 * e; P.wag = 24 * e; P.wf = 1.9; P.blush += .4 * e; P.cku = .8 * e; P.sq -= .02 * e; F(P, { blink: .0, happy: e, smile: e }); X.every(.9, () => X.icon('heart', 1), .5); X.every(1.6, () => X.sfx('purr'), .2); });
C('t_nose', '點擊鼻子', '觸摸', { base: 'sit', dur: 2.3 }, (P, t, X) => { const b = env(t, 0, .05, .08, .25), w = env(t, .1, .16, .7, .9), z = env(t, 1.0, 1.35, 1.4, 1.5), k = env(t, 1.46, 1.52, 1.58, 1.95); P.look *= .3; P.hz -= .05 * b; P.hp += -6 * b - 14 * z + 22 * k; P.hz += .05 * k; P.nx += 1.5 * w * S1(t, 9); P.ny += 1.1 * w * S1(t, 11); P.gx += 0; P.gy -= 4.5 * env(t, .06, .14, .5, .7); F(P, { blink: env(t, .2, .26, .3, .4) + env(t, .5, .55, .6, .7), wide: .5 * env(t, .05, .1, .15, .3), half: .7 * z, tight: k, O: .5 * z, A: .4 * k }); P.sq += .04 * z - .10 * k; P.el += 20 * k; P.er += 20 * k; X.at(.02, () => X.sfx('honk')); X.at(1.48, () => { X.sfx('sneeze'); X.puff(8, 'air'); }); });
C('t_ear', '點擊耳朵', '觸摸', { base: 'sit', dur: 1.4 }, (P, t, X) => { const L = (X.o && X.o.side) !== 'R', a = kf(t, [[0, 0], [.07, 1, 'o'], [.2, -.3], [.34, .55], [.5, -.12], [.66, .2], [.85, 0]]), k = L ? 'el' : 'er'; P[k] += 58 * a; P.hr += (L ? 1 : -1) * 7 * env(t, .05, .2, .8, 1.2); P.gx += (L ? 1 : -1) * 5 * env(t, .06, .14, .7, .9); F(P, { [L ? 'blinkL' : 'blinkR']: env(t, .03, .08, .22, .34), smile: .5 }); X.at(.02, () => X.sfx('flick')); });
C('t_belly', '點擊肚子', '觸摸', { base: 'back', dur: 4.2, fade: .5 }, (P, t, X) => { const k = env(t, .25, .5, 3.5, 4), s = S1(t, 3.1); P.lean += 0; P.roll += 5 * s * k; arm(P, 'fl', 92 + 16 * s, 24, .74, 1); arm(P, 'fr', 92 - 16 * s, 24, .74, 1); arm(P, 'hl', 80 - 20 * s, 30, .86, 1); arm(P, 'hr', 80 + 20 * s, 30, .86, 1); P.belly += .05 * Math.abs(s) * k; P.wag = 20 * k; P.hr += 4 * s * k; P.blush += .4; P.cku = 1; F(P, { happy: k, laugh: k, smile: 1 }); X.at(.2, () => X.sfx('giggle')); X.at(1.7, () => X.sfx('giggle')); X.every(1, () => X.icon('heart', 1), .6); });
C('t_paw', '點擊小爪', '觸摸', { base: 'sit', dur: 3 }, (P, t, X) => { const R = (X.o && X.o.side) === 'R', c = R ? 'fr' : 'fl', d = R ? -1 : 1, e = kf(t, [[.02, 0], [.42, 1, 'soft'], [2.3, 1], [2.8, 0]]), s = S1(t, 2.2) * env(t, .6, .75, 1.6, 1.8); arm(P, c, 92 + 9 * s, 4, 1.12, e, -26); P.lean -= 5 * e * d; P.hr -= 9 * e * d; P.hp += 5 * e; P.hy += 7 * e * d; P.wag = 18 * e; F(P, { smile: e, wide: .2 * e, happy: env(t, 1.7, 1.85, 2.3, 2.5) }); X.at(.2, () => X.sfx('pop', 1)); X.at(.62, () => X.icon('spark', 2)); });
C('t_tail', '點擊尾巴', '觸摸', { base: 'stand', dur: 2.9 }, (P, t, X) => { const e = kf(t, [[.1, 0], [.5, 1, 'soft'], [2.1, 1], [2.6, 0]]), b = env(t, 0, .06, .1, .3); P.lift += .05 * b; P.look *= 1 - e; P.hy -= 116 * e; P.side -= 26 * e; P.coil -= 14 * e; P.hx -= .05 * e; P.hz -= .06 * e; P.wag = 34 * env(t, .7, .8, 2, 2.3); P.wf = 2.8; P.tu += 26 * b; P.el += 20 * b + 8 * e; P.er += 20 * b + 8 * e; F(P, { wide: .8 * env(t, .02, .1, .8, 1), browUp: .7 * e, smile: .6 * e }); X.at(.02, () => X.sfx('squeak')); });
C('t_long', '長按：看向鏡頭', '觸摸', { base: 'sit', dur: 30, loop: 1 }, (P, t, X) => { const e = ease.soft(clamp(t / .6)); P.look = 1; P.pitch += 9 * e; P.hz += .13 * e; P.hh += .01 * e; P.hr += 9 * Math.sin(t * 1.3) * e; P.hsq += .015 * e; P.el += 12 * e; P.er += 12 * e; P.wag = 16 * e; P.ny += .5 * S1(t, 5) * env(t % 2.4, .4, .5, 1, 1.1); F(P, { wide: .55 * e, browUp: .5 * e, smile: .5 * e }); X.at(.1, () => X.sfx('hm')); });
C('t_name', '呼喚名字', '觸摸', { base: 'sit', dur: 2.2 }, (P, t, X) => { const a = env(t, .02, .16, .3, .5), e = env(t, .1, .35, 1.7, 2.1); P.el += 34 * a + 10 * e; P.er += 34 * a + 10 * e; P.hh += .025 * e; P.hp -= 5 * e; P.hr += 8 * env(t, .6, .85, 1.5, 1.8); P.sq += .03 * a; P.wag = 26 * e; F(P, { wide: .5 * a, smile: e, happy: env(t, .9, 1.05, 1.7, 1.95), laugh: .7 * env(t, .5, .7, 1.4, 1.7) }); X.at(.3, () => X.sfx('bark')); X.at(.34, () => X.icon('note', 2)); });
C('t_show', '切換服裝', '觸摸', { base: 'sit', dur: 2.6 }, (P, t, X) => { const e = env(t, .1, .4, 2.1, 2.5); P.hp -= 8 * e; P.hr += 10 * S1(t, .8) * e; P.sq += .03 * e; P.wag = 24 * e; P.cku = e; P.blush += .25 * e; P.hy += 14 * S1(t, .4) * e; F(P, { happy: e, smile: e }); X.at(.3, () => X.icon('spark', 4)); });

/* ───────── 睡眠 ───────── */
C('s_pillow', '整理枕頭', '睡眠', { base: 'stand', dur: 2.8 }, (P, t, X) => { const e = env(t, .05, .35, 2.4, 2.75), a = Math.max(0, S1(t, 1.9)) * e, b = Math.max(0, -S1(t, 1.9)) * e; P.look *= 1 - e; P.hp += 24 * e; P.hh -= .07 * e; P.hz += .03 * e; P.pitch += 6 * e; P.fl_y += .11 * a; P.fl_z += .10 * a; P.fr_y += .11 * b; P.fr_z += .10 * b; P.fl_p += 20 * a; P.fr_p += 20 * b; P.lean += -3 * a + 3 * b; P.wag = 14 * e; F(P, { flat: .5 * e }); X.every(.263, () => X.sfx('pat'), .3); });
C('s_curl', '蜷縮入睡', '睡眠', { base: 'curl', dur: 4, fade: .6 }, (P, t, X) => { const e = kf(t, [[.2, 0], [1.6, 1]]), n = env(t, .3, .9, 1.1, 1.5); P.hh += .03 * n; P.hp -= 5 * n; P.breath += .02; F(P, { half: 1 - e, blink: e, smile: .35 }); P.el -= 4; P.er -= 4; X.at(1.4, () => X.sfx('sigh')); });
C('s_breath', '自然呼吸', '睡眠', { base: 'curl', dur: 10, loop: 1 }, (P, t, X) => { const b = S1(t, .19, -.25); P.breath += .06 * b; P.belly += .025 * b; P.hh += .010 * b; P.sq += .012 * b; P.elf += 2 * b; F(P, { blink: 1, smile: .3 }); X.every(3.4, () => X.icon('z', 1), 1); });
C('s_ear', '睡夢中抖耳朵', '睡眠', { base: 'curl', dur: 3 }, (P, t, X) => { const a = kf(t, [[.5, 0], [.56, 1], [.66, -.2], [.74, .8], [.86, -.1], [1.1, 0], [1.7, 0], [1.76, .7], [1.9, 0]]); P.el += 34 * a; F(P, { blink: 1, smile: .3 }); P.nx += .7 * env(t, 2, 2.1, 2.5, 2.6) * S1(t, 5); P.breath += .05 * S1(t, .19); });
C('s_paw', '小爪微動', '睡眠', { base: 'side', dur: 3.6 }, (P, t, X) => { const e = env(t, .3, .6, 2.6, 3.2), s = S1(t, 3.3) * e; P.fl_z += .035 * s; P.fl_y += .02 * s; P.fr_z -= .03 * s; P.hl_x += .035 * s; P.hr_x -= .03 * s; P.breath += .05 * S1(t, .2); P.nx += .4 * S1(t, 4) * e; P.wag = 6 * e; F(P, { blink: 1, smile: .4 + .4 * e }); P.look = 0; X.at(1.2, () => X.sfx('dream')); });
C('s_turn', '翻身', '睡眠', { base: 'back', dur: 3.6, fade: 1 }, (P, t, X) => { P.look = 0; P.breath += .06 * S1(t, .19); arm(P, 'fl', 80, 34, .7, 1); arm(P, 'fr', 88, 40, .66, 1); P.belly += .03; F(P, { blink: 1, A: .25 + .15 * S1(t, .38), smile: .3 }); X.at(.2, () => X.sfx('rustle')); });
C('s_stretch', '睡醒伸懶腰', '睡眠', { base: 'lie', dur: 3.2 }, (P, t, X) => { const a = env(t, .2, .9, 1.7, 2.4); P.look *= .2; P.fl_z += .16 * a; P.fr_z += .16 * a; P.sq += .10 * a; P.hp -= 16 * a; P.pitch += 4 * a; P.hl_z -= .14 * a; P.hr_z -= .14 * a; P.hr += 1.2 * S1(t, 12) * env(t, .9, 1, 1.5, 1.7); F(P, { tight: a, half: .7 * (1 - a), A: .45 * a, smile: .4 }); P.el -= 10 * a; P.er -= 10 * a; X.at(.5, () => X.sfx('stretch')); });
C('s_wake', '慢慢醒來', '睡眠', { base: 'curl', dur: 4.2 }, (P, t, X) => { const o = kf(t, [[.4, 0], [1.1, .45], [1.5, .1], [2.4, .7], [2.9, .5], [3.8, 1]]); P.hh += .10 * o; P.hz -= .04 * o; P.hp -= 5 * o; P.hr += 6 * (1 - o); P.look = o; F(P, { blink: clamp(1 - o * 1.6), half: clamp(o * 1.6) * clamp(1.7 - o * 1.5), flat: .4 * (1 - o), smile: .5 * o }); P.el += 8 * o; X.at(2.2, () => X.sfx('hm')); });

/* ───────── 活動教練（雙足／坐姿，卡通演出） ───────── */
/* 雙手上舉：從側前方繞過大頭 */
const armsUp = (P, e, w = 1) => { for (const c of ['fl', 'fr']) arm(P, c, 10 + 30 * e, 42 + 84 * e, 1.05 + .75 * e, w); };
/* 整隻轉圈時腳跟著繞，不會打結 */
const spinAll = (P, deg) => { const a = deg * DEG, s = Math.sin(a), c = Math.cos(a), r = (x, z) => [x * c + z * s, z * c - x * s]; [P.px, P.pz] = r(P.px, P.pz); for (const k of ['fl', 'fr', 'hl', 'hr']) { [P[k + '_x'], P[k + '_z']] = r(P[k + '_x'], P[k + '_z']); P[k + '_t'] += deg; } P.twist += deg; P.hy += deg; [P.hx, P.hz] = r(P.hx, P.hz); };
const sway = (P, s, a = 1) => { P.px += .035 * s * a; P.lean += 7 * s * a; P.side -= 6 * s * a; P.hr -= 5 * s * a; P.hx += .012 * s * a; };
C('co_wave', '暖身：揮揮手', '教練', { base: 'stand2', dur: 4, loop: 1 }, (P, t) => { const s = S1(t, 1), w = S1(t, 2); arm(P, 'fl', 6, 132 + 22 * w, 1.35); arm(P, 'fr', 6, 132 - 22 * w, 1.35); sway(P, s * .7); P.py -= .016 * Math.abs(w); P.lift += .012 * Math.max(0, w); P.wag = 18; F(P, { happy: 1, laugh: .8 }); P.cku = 1; P.el += 6; P.er += 6; });
C('co_reach', '暖身：輕柔舒展', '教練', { base: 'stand2', dur: 5, loop: 1 }, (P, t) => { const u = (t / 5) % 1, e = env(u, .04, .34, .56, .92); armsUp(P, e); P.sq += .07 * e; P.hp -= 9 * e; P.hh += .02 * e; P.breath += .08 * e; P.py += .012 * e; F(P, { blink: env(u, .2, .3, .7, .82), smile: 1 }); P.el -= 5 * e; P.er -= 5 * e; });
C('co_ready', '活動準備', '教練', { base: 'stand2', dur: 2.4, loop: 1 }, (P, t) => { const s = S1(t, 1.25), b = Math.abs(S1(t, 1.25)); P.lift += .032 * b; P.sq += .05 * b - .03; P.lean += 3 * s; arm(P, 'fl', 74 + 20 * s, 14, 1.15); arm(P, 'fr', 74 - 20 * s, 14, 1.15); P.hr -= 3 * s; F(P, { smile: 1, browUp: .5 }); P.wag = 22; });
C('co_arms', '手部：手臂舒展', '教練', { base: 'stand2', dur: 4, loop: 1 }, (P, t) => { const a = t * TAU / 4, f = 90 - 84 * Math.cos(a), o = 30 + 46 * Math.sin(a); arm(P, 'fl', clamp(f, 0, 172), Math.abs(o), 1.3); arm(P, 'fr', clamp(f, 0, 172), Math.abs(o), 1.3); P.pitch += 4 * Math.sin(a); P.hp -= 5 * Math.sin(a - 1); P.sq += .03 * -Math.cos(a); F(P, { smile: 1 }); P.wag = 10; });
C('co_wrist', '手部：手腕活動', '教練', { base: 'stand2', dur: 3, loop: 1 }, (P, t) => { const a = t * TAU * .9; for (const [c, d] of [['fl', 1], ['fr', -1]]) { arm(P, c, 86 + 9 * Math.sin(a), 6 + 9 * Math.cos(a), 1.25, 1, 26 * Math.sin(a), 30 * d * Math.cos(a)); } P.hp += 5; P.hr += 4 * S1(t, .5); P.gy -= 2; F(P, { smile: .8 }); P.wag = 8; });
C('co_shoulder', '肩部：肩部放鬆', '教練', { base: 'stand2', dur: 3.4, loop: 1 }, (P, t) => { const u = (t / 3.4) % 1, up = env(u, .02, .26, .40, .56), dn = env(u, .5, .62, .74, .96); P.hh -= .035 * up; P.hh += .010 * dn; arm(P, 'fl', 6, 42 + 24 * up - 8 * dn, 1.05 - .12 * up); arm(P, 'fr', 6, 42 + 24 * up - 8 * dn, 1.05 - .12 * up); P.sq += .04 * up - .035 * dn; P.breath += .06 * up; F(P, { tight: up, blink: dn, smile: dn, O: .5 * dn }); P.el += 5 * up - 5 * dn; P.er += 5 * up - 5 * dn; });
C('co_upper', '肩部：上身活動', '教練', { base: 'stand2', dur: 4, loop: 1 }, (P, t) => { const s = S1(t, .5); P.coil += 40 * s; P.twist += 12 * s; P.hy += 34 * s; arm(P, 'fl', 60, 48, 1.15); arm(P, 'fr', 60, 48, 1.15); P.hr += 4 * s; P.look *= .3; F(P, { smile: 1, happy: Math.max(0, S1(t, .25)) > .8 ? 1 : 0 }); P.wag = 8; });
C('co_chair', '坐姿：椅子舒展', '教練', { base: 'sit2', dur: 5, loop: 1, chair: 1 }, (P, t, X) => { const u = (t / 5) % 1, a = env(u, .03, .22, .38, .5), b = env(u, .52, .7, .86, .98); X.prop('stool'); P.py += .30; P.hl_y -= .02; P.hr_y -= .02; P.hl_p += 20; P.hr_p += 20; P.hl_y += .24; P.hr_y += .24; arm(P, 'fl', 10 + 28 * a, 42 + 86 * a - 14 * b, 1.05 + .75 * a); arm(P, 'fr', 10 + 28 * b, 42 + 86 * b - 14 * a, 1.05 + .75 * b); P.side += -20 * a + 20 * b; P.lean += -7 * a + 7 * b; P.hr += -13 * a + 13 * b; F(P, { smile: 1, blink: env(u, .1, .2, .36, .46) + env(u, .6, .68, .84, .92) }); P.wag = 6; });
C('co_sitrelax', '坐姿：坐姿放鬆', '教練', { base: 'sit2', dur: 6, loop: 1 }, (P, t, X) => { const b = S1(t, 1 / 6, -.25); X.prop('stool'); P.py += .30; P.hl_y += .22; P.hr_y += .22; P.hl_p += 20; P.hr_p += 20; P.breath += .08 * b; P.sq += .02 * b; P.hh += .016 * b; P.hp += 3 - 3 * b; arm(P, 'fl', 52, 16, 1.05); arm(P, 'fr', 52, 16, 1.05); F(P, { blink: 1, smile: 1 }); P.cku = .3; });
C('co_march', '站姿：原地踏步', '教練', { base: 'stand2', dur: 2, loop: 1 }, (P, t) => { const s = S1(t, 1), a = Math.max(0, s), b = Math.max(0, -s); P.hl_y += .13 * a; P.hl_z += .06 * a; P.hl_p += 16 * a; P.hr_y += .13 * b; P.hr_z += .06 * b; P.hr_p += 16 * b; P.py -= .008 - .016 * Math.abs(s); sway(P, -s * .5); arm(P, 'fl', 34 - 46 * s, 22, 1.1); arm(P, 'fr', 34 + 46 * s, 22, 1.1); F(P, { smile: 1, laugh: .4 }); P.cku = .5; P.wag = 14; });
C('co_bedwake', '床邊：起床伸展', '教練', { base: 'sit2', dur: 5, loop: 1 }, (P, t) => { const u = (t / 5) % 1, e = env(u, .06, .36, .6, .86), q = S1(t, 11) * env(u, .36, .4, .55, .6); armsUp(P, e); P.sq += .08 * e; P.hp -= 14 * e; P.hr += 2 * q; P.lean += .8 * q; F(P, { tight: env(u, .16, .3, .58, .7), half: .8 * env(u, .78, .88, .98, 1), yawn: .75 * env(u, .2, .32, .5, .62), smile: 1 }); P.el -= 8 * e; P.er -= 8 * e; });
C('co_bedsleep', '床邊：睡前舒展', '教練', { base: 'sit2', dur: 6, loop: 1 }, (P, t) => { const u = (t / 6) % 1, e = env(u, .08, .36, .62, .9); P.pitch += 29 * e; P.bend += 14 * e; P.hp += 15 * e; P.hh -= .038 * e; P.hz += .03 * e; for (const c of ['fl', 'fr']) reach(P, c, .34 * LIMBS[c].sd, .148, .53, e); P.breath += .05 * S1(t, 1 / 3); F(P, { blink: 1, smile: .8 }); P.el -= 4 * e; P.er -= 4 * e; });
C('yo_tree', '瑜伽：小樹式', '教練', { base: 'stand2', dur: 6, loop: 1 }, (P, t) => { const e = ease.io(clamp(t / 1.2)), w = S1(t, .4) * .7 + S1(t, .93) * .3; P.px += .10 * e; P.lean += (2 + 1.6 * w) * e; P.hr -= (3 + 2.4 * w) * e; paw(P, 'hr', lerp(-.18, .02, e), lerp(FOOT_Y, .24, e), lerp(0, .12, e), -30 * e, 50 * e); P.hl_x -= .04 * e; armsUp(P, e); P.sq += .04 * e; F(P, { blink: e, smile: 1 }); P.breath += .04 * S1(t, .25); });
C('yo_cat', '瑜伽：貓牛式', '教練', { base: 'stand', dur: 5, loop: 1, face: 90 }, (P, t) => { const s = S1(t, .2); P.look *= .2; P.bend += 34 * s; P.pitch -= 15 * s; P.py += .025 * s; P.hp += 20 * s; P.hh -= .05 * Math.max(0, s); P.tu -= 20 * s; F(P, { blink: s > 0 ? 1 : 0, smile: 1 }); P.breath += .05 * s; });
C('yo_down', '瑜伽：下犬式', '教練', { base: 'stand', dur: 5, loop: 1, face: 90 }, (P, t) => { const e = ease.io(clamp(t / 1)) * (1 - .10 * (.5 + .5 * S1(t, .3))); P.look *= 1 - e; P.pitch += 36 * e; P.py += .08 * e; P.pz -= .02 * e; P.fl_z += .17 * e; P.fr_z += .17 * e; P.hp += 40 * e; P.hh -= .11 * e; P.hz += .03 * e; P.tu += 12 * e; P.wag = 14; P.wf = 1.4; F(P, { smile: 1, happy: e }); });
C('yo_child', '瑜伽：嬰兒式', '教練', { base: 'rest', dur: 6, loop: 1 }, (P, t) => { const b = S1(t, .18); P.fl_x -= .10; P.fr_x += .10; P.fl_z += .10; P.fr_z += .10; P.breath += .07 * b; P.hh += .008 * b; F(P, { blink: 1, smile: 1 }); P.el -= 3; P.er -= 3; });
C('da_sway', '舞蹈：左右搖擺', '教練', { base: 'stand2', dur: 4, loop: 1, bpm: 108 }, (P, t, X) => { const b = X.A.beat === undefined ? t * 1.8 : X.A.beat, s = Math.sin(b * PI), k = Math.abs(Math.sin(b * PI)); sway(P, s * 1.25); P.py -= .022 * (1 - k); P.sq += .035 * k - .03; arm(P, 'fl', 24 + 14 * s, 70 + 56 * s, 1.25); arm(P, 'fr', 24 - 14 * s, 70 - 56 * s, 1.25); P.hl_y += .035 * Math.max(0, -s); P.hr_y += .035 * Math.max(0, s); P.hl_p += 14 * Math.max(0, -s); P.hr_p += 14 * Math.max(0, s); P.wag = 24; P.wf = 1.8; F(P, { happy: 1, laugh: .7 }); P.cku = 1; P.el += 6; P.er += 6; });
C('da_step', '舞蹈：節奏舞步', '教練', { base: 'stand2', dur: 4.444, loop: 1, bpm: 108 }, (P, t, X) => { const b = X.A.beat === undefined ? t * 1.8 : X.A.beat, m = ((b % 8) + 8) % 8, f = b % 1, h = Math.sin(clamp(f / .8) * PI), d = -Math.sin(m*PI); P.lift += .045 * h; P.sq += .07 * h - .05 * env(f, .8, .9, .95, 1); if (m < 4) { P.twist+=22*d;P.hy+=14*d*h;
      const opening=1-env(m,0,.42,3.55,4);
      for(const c of ['fl','fr'])arm(P,c,lerp(96+34*d*LIMBS[c].sd,24,opening),lerp(20,120,opening),lerp(1.25,1.5,opening)); } else { const a = (m - 4) / 4 * TAU; spinAll(P, (m - 4) / 4 * 360); arm(P, 'fl', 24, 120 + 16 * Math.sin(a * 4), 1.5); arm(P, 'fr', 24, 120 - 16 * Math.sin(a * 4), 1.5); P.look = 0; } P.hr += 7 * d * h; P.wag = 26; P.wf = 3; F(P, { happy: 1, laugh: 1 }); P.cku = 1; });
C('re_breath', '放鬆：自然呼吸', '教練', { base: 'stand2', dur: 6, loop: 1 }, (P, t) => { const b = S1(t, 1 / 6, -.25) * .5 + .5; arm(P, 'fl', lerp(16, 76, b), lerp(26, 18, b), 1.1); arm(P, 'fr', lerp(16, 76, b), lerp(26, 18, b), 1.1); P.breath += .12 * b; P.sq += .035 * b; P.hp -= 5 * b; P.hh += .016 * b; F(P, { blink: 1, smile: .8, O: .5 * env((t / 6) % 1, .54, .62, .82, .94) }); });
C('re_sit', '放鬆：安靜坐姿', '教練', { base: 'sit2', dur: 6, loop: 1 }, (P, t) => { const b = S1(t, 1 / 6, -.25); P.breath += .07 * b; P.hh += .012 * b; arms(P, 44, 18, 1); P.hr += 3 * S1(t, .11); F(P, { blink: 1, smile: 1 }); P.cku = .4; P.wag = 4; P.wf = .5; });
C('tr_ready', '過渡：準備', '教練', { base: 'stand2', dur: 2.6 }, (P, t, X) => { const n = env(t, .3, .5, 1.9, 2.3), s = env(t, .5, .62, .7, .82) + env(t, 1.0, 1.12, 1.2, 1.32) + env(t, 1.5, 1.62, 1.7, 1.82); arm(P, 'fl', 60, 56, 1.1, n, 0); arm(P, 'fr', 60, 56, 1.1, n, 0); P.py -= .022 * s; P.sq -= .05 * s; P.hp += 3 * s; F(P, { smile: 1, browUp: .6 * n }); X.at(.52, () => X.sfx('pop', 1)); X.at(1.02, () => X.sfx('pop', 1)); X.at(1.52, () => X.sfx('pop', 1.5)); });
C('tr_pause', '過渡：暫停', '教練', { base: 'stand2', dur: 2.8 }, (P, t, X) => { const e = kf(t, [[.1, 0], [.4, 1, 'soft'], [2.2, 1], [2.6, 0]]); arm(P, 'fl', 92, 2, 1.45, e, -12); arm(P, 'fr', 10, 30, 1, e); P.hp -= 3 * e; P.lean -= 3 * e; F(P, { smile: e, wide: .2 * e }); X.at(.34, () => X.sfx('pop', .8)); });
C('tr_rest', '過渡：休息', '教練', { base: 'sit2', dur: 4 }, (P, t, X) => { const b = S1(t, .8); P.sq -= .04 * env(t, 0, .15, .25, .6); P.breath += .05 * b; P.hh += .012 * b; arms(P, 24, 40, 1); P.hp -= 5; F(P, { happy: env(t, 1.5, 1.7, 3, 3.4), blep: env(t, .4, .7, 3.4, 3.8), smile: 1 }); X.at(.1, () => X.sfx('land')); X.at(.6, () => X.icon('drop', 1)); });
C('tr_end', '過渡：結束', '教練', { base: 'stand2', dur: 3 }, (P, t, X) => { const e = env(t, .1, .6, 1.5, 2.1), w = env(t, 1.9, 2.2, 2.7, 3); P.pitch += 36 * e; P.pz -= .04 * e; P.hp += 24 * e; P.hh -= .02 * e; arm(P, 'fl', 22, 14, 1, e); arm(P, 'fr', 22, 14, 1, e); F(P, { blink: e, happy: w, laugh: w, smile: 1 }); P.wag = 24 * w; X.at(.3, () => X.sfx('hm')); X.at(2.1, () => { X.sfx('chime'); X.icon('star', 4); }); });

/* ───────── 情緒 ───────── */
const emoClip = (id, base, dur, fn) => C('emo_' + id, EMO[id].n, '情緒', { base, dur, emo: id }, (P, t, X) => { const e = env(t, .05, .35, dur - .55, dur - .1); P.emo[id] = e; fn(P, t, e, X); });
emoClip('happy', 'sit', 3.2, (P, t, e, X) => { const b = Math.abs(S1(t, 1.1)); P.lift += .06 * b * e; P.sq += (.07 * b - .04) * e; P.hr += 5 * S1(t, 1.1) * e; X.at(.2, () => X.sfx('bark')); X.at(.4, () => X.icon('note', 3)); X.at(1.6, () => X.icon('note', 2)); });
emoClip('surprised', 'sit', 2.8, (P, t, e, X) => { const j = env(t, .04, .12, .2, .42); P.lift += .17 * j; P.sq += .10 * j - .10 * env(t, .4, .46, .5, .7); P.hz -= .05 * e; P.pitch -= 7 * e; P.gx += 0; P.look = .4; X.at(.02, () => { X.sfx('gasp'); X.icon('bang', 1); }); });
emoClip('sleepy', 'sit', 5, (P, t, e, X) => { const n = kf(t, [[.6, 0], [1.9, 1], [2.1, -.25, 'o'], [2.5, .1], [4, 1.1], [4.4, .2]]); P.look *= .3; P.hp += 17 * n * e; P.hh -= .05 * n * e; P.hr += 6 * n * e; P.lean += 3 * S1(t, .28) * e; F(P, { blink: clamp(n) * e }); X.at(1.2, () => X.icon('z', 1)); X.at(3.2, () => X.icon('z', 2)); });
emoClip('tsundere', 'sit', 3.8, (P, t, e, X) => { P.look *= .15; P.coil += 12 * e; P.hh += .018 * e; const p = env(t, 1.6, 1.8, 2.4, 2.7); P.gx -= 1.5 * p; F(P, { blinkL: 0 }); P.sq += .02 * e; P.ts += 10 * S1(t, .9) * e; X.at(.25, () => X.sfx('hmph')); X.at(.5, () => X.puff(5, 'air')); });
emoClip('confused', 'sit', 3.4, (P, t, e, X) => { const f = kf(t, [[1.5, 0], [1.9, 1, 'back'], [3, 1]]); P.hr -= 36 * f * e; P.el -= 38 * f * e; P.er += 40 * f * e; P.hy += 8 * S1(t, .4) * e; X.at(.3, () => { X.sfx('hm'); X.icon('ask', 1); }); X.at(1.8, () => X.icon('ask', 1)); });
emoClip('shy', 'sit2', 4, (P, t, e, X) => { const w = S1(t, 1.4) * .5; P.look *= .35; for (const c of ['fl', 'fr']) { const d = LIMBS[c].sd; reach(P, c, .21 * d, .47 + .012 * w * d, .30, e, -30, 20 * d); } P.lean += 3 * w * e; P.hr += 3 * w * e; P.hl_t -= 16 * e; P.hr_t += 16 * e; P.hh -= .02 * e; X.at(.3, () => X.sfx('squeak')); X.at(.7, () => X.icon('heart', 2)); });
emoClip('relaxed', 'rest', 5, (P, t, e, X) => { const b = S1(t, .22, -.25); P.breath += .06 * b * e; P.hh += .01 * b; P.hr += 3 * S1(t, .13) * e; X.at(.4, () => X.sfx('sigh')); });
emoClip('playful', 'stand', 3.6, (P, t, e, X) => { const b = env(t, .1, .5, 1.5, 1.8), h = env(t, 1.7, 1.85, 2, 2.2) + env(t, 2.3, 2.45, 2.6, 2.8); P.pitch += 22 * b; P.fl_z += .10 * b; P.fr_z += .10 * b; P.fl_x += .04 * b; P.fr_x -= .04 * b; P.hh -= .04 * b; P.twist += 8 * S1(t, 1.6) * b; P.lift += .10 * h; P.sq += .06 * h; P.tu += 14 * e; X.at(.15, () => X.sfx('bark')); X.at(1.7, () => X.sfx('boing', 1.2)); X.at(2.3, () => X.sfx('boing', 1.4)); });

/* 布嚕 BLUU · 動畫庫（二）：健康功能、料理、更多運動、家具、天氣與節日 */
const HAT = { b: 'Accessory.Hat' }, FACE = { b: 'Accessory.Face' }, BACK = { b: 'Accessory.Back' };
const hold2 = (P, x, y, z, e = 1, pit = -10) => { reach(P, 'fl', x, y, z, e, pit, 0); reach(P, 'fr', -x, y, z, e, pit, 0); };
/* 說話嘴型：依音節切換 */
const VIS = ['A', 'E', 'A', 'O', 'E', 'A', 'I', 'A']; const babbleFace = (P, t, e = 1, X) => { const r = 6.2, i = Math.floor(t * r), f = (t * r) % 1, k = Math.pow(Math.sin(clamp(f * 1.08) * PI), .8) * (((i * 7) % 11) > 1 ? .62 + .3 * ((i * 5) % 4) / 3 : .1); F(P, { [VIS[(i * 5 + (i >> 2)) % 8]]: k * e, smile: .5 * e }); if (X) X.every(1 / r, n => { if (((n * 7) % 11) > 1) Snd.babble(n * 5); }); return k; };

/* ───────── 健康功能 ───────── */
/* 以 60fps 原畫格定義、以秒播放。原三連跳保留在移動分類。 */
C('sig_bounce','藍糰子彈跳','招牌',{base:'sit',dur:2,fade:.12},(P,t,X)=>{
 const f=clamp(t*60,0,120),u=clamp((f-24)/48),air=4*u*(1-u);
 const prep=env(f,12,23,24,31),land=env(f,68,76,78,87),spring=env(f,78,86,88,99);
 P.lift+=.37*air+.042*spring;
 P.sq+=-.195*prep+.16*env(f,23,34,38,48)-.18*land+.055*spring;
 P.hsq+=-.085*prep+.047*air-.08*land;
 P.py-=.043*(prep+land);P.hp+=6*prep-9*air;
 P.elf+=18*prep;P.erf+=18*prep;
 P.el+=17*air+9*spring;P.er+=16*air+10*spring;P.wag=13+22*air;P.wf=2.2;
 arms(P,88,50,.95,air);P.blush=.28*air;
 F(P,{blink:prep+land,happy:.7*air,laugh:air,smile:.42});
 X.at(.4,()=>X.sfx('boing'));X.at(1.2,()=>{X.sfx('land');X.puff(7)});
});
C('sig_peek','偷偷探頭','招牌',{base:'sit',dur:4},(P,t,X)=>{
 const e=env(t,.55,1.45,2.9,3.8),twice=env(t,0,.22,.34,.63);
 X.prop('cloudHug',{at:[0,.51,.80],s:[1.42,1.62,1],now:1});
 P.py-=.075*(1-e);P.sq-=.16*(1-e);P.hh-=.092*(1-e);P.hr+=13*e;P.el+=29*twice;P.er+=18*twice;P.gx+=7*S1(t,.65);P.wag+=e*14;
 F(P,{wide:.35*e,smile:e,blink:env(t,2.1,2.2,2.24,2.34)});X.at(1.2,()=>X.sfx('pop'))
});
C('sig_ball','布嚕糰子','招牌',{base:'curl',dur:4.6},(P,t,X)=>{
 const e=env(t,.1,.95,3.45,4.5);P.sq-=.11*e;P.hsq-=.045*e;P.hx+=.08*e;P.ts+=15*e;P.wag=8;P.wf=.7;
 P.hl_x-=.06*e;P.hr_x-=.085*e;P.lean+=4*e*S1(t,.55);F(P,{blink:e,smile:e});X.at(.7,()=>X.sfx('squish'))
});
C('sig_cloud','抱抱雲朵','招牌',{base:'sit2',dur:5},(P,t,X)=>{
 const e=env(t,0,.76,4.15,5),bob=.023*S1(t,.5)*e;
 const squeeze=env(t,1,1.5,2.6,3.7);
 X.prop('cloudHug',{at:[0,.29+bob,.46],s:[.98-.09*squeeze,.94+.03*squeeze,1]});
 hold2(P,.42-.05*squeeze,.43+bob,.37,e);P.hr+=11*squeeze;P.hp+=5*squeeze;P.blush=.6*e;
 F(P,{happy:squeeze,smile:.8*e});X.at(1.35,()=>X.sfx('squish'));X.at(1.6,()=>X.icon('heart',2))
});
C('sig_tummy','肚皮翻翻','招牌',{base:'back',dur:4.5},(P,t,X)=>{
 const e=env(t,0,.7,3.6,4.5),a=S1(t,1.65);
 P.roll+=12*e*S1(t,.66);P.belly+=.04*e;P.hr+=6*e*a;
 for(const [c,sgn] of [['fl',1],['fr',-1],['hl',-1],['hr',1]])arm(P,c,83+sgn*16*a,34,.86,e);
 F(P,{happy:e,laugh:e*.75});X.at(.86,()=>X.sfx('giggle'))
});
C('sig_soda','蘇打泡泡登場','招牌',{base:'sit',dur:3},(P,t,X)=>{
 const e=env(t,0,.32,.47,.93),u=clamp((t-.45)/.86),jump=4*u*(1-u);
 P.sq+=-.21*e+.13*jump-.14*env(t,1.20,1.36,1.42,1.70);
 P.lift+=.36*jump;P.el+=23*jump;P.er+=19*jump;P.hr+=9*S1(t,1)*jump;
 arms(P,85,65,1.12,jump);F(P,{blink:e,happy:jump,smile:.7});
 X.every(.16,()=>{if(t<1.6){X.puff(5,'soda');X.sfx('bubble')}});X.at(.45,()=>X.sfx('boing'));X.at(1.31,()=>X.puff(10))
});

C('h_med', '用藥提醒', '健康', { base: 'sit2', dur: 5 }, (P, t, X) => { const e = env(t, .1, .5, 4.4, 4.9), b = Math.abs(S1(t, 1.1)) * env(t, .9, 1.1, 2.6, 2.9); X.prop('nurse', HAT); hold2(P, .25, .33 + .05 * b, .36, e); X.prop('card', { at: [0, .335 + .05 * b, .44], r: [-8, 0, 3 * S1(t, .55)], s: e }); P.lift += .03 * b; P.hr += 7 * S1(t, .55) * e; P.wag = 14 * e; P.hp -= 2; F(P, { smile: 1, happy: env(t, 2.8, 3, 3.9, 4.2) }); P.cku = .6 * e; X.at(.3, () => X.sfx('ok')); X.at(1, () => X.icon('bang', 1)); });
C('h_log', '服藥紀錄確認', '健康', { base: 'sit2', dur: 4.4 }, (P, t, X) => { const e = env(t, .1, .45, 2.9, 3.4), n = env(t, .9, 1.05, 1.1, 1.3) + env(t, 1.45, 1.6, 1.65, 1.85), o = env(t, 3.1, 3.4, 4, 4.3); X.prop('nurse', HAT); hold2(P, .20, .33, .36, e); X.prop('board', { at: [0, .36 - .25 * (1 - e), .43], r: [-12, 0, 0], s: e }); P.hp += 15 * n; P.hh -= .02 * n; P.hy += 0; P.look *= .4; P.wag = 16; F(P, { smile: 1, happy: env(t, .85, 1, 2.0, 2.2) + o }); X.at(1.0, () => X.sfx('tick')); X.at(1.55, () => X.sfx('ok')); X.at(1.6, () => X.icon('spark', 3)); });
C('h_water', '飲水提醒', '健康', { base: 'sit', dur: 5 }, (P, t, X) => { const a = env(t, .2, .6, 1.5, 2.0), z = kf(t, [[.5, 0], [1.4, 1]]), up = env(t, 1.8, 2.1, 4.2, 4.7); X.prop('cup', { at: [.02, 0, .46 + .22 * z], s: env(t, .02, .3, 4.6, 4.95) }); reach(P, 'fl', .10, .14, .30 + .22 * z, a, -30); P.hp += 17 * a - 7 * up; P.hh -= .04 * a; P.look = 1 - a; P.hr += 11 * env(t, 2.2, 2.6, 4, 4.4); P.wag = 24 * up; F(P, { smile: 1, wide: .25 * up, happy: env(t, 3, 3.15, 3.9, 4.1) }); X.at(1.0, () => X.sfx('clink')); X.at(2.0, () => X.icon('drop', 2)); X.at(2.05, () => X.sfx('hello')); });
C('h_sleep', '睡眠模式', '健康', { base: 'sit2', dur: 6 }, (P, t, X) => { const e = env(t, .1, .5, 5.4, 5.9), n = S1(t, .28, -.25) * .5 + .5; X.prop('sleepcap'); hold2(P, .22, .28, .33, e); X.prop('pillow', { grip:'pillow', at: [0, .27, .37], r: [-14, 0, 4 * S1(t, .2)], s: e * .95 }); P.look *= .2; P.hp += (5 + 13 * n) * e; P.hr += 8 * e; P.hh -= .025 * n; F(P, { half: 1 - n * .9, blink: n, flat: .3, smile: .4 }); P.breath += .05 * S1(t, .28); X.at(1.2, () => X.sfx('yawn')); X.every(1.9, () => X.icon('z', 1), 1.4); });
C('h_period', '經期照護', '健康', { base: 'sit2', dur: 6 }, (P, t, X) => { const e = env(t, .1, .5, 5.4, 5.9), s = S1(t, .28); hold2(P, .19, .27, .32, e); X.prop('hotbag', { at: [0, .26, .36], r: [-12, 0, 5 * s], s: e * .92 }); P.lean += 5 * s * e; P.hr -= 6 * s * e; P.hp += 5 * e; P.blush += .35 * e; F(P, { blink: env(t, 1.2, 1.5, 4.4, 4.8), smile: 1 }); P.cku = .5; P.wag = 6; P.wf = .8; X.every(1.5, () => X.icon('heart', 1), .9); X.at(.6, () => X.sfx('purr')); X.at(3, () => X.sfx('purr')); });
C('h_diary', '心情日記', '健康', { base: 'sit2', dur: 6 }, (P, t, X) => { const e = env(t, .1, .5, 5.4, 5.9), w = env(t, .8, 1, 3.6, 3.9), u = env(t, 3.8, 4.1, 4.8, 5.1); X.prop('diary', { at: [0, .235, .38], r: [-58, 0, 0], s: e }); reach(P, 'fl', .19, .24, .34, e, 10); reach(P, 'fr', -.10 + .045 * S1(t, 1.7) * w, .325 + .012 * S1(t, 5) * w + .24 * u, .37 - .02 * u, e, 20); X.prop('pen', { b: 'Accessory.Hand.R', at: [.02, -.09, .05], r: [150, 0, 24], s: e }); P.hp += 21 * e - 24 * u; P.look *= .15 + .5 * u; P.hr += -5 * e + 14 * u; P.gx -= 3 * u; P.gy += 3 * u; F(P, { smile: .8, blep: w * .8, wide: .2 * u }); X.every(.42, () => { if (t > .9 && t < 3.6) X.sfx('page'); }); X.at(4.1, () => X.icon('heart', 1)); });
C('h_focus', '專注模式', '健康', { base: 'sit2', dur: 7.2, loop: 1 }, (P, t, X) => { const e = ease.io(clamp(t / .5)), f = t % 3.6, g = env(f, 2.5, 2.8, 2.95, 3.3); X.prop('glasses', FACE); hold2(P, .27, .27, .34, e); X.prop('book', { at: [0, .285, .47], r: [-38, 180, 0], s: e * .92 }); X.prop('page', { at: [0, .30, .44], r: [-38, 180 + 0, 0], s: g > .02 ? .9 : 0, spin: -20 - 140 * clamp((f - 2.5) / .8) }); reach(P, 'fr', -.24 + .30 * g, .33 + .10 * g, .34, g, 0); P.look = 0; P.hp += 20 * e; P.hy += 7 * S1(t, .28) * (1 - g); P.gx += 3 * S1(t, .28); P.breath += .01; F(P, { smile: .3 + .3 * g }); X.every(3.6, () => X.sfx('page'), 2.6); });
C('h_break', '休息提醒', '健康', { base: 'sit2', dur: 5.4 }, (P, t, X) => { const b = env(t, .02, .1, .6, 1.0), s = env(t, 1.0, 1.8, 3.2, 3.9); X.prop('glasses', Object.assign({ s: t < 1.1 ? 1 : 0 }, FACE)); X.prop('book', { at: [.0, lerp(.05, .285, b), lerp(.62, .47, b)], r: [lerp(-88, -38, b), 180, 0], s: t < 5 ? .9 : 0 }); hold2(P, .27, .27, .34, b); armsUp(P, s); P.hp += 14 * b - 14 * s; P.sq += .10 * s; P.side += 8 * S1(t, .35) * s; F(P, { tight: env(t, 1.3, 1.7, 2.8, 3.1), blink: env(t, 3, 3.2, 3.9, 4.2), smile: 1, A: .4 * s }); X.at(.6, () => X.sfx('pat')); X.at(1.2, () => X.sfx('stretch')); X.at(3.5, () => X.sfx('sigh')); });
C('h_meditate', '冥想模式', '健康', { base: 'sit2', dur: 8, loop: 1 }, (P, t, X) => { const b = S1(t, 1 / 8, -.25), k = .5 + .5 * b; X.prop('cushion', { at: [0, 0, .03], s: 1 }); P.py += .135 + .045 * k; P.hl_y += .135 + .045 * k; P.hr_y += .135 + .045 * k; P.hl_x = .27; P.hr_x = -.27; P.hl_z = .16; P.hr_z = .16; P.hl_t = 50; P.hr_t = -50; reach(P, 'fl', .29, .36 + .045 * k, .27, 1, -60, 20); reach(P, 'fr', -.29, .36 + .045 * k, .27, 1, -60, -20); P.breath += .08 * b; P.hh += .012 * b; P.look = 0; P.soft = 0; F(P, { blink: 1, smile: 1 }); P.cku = .3; X.every(2.6, () => X.icon('spark', 1), .8); });
C('h_report', '健康報告', '健康', { base: 'stand2', dur: 5 }, (P, t, X) => { const e = env(t, .1, .5, 4.4, 4.9), s = env(t, 1.0, 1.35, 3.6, 4.0); hold2(P, .235, .58, .32, e); reach(P, 'fr', -.50, .78 + .02 * S1(t, 1.4), .24, s, 10); X.prop('folder', { at: [.05 * s, .60, .40], r: [-6, 8 * s, 4 * S1(t, .5)], s: e }); P.hr += 8 * S1(t, .5) * e; P.lean += 3 * e; P.wag = 16; P.cku = .5; F(P, { smile: 1, happy: env(t, 2.6, 2.8, 3.8, 4.1) }); if (s > .5) babbleFace(P, t, .7, null); X.at(.3, () => X.sfx('page')); X.at(1.2, () => X.sfx('hello')); X.at(1.4, () => X.icon('spark', 2)); });
C('h_walk', '散步模式', '健康', { base: 'stand', dur: 4 }, (P, t, X) => { const h = env(t, .5, .62, .72, .86) + env(t, 1.0, 1.12, 1.22, 1.36); X.prop('backpack', BACK); spinAll(P, -46 * env(t, 0, .4, 3.2, 3.9)); P.lift += .12 * h; P.sq += .07 * h; P.hp -= 6; P.wag = 32; P.el += 10 * h; P.er += 10 * h; const m = env(t, 1.7, 1.9, 3.5, 3.8), s = S1(t, 2); P.fl_y += .07 * Math.max(0, s) * m; P.fr_y += .07 * Math.max(0, -s) * m; P.hl_y += .05 * Math.max(0, -s) * m; P.hr_y += .05 * Math.max(0, s) * m; P.fl_p += 30 * Math.max(0, s) * m; P.fr_p += 30 * Math.max(0, -s) * m; P.lean += 3 * s * m; P.hr += 3 * s * m; F(P, { smile: 1, laugh: .8 * m, happy: h }); P.cku = 1; X.at(.5, () => X.sfx('boing')); X.at(1, () => X.sfx('boing', 1.2)); X.at(1.6, () => X.sfx('bark')); });
C('h_think', 'AI 思考', '健康', { base: 'sit', dur: 6, loop: 1 }, (P, t, X) => { const e = ease.io(clamp(t / .5)), s = S1(t, 1 / 6); X.prop('bubble', { at: [.36, 1.28 + .015 * S1(t, .5), .06], s: e, r: [0, 0, 0] }); P.look *= .1; P.hr += (13 + 5 * s) * e; P.hp -= 9 * e; P.hy += 11 * e; P.gx += 3.5 * e; P.gy += 3 * e; reach(P, 'fr', -.10, .50, .40, e * .9, -30, 0); P.wag = 7; P.wf = .8; F(P, { flat: .5 * e, wide: .2 * e }); X.at(.2, () => X.sfx('hm')); });
C('h_talk', 'AI 說話', '健康', { base: 'sit', dur: 6, loop: 1 }, (P, t, X) => { const k = babbleFace(P, t, 1, X); P.hp += 2.5 * k - 2; P.hr += 5 * S1(t, .37); P.hy += 5 * S1(t, .23); P.el += 5 * k; P.er += 5 * k; P.hh += .006 * k; P.wag = 12; P.cku = .3; const g = env(t % 3, .3, .6, 1.4, 1.8); arm(P, 'fl', 70 + 14 * S1(t, 1.4), 30, 1.35, g, -10); P.lean -= 3 * g; });
C('h_loading', '載入畫面', '健康', { base: 'stand', dur: 2.4, loop: 1 }, (P, t, X) => { const a = -t / 1.2 * 360, p = t * 3.2; spinAll(P, a); P.look = 0; P.hy -= 88; P.side -= 34; P.coil -= 14; P.hx -= .03; P.hp += 6; P.lean -= 6; for (const [c, o] of [['fl', 0], ['hr', .08], ['fr', .5], ['hl', .58]]) { const s = Math.max(0, S1(p, 1, o)); P[c + '_y'] += .075 * s; P[c + '_p'] += 28 * s; } P.lift += .018 * Math.abs(S1(p, 1)); P.ts = 40; P.wag = 14; P.tu += 10; F(P, { laugh: .8, smile: .4, wide: .3 }); P.cku = .6; X.every(.6, () => X.sfx('step')); });
C('h_offline', '網路離線', '健康', { base: 'sit2', dur: 6, loop: 1 }, (P, t, X) => { const e = ease.io(clamp(t / .4)), s = kf(t % 6, [[.6, 0], [1.1, 1], [2.2, 1], [2.8, -1], [3.9, -1], [4.5, 0]]), up = env(t % 6, 4.6, 4.9, 5.4, 5.8); hold2(P, .31, .31, .36, e); X.prop('map', { at: [0, .31, .42], r: [-20, 180, 3 * s], s: e }); P.look = 0; P.hp += 15 * e - 19 * up; P.hy += 24 * s * (1 - up); P.gx += 3 * s; P.hr += 6 * s + 12 * up; F(P, { wavy: .8, halfR: .25 * e, wideL: .3 * e, browUpL: 1 * up + .3, browSadR: .8 }); X.every(6, () => X.icon('ask', 1), 4.8); X.every(6, () => X.sfx('hm'), 4.7); });
C('h_empty', '空白頁面', '健康', { base: 'stand2', dur: 7, loop: 1 }, (P, t, X) => { const u = t % 7, e = kf(u, [[.2, 0], [.9, 1.06, 'o'], [1.2, 1], [3.0, 1], [3.3, .15], [3.8, .15], [4.3, 1, 'back'], [6.3, 1], [6.8, 0]]), s = W.jacket?2*(smooth(3.08,3.92,u)-smooth(6.39,7.18,u)-smooth(-.61,.18,u)+1)-1:u>3.5?1:-1; X.prop('sheet', { at: [0, .50, .64], r: [-3, 0, 0], s: 1 }); P.soft = 0; P.lift += -.98 + .985 * e; P.px += .30 * s; P.hr += 13 * s * e; P.look = .7; reach(P, 'fl', .30 * s + .25, 1.0 + .985 * (1 - e), .60, e, -70); reach(P, 'fr', .30 * s - .25, 1.0 + .985 * (1 - e), .60, e, -70); F(P, { wide: .35 * env(u % 3.5, 1, 1.1, 2.2, 2.4), blink: env(u, 2, 2.06, 2.1, 2.2) }); P.el += 10; P.er += 10; X.every(7, () => X.sfx('hm'), .9); X.every(7, () => X.sfx('pop'), 4.2); });

/* ───────── 料理（站在中島後方的踏台上，檯面離腳底 0.465） ───────── */
const TB = .465, CK = (id, n, dur, fn, o) => C('ck_' + id, n, '料理', Object.assign({ base: 'stand2', dur, loop: 1, cook: 1 }, o), (P, t, X) => { P.look *= .35; P.hp += 11; P.wag = 10; P.wf = 1.6; P.cku = .3; F(P, { smile: .8 }); fn(P, t, X); });
CK('take', '拿取食材', 4.8, (P, t, X) => { const u = t % 4.8, a = env(u, .1, .5, 1.7, 2.1), b = env(u, 2.2, 2.6, 3.8, 4.3), A = [.30, lerp(.72, .98, a), lerp(.40, .34, a)], B = [-.30, lerp(.72, .98, b), lerp(.40, .34, b)]; reach(P, 'fl', ...A, 1, -60 * a); reach(P, 'fr', ...B, 1, -60 * b); X.prop('tomato', { at: [A[0] + .02, A[1] + .13, A[2] + .06] }); X.prop('carrot', { at: [B[0], B[1] + .12, B[2] + .06], r: [0, 20, 60 * b] }); X.prop('broccoli', { at: [.0, TB + .08, .50] }); P.look = .7 * Math.max(a, b); P.hp -= 12 * Math.max(a, b); P.hy += 13 * a - 13 * b; P.hr += 6 * a - 6 * b; F(P, { happy: env(u, .7, .85, 1.6, 1.8) + env(u, 2.9, 3.05, 3.8, 4) }); X.every(2.2, () => X.sfx('pop'), .4); });
CK('wash', '清洗', 3, (P, t, X) => { const s = t * TAU * 1.5; X.prop('mixbowl', { at: [0, TB, .46], s: 1.08, tint: 1 }); reach(P, 'fl', .13 + .035 * Math.cos(s), TB + .19 + .02 * Math.sin(s * 2), .43 + .035 * Math.sin(s), 1, 20); reach(P, 'fr', -.13 - .035 * Math.cos(s), TB + .19 - .02 * Math.sin(s * 2), .43 - .035 * Math.sin(s), 1, 20); X.prop('leaf', { at: [.02 * Math.sin(s), TB + .19, .45], r: [30 * Math.sin(s), t * 200, 0], s: .8 }); P.lean += 2 * Math.sin(s); F(P, { blep: .0 }); X.every(.22, () => X.puff(2, 'splash')); X.every(.8, () => X.sfx('water')); });
CK('cut', '切菜', 2.4, (P, t, X) => { const f = (t * 2.9) % 1, k = f < .45 ? ease.i(f / .45) : 1 - ease.o((f - .45) / .55), m = (t % 2.4) / 2.4; X.prop('cutboard', { at: [0, TB, .47] }); X.prop('carrot', { at: [.10 - .10 * m, TB + .085, .46], s: .95 }); for (let i = 0; i < Math.floor(m * 7); i++) X.prop('slice' + i, { id: 'slice', at: [-.12 - (i % 3) * .035, TB + .048 + (i % 2) * .008, .41 + (i * 7 % 5) * .025], r: [0, i * 50, 8] }); reach(P, 'fl', .15 - .06 * m, TB + .16, .42, 1, 10); const y = TB + .21 - .085 * k; reach(P, 'fr', -.09 - .02 * m, y, .40, 1, 0, 0); X.prop('knife', { at: [-.07 - .02 * m, y - .045, .56], r: [-6 + 10 * k, 0, 0] }); P.sq -= .012 * k; P.hp += 5; P.hh -= .008 * k; F(P, { blep: .9 }); X.every(1 / 2.9, () => X.sfx('chop'), .15); });
CK('mix', '攪拌', 2.4, (P, t, X) => { const s = t * TAU * 1.25, x = .055 * Math.cos(s), z = .055 * Math.sin(s); X.prop('mixbowl', { at: [.0, TB, .46], r: [6, 0, 0], s: 1.08 }); reach(P, 'fl', .23, TB + .16, .44, 1, 10); reach(P, 'fr', -.20 + x, TB + .27, .42 + z, 1, 20); X.prop('whisk', { at: [-.06 + x, TB + .17, .47 + z], r: [-14 - z * 160, 0, 38 + x * 110] }); P.lean += 3.5 * Math.cos(s); P.hr -= 3 * Math.cos(s); P.coil += 4 * Math.sin(s); F(P, { happy: env(t % 2.4, 1.2, 1.35, 2, 2.2) }); X.every(.4, () => X.sfx('stir')); });
CK('pan', '煎炒', 3.2, (P, t, X) => { const u = t % 1.6, w = env(u, .15, .38, .42, .62), y = u > .42 && u < 1.0 ? 4 * ((u - .42) / .58) * (1 - (u - .42) / .58) : 0, py = TB + .03 + .09 * w, tl = -20 * w; X.prop('pan', { at: [.05, py, .47 + .04 * w], r: [tl, 180, 0] }); reach(P, 'fr', -.37, py + .11, .41 + .04 * w, 1, 10); reach(P, 'fl', .32, TB + .17, .36, 1, 0); X.prop('stirveg', { at: [.05, py + .02 + .34 * y, .47 + .02 * w], r: [tl * .6 + 360 * (u > .42 && u < 1.0 ? (u - .42) / .58 : 0), 0, 0] }); P.look = 0; P.hp += 4 - 16 * y; P.gy += 3 * y; P.sq += .04 * y - .03 * w; F(P, { wide: .4 * y, laugh: .5 * y }); X.every(1.6, () => X.sfx('whoosh'), .35); X.every(1.0, () => X.sfx('sizzle')); X.every(.32, () => X.puff(1, 'steam')); });
CK('pot', '燉煮', 4, (P, t, X) => { const s = t * TAU * .5, x = .07 * Math.cos(s), z = .06 * Math.sin(s), n = env(t % 4, 2.4, 2.7, 3.3, 3.6); X.prop('pot', { at: [0, TB, .47] }); reach(P, 'fr', -.24 + x, TB + .27, .41 + z, 1, 20); X.prop('ladle', { at: [-.05 + x, TB + .17, .47 + z], r: [-14, 0, 42 + x * 60], s: .9 }); reach(P, 'fl', .33, TB + .20, .38, 1, 0); P.hp += 6 * n; P.hh -= .03 * n; P.ny += .8 * n * S1(t, 6); F(P, { blink: n, smile: n }); X.every(.26, () => X.puff(1, 'steam')); X.every(.9, () => X.sfx('bubble')); X.every(4, () => X.sfx('sniff'), 2.6); });
CK('season', '調味', 2.4, (P, t, X) => { const s = S1(t, 3.2) * env(t % 2.4, .2, .4, 1.8, 2.1); X.prop('pan', { at: [.10, TB + .02, .50], r: [0, 180, 0] }); X.prop('omelet', { at: [.10, TB + .055, .50] }); reach(P, 'fl', .36, TB + .29 + .03 * s, .42, 1, 0); X.prop('salt', { at: [.25, TB + .36 + .03 * s, .50], r: [0, 0, 128 + 10 * s] }); reach(P, 'fr', -.36, TB + .16, .38, 1, 0); P.hr -= 6; P.hy += 6; F(P, { blep: .7 }); X.every(.14, () => X.puff(1, 'salt')); X.every(.32, () => X.sfx('tick')); });
CK('wait', '等一等', 4, (P, t, X) => { const s = S1(t, .5), k = Math.abs(S1(t, 1)); X.prop('timer', { at: [.40, TB, .46], r: [0, -14, 3 * S1(t, 1)] }); X.prop('pot', { at: [-.24, TB, .50], s: .9 }); reach(P, 'fl', .20, TB + .11, .34, 1, 0); reach(P, 'fr', -.02, TB + .11 + .03 * Math.max(0, S1(t, 2)), .34, 1, 0); P.pitch += 7; P.hp -= 6; P.hh -= .04; P.hr += 11 * s; P.hy += 13; P.look = .3; F(P, { flat: .4 }); P.wag = 12; X.every(1, () => X.sfx('tick')); X.every(.4, () => X.puff(1, 'steam2')); });
CK('taste', '試味道', 4, (P, t, X) => { const u = t % 4, e = kf(u, [[.2, 0], [.9, 1], [1.6, 1], [2.1, 0]]), y = env(u, 1.7, 1.9, 3.3, 3.7); X.prop('pot', { at: [.05, TB, .50] }); const hy = lerp(TB + .28, .96, e), hz = lerp(.44, .40, e); reach(P, 'fr', lerp(-.08, -.12, e), hy - .05, hz, 1, 0); X.prop('spoon', { at: [lerp(-.02, -.01, e), hy + .01, hz + .10], r: [lerp(0, -70, e), 0, 40 * (1 - e)], s: 1.15 }); reach(P, 'fl', .30, TB + .16, .36, 1, 0); if (y > 0) reach(P, 'fl', .30, .93, .34, y, -30); P.hp += -4 * e - 6 * y; P.look = y; P.hr += 9 * y; P.ckl = y * .6 * Math.max(0, S1(t, 3)); F(P, { O: env(u, .8, 1, 1.3, 1.5) * .7, happy: y, smile: y }); P.blush += .3 * y; P.wag += 20 * y; X.every(4, () => { X.sfx('ok'); X.icon('heart', 2); }, 1.9); });
CK('plate', '擺盤', 4.4, (P, t, X) => { const u = t % 4.4, d = env(u, .05, .4, 1.4, 1.8), y = env(u, 1.9, 2.15, 3.8, 4.2); X.prop(X.o && X.o.dish || 'd_don', { at: [0, TB + .10 * env(u, 0, .02, .5, .9), .48], s: 1.15 }); hold2(P, .27, TB + .12, .42, 1); if (y > 0) { reach(P, 'fl', .46, .98, .30, y, 0); reach(P, 'fr', -.46, .98, .30, y, 0); } P.hp += 3 * d - 14 * y; P.look = y; P.sq += .04 * y; P.wag += 20 * y; F(P, { happy: y, laugh: .8 * y, blep: .8 * d }); P.cku += .7 * y; X.every(4.4, () => X.sfx('clink'), .8); X.every(4.4, () => { X.sfx('shine'); X.icon('spark', 5); }, 2.0); X.every(.5, () => X.puff(1, 'steam')); });
CK('clean', '整理廚房', 2.8, (P, t, X) => { const s = S1(t, .72), x = .30 * s; X.prop('cloth', { at: [x, TB + .02, .46], r: [0, 10 * S1(t, .72, .25), 0] }); reach(P, 'fl', x + .07, TB + .12, .42, 1, 0); reach(P, 'fr', x - .07, TB + .12, .42, 1, 0); P.lean += 7 * s; P.hy += 9 * s; P.hr -= 5 * s; F(P, { smile: 1 }); X.every(.69, () => X.sfx('stir')); X.every(1.4, () => X.icon('spark', 1), .7); });
C('ck_eat', '享用餐點', '料理', { base: 'sit2', dur: 4.8, loop: 1 }, (P, t, X) => { const u = t % 2.4, e = kf(u, [[.1, 0], [.6, 1], [.9, 1], [1.3, 0]]), m = env(u, .85, 1, 2.1, 2.3), c = S1(t, 3.4); const y = lerp(.40, .62, e), z = lerp(.55, .40, e); X.prop(X.o && X.o.dish || 'd_don', { at: [0, .182, .72], s: 1.05 }); reach(P, 'fr', -.10, y - .04, z - .09, 1, 0); X.prop('spoon', { at: [-.03, y + .02, z + .02], r: [lerp(20, -60, e), 0, 0] }); reach(P, 'fl', .24, .24, .50, 1, 0); P.look = .5 * m; P.hp += 9 * (1 - m); P.ckl = m * (.55 + .45 * c); P.ckr = m * (.55 - .45 * c); P.wag = 22; P.blush += .25 * m; F(P, { O: env(u, .5, .65, .85, 1) * .9, happy: m, smile: .7 * m }); X.every(2.4, () => X.icon('heart', 1), 1.2); X.every(2.4, () => X.sfx('clink'), .1); });

/* ───────── 更多運動動作 ───────── */
const MV = (id, n, dur, base, fn, o) => C(id, n, '教練', Object.assign({ base, dur, loop: 1 }, o), fn);
MV('mv_neck', '頸部輕柔側傾', 6, 'stand2', (P, t) => { const s = S1(t, 1 / 6), k = Math.sign(s) * ease.io(Math.min(1, Math.abs(s) * 1.35)); P.look = 0; P.hr += 24 * k; arms(P, 8, 30, 1.05, 1); F(P, { blink: smooth(.25, .6, Math.abs(k)), smile: 1 }); P.side += 2 * k; });
MV('mv_side', '站姿側彎', 6, 'stand2', (P, t) => { const s = S1(t, 1 / 6), k = Math.sign(s) * ease.io(Math.min(1, Math.abs(s) * 1.35)), a = Math.max(0, k), b = Math.max(0, -k); P.side += 26 * k; P.lean += 7 * k; P.hr += 15 * k; arm(P, 'fr', 10, 40 + 120 * a, 1.1 + .8 * a); arm(P, 'fl', 10, 40 + 120 * b, 1.1 + .8 * b); P.sq += .03 * Math.abs(k); F(P, { smile: 1, blink: smooth(.5, .8, Math.abs(k)) }); });
MV('mv_twist', '上身轉體', 4, 'stand2', (P, t) => { const s = S1(t, .25), k = Math.sign(s) * ease.io(Math.min(1, Math.abs(s) * 1.25)); P.coil += 46 * k; P.twist += 10 * k; P.hy += 30 * k; P.look *= .2; arm(P, 'fl', 70, 34 - 20 * k, 1.35); arm(P, 'fr', 70, 34 + 20 * k, 1.35); F(P, { smile: 1 }); P.wag = 10; });
MV('mv_squat', '微蹲與站起', 3.6, 'stand2', (P, t, X) => { const d = .5 - .5 * Math.cos(t / 3.6 * TAU), e = ease.io(d); P.py -= .145 * e; P.pz -= .06 * e; P.pitch += 17 * e; P.hp -= 3 * e; P.hl_x += .035; P.hr_x -= .035; P.hl_t += 10; P.hr_t -= 10; arm(P, 'fl', 30 + 58 * e, 24, 1.15 + .35 * e); arm(P, 'fr', 30 + 58 * e, 24, 1.15 + .35 * e); P.sq -= .03 * e; F(P, { smile: 1, laugh: .3 * (1 - e) }); });
MV('mv_calf', '踮腳與放下', 2.8, 'stand2', (P, t) => { const e = ease.io(clamp(.5 - .62 * Math.cos(t / 2.8 * TAU))); P.lift += .0; P.py += .075 * e; P.hl_y += .055 * e; P.hr_y += .055 * e; P.hl_p += 34 * e; P.hr_p += 34 * e; P.hl_z -= .01 * e; P.hr_z -= .01 * e; P.sq += .03 * e; arm(P, 'fl', 10, 42 + 24 * e, 1.1); arm(P, 'fr', 10, 42 + 24 * e, 1.1); P.el += 5 * e; P.er += 5 * e; F(P, { smile: 1 }); P.wag = 8; });
MV('mv_step', '左右點踏', 2.2, 'stand2', (P, t, X) => { const s = S1(t, 1 / 2.2), k = Math.sign(s) * ease.io(Math.min(1, Math.abs(s) * 1.4)), a = Math.max(0, k), b = Math.max(0, -k); P.px += .06 * -k; P.hl_x += .13 * a; P.hr_x -= .13 * b; P.hl_y += .04 * env(a, .1, .5, .6, .95); P.hr_y += .04 * env(b, .1, .5, .6, .95); sway(P, -k * .5); arm(P, 'fl', 24, 40 + 44 * a, 1.25); arm(P, 'fr', 24, 40 + 44 * b, 1.25); P.hr += 6 * k; F(P, { smile: 1, laugh: .5 }); P.wag = 18; P.cku = .5; });
MV('mv_jack', '開合踏步', 1.8, 'stand2', (P, t, X) => { const e = .5 - .5 * Math.cos(t / 1.8 * TAU), h = Math.abs(S1(t, 1 / 1.8)); P.lift += .035 * h; P.hl_x += .11 * e; P.hr_x -= .11 * e; arm(P, 'fl', 12, 34 + 112 * e, 1.15 + .55 * e); arm(P, 'fr', 12, 34 + 112 * e, 1.15 + .55 * e); P.sq += .05 * h - .025; P.el += 14 * h; P.er += 14 * h; F(P, { happy: 1, laugh: .7 }); P.cku = 1; P.wag = 20; });
MV('mv_balance', '前後站平衡', 6, 'stand2', (P, t) => { const e = ease.io(clamp(t / .9)), w = S1(t, .4) * .6 + S1(t, .93) * .4; P.hl_z += .16 * e; P.hr_z -= .16 * e; P.hl_x -= .10 * e; P.hr_x += .10 * e; P.lean += 2.4 * w * e; P.hr -= 3 * w * e; arm(P, 'fl', 6, 78 + 8 * w, 1.45, 1); arm(P, 'fr', 6, 78 - 8 * w, 1.45, 1); F(P, { smile: .7, wide: .15 * Math.abs(w) }); });
MV('mv_bridge', '仰躺橋式', 5, 'back', (P, t) => { const e = ease.io(clamp(.5 - .62 * Math.cos(t / 5 * TAU))); P.look = 0; paw(P, 'hl', .46, FOOT_Y, .16); paw(P, 'hr', .46, FOOT_Y, -.22); P.hl_t = 100; P.hr_t = 100; paw(P, 'fl', .013, .095, -.431); paw(P, 'fr', .155, .095, .405); P.fl_a = P.fr_a = .8; P.py += .13 * e; P.pitch -= 15 * e; P.hh -= .10 * e; F(P, { smile: 1, blink: .0 }); P.breath += .04 * e; });
MV('mv_bug', '仰躺手腳交替', 4.4, 'back', (P, t) => { const s = S1(t, 1 / 4.4), a = ease.io(Math.max(0, s)), b = ease.io(Math.max(0, -s)); P.look = 0; arm(P, 'fl', 92 + 60 * a, 20, 1.1); arm(P, 'fr', 92 + 60 * b, 20, 1.1); arm(P, 'hl', 84 - 62 * b, 18, 1); arm(P, 'hr', 84 - 62 * a, 18, 1); P.belly -= .02; F(P, { smile: 1 }); });
MV('mv_hugknee', '抱膝放鬆', 5, 'back', (P, t) => { const s = S1(t, .2); P.look = 0; arm(P, 'hl', 128, 16, .92); arm(P, 'hr', 128, 16, .92); arm(P, 'fl', 58, 26, 1.35); arm(P, 'fr', 58, 26, 1.35); P.roll += 9 * s; P.hr += 4 * s; F(P, { blink: 1, smile: 1 }); P.breath += .06 * S1(t, .2, .25); P.blush += .15; });
MV('mv_hundred', '仰躺拍手', 3, 'back', (P, t) => { const s = S1(t, 2.6); P.look = 0; arm(P, 'fl', 40 + 9 * s, 16, 1.25); arm(P, 'fr', 40 + 9 * s, 16, 1.25); arm(P, 'hl', 74, 10, 1.05); arm(P, 'hr', 74, 10, 1.05); P.hh += .03; P.hp += 10; F(P, { smile: .8 }); P.breath += .03 * S1(t, .33); });
MV('mv_leg', '坐姿抬腿', 4.4, 'sit2', (P, t, X) => { const s = S1(t, 1 / 4.4), a = ease.io(Math.max(0, s)), b = ease.io(Math.max(0, -s)); X.prop('stool'); P.py += .30; P.hl_y += .22 + .11 * a; P.hr_y += .22 + .11 * b; P.hl_z += .06 * a; P.hr_z += .06 * b; P.hl_p += 20 - 24 * a; P.hr_p += 20 - 24 * b; arm(P, 'fl', 14, 34, 1.1); arm(P, 'fr', 14, 34, 1.1); P.lean += -3 * a + 3 * b; F(P, { smile: 1 }); P.wag = 8; }, { chair: 1 });
MV('mv_ankle', '腳踝畫圈', 3.2, 'sit2', (P, t, X) => { const a = t / 3.2 * TAU * 2; P.hl_y += .02; P.hl_p += 16 * Math.sin(a); P.hl_t += 20 * Math.cos(a); P.hr_p += 16 * Math.sin(a + 2); P.hr_t += 20 * Math.cos(a + 2); arms(P, -16, 40, 1.1, 1); P.pitch -= 9; P.hp += 5; F(P, { smile: 1 }); P.look *= .4; P.hr += 3 * Math.sin(a / 2); });
MV('mv_curl', '輕啞鈴彎舉', 3.6, 'stand2', (P, t, X) => { const s = S1(t, 1 / 3.6), a = ease.io(clamp(.5 - .5 * Math.cos(t / 1.8 * TAU))); for (const [c, k] of [['fl', a], ['fr', 1 - a]]) { const d = LIMBS[c].sd; arm(P, c, 12 + 104 * k, 24, 1.15); X.prop('dumb' + d, { id: 'dumbbell', b: d > 0 ? 'Accessory.Hand.L' : 'Accessory.Hand.R', at: [0, -.05, .06], s: .9 }); } P.lean += 2 * s; F(P, { smile: 1 }); }, { gear: 'db' });
MV('mv_row', '彈力帶後拉', 3, 'stand2', (P, t, X) => { const e = ease.io(clamp(.5 - .55 * Math.cos(t / 3 * TAU))); hold2(P, .16 + .20 * e, .70, .42 - .10 * e, 1, 0); X.prop('band', { at: [0, .70, .44 - .10 * e], s: [1 + 1.35 * e, 1, 1] }); P.pitch -= 4 * e; P.sq += .02 * e; F(P, { smile: 1, tight: 0 }); }, { gear: 'band' });
MV('mv_roll', '滾筒小腿放鬆', 5, 'sit2', (P, t, X) => { const s = S1(t, .2); X.prop('rollr', { id: 'rollerp', at: [0, .10, .30 + .05 * s] }); P.hl_y += .10; P.hr_y += .10; P.hl_z += .05 * s; P.hr_z += .05 * s; P.pz += .03 * s; P.pitch -= 12; P.hp += 6; arms(P, -28, 44, 1.2, 1); F(P, { blink: smooth(.2, .8, Math.abs(s)), smile: 1 }); }, { gear: 'roller' });
const beat = X => X.A.beat === undefined ? Snd.beat() : X.A.beat;
MV('da_kpop', '舞蹈：K-POP 風點舞', 4.4, 'stand2', (P, t, X) => { const b = beat(X), m = ((b % 8) + 8) % 8, f = b % 1, h = Math.sin(clamp(f / .7) * PI), d = Math.floor(b) % 2 ? 1 : -1; P.py -= .018 + .02 * (1 - h); P.sq += .04 * h - .02; if (m < 4) { const k = ease.soft(clamp(f / .45)), pd = -d; const x = lerp(pd, d, k); arm(P, 'fl', 60, 60 + 56 * x, 1.4); arm(P, 'fr', 60, 60 + 56 * x, 1.4); sway(P, x * 1.1); P.hy += 13 * x; P.hr += 9 * x; } else { const k = m - 4; reach(P, 'fl', .37, .90 + .03 * h, .36, 1, 10, 0); reach(P, 'fr', -.37, .90 + .03 * h, .36, 1, 10, 0); P.hr += 13 * Math.sin(b * PI); sway(P, Math.sin(b * PI) * 1.2); X.every(1.1, () => X.icon('heart', 1)); } F(P, { happyL: 1, wideR: .2, smile: 1, laugh: .3 }); P.cku = 1; P.wag = 22; }, { bpm: 112, dance: 1 });
MV('da_jpop', '舞蹈：J-POP 風蹦跳', 4.4, 'stand2', (P, t, X) => { const b = beat(X), f = b % 1, h = Math.sin(clamp(f / .82) * PI), d = Math.floor(b) % 2 ? 1 : -1, m = Math.floor((((b % 8) + 8) % 8) / 2); P.lift += .085 * h; P.sq += .08 * h - .06 * env(f, .82, .92, .95, 1); P.el += 20 * h; P.er += 20 * h; const u = d > 0;
  if(W.jacket){
    // 換拍時讓爪子先抬起再轉到下一個舞姿，避免胸前與高舉間跳幀。
    const step=((b%4)+4)%4,swap=smooth(.74,1.26,step),open=env((step+.23)%4,0,.46,2,2.46);
    for(const c of ['fl','fr']){
      const sd=LIMBS[c].sd,up=sd===1?swap:1-swap;
      reach(P,c,sd*(.14+.16*(1-h)),.72,.38,1);
      arm(P,c,14,60+90*up,1.2+.5*up,open)
    }
  }else if (m % 2 === 0) { arm(P, 'fl', 14, u ? 150 : 60, u ? 1.7 : 1.2); arm(P, 'fr', 14, u ? 60 : 150, u ? 1.2 : 1.7); } else { reach(P, 'fl', .14 + .16 * (1 - h), .72, .38, 1); reach(P, 'fr', -.14 - .16 * (1 - h), .72, .38, 1); } P.hr += 10 * d * h; P.lean += 5 * d * h; F(P, { happy: 1, laugh: 1 }); P.cku = 1; P.wag = 26; X.every(2.14, () => X.icon('note', 1)); }, { bpm: 112, dance: 1 });
MV('da_free', '舞蹈：自由搖擺', 6, 'stand2', (P, t, X) => { const b = beat(X), s = Math.sin(b * PI), c = Math.sin(b * PI / 2), h = Math.abs(Math.sin(b * PI)); sway(P, s * 1.3); P.twist += 20 * c; P.lift += .03 * h; arm(P, 'fl', 70 + 50 * c, 60 + 40 * s, 1.5); arm(P, 'fr', 70 - 50 * c, 60 - 40 * s, 1.5); P.hr += 12 * s; P.hl_y += .05 * Math.max(0, -s); P.hr_y += .05 * Math.max(0, s); F(P, { happy: 1, laugh: .6, smile: .4 }); P.cku = 1; P.wag = 26; X.every(2.14, () => X.icon('note', 1)); }, { bpm: 112, dance: 1 });

/* ───────── 家具與房間 ───────── */
C('f_dig', '翻找玩具', '家具', { base: 'stand', dur: 3.2 }, (P, t, X) => { const e = env(t, .1, .5, 2.6, 3.1), s = S1(t, 2.6); P.look *= 1 - e; P.pitch -= 16 * e; P.hh += .02 * e; P.hz += .10 * e; P.hp += 27 * e; reach(P, 'fl', .16, .44 + .10 * Math.max(0, s), .44, e); reach(P, 'fr', -.16, .44 + .10 * Math.max(0, -s), .44, e); P.py += .08 * e; P.wag = 34 * e; P.hr += 5 * s * e; X.every(.38, () => X.sfx('pat'), .5); });
C('f_water', '澆花', '家具', { base: 'stand2', dur: 4.4 }, (P, t, X) => { const e = env(t, .1, .5, 3.9, 4.3), p = env(t, .8, 1.2, 3.1, 3.5); hold2(P, .15, .60 + .08 * p, .36, e); X.prop('can', { at: [-.02, .54 + .09 * p, .42], r: [0, -90, 0], tilt: 34 * p, s: e }); P.hp += 9 * e; P.look *= .3; P.hr += 4 * S1(t, .5); P.wag = 16; F(P, { smile: 1, happy: env(t, 1.6, 1.8, 3.2, 3.5) }); X.every(.12, () => { if (p > .7) X.puff(1, 'pour'); }); X.every(.7, () => { if (p > .5) X.sfx('water'); }); X.at(3.3, () => X.icon('heart', 1)); });
C('f_mirror', '照鏡子', '家具', { base: 'stand2', dur: 5.4 }, (P, t, X) => { const a = env(t, .4, .8, 1.6, 2.0), b = env(t, 2.0, 2.4, 3.3, 3.7), c = env(t, 3.8, 4.1, 4.8, 5.2); P.hr += 20 * a - 20 * b; P.twist += 26 * a - 26 * b; P.hy += 8 * a - 8 * b; arm(P, 'fl', 20, 76, 1.15, b); arm(P, 'fr', 20, 76, 1.15, a); if (c > 0) { reach(P, 'fl', .32, 1.0, .36, c); reach(P, 'fr', -.32, 1.0, .36, c); } P.wag = 26; P.cku = c; P.sq += .03 * c; F(P, { smile: 1, happy: c, wide: .2 * (a + b) }); X.at(.6, () => X.sfx('hm')); X.at(4, () => { X.sfx('shine'); X.icon('spark', 3); }); });
C('f_peek', '好奇觀察冰箱', '家具', { base: 'stand2', dur: 4.4 }, (P, t, X) => { const e = env(t, .3, .7, 3.7, 4.2), s = S1(t, .42); P.pitch += 16 * e; P.hh += .01; P.hy += 22 * s * e; P.hp += 9 * S1(t, .31) * e; P.hx += .04 * s * e; P.ny += .7 * S1(t, 6) * env(t, 1.4, 1.5, 2.4, 2.5); arm(P, 'fl', 70, 30, 1.2, e); P.wag = 22; P.look *= .1; F(P, { wide: .4 * e, smile: 1, O: .4 * env(t, .8, .9, 1.3, 1.5) }); X.at(1.4, () => X.sfx('sniff')); X.at(2.8, () => X.sfx('hello')); });
C('f_dj', '跟著音樂搖頭晃尾', '家具', { base: 'sit', dur: 8, loop: 1 }, (P, t, X) => { const b = beat(X), s = Math.sin(b * PI), h = Math.abs(Math.cos(b * PI)); P.hr += 13 * s; P.hp += 5 * h - 3; P.lean += 5 * s; P.sq += .025 * h; P.wag = 30; P.wf = 1.87; P.el += 5 * h; P.er += 5 * h; P.fl_y += .05 * Math.max(0, s); P.fr_y += .05 * Math.max(0, -s); F(P, { happy: 1, smile: 1 }); P.cku = .7; X.every(1.6, () => X.icon('note', 1), .3); });
C('f_tv', '坐著看電視', '家具', { base: 'sit', dur: 8, loop: 1 }, (P, t, X) => { const l = env(t % 8, 4, 4.2, 5.6, 6), w = env(t % 8, 1.8, 1.95, 3, 3.3); P.look = 0; P.hp -= 4; P.hr += 4 * S1(t, .13) + 6 * l; P.wag = 8 + 22 * l; P.hz += .03 * w; F(P, { wide: .4 * w, O: .5 * w, happy: l, laugh: l, smile: .5 }); P.el += 14 * w; P.er += 14 * w; X.every(8, () => X.sfx('giggle'), 4.2); });
C('f_window', '看窗外', '家具', { base: 'sit', dur: 8, loop: 1 }, (P, t, X) => { P.look = 0; P.hp -= 10 + 3 * S1(t, .17); P.hy += 16 * S1(t, .11); P.hr += 7 * S1(t, .09); P.wag = 10; P.wf = 1; P.tu += 6; F(P, { smile: .8 }); P.breath += .02; });
C('f_pack', '整理紀念品', '家具', { base: 'stand2', dur: 4.6 }, (P, t, X) => { const e = env(t, .1, .5, 4, 4.5), u = kf(t, [[.6, 0], [1.4, 1], [2.4, 1], [3.2, 0]]); P.pitch += 14 * e; hold2(P, .13, lerp(.36, .74, u), .42, e); X.prop('duck', { at: [0, lerp(.34, .80, u), .47], r: [0, 180 + 20 * S1(t, .6), 0], s: e }); P.hp += 14 * e * (1 - u) - 3 * u; P.look *= .1; P.wag = 18; P.hr += 8 * u; F(P, { smile: 1, happy: env(t, 1.6, 1.8, 2.4, 2.6) }); X.at(1.4, () => { X.sfx('squeak'); X.icon('heart', 1); }); });
C('f_daze', '托著臉發呆', '家具', { base: 'sit2', dur: 6, loop: 1 }, (P, t, X) => { const s = S1(t, 1 / 6); reach(P, 'fl', .22, .54, .32, 1, -20); reach(P, 'fr', -.22, .54, .32, 1, -20); P.hp += 5; P.hr += 7 * s; P.hh -= .015; P.gx += 4 * S1(t, .21); P.gy += 2.5; P.look = 0; P.cku = .7; F(P, { half: .45, flat: .5 }); P.wag = 4; X.every(6, () => X.sfx('sigh'), 2.5); });
C('f_write', '寫字', '家具', { base: 'sit2', dur: 6, loop: 1 }, (P, t, X) => { const w = env(t % 6, .2, .4, 4, 4.3), u = 1 - w; reach(P, 'fl', .20, .325, .34, 1, 0); reach(P, 'fr', -.10 + .05 * S1(t, 1.6) * w, .345 + .01 * S1(t, 5) * w + .20 * u, .38, 1, 0); X.prop('pen', { b: 'Accessory.Hand.R', at: [.02, -.09, .05], r: [150, 0, 24] }); P.look = 0; P.hp += 17 * w - 6 * u; P.hr += -4 * w + 12 * u; F(P, { smile: .6, blep: .7 * w }); X.every(.5, () => { if (w > .8) X.sfx('page'); }); });
C('f_paint', '打滾', '家具', { base: 'back', dur: 4.6, fade: .6 }, (P, t, X) => { const e = env(t, .2, .6, 4, 4.4), s = S1(t, .62); P.roll += 46 * s * e; P.px += .10 * s * e; P.hr += 14 * s * e; P.hy += 16 * s * e; const w = S1(t, 2.6); arm(P, 'fl', 92 + 14 * w, 26, 1.05); arm(P, 'fr', 92 - 14 * w, 26, 1.05); arm(P, 'hl', 78 - 16 * w, 24, .96); arm(P, 'hr', 78 + 16 * w, 24, .96); P.wag = 20; F(P, { happy: 1, laugh: 1 }); P.cku = 1; P.blush += .3; X.at(.3, () => X.sfx('giggle')); X.at(2.2, () => X.sfx('giggle')); X.every(1.2, () => X.icon('heart', 1), .7); });
C('f_ball', '玩小球', '家具', { base: 'stand', dur: 5 }, (P, t, X) => { const a = env(t, .3, .5, .55, .8), b = env(t, 1.8, 2.0, 2.05, 2.3), y = Math.abs(S1(t, .66, .06)) * env(t, .5, .6, 4.4, 4.9), x = .20 * S1(t, .33); X.prop('ball', { at: [x, .17 + .42 * y, .62], r: [t * 200, 0, t * 90] }); P.fl_y += .16 * a; P.fl_z += .14 * a; P.fr_y += .16 * b; P.fr_z += .14 * b; P.hy += 40 * x; P.hp += 8 - 20 * y; P.look = 0; P.lift += .05 * env(t, 3, 3.15, 3.25, 3.5); P.wag = 34; P.pitch -= 4 * y; F(P, { laugh: .8, smile: .4 }); P.cku = .8; X.every(.76, () => X.sfx('boing', 1.1), .6); X.at(3, () => X.sfx('bark')); });

/* ───────── 天氣與節日 ───────── */
C('w_rain', '撐傘聽雨', '天氣節日', { base: 'stand2', dur: 6, loop: 1 }, (P, t, X) => { const e = ease.io(clamp(t / .5)), s = S1(t, .33); reach(P, 'fl', .24, .80, .30, e, 0); X.prop('umbrella', { at: [.20 + .02 * s, .86, .30], r: [-6, t * 18, -8 + 4 * s], s: e * 1.5 }); reach(P, 'fr', -.42, .70 + .03 * S1(t, .5), .30, e * .8, -70); P.lean += 3 * s; P.hr -= 4 * s; P.hp -= 5; P.wag = 14; F(P, { smile: 1 }); X.every(.5, () => X.puff(1, 'splash')); });
C('w_snow', '接雪花', '天氣節日', { base: 'sit', dur: 5 }, (P, t, X) => { const y = kf(t, [[0, 1.0], [2.4, 0]]), c = env(t, 2.35, 2.42, 2.5, 2.8), h = env(t, 2.9, 3.1, 4.3, 4.7); X.prop('flakep', { at: [.10 * S1(t, .5) * y, 1.02 + .85 * y, .46], r: [0, 0, t * 90], s: t < 2.42 ? 1 : 0 }); P.look = 0; P.hp -= 27 * (1 - h) * env(t, 0, .4, 2.6, 3); P.hx += .05 * S1(t, .5) * y; F(P, { blep: t < 2.5 ? 1 : 0, tight: c, wide: .4 * (1 - h) * (t < 2.3 ? 1 : 0), happy: h, laugh: h }); P.hr += 8 * h; P.wag = 26 * h; P.el += 24 * c; P.er += 24 * c; P.sq -= .05 * c; X.at(2.42, () => { X.sfx('shine'); X.puff(8, 'snow'); }); X.at(3, () => X.sfx('giggle')); });
C('w_star', '對星星許願', '天氣節日', { base: 'sit2', dur: 6 }, (P, t, X) => { const e = env(t, .3, .8, 4.6, 5.2); reach(P, 'fl', .07, .50, .38, e, -40); reach(P, 'fr', -.07, .50, .38, e, -40); P.look *= 1 - e; P.hp -= 17 * (1 - env(t, 1.6, 2, 4, 4.4)) * e; F(P, { blink: env(t, 1.6, 2, 4, 4.4), smile: 1 }); P.blush += .2 * e; X.every(1, () => X.icon('star', 1), 1); X.at(4.4, () => X.sfx('shine')); });
C('w_cake', '吹生日蠟燭', '天氣節日', { base: 'sit', dur: 5.6 }, (P, t, X) => { const a = env(t, 1.0, 1.7, 1.8, 2.0), b = env(t, 1.95, 2.05, 2.5, 2.7), y = env(t, 2.9, 3.1, 5, 5.4); X.prop('cake', { at: [0, 0, .74], s: env(t, 0, .3, 5.2, 5.55) * 1.05, off: t > 2.15 ? 1 : 0 }); P.look = y; P.hp += 9 - 16 * a + 9 * b - 10 * y; P.hz += .07 * b - .03 * a; P.hh -= .05 * b; P.breath += .10 * a; P.ckl = P.ckr = a; P.lift += .10 * env(t % .8, .1, .3, .35, .55) * y; F(P, { U: a * .4 + b, happy: y, laugh: y }); P.wag = 34 * y; X.at(2.0, () => X.sfx('whoosh')); X.at(2.95, () => { X.sfx('done'); X.icon('star', 5); }); });
C('w_xmas', '聖誕小鈴鐺', '天氣節日', { base: 'stand2', dur: 4.8 }, (P, t, X) => { const b = t * 2, h = Math.abs(Math.sin(b * PI)), s = Math.sin(b * PI); X.prop('santa', HAT); P.lift += .05 * h; P.sq += .05 * h - .02; sway(P, s); arm(P, 'fl', 60, 66 + 30 * s, 1.4); arm(P, 'fr', 60, 66 - 30 * s, 1.4); P.hr += 9 * s; F(P, { happy: 1, laugh: 1 }); P.cku = 1; P.wag = 24; X.every(.5, i => { X.sfx('tick'); if (i % 2) X.icon(i % 4 === 1 ? 'star' : 'flake', 1); }); });

/* 播放器預設角度：有些動作從側面看才清楚；ox 讓躺姿置中 */
for (const [k, v] of Object.entries({ yo_down: -68, yo_cat: -68, yo_child: -40, mv_squat: -26, mv_calf: -20, mv_balance: -24, h_walk: 0, stretch: -60, co_bedwake: 0 })) if (CLIPS[k]) CLIPS[k].yaw = v;
for (const k in CLIPS) if (CLIPS[k].base === 'back' || CLIPS[k].base === 'side') CLIPS[k].ox = -.10;

/* 布嚕 BLUU · 聲音：全部即時合成，不用音檔。第一次觸碰畫面後才會出聲 */
const Snd = {
  c: null, on: true, bgm: false, tune: null, mv: .5,
  unlock() {
    if (Snd.c) { if (Snd.c.state === 'suspended') Snd.c.resume().catch(() => { }); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = Snd.c = new AC(); Snd.out = c.createGain(); Snd.out.gain.value = Snd.on ? .55 : 0; const cp = c.createDynamicsCompressor(); cp.threshold.value = -16; Snd.out.connect(cp); cp.connect(c.destination);
      Snd.mus = c.createGain(); Snd.mus.gain.value = Snd.mv; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; Snd.mus.connect(lp); const bg=c.createGain();bg.gain.value=.55;lp.connect(bg);bg.connect(cp);
      Snd.nb = null; if (Snd.tune) Snd.music(Snd.tune, 1);
    } catch (e) { Snd.c = null; }
  },
  mute(m) { Snd.on = !m; if (Snd.c) Snd.out.gain.setTargetAtTime(m ? 0 : .55, Snd.c.currentTime, .03); },
  tone(f0, f1, d, o = {}) {
    const c = Snd.c, t = o.t || c.currentTime + (o.at || 0), s = c.createOscillator(), g = c.createGain(); s.type = o.w || 'sine'; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d * (o.gl || 1));
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = f0 * .04; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + d + .1); }
    const v = (o.v || .2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + (o.a || .008)); g.gain.exponentialRampToValueAtTime(.0004, t + d); let last = s; if (o.bp) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = o.bp; b.Q.value = o.q || 2.5; s.connect(b); last = b; } last.connect(g); g.connect(o.to || Snd.out); s.start(t); s.stop(t + d + .05);
  },
  noise(d, f0, f1, o = {}) {
    // Most interface sounds are short tones. Build the shared noise
    // source only when an effect needs it, once per live audio context.
    if (!Snd.nb) {
      const c=Snd.c, n=c.sampleRate, b=c.createBuffer(1,n,n), data=b.getChannelData(0);
      for (let i=0;i<n;i++) data[i]=Math.random()*2-1;
      Snd.nb=b;
    }
    const c = Snd.c, t = o.t || c.currentTime + (o.at || 0), s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = Snd.nb; s.loop = true; b.type = o.ty || 'bandpass'; b.Q.value = o.q || 1; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v || .15, t + (o.a || .01)); g.gain.exponentialRampToValueAtTime(.0004, t + d); s.connect(b); b.connect(g); g.connect(o.to || Snd.out); s.start(t, Math.random() * .6); s.stop(t + d + .05);
  },
  fx: {
    boing: (S, k = 1) => { S.tone(260 * k, 560 * k, .22, { v: .16 }); S.tone(520 * k, 1100 * k, .14, { v: .04, w: 'triangle' }); },
    land: S => { S.tone(170, 80, .13, { v: .20 }); S.noise(.09, 700, 260, { v: .08 }); }, pop: (S, k = 1) => S.tone(420 * k, 950 * k, .08, { v: .16 }), step: S => { S.tone(190, 110, .06, { v: .055 }); S.noise(.04, 900, 400, { v: .022 }); },
    hm: S => { S.tone(430, 640, .24, { v: .13, w: 'triangle', bp: 900, q: 1.2, a: .03 }); }, hello: S => { S.tone(560, 760, .14, { v: .15, w: 'triangle', bp: 1100, q: 1 }); S.tone(700, 520, .22, { v: .15, w: 'triangle', bp: 1000, q: 1, at: .15 }); },
    bark: S => { for (const a of [0, .17]) { S.tone(620, 300, .11, { v: .20, w: 'sawtooth', bp: 900, q: 1.4, at: a }); S.noise(.07, 1400, 600, { v: .07, at: a }); } }, squeak: S => S.tone(820, 1250, .13, { v: .11, w: 'triangle', a: .02 }), honk: S => { S.tone(360, 300, .12, { v: .16, w: 'square', bp: 700, q: 2 }); S.tone(480, 400, .10, { v: .10, w: 'square', bp: 900, q: 2, at: .11 }); },
    giggle: S => { for (let i = 0; i < 4; i++) S.tone(760 + (i % 2) * 140, 620 + (i % 2) * 120, .09, { v: .12, w: 'triangle', bp: 1200, q: 1, at: i * .11 }); }, hmph: S => { S.tone(420, 260, .22, { v: .16, w: 'sawtooth', bp: 620, q: 1.8, a: .02 }); S.noise(.14, 1200, 700, { v: .05, at: .02 }); },
    yawn: S => S.tone(520, 210, 1.2, { v: .13, w: 'triangle', bp: 700, q: 1, a: .3 }), sigh: S => { S.noise(.7, 900, 350, { v: .045, a: .15 }); S.tone(400, 240, .5, { v: .05, w: 'triangle', a: .1 }); }, stretch: S => S.tone(330, 620, .8, { v: .08, w: 'triangle', bp: 800, a: .2 }), purr: S => { for (let i = 0; i < 6; i++) S.tone(150, 130, .07, { v: .05, w: 'triangle', at: i * .08 }); },
    dream: S => { S.tone(620, 700, .16, { v: .05, w: 'triangle' }); S.tone(700, 560, .2, { v: .05, w: 'triangle', at: .18 }); }, sniff: S => { for (const a of [0, .16, .30]) S.noise(.09, 2400, 3600, { v: .045, at: a }); }, sneeze: S => { S.noise(.18, 3200, 900, { v: .16 }); S.tone(700, 360, .16, { v: .12, w: 'sawtooth', bp: 1100 }); }, pant: S => S.noise(.12, 1600, 1100, { v: .03, a: .04 }),
    flap: S => { for (let i = 0; i < 6; i++) S.noise(.06, 700, 320, { v: .10, at: i * .085 }); }, flick: S => S.noise(.06, 1200, 500, { v: .10 }), pat: S => S.noise(.07, 500, 260, { v: .10 }), rustle: S => S.noise(.35, 2600, 1500, { v: .03, a: .08 }), squish: S => { S.tone(240, 110, .3, { v: .13 }); S.noise(.25, 500, 220, { v: .06 }); },
    tap: S => S.tone(660, 780, .05, { v: .06 }), ok: S => { [523, 659, 784].forEach((f, i) => S.tone(f, f, .26, { v: .10, w: 'triangle', at: i * .08 })); }, done: S => { [523, 659, 784, 1047].forEach((f, i) => S.tone(f, f, .5, { v: .11, w: 'triangle', at: i * .11 })); }, tick: S => S.tone(980, 940, .05, { v: .07, w: 'triangle' }), ding: S => { for (const a of [0, .28, .56]) { S.tone(1320, 1318, .5, { v: .13, at: a }); S.tone(2640, 2636, .3, { v: .04, at: a }); } },
    chop: S => { S.noise(.04, 1800, 900, { v: .12 }); S.tone(260, 170, .05, { v: .10 }); }, sizzle: S => S.noise(1.0, 5200, 4600, { v: .035, a: .08, q: .6 }), stir: S => { S.noise(.18, 900, 1500, { v: .03 }); S.tone(1500, 1450, .05, { v: .02 }); }, splash: S => S.noise(.4, 1700, 700, { v: .09, q: .7 }), water: S => S.noise(.9, 2200, 1900, { v: .045, a: .1, q: .5 }), clink: S => { S.tone(2100, 2080, .18, { v: .06 }); S.tone(3200, 3180, .1, { v: .03 }); }, crack: S => { S.noise(.03, 3200, 1800, { v: .12 }); S.tone(320, 180, .1, { v: .06, at: .06 }); }, bubble: S => { for (let i = 0; i < 3; i++) S.tone(rnd(260, 420), rnd(520, 760), .07, { v: .035, at: i * .13 }); }, page: S => S.noise(.18, 3800, 2200, { v: .05, a: .05 }), door: S => { S.tone(180, 140, .16, { v: .10 }); S.noise(.12, 500, 300, { v: .06, at: .08 }); }, shine: S => { [1047, 1319, 1568, 2093].forEach((f, i) => S.tone(f, f, .3, { v: .045, at: i * .06 })); }, whoosh: S => S.noise(.35, 500, 1800, { v: .06, a: .12, q: .8 })
  },
  play(n, k) { if (!Snd.c || !Snd.on || Snd.c.state !== 'running') return; const now = performance.now(); if (Snd['_' + n] && now - Snd['_' + n] < 45) return; Snd['_' + n] = now; const f = Snd.fx[n]; if (f) f(Snd, k); },
  /* —— 簡短循環樂曲 —— 音階以半音表示，0＝C4 */
  songs: {
    home: { bpm: 84, bars: 4, ch: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], mel: [12, , 16, , 19, , 16, , 12, , 16, , 21, , 19, , 17, , 16, , 12, , 9, , 14, , 11, , 7, , , ,], v: .07 },
    dance: { bpm: 112, bars: 4, drum: 1, ch: [[0, 4, 7], [5, 9, 12], [-3, 0, 4], [-5, -1, 2]], mel: [12, 12, , 16, , 19, , 16, 17, 17, , 21, , 24, , 21, 12, , 16, 19, , 16, 12, , 14, , 11, 14, 19, , 14, ,], v: .10 },
    calm: { bpm: 62, bars: 4, pad: 1, ch: [[0, 7, 12], [-3, 4, 9], [-7, 0, 5], [-5, 2, 7]], mel: [, , 19, , , , 16, , , , 14, , , , 12, , , , 16, , , , 21, , , , 19, , , , , ,], v: .055 },
    cook: { bpm: 96, bars: 4, drum: .5, ch: [[0, 4, 9], [2, 5, 9], [-5, -1, 2], [0, 4, 7]], mel: [12, , 16, 14, , 12, 9, , 14, , 17, 16, , 14, 9, , 11, , 14, 19, , 17, 14, , 16, , 12, , 7, , , ,], v: .075 }
  },
  music(n, force) {
    if (Snd.tune === n && !force) return; Snd.tune = n; clearInterval(Snd.iv); Snd.iv = null; if (!n || !Snd.c) return; const S = Snd.songs[n], c = Snd.c, st = 60 / S.bpm / 2; Snd.t0 = c.currentTime + .08; Snd.step = 0; Snd.bps = S.bpm / 60; const hz = k => 261.63 * Math.pow(2, k / 12);
    const sched = () => {
      if (document.hidden) { if (c.currentTime > Snd.t0 + (Snd.step + 8) * st) Snd.t0 = c.currentTime - Snd.step * st; if (document.hidden) { return; } }
      while (Snd.t0 + Snd.step * st < c.currentTime + .22) {
        const i = Snd.step % 32, t = Math.max(Snd.t0 + Snd.step * st, c.currentTime + .005), ch = S.ch[i >> 3], m = S.mel[i], to = Snd.mus;
        if (m !== undefined) { Snd.tone(hz(m), hz(m), .55, { t, v: S.v, w: 'triangle', to }); Snd.tone(hz(m + 12), hz(m + 12), .22, { t, v: S.v * .35, to }); }
        if (S.pad) { if (i % 8 === 0) for (const k of ch) Snd.tone(hz(k), hz(k), st * 8.5, { t, v: .045, a: .8, to }); } else if (i % 4 === 2) for (const k of ch) Snd.tone(hz(k), hz(k), .24, { t, v: .030, to }); if (i % 4 === 0 && !S.pad) Snd.tone(hz(ch[0] - 12), hz(ch[0] - 12), .38, { t, v: .10, to });
        if (S.drum) { if (i % 4 === 0) Snd.tone(140, 48, .14, { t, v: .20 * S.drum, to }); if (i % 4 === 2) Snd.noise(.07, 2400, 1600, { t, v: .07 * S.drum, to }); Snd.noise(.03, 8000, 7000, { t, v: .022 * S.drum, to }); } Snd.step++;
      }
    }; Snd.iv = setInterval(sched, 60); sched();
  },
  /* 目前拍子（舞蹈動作用來對拍）；沒播音樂時用一般時間 */
  beat() { return Snd.c && Snd.tune && Snd.c.state === 'running' ? Math.max(0, Snd.c.currentTime - Snd.t0) * Snd.bps : performance.now() / 1000 * 1.8; },
  /* 說話的嘰嘰聲 */
  babble(i) { if (!Snd.c || !Snd.on || Snd.c.state !== 'running') return; const f = [540, 610, 680, 580, 740, 640][i % 6] * rnd(.95, 1.06); Snd.tone(f, f * rnd(.86, 1.14), .085, { v: .085, w: 'triangle', bp: f * 1.7, q: 1 }); }
};
window.Snd = Snd;

/* 布嚕 BLUU · 世界：光線與天氣、鏡頭、道具、立體圖示、粒子、點選判定與每格繪製 */
const mixEnv = (a, b, t, o = {}) => { for (const k in b) { const x = a[k], y = b[k]; if (typeof y === 'number') o[k] = x === undefined ? y : x + (y - x) * t; else if (Array.isArray(y) && typeof y[0] === 'number') o[k] = x && x.length === y.length ? y.map((v, i) => x[i] + (v - x[i]) * t) : y.slice(); else o[k] = y; } return o; };
const css3 = h => hex(h);
/* 室內三個時段 */
const ROOM_ENV = {
  day: { sun: [-.42, 1.0, .78], sunC: [1.30, 1.20, 1.04], sky: [.62, .66, .72], gnd: [.50, .43, .37], rim: [.60, .64, .72], top: css3('#e6eef8'), mid: css3('#f3ece4'), bot: css3('#eedfce'), winC: [.62, .52, .36], winD: [.35, .75, -1], expo: 1, bloom: .42, vig: .20, lampK: 0, skyTop: css3('#8ec5f0'), skyBot: css3('#e2f2fb'), stars: 0, orbA: 1, orbCol: css3('#fff3c4'), cloud: .9 },
  dusk: { sun: [-.62, .72, .70], sunC: [1.36, .92, .64], sky: [.54, .49, .62], gnd: [.46, .34, .31], rim: [.72, .52, .48], top: css3('#d9c3d8'), mid: css3('#f4d3bd'), bot: css3('#e9bfa2'), winC: [1.15, .52, .22], winD: [.55, .42, -1], expo: 1, bloom: .52, vig: .26, lampK: .75, skyTop: css3('#8f8fc9'), skyBot: css3('#ffc79a'), stars: .15, orbA: 1, orbCol: css3('#ffd9a0'), cloud: .7 },
  night: { sun: [-.42, 1.0, .78], sunC: [.26, .31, .48], sky: [.23, .27, .43], gnd: [.17, .16, .23], rim: [.30, .38, .62], top: css3('#27304a'), mid: css3('#36405f'), bot: css3('#2b3350'), winC: [.10, .15, .32], winD: [.30, .80, -1], expo: 1.08, bloom: .75, vig: .34, lampK: 1, skyTop: css3('#1f2b52'), skyBot: css3('#4a5b93'), stars: 1, orbA: 1, orbCol: css3('#fff6d8'), cloud: .18 }
};
/* 戶外 */
const PARK_ENV = {
  day: { sun: [-.55, 1.0, .62], sunC: [1.42, 1.32, 1.10], sky: [.62, .74, .88], gnd: [.44, .50, .36], rim: [.60, .68, .74], top: css3('#83c0ee'), mid: css3('#dff1fa'), bot: css3('#bfe0a4'), hor: .46, winC: [0, 0, 0], expo: 1, bloom: .35, vig: .16, lampK: 0, stars: 0, fog: [...hexLin('#dcf0f7'), .92], fogR: [10, 26], orbA: .9, orbCol: css3('#fff5cf') },
  dusk: { sun: [-.80, .55, .50], sunC: [1.50, .92, .58], sky: [.58, .52, .68], gnd: [.44, .38, .32], rim: [.86, .58, .46], top: css3('#8a86c6'), mid: css3('#ffd0a6'), bot: css3('#c9b98a'), hor: .46, winC: [0, 0, 0], expo: 1, bloom: .5, vig: .24, lampK: .8, stars: .1, fog: [...hexLin('#fbcfab'), .92], fogR: [9, 25], orbA: 1, orbCol: css3('#ffdca4') },
  night: { sun: [-.4, 1.0, .6], sunC: [.34, .42, .66], sky: [.24, .30, .50], gnd: [.16, .20, .24], rim: [.36, .46, .74], top: css3('#1a2447'), mid: css3('#42548c'), bot: css3('#2d4150'), hor: .46, winC: [0, 0, 0], expo: 1.12, bloom: .8, vig: .32, lampK: 1, stars: 1, fog: [...hexLin('#3d4e84'), .9], fogR: [9, 24], orbA: 1, orbCol: css3('#fff6d8') }
};
const FOV = 27 * DEG;

const W = {
  ok: false, scene: 'home', zone: 'living', tod: 'day', todAuto: true, weather: 'clear', party: 0, env: null, props: {}, req: {}, icons: [], pts: [], outfit: { hat: '', face: '', neck: '', back: '' }, chef: false, wetK: 0,
  cam: { t: [0, .8, .3], yaw: 0, pitch: 9 * DEG, w: 3, h: 2.6 }, goal: null, orbit: { y: 0, p: 0, ty: 0, tp: 0, idle: 9 }, follow: 1, fade: 0, fadeT: 0, turn: 0, bones: false, wire: 0, slow: 0, lowP: false, focusA: true, hidden: false, time: 0, frames: 0,

  init(canvas, o = {}) {
    const steps = W.prepare(canvas, o);
    return o.pump ? o.pump(steps) : runSetup(steps);
  },
  *prepare(canvas, o) {
    if (!G.init(canvas,o.beforeShaders,o.context,true)) return false;
    W.canvas = canvas;
    // The responsive stage allocates its full render targets at the actual
    // display dimensions. Offline synchronous tools can draw immediately.
    if (!o.pump && !(G.w > 0)) G.resize(canvas.width || 300, canvas.height || 300);
    yield 'renderer';
    const S = W.skin = yield* stageSkin(o.h || .0235, true);
    yield 'skin';
    yield* G.uniforms();
    W.face = G.mesh(yield* stageFace(), true);
    BLUU._b = neutralFace(BLUU.face);
    BLUU.face = { count: W.face.nv };
    W.tri = (S.mb.n + S.mh.n + S.me.n + W.face.n) / 3 | 0;
    yield 'expression';
    yield* stageProps(onDemandProp);
    yield 'accessory';
    buildProps2(onDemandProp);
    yield 'accessory';
    buildKeepsakes(onDemandProp);
    buildTravelKit(onDemandProp);
    // Only simplify scenery on software renderers. Never let this setting
    // affect health widgets that can run between two pieces of the room.
    const rooms = stageHouse(o.streamRooms);
    for (;;) {
      let item;
      Geo.scenery = G.software;
      try { item = rooms.next() } finally { Geo.scenery = false }
      if (item.done) break;
      yield item.value;
    }
    if(window.BluuStudio)BluuStudio.build(onDemandProp); for (const k in PROPS) if (k === 'mixbowl') PROPS.mixwater = [PROPS[k][0], Object.assign({ tint: [.62, .84, .96, .92] }, PROPS[k][1])];
    const A = W.A = new Actor(); A.face = W.face; A.X.prop = W.prop; A.X.icon = W.icon; A.X.sfx = (n, k) => Snd.play(n, k); A.X.puff = W.puff; A.onStep = (q, k) => { Snd.play('step'); if (k === 'run') W.puff(2, 'dust', [q.x, q.y - .05, q.z]); if (W.scene === 'park' && W.onStepPark) W.onStepPark(q); };
    W.boneM = mk(g => { g.lathe([0, 0, 0], [[0, 0], [.021, .16], [0, 1]], '#ffb347', { seg: 6, emi: .8 }); g.ball([0, 0, 0], .020, '#ffffff', { emi: .9, seg: 8 }); });
    W.autoTime(); W.env = mixEnv({}, W.wantEnv(), 1); W.skyKey = ''; W.goal = Object.assign({}, W.cam); W.ok = true; return true;
  },
  autoTime() { if (!W.todAuto) return; const h = new Date().getHours() + new Date().getMinutes() / 60; W.tod = h >= 6 && h < 16.7 ? 'day' : h >= 16.7 && h < 18.8 ? 'dusk' : 'night'; },
  wantEnv() {
    const e = Object.assign({}, (W.scene === 'park' ? PARK_ENV : ROOM_ENV)[W.tod]); const wet = W.weather === 'rain', sn = W.weather === 'snow';
    if (wet || sn) { const k = wet ? .68 : .84; e.sunC = e.sunC.map(v => v * k); e.winC = e.winC.map(v => v * .25); e.orbA = 0; e.stars *= .1; e.cloud = 1; const g = W.tod === 'night' ? .30 : .74, gy = v => v.map((c, i) => lerp(c, [g, g * 1.03, g * 1.08][i], sn ? .35 : .5)); if (e.skyTop) { e.skyTop = gy(e.skyTop); e.skyBot = gy(e.skyBot); } if (W.scene === 'park') { e.top = gy(e.top); e.mid = gy(e.mid); e.fog = [...lin(e.mid), .94]; if (sn) { e.sky = e.sky.map(v => v * 1.08); e.gnd = [.58, .62, .70].map(v => v * (W.tod === 'night' ? .4 : 1)); } } }
    return e;
  },

  /* —— 道具：動作每一格宣告要用什麼，沒宣告就自動縮小消失 —— */
  prop(id, s) { W.req[id] = s || {}; },
  propMat(st, k) {
    const s = st.s, R = W.A.rig, r = s.r || [0, 0, 0], sc = (s.s === undefined ? 1 : s.s), S = (sc.length ? sc : [sc, sc, sc]).map(v => Math.max(v * k, .0001)); let q = Q.ypr(r[1] * DEG, r[0] * DEG, r[2] * DEG); if (s.tilt) q = Q.mul(q, Q.z(-s.tilt * DEG)); if (s.spin) q = Q.mul(Q.mul(Q.y((r[1]) * DEG), Q.x(r[0] * DEG)), Q.y(s.spin * DEG));
    const at=s.at||[0,0,0];
    if(s.b)return R.attach(s.b,at,q,S);
    if(s.world){
      const m=M.trs(at,q,S);
      // Squash normal to the rug, independent of the toy's spin.
      if(s.squeeze){
        const sy=1-clamp(s.squeeze,0,.25),xz=1/Math.sqrt(sy);
        for(let j=0;j<12;j+=4){m[j]*=xz;m[j+1]*=sy;m[j+2]*=xz}
      }
      return m
    }
    const o=R.root,local=M.trs(at,q,S);
    if(s.grip&&R.wearingCoat&&window.BluuTailor){
      if(s.grip==='crate'){
        // 紙箱由底部升起。四壁的寬度和深度固定，縮放不穿過肩膀。
        local[0]=1.34;local[10]=1.59;local[5]=Math.min(1.011,S[1]);
        local[13]=.004+.26*local[5];local[14]=.064
      }else{
        if(s.grip==='disc'){
          BluuTailor.catchDisc(local,R,at,q,S,r[1]*DEG)
        }else if(s.grip==='pillow'){
          // 枕頭跟著兩爪的高低與遠近傾斜。
          const l=BluuTailor.pawPoint(R,24),p=BluuTailor.pawPoint(R,52);
          const mid=V.lerp(l,p,.5),turn=Q.from([1,0,0],V.norm(V.sub(l,p)));
          local.set(M.trs([mid[0],Math.max(.242,mid[1]-.055),mid[2]+.054],Q.mul(turn,q),S))
        }else if(s.grip==='clocklet'){
          const palm=BluuTailor.pawPoint(R,52);
          local[12]=palm[0]+.090;
          local[13]=palm[1]+.128;
          local[14]=palm[2]+.058
        }else if(s.grip==='postcard')local[14]-=.044;
        BluuTailor.grasp(local,s.grip,R)
      }
    }
    return M.mul(M.trs([o.x,o.y+(s.lift?R.lift||0:0),o.z],Q.y(o.yaw)),local);
  },
  stepProps(dt) {
    const P = W.props, R = W.A.rig, o = window.BluuModes?.outfit(W.outfit) || W.outfit, q = W.req;
    // Resolve a catch against the post-IK wrist positions for this frame,
    // including the current jacket cuffs. A clip's raw pose predates IK.
    if(q.ball?.seat)q.ball.seat(R,q.ball);
    const training=Brain.cur?.o?.tag==='coach';
    if(training)W.prop('sportsBand',HAT);
    if(window.BluuStudio)BluuStudio.dress(training?{coat:'sport'}:W.chef?{coat:'chef'}:o,false);
    if (!training && o.hat && !q.nurse && !q.santa && !q.sleepcap && !W.chef) { if (o.hat === 'sleepcap') W.prop('sleepcap'); else W.prop(o.hat, HAT); } if (W.chef && !q.santa) W.prop('chefhat', HAT); if (o.face && !q.glasses) W.prop(o.face, FACE); if (o.back && !q.backpack && o.back !== 'cape') W.prop(o.back, BACK); if (q.backpack) { /* 四腳著地時背包往屁股挪、縮小一點，不頂到後腦 */ const k = clamp(((W.A.pose || {}).pitch || 0) / 84); q.backpack = Object.assign({}, q.backpack, { at: [0, -.115 * k, .015 * k], s: 1 - .34 * k }); } if (o.neck&&!training) W.prop(o.neck);
    if(W.jacket&&window.BluuTailor)BluuTailor.fit(R,W.jacket.key);
    if(training||W.chef)delete q.backpack;
    if(training)delete q.glasses;
    /* 仰躺、翻滾與蜷睡期間收起壓在地板的背包與硬帽子。 */
    const pose=W.A.posture, lying=['side','back','curl'].includes(pose);
    if (lying) {
      for(const id of ['backpack','straw','crown','nurse','santa','chefhat','glasses','scarf','bow']) delete q[id];
    }
    if(W.A.sleep>.45||['rest','lie','flop'].includes(pose)) {delete q.glasses;delete q.scarf;delete q.bow;delete q.backpack}
    for(const id of ['duckHat','berryHat','moonHat','railHat','sproutHat','acornHat','picnicHat']){
      if(!q[id])continue;
      if(training||lying||W.A.sleep>.45||['lie','rest','flop'].includes(pose))delete q[id];
      else q[id]={...q[id],at:[0,id==='sproutHat'?0:id==='moonHat'?-.039:-.028,0]}
    }
    if (q.glasses) {
      const ck=Math.max(W.A.pose.ckl||0,W.A.pose.ckr||0);
      q.glasses={...q.glasses,at:[0,0,.018+.020*ck]};
    }
    if (q.backpack) {
      // 四足時後腦接近背部，捲毯與上緣沿背脊滑向後腰，不把背包推到空中。
      const offset=q.backpack.at.slice(),qBack=R.q[BI['Accessory.Back']];
      const A=R.at('Accessory.Back'),f=R.s[BI['Accessory.Back']].map(v=>clamp(v,.8,1.25));
      const low=clamp(((W.A.pose||{}).pitch||0)/80);
      offset[1]-=.040+.006*low;offset[2]-=(W.jacket?.057:.038)+.008*low;
      const scale=q.backpack.s*=.815-.024*low;
      const inv=Q.inv(R.qh),s=R.s[BI.Head];
      for(let n=0;n<4;n++){
       let shift=0;
       for(const [px,py,pz,r] of [[0,.246,-.1,.079],[-.16,.246,-.1,.076],[.16,.246,-.1,.076],[0,.162,-.014,.055],[-.128,.16,.02,.045],[.128,.16,.02,.045]]){
        const p=V.mad(offset,[px,py,pz],scale);
        const world=V.add(A,Q.rot(qBack,[p[0]*f[0],p[1]*f[1],p[2]*f[2]]));
        const v=Q.rot(inv,V.sub(world,R.hc));
        const d=headSDF(v[0]/s[0],v[1]/s[1],v[2]/s[2]);
        shift=Math.max(shift,r*scale+.007-d)
       }
       if(shift<.001)break;
       offset[1]=Math.max(-.318,offset[1]-Math.min(.083,shift*1.36));
       offset[2]=Math.max(-.077,offset[2]-Math.min(.004,shift*.095));
      }
      q.backpack.at=offset;
    }
    for (const id in q) { const p = P[id] || (P[id] = { k: 0, v: 0 }); p.s = q[id]; p.on = 1; } R.brim = !!q.moonHat || !!q.railHat || !!q.straw || (P.straw && P.straw.k > .05); R.useCap = !!q.sleepcap || (P.sleepcap && P.sleepcap.k > .05); R.wearingCoat=!!W.jacket;if(R.wearingCoat){
      const cut=BluuTailor.cuts[W.jacket.key];
      R.neckTrim=q.scarf||P.scarf?.k>.35?2:q.bow||P.bow?.k>.35?1:0;
      R.cuffRatio=cut[0];R.cuffHem=cut[1];R.cuffLoose=cut[2];R.cuffFlare=cut[3];
      R.cuffFold=BluuTailor.foldDepth(cut[4]);
      R.chestTrim=['petal','jersey','sailor','cape'].includes(cut[4])?.079:0
    } R.clothesOn=R.wearingCoat||!!q.backpack; R.useScarf = !R.wearingCoat&&(!!q.scarf || (P.scarf && P.scarf.k > .05));
    for (const id in P) { const p = P[id], T = p.on ? 1 : 0; if (p.s.now) p.k = T; else { p.v += ((T - p.k) * 420 - p.v * (T ? 24 : 40)) * dt; p.k += p.v * dt; } p.on = 0; if (!T && p.k < .02) delete P[id]; }
    W.req = {};
  },
  drawProps(L) {
    for (const id in W.props) {
      const p = W.props[id];
      if(W.jacket&&(id==='bow'||id==='scarf')){
        // 有衣領時，將配件別在前襟，讓肩縫與袖子自由活動。
        if(p.k>.35)L.push(BluuTailor.neckPiece(W.jacket.key,id));
        continue
      }
      const parts = PROPS[p.s.id || id.replace(/\d+$/, '')] || PROPS[id]; if (!parts) continue; const k = clamp(p.k, .001, 1.3); let w = null;
      for (let i = 0; i < parts.length; i++) { const a = parts[i]; if (a.skin) { if (p.k > .35) L.push({ m: a.m, soft: 0, bump: .5 }); continue; } if (p.s.off && i === parts.length - 1) continue; w = w || W.propMat(p, k * (a.k || 1)); L.push(Object.assign({}, a, { w, bump: a.bump === undefined ? .5 : a.bump }, p.s.tint && i === 1 ? { tint: [.62, .84, .96, .92] } : null)); }
    }
  },

  /* —— 飄起來的立體圖示 —— */
  icon(t, n = 1) { const h = W.A.rig.hc || [0, 1.2, 0]; for (let i = 0; i < n; i++) { const a = rnd(-1, 1), z = t === 'z'; W.icons.push({ t, p: [h[0] + (z ? .42 : a * .42), h[1] + .40 + rnd(.12), h[2] + .12], v: [a * .28 + (z ? .16 : 0), rnd(.34, .56), rnd(-.05, .12)], a: 0, l: rnd(1.3, 1.9) * (z ? 1.5 : 1), s: (z ? .15 : .125) * rnd(.85, 1.15) * (t === 'ask' || t === 'bang' ? 1.7 : 1), r: rnd(-.4, .4), w: rnd(-1, 1), at: -i * .09 }); } },
  stepIcons(dt, L) {
    const cy = Math.atan2(W.eye[0] - W.look[0], W.eye[2] - W.look[2]);
    W.icons = W.icons.filter(o => { o.at += dt; if (o.at < 0) return true; o.a += dt; if (o.a > o.l) return false; const u = o.a / o.l; for (let k = 0; k < 3; k++) o.p[k] += o.v[k] * dt; o.v[0] *= 1 - dt * .8; o.v[1] *= 1 - dt * .55; const k = ease.back(clamp(u / .16)) * (1 - ease.i(clamp((u - .72) / .28))), b = { petal: 1, flake: 1, drop: 1 }[o.t]; if (b) o.v[1] -= dt * .55; const ic = ICONS[o.t]; if (ic) L.push({ m: ic.m, w: M.trs(o.p, Q.mul(Q.y(cy + Math.sin(o.a * 2.4 + o.r * 9) * .5), Q.z(o.r * (b ? 3 : 1) + Math.sin(o.a * 3) * .12 + (b ? o.a * o.w : 0))), Math.max(o.s * k, .0001)), cast: 0, bump: .2 }); return true; });
  },

  /* —— 粒子 —— */
  puff(n = 6, kind = 'dust', at) {
    const A = W.A, r = A.root, w = (x, y, z) => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw); return [r.x + x * c + z * s, r.y + y, r.z - x * s + z * c]; }, h = A.rig.hc || [r.x, 1.2, r.z], P = W.pts, add = o => { if (P.length < 620) P.push(o); };
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU), c = Math.cos(a), s = Math.sin(a);
      if (kind==='soda') add({p:w(c*.52,.09,s*.35),v:[c*.34,rnd(.76,1.25),s*.36],g:-.29,d:.55,l:rnd(.9,1.9),s:rnd(.04,.12),gs:.025,c:[.50,.85,1],a:.75,k:0});
      if (kind === 'dust') { const p = at ? at.slice() : [r.x + c * .28, r.y + .05, r.z + s * .24]; add({ p, v: [c * .5, rnd(.15, .4), s * .4], g: -.2, d: 3, l: rnd(.35, .6), s: rnd(.05, .10), gs: .10, c: [1, .96, .90], a: .38, k: 0 }); }
      if (kind === 'air') { const p = V.add(h, Q.rot(A.rig.qh, [.05 * c, -.28, .48])), v = Q.rot(A.rig.qh, [c * .3, s * .25 - .1, rnd(.8, 1.4)]); add({ p, v, g: 0, d: 4, l: rnd(.4, .7), s: .05, gs: .14, c: [1, 1, 1], a: .45, k: 0 }); }
      if (kind === 'water') add({ p: [h[0] + c * .3, h[1] - .3 + rnd(.4), h[2] + s * .3], v: [c * rnd(1.2, 2.4), rnd(.6, 2), s * rnd(1, 2)], g: 6, d: .4, l: .8, s: rnd(.014, .03), gs: 0, c: [.72, .88, 1], a: .9, k: 1 });
      if (kind === 'splash') add({ p: w(rnd(-.14, .14), .84, .46 + rnd(-.08, .08)), v: [c * .5, rnd(.7, 1.3), s * .4], g: 5, d: .3, l: .5, s: rnd(.010, .020), gs: 0, c: [.74, .90, 1], a: .9, k: 1 });
      if (kind === 'steam' || kind === 'steam2') add({ p: w(rnd(-.12, .12) + (kind === 'steam2' ? -.24 : 0), .86, .48 + rnd(-.06, .06)), v: [rnd(-.05, .05), rnd(.22, .36), 0], g: -.05, d: .4, l: rnd(1.2, 1.9), s: .06, gs: .10, c: [1, 1, 1], a: .22, k: 0 });
      if (kind === 'salt') add({ p: w(.17 + rnd(-.03, .03), .95, .50), v: [rnd(-.08, .02), -.2, 0], g: 2.4, d: .2, l: .42, s: .008, gs: 0, c: [1, 1, 1], a: 1, k: 1 });
      if (kind === 'pour') add({ p: w(-.02 + rnd(-.012, .012), .74, .72), v: Q.rot(Q.y(r.yaw), [rnd(-.05, .05), .1, .55]), g: 5, d: .1, l: .6, s: rnd(.013, .02), gs: 0, c: [.66, .86, 1], a: .9, k: 1 });
      if (kind === 'snow') add({ p: V.add(h, [c * .1, -.15, .45 + s * .1]), v: [c * .5, s * .5 + .2, rnd(.2)], g: .6, d: 1.5, l: .8, s: .02, gs: 0, c: [1, 1, 1], a: 1, k: 4 });
      if (kind === 'confetti') add({ p: [r.x + rnd(-1.4, 1.4), r.y + 2.6 + rnd(.6), r.z + rnd(-.5, .8)], v: [rnd(-.3, .3), rnd(-.4, -.1), rnd(-.2, .2)], g: .5, d: .9, l: rnd(2.2, 3.4), s: rnd(.022, .036), gs: 0, c: pick([[1, .62, .56], [1, .84, .50], [.55, .74, .95], [.68, .86, .66]]), a: 1, k: 1, sp: rnd(-6, 6), y: .5 });
    }
  },
  stepPts(dt) {
    const F = G.fx; F.length = 0; W.pts = W.pts.filter(o => { o.l0 = o.l0 || o.l; o.l -= dt; if (o.l <= 0) return false; const k = Math.exp(-o.d * dt); for (let i = 0; i < 3; i++) { o.v[i] *= k; o.p[i] += o.v[i] * dt; } o.v[1] -= o.g * dt; o.s += o.gs * dt; if (o.sp) o.r = (o.r || 0) + o.sp * dt; if (o.p[1] < W.A.root.y * 0 + .01 && o.g > 0) { o.p[1] = .01; o.v = [0, 0, 0]; } const u = o.l / o.l0; F.push({ p: o.p, s: o.s, c: o.c, a: o.a * Math.min(1, u * 2.5) * Math.min(1, (1 - u) * 12 + (o.gs ? 0 : 1)), k: o.k, r: o.r, y: o.y }); return true; });
    /* 雨雪與光塵 */
    const w = W.weather, park = W.scene === 'park', f = W.look, t = W.time;
    if (w === 'rain' || w === 'snow') { const n = park ? 260 : 110, sn = w === 'snow'; for (let i = 0; i < n; i++) { const h1 = (i * .618034) % 1, h2 = (i * .754877) % 1, h3 = (i * .569841) % 1, sp = sn ? .55 + h3 * .4 : 5.5 + h3 * 2, H = park ? 4.2 : 2.4, y = H - ((t * sp + h1 * H * 7) % H); let x, z; if (park) { x = f[0] + (h2 - .5) * 9 + (sn ? Math.sin(t * .9 + i) * .25 : 0); z = f[2] + (h3 - .62) * 7; } else { x = f[0] + (h2 - .5) * 8; z = -2.42 - h3 * .5; } const by = park ? y : y + .95; F.push(sn ? { p: [x, by, z], s: .020 + h1 * .022, c: [1, 1, 1], a: .95, k: 1 } : { p: [x, by, z], s: .006, c: [.80, .90, 1], a: .55, k: 3, y: 22 }); } }
    else if (!park && W.tod !== 'night') { for (let i = 0; i < 16; i++) { const a = i * 2.4, x = f[0] + Math.sin(a) * 2.2 + Math.sin(t * .13 + i) * .3, y = .5 + ((i * .37 + t * .025) % 1) * 1.9, z = -.8 + Math.cos(a) * 1.1; F.push({ p: [x, y, z], s: .009, c: [1, .97, .86], a: .35 * (.5 + .5 * Math.sin(t * .8 + i * 1.7)), k: 0 }); } }
    else if (park && W.tod === 'night') { for (let i = 0; i < 26; i++) { const x = f[0] + Math.sin(i * 2.4 + t * .11) * (1.4 + (i % 5) * .6), y = .35 + .5 * (.5 + .5 * Math.sin(t * .5 + i)), z = f[2] - .6 + Math.cos(i * 1.9 + t * .13) * 2; F.push({ p: [x, y, z], s: .055, c: [1, .95, .55], a: Math.pow(.5 + .5 * Math.sin(t * 1.3 + i * 2.1), 3), k: 0 }); } }
  },

  /* —— 鏡頭 —— */
  shot(o) { if(o===SHOT.life&&W.scene==='home'&&window.BluuRooms?.extra(W.zone))o=BluuRooms.shot(); W.goal = Object.assign({ portrait: o===SHOT.life, yaw: 0, pitch: 9 * DEG, w: 3, h: 2.6, off: [0, .82, .1], lock: null }, o); },
  stepCam(dt) {
    const c = W.cam, g = W.goal, r = W.A.root, o = W.orbit; o.idle += dt; if (o.idle > 5 && !W.free && Brain.cur?.o?.tag!=='coach') { o.ty = damp(o.ty, 0, 1.2, dt); o.tp = damp(o.tp, 0, 1.2, dt); } o.y = damp(o.y, o.ty, 10, dt); o.p = damp(o.p, o.tp, 10, dt);
    let T = g.lock ? g.lock : [r.x + g.off[0], (W.scene === 'home' ? r.y * .55 : r.y) + g.off[1], r.z + g.off[2]]; if (W.scene === 'home' && !g.lock) { const z = ZONES[W.zone]; T = [clamp(T[0], z.x - 2.7, z.x + 2.7), T[1], clamp(T[2], -.9, 1.0)]; }
    const framing=g.portrait&&W.scene==='home'&&!g.lock&&!W.exhibit?.isolated&&!W.dreamStage?.active()
      ?1- (1-(W.roomPortrait||1))*(1-smooth(1,1.36,W.zmT||1)):1;
    const k = W.snap ? 1 : 1 - Math.exp(-3.4 * dt); W.snap = 0; c.t = V.lerp(c.t, T, k); c.yaw += (g.yaw - c.yaw) * k; c.pitch += (g.pitch - c.pitch) * k; c.w += (g.w*framing - c.w) * k; c.h += (g.h*framing - c.h) * k;
    const fit=W.exhibit?.isolated&&!W.exhibit.current?.garment?(W.exhibit.fit||1):(W.roomFit||1);
    const as = G.w / G.h, tn = Math.tan(FOV / 2), d = fit*Math.max(c.h / (2 * tn), c.w / (2 * tn * as)) * (W.zm = damp(W.zm || 1, W.zmT || 1, 9, dt)), y = c.yaw + o.y, p = W.exhibit?.floating ? clamp(c.pitch + o.p, -1.497, 1.497) : clamp(c.pitch + o.p, 1 * DEG, (window.BluuCooking?.inspecting?87:48) * DEG), e = V.add(c.t, [Math.sin(y) * Math.cos(p) * d, Math.sin(p) * d, Math.cos(y) * Math.cos(p) * d]); W.eye = e; W.look = c.t; W.dist = d;
    W.view = { eye: e, V: M.look(e, c.t), P: M.persp(FOV, as, .15, 70, 0, W.oy || 0) };
    if(W.exhibit?.floating&&W.exhibit.lens)W.exhibit.lens.project(W.view,dt);
  },

  /* —— 每格 —— */
  step(dt, elapsed = dt) {
    W.time += dt; G.time = W.time;
    // Body physics uses a bounded integration step. A room transition uses
    // the time between displayed frames, so it cannot strand a dark overlay
    // on a slow device. Offline frame-by-frame playback supplies only dt.
    const skipFade = window.Brain?.reduce || W.lowP || elapsed > .12;
    if (W.cutFn && (skipFade || (W.cutT -= elapsed) <= 0)) {
      const f=W.cutFn;W.cutFn=null;f();W.snap=1;W.A.rig.resetSprings();W.fadeT=0;
      W.A.loco.feet={};W.A.loco.freshGround=true
    }
    if (W.skipCam !== 1) W.stepCam(dt); const A = W.A; if (window.Brain) Brain.step(dt); A.dt = dt;
    // 圖鑑暫停、慢播和逐幀定位都使用動作時間，與裝置時鐘無關。
    A.beat = W.exhibit?.isolated&&A.clip?(A.ct+dt*A.rate*A.speed)*(A.clip.bpm||108)/60:Snd.beat();
    A.update(dt); W.stepProps(dt);
    const want = W.wantEnv(), k = 1 - Math.exp(-5.75 * dt); mixEnv(W.env, want, k, W.env);
    W.fade = skipFade ? 0 : W.fade + (W.fadeT - W.fade) * (1 - Math.exp(-16 * elapsed));
    if (W.fadeT===0 && W.fade<.008) W.fade=0;
    W.party += ((W.partyT || 0) - W.party) * k;
    if (W.scene === 'home') { const e = W.env, key = [W.tod, W.weather, Math.round(e.skyTop[0] * 60), Math.round(e.skyBot[2] * 60)].join();
      // A cut or still draw may have no following frame. Paint immediately
      // on invalidation and throttle only the intermediate lighting steps.
      if (key !== W.skyKey && (!W.skyKey || (W.skyN = (W.skyN || 0) + 1) % 4 === 1)) { W.skyKey = key; paintSky(e); } W.stepHome(dt); poseParts(); } else if (window.PARK) PARK.step(dt);
  },
  partT: {},
  stepHome(dt) {
    const X = HOME.parts, T = W.partT; for (const id in X) { const n = X[id], g = T[id]; if (g) { if (g.r) for (let i = 0; i < 3; i++) n.r[i] = damp(n.r[i], g.r[i], g.k || 8, dt); if (g.s !== undefined) n.s = damp(n.s, g.s, g.k || 8, dt); } }
    if (W.playing) X.disc.r[1] = (X.disc.r[1] - dt * 200) % 360; const d = new Date(), h = d.getHours() + d.getMinutes() / 60; X.hour.r[2] = -h / 12 * 360; X.min.r[2] = -d.getMinutes() / 60 * 360 - d.getSeconds() / 10; X.disco.s = Math.max(.001, W.party); X.disco.r[1] += dt * 40;
    if (HOME.tv && (W.tvN = (W.tvN || 0) + dt) > .14) { W.tvN = 0; W.paintTV(); }
  },
  paintTV() {
    const on = W.tvOn, x = HOME.tvCv.getContext('2d'), w = 320, h = 240, t = W.time; if (!on) { if (W.tvBlank) return; W.tvBlank = 1; x.fillStyle = '#5d6b7e'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.10)'; x.beginPath(); x.moveTo(30, 0); x.lineTo(130, 0); x.lineTo(40, 240); x.lineTo(-60, 240); x.fill(); } else { W.tvBlank = 0; x.fillStyle = '#aee0f5'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { const a = ((i * 130 + t * 14) % 420) - 50; x.beginPath(); x.ellipse(a, 50 + i * 16, 34, 14, 0, 0, TAU); x.fill(); } x.fillStyle = '#a7d796'; x.fillRect(0, 172, w, 68); const b = Math.abs(Math.sin(t * 5)) * 16, px = 160 + Math.sin(t * .9) * 70; x.fillStyle = '#f6c26a'; x.beginPath(); x.ellipse(px, 150 - b, 38, 32, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(px - 26, 122 - b, 12, 0, TAU); x.arc(px + 26, 122 - b, 12, 0, TAU); x.fill(); x.fillStyle = '#3b3f4c'; x.beginPath(); x.arc(px - 12, 146 - b, 4, 0, TAU); x.arc(px + 12, 146 - b, 4, 0, TAU); x.fill(); x.fillStyle = '#f0827a'; x.beginPath(); x.ellipse(px, 160 - b, 9, 5, 0, 0, TAU); x.fill(); }
    G.canvasTex(HOME.tvCv, HOME.tv.tex);
  },

  draw() {
    const S = W.skin, L = [], A = W.A, e = Object.assign({}, W.env), home = W.scene === 'home', f = W.look; e.focus = [f[0], .6, home ? -.3 : f[2] - .3]; e.shR = home ? clamp(W.dist * .62, 3.0, 5.4) : clamp(W.dist * .7, 3.4, 6.2); e.soft = 1.1; e.aoR = .34; e.aoK = 1.65; e.fade = W.fade; e.fadeC = W.tod === 'night' ? [.13, .16, .27] : [1, .99, .97]; e.orb = [.78, .80, .032]; e.orbC = home ? [0, 0, 0, 0] : [...e.orbCol, e.orbA];
    const booth=W.exhibit?.isolated;
    if(!booth){
      if(home)e.pads=G.contact(A.rig);
      if(home&&!W.dreamStage?.active())e.portrait=clamp(.573-.80*e.sky[1],.045,.366);
      const v=V.sub(W.eye,W.look),norm=Math.hypot(v[0],v[2])||1,dx=v[0]/norm,dz=v[2]/norm;
      const delta=1-dz;
      if(delta>.30){
        const clearance=.57+.26*Math.abs(dx)+.7*(1-smooth(.30,.67,delta));
        const center=A.root.x*dx+A.root.z*dz;
        e.slice=[dx,dz,center+clearance,1]
      }
    }
    if(booth){
      if(!W.exhibit.custom&&!W.exhibit.objectOnly&&!W.exhibit.current?.garment&&!window.BluuCooking?.active)
        e.pads=G.contact(A.rig);
      W.exhibit.draw(L,e)
    }
    else if (home) {
      e.fog = [1, 1, 1, 0]; e.winZ = -2.1; e.wins = HOME.wins.slice().sort((a, b) => Math.abs(a[0] - f[0]) - Math.abs(b[0] - f[0])).slice(0, 2); const lk = e.lampK; e.lamps = HOME.lampDefs.filter(l => Math.abs(l.p[0] - f[0]) < 6.2).sort((a, b) => Math.abs(a.p[0] - f[0]) - Math.abs(b.p[0] - f[0])).slice(0, 3).map(l => ({ p: l.p, r: l.r, c: l.c.map(v => v * lk) }));
      if (W.party > .02) { const p = W.party, t = W.time, col = (i) => { const h = (t * .23 + i / 3) % 1; return [0, 1 / 3, 2 / 3].map(o => .35 + .9 * Math.max(0, Math.cos((h + o) * TAU))); }; e.lamps = [0, 1, 2].map(i => ({ p: [ZONES.gym.x + Math.sin(t * .9 + i * 2.1) * 2.1, 2.0, .2 + Math.cos(t * .7 + i * 2.1) * 1.0], r: 4.6, c: col(i).map(v => v * 1.35 * p) })); e.sunC = e.sunC.map(v => v * (1 - .55 * p)); e.sky = e.sky.map(v => v * (1 - .42 * p)); e.gnd = e.gnd.map(v => v * (1 - .4 * p)); }
      if (W.tvOn) e.lamps = [{ p: [-2.5, 1.0, -.6], r: 2.8, c: [.5, .75, .95].map(v => v * (.75 + .25 * Math.sin(W.time * 9))) }, ...e.lamps].slice(0, 3);
      if(W.dreamStage?.active()) W.dreamStage.draw(L,e);
      else if(window.BluuRooms?.extra(W.zone)&&window.BluuInteriors)BluuInteriors.draw(W.zone,L,e);
      else for (const n of HOME.nodes) {
        // Coarse rejection does not touch the lazy GPU handle. The tighter
        // original test still runs before a node enters the shadow list.
        if(n.w){
          const x=n.w[12]-f[0],span=W.dist*.75+3.5;
          if(n.range&&Math.abs(x+n.range[1])>n.range[2]+span)continue;
          if(Math.abs(n.w[12]+n.m.bc[0]-f[0])>n.m.br+W.dist*.75+3.5)continue
        }
        if (n.bump === undefined) n.bump = .7;
        n.stagePiece=1;const tint=n.piece&&W.decor?.[n.piece];
        L.push(tint&&(!n.tex||n.piece==='rug')?{...n,tint}:n);
       }
    } else { e.lamps = PARK.lamps(e.lampK); PARK.list(L); for(const n of L)n.stagePiece=1; e.bend = .010; }
    if(window.BluuStudio&&!booth&&home&&!W.dreamStage?.active())BluuStudio.shelves(L);
    W.stepIcons(W.ddt, L);
    if(booth&&W.exhibit.current?.garment){
     BluuTailor.draw(L);
    }else if(!booth||!W.exhibit.objectOnly){
    W.drawProps(L); const al = W.bones ? .30 : undefined; if(window.BluuTailor)BluuTailor.draw(L,al); L.push({ m: S.mb, part: 2, alpha: al, order: 1 }, { m: S.mh, part: 1, alpha: al, order: 2 });
    if(W.pelt&&window.BluuFleece)BluuFleece.draw(L,al);else L.push({m:S.me,alpha:al,order:3});
    L.push({m:W.face,part:4,cast:0,bump:0,alpha:al,order:4}); if (W.cape) W.cape.draw(L); if (W.bones) W.drawBones(L);
    }
    if (!booth && home && !W.lowP && !W.dreamStage?.active()) for (const mr of [HOME.mirror, HOME.gmirror]) if (mr && Math.abs(mr.c[0] - f[0]) < 3.4 + W.dist * .2 && W.view.eye[2] > mr.c[2]) { e.mirC = lin(e.mid.map(v => v)); e.mirC = e.mid; G.vp = M.mul(W.view.P, W.view.V); G.reflect(L.filter(x => !x.w || (x.w[14] + x.m.bc[2] > mr.c[2] + .05 && !x.mir && !x.top)), W.view, Object.assign({}, e, { fade: 0 }), A.rig, mr); }
    window.BluuTouch?.draw(L,W.ddt||0);
    // Natural shadow detail for the gallery, pet booth and cooking theater.
    // Keep the regular bloom pass for rooms, nighttime and emissive props.
    e.studioShadow=booth&&!e.orbC?.[3]&&!e.stars&&!W.dreamStage?.active()?(W.lowP||!G.q.ao?1:2):0;
    G.frame(L, W.view, e, A.rig); W.frames++;
  },
  drawBones(L) {
    const R = W.A.rig; for (let i = 1; i < BONES.length; i++) { const b = BONES[i]; if (/^(Accessory|Cap|Scarf|Cheek|Brow|Nose|Jaw|Eye|Belly)/.test(b)) { const p = R.p[i]; L.push({ m: W.boneM, w: M.trs(p, Q.id(), [.55, .001, .55]), top: 1, cast: 0, bump: 0, tint: [.55, .8, 1, .7] }); continue; } const pi = BI[PARENT[b]], a = R.p[pi], c = R.p[i], d = V.sub(c, a), l = V.len(d); if (l > .015) L.push({ m: W.boneM, w: M.trs(a, Q.from([0, 1, 0], V.mul(d, 1 / l)), [1, l, 1]), top: 1, cast: 0, bump: 0 }); }
    for (const [n, t] of [['Ear.L.05', R.earTip0], ['Ear.R.05', R.earTip1], ['Tail.04', R.tailTip]]) if (t) { const a = R.p[BI[n]], d = V.sub(t, a), l = V.len(d); L.push({ m: W.boneM, w: M.trs(a, Q.from([0, 1, 0], V.mul(d, 1 / l)), [1, l, 1]), top: 1, cast: 0, bump: 0 }); }
  },

  /* —— 點選 —— */
  ray(px, py) { const v = W.view, P = v.P, x = (px * 2 - 1 + P[8]) / P[0], y = (1 - py * 2 + P[9]) / P[5], m = v.V, d = V.norm([m[0] * x + m[1] * y - m[2], m[4] * x + m[5] * y - m[6], m[8] * x + m[9] * y - m[10]]); return { o: v.eye, d }; },
  pick(px, py) {
    const r = W.ray(px, py), R = W.A.rig, sph = (c, q) => { const l = V.sub(c, r.o), b = V.dot(l, r.d), e = V.dot(l, l) - b * b; return e < q * q ? b - Math.sqrt(q * q - e) : null; }, at = n => R.p[BI[n]], C = []; const add = (n, t, b = 0) => { if (t !== null && t > 0) C.push([n, t - b]); };
    if (R.hc) { add('head', sph(R.hc, .45)); add('nose', sph(R.hl([0, -.217, .46]), .074), .22);
      add('mouth',sph(R.hl([0,-.320,.419]),.065),.23);
      for(const sd of [-1,1])add(sd===1?'cheekL':'cheekR',sph(R.hl([sd*.203,-.241,.35]),.088),.127);
       for (const [s, n] of [['L', 'earL'], ['R', 'earR']]) for (const k of ['03', '05']) add(n, sph(at(`Ear.${s}.${k}`), .15), .12); add('body', sph(at('Spine'), .27)); add('belly', sph(V.mad(at('Belly'), Q.rot(R.q[BI.Belly], [0, 0, 1]), .06), .17), .10); add('pawL', sph(at('Paw.Front.L'), .13), .12); add('pawR', sph(at('Paw.Front.R'), .13), .12); add('footL', sph(at('Paw.Hind.L'), .13), .02); add('footR', sph(at('Paw.Hind.R'), .13), .02); if (R.tailTip) add('tail', sph(R.tailTip, .13), .10); add('tail', sph(at('Tail.03'), .12), .10); }
    let best = null; for (const c of C) if (!best || c[1] < best[1]) best = c; let fu = null; if (W.scene === 'home') for (const id in HOME.furn) { const f = HOME.furn[id]; if(f.room&&f.room!==W.zone)continue; const c = [f.x, f.cy, f.z], b = f.box; let a = -1e9, z = 1e9, ok = true; for (let i = 0; i < 3; i++) { const h = b[i], t1 = (c[i] - h - r.o[i]) / r.d[i], t2 = (c[i] + h - r.o[i]) / r.d[i]; a = Math.max(a, Math.min(t1, t2)); z = Math.min(z, Math.max(t1, t2)); } if (z > Math.max(a, 0) && (!fu || (f.flat ? a + 2 : a) < fu[1])) fu = [id, f.flat ? a + 2 : a]; }
    if (best && (!fu || best[1] < fu[1] + .4)) return { type: 'bluu', part: best[0] }; const t = r.d[1] < -.02 ? -r.o[1] / r.d[1] : null, p = t ? V.mad(r.o, r.d, t) : null; if (W.scene === 'park' && window.PARK) { const q = PARK.pick(r); if (q) return q; } if (fu) return { type: 'furn', id: fu[0], p }; if (p && t < 24) return { type: 'floor', p }; return { type: 'none' };
  },
  /* 讓布嚕看向手指的位置 */
  gazeAt(px, py) { const r = W.ray(px, py), h = W.A.rig.hc || [0, 1, 0], d = Math.max(.6, V.dist(r.o, h) - .9); W.A.look = V.mad(r.o, r.d, d); W.gazeT = 1.6; },
  /* 場景切換：柔和的淡入淡出 */
  cut(fn) { W.fadeT = 1.02; W.cutFn = fn; W.cutT = .21; }, uncut() { W.cutFn = null; W.fadeT = 0; },

  resize(w, h, dpr) { const c = W.canvas, D = Math.min(dpr || devicePixelRatio || 1, W.lowP ? 1.25 : G.q.dpr), a = Math.max(2, Math.round(w * D)), b = Math.max(2, Math.round(h * D)); if (c.width !== a || c.height !== b) { c.width = a; c.height = b; } if (G.w !== a || G.h !== b) G.resize(a, b); },
  /* 存一張目前的畫面 */
  photo() { W.ddt = 0; W.draw(); return W.canvas.toDataURL('image/png'); }
};
window.W = W;

/* 布嚕 BLUU · 花園散步：會一直往前延伸的小徑，路上有花、蝴蝶、水坑、長椅；也是野餐區 */
const PARK = {
  L: 26, nodes: [], sp: [], fly: [], pud: [], built: false, off: 0, rip: [],
  lampP: [], z0: .15,
  build() {
    if (PARK.built) return; PARK.built = true; const N = PARK.nodes, L = PARK.L, R = seeded(21), rr2 = (a, b) => a + R() * (b - a);
    const hill = (x, z) => { const e = smooth(1.55, 4.2, Math.abs(z - .3)); return e * (.16 * Math.sin(x * TAU / L * 3 + 1) + .12 * Math.sin(x * TAU / L * 5 + z)) + (z < -2.6 ? .11 * (-2.6 - z) : 0); }; PARK.hill = hill;
    /* 地面（可循環接續） */
    const gr = new Geo(); gr.add(Part.ground(L, 19, 130, 60, (x, z) => hill(x, z - 5) - .012), [0, 0, -5], P => { const n = Math.sin(P[0] * 1.9) * Math.cos(P[2] * 2.3) + Math.sin(P[0] * .7 + P[2] * 1.3); return n > .55 ? '#a5d48c' : n < -.7 ? '#b9e0a0' : '#aeda95'; }, { sheen: .7 });
    /* 小徑 */
    const pw = x => .15 + .16 * Math.sin(x * TAU / L * 2); PARK.pw = pw;
    { const p = [], n = [], i = [], A = 130; for (let k = 0; k <= A; k++) { const x = (k / A - .5) * L, z = pw(x); for (const s of [-1, 1]) { p.push(x, .004, z + s * .78 + .06 * Math.sin(k * 1.7) * s); n.push(0, 1, 0); } } for (let k = 0; k < A; k++) { const a = k * 2; i.push(a, a + 1, a + 3, a, a + 3, a + 2); } gr.add({ p, n, i }, [0, 0, 0], '#f0dcbb', { sheen: .5 }); for (let k = 0; k < 92; k++) { const x = (k / 92 - .5) * L + rr2(-.1, .1), s = k % 2 ? 1 : -1; gr.ball([x, .012, pw(x) + s * (.80 + rr2(0, .06))], [rr2(.06, .12), rr2(.035, .06), rr2(.05, .09)], ['#e6ddcf', '#d8cdbd', '#f2ebdf'][k % 3], { seg: 10 }); } }
    N.push({ g: gr, lod: 0 });
    /* 樹 */
    const tr = new Geo(), tree = (x, z, s, c, k) => { const y = hill(x, z), w = P => clamp((P[1] - y - .6 * s) * .35) * .5; tr.tube([[x, y - .05, z], [x + .03 * s, y + .5 * s, z], [x - .02 * s, y + 1.0 * s, z]], t => lerp(.12, .075, t) * s, '#b98a63', { seg: 10 }); if (k === 0) { tr.ball([x, y + 1.62 * s, z], [.72 * s, .80 * s, .68 * s], c, { seg: 20, sheen: .9, wind: w }); tr.ball([x + .38 * s, y + 1.22 * s, z + .2 * s], .36 * s, c, { seg: 14, sheen: .9, wind: w }); } else if (k === 1) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; tr.ball([x + Math.sin(a) * .42 * s, y + (1.45 + .18 * (i % 2)) * s, z + Math.cos(a) * .38 * s], .42 * s, c, { seg: 12, sheen: .9, wind: w }); } tr.ball([x, y + 1.9 * s, z], .46 * s, c, { seg: 14, sheen: .9, wind: w }); } else for (let i = 0; i < 3; i++) tr.lathe([x, y + (.72 + i * .42) * s, z], [[.0, 0], [(.62 - i * .13) * s, .02], [(.56 - i * .12) * s, .12 * s], [.10 * s, .62 * s], [0, .66 * s]], c, { seg: 18, sheen: .8, wind: w }); };
    const TC = ['#8cc98a', '#f7bccb', '#9ad39a', '#76bd8c', '#fbd0a8', '#a9db98']; for (let i = 0; i < 10; i++) { const x = (i / 10 - .5) * L + rr2(-.7, .7); tree(x, rr2(-3.9, -2.7), rr2(.72, 1.02), TC[(i * 5) % 6], i % 3); } for (let i = 0; i < 15; i++) tree((i / 15 - .5) * L + rr2(-.6, .6), rr2(-9, -6), rr2(.9, 1.35), TC[(i * 7 + 2) % 6], (i * 2) % 3); N.push({ g: tr });
    /* 灌木、花、蘑菇、草叢 */
    const pl = new Geo(); for (let i = 0; i < 26; i++) { const x = (i / 26 - .5) * L + rr2(-.3, .3), z = i % 3 === 2 ? rr2(1.9, 2.6) : rr2(-1.9, -1.15), y = hill(x, z), s = rr2(.24, .42); for (let k = 0; k < 3; k++) pl.ball([x + (k - 1) * s * .75, y + s * .55, z + (k % 2) * .1], [s * .7, s * .72, s * .62], ['#8ecb8c', '#7dc08a', '#a5d798'][(i + k) % 3], { seg: 12, sheen: .9 }); }
    const flower = (x, z, c, h, t) => { const y = hill(x, z), w = P => clamp((P[1] - y) * .8); pl.tube([[x, y, z], [x + .015, y + h * .55, z], [x, y + h, z]], .012, '#7fb98a', { seg: 6, sm: 2, wind: w }); for (let k = 0; k < 2; k++) pl.add(Part.ball(.028, .008, .06, 8), [x + (k ? .04 : -.04), y + h * .35, z], '#8fc79a', { q: Q.y(k ? 1.4 : -1.4) }); if (t) { pl.ball([x, y + h + .035, z], [.050, .062, .050], c, { seg: 12, wind: h }); } else { for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; pl.ball([x + Math.sin(a) * .048, y + h + Math.cos(a) * .048, z + .012], [.034, .034, .016], c, { seg: 8, wind: h }); } pl.ball([x, y + h, z + .026], [.026, .026, .016], '#f8c04e', { seg: 8, wind: h }); } };
    const FC = ['#ffb3c1', '#fff6e6', '#ffd27a', '#c9b7f2', '#ff9d8a', '#a9ccef']; for (let i = 0; i < 88; i++) { const x = (i / 88 - .5) * L + rr2(-.12, .12), side = i % 3 === 0 ? 1 : -1, z = pw(x) + side * rr2(.98, 1.7); flower(x, z, FC[i * 7 % 6], rr2(.18, .34), i % 4 === 1); } for (let i = 0; i < 10; i++) { const x = rr2(-L / 2, L / 2), z = rr2(-1.8, -1.2), y = hill(x, z); pl.lathe([x, y, z], [[0, 0], [.035, 0], [.028, .09], [0, .09]], '#fff6e6', { seg: 10 }); pl.lathe([x, y + .08, z], [[0, -.004], [.085, 0], [.075, .045], [.03, .075], [0, .08]], '#f2766b', { seg: 16 }); } N.push({ g: pl });
    /* 長椅、路燈、路牌、柵欄 */
    const st = new Geo(); PARK.lampP = [];
    for (const x of [-10.2, -3.6, 3.2, 9.8]) { const z = pw(x) - 1.12; st.cyl([x, 0, z], .09, .06, .10, .02, '#5b6b84', { seg: 14 }); st.cap([x, .08, z], [x, 1.62, z], .030, .026, '#5b6b84'); st.ball([x, 1.74, z], .135, '#fff2cf', { emi: .72, seg: 18 }); st.cyl([x, 1.86, z], .10, .03, .07, .02, '#5b6b84', { seg: 14 }); PARK.lampP.push([x, 1.74, z]); }
    for (const x of [-6.8, 6.6]) { const z = pw(x) - 1.18; for (let k = 0; k < 3; k++) st.box([x, .36, z - .14 + k * .14], [1.35, .045, .115], .018, '#dcb088'); for (let k = 0; k < 2; k++) st.box([x, .56 + k * .16, z - .24 - k * .03], [1.35, .12, .04], .018, '#dcb088', { rot: [-10, 0, 0] }); for (const s of [-.52, .52]) st.tube([[x + s, 0, z + .16], [x + s, .32, z + .12], [x + s, .34, z - .16], [x + s, .82, z - .30]], .026, '#5b6b84', { sm: 4 }); }
    { const x = .9, z = pw(x) - 1.05; st.cap([x, 0, z], [x, .95, z], .036, .032, '#b98a63'); st.box([x + .12, .80, z + .03], [.56, .18, .05], .025, '#fbe3bd', { rot: [0, 0, 3] }); st.box([x - .10, .58, z + .03], [.50, .17, .05], .025, '#a9ccef', { rot: [0, 0, -4] }); }
    for (let i = 0; i < 26; i++) { const x = (i / 26 - .5) * L + .5, z = -2.05; if (i % 9 < 3) continue; const y = hill(x, z); st.box([x, y + .24, z], [.11, .52, .04], .02, '#fffaf2'); st.box([x + .25, y + .32, z], [.50, .05, .03], .012, '#fffaf2'); st.box([x + .25, y + .16, z], [.50, .05, .03], .012, '#fffaf2'); } N.push({ g: st });
    for (const n of N) { n.m = G.mesh(n.g); n.g = null; }
    /* 水坑 */
    PARK.pud = [[-5.0, .12, .52], [5.0, .30, .46]].map(([x, d, s]) => ({ x, z: pw(x) + d, s })); PARK.pm = mk(g => g.lathe([0, 0, 0], [[0, .010], [.86, .010], [1, .002]].reverse(), '#a9d6f2', { gloss: .95, seg: 40 }));
    PARK.fly = [0, 1, 2].map(i => ({ i, p: [rr2(-3, 3), 1, 0], c: ['#ffb3c1', '#ffd27a', '#c9b7f2'][i] })); PARK.wing = ['#ffb3c1', '#ffd27a', '#c9b7f2'].map(c => mk(g => g.sdf((x, y, z) => D.smin(D.ell(x - .06, y, z + .03, .062, .009, .050), D.ell(x - .045, y, z - .035, .045, .009, .038), .015), [-.01, -.03, -.09], [.14, .03, .10], .014, c, { sheen: .6, emi: .12 }))); PARK.bod = mk(g => g.cap([0, 0, .045], [0, 0, -.045], .010, .008, '#5b4a44'));
    /* 遠山與雲 */
    PARK.far = mk(g => { const r = seeded(5); for (let i = 0; i < 9; i++) g.ball([-13 + i * 3.3, -.4, -13 - r() * 2], [2.6 + r() * 1.2, 1.9 + r() * 1.5, 1.2], ['#b8ddc0', '#a8d3c4', '#c3e4c0'][i % 3], { seg: 24, sheen: .4 }); }); PARK.cloud = mk(g => { for (const [x, y, s] of [[-.55, 0, .34], [-.1, .12, .48], [.42, .02, .38], [.05, -.10, .42]]) g.ball([x, y, 0], [s, s * .72, s * .6], '#ffffff', { seg: 18, sheen: .3, emi: .15 }); });
  },
  lamps(k) { const f = W.look[0], a = []; for (const p of PARK.lampP) for (const o of [-1, 0, 1]) a.push([p[0] + (Math.round(f / PARK.L) + o) * PARK.L, p[1], p[2]]); return a.sort((p, q) => Math.abs(p[0] - f) - Math.abs(q[0] - f)).slice(0, 2).map(p => ({ p: [p[0], p[1], p[2] + .1], r: 5, c: [1.7, 1.25, .72].map(v => v * k) })); },
  list(Lst) {
    const f = W.look[0], L = PARK.L, b = Math.round(f / L), sn = W.snowK = damp(W.snowK || 0, W.weather === 'snow' ? 1 : 0, .8, W.ddt || .016), wt = W.wetG = damp(W.wetG || 0, W.weather === 'rain' ? 1 : 0, .8, W.ddt || .016);
    const sT = sn > .02 ? [.95, .97, 1, .72 * sn] : wt > .02 ? [.42, .52, .50, .16 * wt] : null; for (const o of [-1, 0, 1]) { const x = (b + o) * L; if (Math.abs(x - f) > L * .5 + 9) continue; for (const n of PARK.nodes) Lst.push({ m: n.m, w: M.trs([x, 0, 0], Q.id()), bump: .6, tint: sT ? (n.lod === 0 ? sT : [sT[0], sT[1], sT[2], sT[3] * .55]) : undefined }); }
    if (sn < .6) for (const p of PARK.pud) for (const o of [-1, 0, 1]) { const x = p.x + (b + o) * L; if (Math.abs(x - f) < 6) Lst.push({ m: PARK.pm, w: M.trs([x, .006, p.z], Q.id(), [p.s, 1, p.s * .62]), cast: 0, bump: 0 }); }
    for (const o of [-1, 0, 1]) Lst.push({ m: PARK.far, w: M.trs([f * .82 + o * 29.7 - ((f * .82 / 29.7) | 0) * 0, 0, 0], Q.id()), cast: 0, bump: .3 });
    if (W.weather === 'clear') for (let i = 0; i < 5; i++) { const s = 24, x = ((i * 5.1 + W.time * .10 - f * .75) % s + s) % s - s / 2 + f; Lst.push({ m: PARK.cloud, w: M.trs([x, 4.4 + (i % 3) * .7, -9.5 - (i % 2)], Q.id(), 1 + (i % 3) * .3), cast: 0, bump: 0 }); }
    if (W.tod !== 'night' && W.weather === 'clear') for (const b2 of PARK.fly) { const w = Math.sin(W.time * 15 + b2.i) * 1.0, q = Q.mul(Q.y(b2.y || 0), Q.x(-.35)); Lst.push({ m: PARK.bod, w: M.trs(b2.p, q), cast: 0 }); for (const s of [1, -1]) Lst.push({ m: PARK.wing[b2.i], w: M.trs(b2.p, Q.mul(q, Q.z(s > 0 ? .3 + w * .8 : PI - .3 - w * .8))), cast: 0, two: 1, bump: 0 }); }
    if (PARK.picnic) { const a = PARK.picnic, y = .012; const P = (id, dx, dy, dz, r = 0, s = 1) => { for (const p of PROPS[id]) Lst.push(Object.assign({}, p, { w: M.trs([a.x + dx, y + dy, a.z + dz], Q.y(r), s) })); }; P('blanket', 0, 0, 0); P('basket', -.78, .02, -.36, .4, 1.05); P('d_riceball', .55, .03, .30, .3); P('d_salad', .92, .03, -.15); P('d_cake', .20, .03, .52, -.4); P('milk', .72, .03, .62); }
  },
  step(dt) {
    const A = W.A, t = W.time; for (const b of PARK.fly) { const h = A.root.x + Math.sin(t * .31 + b.i * 2.1) * 1.7 + .5, y = .95 + .35 * Math.sin(t * .8 + b.i * 1.7), z = PARK.pw(A.root.x) + .1 + Math.cos(t * .43 + b.i * 2.6) * .8, G0 = b.tg || [h, y, z], p = b.p, n = [damp(p[0], G0[0], 1.3, dt), damp(p[1], G0[1] + .08 * Math.sin(t * 7 + b.i), 2.4, dt), damp(p[2], G0[2], 1.3, dt)]; b.y = Math.atan2(n[0] - p[0], n[2] - p[2]); if (Math.abs(n[0] - A.root.x) > 7) n[0] = A.root.x + 4; b.p = n; }
    for (const r of PARK.rip) r.a += dt; PARK.rip = PARK.rip.filter(r => r.a < .9);
  },
  inPuddle(x, z) { for (const p of PARK.pud) { const o = Math.round((x - p.x) / PARK.L) * PARK.L, dx = (x - p.x - o) / p.s, dz = (z - p.z) / (p.s * .62); if (dx * dx + dz * dz < 1) return true; } return false; },
  pick(r) { const b = PARK.fly.find(f => { const l = V.sub(f.p, r.o), k = V.dot(l, r.d); return V.dot(l, l) - k * k < .03; }); return b && W.tod !== 'night' && W.weather === 'clear' ? { type: 'fly', b } : null; }
};
W.onStepPark = q => { if (W.weather !== 'snow' && PARK.inPuddle(q.x, q.z)) { Snd.play('splash'); W.A.wet = Math.min(1, W.A.wet + .15); for (let i = 0; i < 9; i++) { const a = rnd(TAU); W.pts.push({ p: [q.x, .03, q.z], v: [Math.cos(a) * rnd(.4, 1), rnd(.8, 1.7), Math.sin(a) * rnd(.3, .8)], g: 6, d: .3, l: .6, s: rnd(.012, .026), gs: 0, c: [.74, .90, 1], a: .95, k: 1 }); } } };
window.PARK = PARK;

/* 布嚕 BLUU · 自主行為：五層優先順序的狀態機
   使用者操作 5 ＞ 功能演出 4 ＞ 家具互動 3 ＞ 自主生活 2 ＞ 隨機待機 1 */
const LAYERS = [, '隨機待機', '自主生活', '家具互動', '功能演出', '使用者操作'];
const SHOT = {
  life: { w: 3.0, h: 2.45, off: [0, .88, .1], pitch: 9 * DEG }, near: { w: 2.0, h: 2.0, off: [0, .84, .1], pitch: 7 * DEG }, coach: { w: 2.9, h: 2.30, off: [0, .84, .05], pitch: 8 * DEG }, park: { w: 4.0, h: 2.75, off: [.35, .92, -.1], pitch: 10 * DEG }
};
const wt = o => { let s = 0; for (const k in o) s += o[k]; let r = Math.random() * s; for (const k in o) if ((r -= o[k]) <= 0) return k; return Object.keys(o)[0]; };

const Brain = window.Brain = {
  cur: null, mode: 'life', idle: 1.2, label: '', layer: 1, onSay: null, place: null, viewYaw: 0, spin: 0, energy: 1, attn: 0, steps: 0, log: [],
  A: null,
  init() { Brain.A = W.A; W.A.root.x = -3.6; W.A.root.z = .7; W.A.root.yaw = PI / 2; },
  start(p, label, gen, o = {}) { if (Brain.cur && Brain.cur.p > p && !o.force) return false; Brain.stop(); Brain.cur = { p, label, gen, o }; Brain.label = label; Brain.layer = p; Brain.log.unshift([p, label]); Brain.log.length = Math.min(Brain.log.length, 6); if (Brain.onChange) Brain.onChange(); return true; },
  stop() {
    const c = Brain.cur, A = Brain.A; if (c) { try { c.gen.return(); } catch (e) { } } Brain.cur = null; if (W.cutFn) W.uncut(); A.trans = null; A.lookK = 1; Brain.lookAt=null; A.sleep = 0; A.mood({}); A.petX = undefined; A.hopLift = 0; A._ld = 0; A.talk = null; if (A.loco.on) { A.loco.vT = 0; A.loco.wT = 0; A.loco.lead = 0; }
    A.hopping = false; Brain.closeAll(); W.tvOn = false; Brain.beatOff(); W.partyT = 0; if (W.playing) { W.playing = false; Snd.music(Brain.tune || null); } A.rate = 1; W.chef = false;
  },
  closeAll() { const T = W.partT; for (const k of ['lid', 'case', 'fdoor', 'ftop', 'dressL', 'dressR', 'door', 'tone']) if (T[k]) T[k].r = [0, 0, 0]; },
  step(dt) {
    const A = Brain.A; if (!A) return; A.dt = dt; if (!Brain.place && !A.hopping && A.root.y > 0) A.root.y = Math.max(0, A.root.y - dt * 2.6); Brain.attn -= dt; W.gazeT = (W.gazeT || 0) - dt;
    if (W.gazeT <= 0) { Brain.glT = (Brain.glT || 0) - dt; if (Brain.glT < 0) { Brain.glT = rnd(1.6, 4.5); Brain.gl = Brain.attn > 0 || Math.random() < .62 ? null : [rnd(-1.8, 1.8), rnd(.4, 1.9), rnd(.6, 2.4)]; } const r = A.root; A.look = Brain.lookAt || (Brain.gl ? [r.x + Brain.gl[0], Brain.gl[1], r.z + Brain.gl[2]] : W.eye ? [W.eye[0], W.eye[1] - .2, W.eye[2]] : null); }
    const c = Brain.cur; if (c) { let d; try { d = c.gen.next(); } catch (e) { console.error(e); d = { done: true }; } if (d.done && Brain.cur === c) { Brain.cur = null; Brain.lookAt = null; Brain.idle = rnd(.5, 1.6); if (Brain.onChange) Brain.onChange(); if (c.o.then) c.o.then(); } }
    else if (Brain.mode === 'life' && !Brain.reduce) { Brain.idle -= dt; if (Brain.idle <= 0) Brain.next(); }
  },
  /* 依時間、房間、精神狀態挑下一件事 */
  next() {
    const A = Brain.A, night = W.tod === 'night', P = A.posture; if (Brain.attn > 0) { Brain.start(1, '看著你', B.idle(pick(['tilt', 'breathe', 'sig_tilt', 'earshake', 'blink']))); return; }
    if(window.BluuModes?.idle()||window.BluuRhythm?.idle())return;
    if(!Brain.place&&!Brain.calm&&A.sleep<.1&&Math.random()<.18){
      const picks=W.scene==='park'?['trip_field','trip_camera','trip_atlas','toy_windmill','trip_autumn']:
        W.zone==='bed'?(night?['zen_lights','style_cap','zen_paws']:['toy_bear','toy_hare','zen_breeze']):
        W.zone==='study'?(night?['learn_break','learn_tidy','learn_mark']:['learn_cards','learn_type','learn_pencil','learn_timer']):
        W.zone==='living'?(night?['zen_scent','zen_drift','toy_bear']:['toy_blocks','toy_bubbles','toy_rail','toy_hide']):[];
      const c=CLIPS[pick(picks.filter(id=>CLIPS[id].n!==Brain.label))];
      if(c){Brain.start(2,c.n,B.one(c.id));return}
    }
    if (W.scene === 'park') { Brain.start(2, '在花園散步', B.stroll()); return; }
    if(!Brain.place&&!Brain.calm&&Brain.chosenIdle?.length&&Math.random()<.6){
      const options=Brain.chosenIdle.filter(id=>CLIPS[id]?.cat==='待機'&&!CLIPS[id].act&&CLIPS[id].n!==Brain.label);
      if(options.length){const c=CLIPS[pick(options)];Brain.start(1,c.n,B.idle(c.id));return}
    }
    if(window.BluuPal?.idle())return;
    if(Math.random()<.36){
      const group=Object.values(CLIPS).filter(c=>c.code&&c.base===P&&(!Brain.calm||!c.animated));
      if(group.length){const c=pick(group);Brain.start(1,c.n,B.idle(c.id));return}
    }
    const r = Math.random(); if (r < (Brain.calm ? .85 : .52)) { const k = wt({ breathe: 3, blink: 1.4, lookaround: 2, tilt: 1.6, sniffair: 1.3, pawshift: 1.2, earshake: 1, yawn: night ? 2.4 : .5, wag: 1.2, bored: 1, stretch: .6, sig_tilt: .8, sig_bounce: .35 }); Brain.start(1, CLIPS[k].n, B.idle(k)); }
    else if (r < .70) Brain.start(2, '在房間裡走走', B.wander()); else { const L = Object.values(HOME.furn).filter(f => Brain.zoneOf(f.x) === W.zone && B['f_' + f.id]).map(f => f.id); const k = night && L.includes('bed') ? 'bed' : pick(L); if (k) Brain.furn(k, 3); else Brain.start(2, '在房間裡走走', B.wander()); }
  },
  zoneOf(x) { let b = 'living', d = 1e9; for (const k in ZONES) { const e = Math.abs(ZONES[k].x - x); if (e < d) { d = e; b = k; } } return b; },

  /* 停止優先於播放和自主行為，取消過場及音樂，平滑收回當前姿勢。 */
  cancelAction(){
    const a=Brain.A;if(!a)return;
    Brain.stop();a.stopClip(.16);W.icons.length=0;W.pts.length=0;
    Brain.kkNew=Brain.ckNew=0;Brain.spin=0;
    Brain.mode='life';Brain.attn=4;Brain.idle=4;
    W.shot(W.scene==='park'?SHOT.park:SHOT.life);
    if(Brain.onChange)Brain.onChange()
  },
  /* —— 給介面呼叫的入口 —— */
  furn(id, p = 5) { const f = HOME.furn[id]; if (!f || !B['f_' + id]) return; const L = { bed: '去狗窩睡覺', sofa: '趴在沙發上', desk: '在書桌寫字', toys: '翻找玩具', pot: '聞花、澆水', window: '看窗外', fridge: '好奇看冰箱', mirror: '照鏡子', dress: '挑衣服', record: '聽唱片', mat: '在墊上舒展', tv: '看電視', rug: '在地毯打滾', case: '整理紀念品', tent: '鑽進小帳篷', door: '出門散步', island: '準備料理', stove: '顧著鍋子', sink: '洗蔬菜', pantry: '看看食品櫃', table: '享用餐點', gmirror: '對著鏡子跳舞', rack: '試試小啞鈴', yball: '玩瑜伽球', roller: '用滾筒放鬆' }; Brain.start(p, L[id] || f.n, B.withZone(Brain.zoneOf(f.x), () => B['f_' + id](f))); },
  touch(part, o = {}) {
    const M1 = { cheekL:'t_cheek',cheekR:'t_cheek',mouth:'t_mouth',head: 't_head', nose: 't_nose', belly: 't_belly', body: 't_belly', pawL: 't_paw', pawR: 't_paw', footL: 't_ear', footR: 't_ear', tail: 't_tail', earL: 't_ear', earR: 't_ear' }, A = Brain.A; let id = M1[part] || 't_head', side = /R$/.test(part) ? 'R' : 'L'; Brain.attn = 8;
    if (part === 'footL' || part === 'footR') id = 't_foot'; if (A.sleep > .5) { Brain.start(5, '被叫醒了', B.wakeUp()); return; } if (part === 'body') id = Math.random() < .5 ? 't_belly' : 't_head'; Brain.start(5, CLIPS[id].n.replace('點擊', '被摸了'), B.react(id, { side }));
  },
  call() { Brain.attn = 12; if (Brain.A.sleep > .5) return Brain.start(5, '被叫醒了', B.wakeUp()); Brain.start(5, '聽到你叫他', B.come('t_name')); },
  walkTo(p) { if (W.scene === 'park') { Brain.start(5, '走過去看看', B.go(p[0], clamp(p[2], -.6, .9))); return; } const z = ZONES[W.zone]; Brain.start(5, '走過去看看', B.go(clamp(p[0], z.x - 3.1, z.x + 3.1), clamp(p[2], W.zone === 'kitchen' ? .75 : window.BluuRooms?.extra(W.zone) ? .28 : -.75, 1.5))); },
  clip(id, o = {}) { const c = CLIPS[id]; if (!c) return; if (B['x_' + id]) { Brain.start(5, c.n, B['x_' + id](o)); return; } const z = c.cook ? 'kitchen' : c.cat === '教練' ? 'gym' : null; Brain.start(5, c.n, id === 'ck_eat' ? B.withZone('kitchen', () => B.eat(o)) : z ? B.withZone(z, () => B.one(id, o)) : B.one(id, o)); },
  goZone(z, o = {}) { if (z === 'park') { Brain.start(o.p || 4, '出門散步', B.toPark()); return; } Brain.start(o.p || 4, '走到' + ZONES[z].n, B.withZone(z, function* () { yield* B.stand(o.x || 0, o.z === undefined ? (z==='kitchen'?1.16:.55) : o.z); if(window.BluuRooms?.extra(z))W.shot(BluuRooms.shot()); if (o.clip) yield* W.A.run(o.clip); })); },
  coachYaw(c,spin=0) {
    const initial=(c?.yaw||0)*DEG;
    if(Brain.view==='manual')return Brain.manualYaw;
    if(Brain.view==='side')return -Math.PI/2;
    if(Brain.view==='back')return Math.PI;
    if(Brain.view==='front')return 0;
    return initial+(Brain.view==='360'?spin:0)
  },
  // Rotate the frozen root and spring history as one rigid unit. Solving with
  // dt=0 keeps the exercise, particles and expression at their previous times.
  turnPaused(yaw){
    const actor=W.A,R=actor.rig,r=actor.root;
    if(!actor.pose||W.scene!=='home'||!Number.isFinite(yaw))return;
    const pivot=[r.x,r.y,r.z],q=Q.y(yaw-r.yaw);
    const turn=p=>V.add(pivot,Q.rot(q,V.sub(p,pivot)));
    for(const chain of [...R.ear,R.tail,R.cap,...R.scarf]){
      if(!chain.t)continue;
      chain.b=turn(chain.b);chain.t=chain.t.map(turn);chain.v=chain.v.map(v=>Q.rot(q,v));
    }
    r.yaw=yaw;R.solve(actor.pose,0)
  },
  // Full-screen lessons open directly on the mat. The clock must not race a
  // room change, especially if the first frame is paused during a slow boot.
  coach(id, o = {}) {
    const c=CLIPS[id];if(!c)return;
    Brain.ck={id,o};
    const active=Brain.cur?.o?.tag==='coach';
    if(o.lesson&&(!active||o.pose)){
      const A=W.A;
      Brain.start(4,c.n,B.coachLoop(),{tag:'coach',force:1});
      Brain.place=null;Brain.ckNew=0;
      if(W.scene==='park'&&window.PARK)PARK.picnic=null;
      W.scene='home';W.zone='gym';W.fade=W.fadeT=0;W.snap=1;
      Object.assign(A.root,{x:ZONES.gym.x,y:0,z:.55,yaw:Brain.coachYaw(c)});
      Object.assign(A.loco,{feet:{},freshGround:true,on:false,W:0});
      A.clip=null;A.posture=c.base;POSTURE[c.base](A.last);A.ft=9;
      A.rig.resetSprings();
      W.shot({...SHOT.coach,off:[c.ox||0,.84,.05]});
      W.env=mixEnv({},W.wantEnv(),1);W.skyKey='';
      if(Brain.onZone)Brain.onZone();
      return
    }
    if(active){Brain.ckNew=1;Brain.label=c.n;return}
    Brain.start(4,c.n,B.withZone('gym',()=>B.coachLoop()),{tag:'coach',force:1})
  },
  cook(id, o = {}) { Brain.kk = { id, o }; if (Brain.cur && Brain.cur.o.tag === 'cook') { Brain.kkNew = 1; Brain.label = CLIPS[id].n; return; } Brain.start(4, CLIPS[id].n, B.withZone('kitchen', () => B.cookLoop()), { tag: 'cook', force: 1 }); },
  eat(o = {}) { Brain.start(4, '享用餐點', B.withZone('kitchen', () => B.eat(o)), { force: 1 }); },
  func(id, sec) { Brain.start(4, CLIPS[id].n, B.func(id, sec), { force: 1 }); },
  life(z) { Brain.mode = 'life'; if (Brain.cur && Brain.cur.p >= 4 && Brain.cur.o.tag) Brain.stop(); if (z && (W.scene !== 'home' || W.zone !== z)) Brain.goZone(z); else W.shot(SHOT.life); },
  /* 說一句話：嘴型、耳朵與嘰嘰聲同步 */
  say(t, sec) { const n = sec || clamp(t.length * .13, 1.2, 7); if (Brain.onSay) Brain.onSay(t, n + 1.6); const A = Brain.A; let q = 0; A.talk = (P, dt) => { q += dt; const e = env(q, 0, .15, n - .2, n); if (q > n) { A.talk = null; return; } const k = babbleFace(P, q, e, null), i = Math.floor(q * 7.2); if (i !== A._bi) { A._bi = i; if (((i * 7) % 11) > 1) Snd.babble(i * 5); } P.hp += 2.4 * k * e; P.el += 4 * k; P.er += 4 * k; P.hr += 3 * Math.sin(q * 2.1) * e; }; }
};

/* —— 行為腳本 —— */
const B = {
  *down() { const p = Brain.place; if (!p) return; const A = W.A; yield* A.to('stand', 1.5); Brain.place = null; yield* A.hop(p.x, 0, p.z, p.yaw || 0, { land: () => { Snd.play('land'); W.puff(6); } }); },
  // Use the existing transition, never an independent timer or animation
  // loop. Stop when the shot changes or the current frame has no spare time.
  warmRoom(z) {
    if(window.BluuRooms?.extra(z))return;
    const to=ZONES[z].x,until=performance.now()+4;
    for(const n of HOME.nodes){
      if(!n.range||!n.m.prepare||Math.abs((n.at?.[0]??n.w[12])+n.range[1]-to)>n.range[2]+8.5)continue;
      void n.m.bc;
      if(performance.now()>=until)break
    }
  },
  /* 換房間：短暫淡出，從另一側走進來 */
  *withZone(z, fn) {
    const A = W.A; yield* B.down(); if (W.scene !== 'home' || W.zone !== z) {
      const from = z==='kitchen' ? -1 : W.scene === 'park' ? 1 : Math.sign(ZONES[W.zone].x - ZONES[z].x) || 1; let ok = false; W.cut(() => { if (W.scene === 'park' && window.PARK) PARK.picnic = null; W.scene = 'home'; W.zone = z; const r = A.root; r.x = ZONES[z].x + from * (z==='gym'&&Brain.mode==='x'?1.2:2.35); r.z = z === 'kitchen' ? 1.37 : z==='bed'?1.04:.75; r.y = 0; r.yaw = from > 0 ? -PI / 2 : PI / 2; A.loco.feet = {}; A.loco.on = false; A.loco.W = 0; A.clip = null; A.posture = 'stand'; POSTURE.stand(A.last); A.ft = 9; W.shot(SHOT.life); W.env = mixEnv({}, W.wantEnv(), 1); W.skyKey = ''; ok = true; if (Brain.onZone) Brain.onZone(); });
      let g = 0; while (!ok && g++ < 90) {B.warmRoom(z);yield}
    } yield* fn();
  },
  *stand(x, z, yaw = 0, gait = 'trot') { const c = ZONES[W.zone].x, A = W.A, d = Math.hypot(A.root.x - c - x, A.root.z - z); yield* A.walk(c + x, z, { gait: d > 1.1 ? gait : 'walk', yaw }); },
  /* 在中島後面忙完就繞回前面，不會被擋住 */
  *front() { const A = W.A, K = ZONES.kitchen.x; if (W.scene !== 'home' || W.zone !== 'kitchen' || A.root.z > .3) return; W.shot(SHOT.life); yield* B.down(); const x = A.root.x < K - 1.2 ? K - 1.75 : K + 1.42; if (Math.abs(A.root.x - x) > .4) yield* A.walk(x, -.62, { gait: 'trot', keep: 1 }); yield* A.walk(x, .85, { gait: 'trot', keep: 1 }); yield* A.walk(K + Math.sign(x - K) * rnd(.1, .7), 1.0, { gait: 'walk', yaw: 0 }); },
  *idle(k) { const A = W.A, c = CLIPS[k]; yield* B.front(); W.shot(SHOT.life); if (Math.abs(wrapAng(A.root.yaw)) > .9 && !Brain.place) yield* A.turn(rnd(-.35, .35)); yield* A.to(c.base); yield* A.run(k, { dur: c.loop ? Math.min(c.dur, 4) : undefined }); },
  *wander() { const A = W.A, z = ZONES[W.zone].x, n = 1 + (Math.random() * 2 | 0); W.shot(SHOT.life); yield* B.down(); for (let i = 0; i < n; i++) { const x = z + (W.zone === 'kitchen'?rnd(-2.1,1.15):rnd(-2.1, 2.1)), y = W.zone === 'kitchen' ? rnd(1.14, 1.3) : window.BluuRooms?.extra(W.zone) ? rnd(.38,1.1) : rnd(-.1, 1.1); yield* A.walk(x, y, { gait: Math.random() < .3 ? 'trot' : Math.random() < .5 ? 'slow' : 'walk', keep: i < n - 1 }); if (i < n - 1) continue; } yield* A.turn(rnd(-.4, .4)); if (Math.random() < .5) yield* A.run(pick(['sniffground', 'lookback', 'wag'])); },
  *go(x, z) { const A = W.A; W.shot(W.scene === 'park' ? SHOT.park : SHOT.life); yield* B.down(); const d = Math.hypot(A.root.x - x, A.root.z - z); yield* A.walk(x, z, { gait: d > 1.4 ? 'trot' : 'walk' }); yield* A.run('sniffground', { dur: 1.8 }); yield* A.turn(0); },
  *react(id, o) { const A = W.A; if (!Brain.place) W.shot(SHOT.near); const c = CLIPS[id]; if (id === 't_belly' && Brain.place) { yield* A.run('t_head'); return; } if (Math.abs(wrapAng(A.root.yaw)) > .8 && !Brain.place && id !== 't_tail') { if (A.loco.on) { A.loco.vT = 0; } yield* A.turn(0); } if (id === 't_tail' && !Brain.place) { yield* A.turn(-.6); } yield* A.to(c.base, 1.6); yield* A.run(id, o); if (c.base === 'back') yield* A.to('sit', 1.2); yield* A.wait(.3); W.shot(SHOT.life); },
  *pet() { const A = W.A; W.shot(SHOT.near); if (!Brain.place) { if (Math.abs(wrapAng(A.root.yaw)) > .8) yield* A.turn(0); } yield* A.to('sit', 1.8); A.play('t_pet'); while (Brain.petT > performance.now()) yield; A.stopClip(.4); yield* A.run('t_name', { dur: 1.6 }); W.shot(SHOT.life); },
  *lens() { const A = W.A; W.shot(SHOT.near); if (Math.abs(wrapAng(A.root.yaw)) > .5 && !Brain.place) yield* A.turn(0); yield* A.to('sit', 1.6); A.play('t_long'); while (Brain.holdT > performance.now()) yield; A.stopClip(.4); W.shot(SHOT.life); },
  *come(id) { const A = W.A; if (Brain.place) { yield* A.to('sit', 1.5); yield* A.run('t_name'); return; } if (W.scene === 'home') { const z = ZONES[W.zone].x, zz = W.zone === 'kitchen' ? 1.0 : .75; W.shot(SHOT.life); if (Math.hypot(A.root.x - z, A.root.z - zz) > .5) yield* A.walk(z, zz, { gait: 'trot', yaw: 0 }); else yield* A.turn(0); } else yield* A.turn(0); W.shot(SHOT.near); yield* A.to(CLIPS[id].base, 1.4); yield* A.run(id); W.shot(SHOT.life); },
  *one(id, o = {}) { const A = W.A, c = CLIPS[id]; if (c.cook) { Brain.kk = { id, o }; W.chef = true; yield* B.cookLoop(o.sec || Math.max(4, c.dur * 1.5)); return; } if (c.cat === '教練' && W.zone === 'gym') { yield* B.mat(); yield* A.to(c.base, 1.3); Brain.beatOn(c); const y = (c.yaw || 0) * DEG; W.shot(Object.assign({}, SHOT.coach, { off: [c.ox || 0, .84, .05] })); A.play(id, o); const T = c.loop ? Math.max(6, c.dur * 2) : c.dur; let t = 0; while (t < T) { A.root.yaw = damp(A.root.yaw, y, 6, A.dt); t += A.dt; yield; } A.stopClip(.4); Brain.beatOff(); return; }
    if(c.space){
      yield* B.down();yield* B.front();
      if(W.scene==='home'&&(A.root.z<.2||Math.abs(A.root.x-ZONES[W.zone].x)>1.88))
        yield* B.stand(0, W.zone==='kitchen'?1.21:.65)
    }
    W.shot(c.space?{w:2.48,h:2.39,off:[0,.89,.21],pitch:.18}:SHOT.near); if (!Brain.place && Math.abs(wrapAng(A.root.yaw - (c.yaw || 0) * DEG)) > .3) yield* A.turn((c.yaw || 0) * DEG); if (Brain.place && !['sit', 'lie', 'rest', 'flop', 'sit2', 'curl'].includes(c.base)) yield* B.down(); yield* A.to(c.base, 1.25); yield* A.run(id, Object.assign({ dur: c.loop ? Math.min(Math.max(c.dur * 2, 5), 10) : undefined }, o)); if (['back', 'side', 'curl', 'flop'].includes(c.base)) yield* A.to('sit', 1.2); W.shot(SHOT.life); },
  *func(id, sec) { const A = W.A, c = CLIPS[id]; yield* B.down(); W.shot(SHOT.near); if (W.scene === 'home' && Math.abs(A.root.x - ZONES[W.zone].x) > 1.8) yield* B.stand(0, W.zone === 'kitchen' ? 1.0 : .6); if (Math.abs(wrapAng(A.root.yaw)) > .25) yield* A.turn(0); yield* A.to(c.base, 1.3); if (c.loop && sec === undefined) { A.play(id); for (; ;) yield; } yield* A.run(id, { dur: sec || c.dur }); W.shot(SHOT.life); },
  *mat() { const A = W.A, x = ZONES.gym.x; W.shot(SHOT.coach); if (Math.hypot(A.root.x - x, A.root.z - .55) > .12) yield* A.walk(x, .55, { gait: 'trot', yaw: 0 }); },
  *coachLoop() {
    const A = W.A; yield* B.mat(); let sp = 0; for (; ;) {
      const { id, o } = Brain.ck, c = CLIPS[id]; Brain.ckNew = 0; yield* A.to(c.base, 1.35); A.play(id, { speed: o.speed || 1, fade: .45 }); Brain.beatOn(c, o); W.shot(Object.assign({}, SHOT.coach, { off: [c.ox || 0, .84, .05] }));
      while (!Brain.ckNew) { const v = Brain.view || 'front'; sp = v === '360' ? sp + A.dt * .55 : 0; const g = Brain.coachYaw(c,sp); A.root.yaw += wrapAng(g - A.root.yaw) * (1 - Math.exp(-5 * A.dt)); A.speed = Brain.pause ? 0 : (Brain.ck.o.speed || 1); if (!c.loop && A.ct >= A.dur) { A.ct = 0; A.cp = -1; } yield; }
      Brain.beatOff();
    }
  },
  *cookLoop(sec) {
    const A = W.A, f = HOME.furn.island.spot; W.chef = true; W.shot({ w: 2.7, h: 2.36, off: [0, 1.04, .3], pitch: 11 * DEG }); const up = HOME.furn.island.step; if (Math.hypot(A.root.x - f[0], A.root.z - f[1]) > .1 || A.root.y < up - .02) { yield* B.down(); if (A.root.z > -.2) { yield* A.walk(ZONES.kitchen.x + 1.45, .85, { gait: 'trot', keep: 1 }); yield* A.walk(ZONES.kitchen.x + 1.35, -.62, { gait: 'trot', keep: 1 }); } yield* A.walk(f[0] + .74, f[1] - .06, { gait: 'walk', yaw: -PI / 2 }); yield* A.hop(f[0], up, f[1], 0, { h: .16, biped: 1, land: () => Snd.play('land') }); Brain.place = { x: f[0] + .74, z: f[1] - .06, yaw: PI / 2 }; }
    let t = 0; for (; ;) { const { id, o } = Brain.kk; Brain.kkNew = 0; yield* A.to('stand2', 1.4); A.play(id, Object.assign({ fade: .5 }, o)); while (!Brain.kkNew) { W.chef = true; t += A.dt; if (sec && t > sec) { A.stopClip(.4); W.chef = false; return; } yield; } }
  },
  *eat(o) { const A = W.A, f = HOME.furn.table, K = ZONES.kitchen.x; W.shot({ w: 2.5, h: 2.1, lock: [f.x - .1, .92, .1], pitch: 13 * DEG }); if (!Brain.place) { if (A.root.z > -.2) yield* A.walk(K + 1.30, .85, { gait: 'trot', keep: 1 }); yield* A.walk(K + 1.45, -.62, { gait: 'walk', yaw: PI / 2 }); yield* A.hop(f.x, f.floor, -.54, 0, { biped: 1, land: () => Snd.play('land') }); Brain.place = { x: K + 1.45, z: -.62 }; } yield* A.to('sit2', 1.3); A.play('ck_eat', o); let t = 0; const T = o.sec || 12; while (t < T || o.stay) { t += A.dt; yield; } A.stopClip(.4); yield* A.run('emo_happy'); yield* B.down(); W.shot(SHOT.life); },

  /* 家具 */
  *at(f, gait) { const A = W.A, s = f.spot, d = Math.hypot(A.root.x - s[0], A.root.z - s[1]), near = { w: 3.3, h: 2.6, lock: [clamp((s[0] + f.x) / 2, ZONES[W.zone].x - 1.9, ZONES[W.zone].x + 1.9), .98, -.3], pitch: 9 * DEG }; let set = d < 1.6; W.shot(set ? near : Object.assign({}, SHOT.life, { w: 3.5, h: 2.6 })); const each = q => { if (!set && Math.hypot(A.root.x - s[0], A.root.z - s[1]) < 1.5) { set = true; W.shot(near); } }; if (W.zone === 'kitchen' && s[1] < -.3 && A.root.z > 0) { const x = f.x < ZONES.kitchen.x - .5 ? ZONES.kitchen.x - 1.75 : ZONES.kitchen.x + 1.40; yield* A.walk(x, .8, { gait: 'trot', keep: 1 }); yield* A.walk(x, -.62, { gait: 'trot', keep: 1 }); } yield* A.walk(s[0], s[1], { gait: gait || (d > 1.5 ? 'trot' : 'walk'), yaw: s[2], each }); if (!set) W.shot(near); },
  *careSpot(f,id){
    const A=W.A;yield* B.at(f);
    Brain.lookAt=[f.x,f.cy,f.z];yield* A.wait(.65);Brain.lookAt=null;
    yield* A.turn(0);yield* A.to(CLIPS[id].base);yield* A.run(id);
    yield* A.to('stand');W.shot(SHOT.life);
  },
  *f_medicine(f){yield* B.careSpot(f,'h_med')},
  *f_calendar(f){yield* B.careSpot(f,'h_period')},
  *f_files(f){yield* B.careSpot(f,'h_report')},
  *f_computer(f){yield* B.careSpot(f,'h_think')},
  *f_cooler(f){yield* B.careSpot(f,'h_water')},
  *f_bed(f) {
    const A = W.A, y = f.floor; if (!Brain.place) { yield* B.at(f, 'slow'); yield* A.run('yawn', { dur: 2.6 }); yield* A.hop(f.x, y, f.z + .14, PI, { land: () => Snd.play('squish') }); Brain.place = { x: f.x, z: f.spot[1], yaw: 0 }; } W.shot({ w: 2.9, h: 2.1, lock: [f.x, .60, f.z + .2], pitch: 16 * DEG });
    yield* A.run('s_pillow'); { const y0 = A.root.yaw; yield* A.turn(y0 + PI * .9); yield* A.turn(0); } yield* A.to('lie'); yield* A.to('curl'); yield* A.run('s_curl'); A.sleep = 1; const T = W.nightSession ? Infinity : W.tod === 'night' ? 60 : 26; let t = 0;
    while (t < T) { const k = wt({ s_breath: 5, s_ear: 2, s_paw: 1.4, s_turn: .9 }), c = CLIPS[k]; yield* A.to(c.base, .7); A.sleep = 1; A.play(k, { fade: .8 }); let u = 0; while (u < c.dur) { u += A.dt; yield; } A.stopClip(.8); t += c.dur; }
    yield* B.wakeUp(1);
  },
  *wakeUp(q) { const A = W.A; yield* A.to('curl', .9); A.sleep = .4; yield* A.run('s_wake', { speed: q ? 1 : 1.5 }); A.sleep = 0; yield* A.to('lie'); yield* A.run('s_stretch'); yield* B.down(); W.shot(SHOT.life); },
  *f_sofa(f) { const A = W.A; yield* B.at(f); yield* A.turn(PI); yield* A.hop(f.x - .38, f.floor, f.z + .06, 0, { land: () => Snd.play('squish') }); Brain.place = { x: f.x - .3, z: f.spot[1] }; W.shot({ w: 2.8, h: 2.1, lock: [f.x - .1, .98, -.7], pitch: 9 * DEG }); yield* A.to('lie'); yield* A.run(pick(['emo_relaxed', 'bored'])); yield* A.to('rest'); A.mood({ relaxed: .9 }); yield* A.wait(5); A.mood({}); yield* A.to('sit'); yield* B.down(); },
  *f_desk(f) { const A = W.A, C1 = ZONES.study.x; yield* B.at(f); yield* A.hop(C1 - .90, f.floor, -1.55, 0, { h: .5, biped: 1, land: () => Snd.play('land') }); Brain.place = { x: C1 - 2.05, z: -.75, yaw: .3 }; W.shot({ w: 2.5, h: 2.1, lock: [f.x, .98, -.7], pitch: 12 * DEG }); W.prop('glasses', FACE); yield* A.to('sit2'); const T0 = W.outfit.face; if (!T0) W.outfit.face = 'glasses'; try { yield* A.run('f_write', { dur: 6 }); yield* A.run('f_daze', { dur: 6 }); yield* A.run('f_write', { dur: 5 }); } finally { W.outfit.face = T0; } yield* A.run('co_bedwake', { dur: 3 }); yield* B.down(); },
  *f_toys(f) { const A = W.A; yield* B.at(f); W.partT.lid = { r: [-104, 0, 0], k: 7 }; Snd.play('door'); yield* A.wait(.4); yield* A.run('f_dig'); W.partT.lid = { r: [0, 0, 0], k: 6 }; yield* A.walk(1.0, .75, { gait: 'trot', yaw: 0 }); W.shot(SHOT.life); yield* A.run('f_ball'); },
  *f_pot(f) { const A = W.A; yield* B.at(f); W.goal.yaw = -34 * DEG; yield* A.run('sniffflower'); yield* A.to('stand2'); yield* A.run('f_water'); W.goal.yaw = 0; },
  *f_window(f) { const A = W.A; yield* B.at(f); yield* A.hop(f.x, f.floor, -1.60, PI, { land: () => Snd.play('land') }); Brain.place = { x: f.x, z: f.spot[1] }; W.shot({ w: 3.0, h: 2.4, lock: [f.x + .1, 1.15, -1.1], yaw: -36 * DEG, pitch: 7 * DEG }); yield* A.to('sit'); yield* A.run('f_window', { dur: 12 }); yield* A.turn(0); yield* B.down(); },
  *f_fridge(f) { const A = W.A; yield* B.at(f); W.goal.yaw = 26 * DEG; W.partT.fdoor = { r: [0, -112, 0], k: 5 }; Snd.play('door'); yield* A.wait(.5); yield* A.to('stand2'); yield* A.run('f_peek'); W.partT.fdoor = { r: [0, 0, 0], k: 7 }; yield* A.wait(.4); Snd.play('door'); yield* A.turn(0); W.goal.yaw = 0; yield* A.to('sit'); yield* A.run('sig_tilt'); },
  *f_mirror(f) { const A = W.A; yield* B.at(f); W.shot({ w: 2.7, h: 2.3, lock: [f.x + .1, 1.02, -1.0], yaw: 25 * DEG, pitch: 6 * DEG }); yield* A.to('stand2'); yield* A.run('f_mirror'); yield* A.turn(0); W.shot(SHOT.life); },
  *f_dress(f) { const A = W.A; yield* B.at(f); W.partT.dressL = { r: [0, -112, 0], k: 5 }; W.partT.dressR = { r: [0, 112, 0], k: 5 }; Snd.play('door'); yield* A.wait(.6); yield* A.run('f_dig', { dur: 2.6 }); if (Brain.onDress) Brain.onDress(); W.partT.dressL.r = W.partT.dressR.r = [0, 0, 0]; yield* B.stand(-1.2, .4); yield* B.outfit(); },
  *outfit() { const A = W.A; W.shot(SHOT.near); yield* A.turn(0); Snd.play('shine'); W.icon('spark', 4); { let t = 0; const y0 = A.root.yaw; yield* A.to('stand', 1.6); A.play('_hop', { dur: 1.1 }); A.hopLift = 0; while (t < .85) { t += A.dt; const u = clamp(t / .8); A.root.yaw = y0 + TAU * ease.io(u); A.hopLift = .2 * Math.sin(u * PI); yield; } A.root.yaw = y0; A.hopLift = 0; A.stopClip(.2); } yield* A.to('sit', 1.5); yield* A.run('t_show'); W.shot(SHOT.life); },
  *f_record(f) { const A = W.A; yield* B.at(f); yield* A.run('t_paw', { side: 'R', dur: 1.2 }); W.partT.tone = { r: [0, 24, 0], k: 5 }; W.playing = true; Brain.tune = Snd.tune; Snd.unlock(); Snd.music('dance'); yield* B.stand(-1.4, .4); W.shot({ w: 3.2, h: 2.5, lock: [f.x + .9, .95, -.2], pitch: 9 * DEG }); yield* A.to('sit'); yield* A.run('f_dj', { dur: 9 }); yield* A.to('stand2'); yield* A.run('da_free', { dur: 9 }); W.playing = false; W.partT.tone.r = [0, 0, 0]; Snd.music(Brain.tune || null); yield* A.to('sit'); },
  *f_mat() { const k = pick(['yo_cat', 'yo_tree', 'mv_side', 'yo_child', 'mv_jack', 're_breath']); yield* B.one(k); },
  *f_tv(f) { const A = W.A; yield* B.at(f); W.tvOn = true; W.shot({ w: 3.5, h: 2.4, lock: [-2.15, .92, -.4], yaw: -4 * DEG, pitch: 9 * DEG }); yield* A.to('sit'); yield* A.run('f_tv', { dur: 16 }); W.tvOn = false; yield* A.turn(0); W.shot(SHOT.life); },
  *f_rug(f) { const A = W.A; yield* B.at(f); W.shot(SHOT.life); yield* A.to('back'); yield* A.run('f_paint'); yield* A.to('lie'); yield* A.run('emo_relaxed'); yield* A.to('sit'); },
  *f_case(f) { const A = W.A; yield* B.at(f); W.goal.yaw = -28 * DEG; W.partT.case = { r: [-108, 0, 0], k: 6 }; Snd.play('door'); yield* A.wait(.4); yield* A.to('stand2'); yield* A.run('f_pack'); W.partT.case.r = [0, 0, 0]; yield* A.turn(0); W.goal.yaw = 0; },
  *f_tent(f) { const A = W.A; yield* B.at(f); yield* A.run('f_peek', { dur: 2.2 }); yield* A.walk(f.x, .62, { gait: 'walk', yaw: 0 }); yield* A.back(1.04); W.shot({ w: 2.9, h: 2.4, lock: [f.x - .2, .95, -.6], pitch: 8 * DEG }); yield* A.to('lie'); yield* A.run('emo_relaxed'); yield* A.to('rest'); yield* A.run('emo_relaxed'); yield* A.to('sit'); yield* A.run('sig_tilt'); yield* A.walk(f.x - .2, .6, { yaw: 0 }); },
  *f_door(f) { const A = W.A; yield* B.at(f); W.partT.door = { r: [0, 96, 0], k: 5 }; Snd.play('door'); yield* A.wait(.7); yield* B.toPark(); },
  *f_island() { const L = ['ck_wash', 'ck_cut', 'ck_mix', 'ck_pan', 'ck_taste', 'ck_plate']; for (const k of [pick(L.slice(0, 2)), L[2], L[3], L[5]]) { Brain.kk = { id: k, o: { dish: pick(['d_curry', 'd_pasta', 'd_salad', 'd_don']) } }; yield* B.cookLoop(k === 'ck_plate' ? 4.4 : 4.8); } W.chef = false; yield* B.front(); },
  *f_stove(f) { const A = W.A; yield* B.at(f); W.goal.yaw = 30 * DEG; yield* A.to('stand2'); yield* A.run('f_peek'); W.goal.yaw = 0; yield* A.to('stand'); yield* B.front(); yield* A.run('sniffair'); }, *f_sink() { Brain.kk = { id: 'ck_wash', o: {} }; yield* B.cookLoop(8); yield* B.front(); }, *f_pantry(f) { const A = W.A; yield* B.at(f); W.goal.yaw = -26 * DEG; yield* A.to('stand2'); yield* A.run('f_peek'); yield* A.turn(0); W.goal.yaw = 0; }, *f_table() { yield* B.eat({ dish: pick(['d_ramen', 'd_don', 'd_cake', 'd_pasta', 'd_pancake']) }); },
  *f_gmirror(f) { const A = W.A; yield* B.at(f); W.shot({ w: 3.2, h: 2.4, lock: [f.x + .2, .98, -.8], yaw: 24 * DEG, pitch: 7 * DEG }); yield* A.to('stand2'); Brain.beatOn(CLIPS.da_free); yield* A.run('da_free', { dur: 9 }); Brain.beatOff(); yield* A.turn(0); }, *f_rack() { yield* B.one('mv_curl'); }, *f_roller() { yield* B.one('mv_roll'); },
  *f_yball(f) { const A = W.A; yield* B.at(f); yield* A.to('stand2'); for (let i = 0; i < 3; i++) { yield* A.run('t_paw', { dur: 1.1, side: i % 2 ? 'L' : 'R' }); Snd.play('boing'); } yield* A.turn(0); yield* A.to('sit'); yield* A.run('emo_happy'); },

  /* 需要走動的動作 */
  *lap(gait, n = 2) { const A = W.A; yield* B.down(); if (W.scene === 'park') { W.shot(SHOT.park); yield* A.walk(A.root.x + (gait === 'run' ? 7 : gait === 'trot' ? 4 : 2.2), .15, { gait }); yield* A.turn(0); return; } const z = ZONES[W.zone].x, y = W.zone === 'kitchen' ? 1.0 : .6; W.shot({ w: 4.6, h: 2.7, lock: [z, .9, .1], pitch: 11 * DEG }); for (let i = 0; i < n; i++) { yield* A.walk(z + 1.9, y + .35, { gait, keep: 1 }); yield* A.walk(z + 1.5, y - .35, { gait, keep: 1 }); yield* A.walk(z - 1.9, y - .25, { gait, keep: 1 }); yield* A.walk(z - 1.5, y + .35, { gait, keep: 1 }); } yield* A.walk(z, y, { gait: 'walk', yaw: 0 }); W.shot(SHOT.life); },
  *x_walkslow() { yield* B.lap('slow', 1); }, *x_walk() { yield* B.lap('walk', 1); }, *x_trot() { yield* B.lap('trot'); }, *x_run() { yield* B.lap('run', 2); }, *x_backpack() { const o = W.outfit.back; W.outfit.back = 'backpack'; try { yield* B.lap('walk', 1); } finally { W.outfit.back = o; } },
  *x_hopping() { const A = W.A; yield* B.down(); yield* A.turn(0); W.shot(SHOT.life); for (let i = 0; i < 4; i++) { const r = A.root, d = i % 2 ? -1 : 1; yield* A.hop(r.x + .35 * d, 0, r.z, 0, { dur: .42, h: .20, land: () => { Snd.play('land'); W.puff(4); } }); } }, *x_stop() { const A = W.A; yield* B.down(); const z = W.scene === 'park' ? A.root.x + 2.2 : ZONES[W.zone].x + 1.6; W.shot({ w: 4.2, h: 2.6, lock: W.scene === 'park' ? null : [ZONES[W.zone].x, .9, .1], off: [0, .9, 0], pitch: 10 * DEG }); if (W.scene !== 'park') yield* A.walk(z - 3.2, .8, { gait: 'trot', keep: 1 }); yield* A.walk(z, .8, { gait: 'run' }); yield* A.run('restsit', { dur: 2.6 }); W.shot(SHOT.life); },
  *x_turns() { const A = W.A; yield* B.down(); W.shot(SHOT.life); yield* A.turn(1.4); yield* A.wait(.2); yield* A.turn(-1.4); yield* A.wait(.2); yield* A.turn(0); }, *x_turnspot() { const A = W.A; yield* B.down(); W.shot(SHOT.life); const y = A.root.yaw; for (const k of [1.6, 3.2, 4.8, TAU]) yield* A.turn(y + k); yield* A.turn(0); },
  *x_sig_spin() { const A = W.A; yield* B.down(); W.shot(SHOT.near); yield* A.turn(0); yield* A.to('stand', 1.4); let t = 0; const y = A.root.yaw; Snd.play('whoosh'); A.play('_hop', { dur: 1.35 }); while (t < 1.1) { t += A.dt; const u = clamp((t - .12) / .9); A.root.yaw = y + TAU * ease.io(u); A.hopLift = .13 * Math.abs(Math.sin(u * TAU)); yield; } A.root.yaw = y; A.hopLift = 0; A.stopClip(.2); Snd.play('land'); yield* A.to('sit', 1.6); W.icon('spark', 3); A.mood({ happy: .55 }); yield* A.wait(1.6); A.mood({}); W.shot(SHOT.life); },
  *x_roll() { const A = W.A; yield* B.down(); yield* A.turn(0); W.shot(SHOT.life); yield* A.to('back'); yield* A.run('f_paint'); yield* A.to('sit'); }, *x_s_all() { yield* B.withZone('bed', () => B.f_bed(HOME.furn.bed)); }, *x_open() { const A = W.A, z = W.scene === 'home' ? ZONES[W.zone].x : A.root.x; W.cut(() => { A.root.x = z - 3.3; A.root.z = .8; A.root.yaw = PI / 2; W.shot(SHOT.life); }); yield* A.wait(.35); W.goal.lock = [z, .88, .2]; yield* A.walk(z, .75, { gait: 'trot', yaw: 0 }); yield* A.to('sit', 1.3); W.shot(SHOT.near); yield* A.run('sig_wave'); W.shot(SHOT.life); },
  *x_leave() { yield* B.withZone('study', () => B.f_door(HOME.furn.door)); }, *x_restmode() { const A = W.A; yield* B.down(); yield* A.turn(0); yield* A.run('sniffground', { dur: 1.6 }); yield* A.to('lie'); yield* A.run('bored'); yield* A.to('rest'); A.mood({ relaxed: 1 }); yield* A.wait(5); A.mood({}); }, *x_toy() { yield* B.withZone('living', () => B.f_toys(HOME.furn.toys)); }, *x_swipe() { const A = W.A; W.shot(SHOT.near); yield* A.turn(0); yield* A.to('sit', 1.4); let t = 0; while (t < 5) { t += A.dt; const h = A.rig.hc; W.gazeT = .3; A.look = [h[0] + 1.6 * Math.sin(t * 1.9), h[1] + .5 * Math.sin(t * 2.7), h[2] + 1.4]; yield; } W.shot(SHOT.life); },

  /* —— 花園 —— */
  *toPark() { const A = W.A; let ok = false; if (W.scene !== 'park') { yield* B.down(); W.cut(() => { PARK.build(); W.scene = 'park'; const r = A.root; r.x = -2; r.y = 0; r.z = .15; r.yaw = PI / 2; A.loco.on = false; A.loco.W = 0; A.loco.feet = {}; A.clip = null; A.posture = 'stand'; POSTURE.stand(A.last); W.env = mixEnv({}, W.wantEnv(), 1); W.shot(SHOT.park); ok = true; if (Brain.onZone) Brain.onZone(); }); let g = 0; while (!ok && g++ < 90) yield; } yield* A.walk(.6, .15, { gait: 'trot' }); },
  *stroll() {
    const A = W.A, r = A.root; W.shot(SHOT.park); yield* A.walk(r.x + rnd(2.6, 5.2), PARK.pw(r.x + 3) + rnd(-.2, .25), { gait: wt({ walk: 5, slow: 1, trot: 2.4 }) }); const wet = W.weather === 'rain', sn = W.weather === 'snow';
    const k = wt({ flower: sn ? .2 : 2, fly: wet || sn || W.tod === 'night' ? 0 : 1.7, puddle: sn ? 0 : wet ? 2.4 : 1, roll: wet ? 0 : 1, rest: 1.2, back: 1, sniff: 1.5, shake: wet || A.wet > .3 ? 2.6 : 0, snow: sn ? 3 : 0, stars: W.tod === 'night' && !wet ? 1.6 : 0 });
    if (k === 'flower') { yield* A.turn(PI * .86); yield* A.run('sniffflower'); } if (k === 'fly') yield* B.butterfly(); if (k === 'puddle') yield* B.puddle(); if (k === 'roll') { yield* A.walk(r.x + .4, 1.25, { yaw: 0 }); yield* A.to('back'); yield* A.run('f_paint'); yield* A.to('lie'); } if (k === 'rest') { yield* A.turn(.25); yield* A.run('restsit'); } if (k === 'back') yield* A.run('lookback'); if (k === 'sniff') yield* A.run('sniffground'); if (k === 'shake') { yield* A.turn(.3); yield* A.run('shakeoff'); A.wet = 0; } if (k === 'snow') { yield* A.turn(0); yield* A.run('w_snow'); } if (k === 'stars') { yield* A.turn(0); yield* A.run('w_star'); }
  },
  *butterfly() { const A = W.A, b = PARK.fly[Math.random() * 3 | 0]; let t = 0; Snd.play('bark'); while (t < 5) { t += A.dt; Brain.lookAt = b.p; const dx = b.p[0] - A.root.x; if (Math.abs(dx) > .7 && !A.loco.on) { const g = A.walk(clamp(b.p[0] - .3 * Math.sign(dx), A.root.x - 2.4, A.root.x + 2.4), clamp(b.p[2], -.3, .7), { gait: 'trot' }); let q = g.next(), k = 0; while (!q.done && k++ < 80) { t += A.dt; Brain.lookAt = b.p; yield; q = g.next(); } } const r = A.root; yield* A.hop(r.x + .22 * Math.sign(dx || 1), 0, r.z, Math.sign(dx || 1) * 1.2, { dur: .46, h: .3, land: () => W.puff(4) }); t += 1; } Brain.lookAt = null; yield* A.run('tilt', { fade: .4 }); },
  *puddle() { const A = W.A; let p = null, d = 1e9; for (const q of PARK.pud) for (const o of [-1, 0, 1]) { const x = q.x + (Math.round(A.root.x / PARK.L) + o) * PARK.L, e = x - A.root.x; if (e > -.5 && e < d) { d = e; p = [x, q.z]; } } if (!p || d > 13) return; yield* A.walk(p[0] - .75, p[1], { gait: d > 3 ? 'run' : 'trot' }); yield* A.turn(PI / 2); for (let i = 0; i < 3; i++) yield* A.hop(p[0] + (i % 2 ? .12 : -.12), 0, p[1], i === 2 ? 0 : PI / 2, { dur: .44, h: .3, land: () => { for (const c of [-.2, .2]) W.onStepPark({ x: p[0] + c, y: 0, z: p[1] }); } }); yield* A.walk(p[0] + 1.0, .2, { gait: 'trot', yaw: .2 }); yield* A.run('shakeoff'); A.wet = 0; },
  *x_butterfly() { yield* B.ensurePark(); yield* B.butterfly(); }, *x_puddle() { yield* B.ensurePark(); yield* B.puddle(); }, *ensurePark() { if (W.scene !== 'park') yield* B.toPark(); }, *x_sniffflower() { if (W.scene === 'park') { yield* W.A.turn(PI * .86); yield* W.A.run('sniffflower'); } else yield* B.withZone('living', () => B.f_pot(HOME.furn.pot)); },
  /* 野餐 */
  *picnic(d) { const A = W.A; yield* B.ensurePark(); const x = A.root.x + 1.6; PARK.picnic = { x, z: 1.55 }; W.shot({ w: 3.5, h: 2.4, lock: [x, .70, 1.0], pitch: 17 * DEG }); yield* A.walk(x - .15, 1.35, { gait: 'trot', yaw: 0 }); yield* A.to('sit2'); A.play('ck_eat', { dish: d || 'd_riceball' }); let t = 0; while (t < 14) { t += A.dt; yield; } A.stopClip(.4); yield* A.run('emo_happy'); PARK.picnic = null; }
};
/* 舞蹈：開燈、放音樂 */
Brain.beatOn = (c, o = {}) => { if (c.dance || c.bpm) { W.partyT = 1; Brain.preTune = Snd.tune; if (o.music !== false) { Snd.unlock(); Snd.music('dance'); } } }; Brain.beatOff = () => { if (W.partyT) { W.partyT = 0; Snd.music(Brain.preTune || null); } };

/* 沒有獨立片段、由行為演出的動作，也登記進圖鑑 */
for (const [id, n, cat] of [['sig_spin', '開心轉圈', '招牌'], ['turnspot', '原地轉身', '待機'], ['walkslow', '慢速行走', '移動'], ['walk', '正常行走', '移動'], ['trot', '開心小跑', '移動'], ['run', '短距離奔跑', '移動'], ['hopping', '蹦蹦跳跳', '移動'], ['stop', '緩慢停止', '移動'], ['turns', '左右轉向', '移動'], ['butterfly', '追蝴蝶', '移動'], ['puddle', '踩水坑', '移動'], ['roll', '草地翻滾', '移動'], ['backpack', '旅行背包行走', '移動'], ['swipe', '滑動螢幕：視線跟隨', '觸摸'], ['toy', '點擊玩具', '觸摸'], ['open', '打開 App', '觸摸'], ['leave', '切換房間', '觸摸'], ['restmode', '進入休息模式', '觸摸'], ['s_all', '完整睡眠流程', '睡眠']]) CLIPS[id] = { id, n, cat, act: 1, base: 'stand', dur: 6, fn() { } };

/* BLUU LIFE · 具名待機動作 IDL001–040。耳朵、尾巴、視線與呼吸另由每幀彈簧疊加。 */
(()=>{
 const key=n=>'IDL'+String(n).padStart(3,'0');
 const idle=(n,id,name,base,dur,fn,animated=false)=>C(id,name,'待機',{base,dur,code:key(n),animated},(P,t,X)=>{
  const e=env(t,0,Math.min(.48,dur*.23),dur-Math.min(.64,dur*.26),dur-.02);fn(P,t,e,X)
 });
 for(const [n,id] of [[4,'breathe'],[8,'lookaround'],[13,'wag'],[16,'earshake'],[18,'sniffair'],[21,'yawn'],[22,'stretch'],[28,'bored']])Object.assign(CLIPS[id],{code:key(n),animated:[13,16,22].includes(n)});
 idle(1,'stand_idle','基礎站立','stand',6,(p,t,e)=>{p.wag=7*e;p.wf=1.15;p.hh+=.008*S1(t,.35);p.side+=2.8*e*S1(t,.21)});
 idle(2,'sit_idle','基礎坐姿','sit',6.8,(p,t,e)=>{p.fl_x-=.047*e;p.fr_x+=.047*e;p.el-=5*e;p.er-=5*e;p.wag=4*e;F(p,{restM:.56*e})});
 idle(3,'rest_idle','基礎趴姿','rest',6,(p,t,e)=>{p.hp+=2*e;p.hh-=.012*e;F(p,{drowsy:.7*e,restM:e});p.wag=2.8*e});
 idle(5,'blink_fast','快速眨眼','sit',1.5,(p,t,e)=>{F(p,{blink:env(t,.33,.396,.432,.514)});p.hp+=1.7*env(t,.32,.4,.43,.61)});
 idle(6,'blink_slow','慢速眨眼','sit',3.4,(p,t,e)=>{F(p,{blink:env(t,.38,1.14,1.63,2.74),restM:.2*e});p.hp+=4.5*e;p.hh-=.016*e});
 idle(7,'blink_twice','連續眨眼','sit',2.2,(p,t,e)=>{F(p,{blink:env(t,.33,.4,.47,.56)+env(t,.64,.71,.75,.86),browRound:.5*e});p.hr+=7*e;p.er+=10*env(t,.66,.78,.93,1.21)});
 idle(9,'sky_watch','抬頭看','sit',4.3,(p,t,e)=>{p.look=1-e;p.gy+=7*env(t,.1,.25,3.45,4.1);p.hp-=20*e;p.hh+=.046*e;p.elf-=19*e;p.erf-=19*e;F(p,{wide:.3*e,browRound:.45*e})});
 idle(10,'paw_watch','低頭看','sit',3.9,(p,t,e)=>{p.hp+=20*e;p.gy-=5*e;p.look*=1-e;p.hy+=9*e*S1(t,.31);p.hr-=4*e;p.fl_z+=.06*e;F(p,{focus:.6*e})});
 for(const [n,s] of [[11,1],[12,-1]]){
   const lr=s===1?'l':'r',漢=s===1?'左':'右',ear='e'+lr,other=s===1?'er':'el',paw='f'+lr;
   idle(n,'headtilt_'+lr,漢+'側歪頭','sit',3.15,(p,t,e)=>{
    const a=kf(t,[[0,0],[.19,-.05],[.64,1.04],[.86,.94],[2.26,1],[3.1,0]]);
    p.hr+=s*24*a;p.hy+=s*8*e;p.side+=s*3.5*e;p[ear]-=10*e;p[other]+=11*e;
    F(p,{[s===1?'browRoundR':'browRoundL']:.66*e,smile:.32*e})
   });
   idle(n+3,'ear_flick_'+lr,'抖'+漢+'耳','sit',1.88,(p,t,e)=>{
    const b=env(t,.23,.31,.41,.86);
    p[ear]+=(26+17*S1(t,5.1,-.22))*b;p[ear+'f']+=24*S1(t,5.1,.1)*b;p.hr+=s*4.6*b;p[other]-=2*b;
    F(p,{[s===1?'blinkL':'blinkR']:.58*b})
   },true);
   idle(n+12,'lift_paw_'+lr,'抬起'+漢+'爪','sit',3.5,(p,t,e)=>{
    p[paw+'_y']+=.205*e;p[paw+'_z']+=.153*e;p[paw+'_p']-=42*e;p.hy+=12*s*e;p.hp+=12*e;p.side-=s*4*e;p.wag=12*e;
    F(p,{browRound:.4*e,smile:.4*e})
   });
 }
 idle(17,'nose_twitch','鼻子嗅嗅','stand',2.6,(p,t,e)=>{
  const w=env(t,.23,.36,.80,1.04)+env(t,1.22,1.4,1.78,2.12);
  p.ny+=.010*S1(t,4.5)*w;p.nx+=.005*S1(t,3.7)*w;p.hz+=.046*w;p.elf+=6*w;p.erf+=5*w;F(p,{focus:.38*e})
 });
 idle(19,'tongue_tip','吐小舌頭','sit',2.7,(p,t,e)=>{F(p,{blep:env(t,.6,.8,1.75,2.02),smile:e,happy:.25*e});p.hr-=8*e;p.wag=15*e});
 idle(20,'lick_nose','舔舔鼻子','sit',2.1,(p,t,e)=>{const b=env(t,.51,.69,.77,1.05);F(p,{lick:b,blink:env(t,.61,.71,.78,.92)});p.hp-=5*b;p.ny+=.006*b;p.hr+=3*e});
 idle(25,'scratch_ear','抓抓耳朵','sit',3.85,(p,t,e)=>{
  const v=env(t,.6,.92,2.73,3.22),beat=S1(t,4.8);
  p.hr+=20*e;p.hp+=9*e;p.side-=6*e;p.hl_x+=.155*v;p.hl_y+=(.32+.04*beat)*v;p.hl_z+=.15*v;p.el+=(18+7*beat)*v;p.elf+=9*v;F(p,{blinkL:v,smile:.5*e})
 },true);
 idle(26,'shake_body','抖抖身體','stand',2.3,(p,t,e)=>{
  const b=env(t,.18,.36,1.26,1.82);p.roll+=16*S1(t,3.9)*b;p.hr+=19*S1(t,3.9,.13)*b;p.hy+=11*S1(t,3.9)*b;p.wag=23*b;p.wf=3.9;p.elf+=17*S1(t,3.9,.33)*b;p.erf-=17*S1(t,3.9,.33)*b;F(p,{blink:b})
 },true);
 idle(27,'sit_adjust','調整坐姿','sit',2.95,(p,t,e)=>{const b=env(t,.16,.58,1.24,1.92);p.py+=.043*b;p.px+=.034*e;p.pz-=.032*b;p.fl_z+=.057*env(t,.47,.83,1.43,2);p.fr_z-=.032*env(t,1,1.4,1.75,2.35);p.hr-=5*e});
 idle(29,'settle_down','慢慢趴下','lie',5.6,(p,t,e)=>{const a=smooth(.4,2.55,t);p.hh+=(.072-.236*a);p.py+=.075*(1-a);p.hp+=6*a;p.fl_x+=.115*a;p.fr_x-=.115*a;p.el-=6*a;p.er-=6*a;F(p,{drowsy:.89*a,restM:.6*a})});
 idle(30,'lift_head','趴著抬頭','rest',4.7,(p,t,e)=>{const b=env(t,.28,.87,3.04,4.28);p.hh+=.185*b;p.hp-=14*b;p.hy+=14*e;p.er+=19*b;p.el+=8*b;F(p,{wide:.43*b,browRound:.48*b})});
 idle(31,'cloud_rest','雲朵趴','flop',7,(p,t,e)=>{p.hh-=.01*e;p.belly+=.036*e;p.wag=4*e;p.erf+=8*e;p.elf+=8*e;F(p,{blink:.94*e,restM:.66*e})});
 idle(32,'blue_curl','藍色糰子','curl',6.2,(p,t,e)=>{p.hp+=6*e;p.hsq-=.034*e;p.belly+=.056*e;p.tc+=9*e;p.fl_z-=.038*e;F(p,{blink:e,smile:.2*e})});
 idle(33,'paws_fold','小爪交疊','lie',5.3,(p,t,e)=>{p.fl_x-=.174*e;p.fr_x+=.149*e;p.fl_y+=.166*e;p.fl_z+=.202*e;p.fr_z+=.117*e;p.hh+=.164*e;p.hz+=.044*e;p.fl_t-=42*e;p.fr_t+=38*e;p.hp+=4*e;p.hr+=7*e;F(p,{smile:.7*e})});
 idle(34,'side_l','左側躺','side',5.4,(p,t,e)=>{p.hr+=6*e;p.hh-=.023*e;p.fl_z+=.031*e;p.tu+=7*e;F(p,{drowsy:.72*e,restM:.52*e})});
 idle(35,'side_r','右側躺','side',5.4,(p,t,e)=>{
  for(const k of ['px','twist','roll','side','hx','hy','hr','ts'])p[k]*=-1;
  for(const leg of ['f','h'])for(const axis of ['x','y','z','u','v','w','s','p','t','a']){
   const l=leg+'l_'+axis,r=leg+'r_'+axis,sign=['x','t','w'].includes(axis)?-1:1;
   [p[l],p[r]]=[sign*p[r],sign*p[l]]
  }
  p.hh-=.017*e;p.fr_z+=.048*e;p.erf+=5*e;F(p,{blink:.85*e,smile:.32*e})
 });
 idle(36,'back_idle','仰躺','back',6,(p,t,e)=>{p.fl_u+=.042*e;p.fr_u-=.035*e;p.belly+=.046*e;p.hr+=4.8*S1(t,.25)*e;p.wag=8*e;F(p,{happy:.63*e,smile:e})});
 idle(37,'mini_roll','小幅翻滾','back',4.6,(p,t,e)=>{const s=S1(t,.55)*e;p.roll+=19*s;p.px+=.065*s;p.hr+=9*s;p.fl_u+=.046*s;p.fr_u-=.046*s;p.wag=20*e;F(p,{happy:e,beam:e})},true);
 idle(38,'alert','突然警覺','stand',2.9,(p,t,e)=>{const b=env(t,.23,.39,1.54,2.61);p.el+=36*b;p.er+=32*b;p.hh+=.041*b;p.tu+=26*b;p.hp-=7*b;p.hy+=18*b;F(p,{wide:b,browUp:b,O:.35*b})},true);
 idle(39,'sigh','放鬆嘆氣','sit',4.9,(p,t,e)=>{const b=env(t,1.19,1.64,2.74,3.6);p.breath+=.047*e-.073*b;p.sq-=.056*b;p.hp+=7*b;p.hh-=.033*b;p.el-=8*b;p.er-=8*b;F(p,{blink:b,sigh:b,browLevel:.22*b})});
 idle(40,'look_camera','鏡頭注視','sit',5.4,(p,t,e)=>{p.look=1;p.hz+=.043*e;p.hh+=.024*e;p.wag=11*e;p.hr+=3.7*e;F(p,{focus:.34*e,browRound:.28*e,smile:.34*e})});
 // 以實際點擊部位選邊。
 C('t_cheek','揉揉臉頰','觸摸',{base:'sit',dur:2.3},(p,t,X)=>{
  const left=X.o?.side!=='R',b=env(t,.02,.22,.73,1.62);p[left?'ckl':'ckr']+=.92*b;p.hr+=(left?12:-12)*b;p.blush+=.8*b;F(p,{[left?'blinkL':'blinkR']:b,pout:.52*b})
 });
 C('t_mouth','點點嘴巴','觸摸',{base:'sit',dur:2.15},(p,t)=>{const e=env(t,.07,.31,1.10,1.55);p.hr-=8*e;p.wag=15*e;F(p,{blep:e,blink:env(t,.01,.08,.10,.30),smile:e})});
 C('t_foot','碰碰腳掌','觸摸',{base:'sit',dur:1.98},(p,t,X)=>{const k=X.o?.side==='R'?'hr':'hl',e=env(t,.01,.16,.56,1.12);p[k+'_y']+=.075*e;p[k+'_z']-=.046*e;p.hp+=14*e;p.hy+=(k==='hl'?17:-17)*e;F(p,{wide:.4*e,O:.4*e})});
 C('t_highfive','擊掌','觸摸',{base:'sit2',dur:2.7},(p,t,X)=>{const e=env(t,.25,.65,1.33,1.94);arm(p,'fl',121,19,1.54,e,-12);p.hp-=7*e;p.hh+=.02*e;p.wag=31*e;F(p,{happy:e,beam:e});X.at(.72,()=>{Snd.play('pop');if(W.ok)W.puff(6)})});
 C('t_shake','握手','觸摸',{base:'sit',dur:3.4},(p,t)=>{const e=env(t,.11,.55,2.4,3);p.fl_y+=(.18+.034*S1(t,1.9))*e;p.fl_z+=.17*e;p.hp+=5*e;p.hr+=4*e;p.wag=19*e;F(p,{smile:e})});
 for(const [id,base,dur] of [['curious','stand',3.7],['proud','sit2',4],['intent','sit',4.4],['pondering','sit2',4.8],['quiet','lie',6.6],['downcast','sit',3.85]]){
  emoClip(id,base,dur,(p,t,e)=>{
   if(id==='proud')arms(p,34,61,.98,e);
   if(id==='curious')p.hr+=4*S1(t,.52)*e;
   if(id==='intent')p.gx+=5*S1(t,.27)*e;
   if(id==='pondering')arm(p,'fr',99,28,1.1,e,-14);
   if(id==='quiet')F(p,{blink:env(t,1.44,2.22,2.63,3.4)});
   if(id==='downcast')p.hp+=4*S1(t,.26)*e
  })
 }
})();


/* 走位與轉場也可以在動作圖鑑逐一檢視。三個較長的行為沿用現有項目。 */
(()=>{
 const poses={stand:'四足站',sit:'坐下',lie:'趴下',rest:'休息',flop:'攤平',curl:'蜷縮',side:'側躺',back:'仰躺',stand2:'雙足站',sit2:'盤坐'};
 for(const [key,[duration]] of Object.entries(TRANS)){
   const [a,b]=key.split('>'),id='blend_'+a+'_'+b;
   CLIPS[id]={id,n:poses[a]+' → '+poses[b],cat:'過渡',act:1,base:a,dur:duration,blend:[a,b]};
   B['x_'+id]=function*(){
     const actor=W.A;yield* B.down();yield* actor.to(a);
     W.shot(SHOT.near);yield* actor.wait(.26);yield* actor.to(b);yield* actor.wait(.53)
   }
 }
 const actions={
   sofa:'跳上沙發',window:'窗邊遠眺',pot:'照顧小花',tv:'打開電視',rug:'地毯上打滾',
   mirror:'鏡前歪頭',dress:'打開衣櫃',tent:'鑽進帳篷',
   desk:'到書桌前寫字',medicine:'查看藥品櫃',calendar:'翻開小日曆',files:'翻閱健康檔案',computer:'開啟小電腦',record:'播放唱片',case:'開箱收藏品',
   fridge:'打開冰箱',island:'料理台備料',stove:'到爐台顧鍋子',sink:'在水槽洗菜',pantry:'查看食品櫃',table:'到餐桌用餐',
   mat:'走到墊上舒展',cooler:'去飲水機裝水',gmirror:'跟著鏡子跳舞',rack:'到啞鈴架',yball:'滾瑜伽球',roller:'使用滾筒'
 };
 for(const [target,n] of Object.entries(actions)){
   const id='using_'+target;
   CLIPS[id]={id,n,cat:'使用家具',act:1,base:'stand',target};
   B['x_'+id]=function*(){
    const f=HOME.furn[target];
    yield* B.withZone(Brain.zoneOf(f.x),()=>B['f_'+target](f))
   }
 }
})();

/* 可獨立匯出的小道具。每一件採用場景本身的材質、光照和陰影。 */
function buildKeepsakes(mkProp=mk){
 const item=(name,f)=>PROPS[name]=[{m:mkProp(f)}];
 const cream='#fff4dc',ink='#344057',sky='#7abcd9',pink='#f39b98',honey='#eeba68',leaf='#82cba2',purple='#b4a2d8';
 for(const bunny of [true,false])item(bunny?'hare':'teddy',g=>{
   const fur=bunny?'#fff4eb':'#c78960';
   g.ball([0,-.068,0],[.144,.16,.115],fur);
   g.ball([0,-.078,.076],[.096,.11,.058],cream);
   g.ball([0,.091,.026],[.172,.142,.131],fur);
   for(const sd of [-1,1]){
     g.ball([sd*.061,.1,.149],.016,ink);
     g.ball([sd*.098,.073,.139],[.024,.01,.01],pink);
     g.ball([sd*.115,-.183,.052],[.065,.062,.085],fur);
     g.ball([sd*.146,-.025,0],[.057,.09,.064],fur,{rot:[-35,0,sd*20]});
     g.group([sd*.098,bunny?.253:.196,.003],[0,0,-sd*14],q=>{
       q.ball([0,0,0],bunny?[.049,.117,.051]:.065,fur);
       q.ball([0,0,.035],bunny?[.03,.085,.024]:.036,pink)
     })
   }
   g.ball([0,.058,.138],[.066,.045,.034],cream);
   g.ball([0,.069,.174],[.021,.016,.009],ink)
 });
 item('puffBalloon',g=>{
  g.ball([0,0,0],[.198,.232,.195],pink,{gloss:.5});
  g.ball([-.084,.095,.142],[.037,.048,.019],cream,{rot:[15,-26,-25]});
  g.cyl([0,-.234,0],.038,.007,.046,.008,pink);
  g.tube([[0,-.234,0],[.038,-.409,.003],[-.018,-.517,0],[.008,-.73,0]],.007,honey)
 });
 item('disc',g=>{g.cyl([0,0,0],.24,.224,.043,.02,sky);g.torus([0,.041,0],.179,.011,cream);g.cyl([0,.042,0],.061,.061,.006,.002,honey)});
 for(const [id,c] of [['cubeA',pink],['cubeB',sky],['cubeC',honey]])item(id,g=>{
  g.box([0,0,0],[.188,.188,.188],.026,c);
  if(id==='cubeA')g.torus([0,0,.094],.045,.01,cream,{rot:[90,0,0]});
  if(id==='cubeB')g.box([0,0,.094],[.075,.075,.009],.004,cream,{rot:[0,0,45]});
  if(id==='cubeC')for(let i=0;i<3;i++)g.ball([.05*(i-1),0,.094],.014,cream,{seg:9})
 });
 item('locomotive',g=>{
  g.box([0,.104,0],[.426,.132,.175],.031,sky);
  g.box([-.092,.21,0],[.177,.176,.175],.03,honey);
  g.box([-.09,.307,0],[.22,.035,.219],.016,pink);
  g.cyl([.109,.197,0],.031,.053,.129,.018,ink);
  for(const d of [-1,1]){
   g.box([-.094,.224,d*.088],[.089,.081,.007],.003,cream);
   for(const x of [-.14,0,.14]){
    g.cyl([x,.059,d*.116-.0185],.058,.058,.037,.012,pink,{rot:[90,0,0],seg:16});
    g.ball([x,.059,d*.136],.022,honey,{seg:10})
   }
  }
 });
 item('floatOrb',g=>{
  g.torus([0,0,0],.091,.007,'#a4e9fd',{rot:[90,0,0],emi:.36});
  g.ball([-.042,.049,0],[.029,.014,.021],cream,{rot:[0,0,28],emi:.64});
  g.ball([.036,-.068,0],.01,pink,{emi:.26})
 });
 item('rotor',g=>{
   for(let i=0;i<4;i++)g.group([0,0,0],[0,0,i*90],q=>q.ball([.06,.061,0],[.049,.114,.02],[pink,honey,leaf,sky][i],{rot:[14,5,-32]}));
   g.ball([0,0,.02],.034,cream)
 });
 item('crate',g=>{
  for(const sd of [-1,1]){
    g.box([0,0,sd*.395],[1.03,.52,.038],.015,'#e5b382');
    g.box([sd*.494,0,0],[.04,.519,.78],.012,'#d9a372')
  }
  g.box([0,0,.423],[.41,.206,.015],.006,cream);
  for(let i=-1;i<=1;i++)g.ball([i*.087,.029,.439],.027,sky);
  g.ball([0,-.037,.436],[.065,.036,.008],sky)
 });

}

function buildTravelKit(mkProp=mk){
 const item=(id,f)=>PROPS[id]=[{m:mkProp(f)}];
 const bone='#fff4db',ink='#324764',ice='#98cce9',fern='#8cc798',rose='#ef908b',gold='#f2c36d';
 item('laptop',g=>{
   g.box([0,.014,0],[.652,.028,.32],.013,'#afc5e3');
   g.box([0,.028,.064],[.214,.004,.104],.002,'#8fadcd');
   for(let j=-5;j<=5;j++)for(let i=-2;i<1;i++)g.box([j*.052,.032,i*.042-.022],[.044,.007,.036],.003,bone,{seg:1});
   g.group([0,.182,.154],[6,0,0],u=>{
    u.box([0,0,0],[.647,.368,.034],.016,ice);
    u.box([0,0,-.019],[.607,.32,.008],.004,'#7eb2da',{emi:.26});
    u.ball([0,-.022,.019],[.055,.034,.005],bone);
    for(let i=-1;i<=1;i++)u.ball([i*.053,.033,.019],.016,bone)
   })
 });
 item('clocklet',g=>{
   g.cyl([0,0,-.0615],.17,.17,.123,.023,rose,{rot:[90,0,0]});
   g.cyl([0,0,.061],.141,.141,.017,.008,bone,{rot:[90,0,0]});
   for(let h=0;h<12;h++)g.ball([.119*Math.sin(h*PI/6),.119*Math.cos(h*PI/6),.079],h%3?.006:.009,ink,{seg:8});
   g.tube([[-.075,.035,.081],[0,0,.081],[.037,.106,.081]],.009,ink,{sm:1});
   g.ball([0,0,.089],.017,gold);
   for(const d of [-1,1]){
    g.ball([d*.123,.147,0],[.093,.048,.069],rose,{rot:[0,0,-d*42]});
    g.cap([d*.081,-.112,0],[d*.121,-.192,0],.018,.021,gold)
   }
 });
 item('lens',g=>{
   g.torus([0,0,0],.13,.019,ink,{rot:[90,0,0]});
   g.cap([0,-.131,0],[0,-.34,0],.026,.034,gold);
   g.tube([[-.088,.026,0],[-.081,.055,0],[-.053,.079,0]],.008,ice,{sm:2,seg:6})
 });
 item('paperPlane',g=>{
  for(const s of [-1,1])g.box([s*.062,0,-.035],[.119,.012,.249],.006,bone,{rot:[0,s*19,s*9]});
  g.box([0,-.032,-.028],[.023,.07,.249],.007,ice)
 });
 item('camera',g=>{
   g.box([0,0,0],[.436,.271,.124],.043,ice);
   g.box([0,.143,0],[.153,.062,.085],.019,bone);
   g.cyl([0,0,.084],.113,.111,.06,.018,bone,{rot:[90,0,0]});
   g.cyl([0,0,.123],.086,.09,.045,.014,ink,{rot:[90,0,0]});
   g.ball([-.022,.017,.151],.019,ice);
   g.cyl([.148,.141,0],.032,.034,.023,.01,rose);
   g.ball([-.14,.075,.069],.017,rose)
 });
 item('shell',g=>{
   for(let j=-3;j<=3;j++)g.group([0,0,0],[0,0,j*16],q=>q.ball([0,.071,0],[.041,.109,.035],j%2?rose:'#ffd3ae',{seg:12}));
   g.ball([0,.038,.041],.048,bone,{gloss:.48})
 });
 item('daisy',g=>{
  g.cap([0,0,0],[0,-.324,0],.012,.013,fern);
  g.ball([.061,-.2,0],[.075,.026,.026],fern,{rot:[0,0,32]});
  for(let i=0;i<8;i++)g.group([0,0,0],[0,0,i*45],q=>q.ball([0,.085,0],[.04,.073,.028],bone,{seg:12}));
  g.ball([0,0,.016],.067,gold)
 });
 item('fallLeaf',g=>{
  g.ball([0,0,0],[.061,.105,.017],gold);
  g.cap([0,-.133,.02],[0,.077,.016],.006,.004,'#ac7545')
 });
 item('toothbrush',g=>{
   g.cap([0,-.168,0],[0,.13,0],.019,.014,ice);
   g.box([0,.122,0],[.087,.038,.026],.012,ice);
   for(let j=0;j<5;j++)g.box([j*.016-.032,.156,0],[.015,.04,.025],.005,j%2?bone:fern)
 });
 item('coldpack',g=>{
  g.box([0,0,0],[.359,.103,.039],.019,ice);
  g.box([0,0,.02],[.304,.072,.012],.006,bone)
 });
 item('postcard',g=>{
   g.box([0,0,0],[.443,.289,.026],.013,bone);
   g.box([0,0,.015],[.394,.237,.007],.003,ice);
   g.ball([.09,.04,.019],[.045,.045,.01],gold);
   g.ball([.076,-.067,.02],[.12,.054,.01],fern);
   g.ball([-.079,-.05,.021],[.119,.072,.013],'#6c9eb3')
 });
 item('starlet',g=>{
   for(let i=0;i<5;i++)g.group([0,0,0],[0,0,72*i],q=>q.ball([0,.058,0],[.046,.078,.041],gold,{emi:.38,seg:13}));
   g.ball([0,0,.02],.058,gold,{emi:.28})
 })
}


/* 布嚕手帳，時間以秒計。視線、重心、表情及道具分層控制。 */
function addKeepsakeClips(){
 const gripNames={toy_disc:'disc',toy_hide:'crate',care_time:'clocklet',care_towel:'towel',tool_plane:'paperPlane',trip_letter:'postcard',trip_atlas:'book'};
 const moment=(id,n,cat,base,dur,fn)=>{
  C(id,n,cat,{base,dur,space:true},(p,t,X)=>{
    const u=t/dur,e=env(u,0,.149,.869,1);
    const prop=(name,at,r=[0,0,0],s=1,b)=>{
      X.prop(name,{at,r,s:s*e,b,lift:false,grip:gripNames[id]===name?name:null})
    };
    const gaze=(x,y,k=1)=>{
      const q=e*k;
      p.look*=1-q;p.hy+=x*q*.72;p.hp+=y*q*.75;p.gx+=clamp(x*.19,-6,6)*q;p.gy+=clamp(y*.15,-5,5)*q
    };
    const hand=(x,y,z,f=e)=>reach(p,'fl',x,y,z,f,-12);
    const both=(x,y,z,f=e)=>hold2(p,x,y,z,f);
    fn({p,t,X,e,u,prop,gaze,hand,both,sin:(f,ph)=>S1(t,f,ph)});
  })
 };
 const toy=(id,n,d,fn,base='sit2')=>moment('toy_'+id,n,'玩具',base,d,fn);
 toy('bear','把小熊抱緊',5.6,({p,e,u,both,prop,gaze,sin})=>{
   const hug=env(u,.18,.39,.68,.81),y=.274+.048*hug+.013*sin(.36);
   prop('teddy',[0,y,.459-.035*hug],[0,0,7*sin(.26)]);
   both(.262-.032*hug,y,.37);gaze(0,17);p.hr+=12*hug;p.sq-=.04*hug;p.wag+=8*hug;
   F(p,{happy:hug,smile:e});p.blush+=.57*hug
 });
 toy('hare','兔兔一起點頭',5.2,({p,e,u,t,hand,prop,gaze,sin})=>{
   const hop=Math.max(0,sin(.78))**2,elev=hop*.129*e;
   prop('hare',[-.386,.21+elev,.45],[0,14,9*sin(.8)],.79);
   reach(p,'fr',-.265,.235+elev,.368,e);hand(.236,.21,.19);gaze(-22,13+6*sin(.78,-.09));
   p.el+=19*hop;p.er+=11*hop;p.wf=1.1;p.wag+=18*e;F(p,{happy:.5*hop,smile:e})
 });
 toy('balloon','碰碰粉紅氣球',5.3,({p,e,t,prop,gaze,hand,X})=>{
   const a=env(t,.68,1,1.54,2.72),b=env(t,2.59,2.92,3.57,4.79),up=a+b;
   prop('puffBalloon',[.68+.172*up,.882+.56*up,.37],[0,0,up*10],.88);
   hand(.42+.11*up,.48+.279*(a+b),.344);gaze(32+7*up,-7-21*up);
   p.lean+=5.3*up;p.er+=12*up;F(p,{wide:.4*up,smile:e});
   for(const tick of [1,2.92])X.at(tick,()=>X.sfx('pop'))
 },'stand2');
 toy('disc','接穩小飛盤',4.1,({p,t,e,prop,hand,gaze,sin,X})=>{
   const a=ease.io(clamp((t-.26)/1.63)),catchIt=env(t,1.6,1.91,2.04,2.52);
   const x=.192+.812*(1-a),z=.475+.396*(1-a),y=.45+.4*Math.sin(a*PI)-.079*catchIt;
   prop('disc',[x,y,z],[14,620*a,-14+14*a],.89);
   hand(.317,.382-.09*catchIt,.409);
   reach(p,'fr',-.10,.397-.09*catchIt,.446,e*a);
   p.sq-=.095*catchIt;p.er+=24*catchIt;gaze(x*46,14-16*Math.sin(a*PI));F(p,{happy:e*a,wide:1-a});X.at(1.91,()=>X.sfx('pop'))
 },'stand2');
 toy('blocks','疊起彩色積木',5.8,({p,t,e,u,prop,gaze,hand,X})=>{
   const a=ease.io(clamp((t-.73)/1.58)),b=ease.io(clamp((t-2.71)/1.72));
   const z=.565,x=.273;
   prop('cubeA',[x,.094,z]);
   prop('cubeB',[x+.472*(1-a),.094+.19*a+.268*Math.sin(PI*a),z],[0,0,-12*Math.sin(PI*a)]);
   prop('cubeC',[x-.795*(1-b),.094+.38*b+.409*Math.sin(PI*b),z],[0,0,13*Math.sin(PI*b)]);
   hand(x+.164+.15*(1-a),.18+.114*a+.25*Math.sin(PI*a),.45);
   reach(p,'fr',-.38+.48*b,.159+.286*b+.277*Math.sin(PI*b),.471,e*env(u,.29,.43,.8,.9));
   gaze(t<2.54?32-19*a:-24+37*b,17-7*b);p.hr+=6*Math.sin(PI*b);F(p,{focus:.51*e,smile:.85*b*e});
   for(const q of [2.31,4.43])X.at(q,()=>X.sfx('tick'))
 });
 toy('rail','推動小火車',6.6,({p,t,e,u,prop,gaze,hand})=>{
   const a=ease.io(clamp((t-.91)/4.08)),x=-.746+a*1.57;
   prop('locomotive',[x,0,.899]);gaze(38*x,18);
   reach(p,'fr',-.548+.383*a,.182,.706,e*(1-a));hand(.137+.486*a,.172,.704,e*a);
   p.wag+=13*e;p.hr-=x*7*e;F(p,{smile:e,focus:e*.36})
 },'lie');

 toy('bubbles','戳破蘇打泡泡',5.4,({p,t,e,prop,gaze,X,hand})=>{
   let tx=0,ty=0;
   for(let i=0;i<3;i++){
     const a=clamp((t-.13-i*1.4)/1.49),sd=i%2?-1:1,v=Math.sin(a*PI),x=sd*(.71-.262*v),y=.713+.617*a;
     prop('floatOrb'+i,[x,y,.367],[0,0,27*v],env(a,0,.2,.91,.99));
     if(a>0&&a<1){tx=x*43;ty=-16*a;reach(p,sd>0?'fl':'fr',sd*(.461+.047*v),.447+.398*a,.247,e*env(a,.18,.7,.92,1))}
     X.at(1.49+i*1.4,()=>{X.sfx('pop');X.icon('spark',1)})
   }
   gaze(tx,ty);p.wag+=14*e;F(p,{wide:.43*e,smile:.88*e})
 },'stand2');
 toy('hide','紙箱裡捉迷藏',5,({p,u,e,t,prop,gaze,sin})=>{
   const hide=env(t,.35,.85,1.42,2.04)+env(t,2.75,3.24,3.62,4.39);
   prop('crate',[0,.268,.325],[0,0,0],1.011);p.hh-=.145*hide;p.py-=.06*hide;p.el+=26*hide;p.er+=18*hide;
   p.hr+=9*e*sin(.54);gaze(24*sin(.47),-12);F(p,{blink:hide,wide:1-hide})
 },'sit');
 toy('windmill','小風車轉啊轉',5.4,({p,e,t,prop,gaze,hand,sin})=>{
   const wind=env(t,.78,1.55,3.73,4.61);
   hand(.398,.435,.403);gaze(24,4);p.hz+=.038*wind;
   prop('pen',[.446,.418,.401],[0,0,-23],1.31);
   prop('rotor',[.567,.694,.431],[0,0,720*ease.io(t/5.4)],1.16);
   p.el+=9*sin(1.2)*wind;p.er+=14*wind;F(p,{pout:wind,smile:e*(1-wind)})
 },'stand2');
 toy('duck','小鴨左右搖',5.9,({p,t,e,prop,gaze,hand,sin})=>{
   const x=.47*sin(.46,-.25);prop('duck',[x,.154+.038*sin(.92),.847],[0,22*sin(.46,.23),11*sin(.92)],.72);
   gaze(65*x,18);p.hr+=13*sin(.46,-.29)*e;p.wag+=14*e;
   hand(.287,.12+.072*Math.max(0,x),.45,e*clamp(x*2));F(p,{smile:.82*e})
 },'lie');
 const focus=(id,n,d,fn,base='sit2')=>moment('learn_'+id,n,'學習',base,d,fn);
 focus('mark','夾好書籤',5.2,({p,t,e,u,prop,gaze,both,hand})=>{
  const a=ease.io(clamp((t-.74)/2.71));
  prop('book',[0,.249,.461],[-44,180,0],.83);
  prop('postcard',[.287-.135*a,.529-.193*a,.361+.119*a],[-51,15,2],.32);
  both(.272,.219,.371);hand(.375-.136*a,.514-.239*a,.36);
  p.hr-=7*e;gaze(14,22);F(p,{focus:.57*e,restM:e})
 });
 focus('cards','單字卡小考',5.7,({p,t,e,sin,prop,both,gaze,X})=>{
  const flip=ease.io(clamp((t-1.29)/.82));
  both(.254,.294,.402);prop('postcard',[0,.294,.472],[-7,180*flip,6*sin(.47)],.9);
  const a=env(t,2.23,2.37,2.48,3.09);
  p.er+=28*a;p.el+=16*a;p.hh+=.055*a;gaze(-9+16*flip,11-12*a);
  F(p,{wide:a,smile:flip*e});X.at(2.38,()=>X.icon('spark',2))
 });
 focus('timer','轉好專注鬧鐘',4.7,({p,t,e,prop,sin,gaze,hand,X})=>{
  const tap=env(t,.9,1.36,1.43,1.73)+env(t,2.38,2.75,2.82,3.19);
  prop('clocklet',[.262,.223,.541],[0,-8,4*sin(2)*tap],1);
  hand(.353,.548-.104*tap,.454);p.hp+=7*tap;gaze(21,15);
  F(p,{focus:.36*e,smile:tap});X.at(1.44,()=>X.sfx('tick'));X.at(2.83,()=>X.sfx('tick'))
 });
 focus('pencil','鉛筆敲敲想一想',4.5,({p,t,e,prop,hand,gaze,sin})=>{
  const k=env(t,1.1,1.84,3.11,3.94);
  hand(.43,.371+.088*k,.415);gaze(-27*k,8-34*k);p.hr-=12*k;p.el+=13*k;
  prop('pen',[.469,.338+.119*k,.497],[0,0,13-24*k+8*sin(2.1)],1.24);
  F(p,{pout:.73*k,browRoundR:.66*k,smile:(1-k)*e})
 },'stand2');
 focus('type','敲敲小鍵盤',6.5,({p,e,t,prop,sin,gaze})=>{
   prop('laptop',[0,.002,.542],[0,0,0],1);
   for(const s of [-1,1])reach(p,s>0?'fl':'fr',s*(.154+.05*sin(.67)),.141+.093*Math.max(0,s*sin(2.86)),.441,e);
   p.hr+=4*sin(.43);gaze(7*sin(.84),14+3*sin(1.46));F(p,{focus:.41*e,restM:e})
 });
 focus('break','把眼睛移向窗外',6.2,({p,e,t,gaze,sin,prop,both})=>{
  const a=env(t,.68,2.1,4.73,5.64);
  prop('book',[0,.26-.123*a,.476],[-37-39*a,180,0],.79);both(.28,.234-.093*a,.35);
  gaze(-51*a,15-32*a);p.hr+=e*7*sin(.22);p.el+=12*a;
  F(p,{blink:env(t,1,1.22,1.54,1.84),smile:.56*a})
 });
 focus('tidy','整理書本',5.8,({p,e,t,prop,gaze,both})=>{
  const a=ease.io(clamp((t-.69)/2.77)),x=.47*a;
  prop('diary',[.47,.054,.602],[-90,180,0],.88);
  prop('book',[x,.307-.146*a,.451+.122*a],[-29-61*a,180,0],.76);
  both(.262,.235-.077*a,.354);
  reach(p,'fl',.294+.26*a,.236-.036*a,.408,e);p.lean+=10*a*e;gaze(33*a,21);F(p,{happy:.67*a*e})
 });


 const care=(id,n,d,fn,base='stand2')=>moment('care_'+id,n,'照護',base,d,fn);
 care('brush','小牙刷左左右右',5.63,({p,t,e,sin,prop,hand,gaze})=>{
   const a=env(t,.52,1.45,4.34,5.03),k=env(t,1.52,1.7,4.24,4.43);
   const x=.384-.29*a+.077*sin(2.5)*k,y=.535+.298*a+.019*sin(5)*k,z=.418+.145*a;
   hand(x+.031,y-.073,z-.066);prop('toothbrush',[x,y,z],[4,0,9+18*a+6*sin(2.5)*k],1.05);
   gaze(19*(1-a),12-19*a);p.hr+=4*k*sin(1.25);F(p,{blink:.8*a,I:a,smile:1-a})
 });
 care('cool','拿來涼涼的小袋子',5.1,({p,t,e,prop,gaze,both,sin})=>{
   const lift=env(t,.89,1.67,3.72,4.48),y=.383+.154*lift;
   prop('coldpack',[0,y,.423+.076*lift],[-17*lift,0,3*sin(.44)],1.12);
   both(.222,y,.355+.056*lift);gaze(0,19-21*lift);p.hr+=9*lift;p.lean+=4.5*lift;
   F(p,{restM:e,smile:lift,browRound:.48*lift})
 });
 care('eyes','眨眨眼看遠方',6,({p,t,e,prop,gaze,both,X})=>{
   const a=env(t,.58,1.61,4.91,5.83),b=env(t,1.03,1.2,1.71,2)+env(t,2.25,2.41,2.53,2.68);
   prop('laptop',[0,.002,.56],[0,0,0],.96);
   both(.16+.17*a,.14+.064*a,.427-.253*a);
   gaze(42*a,17-39*a);p.er+=17*a;p.hp+=4*b;p.hr-=6*a;
   F(p,{blink:b,wide:.35*a,smile:.64*a});X.at(2.79,()=>X.icon('spark',1))
 },'sit2');
 care('pulse','聽聽撲通聲',5.95,({p,t,e,gaze,sin,hand,X})=>{
   const beat=(d)=>Math.pow(Math.max(0,sin(.97,d)),7);
   const s=e*(beat(0)+.59*beat(-.215));
   hand(.136,.584+.033*s,.31);reach(p,'fr',-.157,.44,.335,e);
   gaze(5,12);p.hr-=11*e;p.sq+=.024*s;p.el+=8*s;p.er+=5*s;
   F(p,{blink:e,smile:.41*e});for(let k=1;k<5;k++)X.at(k/.97+.25,()=>X.icon('heart',1))
 });
 care('water','舉起吸管杯',5.3,({p,t,e,both,prop,gaze,X})=>{
   const a=env(t,.82,1.84,3.5,4.27),y=.274+.288*a,z=.478+.06*a;
   prop('cup',[-.02,y,z],[0,0,3*a],1.07);both(.182,y+.115,z-.075);
   p.hp+=9*e;p.lean+=6*a;gaze(0,7-8*a);p.wag+=6*a;
   F(p,{happy:.75*a,kiss:a,smile:1-a});X.at(2.36,()=>X.sfx('pop'))
 });
 care('note','小本子做筆記',6.25,({p,t,e,prop,hand,gaze,sin,X})=>{
   const up=env(t,2.07,2.6,3.56,3.95),x=.103+.051*sin(1.3),y=.354+.181*up+.017*sin(4);
   prop('diary',[-.053,.243,.396],[-55,0,7],1.03);
   reach(p,'fr',-.248,.248,.37,e);hand(x+.134,y,.412);
   prop('pen',[x+.042,y+.022,.483],[12,0,-24-8*sin(1.32)],1.05);
   gaze(11-39*up,17-41*up);p.hr+=11*up;F(p,{focus:.4*e,browUpL:.43*up,restM:e});
   X.at(4.4,()=>X.sfx('tick'))
 },'sit2');
 care('time','提醒小鬧鐘',4.33,({p,t,e,hand,prop,gaze,sin,X})=>{
   const j=env(t,.63,1.03,2.99,3.43),s=j*sin(6.5);
   prop('clocklet',[-.253,.543,.422],[0,0,s*6],.94);reach(p,'fr',-.303,.361,.332,e);
   hand(.376,.51+.246*j,.32);p.hr-=9*e;p.el+=8*s;p.er-=8*s;gaze(-18*j,5*j);
   F(p,{O:.73*j,smile:e*(1-j)});X.at(1.1,()=>X.sfx('tick'));X.at(1.68,()=>X.sfx('tick'))
 });
 care('towel','擦乾兩隻小爪',5.84,({p,t,e,prop,sin,gaze})=>{
   const a=env(t,.67,1.18,4.28,4.83),d=.058*sin(1.58)*a;
   prop('towel',[d,.489,.428],[0,84,9*sin(.77)],1.18);
   reach(p,'fl',.145+d,.577,.39,e);reach(p,'fr',-.144-d,.391,.384,e);
   p.hr+=9*sin(.58)*a;p.hy-=9*sin(.79)*a;gaze(0,16);
   F(p,{happy:.8*a,smile:e,blush:.41*a})
 });
 const tools=(id,n,d,fn,base='sit2')=>moment('tool_'+id,n,'工具',base,d,fn);
 tools('lens','放大鏡找線索',5.5,({p,t,e,hand,gaze,prop,sin,X})=>{
   const scan=env(t,1.46,1.95,3.53,4.41);
   const x=.368-.188*scan+.104*sin(.58)*scan,y=.516+.386*scan+.043*sin(.65),z=.425+.178*scan;
   prop('lens',[x,y,z],[0,-7,12-8*scan],1.02);hand(x+.058,y-.24,z-.069);
   p.hh-=.042*scan;p.hr+=6*scan*sin(.58);gaze(19*(1-scan),5-5*scan);
   F(p,{wideL:.84*scan,halfR:.75*scan,O:.44*scan});X.at(3.42,()=>X.icon('spark',1))
 });
 tools('click','移動游標再輕點',5.23,({p,e,t,prop,sin,hand,gaze,X})=>{
   const tap=env(t,2.79,3,3.05,3.19)+env(t,3.21,3.38,3.47,3.65);
   const x=.13+.068*sin(.54),z=.422+.058*sin(.78);
   prop('laptop',[0,.004,.537]);hand(x,.206-.086*tap,z);
   reach(p,'fr',-.309,.13,.274,e);
   gaze(26*sin(.54),11+8*sin(.78));p.hr+=6*sin(.25)*e;p.el+=8*tap;
   F(p,{focus:.33*e,smile:.55*tap});X.at(3,()=>X.sfx('tick'));X.at(3.38,()=>X.sfx('tick'))
 });
 tools('wait','等待你的選擇',6.35,({p,t,e,gaze,prop,sin,both,X})=>{
   const v=env(t,.9,1.6,2.19,2.85)-env(t,3.2,3.82,4.65,5.41);
   both(.376,.431,.286);
   prop('starlet',[-.49,.661-.09*v,.438],[0,10,19*sin(.52)],.87-.22*v);
   prop('floatOrb',[.49,.661+.09*v,.438],[0,0,0],.94+.21*v);
   gaze(v*44,13*Math.abs(v));p.hr+=v*15;p.el+=19*Math.max(0,v);p.er+=19*Math.max(0,-v);
   F(p,{wide:.23*e,browRound:e,pout:.37*e});X.at(2.93,()=>X.icon('ask',1))
 },'stand2');
 tools('signal','尋找連線訊號',5.75,({p,e,t,gaze,prop,sin,hand,X})=>{
   const f=env(t,.64,1.17,4.49,5.21);
   const x=.432+.086*sin(.71)*f,y=.53+.038*sin(1.42)*f;
   hand(x,y,.35);prop('pen',[x+.039,y+.079,.418],[0,0,-24+7*sin(.71)],1.54);
   prop('floatOrb',[x+.121,y+.265,.427],[0,0,0],.67+.23*sin(2.31));
   gaze(34+10*sin(.71),-4);p.el+=17*e;p.er+=10*f*sin(.71);p.hr+=7*sin(.49)*e;
   F(p,{browUp:.41*e,restM:.83*e});X.at(3.37,()=>X.sfx('pop'))
 },'stand2');
 tools('plane','寄出紙飛機',4.7,({p,t,e,prop,hand,gaze,X})=>{
   const raise=env(t,.46,1.25,2.1,2.82),s=ease.io(clamp((t-1.52)/2.67));
   prop('paperPlane',[.21+.141*raise+1.39*s,.445+.348*raise+1.17*s,.514+.904*s],[-22,34,14-47*s],1.22);
   hand(.255+.125*raise,.349+.324*raise,.397);
   p.hp-=12*s*e;gaze(20+31*s,9-14*raise);p.lean+=7*raise;p.wag+=7*e;
   F(p,{smile:.74*e,wide:.71*raise});X.at(1.67,()=>X.sfx('whoosh'))
 },'stand2');
 tools('sort','文件分門別類',6.17,({p,t,e,gaze,prop,both,sin,X})=>{
   const lift=env(t,.83,1.99,3.01,4.7),u=ease.io(clamp((t-1.68)/2.24)),x=lerp(-.362,.362,u);
   prop('diary',[.362,.089,.572],[-89,0,-6],1.01);
   prop('folder',[x,.126+.263*lift+.068*u,.51],[-77+46*lift,16*sin(.33),3],.84);
   both(.215,.137+.188*lift,.367);
   reach(p,'fr',-.26+.199*u,.151+.164*lift,.377,e);
   reach(p,'fl',.052+.239*u,.16+.176*lift,.371,e);
   gaze(73*x,18);p.hr+=-9*lift;
   F(p,{focus:.47*e,smile:.69*u*e});X.at(4.57,()=>X.sfx('tick'))
 });


 const calm=(id,n,d,fn,base='sit2')=>moment('zen_'+id,n,'靜心',base,d,fn);
 calm('scent','聞聞小雛菊',7.8,({p,e,t,prop,hand,gaze,sin})=>{
   const a=env(t,.86,2.38,4.31,5.83),sniff=.5+.5*sin(1.25);
   prop('daisy',[.355-.156*a,.5+.241*a,.496+.113*a],[-7,2,9+12*a],.99);
   hand(.386-.135*a,.304+.222*a,.429+.07*a);gaze(24-12*a,11);
   p.hz+=.025*sniff*a;p.hr-=12*a;p.el+=6*a;p.wag+=4*a;p.breath+=.021*a;
   F(p,{blink:a,smile:.66*e,restM:sniff*a})
 });
 calm('breeze','趴著聽微風',9.8,({p,e,t,gaze,prop,sin})=>{
   const gust=env(t,.84,2.18,3.26,4.7)+.81*env(t,5.18,6.04,6.55,8.81);
   p.el+=24*gust;p.er+=11*gust;p.elf+=14*sin(.61)*gust;p.erf+=12*sin(.51)*gust;
   p.hh+=.035*gust;p.hr-=8*gust;gaze(-14*gust,-5);
   const s=(t%4.9)/4.9;
   prop('fallLeaf',[-1.48+s*3.18,1.21-.71*s+.083*sin(.57),1.06],[0,305*s,390*s],.74);
   F(p,{blink:.87*e,drowsy:.37*e,smile:.66*gust})
 },'lie');
 calm('drift','乘著雲朵飄',9.34,({p,e,prop,gaze,sin,both})=>{
   const h=e*(.217+.056*sin(.253));
   p.lift+=h;p.hr+=sin(.23)*7*e;p.breath+=.017*e;p.el+=8*e;p.er+=9*e;
   prop('cloudHug',[0,.258+h,.483],[0,0,3*sin(.31)],1.03);
   both(.264,.31,.375);gaze(0,-8);F(p,{blink:.96*e,smile:.81*e})
 });
 calm('lights','看一顆星星',8.37,({p,e,t,gaze,sin,prop,X})=>{
   const a=env(t,.38,2.06,6.8,7.84),s=.5+.5*sin(.131,-.29);
   const x=-.844+1.542*s;
   prop('starlet',[x,1.131+.467*a+.111*sin(.24),.628],[5,25*sin(.35),t*43],.67+.162*sin(.77));
   gaze(51*x,-31*a);p.hr+=-9*e*x;p.hh+=.032*a;p.er+=9*e;
   F(p,{spark:.84*e,smile:.47*e});X.at(2.46,()=>X.icon('spark',2))
 },'sit');
 calm('paws','小爪跟著肚皮起伏',10.1,({p,e,gaze,sin,both})=>{
   const breath=.5+.5*sin(.208,-.16);
   both(.135+.019*breath,.438+.059*breath,.283+.055*breath);
   p.belly+=e*.077*breath;p.breath+=.027*e;p.hh+=.018*breath*e;
   p.hp+=e*(5-9*breath);p.hr+=e*3*sin(.147);p.wag*=1-.65*e;
   gaze(0,5);F(p,{blink:e,restM:.81*e})
 },'stand2');
 const trip=(id,n,d,fn,base='stand2')=>moment('trip_'+id,n,'旅行',base,d,fn);
 trip('letter','展示旅行明信片',5.9,({p,e,t,gaze,both,sin,prop,X})=>{
   const a=env(t,1.2,2.15,4.88,5.43),y=.367+.216*a;
   both(.258,y,.372+.054*a);
   prop('postcard',[.013*sin(.53),y,.446+.062*a],[-28+27*a,9*sin(.35),7*sin(.5)],1.15);
   gaze(0,16-21*a);p.hr-=11*a;p.wag+=17*a;F(p,{happy:a,smile:e});X.at(2.07,()=>X.icon('star',2))
 });
 trip('shell','在貝殼聽海聲',6.83,({p,e,t,gaze,prop,hand,sin})=>{
   const a=env(t,.82,2.07,4.68,6.1);
   const x=.318+.225*a,y=.414+.385*a;
   prop('shell',[x,y,.472-.082*a],[0,7-51*a,-19*a],1.21);
   hand(x-.051,y-.085,.426-.048*a);gaze(21-32*a,16-27*a);
   p.hr-=15*a;p.el+=27*a;p.er+=4*e*sin(.33);F(p,{blink:.85*a,smile:.61*e})
 },'sit2');
 trip('atlas','攤開旅行手冊',6.66,({p,t,e,prop,both,gaze,sin,X})=>{
   const look=env(t,2.21,2.94,4.22,5.13),x=17*sin(.54);
   prop('book',[0,.463-.086*look,.46],[-34,181,4*sin(.28)],1.03);
   both(.282,.432-.086*look,.431);
   gaze(x*(1-look)+40*look,17-35*look);p.hr-=6*look;p.el+=15*look;
   F(p,{focus:.55*(1-look)*e,smile:look});X.prop('backpack',BACK)
 });
 trip('camera','拍一張風景照',5.42,({p,t,e,both,prop,gaze,sin,X})=>{
   const a=env(t,.7,1.75,3.66,4.47),click=env(t,2.43,2.6,2.71,2.85);
   const y=.416+.456*a-.022*click,z=.432+.172*a;
   both(.25,y-.03,z-.057);prop('camera',[0,y,z],[-5,2*sin(.49),-6+6*a],.96);
   p.hh-=.084*a;p.er+=11*click;p.sq+=.022*click;gaze(0,14-11*a);
   F(p,{blinkR:a,wideL:.42*a,smile:e});X.at(2.61,()=>{X.sfx('tick');X.icon('spark',2)})
 });
 trip('autumn','伸爪接落葉',5.72,({p,t,e,gaze,prop,hand,sin})=>{
   const u=clamp((t-.52)/2.64),caught=env(t,2.56,3.03,4.59,5.41);
   const x=.41+.426*(1-u)*sin(.61,-.22),y=1.887-1.253*u;
   prop('fallLeaf',[x,y,.51+.183*(1-u)],[-67*u,292*u,368*u],1.11);
   hand(.379,.328+.221*caught,.415);gaze(36*x,-33+51*u);
   p.hr+=14*e*sin(.34);p.sq-=.022*caught;F(p,{wide:.67*e,smile:caught})
 });
 trip('field','花田遇見小花',6.72,({p,e,t,prop,gaze,sin,X})=>{
   const a=env(t,.74,2.94,3.84,5.27);
   prop('daisy',[-.612,.392,.718],[0,0,13+7*sin(.36)],1.14);
   p.hx-=.092*a;p.hh-=.146*a;p.hz+=.048*a;p.el+=11*a;p.hr+=10*a;
   gaze(-22-24*a,5+21*a);p.wag+=9*a;F(p,{happy:a,smile:.84*e});
   X.at(4.12,()=>X.icon('petal',4))
 },'stand');
 const style=(id,n,d,fn,base='stand2')=>moment('style_'+id,n,'換裝',base,d,fn);
 style('specs','扶一扶眼鏡',5.14,({p,e,t,gaze,hand,X})=>{
   const a=env(t,.73,1.63,2.74,3.58),lift=env(t,1.8,2.04,2.23,2.63);
   X.prop('glasses',FACE);hand(.405,.467+.404*a+.049*lift,.34+.091*a);
   p.hh-=.092*a;p.hr-=9*a;p.hp+=13*a-8*lift;gaze(0,4-8*lift);
   F(p,{blink:lift,focus:.73*(1-a)*e,smile:.52*e});X.at(2.34,()=>X.icon('spark',1))
 });
 style('bow','整理蝴蝶結',5.35,({p,e,t,gaze,both,sin,X})=>{
   const a=env(t,.44,1.2,2.86,3.48);
   X.prop('bow');both(.143+.05*sin(1.36)*a+.16*(1-a),.45+.228*a,.333);
   gaze(0,-13+24*a);p.hh+=.035*e;p.hr+=-13*e*(1-a);p.wag+=11*e;
   F(p,{happy:(1-a)*e,smile:.82*e});X.at(3.8,()=>X.icon('heart',2))
 });
 style('pack','背包轉身展示',6.04,({p,t,e,gaze,sin,X})=>{
   const turn=env(t,.66,2.24,3.89,5.57),step=env(t,.43,.82,2.02,2.4)+env(t,3.64,4,5.34,5.6);
   X.prop('backpack',BACK);
   p.hl_y+=step*.086*Math.max(0,sin(2));p.hr_y+=step*.086*Math.max(0,-sin(2));
   p.lift+=.037*step*Math.abs(sin(2));spinAll(p,-137*turn);
   gaze(36*turn,3);p.wag+=18*turn;p.hr-=10*turn;
   F(p,{smile:e,wide:.56*turn})
 });
 style('cap','戴好小睡帽',6.49,({p,t,e,gaze,X,sin,both})=>{
   const a=env(t,.72,1.42,2.45,3.16),yawn=env(t,3.4,4.03,4.41,5.28);
   X.prop('sleepcap');both(.411,.311+.303*a,.194);
   p.hh-=.11*a;p.hp+=16*a-13*yawn;p.hr+=8*e*sin(.31);p.el+=12*a;p.er+=10*a;
   gaze(0,6*a);F(p,{blink:yawn,drowsy:.82*e,yawn,smile:.52*e*(1-yawn)})
 },'sit2');


}
addKeepsakeClips();
