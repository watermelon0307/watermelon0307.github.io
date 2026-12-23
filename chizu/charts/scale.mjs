// 圖表的座標數學：刻度、比例尺、曲線、堆疊、抽樣、圓弧。純函式，Node 也能跑。
import { isNum } from './format.mjs';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const sum = (a) => a.reduce((s, v) => s + (isNum(v) ? v : 0), 0);
export const r1 = (n) => Math.round(n * 10) / 10;
// SVG 路徑只留兩位小數：檔案小一半，肉眼看不出差別
export const f2 = (n) => String(Math.round(n * 100) / 100);

export const linear = (d0, d1, r0, r1x) => { const k = d1 === d0 ? 0 : (r1x - r0) / (d1 - d0); return (v) => r0 + (v - d0) * k; };

const MINUTE_STEPS = [1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 240, 300, 600, 1200, 1800, 3000, 6000, 12000, 30000, 60000];

// 刻度間距：1、2、2.5、5 的十倍數；時間用 15 分、1 小時這種看得懂的間距。
// 在差不多的格數裡挑「最不浪費高度」的那個：最高 7.8 萬就停在 8 萬，不要拉到 10 萬讓圖矮一截
export function niceStep(span, count, { integer = false, minutes = false, lo = 0, hi = span } = {}) {
  if (!(span > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(span / Math.max(1, count)));
  const list = minutes && span <= 200000 ? MINUTE_STEPS : [0.5, 1, 2, 2.5, 5, 10, 20].map((k) => k * p).filter((s) => !integer || Number.isInteger(tidy(s)));
  let best = null;
  for (const step of list) {
    const from = Math.floor(lo / step + 1e-9), to = Math.ceil(hi / step - 1e-9), n = to - from;
    if (n < 1 || n > count + 2) continue;
    const cost = ((to - from) * step - span) / span + (n > count ? 0.1 * (n - count) : 0.06 * (count - n)) + (n === 1 ? 0.3 : 0) + (n > count + 1 ? 0.12 : 0) + (!minutes && Math.abs(step / p - 2.5) < 1e-6 ? 0.06 : 0);
    if (!best || cost < best.cost - 1e-9) best = { step, cost };
  }
  return best ? best.step : integer ? Math.max(1, Math.ceil(span / count)) : span / count;
}

/**
 * 數值軸：回傳剛好包住資料的整齊範圍與刻度。
 * zero：true 一定從 0 開始（長條、面積必須）；false 不管 0；'auto' 變化夠大才從 0 開始，體重這種小幅變化才看得出來。
 */
export function valueAxis(values, { count = 4, zero = 'auto', min, max, integer = false, minutes = false } = {}) {
  const real = values.filter(isNum);
  let lo = real.length ? Math.min(...chunkMin(real)) : 0, hi = real.length ? Math.max(...chunkMax(real)) : 1;
  const wantZero = zero === true || (zero === 'auto' && ((lo >= 0 && hi - lo > hi * 0.55) || (hi <= 0 && hi - lo > -lo * 0.55)));
  if (wantZero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  if (isNum(min)) lo = min;
  if (isNum(max)) hi = max;
  if (hi < lo) [lo, hi] = [hi, lo];
  if (hi === lo) {
    // 全部同一個值：從 0 開始的圖往上留空間，其餘上下各留一點，線才會在中間
    if (hi === 0) hi = minutes ? 60 : integer ? count : 1;
    else if (wantZero || zero === true) { if (hi > 0) lo = Math.min(lo, 0); else hi = 0; } else { const pad = Math.abs(hi) * 0.05 || 1; lo -= pad; hi += pad; }
  }
  const step = niceStep(hi - lo, count, { integer, minutes, lo, hi });
  const a = isNum(min) ? min : Math.floor(lo / step + 1e-9) * step, b = isNum(max) ? max : Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  for (let i = Math.ceil(a / step - 1e-9); i * step <= b + step * 1e-6 && ticks.length < 50; i++) ticks.push(tidy(i * step));
  return { min: a, max: b, step, ticks };
}
// 0.1 + 0.2 這種浮點尾巴會讓標籤變成 0.30000000000000004
export const tidy = (n) => (n === 0 ? 0 : Number(n.toPrecision(12)));
const chunk = (a, f) => { const out = []; for (let i = 0; i < a.length; i += 10000) out.push(f(...a.slice(i, i + 10000))); return out; };
const chunkMin = (a) => chunk(a, Math.min), chunkMax = (a) => chunk(a, Math.max);
export const extent = (a) => { const r = a.filter(isNum); return r.length ? [Math.min(...chunkMin(r)), Math.max(...chunkMax(r))] : [0, 0]; };

// 等寬分格。thick：長條最粗幾像素；剩下的留白，不把格子塞滿
export function band(n, from, to, { thick = 24, fill = 0.62 } = {}) {
  const step = n ? (to - from) / n : 0, size = Math.min(thick, Math.max(1, step * fill));
  return { step, size, at: (i) => from + step * (i + 0.5), index: (px) => (n ? clamp(Math.floor((px - from) / step), 0, n - 1) : -1) };
}

/* ---- 線與面 ---- */

// 把缺值切成一段一段；connect 時只略過缺的點
export function segments(points, connect = false) {
  const out = [];
  let run = [];
  for (const p of points) {
    if (p && isNum(p[0]) && isNum(p[1])) run.push(p);
    else if (!connect && run.length) { out.push(run); run = []; }
  }
  if (run.length) out.push(run);
  return out;
}

// 單調三次曲線的切線（Steffen 1990）：平滑但不會衝過資料點，不會畫出沒發生過的高峰
function tangents(p) {
  const n = p.length, h = [], s = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = p[i + 1][0] - p[i][0]; s[i] = h[i] ? (p[i + 1][1] - p[i][1]) / h[i] : 0; }
  for (let i = 1; i < n - 1; i++) {
    const w = h[i - 1] + h[i], avg = w ? (s[i - 1] * h[i] + s[i] * h[i - 1]) / w : 0;
    m[i] = (Math.sign(s[i - 1]) + Math.sign(s[i])) * Math.min(Math.abs(s[i - 1]), Math.abs(s[i]), 0.5 * Math.abs(avg)) || 0;
  }
  m[0] = h[0] ? (3 * s[0] - m[1]) / 2 : 0;
  m[n - 1] = h[n - 2] ? (3 * s[n - 2] - m[n - 2]) / 2 : 0;
  return m;
}

const pt = (p) => f2(p[0]) + ',' + f2(p[1]);

// 一段的路徑；start 給面積圖接著畫回來用（'L' 而不是 'M'）
export function curve(p, smooth = true, start = 'M') {
  let d = start + pt(p[0]);
  if (p.length < 3 || !smooth) { for (let i = 1; i < p.length; i++) d += 'L' + pt(p[i]); return d; }
  const m = tangents(p);
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[i + 1], k = (x1 - x0) / 3;
    d += `C${pt([x0 + k, y0 + k * m[i]])} ${pt([x1 - k, y1 - k * m[i + 1]])} ${pt([x1, y1])}`;
  }
  return d;
}
export const linePath = (points, { smooth = true, connect = false } = {}) => segments(points, connect).filter((s) => s.length > 1).map((s) => curve(s, smooth)).join('');

