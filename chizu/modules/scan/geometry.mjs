// 透視與四個角，純計算。點是 [x, y]，四角一律是：左上、右上、右下、左下。
const cross = ([ax, ay], [bx, by], [cx, cy]) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const fullQuad = (w, h, inset = 0) => {
  const x = w * inset,
    y = h * inset;
  return [
    [x, y],
    [w - x, y],
    [w - x, h - y],
    [x, h - y],
  ];
};
export function order(points) {
  const cx = points.reduce((s, p) => s + p[0], 0) / 4,
    cy = points.reduce((s, p) => s + p[1], 0) / 4,
    ring = [...points].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let first = 0;
  ring.forEach((p, i) => {
    if (p[0] + p[1] < ring[first][0] + ring[first][1]) first = i;
  });
  return ring.map((_, i) => ring[(first + i) % 4]);
}
export const areaOf = (q) =>
  Math.abs(
    q.reduce((s, p, i) => {
      const n = q[(i + 1) % 4];
      return s + p[0] * n[1] - n[0] * p[1];
    }, 0),
  ) / 2;
export const convex = (q) => {
  const s = q.map((p, i) => cross(p, q[(i + 1) % 4], q[(i + 2) % 4]));
  return s.every((v) => v > 0) || s.every((v) => v < 0);
};
export const scaleQuad = (q, kx, ky = kx) => q.map(([x, y]) => [x * kx, y * ky]);

/** 把 from 的四個點對到 to 的四個點的投影矩陣（八個數） */
export function homography(from, to) {
  const m = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i],
      [u, v] = to[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const k = m[r][c] / m[c][c];
      for (let j = c; j < 9; j++) m[r][j] -= k * m[c][j];
    }
  }
  return m.map((r, i) => r[8] / r[i]);
}
export const project = (m, x, y) => {
  const d = m[6] * x + m[7] * y + 1;
  return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d];
};

const PAPERS = [Math.SQRT2, 11 / 8.5, 85.6 / 53.98, 90 / 54]; // A 系列、Letter、證件卡、名片
/** 紙原本的長寬比。斜著拍時邊長會騙人，所以用透視反推（鏡頭中心當作在圖的正中間） */
export function ratioOf(q, W, H) {
  const flat = Math.max(1, dist(q[0], q[1]) + dist(q[3], q[2])) / Math.max(1, dist(q[0], q[3]) + dist(q[1], q[2])),
    P = ([x, y]) => [x - W / 2, y - H / 2, 1],
    [m1, m2, m4, m3] = q.map(P),
    X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    c14 = X(m1, m4);
  const k2 = dot(c14, m3) / dot(X(m2, m4), m3),
    k3 = dot(c14, m2) / dot(X(m3, m4), m2),
    n2 = m2.map((v, i) => k2 * v - m1[i]),
    n3 = m3.map((v, i) => k3 * v - m1[i]);
  let r = flat;
  if (Math.abs(n2[2]) > 0.02 && Math.abs(n3[2]) > 0.02) {
    const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]),
      size = Math.max(W, H);
    if (f2 > (size * 0.45) ** 2 && f2 < (size * 6) ** 2)
      r = Math.sqrt(((n2[0] ** 2 + n2[1] ** 2) / f2 + n2[2] ** 2) / ((n3[0] ** 2 + n3[1] ** 2) / f2 + n3[2] ** 2));
  }
  if (!(r > flat * 0.6 && r < flat * 1.7)) r = flat;
  const long = Math.max(r, 1 / r),
    near = PAPERS.find((p) => Math.abs(long / p - 1) < 0.035);
  return near ? (r > 1 ? near : 1 / near) : r;
}
/** 拉正之後要多大：不放大，最長邊不超過 max */
export function sizeOf(q, W, H, max = 2400) {
  const r = ratioOf(q, W, H),
    w = Math.max(dist(q[0], q[1]), dist(q[3], q[2])),
    h = Math.max(dist(q[0], q[3]), dist(q[1], q[2])),
    long = Math.min(max, Math.max(w, h, 32));
  return r >= 1
    ? { w: Math.round(long), h: Math.max(8, Math.round(long / r)) }
    : { w: Math.max(8, Math.round(long * r)), h: Math.round(long) };
}

/** 拉正。src：{ w, h, data }（RGBA）；q：原圖上的四角 */
export function warp(src, q, w, h) {
  const m = homography(fullQuad(w, h), q),
    out = new Uint8ClampedArray(w * h * 4),
    { data: d, w: W, h: H } = src,
    dense = Math.sqrt(areaOf(q) / (w * h)),
    n = dense > 2.4 ? 3 : dense > 1.4 ? 2 : 1,
    step = 1 / n,
    share = 1 / (n * n);
  if (!m) return { w, h, data: out };
  for (let y = 0, o = 0; y < h; y++)
    for (let x = 0; x < w; x++, o += 4) {
      let r = 0,
        g = 0,
        b = 0;
      for (let sy = 0; sy < n; sy++)
        for (let sx = 0; sx < n; sx++) {
          // 縮小時多取幾點平均，細線才不會斷
          const X = x + (sx + 0.5) * step,
            Y = y + (sy + 0.5) * step,
            k = 1 / (m[6] * X + m[7] * Y + 1);
          let u = (m[0] * X + m[1] * Y + m[2]) * k - 0.5,
            v = (m[3] * X + m[4] * Y + m[5]) * k - 0.5;
          u = u < 0 ? 0 : u > W - 1.001 ? W - 1.001 : u;
          v = v < 0 ? 0 : v > H - 1.001 ? H - 1.001 : v;
          const i = u | 0,
            j = v | 0,
            fx = u - i,
            fy = v - j,
            p = (j * W + i) * 4,
            s = p + W * 4,
            a = (1 - fx) * (1 - fy),
            e = fx * (1 - fy),
            c = (1 - fx) * fy,
            z = fx * fy;
          r += d[p] * a + d[p + 4] * e + d[s] * c + d[s + 4] * z;
          g += d[p + 1] * a + d[p + 5] * e + d[s + 1] * c + d[s + 5] * z;
          b += d[p + 2] * a + d[p + 6] * e + d[s + 2] * c + d[s + 6] * z;
        }
      out[o] = r * share;
      out[o + 1] = g * share;
      out[o + 2] = b * share;
      out[o + 3] = 255;
    }
  return { w, h, data: out };
}
/** 轉 90、180、270 度（順時針） */
export function turn({ w, h, data }, deg) {
  const t = (((deg / 90) % 4) + 4) % 4;
  if (!t) return { w, h, data };
  const src = new Uint32Array(data.buffer, data.byteOffset, w * h),
    W = t % 2 ? h : w,
    H = t % 2 ? w : h,
    out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const X = t === 1 ? h - 1 - y : t === 2 ? w - 1 - x : y,
        Y = t === 1 ? x : t === 2 ? h - 1 - y : w - 1 - x;
      out[Y * W + X] = src[y * w + x];
    }
  return { w: W, h: H, data: new Uint8ClampedArray(out.buffer) };
}
