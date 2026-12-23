// 標註的形狀：全部用原圖的點當單位，純計算（不畫、不碰畫面），畫在 paint.mjs。
//   箭頭 arrow・直線 line・尺寸 size：{ x, y, x2, y2 }　方框 rect・圓框 oval・馬賽克 mosaic：{ x, y, w, h }
//   放大鏡 lens：{ x, y, r, z }　數字 step：{ x, y, n }　文字 text：{ x, y, w, h, text }　手繪 pen・螢光筆 marker：{ pts:[[x,y]…] }
// 每個都有 id、t（種類）、color、size（s m l）
export const COLORS = [
  ['#e5484d', '紅'],
  ['#ef8a2c', '橘'],
  ['#ffd66b', '起司黃'],
  ['#4f9d50', '綠'],
  ['#3a86c8', '藍'],
  ['#8b6fd0', '紫'],
  ['#2f2822', '深色'],
  ['#ffffff', '白'],
].map(([v, label]) => ({ v, label }));
const TWO = new Set(['arrow', 'line', 'size']),
  BOX = new Set(['rect', 'oval', 'mosaic', 'text']),
  PATH = new Set(['pen', 'marker']),
  LEVEL = { s: 0.62, m: 1, l: 1.7 };
export const isPath = (t) => PATH.has(t),
  isBox = (t) => BOX.has(t);

/** 線條的基準粗細跟著圖的大小走：手機截圖點數很多，一樣的點數看起來會太細 */
export const unitOf = (w, h) => Math.max(1.6, Math.hypot(w, h) / 430);
export const strokeOf = (m, u) => u * (LEVEL[m.size] || 1) * (m.t === 'marker' ? 5.2 : 1);
export const fontOf = (m, u) => Math.round(u * { s: 5, m: 7.4, l: 12 }[m.size || 'm']);
export const badgeOf = (m, u) => u * { s: 3.6, m: 4.8, l: 7 }[m.size || 'm']; // 數字圓圈的半徑
export const blockOf = (m, u) => Math.max(7, Math.round(u * { s: 2.2, m: 3.4, l: 5.4 }[m.size || 'm'])); // 馬賽克一格多大
const dist = (a, b, c, d) => Math.hypot(a - c, b - d);

/** 差一點點就水平或垂直時拉直；全部拉直（按著 Shift）時四十五度也算 */
export function straight(a, b, all) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    deg = (Math.atan2(dy, dx) * 180) / Math.PI,
    step = all ? 45 : 90,
    near = Math.round(deg / step) * step;
  if (!all && Math.abs(deg - near) > 5) return b;
  const len = Math.hypot(dx, dy),
    r = (near * Math.PI) / 180,
    to = [a[0] + Math.cos(r) * len, a[1] + Math.sin(r) * len];
  return near % 180 === 0 ? [to[0], a[1]] : near % 90 === 0 ? [a[0], to[1]] : to;
}
/** 從 a 拖到 b 會畫出什麼 */
export function drawn(t, a, b, look, { shift = false } = {}) {
  const base = { t, ...look };
  if (TWO.has(t)) {
    const e = straight(a, b, shift);
    return { ...base, x: a[0], y: a[1], x2: e[0], y2: e[1] };
  }
  if (t === 'lens') return { ...base, x: a[0], y: a[1], r: dist(...a, ...b) };
  let w = b[0] - a[0],
    h = b[1] - a[1];
  if (shift) {
    const s = Math.max(Math.abs(w), Math.abs(h));
    w = Math.sign(w || 1) * s;
    h = Math.sign(h || 1) * s;
  }
  return { ...base, x: Math.min(a[0], a[0] + w), y: Math.min(a[1], a[1] + h), w: Math.abs(w), h: Math.abs(h) };
}
export const tooSmall = (m, u) =>
  TWO.has(m.t)
    ? dist(m.x, m.y, m.x2, m.y2) < u * 3
    : m.t === 'lens'
      ? m.r < u * 6
      : isBox(m.t) && m.t !== 'text'
        ? m.w < u * 2.4 || m.h < u * 2.4
        : isPath(m.t)
          ? m.pts.length < 2
          : false;

/** 手繪的點太密：把幾乎在一直線上的拿掉 */
export function thin(pts, slack) {
  if (pts.length < 3) return pts;
  const [x1, y1] = pts[0],
    [x2, y2] = pts.at(-1),
    len = Math.hypot(x2 - x1, y2 - y1) || 1;
  let far = 0,
    at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((y2 - y1) * pts[i][0] - (x2 - x1) * pts[i][1] + x2 * y1 - y2 * x1) / len;
    if (d > far) {
      far = d;
      at = i;
    }
  }
  return far <= slack
    ? [pts[0], pts.at(-1)]
    : [...thin(pts.slice(0, at + 1), slack).slice(0, -1), ...thin(pts.slice(at), slack)];
}
/** 螢光筆畫得差不多直就變成直的，不然畫在字上面會歪歪的 */
export function settle(m, u) {
  const pts = thin(m.pts, u * 0.35);
  if (m.t !== 'marker') return { ...m, pts };
  const a = pts[0],
    b = m.pts.at(-1),
    len = dist(...a, ...b),
    off = Math.max(
      ...m.pts.map(
        (p) => Math.abs((b[1] - a[1]) * p[0] - (b[0] - a[0]) * p[1] + b[0] * a[1] - b[1] * a[0]) / (len || 1),
      ),
    );
  return len > u * 12 && off < u * 4 ? { ...m, pts: [a, straight(a, b)] } : { ...m, pts };
}

