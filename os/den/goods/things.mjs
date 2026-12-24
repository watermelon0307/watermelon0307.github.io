// 周邊長什麼樣子：同一張照片，吧唧是一顆圓的馬口鐵、立牌是一片壓克力、色紙有金邊、手辦在盒子裡……
// 展示架、一套的格子、單件的頁面、痛包都用同一支畫。單位：吧唧直徑＝100。
import { h } from '../../social/kit.mjs';
import { canvas, rng, box, oval, poly, path, ramp, glow, haze, sunk, rest, cloth, weave, metal, metalFill, photo, cover, mix, fade, lum, light, INK, SERIF, line, barcode, fonts } from './ink.mjs';

/** 種類 → [名字, 圖示, 寬, 高] */
export const TYPES = {
  badge: ['吧唧', 'circle-dot', 100, 100], stand: ['立牌', 'gem', 104, 150], board: ['色紙', 'square', 116, 130], key: ['鑰匙圈', 'key', 74, 134], plush: ['玩偶', 'baby', 126, 126], figure: ['手辦', 'trophy', 118, 156],
  postcard: ['明信片', 'image', 104, 150], ticket: ['票', 'ticket', 168, 76], wear: ['服飾', 'shirt', 150, 146], book: ['書', 'book', 106, 150], other: ['其他', 'package', 112, 140]
};
export const typeName = (t) => TYPES[t]?.[0] || '其他';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ratio = (im) => (im ? (im.naturalWidth || im.width) / (im.naturalHeight || im.height) : 0);
/** 這件東西畫出來多大（照片是橫的，明信片和立牌也跟著橫） */
export function sizeOf(type, im) {
  const [, , w, hh] = TYPES[type] || TYPES.other, a = ratio(im);
  if (type === 'postcard' && a > 1.08) return { w: hh, h: w }; if (type === 'stand' && a) { const r = clamp(a, .5, 1.25); return r > .8 ? { w: 132, h: 132 / r + 12 } : { w: 138 * r + 10, h: 150 }; }
  if (type === 'key' && a) return { w: clamp(a, .7, 1.15) * 78, h: 134 }; return { w, h: hh };
}
/** 沒有照片：素面，寫名字 */
function plainFace(g, x, y, w, hh, o, { size = Math.min(w, hh) * .2, rows = 3, tint = .3 } = {}) {
  const hue = o.hue || '#8FA3BD', c = mix(hue, '#F6F5F1', 1 - tint); g.fillStyle = c; g.fillRect(x, y, w, hh); const all = new Path2D(); all.rect(x, y, w, hh); weave(g, all, 'paper', .5, .5); g.fillStyle = mix(hue, INK, .62);
  const text = [...(o.label || '')], max = w * .76, wide = (list) => list.reduce((n, c) => n + (c.codePointAt(0) > 0x2e7f ? 1 : .56), 0); let best = null;   // 分幾行：哪一種字可以最大
  for (let n = 1; n <= rows; n++) { const per = Math.ceil(wide(text) / n), list = [[]]; for (const c of text) { if (wide(list.at(-1)) + wide([c]) > per && list.length < n) list.push([]); list.at(-1).push(c); } const s = Math.min(size, max / Math.max(...list.map(wide), 1), hh * .8 / (list.length * 1.3)); if (!best || s > best.s * 1.06) best = { s, list }; }
  const { s, list } = best; g.font = `600 ${s}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; list.forEach((r, i) => g.fillText(r.join('').trim(), x + w / 2, y + hh / 2 + (i - (list.length - 1) / 2) * s * 1.32 + s * .36, max));
}
const face = (g, im, x, y, w, hh, o, p) => (im ? cover(g, im, x, y, w, hh, p) : plainFace(g, x, y, w, hh, o, p));

const ART = {
  // 馬口鐵：照片包到邊緣再捲進去，表面是一點點凸的，上緣一道柔光、下緣一圈反光
  badge(g, im, w, hh, o) {
    const r = w / 2, c = oval(0, 0, r); if (o.shadow !== false) rest(g, c, r); g.save(); g.clip(c); face(g, im, -r, -r, w, w, o, { size: 17 });
    const up = light(g).at(0, -1); g.fillStyle = glow(g, up[0] * r * .1, up[1] * r * .1, r * .72, r * 1.06, [[0, fade(INK, 0)], [.55, fade(INK, .1)], [.82, fade(INK, .34)], [1, fade(INK, .62)]]); g.fillRect(-r, -r, w, w);
    g.fillStyle = ramp(g, 0, 0, 0, -r, 0, r, [[0, 'rgba(255,255,255,.3)'], [.4, 'rgba(255,255,255,.04)'], [.7, 'rgba(255,255,255,0)'], [1, fade(INK, .14)]]); g.fillRect(-r, -r, w, w);
    const L = light(g), arc = new Path2D(), t0 = Math.atan2(...L.at(-.92, -.42).reverse()), t1 = Math.atan2(...L.at(.52, -.86).reverse()); arc.arc(0, 0, r * .8, t0, t1); haze(g, arc, r * .16, 'rgba(255,255,255,.95)', { stroke: r * .1 }); haze(g, arc, r * .05, 'rgba(255,255,255,.55)', { stroke: r * .035 });
    const b = L.at(0, .1), low = new Path2D(); low.arc(b[0] * r * .2, b[1] * r * .2, r * .86, Math.atan2(...L.at(.7, .72).reverse()), Math.atan2(...L.at(-.6, .8).reverse())); haze(g, low, r * .08, 'rgba(255,255,255,.5)', { stroke: r * .04 }); g.restore();
    g.lineWidth = 1; g.strokeStyle = fade(INK, .3); g.stroke(oval(0, 0, r - .5)); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = .8; g.stroke(oval(0, 0, r - 1.6));
  },
  // 壓克力：透明的邊、切口的亮線、插在一片底座上
  stand(g, im, w, hh, o) {
    const base = 15, H = hh - base * .55, x = -w / 2, y = -hh / 2, m = 5, bw = Math.min(w * .84, 92), by = hh / 2 - base, plate = box(-bw / 2, by, bw, base, [4, 4, 7, 7]);
    if (o.shadow !== false) { haze(g, oval(0, hh / 2 - 1, bw * .56, 5), 9, fade(INK, .34), { dy: 3 }); haze(g, box(x + 8, y + 12, w - 16, H - 16, 8), 16, fade(INK, .16), { dx: 5, dy: 9 }); }
    g.fillStyle = ramp(g, 0, by + base / 2, 0, -base / 2, 0, base / 2, [[0, 'rgba(255,255,255,.86)'], [.3, 'rgba(225,234,244,.62)'], [1, 'rgba(180,196,216,.72)']]); g.fill(plate); g.lineWidth = 1; g.strokeStyle = 'rgba(96,116,146,.42)'; g.stroke(plate); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(-bw / 2 + 5, by + 1.6, bw - 10, 1.4);
    if (im?.clear) {   // 去背的圖：照輪廓留一圈透明邊
      const S = 3, c = canvas(w * S, H * S), q = c.getContext('2d'), a = ratio(im), iw = Math.min(w - m * 2, (H - m * 2) * a), ih = iw / a, ix = (w - iw) / 2, iy = H - m - ih; const ring = (rad, color) => { q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, c.width, c.height); for (let i = 0; i < 28; i++) { const t = i / 28 * Math.PI * 2; q.drawImage(im, (ix + Math.cos(t) * rad) * S, (iy + Math.sin(t) * rad) * S, iw * S, ih * S); } q.globalCompositeOperation = 'source-in'; q.fillStyle = color; q.fillRect(0, 0, c.width, c.height); g.drawImage(c, x, y, w, H); };
      ring(m, 'rgba(92,112,142,.55)'); ring(m - .9, 'rgba(238,244,251,.92)'); ring(m - 2, 'rgba(226,235,246,.72)'); g.drawImage(im, x + ix, y + iy, iw, ih); return;
    }
    const p = box(x, y, w, H, 11), inner = box(x + m, y + m, w - m * 2, H - m * 2, 7); g.fillStyle = 'rgba(228,236,246,.6)'; g.fill(p);
    g.save(); g.clip(inner); face(g, im, x + m, y + m, w - m * 2, H - m * 2, o, { size: 17 }); g.restore();
    g.save(); g.clip(p); g.fillStyle = ramp(g, 0, y + H / 2, -w * .5, -H * .5, w * .42, H * .5, [[0, 'rgba(255,255,255,.4)'], [.2, 'rgba(255,255,255,.16)'], [.34, 'rgba(255,255,255,.02)'], [.35, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.05)']]); g.fillRect(x, y, w, H); g.restore();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke(box(x + 1.4, y + 1.4, w - 2.8, H - 2.8, 9.8)); g.lineWidth = 1; g.strokeStyle = 'rgba(88,108,138,.5)'; g.stroke(p); g.strokeStyle = 'rgba(88,108,138,.2)'; g.stroke(inner);
  },
  // 色紙：厚紙板、金邊、紙面有一點粗
  board(g, im, w, hh, o) {
    const x = -w / 2, y = -hh / 2, p = box(x, y, w, hh, 1.6); if (o.shadow !== false) rest(g, p, 34); g.fillStyle = '#B9A06A'; g.fill(box(x + .8, y + 1.6, w, hh, 1.6)); g.fillStyle = metalFill(g, x, y, w, hh, 'gold', true); g.fill(p);
    const q = box(x + 3, y + 3, w - 6, hh - 6, .6); g.fillStyle = '#FBFAF6'; g.fill(q); weave(g, q, 'paper', .5, .5); const m = 8, f = box(x + m, y + m, w - m * 2, hh - m * 2, 0); g.save(); g.clip(f); face(g, im, x + m, y + m, w - m * 2, hh - m * 2, o, { size: 17, tint: .1 }); g.restore(); weave(g, f, 'paper', .34, .5);
    g.save(); g.clip(q); g.fillStyle = ramp(g, 0, 0, -w * .5, -hh * .5, w * .4, hh * .5, [[0, 'rgba(255,255,255,.22)'], [.45, 'rgba(255,255,255,0)'], [1, fade(INK, .08)]]); g.fillRect(x, y, w, hh); g.restore();
  },
  // 鑰匙圈：小片壓克力、銅釦眼、珠鏈
  key(g, im, w, hh, o) {
    const top = -hh / 2, H = hh - 44, y = top + 44, x = -w / 2, p = box(x, y, w, H, 13), hole = [0, y + 8.5]; const ring = oval(0, top + 12, 10.5), chain = [[0, top + 23], [2.6, top + 29], [1.4, top + 35], [-1, top + 41], [0, y + 3.4]];
    if (o.shadow !== false) { haze(g, p, 12, fade(INK, .26), { dy: 6 }); haze(g, p, 3, fade(INK, .26), { dy: 1.6 }); haze(g, ring, 4, fade(INK, .3), { dy: 2.4, stroke: 2.6 }); }
    g.fillStyle = 'rgba(232,239,247,.72)'; g.fill(p); g.save(); g.clip(box(x + 4, y + 4, w - 8, H - 8, 9.5)); face(g, im, x + 4, y + 4, w - 8, H - 8, o, { size: 15 }); g.restore(); g.save(); g.clip(p); g.fillStyle = ramp(g, 0, y + H / 2, -w * .5, -H * .5, w * .4, H * .5, [[0, 'rgba(255,255,255,.5)'], [.28, 'rgba(255,255,255,.12)'], [.4, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.06)']]); g.fillRect(x, y, w, H); g.restore();
    g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke(box(x + 1.2, y + 1.2, w - 2.4, H - 2.4, 11.8)); g.lineWidth = 1; g.strokeStyle = 'rgba(88,108,138,.5)'; g.stroke(p);
    g.fillStyle = 'rgba(250,252,255,.95)'; g.fill(oval(...hole, 6.4)); g.fillStyle = fade(INK, .5); g.fill(oval(...hole, 3.3)); metal(g, oval(...hole, 4.9), 2.4); for (const [a, b] of chain) { g.fillStyle = glow(g, a - .8, b - 1, .2, 3, [[0, '#FFFFFF'], [.4, '#C9D0DA'], [1, '#6A7280']]); g.fill(oval(a, b, 2.7)); } metal(g, ring, 3);
  },
  // 玩偶：不假裝看得到絨毛，做成一塊縫了邊的不織布章
  plush(g, im, w, hh, o) {
    const x = -w / 2, y = -hh / 2, p = box(x, y, w, hh, 36), c = mix(o.hue || im?.hue || '#B9C3D0', '#F1EEE8', .55); if (o.shadow !== false) rest(g, p, 44); cloth(g, p, c, { tex: 'felt', k: .8, scale: .7, h: hh, y, soft: 7, deep: .22 });
    const q = box(x + 13, y + 13, w - 26, hh - 26, 25); g.save(); g.clip(q); face(g, im, x + 13, y + 13, w - 26, hh - 26, o, { size: 17 }); g.restore(); sunk(g, q, 6, fade(INK, .42), { dy: 2.4 }); weave(g, q, 'felt', .3, .5);
    const r = rng(o.seed || 'p'), n = 46; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, at = edge(w / 2 - 13, hh / 2 - 13, 25, t), out = edge(w / 2 - 6.4, hh / 2 - 6.4, 31, t + (r() - .5) * .015); g.strokeStyle = fade(INK, .3); g.lineWidth = 2; g.beginPath(); g.moveTo(at[0], at[1] + .9); g.lineTo(out[0], out[1] + .9); g.stroke(); g.strokeStyle = mix(c, '#FFFFFF', .72); g.lineWidth = 1.5; g.beginPath(); g.moveTo(...at); g.lineTo(...out); g.stroke(); }
  },
  // 手辦：開窗的盒子，看得到側面的厚度
  figure(g, im, w, hh, o) {
    const d = 9, x = -w / 2, y = -hh / 2, W = w - d, c = mix(o.hue || im?.hue || '#7F8EA3', '#F4F2EE', .42), dark = mix(c, INK, .34); const side = poly([x + W, y], [x + w, y + 5], [x + w, y + hh - 4], [x + W, y + hh]), front = box(x, y, W, hh, 1.5);
    if (o.shadow !== false) rest(g, box(x, y, w, hh, 2), 40); g.fillStyle = dark; g.fill(side); g.fillStyle = g.createLinearGradient(x + W, 0, x + w, 0); g.fillStyle.addColorStop(0, fade(INK, .3)); g.fillStyle.addColorStop(1, fade(INK, 0)); g.fill(side); cloth(g, front, c, { tex: 'paper', k: .8, scale: .5, h: hh, y, soft: 5, deep: .14 });
    const mx = 8, my = 10, ww = W - mx * 2, wh = hh - my - 27, win = box(x + mx, y + my, ww, wh, 5); g.save(); g.clip(win); face(g, im, x + mx, y + my, ww, wh, o, { size: 16 }); g.restore(); sunk(g, win, 9, fade(INK, .5), { dy: 4 }); g.save(); g.clip(win); g.fillStyle = 'rgba(255,255,255,.17)'; g.fill(poly([x + mx, y + my], [x + mx + ww * .5, y + my], [x + mx + ww * .12, y + my + wh], [x + mx, y + my + wh])); g.fillStyle = 'rgba(255,255,255,.1)'; g.fill(poly([x + mx + ww * .58, y + my], [x + mx + ww * .68, y + my], [x + mx + ww * .3, y + my + wh], [x + mx + ww * .2, y + my + wh])); g.restore(); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke(win);
    g.fillStyle = lum(c) > .4 ? mix(c, INK, .72) : '#F6F4EF'; line(g, o.label || '', x + mx, y + hh - 9.5, ww - 14, { size: 10.5, min: 8.5, weight: 600, gap: .04 }); g.globalAlpha = .55; g.fillRect(x + mx, y + hh - 22.5, ww, .8); g.globalAlpha = 1;
  },
  postcard(g, im, w, hh, o) {
    const x = -w / 2, y = -hh / 2, p = box(x, y, w, hh, 2); if (o.shadow !== false) { haze(g, box(x + 5, y + hh * .5, w - 10, hh * .5, 2), 12, fade(INK, .3), { dy: 7 }); haze(g, p, 3, fade(INK, .22), { dy: 1.2 }); } g.fillStyle = '#FCFBF8'; g.fill(p); weave(g, p, 'paper', .5, .5);
    const m = 6, q = box(x + m, y + m, w - m * 2, hh - m * 2, 0); g.save(); g.clip(q); face(g, im, x + m, y + m, w - m * 2, hh - m * 2, o, { size: 17, tint: .22 }); g.restore(); g.save(); g.clip(p); g.fillStyle = ramp(g, 0, 0, -w * .4, -hh * .5, w * .5, hh * .5, [[0, 'rgba(255,255,255,.2)'], [.4, 'rgba(255,255,255,0)'], [.8, fade(INK, .02)], [1, fade(INK, .12)]]); g.fillRect(x, y, w, hh); g.restore();
  },
  // 票：騎縫線兩端的缺口，右邊是票根
  ticket(g, im, w, hh, o) {
    const x = -w / 2, y = -hh / 2, cut = x + w * .74, n = 5, p = new Path2D(); p.moveTo(x + 3, y); p.lineTo(cut - n, y); p.arc(cut, y, n, Math.PI, 0, true); p.lineTo(x + w - 3, y); p.arcTo(x + w, y, x + w, y + 3, 3); p.lineTo(x + w, y + hh - 3); p.arcTo(x + w, y + hh, x + w - 3, y + hh, 3); p.lineTo(cut + n, y + hh); p.arc(cut, y + hh, n, 0, Math.PI, true); p.lineTo(x + 3, y + hh); p.arcTo(x, y + hh, x, y + hh - 3, 3); p.lineTo(x, y + 3); p.arcTo(x, y, x + 3, y, 3); p.closePath();
    if (o.shadow !== false) { haze(g, p, 11, fade(INK, .26), { dy: 6 }); haze(g, p, 2.6, fade(INK, .24), { dy: 1.1 }); } const c = mix(o.hue || im?.hue || '#8796AB', '#FAF8F3', .84); g.fillStyle = c; g.fill(p); g.save(); g.clip(p); face(g, im, x, y, w * .74 - 5, hh, o, { size: 14, tint: .2, fy: .3 }); g.restore(); weave(g, p, 'paper', .5, .5);
    g.save(); g.strokeStyle = fade(INK, .34); g.lineWidth = 1.2; g.setLineDash([2.6, 3]); g.beginPath(); g.moveTo(cut, y + n + 3); g.lineTo(cut, y + hh - n - 2); g.stroke(); g.restore(); barcode(g, o.seed || o.label, cut + 10, y + 11, 19, hh - 22, mix(o.hue || im?.hue || '#5B6A80', INK, .7), true); g.save(); g.clip(p); g.fillStyle = ramp(g, 0, 0, 0, -hh / 2, 0, hh / 2, [[0, 'rgba(255,255,255,.18)'], [.5, 'rgba(255,255,255,0)'], [1, fade(INK, .07)]]); g.fillRect(x, y, w, hh); g.restore();
  },
  // 衣服：摺好的上衣，圖印在胸口
  wear(g, im, w, hh, o) {
    const x = -w / 2, y = -hh / 2, c = mix(o.hue || im?.hue || '#C9CED6', '#EFEDE8', .5), k = w / 150, P = (d) => { const p = new Path2D(); p.addPath(path(d), new DOMMatrix().translate(x, y).scale(k, hh / 146)); return p; };
    const body = P('M14 10C30 4 44 2 54 1C60 12 90 12 96 1C106 2 120 4 136 10C143 13 146 18 146 26L147 132C147 141 142 145 134 145L16 145C8 145 3 141 3 132L4 26C4 18 7 13 14 10Z'); if (o.shadow !== false) rest(g, body, 42); cloth(g, body, c, { tex: 'nylon', k: .7, scale: .6, h: hh, y, soft: 8, deep: .24 });
    g.save(); g.clip(body); for (const [d, b, a, up] of [['M27 6C24 50 25 100 22 146', 5, .2], ['M123 6C126 50 125 100 128 146', 5, .2], ['M31 8C28 50 29 100 26 146', 4, .5, 1], ['M119 8C122 50 121 100 124 146', 4, .5, 1], ['M3 118C50 124 100 114 147 121', 6, .1], ['M3 123C50 129 100 119 147 126', 5, .34, 1]]) haze(g, P(d), b, up ? `rgba(255,255,255,${a})` : fade(INK, a), { stroke: 1.6 }); g.restore();
    const neck = P('M50 1C56 20 94 20 100 1C92 6 58 6 50 1Z'), rib = P('M47 2C54 25 96 25 103 2L96 1C90 15 60 15 54 1Z'); g.fillStyle = mix(c, INK, .42); g.fill(neck); g.fillStyle = mix(c, '#FFFFFF', .12); g.fill(rib); sunk(g, rib, 2, fade(INK, .3)); g.lineWidth = .8; g.strokeStyle = fade(INK, .26); g.stroke(rib);
    const s = 74 * k, q = box(-s / 2, y + hh * .29, s, s * 1.06, 2); g.save(); g.clip(q); face(g, im, -s / 2, y + hh * .29, s, s * 1.06, o, { size: 13, tint: .16 }); g.restore(); weave(g, q, 'nylon', .55, .6);
  },
  book(g, im, w, hh, o) {
    const x = -w / 2, y = -hh / 2, W = w - 5, p = box(x, y, W, hh, [1.5, 3, 3, 1.5]); if (o.shadow !== false) rest(g, box(x, y, w, hh, 3), 38); g.fillStyle = '#EDE9DF'; g.fill(box(x + 3, y + 2.4, w - 3, hh - 3, [0, 2, 2, 0])); g.strokeStyle = fade(INK, .16); g.lineWidth = .6; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + W + .9 + i * 1.1, y + 4); g.lineTo(x + W + .9 + i * 1.1, y + hh - 2); g.stroke(); }
    g.save(); g.clip(p); face(g, im, x, y, W, hh, o, { size: 17, tint: .42 }); const r = g.createLinearGradient(x, 0, x + W, 0); [[0, fade(INK, .3)], [.02, 'rgba(255,255,255,.3)'], [.045, 'rgba(255,255,255,.05)'], [.06, fade(INK, .3)], [.075, fade(INK, .05)], [.1, 'rgba(255,255,255,.14)'], [.3, 'rgba(255,255,255,0)'], [.94, 'rgba(255,255,255,0)'], [1, fade(INK, .12)]].forEach(([t, c]) => r.addColorStop(t, c)); g.fillStyle = r; g.fillRect(x, y, W, hh); g.fillStyle = ramp(g, 0, 0, -w * .5, -hh * .5, w * .5, hh * .5, [[0, 'rgba(255,255,255,.22)'], [.4, 'rgba(255,255,255,0)'], [1, fade(INK, .08)]]); g.fillRect(x, y, W, hh); g.restore(); g.lineWidth = .7; g.strokeStyle = fade(INK, .24); g.stroke(p);
  },
  // 其他：裝在自黏的透明袋裡
  other(g, im, w, hh, o) {
    const x = -w / 2, y = -hh / 2, flap = 17, p = box(x, y, w, hh, 2.5), m = 8, q = box(x + m, y + flap + 5, w - m * 2, hh - flap - m - 5, 2.5); if (o.shadow !== false) { haze(g, p, 13, fade(INK, .22), { dy: 7 }); haze(g, p, 2.6, fade(INK, .18), { dy: 1.2 }); } g.fillStyle = 'rgba(236,241,247,.62)'; g.fill(p); haze(g, q, 4, fade(INK, .32), { dy: 1.6 }); g.save(); g.clip(q); face(g, im, x + m, y + flap + 5, w - m * 2, hh - flap - m - 5, o, { size: 16 }); g.restore();
    g.save(); g.clip(p); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x, y, w, flap); g.fillStyle = 'rgba(206,218,232,.7)'; g.fillRect(x, y + flap - 6, w, 4.4); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(x, y + flap - .8, w, 1); const r = rng(o.seed || 'z'); for (let i = 0; i < 5; i++) { const a = x + w * (.05 + r() * .9), b = y + hh * (.25 + r() * .6), s = new Path2D(); s.moveTo(a, b); s.quadraticCurveTo(a + 6 + r() * 14, b + 10 + r() * 18, a + r() * 9 - 4, b + 26 + r() * 30); haze(g, s, 2.4, 'rgba(255,255,255,.6)', { stroke: 1 }); haze(g, s, 2.6, fade(INK, .12), { stroke: 1, dx: 1.6 }); }
    g.fillStyle = ramp(g, 0, 0, -w * .5, -hh * .4, w * .5, hh * .4, [[0, 'rgba(255,255,255,.34)'], [.24, 'rgba(255,255,255,.1)'], [.36, 'rgba(255,255,255,0)'], [.62, 'rgba(255,255,255,0)'], [.72, 'rgba(255,255,255,.13)'], [.8, 'rgba(255,255,255,0)']]); g.fillRect(x, y, w, hh); g.restore(); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke(box(x + 1, y + 1, w - 2, hh - 2, 2)); g.strokeStyle = 'rgba(104,122,148,.36)'; g.stroke(p);
  }
};
/** 圓角矩形邊上的一點（角度均分） */
function edge(a, b, r, t) { const c = Math.cos(t), s = Math.sin(t), k = 1 / Math.max(Math.abs(c) / a, Math.abs(s) / b); let x = c * k, y = s * k; const cx = a - r, cy = b - r; if (Math.abs(x) > cx && Math.abs(y) > cy) { const ox = Math.sign(x) * cx, oy = Math.sign(y) * cy, d = c * ox + s * oy, q = d + Math.sqrt(Math.max(0, d * d - ox * ox - oy * oy + r * r)); x = c * q; y = s * q; } return [x, y]; }
/** 以 (0,0) 為中心畫一件。o：{ label 沒照片時寫的字, hue, seed, shadow:false } */
export function drawThing(g, type, im, o = {}) { const { w, h: hh } = sizeOf(type, im); g.save(); (ART[type] || ART.other)(g, im, w, hh, o); g.restore(); return { w, h: hh }; }

// ---------- 放在畫面上的一件 ----------
/** 照片的寬高比：看過的都記著，拖一件上去時馬上知道多大 */
export const ratios = new Map(), ears = new Set(); let told = 0;
const learn = (id, a) => { a = Math.round(a * 1000) / 1000; if (ratios.get(id) === a) return; ratios.set(id, a); clearTimeout(told); told = setTimeout(() => { for (const f of [...ears]) f(); }, 180); };
/** 剛知道照片是橫的還是直的：架子要重新排。回傳取消的函式 */
export const learned = (fn) => { ears.add(fn); return () => ears.delete(fn); };
const seen = new WeakMap(); let eye = null;
const look = (el, fn) => { if (!('IntersectionObserver' in window)) { fn(); return; } seen.set(el, fn); (eye ||= new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) { eye.unobserve(e.target); seen.get(e.target)?.(); seen.delete(e.target); } else if (!e.target.isConnected) { eye.unobserve(e.target); seen.delete(e.target); } } }, { rootMargin: '260px' })).observe(el); };
/** thing(東西, { u: 一個單位幾 px, key, id 用哪張照片 })：看得到才畫；高度跟實際大小走，放在架上會高高低低 */
export function thing(it, { u = .8, key, class: c, photoId = it.photos?.[0], ghost = false, box: fit } = {}) {
  const type = TYPES[it.type] ? it.type : 'other', sig = [type, photoId, u, it.name, it.hue, fit].join('|');
  return h('canvas.dg-thing', { key: key ?? it.id, class: [c, ghost && 'ghost'], keep: true, 'aria-hidden': 'true', ref: (el) => {
    if (el.__sig === sig) return; el.__sig = sig; size(el, sizeOf(type, ratios.has(photoId) ? { width: ratios.get(photoId), height: 1 } : null), u, fit);
    look(el, async () => {
      const [im] = await Promise.all([photo(photoId), fonts()]); if (im) learn(photoId, ratio(im)); if (el.__sig !== sig || !el.isConnected) return; const s = sizeOf(type, im), [k, pad] = size(el, s, u, fit), dpr = Math.min(3, window.devicePixelRatio || 1) * (document.documentElement.classList.contains('wos-wide') ? 1.4 : 1), g = el.getContext('2d');
      el.width = Math.round((s.w * k + pad * 2) * dpr); el.height = Math.round((s.h * k + pad * 2) * dpr); g.setTransform(dpr * k, 0, 0, dpr * k, el.width / 2, el.height / 2); drawThing(g, type, im, { label: it.name, hue: it.hue, seed: it.id }); el.classList.add('ok');
    });
  } });
}
/** 影子要留邊，用負的外距收回來，排版時還是實際大小。fit：塞進這麼大的方框 */
function size(el, s, u, fit) { const k = fit ? Math.min(fit / s.w, fit / s.h, u * 1.6) : u, pad = Math.max(12, Math.round(26 * k)); el.style.width = s.w * k + pad * 2 + 'px'; el.style.height = s.h * k + pad * 2 + 'px'; el.style.margin = -pad + 'px'; return [k, pad]; }
