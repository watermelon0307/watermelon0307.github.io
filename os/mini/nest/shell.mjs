// 房間本身：時間與光、窗外的風景、地板、牆面、斷面。房間是切開來的模型：後面兩面牆留著，前面打開。
import { iso, poly, shade, lighter, darker, mix, dice, Geo, newId } from './iso.mjs';
import { line, pane, dot } from './goods.mjs';
const PI = Math.PI, f = (n) => n.toFixed(2);

// ---------- 一天的光 ----------
// 每個時間點：環境光、天光、太陽、太陽往哪邊照、燈有多顯眼、天空上下的顏色、遠中近景、窗光的顏色與濃度
const DAY = [
  [0, [.105, .12, .19], [.05, .06, .1], [.05, .065, .11], [.55, -.25, -.8], 1, '#101A30', '#2A3A58', '#22314C', '#1A263D', '#121B2D', '#8FB0E0', .1],
  [4.4, [.11, .125, .2], [.05, .06, .1], [.05, .065, .11], [.6, -.25, -.7], 1, '#16233F', '#33466A', '#263653', '#1C2942', '#141E32', '#8FB0E0', .1],
  [5.8, [.29, .29, .37], [.1, .1, .14], [.24, .15, .11], [.88, -.3, -.4], .55, '#6C80A6', '#EDBC9F', '#8E8AA2', '#66697F', '#454D60', '#F6BE98', .3],
  [7.6, [.42, .43, .47], [.14, .15, .16], [.58, .5, .38], [.8, -.34, -.56], .16, '#9CC1DE', '#F5EAD6', '#A9BDC6', '#8BA49C', '#6B8A75', '#FFE3B4', .55],
  [12, [.45, .455, .485], [.15, .16, .17], [.58, .55, .48], [.48, -.2, -.86], .08, '#7DB0DA', '#DDECF3', '#9DB9C4', '#7FA08F', '#5F8266', '#FFF2D2', .5],
  [15.8, [.44, .44, .455], [.14, .14, .15], [.62, .53, .4], [.68, -.3, -.67], .1, '#86B2D6', '#F0E9D8', '#A3B7BC', '#86A08A', '#66825F', '#FFE2AE', .56],
  [17.6, [.35, .31, .35], [.12, .1, .12], [.66, .39, .21], [.9, -.3, -.36], .45, '#7487AE', '#F2AE7E', '#A98A8C', '#7C6B73', '#54505B', '#FFB57A', .5],
  [18.9, [.18, .2, .3], [.08, .09, .14], [.07, .075, .12], [.7, -.3, -.6], .9, '#2A3E66', '#9189AB', '#4D557A', '#363F5F', '#252D46', '#9FB2E0', .1],
  [20.4, [.105, .12, .19], [.05, .06, .1], [.05, .065, .11], [.55, -.25, -.8], 1, '#101A30', '#2A3A58', '#22314C', '#1A263D', '#121B2D', '#8FB0E0', .1],
  [24, [.105, .12, .19], [.05, .06, .1], [.05, .065, .11], [.55, -.25, -.8], 1, '#101A30', '#2A3A58', '#22314C', '#1A263D', '#121B2D', '#8FB0E0', .1]
];
const lerp = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : typeof a === 'string' ? mix(a, b, t) : a.map((x, i) => x + (b[i] - x) * t));
/** 幾點（0–24）→ 光 */
export function light(h) {
  let i = 0; while (i < DAY.length - 2 && DAY[i + 1][0] <= h) i++; const a = DAY[i], b = DAY[i + 1], t = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0]))), v = a.map((x, k) => lerp(x, b[k], t)), l = Math.hypot(...v[4]);
  return { h, amb: v[1], sky: v[2], sun: v[3], to: v[4].map((x) => x / l), glow: v[5], top: v[6], low: v[7], far: v[8], mid: v[9], near: v[10], patch: v[11], beam: v[12], night: h < 5.4 || h > 18.6 };
}
export const HOURS = [['auto', '跟著時間'], ['7.6', '早晨'], ['12.5', '白天'], ['17.5', '黃昏'], ['21.5', '夜裡']];
export const partOf = (h) => (h < 5 ? '深夜' : h < 7 ? '清晨' : h < 11 ? '早上' : h < 13 ? '中午' : h < 17 ? '下午' : h < 19 ? '傍晚' : h < 23 ? '晚上' : '深夜');

