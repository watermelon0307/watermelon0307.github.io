// 坑的剖面圖：一部作品是一個坑，看到第幾集就在多深的地方。地層、井架、土堆、草木都是線畫出來的，
// 顏色只用介面的變數，所以霧、夜、粉、薄荷都成立；沒有 id 與濾鏡，換頁不會互相影響。
//   ground(寬, 地面高, 總高, 種子)      → 地層的 <svg>
//   depth(總數, 最深)                   → 這個坑畫多深（集數愈多愈深，但不照比例：一千集不會挖到地心）
//   shaft({ w, deep, dug })             → 一個坑：挖開的部分、還沒挖的虛線
//   frame(w)                            → 坑口的井架，封面掛在上面，繩子從這裡放下去
import { svg } from '../../social/kit.mjs';
import { dice } from './poster.mjs';

const f1 = (n) => Math.round(n * 10) / 10;
/** 一條地層線：幾個不同週期的波疊起來，像真的剖面 */
const wave = (y, amp, s) => (x) => y + Math.sin(x / 61 + s) * amp + Math.sin(x / 27 + s * 2.3) * amp * .42 + Math.sin(x / 139 + s * .7) * amp * .9;
const along = (W, f, step = 14) => { let d = ''; for (let x = 0; x <= W + step; x += step) d += (x ? 'L' : 'M') + f1(Math.min(x, W)) + ' ' + f1(f(x)); return d; };

