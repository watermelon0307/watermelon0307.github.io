// 足跡的那條路。每一段自己是一張線稿，上下的接點都在正中間、方向也一樣，所以怎麼排都接得起來。
//   路從上（今天）往下（第一天）走；side −1＝這一段彎到左邊，1＝彎到右邊，左右輪流。
import { svg } from '../../social/kit.mjs';
import { dice } from './art.mjs';
import { step } from './soles.mjs';
import { plant, SEASONS } from './plants.mjs';

const f1 = (n) => +n.toFixed(1), LEAN = 1.6;
export const HALF = 36;   // 路寬的一半
/** 這一段的路在哪裡：x 是中線，free 是另一邊放字的地方 [左, 寬] */
export const lay = (W, side) => { const x = Math.round(HALF + 18 + W * .1), a = side < 0 ? x : W - x, gap = 20, pad = W > 480 ? 8 : 20; return { x: a, free: side < 0 ? [a + HALF + gap, W - a - HALF - gap - pad] : [pad, a - HALF - gap - pad] }; };
const bez = (p, t) => { const u = 1 - t; return [u * u * u * p[0] + 3 * u * u * t * p[2] + 3 * u * t * t * p[4] + t * t * t * p[6], u * u * u * p[1] + 3 * u * u * t * p[3] + 3 * u * t * t * p[5] + t * t * t * p[7]]; };
/** 路從中間走到旁邊的這一段要多高：畫面越寬、橫的距離越長，就要留越多，字才不會壓到路 */
export const bend = (W) => Math.max(1, (W / 2 - lay(W, -1).x) / 100);
/** 一串點連成順的線 */
const through = (pts, go = 'M') => { let d = go + f1(pts[0][0]) + ' ' + f1(pts[0][1]); for (let i = 0; i < pts.length - 1; i++) { const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], e = pts[i + 2] || c; d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`; } return d; };
const ln = (d, w = 1.3, o) => svg('path', { d, class: 'pl', 'stroke-width': w, ...o });
/** 一叢草，貼著路邊 */
const tuft = (x, y, s, d) => ln(`M${f1(x)} ${f1(y)}q${f1(-3 * s)} ${f1(-7 * s)} ${f1(-7 * s - d() * 2)} ${f1(-8 * s)}M${f1(x + 1)} ${f1(y)}q${f1(.5 * s)} ${f1(-8 * s)} ${f1((d() - .5) * 4)} ${f1(-12 * s)}M${f1(x + 2)} ${f1(y)}q${f1(3 * s)} ${f1(-6 * s)} ${f1(7 * s + d() * 2)} ${f1(-7 * s)}`, 1.1);
const stone = (x, y, r, d) => { const a = r * (.8 + d() * .4), b = r * (.55 + d() * .25); return ln(`M${f1(x - a)} ${f1(y)}C${f1(x - a)} ${f1(y - b)} ${f1(x - a * .4)} ${f1(y - b * 1.3)} ${f1(x + a * .2)} ${f1(y - b)}S${f1(x + a)} ${f1(y - b * .3)} ${f1(x + a)} ${f1(y)}S${f1(x + a * .3)} ${f1(y + b * .7)} ${f1(x - a * .3)} ${f1(y + b * .6)}S${f1(x - a)} ${f1(y + b * .4)} ${f1(x - a)} ${f1(y)}Z`, .9); };

/**
 * 一段路。o = { W, H, side, seed, season, top:'join'|'open'（最新的那一頭，前面還沒走，用虛線）, end:'join'|'gate'（起點）, log 是不是換季（橫一根木頭）, kind 這一季的第幾種植物, bare 不長植物 }
 */
export function stretch({ W, H, side, seed, season, top = 'join', end = 'join', log = false, bare = false, tall = false, kind }) {
  const d = dice('way' + seed), x = lay(W, side).x + (d() - .5) * 6, mid = W / 2, cross = Math.min(94 * bend(W), H * .47), K = Math.abs(x - mid) * .42, pts = [];
  const add = (p, n, from = 0) => { for (let i = from; i <= n; i++) pts.push(bez(p, i / n)); };
  if (top === 'join') add([mid, 0, mid + side * K, K / LEAN, x, cross * .46, x, cross], 10); else pts.push([x, 0]);
  const y0 = pts.at(-1)[1], y1 = end === 'join' ? H - cross : H, n = Math.max(1, Math.round((y1 - y0) / 24)); for (let i = 1; i < n; i++) pts.push([x + Math.sin(i / n * Math.PI * 2) * 2.4, y0 + (y1 - y0) * i / n]);
  if (end === 'join') add([x, H - cross, x, H - cross * .54, mid + side * K, H - K / LEAN, mid, H], 10); else pts.push([x, H]);
  const N = pts.length, L = Math.hypot(LEAN, 1), dir = pts.map((p, i) => { if (!i) return top === 'join' ? [side * LEAN / L, 1 / L] : [0, 1]; if (i === N - 1) return end === 'join' ? [-side * LEAN / L, 1 / L] : [0, 1]; const a = pts[i - 1], b = pts[i + 1], k = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / k, (b[1] - a[1]) / k]; });
  let w1 = 0, w2 = 0; const edge = [[], []];
  pts.forEach((p, i) => { const fade = Math.min(1, i / 3, (N - 1 - i) / 3); w1 = w1 * .55 + (d() - .5) * 4.4; w2 = w2 * .55 + (d() - .5) * 4.4; const [tx, ty] = dir[i]; edge[0].push([p[0] - ty * (HALF + w1 * fade), p[1] + tx * (HALF + w1 * fade)]); edge[1].push([p[0] + ty * (HALF + w2 * fade), p[1] - tx * (HALF + w2 * fade)]); });
  // 彎道內側會擠在一起：往回折的點拿掉，線才是順的
  const soft = (e) => { const o = [e[0]], end = e[N - 1]; for (let i = 1; i < N - 1; i++) { const a = o.at(-1); if ((e[i][0] - a[0]) * dir[i][0] + (e[i][1] - a[1]) * dir[i][1] > 9 && (end[0] - e[i][0]) * dir[N - 1][0] + (end[1] - e[i][1]) * dir[N - 1][1] > 7) o.push(e[i]); } o.push(end); return o; };
  // 每一段的底多蓋一點點，接縫才不會透出一條線
  const over = (e, i, k) => [e[i][0] + dir[i][0] * k, e[i][1] + dir[i][1] * k], near = soft(edge[0]), away = soft(edge[1]), far = [...away].reverse();
  const fill = through([over(edge[0], 0, -.7), ...near]) + `L${over(edge[0], N - 1, .7).map(f1).join(' ')}L${over(edge[1], N - 1, .7).map(f1).join(' ')}` + through(far, 'L') + `L${over(edge[1], 0, -.7).map(f1).join(' ')}Z`;
  const out = [];
  if (top === 'open') out.push(svg('path', { d: `M${f1(edge[0][0][0])} 2Q${f1(x + 6)} -20 ${f1(edge[1][0][0])} 2Z`, class: 'bed' }));
  if (top === 'open') out.push(svg('g', { class: 'ahead' }, ln(`M${f1(edge[0][0][0])} 0C${f1(edge[0][0][0])} -18 ${f1(edge[0][0][0] + 3)} -30 ${f1(edge[0][0][0] + 9)} -44`, 1.3), ln(`M${f1(edge[1][0][0])} 0C${f1(edge[1][0][0])} -18 ${f1(edge[1][0][0] - 1)} -30 ${f1(edge[1][0][0] + 3)} -44`, 1.3)));
  out.push(svg('path', { d: fill, class: 'bed' }), ln(through(near)), ln(through(away)));
  // 小石子
  const grit = svg('g', { class: 'pd grit' }); for (let i = 1; i < N - 1; i++) { if (d() > .62) continue; const k = (d() - .5) * 2 * (HALF - 8), [tx, ty] = dir[i]; if (Math.abs(k) < 26 && top !== 'open' && i > 9 && i < N - 10) continue; grit.append(svg('circle', { cx: f1(pts[i][0] - ty * k), cy: f1(pts[i][1] + tx * k), r: f1(.7 + d() * .7) })); }
  out.push(grit);
  // 沿路淡淡的小腳印：兩段中間才有，中段留給大家的
  const walk = (list, right) => { let run = 0, next = 15; for (let i = 1; i < list.length; i++) { const a = list[i - 1], b = list[i], k = Math.hypot(b[0] - a[0], b[1] - a[1]); while (run + k >= next) { const t = (next - run) / k, px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t, tx = (b[0] - a[0]) / k, ty = (b[1] - a[1]) / k, up = ty > 0 ? 1 : -1; out.push(step(px - ty * 7.5 * (right ? -1 : 1) * up, py + tx * 7.5 * (right ? -1 : 1) * up, 15, Math.atan2(-tx * up, ty * up) * 180 / Math.PI, right, { class: 'walk' })); right = !right; next += 27; if (next > 78) return; } run += k; } };
  if (top === 'join') walk(pts.slice(0, 11), true); if (end === 'join') walk(pts.slice(-11).reverse(), false);
  // 路邊
  const outer = side < 0 ? 0 : 1, at = (t, i) => edge[i][Math.max(1, Math.min(N - 2, Math.round(t * (N - 1))))];
  for (const [t, e] of [[.3 + d() * .1, outer], [.56 + d() * .12, outer], [.86 + d() * .06, outer]]) if (d() < .66) { const p = at(t, e); out.push(d() < .72 ? tuft(p[0] + (e ? 5 : -7), p[1] + 3, .8 + d() * .3, d) : stone(p[0] + (e ? 7 : -7), p[1] + 2, 5 + d() * 3, d)); }
  if (!bare) { const px = side < 0 ? 36 + d() * 10 : W - 36 - d() * 10; out.push(plant(season, seed, { x: px, y: top === 'join' ? 60 + d() * 8 : 78, s: .86 + d() * .14, flip: d() < .5, kind: SEASONS[season][1][kind % 3] })); if (tall) out.push(plant(season, seed + 'b', { x: side < 0 ? 22 + d() * 6 : W - 22 - d() * 6, y: H - 74, s: .6 + d() * .1, flip: d() < .5, kind: SEASONS[season][1][(kind + 1) % 3] })); }
  if (log) out.push(svg('g', { transform: `translate(${mid} 0) rotate(${f1(-Math.atan(LEAN) * side * 180 / Math.PI)})` }, svg('rect', { x: -HALF - 9, y: -5.5, width: HALF * 2 + 18, height: 11, rx: 5, class: 'wood' }), ln(`M${-HALF + 2} -1.500H${HALF - 22}M${-HALF + 26} 2H${HALF - 4}`, .8), svg('ellipse', { cx: -HALF - 5.5, cy: 0, rx: 3, ry: 5, class: 'wood' })));
  if (end === 'gate') out.push(gate(x, H));
  return svg('svg.trail-way', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: season, 'data-so': '', 'aria-hidden': 'true' }, out);
}
/** 登山口：兩根柱子、一根橫木，吊著一塊板子 */
function gate(x, H) {
  const l = x - HALF - 9, r = x + HALF + 9, y = H - 2, post = (a) => [svg('path', { d: `M${a - 4.5} ${y}V${y - 118}H${a + 4.500}V${y}Z`, class: 'wood' }), ln(`M${a - 1} ${y - 14}V${y - 62}M${a + 1.5} ${y - 74}V${y - 104}`, .7)];
  return svg('g', post(l), post(r), svg('path', { d: `M${l - 15} ${y - 125}L${r + 14} ${y - 123.5}L${r + 15} ${y - 112.500}L${l - 14.500} ${y - 114}Z`, class: 'wood' }), ln(`M${l - 6} ${y - 119}h26M${r - 40} ${y - 117.500}h34`, .7), svg('path', { d: `M${l + 4.5} ${y - 114}L${l + 20} ${y - 113.500}L${l + 4.5} ${y - 97}ZM${r - 4.5} ${y - 113}L${r - 20} ${y - 113}L${r - 4.5} ${y - 97}Z`, class: 'wood' }), ln(`M${x - 18} ${y - 113}V${y - 86}M${x + 18} ${y - 113}V${y - 86}`, 1), svg('rect', { x: x - 27, y: y - 86, width: 54, height: 25, rx: 1.5, class: 'wood board' }), ln(`M${l - 34} ${y}H${r + 34}`, 1.3), tuft(l - 14, y, .9, dice('g1')), tuft(r + 10, y, 1, dice('g2')));
}
/** 里程碑：一塊立著的石頭 */
export const milestone = (text, w = 58) => svg('svg.trail-stone', { viewBox: '-36 -66 72 72', width: 72, height: 72, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: `M${-w / 2} 0V-38C${-w / 2} -56 -16 -61 0 -61S${w / 2} -56 ${w / 2} -38V0Z`, class: 'wash', transform: 'translate(2.500 1.500)' }), ln(`M${-w / 2} 0V-38C${-w / 2} -56 -16 -61 0 -61S${w / 2} -56 ${w / 2} -38V0`), ln('M-36 0H36'), tuft(-w / 2 - 3, 0, .62, dice(text)), tuft(w / 2 + 1, 0, .55, dice(text + 'r')), svg('text', { x: 0, y: -23, 'text-anchor': 'middle' }, text));

/** 岔路口的木牌：三塊板子，一塊指一邊。on 是現在走的那一條 */
export function signpost(on, n = 3) {
  const plank = (i) => { const y = 14 + i * 50, L = i % 2 ? 2 : 12, R = i % 2 ? 106 : 116, tip = 13, h = 34; return i % 2 ? `M${L + tip} ${y}L${R} ${y + .8}L${R - .6} ${y + h}L${L + tip} ${y + h - .6}L${L} ${y + h / 2}Z` : `M${L} ${y + .6}L${R - tip} ${y}L${R} ${y + h / 2}L${R - tip} ${y + h}L${L + .8} ${y + h - .8}Z`; };
  const H = 14 + n * 50 + 26;
  return svg('svg.trail-post', { viewBox: `0 0 118 ${H}`, width: 118, height: H, 'data-so': '', 'aria-hidden': 'true' },
    svg('path', { d: `M54 ${H - 4}V7C54 4 64 4 64 7V${H - 4}Z`, class: 'wood' }), ln(`M57.500 ${H - 12}V${H - 34}M60.500 ${H - 8}V${H - 24}`, .7),
    Array.from({ length: n }, (_, i) => [svg('path', { d: plank(i), class: ['wood', 'sign', i === on && 'on'] }), i !== on && ln(i % 2 ? `M19 ${23 + i * 50}h9M92 ${38 + i * 50}h10M96 ${41.5 + i * 50}h6` : `M17 ${38 + i * 50}h10M17 ${41.5 + i * 50}h6M90 ${22 + i * 50}h9`, .7), svg('circle', { cx: 59, cy: 20 + i * 50, r: 1.3, class: i === on ? 'nail' : 'pd' })]),
    ln(`M26 ${H - 4}H94`), tuft(46, H - 4, .9, dice('p1')), tuft(70, H - 4, 1, dice('p2')));
}
