// 畫素材用的工具：同一個種子永遠畫出一樣的東西（撕紙的邊、紙的紋理、手畫的線），所以螢幕和輸出的圖不會不同。
export const TAU = Math.PI * 2;
export const rng = (seed) => { let a = (seed | 0) || 7; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** 字串 → 固定的種子 */
export const seedOf = (s) => { let n = 5381; for (const c of String(s)) n = (Math.imul(n, 33) ^ c.codePointAt(0)) | 0; return n >>> 0; };

// ---------- 顏色 ----------
const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + [0, 1, 2].map((i) => Math.round(x[i] + (y[i] - x[i]) * t).toString(16).padStart(2, '0')).join(''); };
export const dark = (c, t) => mix(c, '#1C1A18', t);
export const light = (c, t) => mix(c, '#FFFFFF', t);
export const fade = (c, a) => { const [r, g, b] = hex(c); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; };
export const lum = (c) => { const [r, g, b] = hex(c); return (r * .299 + g * .587 + b * .114) / 255; };

// ---------- 紙 ----------
const tiles = new Map();
/** 一小塊雜點：鋪在紙上就有紙的顆粒。soft＝比較大的斑，像手抄紙 */
function tile(soft) {
  if (tiles.has(soft)) return tiles.get(soft); const n = 192, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n), r = rng(soft ? 91 : 17), v = new Float32Array(n * n); for (let i = 0; i < v.length; i++) v[i] = r() + r() + r() - 1.5;
  let u = v; for (let k = 0; k < (soft ? 5 : 0); k++) { const o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) o[y * n + x] = (u[y * n + x] + u[y * n + (x + 1) % n] + u[((y + 1) % n) * n + x] + u[((y + 1) % n) * n + (x + 1) % n]) / 4; u = o; }
  const gain = soft ? 620 : 210; for (let i = 0; i < u.length; i++) { const x = u[i]; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = x < 0 ? 30 : 255; d.data[i * 4 + 3] = Math.min(255, Math.abs(x) * gain); } g.putImageData(d, 0, 0); tiles.set(soft, c); return c;
}
/** 在這個形狀裡鋪上顆粒 */
export function grain(g, path, a = .1, { soft = false, size = 1 } = {}) { g.save(); if (path) g.clip(path); g.globalAlpha *= a; const p = g.createPattern(tile(soft), 'repeat'); g.scale(size, size); g.fillStyle = p; g.fillRect(-4000, -4000, 8000, 8000); g.restore(); }
/** 影子不吃座標縮放，所以要乘上現在的倍率 */
export function shade(g, o, blur, dy, a = .24, color = '52,44,36') { const k = o.k || 1, t = -(o.turn || 0), d = dy * k; g.shadowColor = 'rgba(' + color + ',' + a + ')'; g.shadowBlur = blur * k; g.shadowOffsetX = -Math.sin(t) * d; g.shadowOffsetY = Math.cos(t) * d; }
export const noShade = (g) => { g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetX = g.shadowOffsetY = 0; };
/** 一張紙：影子、底色、顆粒 */
export function sheet(g, o, path, color, { blur = 7, dy = 2.5, a = .24, grit = .1, soft = .07, rule } = {}) { g.save(); if (blur) shade(g, o, blur, dy, a); g.fillStyle = color; g.fill(path, rule || 'nonzero'); g.restore(); if (grit) grain(g, path, grit); if (soft) grain(g, path, soft * (lum(color) > .82 ? .45 : 1), { soft: true, size: 2 }); }