export function ground(W, top, H, seed = 7) {
  const R = dice(seed), span = H - top, cuts = [0, .1, .34, .63, 1].map((k, i) => (i === 0 ? () => top : i === 4 ? () => H : wave(top + span * k, i === 1 ? 2.2 : 5.5, seed + i * 1.9)));
  const out = [];
  for (let i = 0; i < 4; i++) { let d = along(W, cuts[i]), back = ''; for (let x = W; x >= -14; x -= 14) back += 'L' + f1(Math.max(0, x)) + ' ' + f1(cuts[i + 1](x)); out.push(svg('path', { class: 'library-l library-l' + i, d: d + back + 'Z' })); }
  const put = (n, layer, pad, fn) => { let d = ''; for (let i = 0; i < n; i++) { const x = R() * W, a = cuts[layer](x) + pad, b = cuts[layer + 1](x) - pad; if (b - a < 4) continue; d += fn(x, a + R() * (b - a)); } return d; }, per = W / 100;
  // 表土：短短的斜線；黏土：一段一段的橫線；礫石：小石頭；岩盤：交錯的裂縫
  out.push(svg('path', { class: 'library-h', d: put(per * 34, 0, 2, (x, y) => `M${f1(x)} ${f1(y)}l${f1(1.6 + R() * 2)} ${f1(-2.6 - R() * 2)}`) }));
  out.push(svg('path', { class: 'library-h', d: put(per * 15 * span / 230, 1, 5, (x, y) => `M${f1(x)} ${f1(y)}h${f1(6 + R() * 13)}`) }));
  out.push(svg('path', { class: 'library-h', d: put(per * 13 * span / 230, 2, 6, (x, y) => { const a = 2 + R() * 4.4, b = a * (.55 + R() * .35), t = R() * 1.2 - .6, c = Math.cos(t), s = Math.sin(t), p = (u, v) => f1(x + u * c - v * s) + ' ' + f1(y + u * s + v * c); return `M${p(-a, 0)}C${p(-a, -b)} ${p(a * .5, -b * 1.2)} ${p(a, -b * .2)}C${p(a * 1.1, b * .9)} ${p(-a * .6, b * 1.2)} ${p(-a, 0)}Z`; }) }));
  let rock = ''; for (let y = Math.floor(cuts[3](0)) + 14; y < H + 10; y += 15) for (let x = -20 + (Math.round(y / 15) % 2) * 17; x < W; x += 34) { const px = x + R() * 5, py = y + R() * 3; if (py < cuts[3](px) + 7 || R() < .16) continue; rock += `M${f1(px)} ${f1(py)}h${f1(26 + R() * 7)}${R() < .7 ? `m-${f1(8 + R() * 12)} 0l${f1(-2 - R() * 3)} 13` : ''}`; }
  out.push(svg('path', { class: 'library-h', d: rock }));
  for (let i = 1; i < 4; i++) out.push(svg('path', { class: 'library-c', d: along(W, cuts[i]) }));
  // 地面：一條實線，幾撮草
  let grass = ''; for (let i = 0; i < W / 26; i++) { const x = R() * W, n = 2 + Math.floor(R() * 3); for (let j = 0; j < n; j++) { const t = (j - (n - 1) / 2) * 3; grass += `M${f1(x + t * .4)} ${top}q${f1(t * .3)} ${f1(-3 - R() * 3)} ${f1(t)} ${f1(-5 - R() * 4)}`; } }
  out.push(svg('path', { class: 'library-g', d: grass }), svg('path', { class: 'library-top', d: `M0 ${top}H${W}` }));
  return svg('svg.library-ground', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true', 'data-so': '' }, out);
}

/** 坑有多深（px）：12 集、24 集、100 集、1000 集各差一點；沒有總數的當作還在往下挖 */
export const depth = (total, most) => { const t = Math.max(1, total || 40), k = Math.log2(t / 3 + 1) / Math.log2(1100 / 3 + 1); return Math.round(most * (.42 + .58 * Math.min(1, k ** .8))); };
/** 第 n 集在多深（px）。坑底留一個人站的位置 */
export const at = (n, total, deep) => (n <= 0 ? 0 : Math.min(1, n / Math.max(total || n * 1.25 || 1, 1)) * deep);

/** 一個坑。w 坑口寬；deep 全深；dug 已經挖到哪；open＝還不知道底在哪（連載中） */
export function shaft({ w, deep, dug, seed = 1, open = false }) {
  const R = dice(seed), H = deep + 10, jag = (x, dir, a, b) => { let d = '', y = a; while (y < b - 7) { y += 5 + R() * 8; d += `L${f1(x + dir * (R() * 1.9))} ${f1(Math.min(y, b))}`; } return d; }, d = Math.max(0, Math.min(deep, dug)), out = [];
  if (d < deep) out.push(svg('path', { class: 'library-rest', d: `M2 ${f1(Math.max(d, 1))}V${f1(deep - (open ? 10 : 5))}${open ? '' : `Q2 ${deep} 7 ${deep}H${w - 7}Q${w - 2} ${deep} ${w - 2} ${f1(deep - 5)}`}${open ? `M${w - 2} ${f1(deep - 10)}` : ''}V${f1(Math.max(d, 1))}` }));
  if (d > 0) {
    const wall = `M1.5 0${jag(1.5, 1, 0, d - 4)}L4 ${f1(d - 2)}Q${f1(w * .3)} ${f1(d + 2.4)} ${f1(w * .55)} ${f1(d)}T${f1(w - 4)} ${f1(d - 2)}`, up = []; let y = d - 4; while (y > 6) { y -= 5 + R() * 8; up.push(`L${f1(w - 1.5 - R() * 1.9)} ${f1(Math.max(0, y))}`); }
    out.push(svg('path', { class: 'library-hole', d: wall + up.join('') + `L${w - 1.5} 0Z` }), svg('path', { class: 'library-wall', d: wall + up.join('') + `L${w - 1.5} 0` }));
  }
  return svg('svg.library-shaft', { viewBox: `0 0 ${w} ${H}`, width: w, height: H, 'aria-hidden': 'true', 'data-so': '' }, out);
}
/** 坑口的井架：兩根柱子跨在坑的兩邊，上面一根橫梁 */
export function frame(w, tall = 16) {
  const W = w + 28; return svg('svg.library-frame', { viewBox: `0 0 ${W} ${tall + 2}`, width: W, height: tall + 2, 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: `M4 2H${W - 4}M10 2L5 ${tall + 1}M${W - 10} 2L${W - 5} ${tall + 1}M10 2l9 6M${W - 10} 2l-9 6` }));
}
/** 挖出來的土：挖得愈深堆得愈高 */
export function heap(k, seed = 1) {
  const R = dice(seed), w = 20 + 22 * k, t = 5 + 12 * k, c = .42 + R() * .16, dot = Array.from({ length: Math.round(3 + 9 * k) }, () => { const u = .16 + R() * .66, top = t * (1 - Math.abs(u - c) * 1.6); return `M${f1(u * w)} ${f1(t - Math.max(1, R() * top * .72))}h1.6`; }).join('');
  return svg('svg.library-heap', { viewBox: `0 0 ${f1(w)} ${f1(t + 1)}`, width: f1(w), height: f1(t + 1), 'aria-hidden': 'true', 'data-so': '' }, svg('path', { class: 'library-soil', d: `M0 ${f1(t)}C${f1(w * .16)} ${f1(t * .7)} ${f1(w * c * .72)} 0 ${f1(w * c)} .6S${f1(w * .84)} ${f1(t * .66)} ${f1(w)} ${f1(t)}Z` }), svg('path', { class: 'library-h', d: dot }));
}
// 填平的坑上長出來的東西：六種草木，照作品固定
const PLANTS = [
  'M12 40V16M12 27C6 27 4 22 4 18C9 18 12 21 12 27M12 22C17 22 20 18 20 13C15 13 12 16 12 22M12 16C9 13 9 9 12 5C15 9 15 13 12 16',
  'M12 40C12 30 11 24 9 15M12 40C12 31 13 25 16 18M12 40C11 33 8 28 4 25M12 40C13 34 17 30 21 28M9 15l-1.6 -4M9 15l2 -4.4M16 18l2.4 -3.6M16 18l-.6 -4.6',
  'M12 40V22M12 22C5 22 2 17 3 12C4 7 9 5 12 8C15 5 20 7 21 12C22 17 19 22 12 22M12 33l5 -4',
  'M12 40V13M12 34l-6 -5M12 34l6 -5M12 28l-5.4 -5M12 28l5.4 -5M12 22l-4.4 -5M12 22l4.4 -5M12 16l-3 -4M12 16l3 -4',
  'M12 40V20M12 20C9 20 7 18 7 15.4S9 11 12 11S17 12.8 17 15.4S15 20 12 20M12 11V6M7.6 13L3.6 10.6M16.4 13L20.4 10.6M7.6 18L3.6 20.4M16.4 18L20.4 20.4M12 32C8 32 6 30 5 27',
  'M12 40V24M6 24C3 22 3 17 6 15C6 10 11 7 14 9C19 9 21 14 19 18C20 22 16 25 12 24C10 25 7 25 6 24M12 30l-4 -4M12 28l4 -3'
];
export const plant = (seed, size = 1) => svg('svg.library-plant', { viewBox: '0 0 24 40', width: f1(24 * size), height: f1(40 * size), 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: PLANTS[seed % PLANTS.length] }));
/** 還沒開挖：一把插在土裡的鏟子 */
export const spade = () => svg('svg.library-spade', { viewBox: '0 0 60 110', width: 60, height: 110, 'aria-hidden': 'true', 'data-so': '' }, svg('path', { class: 'b', d: 'M20 74L40 70L44 96C40 104 34 108 32 110C28 106 24 102 23 98Z' }), svg('path', { d: 'M29 72L20 14M33 71.5L24 13.4M12 13C12 7 16 4 21 4C27 4 30 8 30 12.4L12 15.2ZM20 74L40 70L44 96C40 104 34 108 32 110C28 106 24 102 23 98ZM32 78l3 22' }));
