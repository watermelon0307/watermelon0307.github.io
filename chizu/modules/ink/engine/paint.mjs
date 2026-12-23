// 把筆畫畫到 canvas：顏色跟著主題、鉛筆的紙紋、螢光筆墊在字下面、回放時還沒寫到的字變淡。
import { Theme } from '../../../canvas/theme.mjs';
import { overlaps } from '../../../canvas/geom.mjs';
import { brushOf, widthOf, colorVar } from './pens.mjs';
import { isText, pathOf, corePathOf, forceOf, leanOf, pointsOf, boxOf, textLines, outlineOf, coreOf, centerline, LEAD } from './strokes.mjs';
import { paintPaper, rowsOf } from './paper.mjs';

/** 一種紙色的顏色表：el 在畫面上，所以日夜、主題的變數都會算成當下的顏色 */
export class Look {
  constructor(el) { this.theme = new Theme(el); this.refresh(); }
  refresh() {
    this.theme.refresh(); this.grains = new Map();
    this.line = this.theme.color('var(--line-2)'); this.lineStrong = this.theme.color('var(--line)'); this.words = this.theme.color('var(--ink-3)'); this.paper = this.theme.color('var(--surface)'); this.font = this.theme.font('--f-ui');
  }
  color(b, c) { return this.theme.color(colorVar(b, c)); }
  // 鉛筆的顆粒：一小塊雜訊鋪滿，跟著紙走，所以兩筆疊在一起紋路對得上
  grain(ctx, color) {
    let g = this.grains.get(color);
    if (!g) { g = ctx.createPattern(tooth(color), 'repeat'); if (typeof DOMMatrix !== 'undefined') g.setTransform?.(new DOMMatrix().scale(0.72)); this.grains.set(color, g); }
    return g;
  }
}
const SIDE = 192; let noise = null;
function toothAlpha() {
  if (noise) return noise;
  // 固定的亂數：同一張圖每次打開紋路都一樣
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const soft = (n) => { const g = Array.from({ length: n * n }, rnd), at = (x, y) => g[((y % n) * n) + (x % n)]; return (x, y) => { const u = (x / SIDE) * n, v = (y / SIDE) * n, i = u | 0, j = v | 0, a = u - i, b = v - j; return at(i, j) * (1 - a) * (1 - b) + at(i + 1, j) * a * (1 - b) + at(i, j + 1) * (1 - a) * b + at(i + 1, j + 1) * a * b; }; };
  const fine = soft(96), mid = soft(40); noise = new Uint8ClampedArray(SIDE * SIDE);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const v = rnd() * 0.3 + fine(x, y) * 0.45 + mid(x, y) * 0.25; noise[y * SIDE + x] = 255 * Math.min(1, Math.max(0.05, (v - 0.33) * 3.4)); }
  return noise;
}
function tooth(color) {
  const c = document.createElement('canvas'); c.width = c.height = SIDE; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, SIDE, SIDE);
  const img = g.getImageData(0, 0, SIDE, SIDE), a = toothAlpha(); for (let i = 0; i < a.length; i++) img.data[i * 4 + 3] = a[i]; g.putImageData(img, 0, 0); return c;
}

const paths = new WeakMap(), cores = new WeakMap();
const kept = (map, s, make) => { let p = map.get(s); if (!p) map.set(s, p = new Path2D(make(s))); return p; };

/** 畫一筆。ctx 的座標要先換成紙的單位；k 是一單位幾個裝置像素（很小的時候改畫細線，快很多） */
export function drawStroke(ctx, s, look, { alpha = 1, k = 1 } = {}) {
  if (isText(s)) return drawText(ctx, s, look, alpha);
  const br = brushOf(s.b), color = look.color(s.b, s.c), w = widthOf(s);
  if (br.flat) return line(ctx, kept(paths, s, pathOf), color, w, br.alpha * alpha);
  if (w * k < 1.5) return thin(ctx, s, color, Math.max(0.7 / k, w * 0.62), br.alpha * alpha);
  if (br.grain) return lead(ctx, kept(paths, s, pathOf), kept(cores, s, corePathOf), look, color, forceOf(s), leanOf(s), alpha);
  ctx.globalAlpha = br.alpha * alpha; ctx.fillStyle = color; ctx.fill(kept(paths, s, pathOf));
}
function line(ctx, path, color, width, alpha) { ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.stroke(path); }
function thin(ctx, s, color, width, alpha) {
  const pts = pointsOf(s); if (!pts.length) return;
  ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) ctx.lineTo(pts[0].x + 0.1, pts[0].y); else for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}
