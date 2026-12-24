// 貼紙和紙膠帶。全部是自己畫的 SVG 字串：畫面和匯出圖片用同一份，所以印出來一模一樣。
// 每張貼紙畫在 48×48 裡，C 是主色；外面那圈白邊是同一個圖形先用粗白線描一次。
const L = '#54463a', Y = '#FFD66B', P = '#F2B5BC', G = '#A9C486', B = '#A9CBE0', T = '#E9AF63', V = '#B8B0DF', W = '#FFFDF7', R = '#E58F8C', K = '#FAEEDB';
const ln = (d, w = 2, c = L) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, f = (d, c) => `<path d="${d}" fill="${c}"/>`, o = (x, y, r, c, ry = r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${c}"/>`, box = (x, y, w, h, r, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
const face = (x, y, s = 1) => o(x - 4 * s, y, 1.3 * s, L) + o(x + 4 * s, y, 1.3 * s, L) + ln(`M${x - 1.8 * s} ${y + 2.6 * s}q${1.8 * s} ${1.8 * s} ${3.6 * s} 0`, 1.3 * s) + o(x - 7 * s, y + 2.2 * s, 1.6 * s, '#F7C3C0', 1.1 * s) + o(x + 7 * s, y + 2.2 * s, 1.6 * s, '#F7C3C0', 1.1 * s);
const ray = Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, x = (r) => (24 + Math.cos(a) * r).toFixed(1), y = (r) => (24 + Math.sin(a) * r).toFixed(1); return `M${x(16)} ${y(16)}L${x(20.5)} ${y(20.5)}`; }).join(''), star = (cx, cy, R1, r2) => 'M' + Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? r2 : R1; return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`; }).join('L') + 'Z';
const petal = (cx, cy, r, c, n = 5) => Array.from({ length: n }, (_, i) => { const a = -90 + (i * 360) / n; return `<ellipse cx="${cx}" cy="${cy - r}" rx="${r * 0.62}" ry="${r * 0.82}" fill="${c}" transform="rotate(${a + 90} ${cx} ${cy})"/>`; }).join('');
const S = (id, name, group, c, draw) => ({ id, name, group, c, draw });

export const STICKERS = [
  S('sun', '太陽', '天氣', Y, (c) => ln(ray, 3, c) + o(24, 24, 12, c) + face(24, 23)),
  S('cloud', '雲', '天氣', '#DCEBF3', (c) => f('M13 36a8.500 8.500 0 0 1-.6-17A12 12 0 0 1 35 17.500 9.300 9.300 0 0 1 35 36Z', c) + face(24, 26)),
  S('rain', '雨', '天氣', B, (c) => f('M14 27a7 7 0 0 1-.4-14A10 10 0 0 1 32.500 12 7.600 7.600 0 0 1 34 27Z', '#DCEBF3') + ln('M16 32l-2 5M24 32l-2 7M32 32l-2 5', 3, c)),
  S('moon', '月亮', '天氣', Y, (c) => f('M31 40A17 17 0 1 1 27 8a14 14 0 1 0 13 22 17 17 0 0 1-9 10Z', c) + ln('M16 25q2 1.600 4 0M15 31.500q3.500 2.500 6.500 .3', 1.7)),
  S('snow', '雪人', '天氣', B, (c) => o(24, 34, 11, K) + o(24, 18, 8.5, K) + face(24, 17, 0.8) + f('M15 24q9 5 18 0l-1 4q-8 3-16 0Z', c) + f('M30 27l5 1-1 8-4-1Z', c)),
  S('rainbow', '彩虹', '天氣', P, (c) => ln('M8 36a16 16 0 0 1 32 0', 4.6, c) + ln('M12.500 36a11.500 11.500 0 0 1 23 0', 4.6, Y) + ln('M17 36a7 7 0 0 1 14 0', 4.6, B) + o(9, 37, 5.5, K, 4) + o(39, 37, 5.5, K, 4)),
  S('flower', '小花', '植物', P, (c) => petal(24, 24, 10.5, c) + o(24, 24, 5.5, Y)),
  S('daisy', '雛菊', '植物', K, (c) => petal(24, 24, 11, c, 8) + o(24, 24, 6, Y)),
  S('tulip', '鬱金香', '植物', R, (c) => ln('M24 24v18', 3, G) + f('M24 40q-11-1-11-12 9 2 11 12ZM24 40q11-1 11-12-9 2-11 12Z', G) + f('M14 9q5 1 6 5 2-6 4-7 2 1 4 7 1-4 6-5 2 17-10 18Q12 26 14 9Z', c)),
  S('leaf', '葉子', '植物', G, (c) => f('M10 38Q6 14 38 9q4 30-22 28Z', c) + ln('M9 41Q17 27 30 17M18 30l1-8M23 25l9 0', 1.8, '#7F9D5D')),
  S('branch', '樹枝', '植物', G, (c) => ln('M10 41Q22 30 36 8', 2.2, '#8B7355') + [[15, 31, -20], [22, 20, -20], [28, 11, -20], [22, 35, 60], [30, 26, 60], [36, 17, 60]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="3.400" ry="6.500" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`).join('')),
  S('cactus', '仙人掌', '植物', G, (c) => ln('M24 31V14M24 26h-8v-6M24 23h8v-6', 8, c) + o(24, 9, 3.2, P) + f('M14 31h20l-2.500 11h-15Z', T) + face(24, 36, 0.7)),
  S('coffee', '咖啡', '吃的', T, (c) => f('M10 18h24v14a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8Z', K) + f('M10 18h24v5H10Z', c) + ln('M34 22h3a5 5 0 0 1 0 10h-3', 3, K) + ln('M17 13q-2-3 0-6M25 13q-2-3 0-6', 2, '#B9A88F') + face(22, 30, 0.8)),
  S('toast', '吐司', '吃的', T, (c) => f('M9 18q-2-9 9-9h12q11 0 9 9-1 3-3 4v15q0 3-3 3H15q-3 0-3-3V22q-2-1-3-4Z', c) + f('M13 18q-1-5 6-5h10q7 0 6 5-1 2-3 3v15H16V21q-2-1-3-3Z', '#FBE6BE') + face(24, 25)),
  S('cake', '蛋糕', '吃的', P, (c) => f('M8 24h32v14a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2Z', '#FBE6BE') + f('M8 24q0-8 16-8t16 8v3q-3 4-6 0-3 5-6 0-4 5-8 0-3 5-6 0-3 4-6 0Z', c) + box(8, 32, 32, 3, 0, c) + o(24, 13, 4.2, R) + ln('M24 9q1-3 4-3', 1.6, G)),
  S('berry', '草莓', '吃的', R, (c) => f('M24 41Q8 32 10 19q3-6 14-4 11-2 14 4 2 13-14 22Z', c) + f('M24 17q-9 2-11-3 5-1 7-1-1-4 0-6 3 1 4 4 1-3 4-4 1 2 0 6 2 0 7 1-2 5-11 3Z', G) + [[17, 23], [24, 22], [31, 23], [20, 29], [28, 29], [24, 35]].map(([x, y]) => o(x, y, 0.9, '#FFF1C9', 1.4)).join('')),
  S('onigiri', '飯糰', '吃的', L, (c) => f('M19 10q5-6 10 0l11 20q4 10-6 10H14q-10 0-6-10Z', K) + box(16, 29, 16, 11, 1.5, c) + face(24, 23)),
  S('cheese', '起司', '吃的', Y, (c) => f('M6 27L31 11q9 3 11 16Z', c) + f('M6 27h36v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z', '#F5C04A') + face(24, 32, 0.9)),
  S('book', '書', '東西', B, (c) => f('M6 12q10-3 18 2 8-5 18-2v25q-10-3-18 2-8-5-18-2Z', c) + f('M9 11q9-2 15 3 6-5 15-3v22q-9-2-15 3-6-5-15-3Z', W) + ln('M24 14v22M13 17q4-.5 7 1M13 22q4-.5 7 1M35 17q-4-.5-7 1M35 22q-4-.5-7 1', 1.5, '#B9A88F')),
  S('camera', '相機', '東西', V, (c) => f('M17 13l2-4h10l2 4h7a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V17a4 4 0 0 1 4-4Z', c) + o(24, 26, 8.5, W) + o(24, 26, 5.5, L) + o(22, 24, 1.6, W) + o(36, 18, 1.6, W)),
  S('letter', '信', '東西', '#FBE6BE', (c) => box(6, 12, 36, 25, 3, c) + ln('M8 14.500l14 11.500q2 1.500 4 0l14-11.500', 2, '#C99F5E') + `<path d="M24 30c-1.300-2.300-4.800-1-4 1.700.5 1.500 2.300 2.700 4 3.800 1.700-1.100 3.500-2.300 4-3.800.8-2.700-2.700-4-4-1.700Z" fill="${R}"/>`),
  S('ticket', '票', '東西', P, (c) => f('M5 15h38v6a3.500 3.500 0 0 0 0 7v6H5v-6a3.500 3.500 0 0 0 0-7Z', c) + ln('M32 17v15', 1.6, W).replace('/>', ' stroke-dasharray="2 3.500"/>') + f(star(18.5, 24.5, 6, 2.7), W)),
  S('head', '耳機', '東西', G, (c) => ln('M11 28v-4a13 13 0 0 1 26 0v4', 4, L) + box(7, 25, 9, 14, 4, c) + box(32, 25, 9, 14, 4, c)),
  S('gift', '禮物', '東西', B, (c) => box(9, 21, 30, 19, 2, c) + box(7, 16, 34, 7, 2, c) + box(21, 16, 6, 24, 0, P) + ln('M24 16q-9 0-9-5 4-4 9 5 5-9 9-5 0 5-9 5', 2.6, R)),
  S('house', '房子', '東西', T, (c) => f('M10 22h28v17a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2Z', '#FBF1DC') + f('M24 7L43 23q-1 3-4 2L24 12 9 25q-3 1-4-2Z', c) + box(20, 28, 8, 13, 1.5, '#94704E') + box(29.5, 26, 6, 6, 1, B)),
  S('heart', '愛心', '記號', R, (c) => f('M24 40C9 31 6 24 8 16c2-7 12-8 16-1 4-7 14-6 16 1 2 8-1 15-16 24Z', c) + ln('M14 17q1-3 4-3', 2.4, W)),
  S('star', '星星', '記號', Y, (c) => `<path d="${star(24, 25, 18, 9)}" fill="${c}" stroke="${c}" stroke-width="4" stroke-linejoin="round"/>` + face(24, 24)),
  S('spark', '閃亮', '記號', Y, (c) => f('M20 8q2 14 14 16-12 2-14 16-2-14-14-16 12-2 14-16Z', c) + f('M36 6q1 6 7 7-6 1-7 7-1-6-7-7 6-1 7-7Z', c)),
  S('check', '做到了', '記號', G, (c) => o(24, 24, 17, c) + ln('M16 24.500l6 6 11-12', 4, W)),
  S('crown', '皇冠', '記號', Y, (c) => f('M8 36L6 15l10 8 8-13 8 13 10-8-2 21Z', c) + o(24, 9, 2.6, R) + o(6, 14, 2.2, R) + o(42, 14, 2.2, R) + box(8, 34, 32, 5, 1.5, '#F0B93F')),
  S('arrow', '箭頭', '記號', L, (c) => ln('M6 34q14 4 32-16M26 15.500l13 1.500-2 13', 4, c)),
  S('circle', '圈起來', '記號', R, (c) => ln('M34 11Q16 3 8 17 2 34 20 40q20 3 23-14Q43 8 22 8', 2.8, c)),
  S('wave', '底線', '記號', R, (c) => ln('M4 26q4-7 8 0t8 0 8 0 8 0 8 0', 3.2, c)),
  S('bang', '重要', '記號', R, (c) => ln('M24 8v19', 6.5, c) + o(24, 38, 3.8, c)),
  S('talk', '對話框', '記號', W, (c) => `<path d="M11 8h26a6 6 0 0 1 6 6v13a6 6 0 0 1-6 6H22l-9 8 1-8h-3a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6Z" fill="${c}" stroke="${L}" stroke-width="1.800" stroke-linejoin="round"/>` + o(16, 21, 2, L) + o(24, 21, 2, L) + o(32, 21, 2, L))
];
const by = new Map(STICKERS.map((s) => [s.id, s]));
export const stickerOf = (id) => by.get(id) || STICKERS[0];
const NO_EDGE = new Set(['arrow', 'circle', 'wave']);
/** 完整的 SVG 字串。size 只在匯出時要（<img> 需要實際大小） */
export function stickerSVG(id, color, size) {
  const s = stickerOf(id), c = /^#[0-9a-f]{6}$/i.test(color || '') ? color : s.c, body = s.draw(c), edge = NO_EDGE.has(id) ? '' : `<g filter="none">${body.replace(/fill="(?!none)[^"]*"/g, 'fill="#fff"').replace(/stroke="[^"]*"/g, 'stroke="#fff"').replace(/stroke-width="([\d.]+)"/g, (_, n) => `stroke-width="${+n + 5}"`).replace(/<(path|ellipse|rect)(?![^>]*stroke=)/g, '<$1 stroke="#fff" stroke-width="5" stroke-linejoin="round"')}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"${size ? ` width="${size}" height="${size}"` : ''}>${edge}${body}</svg>`;
}

