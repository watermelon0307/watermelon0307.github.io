// 回憶冊的外面：布面、書溝、書名怎麼放，還有蝴蝶頁和扉頁。封面一面是 600×800 單位。
//   paintCover(book, { px 寬 })、paintBackCover、paintEnd(蝴蝶頁)、paintTitle(扉頁那一跨頁) → 畫布
import { layout, draw as write, fontsReady } from '../collage/type.mjs';
import { split } from '../collage/words.mjs';
import { windowOf } from '../collage/paint.mjs';
import { mix, dark, light, fade, grain, box, rng, lum, noShade } from '../collage/ink.mjs';
import { artOf, artSize, drawArt } from '../collage/art.mjs';
import { photoImg } from '../collage/photos.mjs';
import { PAPER, INK, SOFT } from './spread.mjs';

export const CLOTHS = [['#5F7484', '灰藍'], ['#8E4B40', '磚紅'], ['#4D5C49', '苔綠'], ['#C4A063', '芥黃'], ['#D8CAB2', '生麻'], ['#89707F', '藕紫'], ['#2E4557', '深藍'], ['#3A393C', '炭黑']];   // lint-ok 內容美術
export const COVERS = [['label', '書名籤'], ['print', '直印'], ['press', '壓凹'], ['plate', '嵌照片'], ['band', '書腰'], ['line', '一行小字']];
const W = 600, H = 800, CREAM = '#F6F0E2';   // lint-ok 內容美術
export const clothOf = (x) => CLOTHS[x.data?.cover?.c ?? 0]?.[0] || CLOTHS[0][0];

// ---------- 布 ----------
let weave = null;
/** 一上一下的平織：每條線粗細明暗不一樣，放大看得到線頭 */
function tile() {
  if (weave) return weave; const n = 152, p = 4, s = n * p, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), im = g.createImageData(s, s), d = im.data, r = rng(17), T = 2 * Math.PI, one = () => ({ v: (r() - .5) * .9, slub: r() < .16 ? 1 + r() * .9 : 0, at: r() * T, q: 1 + Math.floor(r() * 2) }), a = Array.from({ length: n }, one), b = Array.from({ length: n }, one), of = (t, u) => t.v + (t.slub ? t.slub * Math.max(0, Math.sin(u / n * T * t.q + t.at) - .35) * (t.v < 0 ? -1 : 1) : 0);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = x / p | 0, j = y / p | 0, up = (i + j) % 2 === 0, u = ((up ? y % p : x % p) + .5) / p, v = (Math.sin(u * Math.PI) - .66) * .62 + (up ? of(a[j], i) : of(b[i], j)) * .3 + (r() - .5) * .14 + (up ? .05 : -.05), k = (y * s + x) * 4, on = v > 0 ? 255 : 0; d[k] = d[k + 1] = on; d[k + 2] = on ? 245 : 6; d[k + 3] = Math.min(150, Math.abs(v) * (on ? 96 : 150)); }
  g.putImageData(im, 0, 0); return (weave = c);
}
function cloth(g, x, y, w, h, c) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = c; g.fillRect(x, y, w, h); const f = .68; g.scale(f, f); g.fillStyle = g.createPattern(tile(), 'repeat'); g.fillRect(x / f, y / f, w / f, h / f); g.restore(); grain(g, box(x, y, w, h), .07, { soft: true, size: 2.4 }); }
/** 書溝：靠書背那一條壓下去的凹槽 */
function hinge(g, x) { const a = g.createLinearGradient(x - 17, 0, x + 17, 0), k = (t, v, w) => a.addColorStop(t, w ? 'rgba(255,255,255,' + v + ')' : 'rgba(20,16,12,' + v + ')'); k(0, 0); k(.24, .3); k(.42, .34); k(.56, .12); k(.7, .13, 1); k(1, 0, 1); g.fillStyle = a; g.fillRect(x - 17, 0, 34, H); }   // lint-ok 書溝的明暗
const put = (g, s, x, y, o, c, pin = 'lt') => { const l = layout(o.v !== undefined || o.w ? { ...o, s } : { ...o, s }), ox = x - l.w * { l: 0, c: .5, r: 1 }[pin[0]], oy = y - l.h * { t: 0, m: .5, b: 1 }[pin[1]]; g.save(); g.translate(ox, oy); write(g, l, c); g.restore(); return { x: ox, y: oy, w: l.w, h: l.h, l }; };
/** 放得進 w×h 的最大字級 */
const fit = (s, o, w, h, max, min = 14) => { let z = max, l; for (;;) { l = layout({ ...o, s, size: z, w: o.wrap ? (o.v ? h : w) : 0 }); if ((l.w <= w && l.h <= h) || z <= min) return z; z = Math.max(min, z * .95); } };
/** 書名拆成幾行、多大：放得下的最大字，不把一個詞拆開。多一行要大得明顯才拆 */
function titled(t, o, w, h, max, min, most = 3) { let best = null; for (let k = 1; k <= most; k++) { const l = split(t, k); if (k > 1 && l.length < k) break; const s = l.join('\n'), size = fit(s, o, w, h, max, min), m = layout({ ...o, s, size }), ok = m.w <= w + 1 && m.h <= h + 1; if (!best || (ok && !best.ok) || (ok === best.ok && size > best.size * 1.22)) best = { s, size, ok }; } return best.ok ? { s: best.s, size: best.size, w: 0 } : { s: t, size: min, w: o.v ? h : w }; }
/** 壓下去的字：上緣暗、下緣亮 */
function pressed(g, s, x, y, o, c, pin) { put(g, s, x - 1.6, y - 1.8, o, fade(dark(c, .75), .5), pin); put(g, s, x + 1.6, y + 1.9, o, fade(light(c, .7), .5), pin); return put(g, s, x, y, o, mix(c, '#14100c', .24), pin); }   // lint-ok 內容美術

