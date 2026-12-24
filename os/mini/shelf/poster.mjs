// 片子沒有照片的時候，照片名排一張海報：兩三塊平塗的形狀、顏色疊印、片名當成圖案的一部分。
//   poster({ title, y, by, art })  → <svg>，大小由外面決定（長寬 2：3）；art＝換過第幾張（0 就是照片名選）
//   tint(film)                     → 這張海報的底色與字色，片子那一頁的底、票根的紙都跟著它
// 同一個片名在每個人的手機上都是同一張。畫面不用任何 id、濾鏡與混合模式：疊印的顏色先算好，縮到多小都一樣。
import { svg } from '../../social/kit.mjs';

// ---------- 顏色 ----------
// 底、大色塊、點綴、中間色、深、淺
const INKS = [
  ['#22344C', '#E9DCC3', '#C9694A', '#5F81A2', '#121D2B', '#F5EDDD'],   /* lint-ok 內容美術 */
  ['#EFE5D2', '#C9553C', '#2E3E4F', '#8EA59D', '#26313D', '#FBF6EA'],   /* lint-ok 內容美術 */
  ['#BCD0D3', '#1E5061', '#E0935F', '#7FA6AB', '#15333F', '#F4EEDF'],   /* lint-ok 內容美術 */
  ['#56664A', '#E8DDBF', '#CFA44B', '#33432F', '#1F2A1D', '#F6F0DD'],   /* lint-ok 內容美術 */
  ['#B4523C', '#F0E0C8', '#2C2B31', '#E0A060', '#241C1C', '#FBF2E2'],   /* lint-ok 內容美術 */
  ['#23272D', '#D7D0C2', '#A63A32', '#5C6773', '#14171B', '#EFEAE0'],   /* lint-ok 內容美術 */
  ['#DCBDB6', '#5C3040', '#F6EFE7', '#A67F86', '#3C1E2A', '#FBF5EF'],   /* lint-ok 內容美術 */
  ['#D9A73F', '#203047', '#A8432C', '#F1E4C4', '#182335', '#FBF3DD'],   /* lint-ok 內容美術 */
  ['#8CA3B7', '#F4EFE5', '#C2714C', '#27313D', '#1D2732', '#FBF8F1'],   /* lint-ok 內容美術 */
  ['#1F3B37', '#D9CBA6', '#C65434', '#7C9F8E', '#122623', '#F3EDDC'],   /* lint-ok 內容美術 */
  ['#4B415E', '#E8DBD0', '#D08C74', '#8E9DC4', '#2C2539', '#F6F0E9'],   /* lint-ok 內容美術 */
  ['#E3E7E8', '#22323F', '#BC4A3C', '#829BAA', '#1B2833', '#FAFBFA'],   /* lint-ok 內容美術 */
  ['#A9B79A', '#2F4235', '#F2EAD6', '#D37B52', '#22302A', '#F8F4E8'],   /* lint-ok 內容美術 */
  ['#6E2F35', '#EBD9C4', '#D99A56', '#3A2229', '#2A171C', '#F8EEDF']    /* lint-ok 內容美術 */
];
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), hex = (a) => '#' + a.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
/** 兩層墨疊在一起的顏色 */
const over = (a, b) => { const p = rgb(a), q = rgb(b); return hex(p.map((x, i) => x * q[i] / 255 * .82 + Math.min(x, q[i]) * .18)); };
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((x, i) => x + (q[i] - x) * t)); };
const lum = (c) => { const [r, g, b] = rgb(c).map((x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

// ---------- 亂數：照片名固定 ----------
export const seedOf = (t) => { let n = 2166136261; for (const c of String(t)) { n ^= c.codePointAt(0); n = Math.imul(n, 16777619); } return n >>> 0; };
export const dice = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------- 形狀 ----------
const f1 = (n) => Math.round(n * 10) / 10;
const box = (x, y, w, h, fill) => svg('rect', { x: f1(x), y: f1(y), width: f1(w), height: f1(h), fill });
const disc = (x, y, r, fill) => svg('circle', { cx: f1(x), cy: f1(y), r: f1(r), fill });
const cut = (d, fill) => svg('path', { d, fill });
const wire = (d, stroke, w = 1.4) => svg('path', { d, fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'butt' });
const poly = (pts) => 'M' + pts.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
/** 圓在 y 以下的那一塊（太陽泡進海裡、疊到地面） */
const below = (x, y, r, at) => { const d = Math.max(-r, Math.min(r, at - y)), w = Math.sqrt(r * r - d * d); return `M${f1(x - w)} ${f1(at)}A${r} ${r} 0 ${d < 0 ? 1 : 0} 0 ${f1(x + w)} ${f1(at)}Z`; };
/** 兩個圓重疊的那一片 */
function lens(x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy); if (d >= r1 + r2 || d <= Math.abs(r1 - r2)) return '';
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, r1 * r1 - a * a)), mx = x1 + a * dx / d, my = y1 + a * dy / d, ox = -dy * hh / d, oy = dx * hh / d;
  return `M${f1(mx + ox)} ${f1(my + oy)}A${r1} ${r1} 0 0 0 ${f1(mx - ox)} ${f1(my - oy)}A${r2} ${r2} 0 0 0 ${f1(mx + ox)} ${f1(my + oy)}Z`;
}
/** 網點：一個方塊裡一排排的小圓點，愈往下（或往上）愈大 */
function dots(x, y, w, h, step, max, dir = 1, inside = () => true) {
  let d = ''; const rows = Math.floor(h / step);
  for (let j = 0; j <= rows; j++) { const r = max * (dir > 0 ? j / rows : 1 - j / rows); if (r < .35) continue; for (let i = 0; i <= w / step; i++) { const cx = x + i * step + (j % 2 ? step / 2 : 0), cy = y + j * step; if (cx > x + w || !inside(cx, cy)) continue; d += `M${f1(cx - r)} ${f1(cy)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(r * 2)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-r * 2)} 0Z`; } }
  return d;
}
const lines = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');

