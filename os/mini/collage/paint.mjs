// 拼貼的畫法：編輯畫面上的每一個東西、清單上的縮圖、輸出的大圖，全部走 paintEl()，所以存出來的圖跟螢幕上一樣。
//
// 一張拼貼 data = { f 版面, bg:{ c 紙色, p 紋路 }, 'e:<編號>': 元素 … }。紙寬固定是 1000 單位，高看版面。
// 元素：x、y 是外框中心，r 角度，z 疊放順序，t 是種類
//   照片 { t:'p', b 圖片編號, w, h 露出來的大小, m 邊框, c:[u,v,s] 對準哪裡與放大幾倍, k 色調, n 寫在邊上的字 }
//   文字 { t:'t', s 字, f 字體, size, w 最寬, c 顏色, a 對齊, v 直排, b 粗, lh, ls, p 底 }
//   素材 { t:'a', i 哪一樣, w, h, c 顏色, q 種子, s 上面的字, m 左右翻 }
import { artOf, artSize, drawArt } from './art.mjs';
import { layout, draw as write, fontsReady } from './type.mjs';
import { TAU, rng, seedOf, box, oval, poly, torn, edge, grain, shade, sheet, fade, lum, dark } from './ink.mjs';

export const FORMATS = {
  tall: { name: '直式', r: 4 / 3, px: 2400 }, square: { name: '方形', r: 1, px: 2700 }, post: { name: '明信片', r: 100 / 148, px: 3000 }, strip: { name: '長條', r: 2.6, px: 1600 }
};
export const ratio = (doc) => (FORMATS[doc?.f] || FORMATS.tall).r;
export const PAPERS = [['#FBFAF6', '雪白'], ['#F5EFE3', '米白'], ['#E8DDCA', '燕麥'], ['#C7A47C', '牛皮'], ['#DDE6EC', '霧藍'], ['#D8DFD2', '灰綠'], ['#EFDFDB', '藕粉'], ['#DFDCE8', '丁香'], ['#CDCCC6', '石灰'], ['#7F93A3', '舊藍'], ['#3B4A44', '墨綠'], ['#5B3238', '酒紅'], ['#2A2C31', '墨黑']];
export const WEAVES = [['', '素面'], ['grid', '方格'], ['dot', '點陣'], ['rule', '橫線'], ['letter', '直行'], ['linen', '亞麻'], ['press', '水彩紙'], ['kraft', '纖維']];
export const INKS = ['#2F3238', '#6B6257', '#A9584C', '#C08A3E', '#5F7560', '#4F6E88', '#7F6688', '#C27F88', '#FBF8F0'];

// ---------- 底紙 ----------
/** g 的座標已經是紙的單位 */
export function paintBack(g, H, bg) {
  const c = bg?.c || PAPERS[1][0], p = bg?.p || '', d = lum(c) < .5, W = 1000, full = box(0, 0, W, H), ln = (a) => (d ? 'rgba(255,255,255,' + a + ')' : fade(dark(c, .55), a)), r = rng(29);
  g.fillStyle = c; g.fillRect(0, 0, W, H); g.save(); g.lineCap = 'butt';
  if (p === 'grid') { for (let i = 1; i * 25 < Math.max(W, H); i++) { g.strokeStyle = ln(i % 4 ? .13 : .24); g.lineWidth = 1; g.beginPath(); g.moveTo(i * 25, 0); g.lineTo(i * 25, H); g.moveTo(0, i * 25); g.lineTo(W, i * 25); g.stroke(); } }
  else if (p === 'dot') { g.fillStyle = ln(.34); for (let y = 20; y < H; y += 25) for (let x = 12.5; x < W; x += 25) g.fillRect(x - 1.3, y - 1.3, 2.6, 2.6); }
  else if (p === 'rule') { g.strokeStyle = ln(.24); g.lineWidth = 1.2; for (let y = 78; y < H - 20; y += 38) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } }
  else if (p === 'letter') { const m = 46, n = Math.round((W - m * 2) / 62), s = (W - m * 2) / n; g.strokeStyle = d ? ln(.42) : 'rgba(171,89,77,.5)'; g.lineWidth = 3; g.strokeRect(m - 9, m - 9, W - m * 2 + 18, H - m * 2 + 18); g.lineWidth = 1.2; g.strokeRect(m, m, W - m * 2, H - m * 2); for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(m + i * s, m); g.lineTo(m + i * s, H - m); g.stroke(); } }
  else if (p === 'linen') { g.lineWidth = 1.5; for (let i = 0; i < Math.max(W, H) / 3; i++) { g.strokeStyle = i % 2 ? ln(.05 + r() * .07) : 'rgba(255,255,255,' + (.05 + r() * (d ? .05 : .2)) + ')'; g.beginPath(); if (i * 3 < W) { g.moveTo(i * 3, 0); g.lineTo(i * 3, H); } if (i * 3 < H) { g.moveTo(0, i * 3 + 1.5); g.lineTo(W, i * 3 + 1.5); } g.stroke(); } }
  else if (p === 'press') grain(g, full, d ? .05 : .085, { soft: true, size: 1.6 });
  else if (p === 'kraft') { for (let i = 0; i < H * 1.5; i++) { g.strokeStyle = r() < .5 ? ln(.05 + r() * .16) : 'rgba(255,255,255,' + (.06 + r() * .16) + ')'; g.lineWidth = .8; const x = r() * W, y = r() * H, a = r() * 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6, x + Math.cos(a + .5) * 13, y + Math.sin(a + .5) * 13); g.stroke(); } }
  g.restore(); grain(g, full, d ? .05 : .06);
}

