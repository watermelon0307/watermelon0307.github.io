// 畫東西用的筆：布、皮、紙、木頭、金屬、壓克力，和一致的光（從上面偏左來）。全部用 canvas 畫，沒有圖檔。
//   g 是已經縮放好的 2D 畫筆，單位都是「板子的單位」；影子和反光的方向照畫面算，東西轉了光也不會跟著轉。
import { mediaURL } from '../../social/media.mjs';

export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const hash = (s) => { let n = 2166136261; for (const c of String(s)) n = Math.imul(n ^ c.codePointAt(0), 16777619); return n >>> 0; };
/** 同一個種子永遠給同一串數字：每次畫出來都一樣 */
export const rng = (seed) => { let a = hash(seed); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const pickOf = (list, seed) => list[hash(seed) % list.length];

// ---------- 顏色 ----------
export const rgb = (hex) => { const n = parseInt(String(hex).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
export const hex = (c) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return hex(p.map((x, i) => x + (q[i] - x) * k)); };
export const fade = (c, k) => { const p = rgb(c); return `rgba(${p[0]},${p[1]},${p[2]},${k})`; };
export const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
export const INK = '#141A28';   // 影子一律帶一點藍，不用純黑

// ---------- 形狀 ----------
export const box = (x, y, w, h, r = 0) => { const p = new Path2D(); const q = Array.isArray(r) ? r : [r, r, r, r], m = Math.min(w, h) / 2, [a, b, c, d] = q.map((v) => Math.min(v, m)); p.moveTo(x + a, y); p.lineTo(x + w - b, y); p.arcTo(x + w, y, x + w, y + b, b); p.lineTo(x + w, y + h - c); p.arcTo(x + w, y + h, x + w - c, y + h, c); p.lineTo(x + d, y + h); p.arcTo(x, y + h, x, y + h - d, d); p.lineTo(x, y + a); p.arcTo(x, y, x + a, y, a); p.closePath(); return p; };
export const oval = (x, y, rx, ry = rx, rot = 0) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); return p; };
export const poly = (...pts) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
export const path = (d) => new Path2D(d);
export const both = (...ps) => { const p = new Path2D(); ps.forEach((x) => p.addPath(x)); return p; };

/** 畫面上「往下」在這支筆的座標裡是哪個方向：東西轉了，光還是從上面來 */
export function light(g) { const m = g.getTransform(), k = Math.hypot(m.a, m.b) || 1, c = m.a / k, s = m.b / k; return { k, at: (x, y) => [x * c + y * s, -x * s + y * c], c, s }; }
/** 照畫面方向的直線漸層：從 (x0,y0) 到 (x1,y1)，相對於中心 */
export function ramp(g, cx, cy, x0, y0, x1, y1, stops) { const l = light(g), a = l.at(x0, y0), b = l.at(x1, y1), r = g.createLinearGradient(cx + a[0], cy + a[1], cx + b[0], cy + b[1]); for (const [t, c] of stops) r.addColorStop(t, c); return r; }
export function glow(g, x, y, r0, r1, stops) { const r = g.createRadialGradient(x, y, r0, x, y, r1); for (const [t, c] of stops) r.addColorStop(t, c); return r; }

const FAR = 30000;
/** 只畫出糊掉的那一層（影子、柔光）：b 是糊的程度，dx/dy 照畫面方向 */
export function haze(g, p, b, color, { dx = 0, dy = 0, stroke = 0, clip, rule } = {}) {
  const m = g.getTransform(), k = Math.hypot(m.a, m.b) || 1; g.save(); if (clip) g.clip(clip, rule || 'nonzero');
  g.shadowColor = color; g.shadowBlur = b * k; g.shadowOffsetX = dx * k + FAR; g.shadowOffsetY = dy * k; g.setTransform(m.a, m.b, m.c, m.d, m.e - FAR, m.f);
  g.fillStyle = g.strokeStyle = '#000'; if (stroke) { g.lineWidth = stroke; g.stroke(p); } else g.fill(p); g.restore();
}
/** 往裡面的影子：像挖進去的凹槽、布邊的厚度 */
export function sunk(g, p, b, color, { dx = 0, dy = 0, w = b * 2 } = {}) {
  const m = g.getTransform(), k = Math.hypot(m.a, m.b) || 1; g.save(); g.clip(p); g.shadowColor = color; g.shadowBlur = b * k; g.shadowOffsetX = dx * k + FAR; g.shadowOffsetY = dy * k; g.setTransform(m.a, m.b, m.c, m.d, m.e - FAR, m.f);
  const ring = new Path2D(); ring.rect(-6000, -6000, 12000, 12000); ring.addPath(p); g.fillStyle = '#000'; g.fill(ring, 'evenodd'); g.lineWidth = w * .1; g.stroke(p); g.restore();
}
/** 東西放在平面上的影子：貼地一圈深的，外面一圈淡的 */
export function rest(g, p, size, k = 1) { haze(g, p, size * .3, fade(INK, .22 * k), { dy: size * .12 }); haze(g, p, size * .07, fade(INK, .3 * k), { dy: size * .03 }); }

