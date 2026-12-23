// 找出照片裡那張紙的四個角，純計算。
// 作法：先把紙上的字抹掉（暗的細節用周圍的亮補起來），找邊緣，投票找直線，再挑「四邊都真的有邊緣」的那個四邊形。
import { order, convex, areaOf, dist } from './geometry.mjs';
const SIDE = 340;

/** 縮小成亮度與兩個顏色差（亮度分不開紙和桌面時，顏色常常分得開） */
function shrink({ w, h, data }) {
  const k = Math.min(1, SIDE / Math.max(w, h)),
    W = Math.max(8, Math.round(w * k)),
    H = Math.max(8, Math.round(h * k)),
    out = [0, 1, 2].map(() => new Float32Array(W * H)),
    sx = w / W,
    sy = h / H,
    take = Math.max(1, Math.floor(Math.max(sx, sy) / 4));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (
        let j = Math.floor(y * sy);
        j < Math.min(h, Math.max(Math.floor(y * sy) + 1, Math.floor((y + 1) * sy)));
        j += take
      )
        for (
          let i = Math.floor(x * sx);
          i < Math.min(w, Math.max(Math.floor(x * sx) + 1, Math.floor((x + 1) * sx)));
          i += take
        ) {
          const p = (j * w + i) * 4;
          r += data[p];
          g += data[p + 1];
          b += data[p + 2];
          n++;
        }
      r /= n;
      g /= n;
      b /= n;
      const o = y * W + x,
        l = 0.299 * r + 0.587 * g + 0.114 * b;
      out[0][o] = l;
      out[1][o] = (b - l) * 0.9;
      out[2][o] = (r - l) * 1.1;
    }
  return { W, H, k: W / w, ky: H / h, out };
}
/** 一維的最大（最小）濾波，橫直各做一次 */
function spread(a, W, H, r, most) {
  const go = (src, n, m, at) => {
    const out = new Float32Array(src.length);
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        let v = src[at(i, j)];
        for (let k = Math.max(0, j - r); k <= Math.min(n - 1, j + r); k++) {
          const z = src[at(i, k)];
          if (most ? z > v : z < v) v = z;
        }
        out[at(i, j)] = v;
      }
    return out;
  };
  return go(
    go(a, W, H, (y, x) => y * W + x),
    H,
    W,
    (x, y) => y * W + x,
  );
}
function soften(a, W, H) {
  const t = new Float32Array(a.length),
    o = new Float32Array(a.length),
    c = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) t[y * W + x] = (a[y * W + c(x - 1, W)] + 2 * a[y * W + x] + a[y * W + c(x + 1, W)]) / 4;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) o[y * W + x] = (t[c(y - 1, H) * W + x] + 2 * t[y * W + x] + t[c(y + 1, H) * W + x]) / 4;
  return o;
}
/** 每一點的坡度：取三個頻道裡最陡的那個 */
function slopes(list, W, H) {
  const mag = new Float32Array(W * H),
    gx = new Float32Array(W * H),
    gy = new Float32Array(W * H);
  for (const a of list)
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const p = y * W + x,
          X = a[p + 1 - W] + 2 * a[p + 1] + a[p + 1 + W] - a[p - 1 - W] - 2 * a[p - 1] - a[p - 1 + W],
          Y = a[p + W - 1] + 2 * a[p + W] + a[p + W + 1] - a[p - W - 1] - 2 * a[p - W] - a[p - W + 1],
          m = Math.hypot(X, Y);
        if (m > mag[p]) {
          mag[p] = m;
          gx[p] = X;
          gy[p] = Y;
        }
      }
  return { mag, gx, gy };
}
/** 只留坡頂那一點，邊緣才細 */
function ridges({ mag, gx, gy }, W, H) {
  const sorted = Float32Array.from(mag).sort(),
    floor = Math.max(9, sorted[Math.floor(sorted.length * 0.8)]),
    cap = Math.max(floor * 1.5, sorted[Math.floor(sorted.length * 0.965)]),
    edge = new Float32Array(W * H),
    list = [];
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const p = y * W + x,
        m = mag[p];
      if (m < floor) continue;
      const ax = Math.abs(gx[p]),
        ay = Math.abs(gy[p]),
        s = gx[p] * gy[p] > 0 ? 1 : -1,
        d = ax > ay * 2.4 ? 1 : ay > ax * 2.4 ? W : s > 0 ? W + 1 : W - 1;
      if (m < mag[p - d] || m <= mag[p + d]) continue;
      edge[p] = Math.min(1, m / cap);
      list.push(p);
    }
  return { edge, list };
}
const RAD = Math.PI / 180;
/** 投票找直線 → [{ a（法線角度）, r（離原點）, votes }]，最多 n 條 */
function lines({ edge, list }, { gx, gy }, W, H, n) {
  const D = Math.ceil(Math.hypot(W, H)),
    R = D * 2 + 1,
    acc = new Float32Array(180 * R),
    cos = [],
    sin = [];
  for (let t = 0; t < 180; t++) {
    cos.push(Math.cos(t * RAD));
    sin.push(Math.sin(t * RAD));
  }
  for (const p of list) {
    const x = p % W,
      y = (p - x) / W,
      t0 = Math.round(Math.atan2(gy[p], gx[p]) / RAD);
    for (let d = -5; d <= 5; d++) {
      const t = (((t0 + d) % 180) + 180) % 180,
        r = Math.round(x * cos[t] + y * sin[t]) + D;
      acc[t * R + r] += Math.sqrt(edge[p]);
    }
  }
  const sum = new Float32Array(acc.length);
  for (let t = 0; t < 180; t++)
    for (let r = 1; r < R - 1; r++) sum[t * R + r] = acc[t * R + r] + 0.6 * (acc[t * R + r - 1] + acc[t * R + r + 1]);
  const least = Math.min(W, H) * 0.1,
    out = [];
  const near = (a, b) => {
      let d = Math.abs(a.a - b.a),
        r = b.r;
      if (d > 90) {
        d = 180 - d;
        r = -r;
      }
      return d < 7 && Math.abs(a.r - r) < 6 + d * Math.max(W, H) * 0.006;
    },
    spots = [];
  for (let i = 0; i < sum.length; i++) if (sum[i] > least) spots.push(i);
  spots.sort((a, b) => sum[b] - sum[a]);
  for (const i of spots) {
    const l = { a: Math.floor(i / R), r: (i % R) - D, votes: sum[i] };
    if (!out.some((o) => near(o, l))) out.push(l);
    if (out.length >= n) break;
  }
  return out;
}
/** 沿著一條線走，累計哪裡真的有邊緣、亮的在哪一邊 → 任何一段都能馬上算 */
function trace(l, edge, { gx, gy }, W, H) {
  const c = Math.cos(l.a * RAD),
    s = Math.sin(l.a * RAD),
    len = Math.ceil(Math.hypot(W, H)),
    hit = new Float32Array(len * 2 + 2),
    sign = new Float32Array(len * 2 + 2),
    x0 = c * l.r,
    y0 = s * l.r;
  for (let i = 0; i <= len * 2; i++) {
    const t = i - len,
      x = x0 - s * t,
      y = y0 + c * t;
    let best = 0,
      way = 0;
    for (let d = -2; d <= 2; d++) {
      const X = Math.round(x + c * d),
        Y = Math.round(y + s * d);
      if (X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) continue;
      const p = Y * W + X,
        e = edge[p];
      if (!e) continue;
      const g = Math.hypot(gx[p], gy[p]),
        al = (gx[p] * c + gy[p] * s) / g;
      if (Math.abs(al) > 0.86 && e > best) {
        best = e;
        way = al > 0 ? 1 : -1;
      }
    }
    const v = best ? 0.55 + 0.45 * best : 0;
    hit[i + 1] = hit[i] + v;
    sign[i + 1] = sign[i] + v * way;
  }
  const pos = ([x, y]) => (x - x0) * -s + (y - y0) * c + len,
    at = (a, v) => a[Math.max(0, Math.min(len * 2 + 1, Math.round(v)))];
  return {
    c,
    s,
    part: (p, q) => {
      let a = pos(p),
        b = pos(q);
      if (a > b) [a, b] = [b, a];
      const n = Math.max(1, b - a),
        out = Math.max(4, n * 0.07);
      return {
        hit: (at(hit, b) - at(hit, a)) / n,
        way: (at(sign, b) - at(sign, a)) / n,
        over: (at(hit, a) - at(hit, a - out) + at(hit, b + out) - at(hit, b)) / (out * 2),
      };
    },
  };
}
const meet = (a, b) => {
  const d = a.c * b.s - a.s * b.c;
  return Math.abs(d) < 0.2 ? null : [(a.r * b.s - b.r * a.s) / d, (b.r * a.c - a.r * b.c) / d];
};