// ---------- 窗外 ----------
export const VIEWS = { city: '城市', sea: '海', garden: '花園', hill: '山', forest: '樹林', snow: '雪地' };
/** 畫在一塊 w×h 的平面上，horizon 以上是天空；x0 讓相鄰的窗接得起來 */
export function outside(kind, L, w, h, x0 = 0) {
  const id = newId(), q = dice(17 + Math.round(x0)), out = [['linearGradient', { id, x1: 0, x2: 0, y1: 0, y2: 1 }, [['stop', { offset: 0, 'stop-color': L.top }], ['stop', { offset: .78, 'stop-color': L.low }]]], pane(0, 0, w, h, `url(#${id})`)], day = L.beam > .3, X = (x) => x - x0;
  const hills = (y, amp, n, c, s) => ['path', { d: 'M0 ' + f(h) + 'L' + [...Array(n + 1)].map((_, i) => { const x = w * i / n; return f(x) + ' ' + f(h * y - amp * (Math.sin((x + x0) * .23 + s) + .6 * Math.sin((x + x0) * .51 + s * 2)) * .5); }).join('L') + 'L' + f(w) + ' ' + f(h) + 'Z', fill: c }];
  if (L.night) for (let i = 0; i < w * h * .05; i++) out.push(dot(q() * w, q() * h * .5, .06 + q() * .07, '#DCE6F7', .4 + q() * .5));
  if (day && kind !== 'forest') for (let i = 0; i < 2; i++) { const x = w * (.2 + q() * .6), y = h * (.12 + q() * .2); out.push(['path', { d: `M${f(x)} ${f(y)}h${f(3 + q() * 2)}a.7.7 0 0 0-.8-1.1a1.1 1.1 0 0 0-2-.3a.8.8 0 0 0-1.4.6a.6.6 0 0 0 .2.8z`, fill: '#FFFFFF', opacity: .6 }]); }
  if (kind === 'city') { const g = (c, t) => mix(c, L.night ? '#1C2740' : '#9AA6B4', t); for (const [y, c, n] of [[.42, g(L.far, .35), 9], [.56, g(L.mid, .62), 7], [.7, g(L.near, .66), 5]]) for (let i = -1; i <= n; i++) { const bw = w / n * (.7 + q() * .5), x = i * w / n + q() * .8, bh = h * (1 - y) * (.8 + q() * .6), t = h - bh; out.push(pane(x, t, bw, bh, c)); if (y > .5) for (let r = 0; r < bh / 1.1 - .6; r++) for (let k = 0; k < bw / .8 - .8; k++) if (q() > (L.night ? .5 : .62)) out.push(pane(x + .3 + k * .8, t + .4 + r * 1.1, .36, .5, L.night ? '#F6CF8A' : lighter(c, .3), { o: L.night ? .85 : .6 })); } } else if (kind === 'sea') { const y = h * .52; out.push(pane(0, y, w, h - y, day ? mix(L.top, '#2F6F86', .55) : darker(L.low, .5)), pane(0, y, w, h * .05, lighter(L.low, .3), { o: .5 })); for (let i = 0; i < 18; i++) { const yy = y + h * .05 + (h - y) * q() * .95, l = .6 + (yy - y) / h * 5; out.push(line(q() * w, yy, q() * w * .1 + q() * w + l, yy, '#FFFFFF', .1, .22)); } out.push(['path', { d: `M${f(X(9) % w + (X(9) < 0 ? w : 0))} ${f(y + .1)}l.9-2.3v2.3zm1.1 0v-1.7l.9 1.7z`, fill: day ? '#F7F2E6' : L.mid }], hills(1.02, 1.6, 12, day ? '#DCC9A0' : L.near, 2)); } else if (kind === 'garden') { out.push(hills(.6, 2, 18, L.far, 1), hills(.72, 1.6, 18, L.mid, 4)); for (let i = 0; i < 9; i++) { const x = q() * w, r = 1 + q() * 1.4, y = h * (.62 + q() * .16); out.push(pane(x - .14, y, .28, h, darker(L.near, .3)), dot(x, y, r, i % 2 ? L.near : mix(L.near, L.mid, .5)), dot(x - r * .3, y - r * .3, r * .6, L.night ? mix(L.near, L.mid, .8) : lighter(i % 2 ? L.near : L.mid, .1))); } out.push(hills(.88, 1, 16, L.near, 2)); for (let i = 0; i < w * 1.1; i++) out.push(dot(q() * w, h * (.86 + q() * .14), .16, L.night ? L.mid : ['#E8A79B', '#F0E6D2', '#E2B352'][i % 3])); } else if (kind === 'hill') out.push(['path', { d: `M0 ${f(h * .62)}L${f(w * .2)} ${f(h * .34)}L${f(w * .34)} ${f(h * .5)}L${f(w * .58)} ${f(h * .22)}L${f(w * .8)} ${f(h * .5)}L${f(w)} ${f(h * .4)}V${f(h)}H0Z`, fill: L.far }], ['path', { d: `M${f(w * .58)} ${f(h * .22)}l${f(w * .07)} ${f(h * .1)}l-${f(w * .04)} -.4l-${f(w * .03)} ${f(h * .06)}l-${f(w * .05)} -${f(h * .05)}l-${f(w * .02)} .3z`, fill: '#FFFFFF', opacity: day ? .85 : .25 }], hills(.66, 2.4, 16, L.mid, 3), hills(.84, 1.8, 16, L.near, 6)); else if (kind === 'forest' || kind === 'snow') { const snow = kind === 'snow'; if (snow) out.push(hills(.7, 1.4, 14, day ? '#EAF0F3' : lighter(L.far, .1), 2)); for (const [n, c, s, y] of [[12, L.far, .7, .74], [9, L.mid, 1, .86], [6, L.near, 1.35, 1]]) for (let i = 0; i <= n; i++) { const x = i * w / n + (q() - .5) * 1.4, t = h * y - 8 * s * (.8 + q() * .4); for (let k = 0; k < 3; k++) { const yy = t + k * 2.1 * s, r = (1.1 + k * .55) * s; out.push(['path', { d: `M${f(x)} ${f(yy)}L${f(x + r)} ${f(yy + 2.9 * s)}H${f(x - r)}Z`, fill: k % 2 ? lighter(c, .04) : c }], snow && ['path', { d: `M${f(x)} ${f(yy)}l${f(r * .5)} ${f(1.45 * s)}l-${f(r * .3)} -.2l-${f(r * .2)} .4l-${f(r * .3)} -.4l-${f(r * .3)} .2z`, fill: day ? '#FFFFFF' : lighter(L.mid, .25), opacity: .8 }]); } out.push(pane(x - .16 * s, t + 7 * s, .32 * s, h, darker(c, .3))); } out.push(pane(0, h * .93, w, h, snow ? (day ? '#F4F7F8' : lighter(L.mid, .12)) : L.near)); }
  return out;
}