// ---------- 圖案 ----------
// 每一種：re＝片名裡有這些字就優先用它；lay＝片名可以放的空地 [左, 上, 寬, 高]（v 開頭是直排，b 開頭靠下對齊，r 結尾靠右）；
// draw(墨, 骰子, 放哪) 會避開片名那一塊，回傳 { art, on 片名底下的顏色, foot 最下面的顏色, ink 片名想用的顏色 }
const MOTIFS = [
  { key: 'dune', re: /沙|漠|丘|荒/, lay: { tl: [16, 14, 168, 88] }, draw([g, a, b, c], R) {
    const x = 50 + R() * 96, lit = a, dark = over(g, c), s = R() * 16;
    return { art: [box(0, 0, 200, 300, g), disc(x, 132, 26, b), cut(`M-4 ${176 + s}C40 158 84 ${150 + s} 128 172C158 187 182 188 204 180V304H-4Z`, lit), cut(`M128 172C104 196 128 214 98 232C74 247 30 246 -4 262V304H204V180C182 188 158 187 128 172Z`, dark), cut(`M98 232C132 224 168 232 204 220V304H36C52 280 74 247 98 232Z`, lit), cut(`M98 232C86 256 108 270 84 304H36C52 280 74 247 98 232Z`, over(lit, c)), cut(dots(126, 196, 78, 30, 6, 1.7, -1), lit)], on: g, foot: lit };
  } },
  { key: 'sea', re: /海|洋|浪|岸|灘|泳|藍/, lay: { tl: [16, 14, 168, 84], vr: [142, 14, 44, 146] }, draw([g, a, b, c], R, at) {
    const y = 172, r = 48 + R() * 8, x = at === 'vr' ? 62 + R() * 14 : 70 + R() * 62, sea = over(g, c), out = [box(0, 0, 200, 300, g), disc(x, y - 6, r, b), box(0, y, 200, 128, a)];
    let to = y + 5, k = 3.2; while (to < 300) { out.push(box(0, to, 200, k, sea)); const w = Math.max(10, (r - (to - y) * .34)) * (.8 + R() * .3); out.push(box(x - w, to, w * 2, k, b)); to += k + 8.4 - Math.min(5, k * .6); k *= 1.27; }
    return { art: out, on: g, foot: sea };
  } },
  { key: 'moon', re: /月|夜|晚|宵|深/, lay: { bl: [16, 194, 168, 80] }, draw([g, a, b, c, k], R) {
    const r = 86, x = 124 + R() * 20, y = 88, ground = lum(g) > .28 ? k : g, m = lum(a) > lum(b) ? a : b, sx = x - 38, sy = y - 26, face = (px, py) => Math.hypot(px - x, py - y) < r - 2.5 && Math.hypot(px - sx, py - sy) > r - 4;
    return { art: [box(0, 0, 200, 300, ground), disc(x, y, r, m), cut(dots(20, 0, 200, 180, 6.4, 2.9, 1, face), ground), box(0, 184, 200, 1.2, mix(ground, m, .4))], on: ground, foot: ground };
  } },
  { key: 'rain', re: /雨|淚|哭|傘|濕|水|庭|天氣/, lay: { tl: [16, 14, 168, 84], vl: [14, 14, 42, 200] }, draw([g, a, b, c], R, at) {
    const x = at === 'vl' ? 128 : 100 + R() * 40, y = 218, r = 58, s = over(g, c); let d = '';
    for (let i = -8; i < 30; i++) for (let j = 0; j < 7; j++) { const px = i * 11 + (j % 2) * 5.5 - j * 10, py = j * 46 + ((i * 37 + 400) % 34), x0 = px + 14; if (at === 'vl' ? x0 < 66 && py < 220 : py < 96) continue; d += `M${f1(x0)} ${f1(py)}l-8 29`; }
    const brim = (from, n, w) => lines(n, (i) => `Q${f1(from + w * (i + .5))} ${y - 13} ${f1(from + w * (i + 1))} ${y}`);
    return { art: [box(0, 0, 200, 300, g), wire(d, s, 1.5), cut(`M${x - r - 3} ${y + 1}A${r + 3} ${r + 3} 0 0 1 ${x + r + 3} ${y + 1}V304H${x - r - 3}Z`, g), wire(`M${x} ${y - 20}V272q0 9 -8 9t-8 -8`, a, 3.4), cut(`M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}${brim(x + r, 4, -r / 2)}Z`, b), cut(`M${x} ${y - r}Q${x - r * .52} ${y - r * .72} ${x - r * .5} ${y}Q${x - r * .25} ${y - 13} ${x} ${y}Q${x + r * .25} ${y - 13} ${x + r * .5} ${y}Q${x + r * .52} ${y - r * .72} ${x} ${y - r}Z`, over(b, c)), disc(x, y - r - 2, 3, a)], on: g, foot: g };
  } },
  { key: 'window', re: /窗|公寓|樓|房間|鄰|租|旅館|飯店|酒店|套房/, lay: { tl: [16, 14, 168, 66], tr: [16, 14, 168, 66] }, draw([g, a, b, c, k], R) {
    const wall = lum(g) > .3 ? mix(g, k, .74) : g, out = [box(0, 0, 200, 300, wall)], lit = [Math.floor(R() * 4), 1 + Math.floor(R() * 4)];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const on = i === lit[0] && j === lit[1], x = 16 + i * 44, y = 96 + j * 31; out.push(box(x, y, 34, 21, on ? b : mix(wall, a, .1 + .13 * R()))); if (on) out.push(cut(`M${x} ${y}h12v21h-12z`, over(b, c)), disc(x + 23, y + 12, 3.4, wall), cut(`M${x + 17} ${y + 21}q0 -6.6 6 -6.6t6 6.6z`, wall)); else if (R() < .42) out.push(box(x, y, 34, 5 + R() * 13, mix(wall, a, .3))); }
    return { art: out, on: wall, foot: wall };
  } },
  { key: 'road', re: /路|車|道|旅|途|公里|行|駛|流浪/, lay: { tl: [16, 14, 168, 96], vl: [14, 14, 54, 138] }, draw([g, a, b, c, k, w], R) {
    const y = 156, vx = 118 + R() * 30, land = lum(g) > .34 ? k : over(g, k), stripe = [0, 1, 2, 3, 4].map((i) => { const t = (i + .22) ** 1.9 / 26, u = (i + .78) ** 1.9 / 26, p = (q, s) => [vx + (78 - vx) * q + s * (1 + q * 9), y + 144 * q]; return t < 1 ? poly([p(t, -1), p(t, 1), p(Math.min(1, u), 1), p(Math.min(1, u), -1)]) : ''; }).join('');
    return { art: [box(0, 0, 200, 300, g), disc(vx, y, 33, b), box(0, y, 200, 144, land), cut(poly([[vx - 2, y], [vx + 2, y], [196, 300], [-40, 300]]), a), cut(stripe, land)], on: g, foot: a, ink: lum(g) > .34 ? k : w };
  } },
  { key: 'train', re: /站|列車|火車|鐵道|月台|電車|機場|通往/, lay: { tl: [16, 14, 168, 108], vr: [140, 14, 46, 134] }, draw([g, a, b, c, k], R) {
    const y = 168, out = [box(0, 0, 200, 300, g), wire(`M-2 134Q60 142 102 136T204 138M-2 144L204 146`, mix(g, k, .45), .9), box(0, y, 200, 84, a), box(0, y + 60, 200, 7, b)], sky = over(g, c), at = -26 - R() * 20;
    for (let i = 0; i < 5; i++) { const x = at + i * 56; out.push(cut(`M${x + 5} ${y + 13}h34a5 5 0 0 1 5 5v26a5 5 0 0 1 -5 5h-34a5 5 0 0 1 -5 -5v-26a5 5 0 0 1 5 -5z`, sky)); if (i === 2) out.push(disc(x + 26, y + 35, 6.2, b), cut(`M${x + 14} ${y + 49}q0 -11 12 -11t12 11z`, b)); }
    out.push(box(0, y + 84, 200, 5, k), box(0, y + 97, 200, 2.4, k)); for (let i = 0; i < 12; i++) out.push(box(i * 18 + 3, y + 92, 9, 3.2, mix(g, k, .6)));
    return { art: out, on: g, foot: g };
  } },
  { key: 'flower', re: /花|春|櫻|玫瑰|百合|蘭|年華|少女|女孩/, lay: { bl: [16, 196, 104, 78], vl: [14, 14, 42, 196] }, draw([g, a, b, c], R, at) {
    const x = at === 'bl' ? 122 : 134, y = 98, L = at === 'bl' ? 78 : 70, n = 7 + Math.floor(R() * 4), t0 = R() * 60, stem = over(g, c), petal = (i, len, w, fill) => svg('path', { d: `M0 0C${w} ${-len * .3} ${w} ${-len * .86} 0 ${-len}C${-w} ${-len * .86} ${-w} ${-len * .3} 0 0Z`, fill, transform: `translate(${x} ${y}) rotate(${f1(t0 + i * 360 / n)})` });
    return { art: [box(0, 0, 200, 300, g), cut(`M${x} ${y}C${x + 8} 176 ${x + 38} 226 ${x + 28} 304h7C${x + 46} 226 ${x + 15} 176 ${x + 6} ${y}Z`, stem), cut(`M${x + 30} 236C${x + 34} 206 ${x + 56} 190 ${x + 82} 186C${x + 78} 214 ${x + 56} 232 ${x + 30} 236Z`, stem), ...Array.from({ length: n }, (_, i) => petal(i, L, L * .32, a)), ...Array.from({ length: n }, (_, i) => petal(i + .5, L * .67, L * .22, over(a, b))), disc(x, y, 13, b), cut(dots(x - 9, y - 9, 18, 18, 4.4, 1.2, 1, (px, py) => Math.hypot(px - x, py - y) < 10), a)], on: g, foot: g };
  } },
  { key: 'stairs', re: /寄生|上流|階|樓梯|地下|大佛|高|塔/, lay: { tl: [16, 14, 112, 118], vl: [14, 14, 48, 206] }, draw([g, a, b, c, k], R) {
    const n = 7, sw = 200 / n, sh = 21, who = contrast(g, k) > 2.6 ? k : a; let d = 'M0 300'; for (let i = 0; i < n; i++) d += `V${f1(292 - i * sh)}H${f1((i + 1) * sw)}`;
    let s = 'M0 300'; for (let i = 0; i < n; i++) s += `V${f1(299 - i * sh * .52)}H${f1((i + 1) * sw)}`;
    const X = 5.42 * sw + 5.4, Y = 292 - 5 * sh;
    return { art: [box(0, 0, 200, 300, g), disc(X, 104, 26 + R() * 8, b), cut(d + 'V300Z', a), cut(s + 'V300Z', over(a, c)), cut(`M${f1(X - 5.6)} ${Y}v-24a5.6 5.6 0 0 1 11.2 0v24z`, who), disc(X, Y - 36, 4.8, who)], on: g, foot: over(a, c) };
  } },
  { key: 'stars', re: /星|宇宙|銀河|太空|異星|流星|地心|效應/, lay: { bl: [16, 206, 168, 68], vl: [14, 14, 40, 182] }, draw([g, a, b, c, k], R, at) {
    const sky = lum(g) > .28 ? k : g, x0 = at === 'vl' ? 68 : 22, span = (184 - x0) / 4, pts = Array.from({ length: 8 }, (_, i) => [x0 + (i % 4) * span + R() * span * .55, 28 + Math.floor(i / 4) * 76 + R() * 50]), star = ([x, y], r) => `M${f1(x)} ${f1(y - r)}L${f1(x + r * .2)} ${f1(y - r * .2)}L${f1(x + r)} ${f1(y)}L${f1(x + r * .2)} ${f1(y + r * .2)}L${f1(x)} ${f1(y + r)}L${f1(x - r * .2)} ${f1(y + r * .2)}L${f1(x - r)} ${f1(y)}L${f1(x - r * .2)} ${f1(y - r * .2)}Z`;
    const dust = lines(46, () => { const r = .5 + R() * .9, x = R() * 200, y = R() * 190; return `M${f1(x - r)} ${f1(y)}a${f1(r)} ${f1(r)} 0 1 0 ${f1(r * 2)} 0a${f1(r)} ${f1(r)} 0 1 0 ${f1(-r * 2)} 0Z`; });
    return { art: [box(0, 0, 200, 300, sky), cut(dust, mix(sky, a, .5)), wire('M' + pts.map((p) => p.map(f1).join(' ')).join('L'), mix(sky, a, .5), .9), cut(pts.map((p, i) => star(p, i === 2 ? 21 : 5 + R() * 6)).join(''), a), cut(star(pts[5], 14), b), box(0, 197, 200, 1.2, mix(sky, a, .5))], on: sky, foot: sky };
  } },
  { key: 'two', re: /愛|戀|情|兩|之間|婚|樂來越|擁|吻|之前|我們|前任|你的名字|和|與/, lay: { bl: [16, 206, 168, 68], tl: [16, 14, 168, 72] }, draw([g, a, b, c], R, at) {
    const mid = at === 'tl' ? 190 : 106, how = R(), r1 = 44 + R() * 22, r2 = 100 - r1 + R() * 10, gap = (r1 + r2) * (.6 + R() * .24), t = how < .34 ? 0 : how < .67 ? .62 : -.8, dx = Math.cos(t) * gap / 2, dy = Math.sin(t) * gap / 2, x1 = 100 - dx, y1 = mid - dy, x2 = 100 + dx, y2 = mid + dy;
    return { art: [box(0, 0, 200, 300, g), disc(x1, y1, r1, a), disc(x2, y2, r2, b), cut(lens(x1, y1, r1, x2, y2, r2), over(a, b)), how > .8 && wire(`M-2 ${f1(mid)}H202`, over(g, c), 1.2)].filter(Boolean), on: g, foot: g };
  } },
  { key: 'letter', re: /信|情書|郵|紙|書店/, lay: { tl: [16, 14, 168, 84], bl: [16, 206, 168, 68] }, draw([g, a, b, c, k], R, at) {
    const y = at === 'tl' ? 126 : 48, w = 140, hh = 94, x = 30, t = (R() - .5) * 9, G = (...n) => svg('g', { transform: `rotate(${f1(t)} 100 ${y + 48})` }, n);
    return { art: [box(0, 0, 200, 300, g), G(box(x + 5, y + 6, w, hh, over(g, c)), box(x, y, w, hh, a), cut(poly([[x, y], [x + w / 2, y + 56], [x + w, y]]), over(a, c)), cut(poly([[x + 4, y], [x + w / 2, y + 50], [x + w - 4, y]]), mix(a, '#FFFFFF', .35)), disc(x + w / 2, y + 51, 10, b)), cut(lines(4, (i) => `M${128 + i * 0} ${y + hh + 20 + i * 7}h52v2h-52z`), over(g, c))], on: g, foot: g };   /* lint-ok 內容美術 */
  } },
  { key: 'chair', re: /家|父|母|爸|媽|老|等|物語|兒|孩子|祖|日記/, lay: { tl: [16, 14, 104, 120], vl: [14, 14, 44, 184] }, draw([g, a, b, c, k], R) {
    const fl = 206, sh = over(g, c), x = 112 + R() * 14, floor = mix(g, a, .24), wood = contrast(k, g) > 1.7 ? k : over(a, c), day = R();
    const sky = day < .4 ? [box(130, 34, 48, 64, b), box(153, 34, 2, 64, g), box(130, 65, 48, 2, g)] : day < .7 ? [box(151, 0, 1.6, 44, wood), cut('M130 68C130 52 140 44 152 44S174 52 174 68Z', b), disc(152, 70, 5, a)] : [box(128, 30, 52, 66, wood), box(132, 34, 44, 58, a), disc(154, 58, 12, b), cut('M132 92V80C142 70 150 74 158 78S172 82 176 76V92Z', over(b, c))];   // 窗、燈、牆上的畫
    return { art: [box(0, 0, 200, 300, g), box(0, fl, 200, 94, floor), ...sky, cut(poly([[x - 2, 256], [x + 42, 256], [x - 40, 300], [x - 96, 300]]), sh),
      box(x, 158, 5, 100, wood), box(x + 36, 214, 4.6, 44, wood), box(x, 212, 41, 6.4, wood), cut(`M${x} 158h30v6h-30zM${x} 174h30v5h-30zM${x} 190h30v5h-30zM${x + 26} 158h4.6v56h-4.6z`, wood)], on: g, foot: floor };
  } },
  { key: 'door', re: /鬼|咒|怪|靈|屍|返校|禁|祕|秘|密|暗|黑/, lay: { tl: [16, 14, 82, 150], vl: [14, 14, 60, 200] }, draw([g, a, b, c, k], R) {
    const wall = lum(g) > .2 ? k : g, x = 122, w = 40 + R() * 10, lit = mix(wall, a, .82), p = x + w * .56;
    return { art: [box(0, 0, 200, 300, wall), box(x, 62, w, 158, lit), cut(poly([[x, 62], [x - 20, 52], [x - 20, 234], [x, 220]]), mix(wall, a, .24)), cut(poly([[x, 220], [x + w, 220], [x + w - 44, 300], [x - 108, 300]]), mix(wall, a, .46)), disc(p, 164, 7, wall), cut(`M${p - 10} 220v-32q0 -14 10 -14t10 14v32z`, wall), cut(poly([[p - 10, 220], [p + 10, 220], [p - 44, 300], [p - 84, 300]]), wall), disc(x - 15, 150, 2, b)], on: wall, foot: wall, ink: a };
  } },
  { key: 'birds', re: /鳥|飛|翅|自由|天空|鷹|雁|鴿|蟬/, lay: { bl: [16, 196, 168, 78] }, draw([g, a, b, c], R) {
    const wing = (x, y, s, t, f) => svg('path', { d: 'M0 0C-14 -13 -30 -15 -42 -7C-28 -7 -16 0 -6 10C-3 14 3 14 6 10C16 0 28 -7 42 -7C30 -15 14 -13 0 0Z', fill: f, transform: `translate(${f1(x)} ${f1(y)}) rotate(${f1(t)}) scale(${f1(s)})` });
    return { art: [box(0, 0, 200, 300, g), disc(62 + R() * 30, 74, 40, c), ...Array.from({ length: 7 }, (_, i) => { const t = i / 6; return wing(176 - t * 142 + R() * 10, 44 + t * 104 + Math.sin(t * 4) * 16, .42 + (1 - Math.abs(t - .4)) * .62, -18 + R() * 16, i === 2 ? b : a); })], on: g, foot: g };
  } },
  { key: 'fish', re: /魚|鯨|水形|鮫|潛|釣/, lay: { tl: [16, 14, 168, 84] }, draw([g, a, b], R) {
    const fish = (x, y, s, dir, f) => [svg('path', { d: 'M-26 0C-14 -13 10 -13 24 -1L36 -10V10L24 1C10 13 -14 13 -26 0Z', fill: f, transform: `translate(${f1(x)} ${f1(y)}) scale(${s * dir} ${s})` }), svg('circle', { cx: f1(x - 13 * s * dir), cy: f1(y - 2.4 * s), r: f1(1.8 * s), fill: g })], odd = [1, 2 + Math.floor(R() * 2)], out = [box(0, 0, 200, 300, g)];
    for (let j = 0; j < 5; j++) for (let i = -1; i < 4; i++) { const o = i === odd[0] && j === odd[1]; out.push(...fish(30 + i * 62 + (j % 2) * 30, 122 + j * 32, .74, o ? -1 : 1, o ? b : a)); }
    return { art: out, on: g, foot: g };
  } },
  { key: 'forest', re: /森|林|樹|木|竹|野|獸|綠/, lay: { vr: [112, 16, 46, 184], bl: [16, 244, 168, 32] }, draw([g, a, b, c, k], R, at) {
    const day = lum(g) > .3, near = day ? k : over(g, k), far = mix(g, a, .3), out = [box(0, 0, 200, 300, g), at === 'vr' ? null : disc(134, 92, 28, b)]; let x = -4;
    while (x < 200) { const w = 3 + R() * 5; if (at !== 'vr' || x + w < 106 || x > 164) out.push(box(x, 0, w, 236, far)); x += w + 9 + R() * 11; } x = 6;
    while (x < 200) { const w = 9 + R() * 12; if (x + w < 104 || x > 164) out.push(cut(poly([[x, 0], [x + w * .8, 0], [x + w, 250], [x - 3, 250]]), near)); x += w + 20 + R() * 20; }
    out.push(at === 'vr' ? disc(135, 236, 17, b) : null, box(0, 236, 200, 64, near));
    return { art: out.filter(Boolean), on: at === 'vr' ? g : near, foot: near };
  } },
  { key: 'peaks', re: /山|峰|嶺|谷|高原|雪|冰|北|極|登/, lay: { tl: [16, 14, 168, 76], vr: [146, 14, 40, 128] }, draw([g, a, b, c], R, at) {
    const p = [[-30, 300, 62 + R() * 14, 142, 176, 300], [70, 300, 152, 170 + R() * 14, 260, 300]], tri = (q) => poly([[q[0], q[1]], [q[2], q[3]], [q[4], q[5]]]), cap = (q, t) => { const L = [q[2] + (q[0] - q[2]) * t, q[3] + (q[1] - q[3]) * t], Z = [q[2] + (q[4] - q[2]) * t, q[3] + (q[5] - q[3]) * t]; return poly([[q[2], q[3]], Z, [q[2] + (Z[0] - q[2]) * .45, Z[1] - 7], [q[2] + 2, Z[1] + 5], [L[0] + (q[2] - L[0]) * .5, L[1] - 8], L]); };
    return { art: [box(0, 0, 200, 300, g), disc(at === 'vr' ? 118 : 150, at === 'vr' ? 92 : 116, 20, b), cut(tri(p[0]), a), cut(tri(p[1]), over(a, c)), cut(cap(p[0], .3), mix(g, '#FFFFFF', .5)), cut(cap(p[1], .28), mix(g, '#FFFFFF', .32))], on: g, foot: over(a, c) };   /* lint-ok 內容美術 */
  } },
  { key: 'city', re: /城|市|東京|台北|香港|重慶|巴黎|紐約|柏林|首爾|街|巷|大樓|都會/, lay: { tl: [16, 14, 168, 88], vr: [146, 14, 40, 132] }, draw([g, a, b, c, k], R, at) {
    const out = [box(0, 0, 200, 300, g), disc(at === 'vr' ? 50 + R() * 40 : 54 + R() * 90, 140, 25, b)], back = over(g, c), front = lum(g) > .3 ? k : a; let x = -8;
    while (x < 200) { const w = 16 + R() * 18, t = 156 + R() * 44; out.push(box(x, t, w, 300 - t, back)); x += w + 1; } x = -4;
    while (x < 200) { const w = 24 + R() * 20, t = 196 + R() * 50, seen = []; for (let wy = t + 9; wy < 268; wy += 10) for (let wx = x + 5; wx < x + w - 6; wx += 8.4) if (R() < .4) seen.push(`M${f1(wx)} ${f1(wy)}h4v5h-4z`); out.push(box(x, t, w, 300 - t, front), cut(seen.join(''), R() < .3 ? b : mix(front, g, .55))); x += w + 2.4; }
    out.push(box(0, 276, 200, 24, front));
    return { art: out, on: g, foot: front };
  } },
  { key: 'rings', re: /記憶|憶|時|迴|輪|夢|全面|奇異|再|無限|啟動|完美|重生|重返|重來/, lay: { bl: [16, 200, 168, 74], tl: [16, 14, 168, 78] }, draw([g, a, b], R, at) {
    const x = 100 + (R() - .5) * 14, y = at === 'tl' ? 196 : 100, out = [box(0, 0, 200, 300, g)], n = 8, dx = (R() - .5) * 8, dy = (at === 'tl' ? -1 : 1) * (2 + R() * 3); for (let i = 0; i < n; i++) out.push(disc(x + dx * i * .8, y + dy * i * .8, 88 - i * 11, i === n - 1 ? b : i % 2 ? g : a));
    return { art: out, on: g, foot: g };
  } },
  { key: 'bowl', re: /食|飯|麵|茶|咖啡|廚|餐|味|酒|吃|飲|湯|店|蜜|巧克力/, lay: { tl: [16, 14, 168, 90], vl: [14, 14, 40, 184] }, draw([g, a, b, c], R, at) {
    const x = at === 'vl' ? 124 : 108, y = 206, w = 62, steam = (sx, k) => wire(`M${sx} ${y - 24}C${sx - 14 * k} ${y - 42} ${sx + 15 * k} ${y - 56} ${sx} ${y - 78}`, mix(g, a, .62), 4.6);
    return { art: [box(0, 0, 200, 300, g), box(0, 262, 200, 38, over(g, c)), steam(x - 20, 1), steam(x + 2, -1), steam(x + 24, .8), cut(`M${x + 16} ${y - 13}l62 -44l4.4 5.4l-60 43zM${x + 32} ${y - 9}l58 -31l3.6 6l-56 31z`, over(a, c)), cut(`M${x - w} ${y}h${w * 2}C${x + w} ${y + 34} ${x + 34} ${y + 54} ${x + 22} ${y + 56}h-44C${x - 34} ${y + 54} ${x - w} ${y + 34} ${x - w} ${y}Z`, a), cut(`M${x - w} ${y}h${w * 2}q-1 8 -4 15h${-w * 2 + 8}q-3 -7 -4 -15z`, b), box(x - 19, y + 55, 38, 6, over(a, c))], on: g, foot: over(g, c) };
  } },
  { key: 'eye', re: /眼|看|窺|監|視|目|見|臉|畫像|肖像|鏡|推拿/, lay: { bl: [16, 196, 168, 78], tl: [16, 14, 168, 84] }, draw([g, a, b, c, k], R, at) {
    const y = at === 'tl' ? 202 : 124, w = 86, hh = 46, lid = (o) => `M${100 - w} ${y + o}Q100 ${y - hh * 2 + o} ${100 + w} ${y + o}`, rays = lines(13, (i) => { const t = (-68 + i * 11.3) * Math.PI / 180, r1 = 66, r2 = 80 + (i % 2) * 9; return `M${f1(100 + Math.sin(t) * r1 * 1.2)} ${f1(y - Math.cos(t) * r1 * .86)}L${f1(100 + Math.sin(t) * r2 * 1.24)} ${f1(y - Math.cos(t) * r2 * .9)}`; });
    return { art: [box(0, 0, 200, 300, g), cut(lid(0) + `Q100 ${y + hh * 2} ${100 - w} ${y}Z`, a), disc(100, y, 40, b), disc(100, y, 19, k), disc(110, y - 12, 6, a), wire(rays, over(g, c), 3)], on: g, foot: g };
  } },
  { key: 'blade', re: /刀|刃|劍|劍客|武|俠|戰士|決鬥/, lay: { bl: [16, 206, 104, 68], vl: [14, 14, 44, 236] }, draw([g, a, b, c, k], R) {
    const x = 132 + R() * 12;
    return { art: [box(0, 0, 200, 300, g), disc(x - 6, 92, 48, b), cut(`M${x} 12C${x + 10} 30 ${x + 12} 60 ${x + 12} 214h-20C${x - 8} 80 ${x - 6} 34 ${x} 12Z`, a), cut(`M${x} 12C${x + 10} 30 ${x + 12} 60 ${x + 12} 214h-9C${x + 3} 80 ${x + 4} 34 ${x} 12Z`, over(a, c)), box(x - 17, 214, 38, 7, k), box(x - 6, 221, 16, 66, over(g, k)), ...[232, 246, 260, 274].map((y) => cut(poly([[x - 6, y - 4], [x + 10, y + 2], [x + 10, y + 6], [x - 6, y]]), b))], on: g, foot: g };
  } },
  { key: 'bars', re: /殺|罪|兇|案|警|無間|追|謎|賊|槍|戰|敵|事件|盜|復仇|麥斯|人魔|瘋/, lay: { bl: [16, 206, 168, 68], br: [16, 206, 168, 68] }, draw([g, a, b, c, k], R) {
    const out = [box(0, 0, 200, 300, g)], n = 6, main = contrast(g, a) > contrast(g, k) ? a : k, hot = 1 + Math.floor(R() * 4); let x = -6;
    for (let i = 0; i < n; i++) { const w = 22 + R() * 17, d = 80 + R() * 104, s = (R() - .5) * 13, t = (R() - .5) * 13; out.push(cut(poly([[x, 0], [x + w, 0], [x + w + s, d + t], [x + s, d]]), i === hot ? b : main)); x += w + 3.6; }
    return { art: out, on: g, foot: g };
  } },
  { key: 'boat', re: /船|河|江|湖|漂|島|港|渡/, lay: { tl: [16, 14, 168, 78], vr: [146, 14, 40, 150] }, draw([g, a, b, c], R, at) {
    const x = at === 'vr' ? 74 : 70 + R() * 40, y = 214, water = over(g, c), w = (o) => 'M-4 ' + o + lines(9, () => 'q6.5 -7 13 0t13 0');
    return { art: [box(0, 0, 200, 300, g), disc(at === 'vr' ? 44 : 150, 124, 24, b), box(0, y + 8, 200, 92, water), cut(poly([[x - 44, y - 4], [x + 48, y - 4], [x + 28, y + 17], [x - 26, y + 17]]), a), cut(poly([[x + 2, y - 8], [x + 2, y - 72], [x + 36, y - 8]]), a), cut(poly([[x - 2, y - 8], [x - 2, y - 56], [x - 26, y - 8]]), over(a, b)), ...[y + 30, y + 44, y + 58].map((o) => wire(w(o), mix(water, g, .5), 1.6))], on: g, foot: water };
  } },
  { key: 'flame', re: /火|燃|焰|炎|燒|熱|紅|怒|奧本/, lay: { bl: [16, 200, 168, 74], tl: [16, 14, 168, 82] }, draw([g, a, b, c], R, at) {
    const F = (s, f, dx = 0) => svg('path', { d: 'M0 0C-42 -10 -50 -52 -30 -84C-25 -70 -18 -64 -10 -62C-20 -98 -2 -128 18 -146C16 -116 30 -102 38 -82C42 -90 42 -98 40 -106C62 -78 60 -14 0 0Z', fill: f, transform: `translate(${100 + dx} ${at === 'tl' ? 276 : 188}) scale(${s})` });
    return { art: [box(0, 0, 200, 300, g), F(1.08, a), F(.72, b, R() * 6 - 3), F(.38, over(b, c), 2)], on: g, foot: g };
  } },
  { key: 'record', re: /樂|歌|琴|音|舞|爵士|唱|聲|曲|弦/, lay: { tl: [16, 14, 168, 72], bl: [16, 202, 168, 72] }, draw([g, a, b, c, k], R, at) {
    const cx = 100, cy = at === 'tl' ? 188 : 104, out = [box(0, 0, 200, 300, g), disc(cx, cy, 86, k)]; for (const r of [76, 66, 57, 48, 40]) out.push(svg('circle', { cx, cy, r, fill: 'none', stroke: mix(k, a, .26), 'stroke-width': .9 }));
    const t = R() * 6, ray = (u) => cut(`M${cx} ${cy}L${f1(cx + 86 * Math.cos(u))} ${f1(cy + 86 * Math.sin(u))}A86 86 0 0 1 ${f1(cx + 86 * Math.cos(u + .4))} ${f1(cy + 86 * Math.sin(u + .4))}Z`, mix(k, a, .16)); out.push(ray(t), ray(t + Math.PI), disc(cx, cy, 29, b), disc(cx, cy, 4, g));
    return { art: out, on: g, foot: g };
  } },
  { key: 'sun', re: /日|陽|光|晨|夏|晴|早|幸福|青春|少年|明天/, lay: { tl: [16, 14, 168, 82], bl: [16, 204, 168, 70] }, draw([g, a, b, c], R, at) {
    const x = 60 + R() * 80, y = at === 'tl' ? 180 : 102, r = at === 'tl' ? 74 : 78;
    return { art: [box(0, 0, 200, 300, g), disc(x, y, r, a), box(0, y + 8, 200, 34, b), cut(below(x, y, r, y + 8), over(a, b)), box(0, y + 42, 200, 90, g), cut(dots(0, y + 50, 200, at === 'tl' ? 80 : 38, 8, 2.6, -1), over(g, c))], on: g, foot: g };
  } },
  { key: 'planes', re: null, lay: { tl: [16, 14, 168, 78], bl: [16, 204, 168, 70] }, draw([g, a, b, c], R, at) {   // 沒有對到字：抽象的色塊
    const x = 74 + R() * 40, y = at === 'tl' ? 182 : 94, t = R() * 40 - 20;
    return { art: [box(0, 0, 200, 300, g), svg('rect', { x: f1(x - 46), y: f1(y - 60), width: 92, height: 122, fill: a, transform: `rotate(${f1(t)} ${f1(x)} ${f1(y)})` }), disc(x + 42, y + 34, 42, b), svg('rect', { x: f1(x - 74), y: f1(y + 68), width: 104, height: 8, fill: over(g, c), transform: `rotate(${f1(-t * .6)} ${f1(x)} ${f1(y)})` })], on: g, foot: g };
  } },
  { key: 'arcs', re: null, lay: { tl: [16, 14, 168, 84], bl: [16, 188, 168, 86] }, draw([g, a, b, c], R, at) {
    const out = [box(0, 0, 200, 300, g)], cs = [a, a, b, over(g, c), over(a, c)], s = 50, y0 = at === 'tl' ? 116 : 22; for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const x = i * s, y = y0 + j * s, k = Math.floor(R() * 5), f = cs[Math.floor(R() * cs.length)]; if (k === 4) continue; out.push(cut([`M${x} ${y}h${s}A${s} ${s} 0 0 1 ${x} ${y + s}Z`, `M${x + s} ${y}v${s}A${s} ${s} 0 0 1 ${x} ${y}Z`, `M${x} ${y + s}v${-s}A${s} ${s} 0 0 1 ${x + s} ${y + s}Z`, `M${x + s} ${y + s}h${-s}A${s} ${s} 0 0 1 ${x + s} ${y}Z`][k], f)); }
    return { art: out, on: g, foot: g };
  } },
  { key: 'stripes', re: null, lay: { tl: [16, 14, 168, 84], bl: [16, 200, 168, 74] }, draw([g, a, b, c], R, at) {
    const out = [box(0, 0, 200, 300, g)], y0 = at === 'tl' ? 122 : 18, x = 58 + R() * 84, r = 50; let y = y0, i = 0; while (y < y0 + 160) { const k = 3 + i * 2.1; out.push(box(0, y, 200, k, a)); const dy = Math.abs(y + k / 2 - y0 - 78); if (dy < r) { const w = Math.sqrt(r * r - dy * dy); out.push(box(x - w, y, w * 2, k, b)); } y += k + 7.5; i++; }
    return { art: out, on: g, foot: g };
  } }
];