// 面積：上緣走一趟、下緣走回來。base 是固定的 y，或跟 points 對齊的下緣點
export function areaPath(points, base, { smooth = true, connect = false } = {}) {
  const lower = new Map(Array.isArray(base) ? points.map((p, i) => [p, base[i]]) : []);
  return segments(points, connect).filter((s) => s.length > 1).map((s) => {
    const back = Array.isArray(base) ? s.map((p) => lower.get(p)).reverse() : null;
    return curve(s, smooth) + (back ? curveBack(back, smooth) : `L${f2(s[s.length - 1][0])},${f2(base)}L${f2(s[0][0])},${f2(base)}`) + 'Z';
  }).join('');
}
// 反向走同一條曲線：切線要用正向算，兩層的邊界才會完全貼合
function curveBack(back, smooth) {
  const p = [...back].reverse(), n = p.length;
  let d = 'L' + pt(p[n - 1]);
  if (n < 3 || !smooth) { for (let i = n - 2; i >= 0; i--) d += 'L' + pt(p[i]); return d; }
  const m = tangents(p);
  for (let i = n - 1; i > 0; i--) {
    const [x0, y0] = p[i - 1], [x1, y1] = p[i], k = (x1 - x0) / 3;
    d += `C${pt([x1 - k, y1 - k * m[i]])} ${pt([x0 + k, y0 + k * m[i - 1]])} ${pt([x0, y0])}`;
  }
  return d;
}

