// 興趣的圖：把每一項的數值畫成一張星圖（一顆星一項，亮度與距離＝數值），不是一般的雷達圖。興趣星圖、自由排版共用。
//   starChart(list, { r:104, seed }) → <svg>（中心在正中央，邊長 2r+24）；list = [{ t, v 0–100 }]，3–8 項
//   place(i, n, r) → [x, y]          第 i 項在半徑 r 的位置（從正上方順時針）
import { svg } from '../social/kit.mjs';
import { digits } from './theme-kit.mjs';
export const place = (i, n, r) => { const a = i / n * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; };
const f = (x) => Math.round(x * 100) / 100, val = (x) => Math.max(0, Math.min(100, +x?.v || 0));
const poly = (l) => 'M' + l.map((p) => p.map(f).join(' ')).join('L') + 'Z';
/** 四角星 */
const star = (x, y, s) => `M${f(x)} ${f(y - s)}Q${f(x)} ${f(y)} ${f(x + s)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y + s)}Q${f(x)} ${f(y)} ${f(x - s)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y - s)}Z`;
export function starChart(list, { r = 104, seed = '', hole = 0, sel = 'svg.rd-chart' } = {}) {
  const l = (list || []).slice(0, 8), n = l.length, b = r + 12, at = (v) => hole + (r - hole) * (.14 + v / 100 * .86), pts = n >= 3 ? l.map((x, i) => place(i, n, at(val(x)))) : [], ticks = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = i % 6 ? 3 : 7; ticks.push(`M${f(c * (r + 4))} ${f(s * (r + 4))}L${f(c * (r + 4 + k))} ${f(s * (r + 4 + k))}`); }
  const dust = digits(seed, 90), specks = []; for (let i = 0; i < 26; i++) { const a = +dust.slice(i * 3, i * 3 + 3) / 1000 * Math.PI * 2, d = Math.sqrt((+dust.slice(i + 30, i + 33) || 1) / 1000) * r; specks.push(svg('circle', { key: 'd' + i, cx: f(Math.cos(a) * d), cy: f(Math.sin(a) * d), r: i % 5 ? .7 : 1.2 })); }
  return svg(sel, { viewBox: `${-b} ${-b} ${b * 2} ${b * 2}`, 'data-so': '', role: n ? 'img' : null, 'aria-label': n ? l.map((x) => x.t + ' ' + Math.round(val(x))).join('、') : null, 'aria-hidden': n ? null : 'true' },
    svg('g.ring', [.25, .5, .75].map((k) => svg('circle', { key: k, r: f(hole + (r - hole) * k) })), svg('circle.out', { r })), svg('path.tick', { d: ticks.join('') }), svg('g.dust', specks),
    pts.length > 0 && [svg('path.axis', { key: 'ax', d: pts.map((_, i) => { const [x, y] = place(i, n, r), [u, w] = place(i, n, hole); return `M${f(u)} ${f(w)}L${f(x)} ${f(y)}`; }).join('') }), svg('path.area', { key: 'ar', d: poly(pts) }), ...pts.map(([x, y], i) => svg('path.star', { key: 's' + i, d: star(x, y, 4.5 + val(l[i]) / 100 * 6) }))]);
}