// ---------- 地板 ----------
const jit = (c, q, a = .16) => { const t = (q() - .5) * a; return t > 0 ? lighter(c, t) : darker(c, -t); };
export const FLOORS = {
  plank: ['長木板', 'wood', 1, (w, d, k, c) => { const q = dice(3), o = [pane(0, 0, w, d, k(c))]; for (let y = 0; y < d; y += 2) for (let x = -q() * 9; x < w;) { const l = 8 + q() * 7, a = Math.max(0, x), b = Math.min(w, x + l); if (b > a) o.push(pane(a, y, b - a, 2, k(jit(c, q))), line(a + q() * 2, y + .6 + q() * .8, Math.min(b, a + 3 + q() * 5), y + .6 + q() * .8, k(darker(c, .2)), .07, .35)); if (b < w) o.push(line(b, y, b, y + 2, k(darker(c, .4)), .09, .7)); x += l; } for (let y = 2; y < d; y += 2) o.push(line(0, y, w, y, k(darker(c, .4)), .09, .7)); return o; }],
  herring: ['人字拼', 'wood', 1, (w, d, k, c) => { const q = dice(5), o = [pane(0, 0, w, d, k(darker(c, .3)))], L = 4.8, T = 1.2, s = Math.SQRT1_2; for (let i = -4; i < (w + d) / (T / s) + 4; i++) for (let j = -2; j < w / (L * s) + 2; j++) { const x = j * L * s, y = i * T / s + (j % 2 ? L * s : 0) - w * .4; const up = j % 2; const ax = x, ay = up ? y : y, dx = L * s, dy = (up ? -1 : 1) * L * s, nx = 0, ny = T / s - .1; const ps = [[ax, ay], [ax + dx, ay + dy], [ax + dx + nx, ay + dy + ny], [ax + nx, ay + ny]]; if (Math.max(...ps.map((p) => p[1])) < 0 || Math.min(...ps.map((p) => p[1])) > d || ax > w) continue; o.push(['path', { d: 'M' + ps.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z', fill: k(jit(up ? c : lighter(c, .08), q, .13)) }]); } return o; }],
  parquet: ['方塊拼木', 'wood', 2, (w, d, k, c) => { const q = dice(7), o = [pane(0, 0, w, d, k(darker(c, .24)))]; for (let y = 0, r = 0; y < d; y += 5, r++) for (let x = 0, n = 0; x < w; x += 5, n++) for (let i = 0; i < 4; i++) { const a = (r + n) % 2, X = x + (a ? i * 1.25 : 0), Y = y + (a ? 0 : i * 1.25), W = a ? 1.19 : 4.94, H = a ? 4.94 : 1.19; if (X < w && Y < d) o.push(pane(X, Y, Math.min(W, w - X), Math.min(H, d - Y), k(jit(a ? c : lighter(c, .1), q, .1)))); } return o; }],
  deck: ['刷白木板', 'wood', 5, (w, d, k, c) => { const q = dice(9), o = [pane(0, 0, w, d, k(c))]; for (let x = 0; x < w; x += 2.6) { o.push(pane(x, 0, Math.min(2.52, w - x), d, k(jit(c, q, .12))), line(x + 2.56, 0, x + 2.56, d, k(darker(c, .4)), .1, .8)); for (let i = 0; i < 4; i++) { const y = q() * d; o.push(line(x + .5 + q() * 1.4, y, x + .5 + q() * 1.4, y + 2 + q() * 3, k(darker(c, .18)), .06, .5)); } } return o; }],
  tile: ['棋盤磁磚', 'clay', 9, (w, d, k, c) => { const o = [pane(0, 0, w, d, k('#EFE9DD'))]; for (let y = 0, r = 0; y < d; y += 4, r++) for (let x = 0, n = 0; x < w; x += 4, n++) if ((r + n) % 2) o.push(pane(x, y, Math.min(4, w - x), Math.min(4, d - y), k(c))); for (let i = 4; i < Math.max(w, d); i += 4) o.push(i < w && line(i, 0, i, d, k(darker('#EFE9DD', .2)), .07, .7), i < d && line(0, i, w, i, k(darker('#EFE9DD', .2)), .07, .7)); return o; }],
  terrazzo: ['水磨石', 'clay', 0, (w, d, k, c) => { const q = dice(13), o = [pane(0, 0, w, d, k(c))], cs = ['#C07B59', '#5C7B86', '#D5A64F', '#7D8A63', '#A9ABAE', '#DDB0A5', '#54565E']; for (let i = 0; i < w * d * .26; i++) { const x = q() * w, y = q() * d, r = .16 + q() * .42, n = 5; o.push(['path', { d: 'M' + [...Array(n)].map((_, j) => { const t = j / n * 2 * PI + q(); return f(Math.min(w, Math.max(0, x + r * Math.cos(t)))) + ' ' + f(Math.min(d, Math.max(0, y + r * Math.sin(t)))); }).join('L') + 'Z', fill: k(cs[(q() * 7) | 0]), opacity: .72 }]); } for (let i = 10; i < Math.max(w, d); i += 10) o.push(i < w && line(i, 0, i, d, k('#C99F58'), .1, .7), i < d && line(0, i, w, i, k('#C99F58'), .1, .7)); return o; }],
  hex: ['六角磚', 'clay', 3, (w, d, k, c) => { const q = dice(15), o = [pane(0, 0, w, d, k(lighter(c, .5)))], R = 1.7, H = R * Math.sqrt(3); for (let j = -1, r = 0; j < d / (R * 1.5) + 1; j++, r++) for (let i = -1; i < w / H + 1; i++) { const x = i * H + (r % 2 ? H / 2 : 0), y = j * R * 1.5; const ps = [...Array(6)].map((_, n) => { const t = PI / 6 + n * PI / 3; return [Math.min(w, Math.max(0, x + (R - .09) * Math.cos(t))), Math.min(d, Math.max(0, y + (R - .09) * Math.sin(t)))]; }); o.push(['path', { d: 'M' + ps.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z', fill: k(jit((i + 2 * r) % 5 === 0 ? darker(c, .2) : c, q, .14)) }]); } return o; }],
  stone: ['石板', 'clay', 1, (w, d, k, c) => { const q = dice(21), o = [pane(0, 0, w, d, k(darker(c, .22)))]; for (let y = 0; y < d;) { const h = Math.min(d - y, 4 + q() * 3); for (let x = 0; x < w;) { const l = Math.min(w - x, 5 + q() * 6), e = () => .1 + q() * .22; o.push(['path', { d: `M${f(x + e())} ${f(y + e())}L${f(x + l - e())} ${f(y + e())}L${f(x + l - e())} ${f(y + h - e())}L${f(x + e())} ${f(y + h - e())}Z`, fill: k(jit(c, q, .2)), stroke: k(jit(c, q, .2)), 'stroke-width': .16, 'stroke-linejoin': 'round' }]); x += l; } y += h; } return o; }],
  tatami: ['榻榻米', 'cloth', 11, (w, d, k, c) => { const o = [pane(0, 0, w, d, k('#BDB88F'))], M = 9.5; const mat = (x, y, a) => { const W = Math.min(a ? M * 2 : M, w - x), H = Math.min(a ? M : M * 2, d - y); if (W <= .4 || H <= .4) return; for (let i = .5; i < (a ? W : H); i += .55) o.push(a ? line(x + i, y + .3, x + i, y + H - .3, k('#9E986C'), .06, .5) : line(x + .3, y + i, x + W - .3, y + i, k('#9E986C'), .06, .5)); if (a) o.push(pane(x, y, W, .34, k(c)), pane(x, y + H - .34, W, .34, k(c))); else o.push(pane(x, y, .34, H, k(c)), pane(x + W - .34, y, .34, H, k(c))); }; for (let j = 0; j * M < d; j++) for (let i = 0; i * M < w; i++) { const s = (i + j) % 4; if (s === 0) mat(i * M, j * M, 1); if (s === 2) mat(i * M, j * M, 0); } return o; }],
  concrete: ['水泥', 'clay', 1, (w, d, k, c) => { const q = dice(23), o = [pane(0, 0, w, d, k(mix(c, '#9C9FA3', .55)))], g = mix(c, '#9C9FA3', .55); for (let i = 0; i < 26; i++) o.push(['ellipse', { cx: f(q() * w), cy: f(q() * d), rx: f(1 + q() * 4), ry: f(.6 + q() * 2), fill: k(q() > .5 ? lighter(g, .2) : darker(g, .12)), opacity: .18 }]); for (const t of [1 / 3, 2 / 3]) o.push(line(w * t, 0, w * t, d, k(darker(g, .3)), .1, .6), line(0, d * t, w, d * t, k(darker(g, .3)), .1, .6)); return ['svg', { width: w, height: d, viewBox: `0 0 ${w} ${d}` }, o]; }],
  carpet: ['滿鋪地毯', 'cloth', 1, (w, d, k, c) => { const q = dice(25), o = [pane(0, 0, w, d, k(c))]; for (let i = 0; i < w * d * .3; i++) { const x = q() * (w - .6), y = q() * (d - .2); o.push(line(x, y, x + .3, y + .1, k(q() > .5 ? lighter(c, .3) : darker(c, .16)), .09, .6)); } return o; }],
  brickf: ['紅磚', 'clay', 2, (w, d, k, c) => { const q = dice(27), o = [pane(0, 0, w, d, k('#D9CDBB'))]; for (let y = 0, r = 0; y < d; y += 1.5, r++) for (let x = r % 2 ? -1.6 : 0; x < w; x += 3.2) { const a = Math.max(0, x), b = Math.min(w, x + 3.06); if (b > a) o.push(pane(a, y, b - a, Math.min(1.36, d - y), k(jit(c, q, .3)))); } return o; }]
};
// ---------- 牆面 ----------
export const WALLS = {
  paint: ['素牆', (w, h, k, c) => [pane(0, 0, w, h, k(c))]],
  half: ['雙色牆', (w, h, k, c) => [pane(0, 0, w, h, k('#F3EEE4')), pane(0, h - 10.4, w, 10.4, k(c)), pane(0, h - 10.7, w, .3, k(lighter(c, .3)))]],
  board: ['護牆板', (w, h, k, c) => { const o = [pane(0, 0, w, h, k(lighter(c, .5))), pane(0, h - 11, w, 11, k(c)), pane(0, h - 11.5, w, .55, k(lighter(c, .24))), pane(0, h - 10.96, w, .2, k(darker(c, .3)), { o: .5 })]; for (let x = 1.6; x < w; x += 1.6) o.push(line(x, h - 10.8, x, h, k(darker(c, .24)), .1, .7)); return o; }],
  panel: ['線板牆', (w, h, k, c) => { const o = [pane(0, 0, w, h, k(c))], n = Math.max(2, Math.round(w / 9.5)), g = 1.2, pw = (w - g * (n + 1)) / n; for (let i = 0; i < n; i++) { const x = g + i * (pw + g); for (const [y, hh] of [[1.6, h - 13.2], [h - 10.4, 7.8]]) o.push(pane(x, y, pw, hh, 'none', { s: k(darker(c, .3)), sw: .14 }), pane(x + .24, y + .24, pw - .48, hh - .48, 'none', { s: k(lighter(c, .42)), sw: .12 })); } o.push(pane(0, h - 11.3, w, .34, k(lighter(c, .3))), line(0, h - 10.94, w, h - 10.94, k(darker(c, .3)), .1, .6)); return o; }],
  stripe: ['直紋壁紙', (w, h, k, c) => { const o = [pane(0, 0, w, h, k(c))]; for (let x = .8; x < w; x += 2.6) o.push(pane(x, 0, Math.min(1.1, w - x), h, k(lighter(c, .34)))); return o; }],
  sprig: ['小碎花壁紙', (w, h, k, c) => { const o = [pane(0, 0, w, h, k(c))], s = k(darker(c, .4)), l = k(lighter(c, .6)); for (let y = 1.6, r = 0; y < h; y += 2.7, r++) for (let x = r % 2 ? 2.9 : 1.2; x < w - .5; x += 3.4) o.push(['path', { d: `M${f(x)} ${f(y + .9)}q.1-.6 0-1.1M${f(x)} ${f(y + .4)}q.4 0 .5-.4M${f(x)} ${f(y + .5)}q-.4 0-.5-.4`, fill: 'none', stroke: s, 'stroke-width': .1, opacity: .6 }], dot(x, y - .3, .28, l, .9), dot(x, y - .3, .09, k('#C99F58'))); return o; }],
  tile: ['白磁磚', (w, h, k, c) => { const o = [pane(0, 0, w, h, k(c)), pane(0, h - 15, w, 15, k('#F2EEE6'))], s = k('#CFC9BD'); for (let y = 0; y <= 15; y += 1.5) o.push(line(0, h - y, w, h - y, s, .08, .8)); for (let y = 0, r = 0; y < 15; y += 1.5, r++) for (let x = r % 2 ? 1.5 : 0; x < w; x += 3) o.push(line(x, h - y, x, h - y - 1.5, s, .08, .8)); o.push(pane(0, h - 15.3, w, .36, k(darker(c, .2)))); return o; }],
  brick: ['磚牆', (w, h, k, c) => { const q = dice(31), o = [pane(0, 0, w, h, k(lighter(c, .42)))]; for (let y = .1, r = 0; y < h; y += 1.3, r++) for (let x = r % 2 ? -1.5 : 0; x < w; x += 3) { const a = Math.max(0, x), b = Math.min(w, x + 2.84); if (b > a) o.push(pane(a, y, b - a, Math.min(1.15, h - y), k(jit(c, q, .26)))); } return o; }],
  log: ['木屋', (w, h, k, c) => { const o = [pane(0, 0, w, h, k(c))], q = dice(33); for (let y = 0; y < h; y += 2.6) { const b = jit(c, q, .1); o.push(pane(0, y, w, 2.6, k(b)), pane(0, y + .2, w, .7, k(lighter(b, .2)), { o: .7 }), pane(0, y + 2.1, w, .5, k(darker(b, .34)), { o: .8 })); for (let i = 0; i < 3; i++) { const x = q() * w * .8; o.push(line(x, y + 1.2 + q() * .5, x + 3 + q() * 5, y + 1.2 + q() * .5, k(darker(b, .24)), .08, .5)); } } return o; }],
  beam: ['木柱灰泥', (w, h, k, c) => { const o = [pane(0, 0, w, h, k(c))], b = '#6B4A36'; for (let x = 0; x <= w + .1; x += w / Math.max(2, Math.round(w / 13))) o.push(pane(Math.min(w - .8, Math.max(0, x - .4)), 0, .8, h, k(b))); o.push(pane(0, 5.6, w, .9, k(b)), pane(0, 5.6, w, .16, k(lighter(b, .3)))); return o; }],
  arch: ['弧形色塊', (w, h, k, c) => [pane(0, 0, w, h, k('#F1EBDF')), ['path', { d: `M${f(w * .18)} ${f(h)}V${f(h * .56)}a${f(w * .24)} ${f(w * .24)} 0 0 1 ${f(w * .48)} 0V${f(h)}z`, fill: k(c) }], ['circle', { cx: f(w * .84), cy: f(h * .3), r: 2.6, fill: k(mix(c, '#D5A64F', .7)) }]]],
  linen: ['麻布壁紙', (w, h, k, c) => { const q = dice(35), o = [pane(0, 0, w, h, k(c))]; for (let i = 0; i < w * 3; i++) { const x = q() * w, y = q() * h * .8; o.push(line(x, y, x, y + 1.5 + q() * 4, k(q() > .5 ? lighter(c, .3) : darker(c, .12)), .06, .5)); } for (let i = 0; i < h * 2; i++) { const x = q() * w * .8, y = q() * h; o.push(line(x, y, x + 2 + q() * 6, y, k(q() > .5 ? lighter(c, .3) : darker(c, .12)), .06, .4)); } return o; }],
  glass: ['玻璃屋', null]
};

export const SIZES = { s: ['小', 30, 30], m: ['中', 38, 38], l: ['大', 46, 46], w: ['長', 48, 34] };
export const H = 26, T = 1.1, BASE = 1.4, KNEE = 9, RUN = 9.6;   // 牆高、牆厚、樓板厚；閣樓的矮牆高、斜屋頂往內多少
/** 閣樓：在 x 的地方，最高到哪裡 */
export const ceil = (x) => KNEE + (H - KNEE) / RUN * x;

/** 房間的面比家具多一點互相反射的光，牆才會是乾淨的顏色 */
export const bounce = (L) => ({ ...L, amb: L.amb.map((v, i) => v * (L.night ? 1.25 : 1.52) + (L.night ? 0 : [.02, .012, 0][i])) });
/** 一條慢慢淡掉的暗：畫在平面裡的方塊。dir 0 往右淡、1 往下淡、2 往左淡、3 往上淡 */
const fadeRect = (x, y, w, h, o, dir, color = '#2A2036') => { const id = newId(), v = [[0, 0, 1, 0], [0, 0, 0, 1], [1, 0, 0, 0], [0, 1, 0, 0]][dir]; return [['linearGradient', { id, x1: v[0], y1: v[1], x2: v[2], y2: v[3] }, [['stop', { offset: 0, 'stop-color': color, 'stop-opacity': o }], ['stop', { offset: .4, 'stop-color': color, 'stop-opacity': o * .38 }], ['stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0 }]]], pane(x, y, w, h, `url(#${id})`)]; };

/** 畫空房間。room＝{ w, d, floor:[樣式, 顏色], wall:[樣式, 顏色], trim, shape:'', view } → { back 牆與地板, ends 斷面 } */
export function drawShell(room, sky) {
  const { w, d } = room, L = bounce(sky), g = new Geo({ w, d, L }), top = [0, 0, 1], px = [1, 0, 0], py = [0, 1, 0], cut = '#F2EBDF', back = [], ends = [], P = (ps, fill, more) => ['path', { d: poly(ps.map((p) => iso(...p))), fill, ...more }], c = (b, n, pos) => shade(b, L, n, pos), plane = (o, u, v, kids, more) => g.plane(o, u, v, kids, more), inside = (W, D, kids) => [['svg', { width: f(W), height: f(D), viewBox: `0 0 ${f(W)} ${f(D)}` }, kids]];
  const attic = room.shape === 'attic', glass = room.wall[0] === 'glass', wallC = room.wall[1], trim = room.trim || '#F1ECE2', hL = attic ? KNEE : H;
  // 房間底下的影子：左右兩端收成尖的，越往下越淡（二十幾層很薄的疊起來）
  for (let i = 1, Z = -BASE; i <= 22; i++) { const [lx, ly] = iso(-T, d, Z), [mx, my] = iso(w, d, Z), [rx, ry] = iso(w, -T, Z), k = 5.2 * (i / 22) ** 1.35; back.push(['path', { d: `M${f(lx)} ${f(ly - .2)}Q${f((lx + mx) / 2 - k * .1)} ${f((ly + my) / 2 + k * .8)} ${f(mx - k * .5)} ${f(my + k * .82)}Q${f(mx)} ${f(my + k * 1.1)} ${f(mx + k * .5)} ${f(my + k * .82)}Q${f((rx + mx) / 2 + k * .1)} ${f((ry + my) / 2 + k * .8)} ${f(rx)} ${f(ry - .2)}L${f(mx)} ${f(my - 1)}Z`, fill: '#1B1830', opacity: .013 }]); }
  // 地板
  back.push(P([[0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0]], c(room.floor[1], top)), plane([0, 0, 0], [1, 0, 0], [0, 1, 0], [...inside(w, d, FLOORS[room.floor[0]][3](w, d, (b) => c(b, top), room.floor[1])), ...fadeRect(0, 0, w, 7, .3, 1), ...fadeRect(0, 0, 7, d, .26, 0)]));
  // 牆：左邊那面（x＝0，朝 +x）、右邊那面（y＝0，朝 +y）
  const paint = (n, len, h) => inside(len, h, (WALLS[room.wall[0]][1] || WALLS.paint[1])(len, h, (b) => c(b, n), wallC));
  if (glass) back.push(...glassWall(g, L, room, c)); else {
    back.push(plane([0, d, hL], [0, -1, 0], [0, 0, -1], [...(attic ? [pane(0, 0, d, hL, c(wallC, px))] : paint(px, d, H)), ...fadeRect(d - 9, 0, 9, hL, .2, 2), ...fadeRect(0, hL - 6, d, 6, .1, 3)]));
    const right = plane([0, 0, H], [1, 0, 0], [0, 0, -1], [...paint(py, w, H), ...fadeRect(0, 0, 9, H, .2, 0), ...fadeRect(0, H - 6, w, 6, .1, 3), ...fadeRect(w - 22, 0, 22, H, L.night ? .02 : .12, 2, '#FFFFFF')]);
    if (attic) { const id = newId(); back.push(['clipPath', { id }, [P([[0, 0, 0], [0, 0, KNEE], [RUN, 0, H], [w, 0, H], [w, 0, 0]])]], ['g', { 'clip-path': 'url(#' + id + ')' }, [right]]); back.push(...slope(room, L, c, plane)); } else back.push(right);
    // 踢腳板
    back.push(plane([0, d, 1.3], [0, -1, 0], [0, 0, -1], [pane(0, 0, d, 1.3, c(trim, px)), pane(0, 0, d, .18, c(lighter(trim, .4), px)), pane(0, 1.16, d, .14, c(darker(trim, .4), px))]), plane([0, 0, 1.3], [1, 0, 0], [0, 0, -1], [pane(0, 0, w, 1.3, c(trim, py)), pane(0, 0, w, .18, c(lighter(trim, .4), py)), pane(0, 1.16, w, .14, c(darker(trim, .4), py))]));
  }
  // 斷面：牆頂、牆的兩個側端、樓板
  const ct = c(cut, top), cy = c(cut, py), cx = c(cut, px), hair = { stroke: c(darker(cut, .25), top), 'stroke-width': .07, 'stroke-linejoin': 'round' };
  if (attic) ends.push(P([[0, d, KNEE], [-T, d, KNEE], [RUN - T, d, H], [RUN, d, H]], cy, hair), P([[RUN, d, H], [RUN - T, d, H], [RUN - T, -T, H], [RUN, 0, H]], ct, hair), P([[-T, d, -BASE], [0, d, -BASE], [0, d, KNEE], [-T, d, KNEE]], cy, hair), P([[RUN - T, -T, H], [w, -T, H], [w, 0, H], [RUN, 0, H]], ct, hair)); else ends.push(P([[-T, -T, H], [w, -T, H], [w, 0, H], [0, 0, H], [0, d, H], [-T, d, H]], ct, hair), P([[-T, d, -BASE], [0, d, -BASE], [0, d, H], [-T, d, H]], cy, hair));
  ends.push(P([[w, 0, -BASE], [w, -T, -BASE], [w, -T, H], [w, 0, H]], cx, hair), P([[0, d, -BASE], [w, d, -BASE], [w, d, 0], [0, d, 0]], cy, hair), P([[w, d, -BASE], [w, 0, -BASE], [w, 0, 0], [w, d, 0]], cx, hair));
  for (const [q, n, o, u] of [[[0, d, -.34], py, w, [1, 0, 0]], [[w, d, -.34], px, d, [0, -1, 0]]]) ends.push(plane(q, u, [0, 0, -1], [line(0, 0, o, 0, c(darker(room.floor[1], .3), n), .5, .9)]));
  return { back, ends };
}
/** 閣樓的斜屋頂，兩扇天窗 */
function slope(room, L, c, plane) {
  const { d } = room, n = [.872, 0, -.49], len = Math.hypot(RUN, H - KNEE), v = [-RUN / len, 0, -(H - KNEE) / len], k = (b) => c(b, n), o = [pane(0, 0, d, len, k(lighter(room.wall[1], .2)))];
  for (let x = 2.4; x < d; x += 2.4) o.push(line(x, 0, x, len, k(darker(room.wall[1], .2)), .1, .55)); for (const x of [1, d / 2, d - 1.6]) o.push(pane(x - .5, 0, 1.1, len, k('#8A6447')), pane(x - .5, 0, .24, len, k('#A97F5C')));
  for (const x of [d * .25, d * .75]) { const W = 7, X = x - W / 2, Y = 4; o.push(pane(X - .7, Y - .7, W + 1.4, 11.4, k('#8A6447')), ['svg', { x: f(X), y: Y, width: W, height: 10, viewBox: `0 0 ${W} 10` }, outside('sky', L, W, 20, x)], pane(X, Y + 4.8, W, .4, k('#A97F5C')), pane(X + W / 2 - .2, Y, .4, 10, k('#A97F5C')), ['path', { d: `M${f(X + .6)} ${Y + 9}L${f(X + 5)} ${Y + .6}`, stroke: '#FFFFFF', 'stroke-width': .5, opacity: .16 }]); }
  return [plane([RUN, d, H], [0, -1, 0], v, o)];
}
/** 溫室：矮磚牆加鐵框玻璃 */
function glassWall(g, L, room, c) {
  const { w, d } = room, iron = room.trim || '#3F5449', base = 5, out = [];
  for (const [o, u, n, len, x0] of [[[0, d, H], [0, -1, 0], [1, 0, 0], d, 0], [[0, 0, H], [1, 0, 0], [0, 1, 0], w, d]]) {
    const k = (b) => c(b, n), kids = [['svg', { width: len, height: H - base, viewBox: `0 0 ${len} ${H - base}` }, outside(room.view || 'garden', L, len, H - base, x0)], pane(0, 0, len, H - base, k('#CFE2DF'), { o: L.night ? .12 : .16 })], step = len / Math.round(len / 5.4);
    for (let i = 0; i < len / step; i++) kids.push(['path', { d: `M${f(i * step + .8)} ${f(H - base - 1)}L${f(i * step + step - .8)} 3`, stroke: '#FFFFFF', 'stroke-width': .7, opacity: i % 3 ? .05 : .13 }]);
    for (const y of [0, 6.6, 13.8]) kids.push(pane(0, y, len, y ? .34 : .7, k(iron)), pane(0, y, len, .1, k(lighter(iron, .4)))); for (let x = 0; x <= len + .1; x += step) kids.push(pane(Math.max(0, Math.min(len - .4, x - .2)), 0, .4, H - base, k(iron)), pane(Math.max(0, Math.min(len - .4, x - .2)), 0, .1, H - base, k(lighter(iron, .35)))); 
    kids.push(['g', { transform: `translate(0 ${H - base})` }, WALLS.brick[1](len, base, k, room.wall[1])], pane(0, H - base - .1, len, .7, k('#D9CDBB'))); out.push(g.plane(o, u, [0, 0, -1], kids));
  }
  return out;
}
/** 地板或牆的一小塊樣本（選樣式時看的）。回傳 svg 字串用的樹 */
export function sample(set, key, color) {
  const w = 14, h = set === 'floor' ? 10 : H, k = (b) => shade(b, bounce(light(11)), set === 'floor' ? [0, 0, 1] : [0, 1, 0]);
  if (key === 'glass') return ['svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 11 14 10' }, [outside('garden', light(11), w, H), pane(0, 0, w, H, '#CFE2DF', { o: .16 }), ...[0, 4.8, 9.6, 14].map((x) => pane(x - .2, 0, .4, H, '#3F5449')), pane(0, 15.8, w, .4, '#3F5449')]];
  return ['svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: set === 'floor' ? '0 0 14 10' : '0 ' + (key === 'arch' ? 8 : 10.5) + ' 14 10' }, set === 'floor' ? FLOORS[key][3](w, h, k, color) : WALLS[key][1](w, H, k, color)];
}
/** 窗外的一小塊 */
export const sampleView = (kind, hour = 11) => ['svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 14 10' }, outside(kind, light(hour), 14, 10)];