// 點比像素多時，每一欄像素只留最高、最低、頭、尾：尖峰不會被抽掉，路徑也不會有幾萬個點
export function decimate(points, width) {
  if (points.length <= width * 2 || width < 2) return points;
  const out = [];
  let col = null, box = null;
  const flush = () => { if (box) [...new Set([box.first, box.lo, box.hi, box.last])].sort((a, b) => a - b).forEach((i) => out.push(points[i])); box = null; };
  points.forEach((p, i) => {
    if (!isNum(p[1])) { flush(); col = null; if (out.length && isNum(out[out.length - 1][1])) out.push(p); return; }
    const c = Math.floor(p[0]);
    if (c !== col) { flush(); col = c; box = { first: i, last: i, lo: i, hi: i }; return; }
    box.last = i;
    if (p[1] < points[box.lo][1]) box.lo = i;
    if (p[1] > points[box.hi][1]) box.hi = i;
  });
  flush();
  return out;
}

// 堆疊：正的往上疊、負的往下疊，兩邊各自累加。回傳 [序列][格] = [下緣, 上緣]
export function stack(series, n, percent = false) {
  const up = new Array(n).fill(0), down = new Array(n).fill(0);
  const total = percent ? up.map((_, i) => series.reduce((s, v) => s + Math.abs(isNum(v[i]) ? v[i] : 0), 0)) : null;
  return series.map((vals) => up.map((_, i) => {
    let v = isNum(vals[i]) ? vals[i] : 0;
    if (percent) v = total[i] ? v / total[i] : 0;
    const side = v < 0 ? down : up, a = side[i];
    side[i] = a + v;
    return [a, side[i]];
  }));
}

/* ---- 形狀 ---- */

// 只有資料那一端是圓角、貼著基線那端是直的；dir：up down right left
export function barPath(x, y, w, h, r, dir) {
  if (w <= 0 || h <= 0) return '';
  const k = Math.min(r, (dir === 'up' || dir === 'down' ? w : h) / 2, dir === 'up' || dir === 'down' ? h : w);
  const X = x + w, Y = y + h, q = (cx, cy, ex, ey) => `Q${f2(cx)},${f2(cy)} ${f2(ex)},${f2(ey)}`;
  if (dir === 'up') return `M${f2(x)},${f2(Y)}V${f2(y + k)}${q(x, y, x + k, y)}H${f2(X - k)}${q(X, y, X, y + k)}V${f2(Y)}Z`;
  if (dir === 'down') return `M${f2(x)},${f2(y)}V${f2(Y - k)}${q(x, Y, x + k, Y)}H${f2(X - k)}${q(X, Y, X, Y - k)}V${f2(y)}Z`;
  if (dir === 'right') return `M${f2(x)},${f2(y)}H${f2(X - k)}${q(X, y, X, y + k)}V${f2(Y - k)}${q(X, Y, X - k, Y)}H${f2(x)}Z`;
  return `M${f2(X)},${f2(y)}H${f2(x + k)}${q(x, y, x, y + k)}V${f2(Y - k)}${q(x, Y, x + k, Y)}H${f2(X)}Z`;
}

export const polar = (cx, cy, r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];