// ---------- 照片的邊框 ----------
const B = (w, h) => Math.sqrt(w * h);
/** 每一種邊框在照片外面多出來多少（上右下左，照片大小的比例） */
export const FRAMES = [
  { id: '', name: '無邊' }, { id: 'white', name: '白邊', pad: [.048, .048, .048, .048] }, { id: 'pola', name: '拍立得', pad: [.062, .062, .24, .062], write: true }, { id: 'deckle', name: '花邊', pad: [.062, .062, .062, .062] },
  { id: 'torn', name: '撕邊', pad: [.014, .014, .014, .014] }, { id: 'stamp', name: '郵票', pad: [.07, .07, .07, .07] }, { id: 'corner', name: '相角' }, { id: 'round', name: '圓角' }, { id: 'oval', name: '橢圓' }, { id: 'arch', name: '拱形' },
  { id: 'film', name: '底片', pad: [.15, .02, .15, .02] }, { id: 'mat', name: '裱框', pad: [.15, .15, .15, .15] }
];
const FRAME = new Map(FRAMES.map((f) => [f.id, f]));
export const frameOf = (el) => FRAME.get(el.m || '') || FRAMES[0];
export function photoPad(el) { const p = frameOf(el).pad, b = B(el.w, el.h); return p ? p.map((x) => x * b) : [0, 0, 0, 0]; }
/** 圖片要露出哪一塊：回傳來源的 [x, y, w, h] */
export function windowOf(iw, ih, w, h, c) { const [u, v, s] = c || [.5, .5, 1], k = Math.max(w / iw, h / ih) * Math.max(1, s || 1), sw = Math.min(iw, w / k), sh = Math.min(ih, h / k); return [Math.max(0, Math.min(iw - sw, u * iw - sw / 2)), Math.max(0, Math.min(ih - sh, v * ih - sh / 2)), sw, sh]; }

