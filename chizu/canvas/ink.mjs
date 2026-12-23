// 手繪筆畫（純函式）：把一串點變成有粗細變化的外框，以及橡皮擦、套索。
// 存檔的點是平的陣列 [x, y, 筆壓, x, y, 筆壓, …]，抖動和筆壓在下筆當時就處理好，之後不管在哪台裝置畫出來都一樣。
import { clamp, lerp, nearestOnSegment, inPolygon, pointsBox, round2, segmentCross } from './geom.mjs';
import { unpackPoints } from './inkpack.mjs';

export const BRUSHES = {
  pen: { label: '鋼筆', size: 4, thinning: 0.6, opacity: 1 },
  marker: { label: '麥克筆', size: 8, thinning: 0.1, opacity: 1 },
  pencil: { label: '鉛筆', size: 2.5, thinning: 0.35, opacity: 0.78 },
  highlighter: { label: '螢光筆', size: 22, thinning: 0, opacity: 0.38 }
};
export const brushOf = (name) => BRUSHES[name] || BRUSHES.pen;

// 手寫工作室存的是壓縮過的字串，兩種都讀得懂
export const toPoints = (flat) => { if (typeof flat === 'string') return unpackPoints(flat); const out = []; for (let i = 0; i + 1 < flat.length; i += 3) out.push({ x: flat[i], y: flat[i + 1], p: flat[i + 2] ?? 0.5 }); return out; };
export const toFlat = (pts) => pts.flatMap((p) => [round2(p.x), round2(p.y), Math.round((p.p ?? 0.5) * 100) / 100]);

/** 下筆當時的整理：streamline 去抖動；沒有筆壓的裝置（滑鼠、手指）用速度模擬，畫快就細。
 *  last：已經提筆，最後一點要落在真正的位置 */
export function smoothInput(raw, { size = 4, streamline = 0.5, simulate = true, last = true } = {}) {
  if (!raw.length) return [];
  const follow = 0.15 + (1 - clamp(streamline, 0, 1)) * 0.85, out = [{ x: raw[0].x, y: raw[0].y, p: 0 }];
  for (let i = 1; i < raw.length; i++) {
    const a = out[out.length - 1], end = last && i === raw.length - 1, x = end ? raw[i].x : lerp(a.x, raw[i].x, follow), y = end ? raw[i].y : lerp(a.y, raw[i].y, follow);
    if (Math.hypot(x - a.x, y - a.y) < 0.02 && !end) { a.src = i; continue; }
    out.push({ x, y, p: 0, src: i });
  }
  return simulate ? speedPressure(out, size) : pencilPressure(out, raw);
}
function speedPressure(pts, size) {
  // 前幾點的速度不穩，先取平均，不然起筆會有一顆墨點
  let p = 0.5;
  for (let i = 1; i < Math.min(10, pts.length); i++) p = pressStep(p, Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y), size);
  pts[0].p = p;
  for (let i = 1; i < pts.length; i++) pts[i].p = p = pressStep(p, Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y), size);
  return pts;
}
function pressStep(p, d, size) { const speed = Math.min(1, d / size); return Math.min(1, p + (1 - speed - p) * speed * 0.275); }
function pencilPressure(pts, raw) {
  let p = clamp(raw[0].p ?? 0.5, 0, 1);
  for (const q of pts) { p = lerp(p, clamp(raw[q.src ?? 0].p ?? 0.5, 0, 1), 0.45); q.p = p; }
  return pts;
}

// 去掉多餘的點（位置和筆壓都在容許誤差內才拿掉）；存檔大小通常剩三分之一
export function simplify(pts, tol = 0.3, tolP = 0.05) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [i, j] = stack.pop(), a = pts[i], b = pts[j];
    let worst = 1, at = -1;
    for (let k = i + 1; k < j; k++) {
      const n = nearestOnSegment(pts[k], a, b), e = Math.max(n.d / tol, Math.abs(pts[k].p - lerp(a.p, b.p, n.t)) / tolP);
      if (e > worst) { worst = e; at = k; }
    }
    if (at > 0) { keep[at] = 1; stack.push([i, at], [at, j]); }
  }
  return pts.filter((_, k) => keep[k]);
}

const radiusAt = (size, thinning, p) => Math.max(0.05, size * (0.5 - thinning * (0.5 - clamp(p, 0, 1))));

function arc(out, c, from, sweep, r, steps) { for (let i = 1; i < steps; i++) { const a = from + (sweep * i) / steps; out.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }); } }
// 平滑時會往內縮一點，先放大補回來
const dot = (c, r) => Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, k = r / Math.cos(Math.PI / 16); return { x: c.x + Math.cos(a) * k, y: c.y + Math.sin(a) * k }; });