export function boundsOf(m, u) {
  if (TWO.has(m.t))
    return { x: Math.min(m.x, m.x2), y: Math.min(m.y, m.y2), w: Math.abs(m.x2 - m.x), h: Math.abs(m.y2 - m.y) };
  if (m.t === 'lens') return { x: m.x - m.r, y: m.y - m.r, w: m.r * 2, h: m.r * 2 };
  if (m.t === 'step') {
    const r = badgeOf(m, u);
    return { x: m.x - r, y: m.y - r, w: r * 2, h: r * 2 };
  }
  if (isPath(m.t)) {
    const xs = m.pts.map((p) => p[0]),
      ys = m.pts.map((p) => p[1]),
      x = Math.min(...xs),
      y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  return { x: m.x, y: m.y, w: m.w, h: m.h };
}
const toSegment = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax,
    dy = by - ay,
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return dist(px, py, ax + t * dx, ay + t * dy);
};
/** 有沒有點到。slack：手指比較粗，外面放寬幾點。空心的框只有碰到邊才算，才點得到框裡面的東西 */
export function hit(m, x, y, u, slack = 0) {
  const s = slack + strokeOf(m, u) / 2;
  if (TWO.has(m.t)) return toSegment(x, y, m.x, m.y, m.x2, m.y2) <= s + u;
  if (m.t === 'lens') return dist(x, y, m.x, m.y) <= m.r + slack;
  if (m.t === 'step') return dist(x, y, m.x, m.y) <= badgeOf(m, u) + slack;
  if (isPath(m.t)) return m.pts.some((p, i) => i && toSegment(x, y, ...m.pts[i - 1], ...p) <= s);
  const b = boundsOf(m, u),
    inside = x >= b.x - s && x <= b.x + b.w + s && y >= b.y - s && y <= b.y + b.h + s;
  if (!inside || m.t === 'mosaic' || m.t === 'text' || m.fill) return inside;
  if (m.t === 'oval') {
    const rx = b.w / 2 || 1,
      ry = b.h / 2 || 1,
      d = Math.hypot((x - b.x - rx) / rx, (y - b.y - ry) / ry);
    return Math.abs(d - 1) * Math.min(rx, ry) <= s + u;
  }
  return x < b.x + s + u || x > b.x + b.w - s - u || y < b.y + s + u || y > b.y + b.h - s - u;
}
export function handlesOf(m) {
  if (TWO.has(m.t))
    return [
      { id: 'a', x: m.x, y: m.y },
      { id: 'b', x: m.x2, y: m.y2 },
    ];
  if (m.t === 'lens') return [{ id: 'r', x: m.x + m.r * 0.7071, y: m.y + m.r * 0.7071 }];
  return ['rect', 'oval', 'mosaic'].includes(m.t)
    ? [
        ['nw', 0, 0],
        ['ne', 1, 0],
        ['se', 1, 1],
        ['sw', 0, 1],
      ].map(([id, a, b]) => ({ id, x: m.x + m.w * a, y: m.y + m.h * b }))
    : [];
}
export function stretch(m, id, x, y, opt) {
  if (id === 'a') {
    const p = straight([m.x2, m.y2], [x, y], opt?.shift);
    return { ...m, x: p[0], y: p[1] };
  }
  if (id === 'b') {
    const p = straight([m.x, m.y], [x, y], opt?.shift);
    return { ...m, x2: p[0], y2: p[1] };
  }
  if (id === 'r') return { ...m, r: Math.max(8, dist(x, y, m.x, m.y)) };
  const b = resizeBox(m, id, x, y);
  return { ...m, ...b };
}
/** 拉方框的一角或一邊（nw n ne e se s sw w）；拉過頭就翻過去 */
export function resizeBox(b, id, x, y) {
  let x1 = b.x,
    y1 = b.y,
    x2 = b.x + b.w,
    y2 = b.y + b.h;
  if (id.includes('w')) x1 = x;
  if (id.includes('e')) x2 = x;
  if (id.includes('n')) y1 = y;
  if (id.includes('s')) y2 = y;
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
}
export function shift(m, dx, dy) {
  const o = { ...m };
  if (isPath(m.t)) o.pts = m.pts.map(([x, y]) => [x + dx, y + dy]);
  else {
    o.x = m.x + dx;
    o.y = m.y + dy;
    if (TWO.has(m.t)) {
      o.x2 = m.x2 + dx;
      o.y2 = m.y2 + dy;
    }
  }
  return o;
}
export const nextNumber = (marks) => marks.reduce((n, m) => (m.t === 'step' ? Math.max(n, m.n) : n), 0) + 1;
/** 刪掉中間的數字之後，後面的往前補 */
export function renumber(marks) {
  const order = marks.filter((m) => m.t === 'step').sort((a, b) => a.n - b.n),
    to = new Map(order.map((m, i) => [m.id, i + 1]));
  return marks.map((m) => (to.has(m.id) && to.get(m.id) !== m.n ? { ...m, n: to.get(m.id) } : m));
}
export const lengthOf = (m) => Math.round(dist(m.x, m.y, m.x2, m.y2));
export const clampBox = (b, W, H) => {
  const x = Math.max(0, Math.min(W - 1, b.x)),
    y = Math.max(0, Math.min(H - 1, b.y));
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.max(1, Math.round(Math.min(W, b.x + b.w) - x)),
    h: Math.max(1, Math.round(Math.min(H, b.y + b.h) - y)),
  };
};

// ---------- 復原與重做 ----------
export const history = (state) => ({ list: [state], at: 0 });
export const push = (h, state) => ({
  list: [...h.list.slice(Math.max(0, h.at - 79), h.at + 1), state],
  at: Math.min(h.at, 79) + 1,
});
export const now = (h) => h.list[h.at];
export const step = (h, d) => ({ ...h, at: Math.max(0, Math.min(h.list.length - 1, h.at + d)) });