/** 照片 { w, h, data }（RGBA）→ { quad, score }；沒把握回 null（交給使用者拖）。圖夠大才會再細調一次，即時預覽給小圖就快 */
export function findPaper(img) {
  const { W, H, k, ky, out } = shrink(img),
    r = Math.max(2, Math.round(Math.max(W, H) / 62)),
    light = spread(spread(out[0], W, H, r, true), W, H, r, false),
    list = [light, ...out.slice(1).map((a) => soften(a, W, H))].map((a) => soften(a, W, H)),
    sl = slopes(list, W, H),
    rd = ridges(sl, W, H);
  const found = lines(rd, sl, W, H, 20).map((l) => ({ ...l, ...trace(l, rd.edge, sl, W, H) })),
    rim = [
      [0, 0],
      [0, W - 1],
      [90, 0],
      [90, H - 1],
    ].map(([a, d]) => ({
      a,
      r: d,
      c: Math.cos(a * RAD),
      s: Math.sin(a * RAD),
      rim: true,
      part: () => ({ hit: 0.4, way: 0, over: 0 }),
    })),
    all = [...found, ...rim],
    pairs = [];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      if (all[i].rim && all[j].rim) continue;
      const d = Math.abs(all[i].a - all[j].a),
        tilt = Math.min(d, 180 - d);
      if (tilt > 38) continue;
      const mid = (l) => l.c * (W / 2) + l.s * (H / 2) - l.r,
        flip = d > 90 ? -1 : 1,
        gap = Math.abs(mid(all[i]) - flip * mid(all[j]));
      if (gap < Math.min(W, H) * 0.16) continue;
      const c = all[i].c + flip * all[j].c,
        s = all[i].s + flip * all[j].s;
      pairs.push({ i, j, a: Math.atan2(s, c) / RAD });
    }
  let best = null;
  const min = W * H * 0.07,
    slip = Math.max(W, H) * 0.06,
    inside = ([x, y]) => x > -slip && y > -slip && x < W + slip && y < H + slip;
  for (let p = 0; p < pairs.length; p++)
    for (let q = p + 1; q < pairs.length; q++) {
      const A = pairs[p],
        B = pairs[q];
      let d = Math.abs(A.a - B.a) % 180;
      if (d > 90) d = 180 - d;
      if (d < 52 || [B.i, B.j].includes(A.i) || [B.i, B.j].includes(A.j)) continue;
      const L = [all[A.i], all[B.i], all[A.j], all[B.j]],
        pts = L.map((l, i) => meet(l, L[(i + 1) % 4]));
      if (pts.some((x) => !x || !inside(x)) || !convex(pts)) continue;
      const size = areaOf(pts);
      if (size < min) continue;
      // pts[i] 是第 i 條和第 i+1 條的交點，所以第 i 條邊的兩端是 pts[i-1] 和 pts[i]
      const cx = pts.reduce((s, v) => s + v[0], 0) / 4,
        cy = pts.reduce((s, v) => s + v[1], 0) / 4;
      let sum = 0,
        low = 1,
        over = 0,
        ways = [],
        skew = 0;
      for (let i = 0; i < 4; i++) {
        const a = pts[(i + 3) % 4],
          b = pts[i],
          c = pts[(i + 1) % 4],
          v = L[i].part(a, b),
          e = [b[0] - a[0], b[1] - a[1]],
          f = [c[0] - b[0], c[1] - b[1]];
        sum += v.hit;
        low = Math.min(low, v.hit);
        over += v.over;
        if (!L[i].rim) ways.push(v.way * Math.sign(L[i].c * cx + L[i].s * cy - L[i].r));
        skew = Math.max(skew, Math.abs(e[0] * f[0] + e[1] * f[1]) / (Math.hypot(...e) * Math.hypot(...f) || 1));
      }
      if (low < 0.22) continue;
      const up = ways.reduce((s, v) => s + v, 0) / (ways.length || 1),
        agree = ways.length ? ways.filter((v) => Math.sign(v) === Math.sign(up)).length / ways.length : 0,
        share = size / (W * H),
        score =
          (sum / 4) * 0.55 +
          low * 0.45 +
          (up > 0 ? 0.06 : 0) -
          (1 - agree) * 0.25 -
          (over / 4) * 0.16 -
          skew * skew * 0.5 +
          0.24 * Math.sqrt(share);
      if (!best || score > best.score) best = { score, quad: pts, low };
    }
  if (!best || best.score < 0.62) return null;
  let quad = order(best.quad.map(([x, y]) => [(x + 0.5) / k, (y + 0.5) / ky]));
  if (k < 0.9) for (const reach of [3.2, 1.5]) quad = refine(img, quad, reach / k);
  return {
    quad: quad.map(([x, y]) => [Math.max(0, Math.min(img.w, x)), Math.max(0, Math.min(img.h, y))]),
    score: Math.min(1, best.score),
  };
}
/** 回到原本的大小，沿每一邊的垂直方向找最陡的地方，重新配一條直線 */
function refine({ w, h, data }, quad, reach) {
  const L = (x, y) => {
      x = Math.max(0, Math.min(w - 1, Math.round(x)));
      y = Math.max(0, Math.min(h - 1, Math.round(y)));
      const p = (y * w + x) * 4;
      return [data[p], data[p + 1], data[p + 2]];
    },
    steps = Math.max(6, Math.min(40, Math.round(reach * 2))),
    rows = [];
  for (let i = 0; i < 4; i++) {
    const a = quad[i],
      b = quad[(i + 1) % 4],
      len = dist(a, b) || 1,
      ux = (b[0] - a[0]) / len,
      uy = (b[1] - a[1]) / len,
      nx = -uy,
      ny = ux,
      pts = [],
      stay = { p: a, u: [ux, uy] };
    if ([a, b].every((v) => v[0] < 3 || v[1] < 3 || v[0] > w - 3 || v[1] > h - 3)) {
      rows.push(stay);
      continue;
    }
    for (let s = 0; s < 64; s++) {
      const t = len * (0.05 + (0.9 * s) / 63),
        x = a[0] + ux * t,
        y = a[1] + uy * t;
      let best = 0,
        at = 0,
        sum = 0;
      const g = Math.max(1, reach / 5);
      for (let j = -steps; j <= steps; j++) {
        const d = (j / steps) * reach;
        let v = 0;
        for (const o of [-1.5, 0, 1.5]) {
          const p = L(x + nx * (d - g) + ux * o, y + ny * (d - g) + uy * o),
            q = L(x + nx * (d + g) + ux * o, y + ny * (d + g) + uy * o);
          v += Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]);
        }
        sum += v;
        v *= 1 - 0.35 * Math.abs(d / reach);
        if (v > best) {
          best = v;
          at = d;
        }
      }
      if (best > 60 && best > (sum / (steps * 2 + 1)) * 1.5) pts.push([t, at]);
    }
    let use = pts,
      m = 0,
      c = 0;
    if (pts.length < 22) {
      rows.push(stay);
      continue;
    }
    for (let round = 0; round < 5 && use.length > 12; round++) {
      const n = use.length,
        mt = use.reduce((s, v) => s + v[0], 0) / n,
        md = use.reduce((s, v) => s + v[1], 0) / n;
      let st = 0,
        sd = 0;
      for (const [t, d] of use) {
        st += (t - mt) ** 2;
        sd += (t - mt) * (d - md);
      }
      m = st ? sd / st : 0;
      c = md - m * mt;
      const off = pts.map(([t, d]) => Math.abs(d - m * t - c)),
        mid = [...off].sort((x, y) => x - y)[Math.floor(off.length / 2)];
      use = pts.filter((_, q) => off[q] <= Math.max(1, mid * 2));
    }
    if (use.length < pts.length * 0.4 || Math.abs(m) > 0.08) {
      rows.push(stay);
      continue;
    }
    const v = [ux + nx * m, uy + ny * m],
      z = Math.hypot(...v);
    rows.push({ p: [a[0] + nx * c, a[1] + ny * c], u: [v[0] / z, v[1] / z] });
  }
  const out = rows.map((r, i) => {
    const q = rows[(i + 3) % 4],
      d = q.u[0] * r.u[1] - q.u[1] * r.u[0];
    if (Math.abs(d) < 0.2) return quad[i];
    const t = ((r.p[0] - q.p[0]) * r.u[1] - (r.p[1] - q.p[1]) * r.u[0]) / d;
    return [q.p[0] + q.u[0] * t, q.p[1] + q.u[1] * t];
  });
  return out.every((p, i) => dist(p, quad[i]) < reach * 4) && convex(out) ? out : quad;
}