/** book：{ title, cover:{ c, l, f 字體, s 副標, p 照片, b 書腰上的字 }, span, names } */
export async function paintCover(book, { px = W, into } = {}) {
  const c = into || document.createElement('canvas'), k = px / W, cv = book.cover || {}, base = CLOTHS[cv.c ?? 0]?.[0] || CLOTHS[0][0], pale = lum(base) > .6, ink = pale ? '#3A332B' : CREAM, face = cv.f || 'song', t = (book.title || '回憶冊').trim(), sub = cv.s ?? book.span ?? ''; await fontsReady(['dido', 'lite']);   // lint-ok 內容美術
  let im = null; if (cv.p && ['plate', 'band'].includes(cv.l)) im = await photoImg(cv.p.b).catch(() => null); c.width = Math.round(px); c.height = Math.round(px * H / W); const g = c.getContext('2d'); g.scale(k, k); cloth(g, 0, 0, W, H, base);
  const F = { f: face, b: 1, lh: 1.3, ls: .08 }, lat = { f: 'lite', lh: 1.4, ls: .05 };
  if (cv.l === 'print') { const T = titled(t, { ...F, v: 1, ls: .12 }, 330, 540, 96, 30), q = put(g, T.s, 528, 84, { ...F, v: 1, ls: .12, size: T.size, w: T.w }, ink, 'rt'); g.fillStyle = ink; g.fillRect(q.x - 26, 90, 1.6, Math.min(520, q.h)); put(g, sub, 88, 716, { ...lat, size: 23, w: 380 }, fade(ink, .86), 'lb'); }
  else if (cv.l === 'press') { const T = titled(t, { ...F, lh: 1.24, ls: .02 }, 440, 420, 138, 40); pressed(g, T.s, 322, 340, { ...F, lh: 1.24, ls: .02, size: T.size, w: T.w, a: 'c' }, base, 'cm'); pressed(g, sub, 322, 712, { ...lat, size: 23 }, base, 'cb'); }
  else if (cv.l === 'plate') {
    const a = cv.p ? Math.max(.74, Math.min(1.45, (cv.p.w || 1) / (cv.p.h || 1))) : 1, w = a >= 1 ? 372 : 372 * Math.max(.8, a), h = w / a, x = 322 - w / 2, y = 108; g.fillStyle = 'rgba(16,12,8,.34)'; g.fillRect(x - 7, y - 7, w + 14, h + 14); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x - 7, y + h + 5, w + 14, 2.4); g.fillRect(x + w + 5, y - 7, 2.4, h + 14);   // lint-ok 內容美術
    if (im) { const q = windowOf(im.naturalWidth, im.naturalHeight, w, h, cv.p.f); g.imageSmoothingQuality = 'high'; g.drawImage(im, ...q, x, y, w, h); } else { g.fillStyle = mix(base, CREAM, .75); g.fillRect(x, y, w, h); const m = artOf('ct-hill'), z = artSize(m), f = w * .5 / z.w; g.save(); g.translate(x + w * .25, y + h / 2 - z.h * f / 2); g.scale(f, f); drawArt(g, m, { c: mix(base, CREAM, .3), w: z.w, h: z.h, k: k * f, q: 3 }); g.restore(); noShade(g); }
    g.save(); const s = g.createLinearGradient(0, y, 0, y + 16); s.addColorStop(0, 'rgba(16,12,8,.36)'); s.addColorStop(1, 'rgba(16,12,8,0)'); g.fillStyle = s; g.fillRect(x, y, w, 16); g.restore(); const y2 = y + h + 44, T = titled(t, F, 440, 690 - y2, 50, 20, 2), q = put(g, T.s, 322, y2, { ...F, size: T.size, w: T.w, a: 'c' }, ink, 'ct'); put(g, sub, 322, Math.min(738, y2 + q.h + 14), { ...lat, size: 21 }, fade(ink, .84), 'ct');   // lint-ok 內容美術
  } else if (cv.l === 'band') {
    const y = 524, h = 204, T = titled(t, F, 440, 330, 88, 30); put(g, T.s, 100, 96, { ...F, size: T.size, w: T.w }, ink, 'lt'); g.save(); g.shadowColor = 'rgba(20,14,8,.5)'; g.shadowBlur = 9 * k; g.shadowOffsetY = 1.5 * k; g.fillStyle = CREAM; g.fillRect(-30, y, W + 60, h); g.restore(); noShade(g); grain(g, box(0, y, W, h), .09); const line = (cv.b || '').trim() || '一起過的日子，都在這裡。', pw = cv.p ? 132 : 0;   // lint-ok 內容美術
    if (im) { const q = windowOf(im.naturalWidth, im.naturalHeight, pw, h - 44, cv.p.f); g.drawImage(im, ...q, W - 34 - pw, y + 22, pw, h - 44); } const a = accent(base), Z = { f: 'song', b: 1, lh: 1.55 }, B = titled(line, Z, 420 - pw, 108, 33, 16); put(g, B.s, 78, y + 28, { ...Z, size: B.size, w: B.w }, a, 'lt'); put(g, [book.names, sub].filter(Boolean).join('　'), 78, y + h - 24, { f: 'song', lh: 1.4, size: 17, w: 0 }, SOFT, 'lb');
  } else if (cv.l === 'line') { const T = titled(t, { ...F, ls: .1 }, 440, 90, 30, 18, 2); put(g, T.s, 88, 690, { ...F, size: T.size, w: T.w, ls: .1 }, ink, 'lb'); g.fillStyle = fade(ink, .8); g.fillRect(88, 700, 28, 1.6); put(g, sub, 88, 712, { ...lat, size: 19 }, fade(ink, .84), 'lt'); }
  else {   // 書名籤：貼上去的一張紙
    const n = [...t].length, v = n <= 9, w = v ? 128 : 300, h = v ? 420 : 210, x = v ? 398 : 172, y = v ? 74 : 130, L = v ? { s: t, size: fit(t, { ...F, v: 1, ls: .1 }, w - 40, h - 92, 66, 22), w: 0 } : titled(t, F, w - 56, h - 84, 46, 18); g.save(); g.shadowColor = 'rgba(20,14,8,.42)'; g.shadowBlur = 5 * k; g.shadowOffsetY = 1.4 * k; g.fillStyle = CREAM; g.fillRect(x, y, w, h); g.restore(); noShade(g); grain(g, box(x, y, w, h), .1);   // lint-ok 內容美術
    g.strokeStyle = accent(base); g.lineWidth = 3; g.strokeRect(x + 9, y + 9, w - 18, h - 18); g.lineWidth = 1; g.strokeRect(x + 14.5, y + 14.5, w - 29, h - 29); if (v) { put(g, t, x + w / 2, y + 40, { ...F, v: 1, ls: .1, size: L.size }, INK, 'ct'); put(g, sub, x + w / 2, y + h - 32, { ...lat, size: Math.min(17, (w - 36) * 2.1 / Math.max(6, [...sub].length)) }, SOFT, 'cb'); } else { put(g, L.s, x + w / 2, y + h / 2 - 16, { ...F, size: L.size, w: L.w, a: 'c' }, INK, 'cm'); put(g, sub, x + w / 2, y + h - 34, { ...lat, size: 18 }, SOFT, 'cb'); }
  }
  hinge(g, 40); edges(g); return c;
}
const accent = (c) => (lum(c) > .55 ? dark(c, .42) : c);
/** 書板的邊：左上亮一點、右下暗一點 */
function edges(g) { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, W, 1.6); g.fillStyle = 'rgba(16,12,8,.24)'; g.fillRect(0, H - 2.4, W, 2.4); g.fillRect(W - 2, 0, 2, H); }   // lint-ok 內容美術
export async function paintBackCover(book, { px = W } = {}) { const c = document.createElement('canvas'), k = px / W, base = CLOTHS[book.cover?.c ?? 0]?.[0] || CLOTHS[0][0]; c.width = Math.round(px); c.height = Math.round(px * H / W); const g = c.getContext('2d'); g.scale(k, k); cloth(g, 0, 0, W, H, base); if (book.cover?.l === 'band') { g.save(); g.shadowColor = 'rgba(20,14,8,.5)'; g.shadowBlur = 9 * k; g.fillStyle = CREAM; g.fillRect(-30, 524, W + 60, 204); g.restore(); noShade(g); grain(g, box(0, 524, W, 204), .09); } pressed(g, book.year || '', 300, 712, { f: 'dido', lh: 1.3, size: 26 }, base, 'cb'); hinge(g, W - 40); edges(g); return c; }   // lint-ok 內容美術
const MOTIF = ['ct-wave', 'pl-maple', 'pl-fern', 'pl-ginkgo', 'pl-wheat', 'pl-lavender', 'ct-moon', 'pl-gyps'];
/** 蝴蝶頁：書布同一個顏色調淡，印一種小花樣 */
export function paintEnd(g, book, x, w) { const i = book.cover?.c ?? 0, base = CLOTHS[i]?.[0] || CLOTHS[0][0], bg = mix(base, PAPER, .5), a = artOf(MOTIF[i % MOTIF.length]), z = artSize(a), s = 62 / Math.max(z.w, z.h), k = g.getTransform().a; g.save(); g.beginPath(); g.rect(x, 0, w, H); g.clip(); g.fillStyle = bg; g.fillRect(x, 0, w, H); const one = document.createElement('canvas'), q = Math.max(1, k * s); one.width = Math.ceil(z.w * q); one.height = Math.ceil(z.h * q); const o = one.getContext('2d'); o.scale(q, q); drawArt(o, a, { w: z.w, h: z.h, k: q, q: 5 }); o.globalCompositeOperation = 'source-in'; o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = mix(base, PAPER, .28); o.fillRect(0, 0, one.width, one.height); for (let r = 0; r * 74 < H + 80; r++) for (let j = -1; j * 100 < w + 120; j++) { g.save(); g.translate(x + j * 100 + (r % 2) * 50 + 24, r * 74 + 18); g.rotate(((r + j) % 2 ? 14 : -10) * Math.PI / 180); g.drawImage(one, -z.w * s / 2, -z.h * s / 2, z.w * s, z.h * s); g.restore(); } g.restore(); grain(g, box(x, 0, w, H), .06, { soft: true, size: 1.5 }); }
/** 扉頁：左邊蝴蝶頁，右邊書名 */
export async function paintTitle(book, { px = 1200 } = {}) {
  const c = document.createElement('canvas'), k = px / 1200, t = (book.title || '回憶冊').trim(), f = book.cover?.f || 'song'; await fontsReady(['lite']); c.width = Math.round(px); c.height = Math.round(px * 800 / 1200); const g = c.getContext('2d'); g.scale(k, k); g.fillStyle = PAPER; g.fillRect(0, 0, 1200, H); grain(g, box(600, 0, 600, H), .046, { soft: true, size: 1.5 }); paintEnd(g, book, 0, 600);
  const v = [...t].length <= 11, F = { f, b: 1, lh: 1.4, ls: .14 }; if (v) { const z = fit(t, { ...F, v: 1 }, 100, 420, 54, 24); put(g, t, 900, 150, { ...F, v: 1, size: z }, INK, 'ct'); } else { const T = titled(t, F, 420, 220, 42, 20); put(g, T.s, 900, 200, { ...F, size: T.size, w: T.w, a: 'c' }, INK, 'ct'); }
  put(g, book.names || '', 900, 664, { f: 'song', lh: 1.5, size: 21, w: 420, a: 'c' }, INK, 'cb'); put(g, book.span || '', 900, 706, { f: 'lite', lh: 1.4, size: 21, ls: .05 }, SOFT, 'cb'); return c;
}
export async function paintEnds(book, { px = 1200 } = {}) { const c = document.createElement('canvas'); c.width = Math.round(px); c.height = Math.round(px * 800 / 1200); const g = c.getContext('2d'); g.scale(px / 1200, px / 1200); paintEnd(g, book, 0, 1200); return c; }
