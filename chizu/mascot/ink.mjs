// 畫筆：把一條中心線變成「有粗有細」的墨線（填色的封閉路徑），線條才有手繪感，不是電腦的等寬線。
//   brush(d, widths) → 路徑字串。d 是中心線（支援 M L H V C S Q T Z，大小寫都可以），widths 是沿線平均分布的粗細，例如 [1, 4, 4, 1] 兩頭尖、中間粗。
//   純函式，Node 與瀏覽器都能跑；同樣的輸入只算一次。
const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi, NEED = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0 };
export const r1 = (n) => Math.round(n * 10) / 10 || 0;
const r2 = (n) => Math.round(n * 100) / 100 || 0;

// 路徑 → 一段段三次曲線 [x0,y0,x1,y1,x2,y2,x3,y3]
export function cubics(d) {
  const out = []; let x = 0, y = 0, sx = 0, sy = 0, hx = 0, hy = 0, last = '';
  for (const [, cmd, rest] of String(d).matchAll(/([MLHVCSQTZ])([^MLHVCSQTZ]*)/gi)) {
    const C = cmd.toUpperCase(), rel = cmd !== C, a = (rest.match(NUM) || []).map(Number), n = NEED[C];
    const line = (tx, ty) => { if (Math.hypot(tx - x, ty - y) > 0.01) out.push([x, y, x + (tx - x) / 3, y + (ty - y) / 3, tx - (tx - x) / 3, ty - (ty - y) / 3, tx, ty]); x = tx; y = ty; };
    if (C === 'Z') { line(sx, sy); last = 'Z'; continue; }
    for (let i = 0; i + n <= a.length; i += n) {
      const p = a.slice(i, i + n), ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'M' && i === 0) { x = sx = ox + p[0]; y = sy = oy + p[1]; } else if (C === 'M' || C === 'L') line(ox + p[0], oy + p[1]);
      else if (C === 'H') line(ox + p[0], y); else if (C === 'V') line(x, oy + p[0]);
      else {
        let x1, y1, x2, y2, tx, ty;
        if (C === 'C') { x1 = ox + p[0]; y1 = oy + p[1]; x2 = ox + p[2]; y2 = oy + p[3]; tx = ox + p[4]; ty = oy + p[5]; }
        else if (C === 'S') { const s = last === 'C'; x1 = s ? 2 * x - hx : x; y1 = s ? 2 * y - hy : y; x2 = ox + p[0]; y2 = oy + p[1]; tx = ox + p[2]; ty = oy + p[3]; }
        else { const s = last === 'Q', qx = C === 'Q' ? ox + p[0] : s ? 2 * x - hx : x, qy = C === 'Q' ? oy + p[1] : s ? 2 * y - hy : y; tx = ox + p[n - 2]; ty = oy + p[n - 1]; x1 = x + (qx - x) * 2 / 3; y1 = y + (qy - y) * 2 / 3; x2 = tx + (qx - tx) * 2 / 3; y2 = ty + (qy - ty) * 2 / 3; hx = qx; hy = qy; }
        out.push([x, y, x1, y1, x2, y2, tx, ty]); if (C === 'C' || C === 'S') { hx = x2; hy = y2; } x = tx; y = ty;
      }
      last = C === 'S' ? 'C' : C === 'T' ? 'Q' : C;
    }
  }
  return out;
}

const at = (c, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, e = 3 * u * t * t, f = t * t * t; return [a * c[0] + b * c[2] + e * c[4] + f * c[6], a * c[1] + b * c[3] + e * c[5] + f * c[7]]; };
export function cut(c, t) {                                                                  // de Casteljau：在 t 切成兩段
  const m = (a, b) => a + (b - a) * t, [x0, y0, x1, y1, x2, y2, x3, y3] = c;
  const ax = m(x0, x1), ay = m(y0, y1), bx = m(x1, x2), by = m(y1, y2), cx = m(x2, x3), cy = m(y2, y3), dx = m(ax, bx), dy = m(ay, by), ex = m(bx, cx), ey = m(by, cy), fx = m(dx, ex), fy = m(dy, ey);
  return [[x0, y0, ax, ay, dx, dy, fx, fy], [fx, fy, ex, ey, cx, cy, x3, y3]];
}
export const lengthOf = (c) => { let l = 0, p = at(c, 0); for (let i = 1; i <= 10; i++) { const q = at(c, i / 10); l += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } return l; };
const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
// 兩端的方向；把手長度是 0 時往下一個點找
const headDir = (c) => { for (let i = 2; i < 8; i += 2) { const x = c[i] - c[0], y = c[i + 1] - c[1]; if (Math.hypot(x, y) > 0.02) return unit(x, y); } return [1, 0]; };
const tailDir = (c) => { for (let i = 4; i >= 0; i -= 2) { const x = c[6] - c[i], y = c[7] - c[i + 1]; if (Math.hypot(x, y) > 0.02) return unit(x, y); } return [1, 0]; };