// 鉛筆：先鋪顆粒，壓得重的中間再補實；躺著塗的時候淡而寬
function lead(ctx, path, core, look, color, force, lean, alpha) {
  ctx.globalAlpha = alpha * Math.min(1, 0.62 + force * 0.5) * (1 - lean * 0.42); ctx.fillStyle = look.grain(ctx, color); ctx.fill(path);
  ctx.globalAlpha = alpha * Math.min(0.62, Math.max(0.1, force * 0.72)) * (1 - lean * 0.85); ctx.fillStyle = color; ctx.fill(core);
}
function drawText(ctx, s, look, alpha) {
  ctx.globalAlpha = alpha; ctx.fillStyle = look.color('pen', s.c); ctx.font = `${s.s}px ${look.font}`; ctx.textBaseline = 'alphabetic';
  textLines(s, look.font).forEach((t, i) => ctx.fillText(t, s.x, s.y + s.s * (1.08 + i * LEAD)));
}

/** 正在寫的那一筆：前面寫好的部分凍起來，每一格只重算筆尖附近，寫再長都不會變慢 */
export class Live {
  constructor(pen, look) { this.pen = pen; this.look = look; this.width = widthOf(pen); this.frozen = null; this.cut = 0; }
  // 回傳這一格要重畫的範圍（紙的單位）
  draw(ctx, pts, tail = 90) {
    const { b, c } = this.pen, br = brushOf(b), color = this.look.color(b, c);
    if (br.flat) return line(ctx, new Path2D(centerline(pts, this.width)), color, this.width, 1);
    if (pts.length - this.cut > tail * 2) { const to = pts.length - tail; this.freeze(pts.slice(Math.max(0, this.cut - 1), to + 1)); this.cut = to; }
    const rest = pts.slice(Math.max(0, this.cut - 1)), whole = this.frozen ? new Path2D(this.frozen.path) : new Path2D(); whole.addPath(new Path2D(outlineOf(rest, b, this.width)));
    if (!br.grain) { ctx.globalAlpha = br.alpha; ctx.fillStyle = color; ctx.fill(whole); return; }
    const core = this.frozen ? new Path2D(this.frozen.core) : new Path2D(); core.addPath(new Path2D(coreOf(rest, b, this.width)));
    const n = pts.length || 1; lead(ctx, whole, core, this.look, color, pts.reduce((m, q) => m + q.p, 0) / n, pts.reduce((m, q) => m + (q.k || 0), 0) / n, 1);
  }
  freeze(pts) {
    const { b } = this.pen; this.frozen ||= { path: new Path2D(), core: new Path2D() };
    this.frozen.path.addPath(new Path2D(outlineOf(pts, b, this.width))); if (brushOf(b).grain) this.frozen.core.addPath(new Path2D(coreOf(pts, b, this.width)));
  }
}

/** 要畫哪些、照什麼順序：螢光筆永遠墊在下面 */
export function orderOf(strokes, region, skip) {
  const under = [], over = [];
  for (const s of strokes) { if (skip?.has(s) || (!isText(s) && !pointsOf(s).length) || (region && !overlaps(boxOf(s), region))) continue; (s.b === 'highlighter' ? under : over).push(s); }
  return under.concat(over);
}
/** 回放時的濃淡：還沒寫到的變淡或看不見 */
export const shadeOf = (s, clock) => (clock && s.t && s.t + (s.d || 0) > clock.at ? clock.dim : 1);

/** 一次畫完一整頁（縮圖、匯出用）。bg 是已經畫好的底圖 */
export function paintPage(ctx, page, { width, look, fill = true, paper = true, bg = null, clock = null }) {
  const k = width / 1000, rows = rowsOf(page), h = Math.round(rows * k);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  if (fill) { ctx.fillStyle = look.paper; ctx.fillRect(0, 0, width, h); }
  if (bg) ctx.drawImage(bg, 0, 0, width, h); else if (paper) paintPaper(ctx, page.paper, rows, { k, look, thick: Math.max(1, Math.round(k * 0.9)) });
  if (page.bg?.kind === 'pdf') ctx.globalCompositeOperation = 'multiply';
  ctx.setTransform(k, 0, 0, k, 0, 0);
  for (const s of orderOf(page.strokes || [])) drawStroke(ctx, s, look, { k, alpha: shadeOf(s, clock) });
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
}