// ---------- 質感：一小塊可以重複貼的紋理，灰階，用 multiply／soft-light 疊上去 ----------
const tiles = new Map();
const noise = (size, seed, f) => { const c = canvas(size, size), g = c.getContext('2d'), d = g.createImageData(size, size), r = rng(seed); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = f(x, y, r), i = (y * size + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.max(0, Math.min(255, v)); d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return c; };
/** 會無縫接起來的柔和起伏：幾層不同大小的格子點內插 */
const cloud = (size, seed, octaves) => { const r = rng(seed), layers = octaves.map(([n, a, m = n]) => ({ n, m, a, v: Array.from({ length: n * m }, () => r()) })), s = (t) => t * t * (3 - 2 * t); return (x, y) => { let o = 0; for (const { n, m, a, v } of layers) { const u = x / size * n, w = y / size * m, i = Math.floor(u), j = Math.floor(w), p = s(u - i), q = s(w - j), at = (e, f) => v[(f % m) * n + e % n]; o += a * ((at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q - .5); } return o; }; };
const MAKE = {
  canvas: () => { const r = rng('weave'), warp = Array.from({ length: 96 }, () => r() * 22 - 11), weft = Array.from({ length: 96 }, () => r() * 22 - 11), cl = cloud(192, 'w2', [[4, 14], [12, 10]]); return noise(192, 'c', (x, y, n) => { const i = x >> 1, j = y >> 1, up = (i + j) & 1, e = up ? (y & 1 ? -20 : 6) : (x & 1 ? -16 : 10); return 232 + e + (up ? warp[i] : weft[j]) + cl(x, y) * .7 + n() * 10 - 5; }); },
  nylon: () => { const cl = cloud(128, 'ny', [[3, 12], [9, 8]]); return noise(128, 'n', (x, y, n) => 238 + ((x + y) % 4 < 2 ? 7 : -9) + cl(x, y) + n() * 10 - 5); },
  leather: () => { const c = cloud(256, 'l1', [[64, 50], [116, 34], [24, 12], [5, 7]]), at = (x, y) => c((x + 256) % 256, (y + 256) % 256); return noise(256, 'l', (x, y, n) => { const v = at(x, y), e = v - at(x + 1, y + 2); return 236 + e * 1.5 + v * .12 + n() * 5; }); },
  felt: () => { const cl = cloud(160, 'f1', [[40, 26], [80, 22], [6, 14]]); return noise(160, 'f', (x, y, n) => 230 + cl(x, y) + n() * 18 - 9); },
  paper: () => { const cl = cloud(256, 'p1', [[5, 8], [64, 9], [128, 8]]); return noise(256, 'p', (x, y, n) => 236 + cl(x, y) + n() * 9 - 4); },
  wood: () => { const r = rng('wood'), a = cloud(512, 'wd', [[2, 34, 5], [4, 16, 11]]), line = Array.from({ length: 512 }, () => r()); return noise(512, 'w', (x, y, n) => { const bend = a(x, y) * .9, t = (y + bend + 1024) % 512, i = Math.floor(t), f = t - i, l = line[i % 512] * (1 - f) + line[(i + 1) % 512] * f, ring = Math.sin((y + bend * 2.4) / 512 * Math.PI * 22) * 9; return 224 + ring + (l - .5) * 36 + (n() - .5) * 9; }); },
  grain: () => noise(128, 'g', (x, y, n) => 128 + (n() - .5) * 90)
};
export const tile = (name) => { if (!tiles.has(name)) tiles.set(name, MAKE[name]()); return tiles.get(name); };
/** 在 p 裡面鋪一層紋理。scale：一個紋理點有多大（板子的單位） */
export function weave(g, p, name, k = .5, scale = 1, mode = 'multiply', turn = 0) { const t = g.createPattern(tile(name), 'repeat'); t.setTransform(new DOMMatrix().rotate(turn).scale(scale)); g.save(); g.clip(p); g.globalCompositeOperation = mode; g.globalAlpha = k; g.fillStyle = t; g.fillRect(-6000, -6000, 12000, 12000); g.restore(); }

/** 一塊有厚度的布或皮：底色、上亮下暗、紋理、邊緣往裡收 */
export function cloth(g, p, color, { tex = 'canvas', k = .7, scale = 1.6, h = 600, y = 0, soft = 26, deep = .34 } = {}) {
  g.save(); g.fillStyle = color; g.fill(p); g.clip(p); const r = g.createLinearGradient(0, y, 0, y + h); r.addColorStop(0, 'rgba(255,255,255,.2)'); r.addColorStop(.35, 'rgba(255,255,255,0)'); r.addColorStop(1, fade(INK, .2)); g.fillStyle = r; g.fillRect(-3000, -3000, 6000, 6000); g.restore();
  weave(g, p, tex, k, scale); sunk(g, p, soft, fade(INK, deep), { dy: -soft * .35 }); sunk(g, p, soft * .22, 'rgba(255,255,255,.5)', { dy: soft * .14 }); sunk(g, p, 2.4, fade(INK, .3));
}
/** 縫線：一針一針，上緣亮、下面有凹痕 */
export function stitch(g, p, color, { w = 3, len = 13, gap = 7 } = {}) { g.save(); g.lineCap = 'round'; g.setLineDash([]); g.strokeStyle = fade(INK, .13); g.lineWidth = w * 2.1; g.stroke(p); g.setLineDash([len, gap]); g.translate(0, w * .45); g.strokeStyle = fade(INK, .4); g.lineWidth = w; g.stroke(p); g.translate(0, -w * .45); g.strokeStyle = color; g.stroke(p); g.translate(0, -w * .22); g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = w * .36; g.stroke(p); g.restore(); }
const METAL = { silver: ['#5F6672', '#D9DEE6', '#8B93A0', '#F7F9FC', '#7B8390'], gold: ['#6E5527', '#E6CD90', '#A98643', '#FBF0CF', '#8C6C31'], dark: ['#1E222B', '#6B7280', '#333945', '#98A1AF', '#262B35'] };
/** 一條金屬線（環、鏈、扣）：外緣暗、中間亮 */
export function metal(g, p, w, kind = 'silver') { const m = METAL[kind]; g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = m[0]; g.stroke(p); g.lineWidth = w * .76; g.strokeStyle = m[2]; g.stroke(p); g.translate(-w * .05, -w * .1); g.lineWidth = w * .44; g.strokeStyle = m[1]; g.stroke(p); g.translate(-w * .04, -w * .08); g.lineWidth = w * .16; g.strokeStyle = m[3]; g.stroke(p); g.restore(); }
export const metalFill = (g, x, y, w, h, kind = 'silver', flat) => { const m = METAL[kind], r = flat ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h); [[0, m[1]], [.18, m[3]], [.42, m[2]], [.6, m[1]], [.82, m[2]], [1, m[0]]].forEach(([t, c]) => r.addColorStop(t, c)); return r; };

// ---------- 照片 ----------
const shots = new Map();
/** 個人媒體編號 → 可以畫的圖；讀不到回 null，不會害整張畫壞掉 */
export function photo(id) {
  if (!id) return Promise.resolve(null);
  if (!shots.has(id)) { const p = Promise.resolve(id.startsWith?.('blob:') || id.startsWith?.('data:') || /^[./]/.test(id) ? id : mediaURL(id)).then((u) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('圖片讀不到')); im.src = u; })).then((im) => { im.clear = alpha(im); im.hue = average(im); return im; }).catch(() => { shots.delete(id); return null; }); shots.set(id, p); if (shots.size > 160) shots.delete(shots.keys().next().value); }
  return shots.get(id);
}
const probe = (im, n) => { const c = canvas(n, n), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, n, n); return g.getImageData(0, 0, n, n).data; };
/** 去背過的圖（四個角是透明的） */
const alpha = (im) => { const d = probe(im, 12), a = (x, y) => d[(y * 12 + x) * 4 + 3]; return [a(0, 0), a(11, 0), a(0, 11), a(11, 11)].filter((v) => v < 40).length >= 3; };
const average = (im) => { const d = probe(im, 10); let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const k = d[i + 3] / 255 * (.2 + (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255); r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; n += k; } return n ? hex([r / n, g / n, b / n]) : '#8A93A3'; };
/** 裁滿：照片蓋滿一個框，人像偏上面 */
export function cover(g, im, x, y, w, h, { fy = .36, zoom = 1 } = {}) { const a = im.naturalWidth || im.width, b = im.naturalHeight || im.height, k = Math.max(w / a, h / b) * zoom, sw = w / k, sh = h / k; g.imageSmoothingQuality = 'high'; g.drawImage(im, (a - sw) / 2, (b - sh) * (b > a ? fy : .5), sw, sh, x, y, w, h); }

