// 手畫的小城草圖：用折線描幾個字，再走一遍真的筆，所以粗細、回放、變成心智圖都和真的寫一樣。範例與測試共用。
import { makeStroke } from './engine/strokes.mjs';
import { Trace } from './engine/pens.mjs';

const GLYPH = {
  起: [[[28, 18], [54, 14]], [[10, 34], [70, 28]], [[40, 4], [40, 33], [39, 58]], [[42, 44], [62, 41]], [[24, 42], [21, 66], [8, 88]], [[16, 70], [34, 86], [92, 90]], [[62, 36], [84, 33], [82, 56]], [[62, 56], [82, 54]], [[62, 38], [60, 72], [70, 78], [92, 74], [94, 62]]],
  司: [[[16, 12], [82, 8], [84, 50], [80, 92], [70, 84]], [[20, 32], [62, 29]], [[24, 48], [26, 78]], [[26, 50], [58, 46], [56, 70]], [[28, 74], [56, 71]]],
  山: [[[50, 10], [50, 80]], [[18, 40], [19, 82], [84, 79]], [[84, 38], [84, 86]]], 水: [[[50, 8], [50, 88], [38, 80]], [[14, 36], [40, 34], [16, 76]], [[82, 22], [56, 42]], [[54, 42], [66, 62], [90, 80]]],
  田: [[[16, 18], [17, 84]], [[16, 18], [84, 16], [83, 84]], [[50, 18], [50, 82]], [[17, 50], [83, 48]], [[17, 82], [83, 81]]], 市: [[[48, 4], [54, 14]], [[14, 24], [88, 21]], [[24, 42], [25, 76]], [[24, 42], [78, 40], [77, 74], [68, 69]], [[51, 24], [51, 94]]],
  井: [[[16, 34], [84, 30]], [[10, 64], [90, 60]], [[36, 10], [34, 60], [18, 90]], [[66, 8], [66, 92]]], 大: [[[14, 38], [86, 34]], [[50, 8], [47, 46], [14, 90]], [[50, 42], [64, 68], [90, 90]]],
  門: [[[14, 12], [14, 90]], [[14, 12], [42, 11], [42, 42]], [[15, 26], [41, 25]], [[15, 41], [42, 40]], [[58, 12], [58, 42]], [[58, 12], [88, 10], [88, 88], [78, 82]], [[59, 26], [87, 25]], [[59, 41], [87, 40]]]
};
let clock = 0;
/** 折線 → 平滑的一筆，速度和筆壓都像人寫的 */
function pull(pts, pen, steady = false) {
  const trace = new Trace({ brush: pen.b, width: pen.s, force: true, scale: 0.8 }), t0 = clock, dense = [];
  for (let i = 0; i < pts.length - 1; i++) { const [a, b, c, d] = [pts[i - 1] || pts[i], pts[i], pts[i + 1], pts[i + 2] || pts[i + 1]], n = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4)), f = (k, t) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); for (let k = 0; k < n; k++) dense.push([f(0, k / n), f(1, k / n)]); }
  dense.push(pts.at(-1)); dense.forEach(([x, y], i) => { const u = i / (dense.length - 1 || 1); trace.add(x, y, { pressure: (steady ? 0.3 : 0.34) * (0.4 + 0.8 * Math.sin(Math.PI * Math.min(1, u * 1.25 + 0.14)) ** 0.7), time: clock }); clock += 7; }); const s = makeStroke({ ...pen, t: t0, d: clock - t0 }, trace.finish()); clock += 160; return s;
}
const word = (text, x, y, k, pen) => [...text].flatMap((ch, i) => (GLYPH[ch] || []).map((line) => pull(line.map(([a, b]) => [x + i * 100 * k + a * k, y + b * k]), pen)));
const ring = (cx, cy, rx, ry, pen) => pull(Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * 6.45 - 1.9; return [cx + Math.cos(a) * rx * (1 + Math.sin(i * 2.4) * 0.018), cy + Math.sin(a) * ry * (1 + Math.cos(i * 1.7) * 0.025)]; }), pen, true);
export function townSketch(start = Date.now()) {
  clock = start; const pen = { b: 'pen', c: 'ink', s: 5 }, ball = { b: 'ball', c: 'sea', s: 3.4 }, red = { b: 'pen', c: 'strawberry', s: 4.5 }, out = [];
  out.push(makeStroke({ b: 'highlighter', c: 'cheese', s: 9, t: clock, d: 300 }, [{ x: 408, y: 420, p: 0.5 }, { x: 592, y: 416, p: 0.5 }])); clock += 500;
  out.push(...word('起司', 412, 338, 0.86, pen), ring(498, 384, 148, 92, pen)); const spots = [['山', 0.8, 190, 190, 84, 72, [370, 335], [262, 232]], ['市', 0.8, 806, 200, 86, 74, [628, 340], [730, 238]], ['水井', 0.7, 206, 640, 116, 76, [380, 436], [262, 574]], ['大門', 0.7, 800, 632, 118, 78, [612, 440], [744, 562]], ['田', 0.76, 502, 800, 82, 70, [498, 478], [501, 728]]];
  for (const [text, k, cx, cy, rx, ry, a, b] of spots) { out.push(...word(text, cx - text.length * 50 * k, cy - 48 * k, k, pen), ring(cx, cy, rx, ry, ball), pull([a, [(a[0] + b[0]) / 2 + 5, (a[1] + b[1]) / 2 - 4], b], red, true)); clock += 900; } return out;
}