/** 一筆的外框多邊形。pts＝[{x,y,p}]（已經整理過）；size 直徑、thinning 筆壓影響粗細的程度、taper 頭尾收尖的長度 */
export function strokeOutline(pts, { size = 4, thinning = 0.6, taper = 0 } = {}) {
  const line = refine(withDirections(pts, size), taper);
  if (!line.length) return [];
  if (line.length === 1) return dot(line[0], radiusAt(size, thinning, Math.max(line[0].p, 0.5)));
  const left = [], right = [], total = line[line.length - 1].run;
  let radius = 0;
  line.forEach((q, i) => {
    radius = radiusAt(size, thinning, q.p) * taperAt(q.run, total, taper);
    const prev = line[i - 1] || q, bend = prev.dx * q.dx + prev.dy * q.dy, nx = -q.dy, ny = q.dx, near = Math.max(0.15, radius * 0.35);
    if (i && i < line.length - 1 && bend < 0.2) return joint(left, right, prev, q, radius);
    // 轉彎處取前後方向的平均當法線，兩側才會平行
    const mx = i ? nx + -prev.dy : nx, my = i ? ny + prev.dx : ny, m = Math.hypot(mx, my) || 1;
    side(left, q.x - (mx / m) * radius, q.y - (my / m) * radius, near, i === 0 || i === line.length - 1);
    side(right, q.x + (mx / m) * radius, q.y + (my / m) * radius, near, i === 0 || i === line.length - 1);
  });
  const a = line[0], b = line[line.length - 1], ra = radiusAt(size, thinning, a.p) * taperAt(0, total, taper), out = [...left];
  const end = Math.atan2(left[left.length - 1].y - b.y, left[left.length - 1].x - b.x), start = Math.atan2(right[0].y - a.y, right[0].x - a.x);
  arc(out, b, end, Math.PI, radius, capSteps(radius));
  out.push(...right.reverse());
  arc(out, a, start, Math.PI, ra, capSteps(ra));
  return out;
}
const capSteps = (r) => clamp(Math.ceil(r * 1.6), 5, 14);
// 頭尾收尖：進出都用圓滑的弧度，直線收會像被剪掉一角
function taperAt(run, total, len) {
  if (!len) return 1;
  const span = Math.min(len, total / 2) || 1, t = clamp(Math.min(run, total - run) / span, 0, 1);
  return Math.max(0.1, Math.sin((t * Math.PI) / 2));
}

function side(list, x, y, near, force) {
  const p = list[list.length - 1];
  if (!force && p && Math.hypot(p.x - x, p.y - y) < near) return;
  list.push({ x, y });
}
// 急轉彎：兩側都補一段圓弧，筆尖才不會被削平
function joint(left, right, prev, q, r) {
  const a = Math.atan2(prev.dy, prev.dx), steps = capSteps(r) + 2;
  left.push({ x: q.x + prev.dy * r, y: q.y - prev.dx * r });
  arc(left, q, a - Math.PI / 2, Math.PI, r, steps);
  right.push({ x: q.x - prev.dy * r, y: q.y + prev.dx * r });
  arc(right, q, a + Math.PI / 2, -Math.PI, r, steps);
  const turn = prev.dx * q.dy - prev.dy * q.dx > 0;
  // 轉過去之後，下一段的起點接在新的方向上
  (turn ? left : right).push({ x: q.x + (turn ? 1 : -1) * q.dy * r, y: q.y - (turn ? 1 : -1) * q.dx * r });
}

// 補上每一點「往前走的方向」與累積長度；太近的點併掉，方向才不會亂跳
function withDirections(pts, size) {
  const out = [], min = Math.max(0.08, size * 0.03);
  for (const p of pts) { const q = out[out.length - 1]; if (q && Math.hypot(p.x - q.x, p.y - q.y) < min) { q.p = Math.max(q.p, p.p ?? 0.5); continue; } out.push({ x: p.x, y: p.y, p: p.p ?? 0.5, dx: 1, dy: 0, run: 0 }); }
  for (let i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i], d = Math.hypot(b.x - a.x, b.y - a.y); a.dx = (b.x - a.x) / d; a.dy = (b.y - a.y) / d; b.dx = a.dx; b.dy = a.dy; b.run = a.run + d; }
  return out;
}

// 存檔時直的地方只留頭尾兩點；收尖和筆壓漸層要靠中間的點才畫得出來，這裡補回來
function refine(line, taper) {
  if (line.length < 2) return line;
  const total = line[line.length - 1].run, span = Math.min(taper, total / 2), ends = span ? [0.25, 0.5, 1].flatMap((k) => [span * k, total - span * k]) : [], out = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], d = b.run - a.run, n = Math.min(8, Math.ceil(Math.abs(b.p - a.p) / 0.12)), at = ends.map((run) => (run - a.run) / d);
    for (let k = 1; k < n; k++) at.push(k / n);
    let last = 0;
    for (const t of at.sort((x, y) => x - y)) { if (t - last < 0.02 || t > 0.98) continue; last = t; out.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), p: lerp(a.p, b.p, t), dx: a.dx, dy: a.dy, run: a.run + d * t }); }
    out.push(b);
  }
  return out;
}