// ---------- 字 ----------
export const SERIF = '"Songti TC","Noto Serif TC","Noto Serif CJK TC","Source Han Serif TC",STSong,PMingLiU,Georgia,serif', SANS = '-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif', LATIN = 'WarmthLatin,"Cormorant Garamond",Georgia,"Songti TC",serif', JOST = 'WarmthSans,Jost,"Helvetica Neue","PingFang TC",sans-serif', DIDONE = 'WarmthDidone,"Playfair Display",Didot,"Songti TC",serif', MONO = 'ui-monospace,Menlo,"SF Mono",monospace';
let lettered = null;
/** 畫之前先把內嵌字型叫進來，不然第一次會是別的字 */
export const fonts = () => (lettered ||= Promise.all(['400 20px WarmthLatin', '300 20px WarmthLatin', '400 20px WarmthSans', '500 20px WarmthSans', '900 20px WarmthDidone'].map((f) => document.fonts?.load(f).catch(() => {}))).then(() => {}));
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/;
/** 一行字放不下就縮小，縮到底還放不下就截掉 */
export function line(g, text, x, y, max, { size, min = size * .62, weight = 400, face = SERIF, gap = 0, align = 'left' } = {}) {
  let t = String(text || ''), s = size; const set = () => { g.font = `${weight} ${s}px ${face}`; if ('letterSpacing' in g) g.letterSpacing = gap * s + 'px'; }; set(); while (s > min && g.measureText(t).width > max) { s -= Math.max(.5, size * .03); set(); }
  if (g.measureText(t).width > max) { const c = [...t]; while (c.length > 1 && g.measureText(c.join('') + '…').width > max) c.pop(); t = c.join('') + '…'; }
  g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); const w = g.measureText(t).width; if ('letterSpacing' in g) g.letterSpacing = '0px'; return { w, s };
}
/** 會換行的字：先在空格斷，斷不了才拆字；最後一行不會只剩一個字。回傳畫了幾行 */
export function lines(g, text, x, y, max, rows, { size, weight = 400, face = SERIF, lead = 1.45, align = 'left' } = {}) {
  g.font = `${weight} ${size}px ${face}`; const wide = (s) => g.measureText(s).width, fold = (parts, w) => { const o = []; let cur = ''; for (const c of parts) { if (cur && wide((cur + c).trimEnd()) > w) { o.push(cur.trimEnd()); cur = c.trimStart(); } else cur += c; } if (cur.trim()) o.push(cur.trimEnd()); return o; };
  const t = String(text || '').trim(), words = t.split(/(?<=\s)/), chars = t.split(/(\s+|[\u2e80-\ua4cf\uff00-\uffef])/).filter(Boolean); let out = words.length > 1 && words.every((w) => wide(w.trimEnd()) <= max) ? fold(words, max) : fold(chars, max);
  if (out.length > rows) out = fold(chars, max); else if (out.length > 1 && [...out.at(-1)].length < 3 && out.length <= rows) { let w = max; while (w > size * 2 && fold(chars, w - size * .5).length === out.length) w -= size * .5; out = fold(chars, w); }
  g.textAlign = align; g.textBaseline = 'alphabetic'; out.slice(0, rows).forEach((r, i) => { let s = r; if (i === rows - 1 && out.length > rows) s = [...r].slice(0, -1).join('') + '…'; while ([...s].length > 1 && wide(s) > max) s = [...s].slice(0, -2).join('') + '…'; g.fillText(s, x, y + i * size * lead); }); return Math.min(rows, out.length);
}
const TURN = /[ー〜～…—「」『』（）()《》〈〉【】\-]/;
/** 直排：中日文一個字一個字往下，英文數字整段轉 90 度。回傳用掉的長度；g 為空只量長度 */
export function column(g, text, x, y, { size, weight = 400, face = SERIF, gap = .06, draw = true } = {}) {
  g.font = `${weight} ${size}px ${face}`; g.textAlign = 'center'; g.textBaseline = 'middle'; let at = y;
  for (const run of String(text || '').match(/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6…—]|[^\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6…—]+/g) || []) {
    if (WIDE.test(run) || TURN.test(run)) { if (draw) { if (TURN.test(run)) { g.save(); g.translate(x, at + size / 2); g.rotate(Math.PI / 2); g.fillText(run, 0, 0); g.restore(); } else if (/[、。，]/.test(run)) g.fillText(run, x + size * .55, at + size * -.05); else g.fillText(run, x, at + size / 2); } at += size * (/[、。，]/.test(run) ? .55 : 1) + size * gap; }
    else { const t = run.trim(); if (!t) { at += size * .4; continue; } const w = g.measureText(t).width; if (draw) { g.save(); g.translate(x, at + w / 2); g.rotate(Math.PI / 2); g.fillText(t, 0, size * .02); g.restore(); } at += w + size * gap; }
  }
  return at - y - size * gap;
}
/** 條碼：照內容排，看起來像真的，但不是任何真的編號 */
export function barcode(g, seed, x, y, w, h, color = '#1B2130', tall = false) { const r = rng('bar' + seed), len = tall ? h : w; let at = 0; g.fillStyle = color; while (at < len) { const b = (1 + Math.floor(r() * 3)) * len / 150, s = (1 + Math.floor(r() * 3)) * len / 150; if (at + b > len) break; if (tall) g.fillRect(x, y + at, w, b); else g.fillRect(x + at, y, b, h); at += b + s; } }
export const bytes = (c, type = 'image/png', q) => new Promise((ok, no) => { try { c.toBlob((b) => (b ? ok(b) : no(new Error('這張圖太大了，做不出來。'))), type, q); } catch { no(new Error('這個瀏覽器不讓網頁把畫面存成圖片，可以改用系統截圖。')); } });

/** 沒有照片時的圖案：一輪日、幾道山，同一個墨色 */
export const scene = (g, x, y, w, h, c, seed) => { const r = rng('s' + seed), s = g.createLinearGradient(0, y, 0, y + h); s.addColorStop(0, mix(c, '#FFFFFF', .62)); s.addColorStop(1, mix(c, '#FFF6E6', .86)); g.fillStyle = s; g.fillRect(x, y, w, h); g.fillStyle = mix(c, '#FFFFFF', .9); g.fill(oval(x + w * (.25 + r() * .5), y + h * .32, w * .12)); for (let i = 0; i < 4; i++) { const b = y + h * (.46 + i * .13), p = new Path2D(); p.moveTo(x, y + h); p.lineTo(x, b); let a = r() * 6; for (let k = 0; k <= 14; k++) p.lineTo(x + w / 14 * k, b + Math.sin(a += .5 + r() * .4) * h * (.07 - i * .01) - r() * h * .02); p.lineTo(x + w, y + h); p.closePath(); g.fillStyle = mix(c, '#FFFFFF', .56 - i * .15); g.fill(p); } };
