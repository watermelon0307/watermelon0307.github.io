// 紙膠帶與相框。都是純函式：給寬高，回 SVG 字串或外框路徑，畫面和匯出用同一份。
import { f, rng, svg, uid, poly, rrect, circ, seedOf, tornEdge } from './draw.mjs';

// ── 紙膠帶 ──
// draw(w, h, c, c2) 畫花樣；o 是整條的透明度（紙膠帶會透出底下的紙）
const rep = (w, s, fn) => Array.from({ length: Math.ceil(w / s) + 1 }, (_, i) => fn(i * s, i)).join('');
const P = (d, c, w = 1, more = '') => `<path d="${d}" stroke="${c}" stroke-width="${w}" ${more}/>`, F = (d, c, o = 1) => `<path d="${d}" fill="${c}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const leaf = (x, y, k, r) => `<path d="M0 0C3-5 10-5 13 0C10 5 3 5 0 0" transform="translate(${f(x)} ${f(y)}) rotate(${r}) scale(${k})"/>`;
const star5 = (x, y, r) => poly(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.46 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }));
const heart = (x, y, k) => `M${f(x)} ${f(y + 3.6 * k)}C${f(x - 6 * k)} ${f(y - 0.6 * k)} ${f(x - 4 * k)} ${f(y - 5.4 * k)} ${f(x)} ${f(y - 2 * k)}C${f(x + 4 * k)} ${f(y - 5.4 * k)} ${f(x + 6 * k)} ${f(y - 0.6 * k)} ${f(x)} ${f(y + 3.6 * k)}Z`;
export const TAPES = [
  { id: 'cream-plain', name: '奶油', c: '#F4E2B4' }, { id: 'matcha-plain', name: '抹茶', c: '#C9D6AE' }, { id: 'berry-plain', name: '莓粉', c: '#F3C3C7' }, { id: 'taro-plain', name: '芋紫', c: '#CFC6EA' }, { id: 'sea-plain', name: '海藍', c: '#BBD8E6' },
  { id: 'kraft', name: '牛皮', c: '#CFAE82', o: 0.94, draw: (w, h) => rep(w, 5, (x, i) => P(`M${x} 0V${h}`, '#8E6B40', 0.5, `opacity="${i % 3 ? 0.08 : 0.2}"`)) },
  { id: 'clear', name: '透明', c: '#F4F6F4', o: 0.5, draw: (w, h) => F(`M0 1.5H${w}V${f(h * 0.3)}H0Z`, '#fff', 0.7) + P(`M0 .6H${w}M0 ${h - 0.6}H${w}`, '#B9C2C2', 0.5) },
  { id: 'cream-line', name: '細橫條', c: '#FBF3DC', c2: '#DDB458', draw: (w, h, c, k) => P([0.2, 0.36, 0.64, 0.8].map((t) => `M0 ${f(h * t)}H${w}`).join(''), k, 0.9) },
  { id: 'sea-line', name: '藍直條', c: '#EDF6FA', c2: '#7FB3CE', draw: (w, h, c, k) => rep(w, 7, (x) => P(`M${x + 3} 0V${h}`, k, 1.5)) },
  { id: 'caramel-line', name: '斜紋', c: '#F2E2CA', c2: '#C08A56', draw: (w, h, c, k) => rep(w + h, 9, (x) => P(`M${x} 0L${x - h} ${h}`, k, 2.4)) },
  { id: 'taro-dot', name: '紫圓點', c: '#D8D0EF', c2: '#FFFFFF', draw: (w, h, c, k) => rep(w, 10, (x, i) => F(circ(x + 3, i % 2 ? h * 0.72 : h * 0.28, 1.9), k)) },
  { id: 'gingham-pink', name: '粉格', c: '#FFF3F3', c2: '#E8929B', draw: (w, h, c, k) => rep(w, 8, (x, i) => (i % 2 ? '' : F(`M${x} 0h8v${h}h-8Z`, k, 0.45))) + [0, 2].map((j) => F(`M0 ${f((h / 4) * j)}H${w}v${f(h / 4)}H0Z`, k, 0.45)).join('') },
  { id: 'grid-gray', name: '灰細格', c: '#FAF8F3', c2: '#B9B2A6', draw: (w, h, c, k) => rep(w, 5, (x) => P(`M${x} 0V${h}`, k, 0.5)) + P([1, 2, 3].map((j) => `M0 ${f((h / 4) * j)}H${w}`).join(''), k, 0.5) },
  { id: 'heart', name: '小愛心', c: '#FDEBEB', c2: '#E07883', draw: (w, h, c, k) => rep(w, 14, (x) => F(heart(x + 7, h / 2, 0.82), k)) },
  { id: 'berry-flower', name: '小碎花', c: '#FFF6EF', c2: '#E79AA0', draw: (w, h, c, k) => rep(w, 17, (x, i) => { const y = i % 2 ? h * 0.66 : h * 0.34; return F([0, 72, 144, 216, 288].map((a) => circ(x + 8 + Math.sin((a * Math.PI) / 180) * 2.5, y - Math.cos((a * Math.PI) / 180) * 2.5, 1.75)).join(''), k) + F(circ(x + 8, y, 1.2), '#F2C765') + `<g fill="#9DB07E">${leaf(x + 12, y + 3, 0.34, 30)}</g>`; }) },
  { id: 'lace', name: '蕾絲', c: '#FFFFFF', o: 0.96, lace: true },
  { id: 'leaf', name: '葉子', c: '#F1F4E4', c2: '#8CA268', draw: (w, h, c, k) => P(`M0 ${f(h / 2)}H${w}`, k, 0.8) + `<g fill="${k}">${rep(w, 11, (x, i) => leaf(x, h / 2, 0.62, i % 2 ? 48 : -48))}</g>` },
  { id: 'fern', name: '深葉', c: '#7F9767', c2: '#E9EFDA', draw: (w, h, c, k) => `<g fill="${k}">${rep(w, 16, (x, i) => leaf(x + 2, h * 0.3, 0.6, 20) + leaf(x + 10, h * 0.72, 0.6, -150 + (i % 3) * 14))}</g>` },
  { id: 'taro-star', name: '星點', c: '#8E82BE', c2: '#FBF0CF', draw: (w, h, c, k) => rep(w, 15, (x, i) => F(star5(x + 5, i % 2 ? h * 0.66 : h * 0.34, i % 3 ? 2.6 : 3.6), k) + F(circ(x + 12, i % 2 ? h * 0.26 : h * 0.76, 0.8), k)) },
  { id: 'moon', name: '月相', c: '#F6F3FC', c2: '#8E82BE', draw: (w, h, c, k) => rep(w, 18, (x, i) => { const r = 4.2, y = h / 2, cx = x + 9, t = (i % 5) / 4; return P(circ(cx, y, r), k, 0.8) + F(`M${cx} ${f(y - r)}A${r} ${r} 0 0 1 ${cx} ${f(y + r)}A${f(Math.abs(r * (1 - 2 * t)) || 0.01)} ${r} 0 0 ${t > 0.5 ? 1 : 0} ${cx} ${f(y - r)}Z`, k); }) },
  { id: 'taro-wash', name: '紫暈', c: '#DCD5F2', grad: ['#C5B8E8', '#EBD3E6', '#C9DAF3'] },
  { id: 'dawn', name: '晨光', c: '#F6D9C6', grad: ['#F7D9A8', '#F4C2BD', '#CFC0E4'] },
  { id: 'wave', name: '海浪', c: '#E8F4F9', c2: '#6FA8C6', draw: (w, h, c, k) => [0.24, 0.5, 0.76].map((t, j) => P(`M${j % 2 ? -8 : 0} ${f(h * t)}` + rep(w + 8, 16, () => 'q4-4.500 8 0t8 0'), k, 1)).join('') },
  { id: 'ruler', name: '直尺', c: '#F6E7B9', c2: '#7A6430', draw: (w, h, c, k) => rep(w, 4, (x, i) => P(`M${x + 2} ${h}v${-(i % 10 ? (i % 5 ? 0.28 : 0.42) : 0.6) * h}`, k, 0.6)) },
  { id: 'airmail', name: '航空信', c: '#FBF7EE', draw: (w, h) => rep(w + h, 24, (x) => F(`M${x} 0h7l${-h * 0.5} ${h}h-7Z`, '#C4574D', 0.86) + F(`M${x + 12} 0h7l${-h * 0.5} ${h}h-7Z`, '#46698C', 0.86)) },
  { id: 'news', name: '舊報紙', c: '#EDE6D6', c2: '#6F675A', draw: (w, h, c, k) => { const r = rng(4); let s = ''; for (let y = 3; y < h - 1; y += 3.4) for (let x = 2; x < w;) { const L = 4 + r() * 13; s += P(`M${f(x)} ${f(y)}h${f(L)}`, k, 1.3, `opacity="${f(0.3 + r() * 0.3)}"`); x += L + 2.2; } return s; } },
  { id: 'gold', name: '金箔', c: '#D9B25E', o: 0.95, grad: ['#C99A3F', '#F3DE9C', '#C99A3F', '#EBCB79', '#B98832'] },
  { id: 'stitch', name: '縫線', c: '#F4EADB', c2: '#B4654A', draw: (w, h, c, k) => P(`M3 ${f(h * 0.22)}H${w}M3 ${f(h * 0.78)}H${w}`, k, 1.2, 'stroke-dasharray="5 3.500" stroke-linecap="round"') },
  { id: 'swiss-red', name: '紅', c: '#E2402D', o: 0.96, cut: 1 }, { id: 'swiss-ink', name: '黑', c: '#1D1D1D', o: 0.95, cut: 1 },
  { id: 'swiss-line', name: '紅細線', c: '#FFFFFF', c2: '#E2402D', o: 0.94, cut: 1, draw: (w, h, c, k) => P(`M0 ${f(h * 0.3)}H${w}`, k, 2.4) + P(`M0 ${f(h * 0.56)}H${w}M0 ${f(h * 0.74)}H${w}`, k, 0.7) },
  { id: 'glass', name: '霧面', c: '#FFFFFF', o: 0.62, cut: 1, draw: (w, h) => P(`M0 1H${w}M0 ${h - 1}H${w}`, '#FFFFFF', 1.4) + P(`M0 .3H${w}M0 ${h - 0.3}H${w}`, '#8F93C9', 0.5, 'opacity=".5"') },
  { id: 'glass-iris', name: '虹彩', c: '#E4DCF8', o: 0.82, cut: 1, grad: ['#C8DEFF', '#DDD0FB', '#FFD3E6', '#FFEBCB', '#CBEFE6', '#C8DEFF'] },
  { id: 'glass-spark', name: '閃光', c: '#DCDDFB', c2: '#FFFFFF', o: 0.8, draw: (w, h, c, k) => rep(w, 22, (x, i) => { const r = i % 2 ? 3 : 5, y = i % 2 ? h * 0.68 : h * 0.42; return F(`M${x + 9} ${f(y - r)}Q${x + 9.6} ${f(y - 0.6)} ${x + 9 + r} ${f(y)}Q${x + 9.6} ${f(y + 0.6)} ${x + 9} ${f(y + r)}Q${x + 8.4} ${f(y + 0.6)} ${x + 9 - r} ${f(y)}Q${x + 8.4} ${f(y - 0.6)} ${x + 9} ${f(y - r)}Z`, k) + F(circ(x + 19, h * (i % 2 ? 0.3 : 0.74), 0.9), k, 0.8); }) },
  { id: 'cheese', name: '小起司', c: '#FFF7DF', c2: '#EDBE4B', draw: (w, h, c, k) => rep(w, 18, (x, i) => { const y = i % 2 ? h * 0.72 : h * 0.62; return F(`M${x + 3} ${f(y)}l10-6.500a4 4 0 0 1 2.400 4v2.500Z`, k) + F(`M${x + 3} ${f(y)}h12.400v3.400H${x + 3}Z`, '#F7D983'); }) }
];
const tapeIds = new Map(TAPES.map((t) => [t.id, t]));
export const tapeOf = (id) => tapeIds.get(id) || TAPES[0];
/** 一段紙膠帶。兩端是撕下來的鋸齒；cut＝剪刀剪的，兩端是直的 */
export function tapeSVG(id, w, h) {
  const t = tapeOf(id), k = uid(), r = rng(seedOf(id) + Math.round(w)), teeth = Math.max(3, Math.round(h / 3.6)), side = (x, dir) => t.cut ? [[x, 0], [x, h]] : Array.from({ length: teeth + 1 }, (_, i) => [x + dir * ((i % 2) * 2.2 + r() * 0.8), (h / teeth) * i]);
  if (t.lace) { const s = 10, n = Math.max(2, Math.round(w / s)), q = w / n; let top = '', bot = '', holes = ''; for (let i = 0; i < n; i++) { top += `a${f(q / 2)} ${f(q / 2)} 0 0 1 ${f(q)} 0`; bot += `a${f(q / 2)} ${f(q / 2)} 0 0 1 ${f(-q)} 0`; holes += circ(q * (i + 0.5), h * 0.2, 1.1) + circ(q * (i + 0.5), h * 0.8, 1.1) + circ(q * (i + 0.5), h * 0.5, 1.6) + (i ? circ(q * i, h * 0.36, 0.8) + circ(q * i, h * 0.64, 0.8) : ''); } const y = q / 2; return svg(w, h, `<path d="M0 ${f(y)}${top}V${f(h - y)}${bot}Z${holes}" fill="#fff" fill-rule="evenodd" stroke="#D9CFC4" stroke-width=".5"/>`); }
  const edge = poly([...side(0, 1), ...side(w, -1).reverse()]), g = t.grad ? `<linearGradient id="${k}g">${t.grad.map((c, i) => `<stop offset="${i / (t.grad.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>` : '';
  return svg(w, h, `<clipPath id="${k}"><path d="${edge}"/></clipPath>${g}<g clip-path="url(#${k})" opacity="${t.o ?? 0.86}"><path d="M0 0H${f(w)}V${f(h)}H0Z" fill="${t.grad ? `url(#${k}g)` : t.c}"/>${t.draw ? t.draw(f(w), f(h), t.c, t.c2) : ''}<path d="M0 0H${f(w)}V1.200H0Z" fill="#fff" opacity=".35"/><path d="M0 ${f(h - 1)}H${f(w)}V${f(h)}H0Z" fill="#5A4632" opacity=".08"/></g>`);
}

// ── 相框 ──
// out(w,h)：外面那張紙的形狀（沒有就是照片本身）；box(w,h)：照片在裡面的位置 [x, y, w, h]；clip：照片的形狀；over：疊在照片上面的東西
const all = (w, h) => [0, 0, w, h], box = ([x, y, w, h]) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
const perf = (w, h, s = 7.2, r = 2.2) => { const nx = Math.max(3, Math.round(w / s)), ny = Math.max(3, Math.round(h / s)), qx = w / nx, qy = h / ny; let d = `M0 0`; const run = (n, q, dx, dy) => { for (let i = 0; i < n; i++) { const a = (q - 2 * r) / 2; d += `l${f(dx * a)} ${f(dy * a)}a${r} ${r} 0 0 0 ${f(dx * 2 * r)} ${f(dy * 2 * r)}l${f(dx * a)} ${f(dy * a)}`; } }; run(nx, qx, 1, 0); run(ny, qy, 0, 1); run(nx, qx, -1, 0); run(ny, qy, 0, -1); return d + 'Z'; };
const torn = (w, h, amp = 3.4) => { const r = rng(Math.round(w * 3 + h)), i = amp; return poly([[i, i], ...tornEdge([i, i], [w - i, i], amp, r, 5), ...tornEdge([w - i, i], [w - i, h - i], amp, r, 5), ...tornEdge([w - i, h - i], [i, h - i], amp, r, 5), ...tornEdge([i, h - i], [i, i], amp, r, 5)]); };
const scallop = (w, h, s = 11) => { const nx = Math.max(4, Math.round(w / s)), ny = Math.max(4, Math.round(h / s)), a = w / nx / 2, b = h / ny / 2; return `M0 0` + `a${f(a)} ${f(a * 0.72)} 0 0 1 ${f(2 * a)} 0`.repeat(nx) + `a${f(b * 0.72)} ${f(b)} 0 0 1 0 ${f(2 * b)}`.repeat(ny) + `a${f(a)} ${f(a * 0.72)} 0 0 1 ${f(-2 * a)} 0`.repeat(nx) + `a${f(b * 0.72)} ${f(b)} 0 0 1 0 ${f(-2 * b)}`.repeat(ny) + 'Z'; };
export const FRAMES = [
  { id: 'none', name: '直角', box: all },
  { id: 'round', name: '圓角', box: all, clip: (b) => rrect(...b, 12) },
  { id: 'white', name: '白邊', paper: '#FFFFFF', out: (w, h) => box([0, 0, w, h]), box: (w, h) => [7, 7, w - 14, h - 14], shadow: 1 },
  { id: 'polaroid', name: '拍立得', paper: '#FFFEFB', out: (w, h) => rrect(0, 0, w, h, 2), box: (w, h) => [9, 9, w - 18, h - 18 - Math.min(30, h * 0.16)], cap: (w, h) => [8, h - Math.min(30, h * 0.16) - 6, w - 16, Math.min(30, h * 0.16)], shadow: 1 },
  { id: 'stamp', name: '郵票', paper: '#FFFDF6', out: perf, box: (w, h) => [8, 8, w - 16, h - 16], over: (w, h) => `<rect x="8" y="8" width="${f(w - 16)}" height="${f(h - 16)}" stroke="#6B5742" stroke-width=".5" opacity=".5"/>`, shadow: 1 },
  { id: 'film', name: '底片', paper: '#2B2926', out: (w, h) => box([0, 0, w, h]), box: (w, h) => [4, 13, w - 8, h - 26], over: (w, h) => { const n = Math.max(4, Math.round(w / 11)), q = w / n; return `<path d="${Array.from({ length: n }, (_, i) => rrect(q * i + q / 2 - 3, 4, 6, 5, 1.4) + rrect(q * i + q / 2 - 3, h - 9, 6, 5, 1.4)).join('')}" fill="#F7F1E4"/>`; } },
  { id: 'torn', name: '撕邊', paper: '#FFFEFB', out: torn, box: (w, h) => [7, 7, w - 14, h - 14], shadow: 1 },
  { id: 'corner', name: '相角', box: (w, h) => [3, 3, w - 6, h - 6], over: (w, h) => { const s = Math.min(20, w * 0.16), c = '#F6F0E2'; return [[0, 0, 0], [w, 0, 90], [w, h, 180], [0, h, 270]].map(([x, y, a]) => `<path d="M0 0H${f(s)}L0 ${f(s)}Z" transform="translate(${f(x)} ${f(y)}) rotate(${a})" fill="${c}" stroke="#A08D70" stroke-width=".5"/><path d="M2.500 2.500H${f(s * 0.62)}L2.500 ${f(s * 0.62)}Z" transform="translate(${f(x)} ${f(y)}) rotate(${a})" stroke="#A08D70" stroke-width=".35" opacity=".6"/>`).join(''); } },
  { id: 'circle', name: '圓形', box: all, clip: ([x, y, w, h]) => `M${f(x)} ${f(y + h / 2)}a${f(w / 2)} ${f(h / 2)} 0 1 0 ${f(w)} 0a${f(w / 2)} ${f(h / 2)} 0 1 0 ${f(-w)} 0Z` },
  { id: 'scallop', name: '花邊', paper: '#FFFFFF', out: scallop, box: (w, h) => [6, 6, w - 12, h - 12], shadow: 1 },
  { id: 'keyline', name: '細線框', box: (w, h) => [6, 6, w - 12, h - 12], over: (w, h) => `<rect x=".5" y=".5" width="${f(w - 1)}" height="${f(h - 1)}" stroke="#191919" stroke-width=".9"/>` },
  { id: 'glass', name: '霧框', paper: 'rgba(255,255,255,.62)', out: (w, h) => rrect(0, 0, w, h, 16), box: (w, h) => [7, 7, w - 14, h - 14], clip: (b) => rrect(...b, 10), over: (w, h) => `<path d="${rrect(0.6, 0.6, w - 1.2, h - 1.2, 15.4)}" stroke="#fff" stroke-width="1.200"/><path d="${rrect(7, 7, w - 14, h - 14, 10)}" stroke="#fff" stroke-width=".8" opacity=".8"/>` },
  { id: 'taped', name: '貼膠帶', paper: '#FFFFFF', out: (w, h) => box([0, 0, w, h]), box: (w, h) => [5, 5, w - 10, h - 10], over: (w) => `<g transform="translate(${f(w / 2 - 26)} -8) rotate(-2 26 9)">${tapeSVG('cream-plain', 52, 17).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`, shadow: 1 },
  { id: 'clipped', name: '迴紋針', paper: '#FFFFFF', out: (w, h) => box([0, 0, w, h]), box: (w, h) => [5, 5, w - 10, h - 10], over: () => `<path d="M24 14V-7a5.500 5.500 0 0 1 11 0V20a3.800 3.800 0 0 1-7.600 0V-3" stroke="#8D9298" stroke-width="1.700" stroke-linecap="round"/><path d="M24.500 13V-7a5 5 0 0 1 5-5" stroke="#fff" stroke-width=".5" opacity=".8"/>`, shadow: 1 }
];
const frameIds = new Map(FRAMES.map((x) => [x.id, x]));
export const frameOf = (id) => frameIds.get(id) || FRAMES[0];
/** 相框的幾何：{ out, clip, box, over, paper, cap, shadow } */
export function frameGeo(id, w, h) { const x = frameOf(id), b = x.box(w, h).map((n) => Math.max(1, n)); return { id: x.id, box: b, clip: x.clip ? x.clip(b) : box(b), out: x.out?.(w, h) || null, over: x.over?.(w, h) || '', paper: x.paper || null, cap: x.cap?.(w, h) || null, shadow: !!x.shadow }; }
