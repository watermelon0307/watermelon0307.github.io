// 路線圖：不接地圖服務，照站的順序畫一張示意圖。線的樣子就是怎麼過去的——走路是點、火車是黑白格、船是波浪。
import { svg } from '../../social/kit.mjs';
import { ICONS } from '../../social/icons.mjs';
import { colors, dice } from './art.mjs';
import { kindOf, clockOf, mins } from './common.mjs';

const f1 = (n) => n.toFixed(1);
/** 每一段都直直地離開、直直地到，站名在旁邊才不會被線壓到 */
const through = (p) => p.slice(1).map((b, i) => { const a = p[i], k = (b[1] - a[1]) * .52; return [a, [a[0], a[1] + k], [b[0], b[1] - k], b]; });
const seg = ([a, b, c, d]) => `M${f1(a[0])} ${f1(a[1])}C${f1(b[0])} ${f1(b[1])} ${f1(c[0])} ${f1(c[1])} ${f1(d[0])} ${f1(d[1])}`;
const bez = ([a, b, c, d], t) => { const u = 1 - t; return [0, 1].map((i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]); };
/** 船走的線：沿著路畫波浪 */
const wavy = (s) => { let d = ''; const n = 34; for (let i = 0; i <= n; i++) { const p = bez(s, i / n), q = bez(s, Math.min(1, i / n + .01)), a = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2, w = i && i < n ? Math.sin(i * 1.57) * 2.6 : 0; d += (i ? 'L' : 'M') + f1(p[0] + Math.cos(a) * w) + ' ' + f1(p[1] + Math.sin(a) * w); } return d; };
/** 一段路的線 */
export function way(s, by, c) {
  const d = seg(s), P = (o) => svg('path', { d, fill: 'none', 'stroke-linecap': 'butt', ...o });
  if (by === 'walk') return [P({ stroke: c.near, 'stroke-width': 3, 'stroke-dasharray': '.1 7', 'stroke-linecap': 'round' })];
  if (by === 'train') return [P({ stroke: c.near, 'stroke-width': 6 }), P({ stroke: c.cut, 'stroke-width': 3.6, 'stroke-dasharray': '8 8' })];
  if (by === 'metro') return [P({ stroke: c.pop, 'stroke-width': 5 })];
  if (by === 'bus') return [P({ stroke: c.near, 'stroke-width': 3, 'stroke-dasharray': '12 5' })];
  if (by === 'car') return [P({ stroke: c.near, 'stroke-width': 6 }), P({ stroke: c.cut, 'stroke-width': 3 })];
  if (by === 'bike') return [P({ stroke: c.near, 'stroke-width': 2.4, 'stroke-dasharray': '8 4 1 4' })];
  if (by === 'plane') return [P({ stroke: c.near, 'stroke-width': 1.6, 'stroke-dasharray': '5 5' })];
  if (by === 'boat') return [svg('path', { d: wavy(s), fill: 'none', stroke: c.near, 'stroke-width': 1.8 })];
  return [P({ stroke: c.mid, 'stroke-width': 2 })];
}
/** 示意圖。stops 照順序；w、h 是畫布大小；size 是站名的字級 */
export function route(stops, hue, { w = 320, h = 420, seed = 'r', size = 14, bg = true, most = 9 } = {}) {
  const c = colors(hue), d = dice(seed), list = stops.slice(0, most), n = list.length, top = 34, low = h - 34, turn = d() < .5 ? 1 : -1;
  const pts = list.map((_, i) => [w * (.5 + turn * (i % 2 ? .19 : -.19) * (.72 + d() * .5)), n === 1 ? h / 2 : top + (low - top) * i / (n - 1) + (i && i < n - 1 ? (d() - .5) * 14 : 0)]), legs = through(pts), land = [];
  if (bg) {   // 底下的地形：剪一條河、幾塊地，跟路線無關，只是讓它像一張地圖
    const rx = w * (.12 + d() * .2), ry = h * (.3 + d() * .4); land.push(svg('path', { d: `M-20 ${f1(ry)}C${f1(rx + 40)} ${f1(ry - 46)} ${f1(w * .5)} ${f1(ry + 58)} ${f1(w + 20)} ${f1(ry - 22)}V${f1(ry + 6)}C${f1(w * .56)} ${f1(ry + 88)} ${f1(rx + 50)} ${f1(ry - 12)} -20 ${f1(ry + 30)}Z`, fill: c.far, opacity: .5 }));
    for (let i = 0; i < 5; i++) { const x = d() * w, y = d() * h, a = 24 + d() * 46, b = 18 + d() * 34; land.push(svg('path', { d: `M${f1(x - a)} ${f1(y - b * .6)}L${f1(x - a * .1)} ${f1(y - b)}L${f1(x + a)} ${f1(y - b * .3)}L${f1(x + a * .7)} ${f1(y + b)}L${f1(x - a * .6)} ${f1(y + b * .8)}Z`, fill: i % 2 ? c.sun : c.mid, opacity: i % 2 ? .3 : .16 })); }
  }
  const label = (x, i) => { const [px, py] = pts[i], right = px < w / 2, tx = px + (right ? 19 : -19), room = Math.floor((right ? w - tx - 6 : tx - 6) / size), name = [...x.title], cut = name.length > room ? name.slice(0, Math.max(2, room - 1)).join('') + '…' : x.title, a = right ? 'start' : 'end', t = mins(x.data.at);
    return [svg('text', { x: f1(tx), y: f1(py + (t == null ? size * .36 : -1)), 'text-anchor': a, fill: c.near, 'data-no-hans': '', style: { font: '600 ' + size + 'px var(--serif)' } }, cut), t != null && svg('text', { x: f1(tx), y: f1(py + size + 1), 'text-anchor': a, fill: c.near, opacity: .72, style: { font: '400 ' + (size + .5) + 'px var(--latin)', fontVariantNumeric: 'lining-nums tabular-nums' } }, clockOf(t))]; };
  return svg('svg.trip-route', { viewBox: `0 0 ${w} ${h}`, 'data-so': '', role: 'img', 'aria-label': '路線：' + stops.map((x) => x.title).join('、') },
    bg && svg('rect', { width: w, height: h, fill: c.cut }), land, legs.map((s, i) => way(s, list[i + 1].data.go?.by, c)),
    pts.map(([x, y], i) => svg('g', { transform: `translate(${f1(x)} ${f1(y)})` }, svg('circle', { r: 12.5, fill: i === 0 || i === n - 1 ? c.near : c.cut, stroke: c.near, 'stroke-width': 1.6 }), svg('path', { d: ICONS[kindOf(list[i].data.kind)[2]], transform: 'translate(-7.2 -7.2) scale(.6)', fill: 'none', stroke: i === 0 || i === n - 1 ? c.cut : c.near, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))),
    list.map(label), stops.length > most && svg('text', { x: w / 2, y: h - 8, 'text-anchor': 'middle', fill: c.near, style: { font: '400 12px var(--serif)' } }, '還有 ' + (stops.length - most) + ' 站'));
}