// ---------- 形狀 ----------
/** 沿著一條邊走，每一步往兩旁抖一點：大的起伏加小的毛邊 */
export function edge(r, x0, y0, x1, y1, amp = 2, step = 5) {
  const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / step)), nx = -(y1 - y0) / L, ny = (x1 - x0) / L, wave = [r() * TAU, r() * TAU, r() * TAU], out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, s = t * L, end = Math.min(1, Math.min(t, 1 - t) * n / 1.5), v = (Math.sin(s / 34 + wave[0]) * .55 + Math.sin(s / 13 + wave[1]) * .45 + Math.sin(s / 7 + wave[2]) * .3 + (r() - .5) * 1.5) * amp * end; out.push([x0 + (x1 - x0) * t + nx * v, y0 + (y1 - y0) * t + ny * v]); }
  return out;
}
export const poly = (pts, close = true) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (close) p.closePath(); return p; };
/** 圓滑地連起來 */
export const curve = (pts, close = false) => { const p = new Path2D(), n = pts.length; if (close) { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(pts[n - 1], pts[0]); p.moveTo(...s); for (let i = 0; i < n; i++) p.quadraticCurveTo(...pts[i], ...m(pts[i], pts[(i + 1) % n])); p.closePath(); } else { p.moveTo(...pts[0]); for (let i = 1; i < n - 1; i++) p.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); p.lineTo(...pts[n - 1]); } return p; };
export const box = (x, y, w, h, r = 0) => { const p = new Path2D(); if (!r) { p.rect(x, y, w, h); return p; } const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r]; p.moveTo(x + a, y); p.lineTo(x + w - b, y); p.arcTo(x + w, y, x + w, y + b, b); p.lineTo(x + w, y + h - c); p.arcTo(x + w, y + h, x + w - c, y + h, c); p.lineTo(x + d, y + h); p.arcTo(x, y + h, x, y + h - d, d); p.lineTo(x, y + a); p.arcTo(x, y, x + a, y, a); p.closePath(); return p; };
export const oval = (x, y, a, b = a, t = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, t, 0, TAU); return p; };
/** 撕下來的紙。sides：哪幾邊是撕的（t r b l），其他邊是裁的。回傳 [整張（含撕開露出的白心）, 有顏色的那一層] */
export function torn(r, x, y, w, h, { sides = 'trbl', amp = 2.4, core = 4 } = {}) {
  const C = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], out = [], inn = [], mid = [x + w / 2, y + h / 2];
  'trbl'.split('').forEach((s, i) => { const a = C[i], b = C[(i + 1) % 4]; if (!sides.includes(s)) { out.push(a, b); inn.push(a, b); return; } const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, f = nx * (mid[0] - a[0]) + ny * (mid[1] - a[1]) > 0 ? 1 : -1, ph = r() * TAU, line = edge(r, ...a, ...b, amp, 4.5); line.forEach(([px, py], k) => { out.push([px, py]); const d = core * (.55 + .45 * Math.sin(k / 6 + ph) + .5 * r()) * f * Math.min(1, Math.min(k, line.length - 1 - k) / 2 + .3); inn.push([px + nx * d, py + ny * d]); }); });
  return [poly(out), poly(inn)];
}
/** 用筆畫的一條線：粗細會變，頭尾收尖。pts 先經過 smooth() 比較順 */
export function ink(g, pts, w, r, { taper = .5, rough = .25, color } = {}) {
  const L = [], R = [], n = pts.length; for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = i / (n - 1), k = w / 2 * (1 - taper + taper * Math.min(1, Math.sin(Math.PI * Math.min(.97, Math.max(.03, t))) * 2.2)) * (1 + (r() - .5) * rough), nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; L.push([pts[i][0] + nx * k, pts[i][1] + ny * k]); R.unshift([pts[i][0] - nx * k, pts[i][1] - ny * k]); }
  if (color) g.fillStyle = color; g.fill(curve([...L, ...R], true));
}
/** 把控制點變成密一點的平滑曲線（Catmull-Rom） */
export function smooth(pts, per = 12) { const out = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < per; k++) { const t = k / per, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } out.push(pts.at(-1)); return out; }
/** 印得不均勻：挖掉一些小點（只在自己的畫布上用） */
export function worn(g, r, w, h, n = 160, big = 1.6) { g.save(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.globalAlpha = .25 + r() * .6; g.fill(oval(r() * w, r() * h, .3 + r() * r() * big, .3 + r() * r() * big, r() * 3)); } g.restore(); }
/** 一片葉子：從 x,y 往 a 的方向長，len 長、wid 半寬。belly＝最胖的位置 */
export function leaf(x, y, a, len, wid, { belly = .42, tip = .12, bend = 0 } = {}) {
  const c = Math.cos(a), s = Math.sin(a), at = (u, v) => { const q = v + bend * (u / len) ** 2; return [x + u * c - q * s, y + u * s + q * c]; }, p = new Path2D();
  p.moveTo(...at(0, 0)); p.bezierCurveTo(...at(len * belly * .45, -wid * .95), ...at(len * (belly + .22), -wid * 1.12), ...at(len, 0)); p.bezierCurveTo(...at(len * (belly + .22 + tip * .2), wid * 1.12), ...at(len * belly * .45, wid * .95), ...at(0, 0)); p.closePath(); return p;
}