// ── 紙膠帶 ──
export const TAPES = [['plain', '素色'], ['stripe', '斜紋'], ['dot', '圓點'], ['grid', '格子'], ['line', '直條'], ['wave', '波浪'], ['flower', '小花'], ['star', '星星'], ['heart', '愛心'], ['cat', '貓耳']].map(([id, name]) => ({ id, name }));
export const TAPE_COLORS = ['#F2B5BC', '#FFD66B', '#B5CC95', '#A9CBE0', '#B8B0DF', '#E9AF63', '#CFC3AE', '#8C7B6B'];
export function tapeSVG(pattern, color, w, h, size) {
  const c = /^#[0-9a-f]{6}$/i.test(color || '') ? color : TAPE_COLORS[0], n = Math.max(3, Math.round(h / 5)), s = h / n, z = 2.6, side = (x, d) => Array.from({ length: n }, (_, i) => (d > 0 ? `L${x + z} ${(i + 0.5) * s}L${x} ${(i + 1) * s}` : `L${x - z} ${h - (i + 0.5) * s}L${x} ${h - (i + 1) * s}`)).join('');
  const shape = `M0 0L${w} 0${side(w, -1).replace(/L([\d.-]+) ([\d.-]+)/g, (_, x, y) => `L${x} ${(h - y).toFixed(2)}`)}L0 ${h}${side(0, 1).replace(/L([\d.-]+) ([\d.-]+)/g, (_, x, y) => `L${x} ${(h - y).toFixed(2)}`)}Z`, k = h / 26, out = [], wh = '#FFFDF7';
  const row = (step, fn) => { for (let x = step / 2, i = 0; x < w; x += step, i++) out.push(fn(x, i)); };
  if (pattern === 'stripe') row(13 * k, (x) => `<path d="M${x - h / 2} ${h}L${x + h / 2} 0" stroke="${wh}" stroke-width="${5 * k}" stroke-opacity=".7"/>`);
  if (pattern === 'line') row(9 * k, (x) => `<path d="M${x} 0V${h}" stroke="${wh}" stroke-width="${3 * k}" stroke-opacity=".7"/>`);
  if (pattern === 'grid') { row(10 * k, (x) => `<path d="M${x} 0V${h}" stroke="${wh}" stroke-width="${1.6 * k}" stroke-opacity=".85"/>`); for (let y = 3 * k; y < h; y += 10 * k) out.push(`<path d="M0 ${y}H${w}" stroke="${wh}" stroke-width="${1.6 * k}" stroke-opacity=".85"/>`); }
  if (pattern === 'dot') row(9 * k, (x, i) => `<circle cx="${x}" cy="${h * (i % 2 ? 0.7 : 0.3)}" r="${2.3 * k}" fill="${wh}" fill-opacity=".9"/>`);
  if (pattern === 'wave') { const y = h / 2; let d = `M0 ${y}`; for (let x = 0; x < w; x += 14 * k) d += `q${3.5 * k} ${-6 * k} ${7 * k} 0t${7 * k} 0`; out.push(`<path d="${d}" transform="translate(0 ${-5 * k})" fill="none" stroke="${wh}" stroke-width="${2.4 * k}"/><path d="${d}" transform="translate(0 ${5 * k})" fill="none" stroke="${wh}" stroke-width="${2.4 * k}"/>`); }
  const at = (step, g, z2) => row(step * k, (x, i) => `<g transform="translate(${x} ${h * (i % 2 ? 0.62 : 0.38)}) scale(${z2 * k}) translate(-24 -24)">${g}</g>`);
  if (pattern === 'flower') at(18, petal(24, 24, 10.5, wh) + o(24, 24, 5, '#F5C04A'), 0.34); if (pattern === 'star') at(17, f(star(24, 24, 20, 9), wh), 0.3); if (pattern === 'heart') at(17, f('M24 40C9 31 6 24 8 16c2-7 12-8 16-1 4-7 14-6 16 1 2 8-1 15-16 24Z', wh), 0.3); if (pattern === 'cat') at(24, f('M10 38V14l9 6h10l9-6v24q-14 8-28 0Z', wh) + o(18, 29, 2.4, c) + o(30, 29, 2.4, c), 0.38);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${size ? ` width="${w * size}" height="${h * size}"` : ''}><path d="${shape}" fill="${c}" fill-opacity=".86"/><svg x="${z}" y="0" width="${Math.max(0, w - z * 2)}" height="${h}" viewBox="${z} 0 ${Math.max(1, w - z * 2)} ${h}">${out.join('')}</svg></svg>`;
}