const f = (v) => Math.round(v * 100) / 100;
// 外框 → 平滑的封閉曲線：每個頂點當控制點、相鄰頂點的中點當錨點
export function outlinePath(poly) {
  const n = poly.length;
  if (n < 3) return '';
  const mid = (i) => { const a = poly[i % n], b = poly[(i + 1) % n]; return `${f((a.x + b.x) / 2)} ${f((a.y + b.y) / 2)}`; };
  let d = `M${mid(0)}`;
  for (let i = 1; i <= n; i++) { const p = poly[i % n]; d += `Q${f(p.x)} ${f(p.y)} ${mid(i)}`; }
  return d + 'Z';
}

// ——— 筆畫節點：data = { pts, bw, bh, brush }，style = { color, size, opacity } ———
const inkSize = (node) => { const b = brushOf(node.data.brush); return (node.style.size || b.size) * Math.sqrt((node.w / (node.data.bw || node.w)) * (node.h / (node.data.bh || node.h))); };

// 節點自己座標裡的點（節點被拉大就跟著放大）
export function inkPoints(node) {
  const { pts = [], bw = node.w, bh = node.h } = node.data, kx = node.w / (bw || 1), ky = node.h / (bh || 1);
  return toPoints(pts).map((p) => ({ x: p.x * kx, y: p.y * ky, p: p.p }));
}
/** 這個筆畫節點的筆觸：strokeOutline 要的設定 */
export function inkLook(node) {
  const size = inkSize(node);
  return { size, thinning: brushOf(node.data.brush).thinning, taper: (node.data.brush || 'pen') === 'pen' ? size * 1.2 : 0 };
}
export const inkPath = (node) => outlinePath(strokeOutline(inkPoints(node), inkLook(node)));
export const inkRadius = (node) => inkSize(node) / 2;

/** 世界座標的筆畫 → 節點欄位（框包含筆畫的粗細） */
export function inkFrom(pts, { brush = 'pen', size, color, opacity } = {}) {
  const kind = brushOf(brush), s = size || kind.size, b = pointsBox(pts), pad = pts.reduce((r, p) => Math.max(r, radiusAt(s, kind.thinning, p.p ?? 0.5)), s / 2);
  const x = round2(b.x - pad), y = round2(b.y - pad), w = round2(b.w + pad * 2), h = round2(b.h + pad * 2);
  return { type: 'ink', x, y, w, h, rot: 0, style: { color: color || null, size: s, ...(opacity ? { opacity } : {}) }, data: { brush, bw: w, bh: h, pts: toFlat(pts.map((p) => ({ x: p.x - x, y: p.y - y, p: p.p }))) } };
}

// ——— 橡皮擦 ———
const capsuleHas = (p, a, b, r) => nearestOnSegment(p, a, b).d <= r;

// 橡皮擦從 a 滑到 b，有沒有碰到這一筆
export function strokeTouched(pts, a, b, r) {
  if (pts.length === 1) return capsuleHas(pts[0], a, b, r);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    if (segmentCross(p, q, a, b) || nearestOnSegment(a, p, q).d <= r || nearestOnSegment(b, p, q).d <= r || capsuleHas(p, a, b, r) || capsuleHas(q, a, b, r)) return true;
  }
  return false;
}

/** 局部擦除：回傳擦掉之後剩下的幾段；完全沒碰到回 null。minLen：比這還短的碎屑直接丟掉 */
export function cutStroke(pts, a, b, r, minLen = 1) {
  if (!strokeTouched(pts, a, b, r)) return null;
  if (pts.length === 1) return [];
  const runs = [], step = Math.max(r / 3, 0.25), mix = (p, q, t) => ({ x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), p: lerp(p.p, q.p, t) });
  let run = capsuleHas(pts[0], a, b, r) ? null : [pts[0]];
  // 邊界用二分逼近，切口才會剛好貼著橡皮擦的邊
  const border = (p, q, t0, t1, inAt0) => { for (let k = 0; k < 8; k++) { const m = (t0 + t1) / 2; if (capsuleHas(mix(p, q, m), a, b, r) === inAt0) t0 = m; else t1 = m; } return mix(p, q, (t0 + t1) / 2); };
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], n = Math.min(400, Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / step)));
    let was = !run;
    for (let k = 1; k <= n; k++) {
      const now = capsuleHas(mix(p, q, k / n), a, b, r);
      if (now !== was) { const e = border(p, q, (k - 1) / n, k / n, was); if (now) { run.push(e); runs.push(run); run = null; } else run = [e]; was = now; }
    }
    if (run) run.push(q);
  }
  if (run) runs.push(run);
  const len = (s) => s.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y) : 0), 0);
  return runs.filter((s) => s.length > 1 && len(s) >= minLen);
}

// ——— 套索 ———
export const lassoStroke = (poly, pts, share = 0.6) => pts.length > 0 && pts.filter((p) => inPolygon(p, poly)).length >= pts.length * share;
// 框：均勻取 25 個點，超過一半在圈裡就算；只看中心的話，圈到一角會誤選大圖片
export function lassoBox(poly, toWorld, w, h, share = 0.55) {
  let hit = 0;
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (inPolygon(toWorld({ x: (w * (i + 0.5)) / 5, y: (h * (j + 0.5)) / 5 }), poly)) hit++;
  return hit >= 25 * share;
}