// 平滑地在幾個粗細之間變化；回傳某處的半寬與變化率
function profile(widths, total) {
  const w = widths.map((v) => v / 2), n = w.length - 1;
  return (s) => {
    if (!n) return [w[0], 0];
    const u = Math.min(1, Math.max(0, s / total)) * n, i = Math.min(n - 1, Math.floor(u)), t = u - i, e = t * t * (3 - 2 * t), d = 6 * t * (1 - t);
    return [w[i] + (w[i + 1] - w[i]) * e, (w[i + 1] - w[i]) * d * n / total];
  };
}

// 沿中心線切段、算出左右兩側的外緣
function sides(d, widths, step) {
  const pieces = [];
  for (const c of cubics(d)) { let rest = c, n = Math.max(1, Math.ceil(lengthOf(c) / step)); while (n > 1) { const [a, b] = cut(rest, 1 / n); pieces.push(a); rest = b; n--; } pieces.push(rest); }
  if (!pieces.length) return null;
  const lens = pieces.map(lengthOf), total = lens.reduce((a, b) => a + b, 0), half = profile(widths, total);
  const edge = (side) => {                                                            // side 1＝左、-1＝右
    let s = 0; return pieces.map((c, i) => {
      const [h0, k0] = half(s), [h1, k1] = half(s += lens[i]), [ax, ay] = headDir(c), [bx, by] = tailDir(c), n0 = [-ay * side, ax * side], n1 = [-by * side, bx * side];
      const p0 = [c[0] + n0[0] * h0, c[1] + n0[1] * h0], p3 = [c[6] + n1[0] * h1, c[7] + n1[1] * h1], chord = Math.hypot(c[6] - c[0], c[7] - c[1]) || 1;
      const k = Math.min(3, Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) / chord), l0 = Math.hypot(c[2] - c[0], c[3] - c[1]) * k, l1 = Math.hypot(c[6] - c[4], c[7] - c[5]) * k;
      return { p0, p3, c1: [p0[0] + (ax + n0[0] * k0) * l0, p0[1] + (ay + n0[1] * k0) * l0], c2: [p3[0] - (bx + n1[0] * k1) * l1, p3[1] - (by + n1[1] * k1) * l1], h0, h1, a: [ax, ay], b: [bx, by] };
    });
  };
  return { L: edge(1), R: edge(-1), n: pieces.length, end: pieces.at(-1).slice(6) };
}
const P = (p) => r2(p[0]) + ' ' + r2(p[1]), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.12;

const memo = new Map();
const once = (key, make) => { let v = memo.get(key); if (v === undefined) memo.set(key, v = make()); return v; };
export const brush = (d, widths = [1.4, 4, 4, 1.4], step = 15) => once(d + '|' + widths + '|' + step, () => {
  const s = sides(d, widths, step); if (!s) return ''; const { L, R, n } = s;
  let o = 'M' + P(L[0].p0);
  // 轉角：外側用圓弧接，內側直接連
  const join = (from, to, h, cross) => (near(from, to) ? '' : cross < 0 ? `A${r2(h)} ${r2(h)} 0 0 0 ${P(to)}` : 'L' + P(to));
  for (let i = 0; i < n; i++) { const e = L[i]; o += `C${P(e.c1)} ${P(e.c2)} ${P(e.p3)}`; const x = L[i + 1]; if (x) o += join(e.p3, x.p0, e.h1, e.b[0] * x.a[1] - e.b[1] * x.a[0]); }
  o += `A${r2(L[n - 1].h1)} ${r2(L[n - 1].h1)} 0 0 0 ${P(R[n - 1].p3)}`;
  for (let i = n - 1; i >= 0; i--) { const e = R[i]; o += `C${P(e.c2)} ${P(e.c1)} ${P(e.p0)}`; const x = R[i - 1]; if (x) o += join(e.p0, x.p3, e.h0, e.a[0] * x.b[1] - e.a[1] * x.b[0]); }
  return o + `A${r2(L[0].h0)} ${r2(L[0].h0)} 0 0 0 ${P(L[0].p0)}Z`;
});
// 開口的外緣：從一側走到底、繞過圓頭、從另一側回來，起點那端不封口。手腳接在身體上時，接的地方就不會多一條線。
export const rim = (d, widths, step = 15) => once('rim|' + d + '|' + widths + '|' + step, () => {
  const s = sides(d, widths, step); if (!s) return ''; const { L, R, n, end } = s, h = L[n - 1].h1, b = L[n - 1].b, m = [-b[1], b[0]], k = 0.5523 * h;
  const q = (x, y) => [end[0] + m[0] * x + b[0] * y, end[1] + m[1] * x + b[1] * y];
  let o = 'M' + P(L[0].p0); for (const e of L) o += `C${P(e.c1)} ${P(e.c2)} ${P(e.p3)}`;
  o += `C${P(q(h, k))} ${P(q(k, h))} ${P(q(0, h))}C${P(q(-k, h))} ${P(q(-h, k))} ${P(q(-h, 0))}`;
  for (let i = n - 1; i >= 0; i--) o += `C${P(R[i].c2)} ${P(R[i].c1)} ${P(R[i].p0)}`; return o;
});