// ---------- 片名 ----------
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/, em = (c) => (/[\u2e80-\uffe6]/.test(c) ? 1 : /[MWmw@]/.test(c) ? .86 : /[A-Z0-9]/.test(c) ? .62 : /[ilI.,'!| ]/.test(c) ? .3 : .5);
const wid = (t) => [...t].reduce((n, c) => n + em(c), 0);
/** 主標題與副標題：冒號、破折號、空格前後 */
function parts(title) {
  const t = String(title || '').replace(/[《》「」『』]/g, '').trim() || '無題', m = /^(.{1,14}?)\s*[：:－–—|｜]\s*(.+)$/.exec(t); if (m) return [m[1], m[2]];
  const c = /^([\x20-\x7e'’]{4,})\s+([^\x00-\x7f].*)$/.exec(t); if (c) return [c[2], c[1]];                    // 「Perfect Days 我的完美日常」：中文當主標題
  const d = /^([^\x00-\x7f]\S*)\s+(\S.*)$/.exec(t); return d ? [d[1], d[2]] : [t, ''];
}
/** 平均分成 n 行；外文照單字分 */
function split(t, n) {
  if (CJK.test(t)) { const all = t.match(/[\x21-\x7e]+|\S/g) || [], per = wid(all.join('')) / n, out = ['']; for (const x of all) { const l = out[out.length - 1]; if (l && out.length < n && wid(l + x) > per + .51) out.push(x); else out[out.length - 1] = l + x; } return out; }   // 「18x2」不拆開
  const w = t.split(/\s+/), most = Math.max(wid(t) / n, ...w.map(wid)) * 1.12, out = ['']; for (const x of w) { const l = out[out.length - 1]; if (l && wid(l + ' ' + x) > most) out.push(x); else out[out.length - 1] = l ? l + ' ' + x : x; } return out;
}
const FONT = 'var(--serif, serif)', LATIN = "'WarmthLatin', Georgia, serif";
const word = (t, x, y, size, fill, o = {}) => svg('text', { x: f1(x), y: f1(y), 'font-size': f1(size), fill, 'font-family': o.latin ? LATIN : FONT, 'font-weight': o.w || 700, 'text-anchor': o.a, 'letter-spacing': o.s, textLength: o.fit, lengthAdjust: o.fit ? 'spacingAndGlyphs' : undefined }, t);
/** 直排：一個字一個字放，長音與破折號轉過來 */
const column = (t, x, y, size, fill, gap = 1.04) => [...t].map((c, i) => (/[ー—–~～…\-]/.test(c) ? svg('text', { x: 0, y: 0, 'font-size': f1(size), fill, 'font-family': FONT, 'font-weight': 700, 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `translate(${f1(x + size / 2)} ${f1(y + size * gap * i + size / 2)}) rotate(90)` }, c) : word(c, x + size / 2, y + size * gap * i + size * .88, size, fill, { a: 'middle' })));
/** 片名在這塊空地裡最大能排多大：{ size, ls }（ls＝一行一行或一欄一欄） */
function fit([main, sub], at, [, , W, H]) {
  const n = [...main].length, up = CJK.test(main), top = n <= 2 ? 86 : n === 3 ? 58 : up ? 48 : 36; let best = null;
  if (at[0] === 'v') {
    if (!up || /[\x21-\x7e]{2}/.test(main)) return null;
    for (let c = 1; c <= 3; c++) { const ls = split(main, c), size = Math.min(top, H / (Math.max(...ls.map((l) => [...l].length)) * 1.04), (W - (sub ? 14 : 0)) / (1 + (ls.length - 1) * 1.16)); if (!best || size > best.size * 1.08) best = { size, ls }; }
    return best;
  }
  const h = H - (sub ? 18 : 0); for (let c = 1; c <= 4; c++) { const ls = split(main, c), size = Math.min(top, W / Math.max(...ls.map(wid)), h / (ls.length * 1.1)); if (!best || size > best.size * 1.06) best = { size, ls }; }
  return best;
}
/** 把片名排進去。回傳節點 */
function set(at, [x, y, W, H], { size, ls }, sub, ink, soft) {
  const out = [], right = at[1] === 'r';
  if (at[0] === 'v') {
    const step = size * 1.16; ls.forEach((l, i) => out.push(column(l, right ? x + W - size - i * step : x + (ls.length - 1 - i) * step, y + 2, size, ink)));
    if (sub) { const s = 9.4, sx = right ? x + W - (ls.length - 1) * step - size - s - 6 : x + (ls.length - 1) * step + size + 5; out.push(CJK.test(sub) ? column([...sub].slice(0, 16).join(''), sx, y + 4, s, soft, 1.16) : svg('text', { 'font-size': 10.4, fill: soft, 'font-family': LATIN, 'font-weight': 500, 'letter-spacing': .6, transform: `translate(${f1(sx)} ${y + 4}) rotate(90)` }, sub.slice(0, 34))); }
    return out;
  }
  const lead = size * (CJK.test(ls[0]) ? 1.08 : 1.02), tall = ls.length * lead + (sub ? 18 : 0), tx = right ? x + W : x; let ty = at[0] === 'b' ? y + H - tall : y;
  for (const l of ls) { out.push(word(l, tx, ty + size * .88, size, ink, { a: right ? 'end' : undefined })); ty += lead; }
  if (sub) { const s = CJK.test(sub) ? 10.4 : 12; out.push(word(sub, tx, ty + 12, s, soft, { a: right ? 'end' : undefined, latin: !CJK.test(sub), w: 500, s: .4, fit: wid(sub) * s > W ? W : undefined })); }
  return out;
}

const memo = new Map();
/** 這部片子的海報用哪個圖案、哪組墨、片名放哪 */
export function plan(film) {
  const title = String(film.title || ''), art = +film.art || 0, key = title + '/' + art; if (memo.has(key)) return memo.get(key);
  const s = seedOf(title), by = (salt) => (a, b) => seedOf(title + a.key + salt) - seedOf(title + b.key + salt), hits = MOTIFS.filter((m) => m.re?.test(title)).sort(by('a')), plain = MOTIFS.filter((m) => !m.re).sort(by('b')), rest = MOTIFS.filter((m) => m.re && !hits.includes(m)).sort(by('c'));
  const order = [...hits, ...plain, ...rest], m = order[art % order.length];   // 換一張：先換完對得到片名的圖案，再換抽象的，最後是其他的
  const pal = INKS[(s + art * 5) % INKS.length], R = dice(s ^ Math.imul(art + 1, 2654435761)), t = parts(title), spots = Object.entries(m.lay).map(([at, zone]) => ({ at, zone, f: fit(t, at, zone) })).filter((x) => x.f), top = Math.max(...spots.map((x) => x.f.size)), good = spots.filter((x) => x.f.size > top * .72), spot = good[Math.floor(R() * good.length)];
  const x = m.draw(pal, R, spot.at), inks = [pal[5], pal[4], pal[1]], best = x.ink && contrast(x.ink, x.on) > 4 ? x.ink : inks.map((c) => [c, contrast(c, x.on)]).sort((a, b) => b[1] - a[1])[0][0], foot = [pal[5], pal[4]].sort((a, b) => contrast(b, x.foot) - contrast(a, x.foot))[0];
  const out = { ...x, ...spot, sub: t[1], key: m.key, ink: best, footInk: foot, pal }; memo.set(key, out); if (memo.size > 600) memo.delete(memo.keys().next().value);
  return out;
}
/** 片子那一頁的底色、票根的紙：{ bg, ink, soft（小字，對比仍夠）, hot }；css() 直接給 style 用 */
export function tint(film) {
  const p = plan(film).pal, ink = contrast(p[5], p[0]) > contrast(p[4], p[0]) ? p[5] : p[4]; let soft = ink; for (const k of [.32, .24, .16, .08]) { const c = mix(ink, p[0], k); if (contrast(c, p[0]) >= 5) { soft = c; break; } }
  return { bg: p[0], ink, soft, hot: p[2], css: { '--bg': p[0], '--fg': ink, '--soft': soft, '--hot': p[2] } };
}
/** 一張海報。o.class 給外框；o.small（縮圖）不印最底下那行；o.bare 只有圖，沒有字 */
export function poster(film, o = {}) {
  const p = plan(film), line = [film.by, film.y].filter(Boolean).join('  ');
  return svg('svg', { class: o.class, viewBox: '0 0 200 300', 'aria-hidden': 'true', 'data-so': '', 'data-no-hans': '', preserveAspectRatio: 'xMidYMid slice' }, p.art.map((n) => n.cloneNode(true)), !o.bare && set(p.at, p.zone, p.f, p.sub, p.ink, mix(p.ink, p.on, .16)),
    line && !o.small && !o.bare && svg('text', { x: 16, y: 288, 'font-size': 8.6, fill: p.footInk, 'font-family': "'WarmthLatin', " + FONT, 'font-weight': 600, 'letter-spacing': .5, textLength: wid(line) * 9 > 168 ? 168 : undefined, lengthAdjust: 'spacingAndGlyphs' }, line));
}