export const LOOKS = [['', '原色'], ['fade', '褪色'], ['warm', '暖陽'], ['cool', '冷調'], ['film', '底片綠'], ['mono', '黑白'], ['sepia', '舊照']];
const curveOf = (fn) => { const t = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) t[i] = fn(i / 255) * 255; return t; }, S = (x, a) => x + a * Math.sin((x - .5) * TAU) / TAU * -1;
const LUT = {
  fade: { sat: .72, r: curveOf((x) => .085 + S(x, -.3) * .87), g: curveOf((x) => .08 + S(x, -.3) * .865), b: curveOf((x) => .1 + S(x, -.3) * .82) },
  warm: { sat: 1.02, r: curveOf((x) => .02 + S(x, .28) * 1.03), g: curveOf((x) => .015 + S(x, .24) * .985), b: curveOf((x) => .03 + S(x, .2) * .85) },
  cool: { sat: .86, r: curveOf((x) => .01 + S(x, .2) * .93), g: curveOf((x) => .025 + S(x, .2) * .97), b: curveOf((x) => .06 + S(x, .15) * .97) },
  film: { sat: .88, r: curveOf((x) => .03 + S(x, .3) * .97), g: curveOf((x) => .06 + S(x, .2) * .94), b: curveOf((x) => .07 + S(x, .1) * .84) },
  mono: { sat: 0, r: curveOf((x) => .02 + S(x, .42) * .96), g: curveOf((x) => .02 + S(x, .42) * .96), b: curveOf((x) => .02 + S(x, .42) * .95) },
  sepia: { sat: .08, r: curveOf((x) => .11 + S(x, .1) * .87), g: curveOf((x) => .075 + S(x, .1) * .83), b: curveOf((x) => .04 + S(x, .1) * .73) }
};
/** 換色調：一格一格算，不靠 canvas 的 filter（iPhone 的 Safari 沒有） */
export function toned(img, look, max = 1600) {
  const L = LUT[look], iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; if (!L) return img;
  const k = Math.min(1, max / Math.max(iw, ih)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(iw * k)); c.height = Math.max(1, Math.round(ih * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data; for (let i = 0; i < a.length; i += 4) { const y = a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114, s = L.sat; a[i] = L.r[Math.max(0, Math.min(255, y + (a[i] - y) * s)) | 0]; a[i + 1] = L.g[Math.max(0, Math.min(255, y + (a[i + 1] - y) * s)) | 0]; a[i + 2] = L.b[Math.max(0, Math.min(255, y + (a[i + 2] - y) * s)) | 0]; }
  g.putImageData(d, 0, 0); return c;
}

function photo(g, el, o, img) {
  const { w, h } = el, [t, r, b, l] = photoPad(el), m = el.m || '', q = rng(seedOf((el.b || '') + m)), H = h + t + b, W = w + l + r, k = Math.min(1.6, Math.max(.55, B(w, h) / 420)), win = box(l, t, w, h), paperC = '#FCFAF4', pic = (path) => {
    g.save(); if (path) g.clip(path); if (img) { const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, [sx, sy, sw, sh] = windowOf(iw, ih, w, h, el.c); g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, sw, sh, l, t, w, h); }
    else { g.fillStyle = '#D9D6CF'; g.fillRect(l, t, w, h); g.strokeStyle = 'rgba(80,76,70,.35)'; g.lineWidth = Math.max(2, w / 150); g.strokeRect(l + w * .36, t + h * .5 - w * .1, w * .28, w * .2); g.beginPath(); g.moveTo(l + w * .38, t + h * .5 + w * .07); g.lineTo(l + w * .46, t + h * .5 - w * .02); g.lineTo(l + w * .52, t + h * .5 + w * .04); g.lineTo(l + w * .56, t + h * .5); g.lineTo(l + w * .62, t + h * .5 + w * .07); g.stroke(); }
    g.restore(); };
  const sh = { blur: 13 * k, dy: 5 * k, a: .24 };
  if (m === 'white' || m === 'pola') { sheet(g, o, box(0, 0, W, H, m === 'pola' ? 3 : 1), paperC, { ...sh, grit: .05, soft: .03 }); pic(win); if (m === 'pola') { g.strokeStyle = 'rgba(60,52,44,.16)'; g.lineWidth = 1; g.strokeRect(l, t, w, h); if (el.n) { const z = Math.min(b * .42, w * 1.7 / Math.max(6, [...el.n].length)), L = layout({ s: el.n, f: 'kai', size: z }); g.save(); g.translate(l + (w - L.w) / 2, t + h + (b - L.h) / 2); write(g, L, '#3E3A36'); g.restore(); } } }
  else if (m === 'deckle') { const e = Math.min(5, B(w, h) * .014), s = 9.5 * k, pts = []; const go = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.round(L / s), nx = -(y1 - y0) / L, ny = (x1 - x0) / L; for (let i = 0; i < n * 4; i++) { const u = i / (n * 4), v = Math.abs(Math.sin(u * n * Math.PI)) * e * (.72 + q() * .5); pts.push([x0 + (x1 - x0) * u + nx * v, y0 + (y1 - y0) * u + ny * v]); } }; go(0, 0, W, 0); go(W, 0, W, H); go(W, H, 0, H); go(0, H, 0, 0); sheet(g, o, poly(pts), '#FAF5E9', { ...sh, grit: .05, soft: .03 }); pic(win); }
  else if (m === 'torn') { const e = Math.max(2.4, B(w, h) * .0085), [a, i] = torn(q, e, e, W - e * 2, H - e * 2, { amp: e, core: e * 1.9 }); sheet(g, o, a, '#FFFFFF', { ...sh, grit: .1, soft: 0 }); pic(i); }
  else if (m === 'stamp') { const R = Math.max(4, B(w, h) * .02), nx = Math.max(4, Math.round(W / (R * 2.7))), ny = Math.max(4, Math.round(H / (R * 2.7))), p = new Path2D(), sx = W / nx, sy = H / ny, d = R * .72; p.moveTo(0, 0); for (let i = 0; i < nx; i++) p.arc((i + .5) * sx, 0, d, Math.PI, 0, true); p.lineTo(W, 0); for (let i = 0; i < ny; i++) p.arc(W, (i + .5) * sy, d, -Math.PI / 2, Math.PI / 2, true); p.lineTo(W, H); for (let i = nx; i > 0; i--) p.arc((i - .5) * sx, H, d, 0, Math.PI, true); p.lineTo(0, H); for (let i = ny; i > 0; i--) p.arc(0, (i - .5) * sy, d, Math.PI / 2, -Math.PI / 2, true); p.closePath(); sheet(g, o, p, paperC, { ...sh, blur: 9 * k, dy: 3.4 * k, grit: .05, soft: .03 }); pic(win); }
  else if (m === 'round') { const p = box(0, 0, w, h, Math.min(w, h) * .075); g.save(); shade(g, o, 12 * k, 4.6 * k, .2); g.fillStyle = '#CFCBC2'; g.fill(p); g.restore(); pic(p); }
  else if (m === 'oval' || m === 'arch') { const p = m === 'oval' ? oval(w / 2, h / 2, w / 2, h / 2) : archPath(w, h), e = 3.4 * k, out = new Path2D(); pic(p); out.rect(-60, -60, w + 120, h + 120); out.addPath(p); g.save(); g.clip(p); shade(g, o, 13 * k, 6 * k, .5); g.fillStyle = '#000'; g.fill(out, 'evenodd'); g.restore(); g.save(); g.lineWidth = e; g.strokeStyle = '#FBF8F0'; g.stroke(p); g.lineWidth = .9; g.strokeStyle = 'rgba(40,34,28,.28)'; g.stroke(p); g.restore(); }   // 卡紙挖出來的窗，照片在後面
  else if (m === 'film') { const p = new Path2D(box(0, 0, W, H, 2)), n = Math.max(4, Math.round(W / (t * .62))), s = W / n; for (let i = 0; i < n; i++) for (const y of [t * .26, H - t * .7]) p.addPath(box(i * s + s * .24, y, s * .52, t * .44, t * .09)); g.save(); shade(g, o, 10 * k, 4 * k, .28); g.fillStyle = '#26221F'; g.fill(p, 'evenodd'); g.restore(); pic(box(l, t, w, h, 3)); }
  else if (m === 'mat') { const e = Math.max(5, B(w, h) * .02); g.save(); shade(g, o, 22 * k, 11 * k, .3); g.fillStyle = '#3A322B'; g.fill(box(0, 0, W, H, 1)); g.restore(); g.strokeStyle = 'rgba(255,240,220,.16)'; g.lineWidth = 1.4; g.strokeRect(1.5, 1.5, W - 3, H - 3); const i = box(e, e, W - e * 2, H - e * 2); g.fillStyle = '#F7F3EA'; g.fill(i); grain(g, i, .05); g.save(); g.clip(i); shade(g, o, 7 * k, 3.5 * k, .4); g.lineWidth = 3; g.strokeStyle = '#3A322B'; g.strokeRect(e - 1.5, e - 1.5, W - e * 2 + 3, H - e * 2 + 3); g.restore(); g.strokeStyle = 'rgba(90,76,60,.4)'; g.lineWidth = 2; g.strokeRect(l - 1.5, t - 1.5, w + 3, h + 3); pic(win); }
  else {
    g.save(); shade(g, o, 12 * k, 4.6 * k, .22); g.fillStyle = '#CFCBC2'; g.fill(win); g.restore(); pic(win);
    if (m === 'corner') { const s = Math.max(20, B(w, h) * .13), over = s * .16; for (const [x, y, a] of [[0, 0, 0], [w, 0, 1], [w, h, 2], [0, h, 3]]) { g.save(); g.translate(x, y); g.rotate(a * Math.PI / 2); const p = poly([[-over, -over], [s, -over], [-over, s]]); g.save(); shade(g, { ...o, turn: (o.turn || 0) + a * Math.PI / 2 }, 4, 1.6, .34); g.fillStyle = el.cc || '#EFE6D2'; g.fill(p); g.restore(); grain(g, p, .08); g.strokeStyle = 'rgba(60,50,40,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(s, -over); g.lineTo(-over, s); g.stroke(); g.restore(); } }
  }
}
const archPath = (w, h) => { const p = new Path2D(), R = w / 2, y = Math.min(h * .62, R); p.moveTo(0, h); p.lineTo(0, y); p.ellipse(R, y, R, y, 0, Math.PI, 0); p.lineTo(w, h); p.closePath(); return p; };

// ---------- 文字 ----------
export const textLayout = (el) => layout({ s: el.s || '', f: el.f, size: el.size, w: el.w, a: el.a, v: el.v, b: el.b, lh: el.lh, ls: el.ls });
export const GROUNDS = [['', '沒有'], ['strip', '紙條'], ['mark', '螢光筆'], ['ink', '反白']];
function text(g, el, o) {
  const L = textLayout(el), z = el.size, r = rng(seedOf(el.s || '')), c = el.c || INKS[0]; let ink = c; if (el.g) g.globalAlpha = .42;
  if (el.p === 'strip' || el.p === 'ink') { const on = el.p === 'ink' ? c : lum(c) > .75 ? '#34373D' : '#FDFBF5', px = z * .32, py = z * .22; if (el.p === 'ink') ink = lum(c) > .6 ? '#2F3238' : '#FBF8F0'; for (const n of L.lines) if (n.w > z * .3 || n.h > z * 1.2) { const a = n.x - px, b = n.y - py, x = n.x + n.w + px, y = n.y + n.h + py, side = (...v) => edge(r, ...v, z * .008, 13), p = poly([side(a, b, x, b), side(x, b, x, y), side(x, y, a, y), side(a, y, a, b)].flat()); sheet(g, o, p, on, { blur: z * .1, dy: z * .045, a: .2, grit: .07, soft: 0 }); } }
  if (el.p === 'mark') { g.fillStyle = fade(lum(c) > .7 ? '#7F6688' : '#E9C96A', .62); for (const n of L.lines) if (n.w > z * .3 || n.h > z * 1.2) g.fill(el.v ? poly([[n.x + z * .02, n.y - z * .12], [n.x + z * .52, n.y - z * .06], [n.x + z * .5, n.y + n.h + z * .1], [n.x, n.y + n.h + z * .05]]) : poly([[n.x - z * .12, n.y + z * .5], [n.x + n.w + z * .08, n.y + z * .46], [n.x + n.w + z * .14, n.y + z * .98], [n.x - z * .08, n.y + z * 1.02]])); }
  write(g, L, ink);
}

// ---------- 一個元素 ----------
/** 外框大小（沒有轉的時候） */
export function sizeOf(el) {
  if (el.t === 'p') { const [t, r, b, l] = photoPad(el); return { w: el.w + l + r, h: el.h + t + b }; }
  if (el.t === 't') { const L = textLayout(el); return { w: Math.max(el.size * .6, L.w), h: Math.max(el.size, L.h) }; }
  const a = artOf(el.i); if (!a) return { w: el.w || 100, h: el.h || 100 }; const n = artSize(a, el.s); return a.long ? { w: el.w, h: el.h || n.h } : { w: el.w, h: el.w * n.h / n.w };
}
/** 影子、筆畫超出外框多少 */
export const bleed = (el) => (el.t === 'p' ? 16 + B(el.w, el.h) * .05 : el.t === 't' ? el.size * .55 : 16 + Math.min(24, (el.w || 0) * .05));
/** 畫在 g 上：原點是外框的左上角，座標是紙的單位 */
export function paintAt(g, el, o, img) {
  if (el.t === 'p') return photo(g, el, o, img); if (el.t === 't') return text(g, el, o);
  const a = artOf(el.i); if (!a) return; const n = artSize(a, el.s), z = sizeOf(el), f = a.long ? z.h / n.h : z.w / n.w; g.save(); if (el.m) { g.translate(z.w, 0); g.scale(-1, 1); } g.scale(f, f); drawArt(g, a, { c: el.c, w: a.long ? z.w / f : n.w, h: n.h, q: el.q, s: el.s, k: (o.k || 1) * f, turn: el.m ? -(o.turn || 0) : o.turn }); g.restore();
}
/** 畫成一張自己的畫布：k＝一單位幾個像素。回傳 { c, pad, w, h }（pad、w、h 是紙的單位） */
export function paintEl(el, k, img, into) {
  const { w, h } = sizeOf(el), pad = bleed(el), c = into || document.createElement('canvas'), W = Math.max(1, Math.ceil((w + pad * 2) * k)), H = Math.max(1, Math.ceil((h + pad * 2) * k)); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.scale(k, k); g.translate(pad, pad); paintAt(g, el, { k, turn: (el.r || 0) * Math.PI / 180 }, img); return { c, pad, w, h };
}
export const elements = (data) => Object.keys(data || {}).filter((k) => k.startsWith('e:') && data[k]).map((k) => ({ ...data[k], id: k.slice(2) })).sort((a, b) => (a.z || 0) - (b.z || 0) || (a.id < b.id ? -1 : 1));
/** 整張畫成 px 寬的畫布。photo(編號) → 圖片（讀不到就回 null，會畫一塊替代的）。g＝還沒寫的提示字，存成圖時不畫 */
export async function paintSheet(data, px, photo, { onstep, ghost } = {}) {
  const r = ratio(data), k = px / 1000, c = document.createElement('canvas'); c.width = Math.round(px); c.height = Math.round(px * r); const g = c.getContext('2d'), list = elements(data).filter((e) => ghost || !e.g), one = document.createElement('canvas');
  await fontsReady([...new Set(list.map((e) => (e.t === 't' ? e.f : e.t === 'a' ? 'dido' : '')))]); g.save(); g.scale(k, k); paintBack(g, 1000 * r, data.bg); g.restore();
  for (let i = 0; i < list.length; i++) { const el = list[i]; let img = null; if (el.t === 'p') { img = await photo(el.b).catch(() => null); if (img && el.k) img = toned(img, el.k, Math.max(el.w, el.h) * k * 1.6 + 200); } const p = paintEl(el, k, img, one); g.save(); g.translate(el.x * k, el.y * k); g.rotate((el.r || 0) * Math.PI / 180); g.imageSmoothingQuality = 'high'; g.drawImage(one, -(p.w / 2 + p.pad) * k, -(p.h / 2 + p.pad) * k); g.restore(); onstep?.((i + 1) / list.length); }
  one.width = one.height = 1; return c;
}
/** 欄位順序不同也算一樣（伺服器存過之後，欄位的順序會變） */
export const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter((k) => v[k] != null).sort().map((k) => k + ':' + canon(v[k])).join() + '}' : JSON.stringify(v ?? null));
/** 這張的內容有沒有變（縮圖還能不能用） */
export const printOf = (data) => { const o = {}; for (const k of Object.keys(data || {})) if (k === 'f' || k === 'bg' || k.startsWith('e:')) o[k] = data[k]; return seedOf(canon(o)).toString(36); };