/**
 * 圓環上的一片（角度從正上方起、順時針，弧度）。gap 是兩片之間的直線間距（像素），內外圈一樣寬，不會越往外越開。
 * corner 是四個角的圓角。整圈時畫成完整圓環。
 */
export function ringSlice(cx, cy, r0, r1v, a0, a1, { gap = 0, corner = 0 } = {}) {
  const span = a1 - a0;
  if (span <= 0 || r1v <= 0) return '';
  if (span >= Math.PI * 2 - 1e-6) return ring(cx, cy, r0, r1v);
  const inset = (r) => (r > 0 ? Math.asin(Math.min(1, gap / 2 / r)) : 0);
  let o0 = a0 + inset(r1v), o1 = a1 - inset(r1v), i0 = a0 + inset(r0), i1 = a1 - inset(r0);
  if (o1 <= o0) { const mid = (a0 + a1) / 2, half = Math.min(span / 2, 0.6 / r1v); o0 = mid - half; o1 = mid + half; }
  if (i1 <= i0) i0 = i1 = (a0 + a1) / 2;
  const k = Math.min(corner, (r1v - r0) / 2, ((o1 - o0) * r1v) / 2), ki = r0 > 0 ? Math.min(corner, (r1v - r0) / 2, ((i1 - i0) * r0) / 2) : 0;
  const P = (r, a) => { const [x, y] = polar(cx, cy, r, a); return f2(x) + ',' + f2(y); };
  const big = (s) => (s > Math.PI ? 1 : 0), da = k / r1v, di = ki > 0 ? ki / r0 : 0;
  let d = `M${P(r1v - k, o0)}Q${P(r1v, o0)} ${P(r1v, o0 + da)}A${f2(r1v)},${f2(r1v)} 0 ${big(o1 - o0 - 2 * da)} 1 ${P(r1v, o1 - da)}Q${P(r1v, o1)} ${P(r1v - k, o1)}`;
  if (r0 <= 0) return d + `L${f2(cx)},${f2(cy)}Z`;
  d += `L${P(r0 + ki, i1)}Q${P(r0, i1)} ${P(r0, i1 - di)}`;
  if (i1 - i0 > 1e-6) d += `A${f2(r0)},${f2(r0)} 0 ${big(i1 - i0 - 2 * di)} 0 ${P(r0, i0 + di)}`;
  return d + `Q${P(r0, i0)} ${P(r0 + ki, i0)}Z`;
}
export function ring(cx, cy, r0, r1v) {
  const c = (r, sweep) => `M${f2(cx)},${f2(cy - r)}A${f2(r)},${f2(r)} 0 1 ${sweep} ${f2(cx)},${f2(cy + r)}A${f2(r)},${f2(r)} 0 1 ${sweep} ${f2(cx)},${f2(cy - r)}Z`;
  return c(r1v, 1) + (r0 > 0 ? c(r0, 0) : '');
}
// 開放的圓弧線（進度環、儀表用描邊畫，兩端才能是圓頭）
export function arcLine(cx, cy, r, a0, a1) {
  const span = a1 - a0;
  if (Math.abs(span) >= Math.PI * 2 - 1e-6) return ring(cx, cy, 0, r);
  const [x0, y0] = polar(cx, cy, r, a0), [x1, y1] = polar(cx, cy, r, a1);
  return `M${f2(x0)},${f2(y0)}A${f2(r)},${f2(r)} 0 ${Math.abs(span) > Math.PI ? 1 : 0} ${span > 0 ? 1 : 0} ${f2(x1)},${f2(y1)}`;
}

// 最小平方法趨勢線；點太少或 x 全部一樣就沒有趨勢可言
export function trend(points) {
  const p = points.filter((q) => isNum(q[0]) && isNum(q[1])), n = p.length;
  if (n < 3) return null;
  const mx = sum(p.map((q) => q[0])) / n, my = sum(p.map((q) => q[1])) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (const [x, y] of p) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); syy += (y - my) ** 2; }
  if (!sxx) return null;
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r2: syy ? (sxy * sxy) / (sxx * syy) : 1, n };
}
