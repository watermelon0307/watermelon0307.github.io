// 回憶冊的一個跨頁（攤開的兩頁）怎麼畫。寬 1200、高 800 單位，左右各 600；畫面、縮圖、翻頁、存成圖片和 PDF 都走 paintSpread()，所以長得一樣。
//   const c = await paintSpread(page, style, { px 整個跨頁幾個像素寬, no 左邊那頁的頁碼, edit 還在編 }) → 畫布，c.hits＝點得到的地方 [{ k, i, x, y, w, h, label }]
//   page { t 版型, h 標題, s 內文, q 小字, ph:[{ b,w,h,s 圖說,f:[u,v,放大] }], m 左右對調, … }，版型在 TEMPLATES
//   style { cloth 書布的顏色, face 標題字體, look 照片色調, title, names, … }
import { layout, draw as write, fontsReady } from '../collage/type.mjs';
import { split } from '../collage/words.mjs';
import { windowOf, toned, paintAt, sizeOf } from '../collage/paint.mjs';
import { mix, dark, fade, grain, box, rng, seedOf, lum, noShade } from '../collage/ink.mjs';
import { artOf, artSize, drawArt } from '../collage/art.mjs';
import { photoImg } from '../collage/photos.mjs';
import { cn } from '../collage/facts.mjs';

export const W = 1200, H = 800, PAPER = '#F7F3EA', INK = '#2B2723', SOFT = '#80776B', HAIR = 'rgba(43,39,35,.26)', BLACK = '#2A2724';   // lint-ok 內容美術
const list = (p) => (p.ph || []).filter((x) => x?.b), date = (k) => { const [y, m, d] = String(k || '').split('-').map(Number); return !y ? '' : y + (m ? '.' + String(m).padStart(2, '0') : '') + (d ? '.' + String(d).padStart(2, '0') : ''); };
export { date as dots };

// ---------- 筆 ----------
class Pen {
  constructor(g, page, st, o, imgs) { Object.assign(this, { g, page, st, o, imgs, edit: !!o.edit, hits: [], A: st.cloth, ph: list(page) }); }
  fill(x, y, w, h, c) { this.g.fillStyle = c; this.g.fillRect(x, y, w, h); if (w * h > 1e5) grain(this.g, box(x, y, w, h), lum(c) < .5 ? .05 : .055, { soft: true, size: 1.5 }); }
  line(x, y, x2, y2, { w = 1, c = HAIR, dash } = {}) { const g = this.g; g.save(); g.strokeStyle = c; g.lineWidth = w; if (dash) g.setLineDash(dash); g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); g.restore(); }
  hit(k, x, y, w, h, label, i) { this.hits.push({ k, i, x, y, w, h, label }); }
  /** 照片：剪成 w×h。沒有照片時，編輯中畫一個空位，輸出就留白 */
  photo(i, x, y, w, h, o = {}) {
    const p = this.ph[i], g = this.g; this.hit('ph', x, y, w, h, p ? '換這張照片' : '放一張照片', i);
    if (!p) { if (this.edit) { g.save(); g.fillStyle = 'rgba(43,39,35,.06)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(43,39,35,.3)'; g.lineWidth = 2; g.setLineDash([8, 7]); g.strokeRect(x + 1, y + 1, w - 2, h - 2); g.setLineDash([]); const m = x + w / 2, n = y + h / 2; g.beginPath(); g.moveTo(m - 16, n); g.lineTo(m + 16, n); g.moveTo(m, n - 16); g.lineTo(m, n + 16); g.stroke(); g.restore(); } return null; }
    const im = this.imgs.get(p.b); if (o.frame != null) { const el = { t: 'p', b: p.b, w, h, m: o.frame, c: p.f, n: p.s, cc: o.cc }, z = sizeOf(el), t = (o.r || 0) * Math.PI / 180; g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(t); g.translate(-z.w / 2, -z.h / 2); paintAt(g, el, { k: this.o.k, turn: t }, im); g.restore(); noShade(g); return p; }
    if (!im) { g.fillStyle = '#DCD7CC'; g.fillRect(x, y, w, h); return p; } const [a, b, c, d] = windowOf(im.naturalWidth || im.width, im.naturalHeight || im.height, w, h, p.f); g.imageSmoothingQuality = 'high'; g.drawImage(im, a, b, c, d, x, y, w, h); return p;
  }
  /** 字：放進 w×h 的框，太長就縮小，縮到 min 還放不下才截斷。pin：對齊框的哪個角（l c r ＋ t m b） */
  text(key, s, x, y, w, h, o = {}) {
    const { size = 24, min = Math.min(size, 17.5), pin = o.v ? 'rt' : 'lt', c = INK, hint, label, ...rest } = o; let ghost = false, t = String(s ?? '').trim(); if (!t) { if (key && hint) this.hit(key, x, y, w, h, label || hint, o.i); if (!this.edit || !hint) return null; t = hint; ghost = true; }
    const lay = (q, z) => layout({ f: 'song', lh: 1.9, ...rest, s: q, size: z, w: o.v ? h : w }), over = (l) => (o.v ? l.w > w + 1 : l.h > h + 1); let z = size, l = lay(t, z); while (over(l) && z > min) { z = Math.max(min, z * .95); l = lay(t, z); }
    if (l.lines.length > 1 && l.lines.length < 5 && (key === 'h' || o.nice) && !t.includes('\n')) { const q = lay(split(t, l.lines.length).join('\n'), z); if (!over(q) && q.w <= (o.v ? w : w + 1) && q.lines.length === l.lines.length) l = q; }   // 斷在詞和詞中間
    if (over(l)) { if (key) this.over = key; let a = 0, b = t.length; while (b - a > 1) { const m = (a + b) >> 1; if (over(lay(t.slice(0, m) + '…', z))) b = m; else a = m; } l = lay(t.slice(0, a).replace(/[，。、；\s]+$/, '') + '…', z); }
    const ox = x + (w - l.w) * { l: 0, c: .5, r: 1 }[pin[0]], oy = y + (h - l.h) * { t: 0, m: .5, b: 1 }[pin[1]], g = this.g; g.save(); if (ghost) g.globalAlpha = .42; g.translate(ox, oy); write(g, l, c); g.restore();
    if (key && !(ghost && hint)) { const a = Math.min(ox, x + (w - Math.max(l.w, 40)) * { l: 0, c: .5, r: 1 }[pin[0]]); this.hit(key, Math.max(0, a - 8), oy - 8, Math.max(l.w, 40) + 16, Math.max(l.h, 40) + 16, label || (ghost ? hint : '改這裡的字'), o.i); } return { x: ox, y: oy, w: l.w, h: l.h };
  }
  art(id, x, y, w, { r = 0, c, q = 4 } = {}) { const a = artOf(id), g = this.g; if (!a) return; const z = artSize(a), f = w / z.w, t = r * Math.PI / 180; g.save(); g.translate(x, y); g.rotate(t); g.scale(f, f); g.translate(-z.w / 2, -z.h / 2); drawArt(g, a, { c, w: z.w, h: z.h, k: this.o.k * f, q, turn: t }); g.restore(); noShade(g); }
  cap(i, x, y, w, o = {}) { return this.text('cap', this.ph[i]?.s, x, y, w, o.h || 54, { size: 19.5, min: 17, lh: 1.5, c: SOFT, f: 'song', i, label: '改圖說', hint: this.ph[i] ? '圖說' : '', ...o }); }
}

// ---------- 版型 ----------
// 每個版型：[代號, 名字, 最少幾張照片, 最多幾張, 畫法, 要填什麼]。x 座標左頁 0–600、右頁 600–1200；中間 540–660 是書溝，不放字和臉
const T = (id, name, min, max, fn, fields = []) => ({ id, name, min, max, fn, fields });
const tint = (p, t = .84) => mix(p.A, PAPER, t), deep = (p) => (lum(p.A) > .55 ? dark(p.A, .38) : p.A), oncloth = (p) => (lum(p.A) > .62 ? INK : '#FBF8F0');   // lint-ok 內容美術
export const TEMPLATES = [
  T('give', '題獻', 0, 0, (p) => { const { page: d } = p; p.text('s', d.s, 700, 190, 400, 360, { size: 29, min: 20, f: 'kai', v: 1, lh: 2.1, pin: 'cm', nice: 1, hint: '寫給誰，寫一兩句' }); p.text('q', d.q, 700, 640, 400, 60, { size: 19, c: SOFT, a: 'c', pin: 'ct', hint: '誰寫的' }); }, ['s', 'q']),
  T('index', '目次', 0, 1, (p) => {
    const rows = p.o.toc || [], pic = p.ph.length || (p.edit && !rows.length); if (p.ph.length || pic) p.photo(0, 64, 72, 420, 656); else p.art('pl-lace', 270, 400, 210, { r: -8, c: mix(p.A, PAPER, .2) });
    p.text('h', p.page.h || '目次', 664, 78, 300, 60, { size: 34, f: p.st.face, ls: .5, b: 1 }); p.line(664, 158, 1128, 158, { w: 1.4, c: INK }); const step = Math.min(56, 540 / Math.max(1, rows.length));
    rows.slice(0, 14).forEach((r, i) => { const y = 176 + i * step; p.text('', r.name, 664, y, 380, step, { size: Math.min(25, step * .5), min: 15, lh: 1.6, pin: 'lm' }); p.text('', String(r.no), 1050, y, 78, step, { size: Math.min(26, step * .52), f: 'dido', lh: 1.6, pin: 'rm', a: 'r' }); p.line(664, y + step, 1128, y + step); });
  }, ['h']),
  T('chapter', '章名', 0, 1, (p) => {
    const d = p.page, c = deep(p), on = lum(c) > .62 ? INK : '#FBF8F0'; p.fill(0, 0, 600, H, c); if (d.n) { p.g.save(); p.g.beginPath(); p.g.rect(0, 0, 600, H); p.g.clip(); p.text('', String(d.n), -30, 330, 640, 560, { size: 560, min: 300, f: 'dido', lh: 1, c: mix(c, lum(c) > .5 ? '#000000' : '#FFFFFF', .09), pin: 'lb' }); p.g.restore(); }   // lint-ok 內容美術
    p.text('h', d.h, 210, 92, 200, 500, { size: 104, min: 40, f: p.st.face, b: 1, v: 1, lh: 1.24, ls: .06, c: on, pin: 'ct', hint: '章名' }); p.text('q', d.q, 60, 700, 480, 40, { size: 21, f: 'lite', ls: .06, c: fade(on, .78), a: 'c', pin: 'cb', hint: '副標' });
    if (p.ph.length || p.edit) p.photo(0, 846, 72, 282, 376); p.text('s', d.s, 672, 500, 456, 228, { size: 23, min: 17.5, lh: 1.95, pin: 'lb', hint: '這一章的開頭，不寫也可以' });
  }, ['h', 'q', 's']),
  T('bleed', '滿版跨頁', 1, 1, (p) => { p.photo(0, 0, 0, W, H); const s = p.ph[0]?.s; if (s || p.edit) { const l = layout({ s: s || '圖說', f: 'song', size: 20, lh: 1.5, w: 420 }), w = l.w + 72, h = l.h + 40, x = p.page.m ? W - w : 0; p.fill(x, H - h, w, h, PAPER); p.text('cap', s, x + (p.page.m ? 28 : 44), H - h + 20, l.w + 2, l.h + 2, { size: 20, lh: 1.5, i: 0, hint: '圖說', label: '改圖說' }); } }),
  T('one', '一張照片一段字', 1, 1, (p) => {
    // 直的照片滿滿一頁；橫的貼著書的上緣，下面留白
    const d = p.page, x = d.m ? 72 : 672, L = d.m ? 600 : 0, w = 456, q = p.ph[0], a = q ? q.w / q.h : .75, wide = a > 1.12, hh = wide ? Math.round(600 / Math.min(1.6, a)) : H; p.photo(0, L, 0, 600, hh); let y = 104, end = 672; const t = p.text('h', d.h, x, y, w, 120, { size: 36, min: 24, f: p.st.face, b: 1, lh: 1.42, hint: '標題' }); y += (t ? t.h : 0) + 20; if (t) { p.line(x, y, x + 44, y, { w: 2, c: deep(p) }); y += 28; }
    if (wide) p.cap(0, L + (d.m ? 40 : 72), hh + 22, w); else if (q && (q.s || p.edit)) { p.cap(0, x, 632, w, { h: 52, pin: 'lb' }); if (q.s) end = 616; }
    p.text('s', d.s, x, y, w, end - y, { size: 24, min: 17.5, lh: 1.96, hint: '發生了什麼' }); p.text('q', d.q, x, 696, w, 32, { size: 18, lh: 1.5, c: SOFT, pin: 'lb', hint: '哪一天，在哪裡' });
  }, ['h', 's', 'q']),
  T('quiet', '留白', 1, 1, (p) => { const d = p.page, q = p.ph[0], a = q ? Math.max(.66, Math.min(1.6, q.w / q.h)) : 1.3, w = a >= 1 ? 400 : 400 * Math.max(.72, a), h = w / a, L = d.m ? 0 : 600, x = L + 300 - w / 2, y = 356 - h / 2; p.photo(0, x, y, w, h); p.cap(0, x, y + h + 22, w); p.text('h', d.h, 600 - L + (d.m ? 66 : 470), 96, 64, 560, { size: 27, min: 18, f: p.st.face, v: 1, lh: 1.5, ls: .16, pin: d.m ? 'lt' : 'rt', hint: '一句話' }); p.text('q', d.q, 600 - L + 72, 700, 456, 32, { size: 18, c: SOFT, lh: 1.5, a: d.m ? 'l' : 'l', pin: 'lb', hint: '日期' }); }, ['h', 'q']),
  T('pair', '兩張並排', 2, 2, (p) => {
    // 兩張各佔一頁，框照著照片的長寬走：直的對齊，橫的一高一低
    [0, 1].forEach((i) => { const q = p.ph[i], a = q ? q.w / q.h : .75, hh = Math.max(292, Math.min(608, 456 / a)), x = 72 + i * 600, y = hh > 540 ? 72 : i ? 672 - hh : 120; p.photo(i, x, y, 456, hh); p.cap(i, x, y + hh + 16, 456, { h: hh > 540 ? 40 : 60 }); });
  }),
  T('three', '一大兩小', 3, 3, (p) => { const m = p.page.m, a = m ? 664 : 64, b = m ? 72 : 656; p.photo(0, a, 64, 472, 672); p.photo(1, b, 64, 472, 300); p.cap(1, b, 372, 472, { h: 30, lh: 1.45 }); p.photo(2, b, 408, 472, 296); p.cap(2, b, 710, 472, { h: 30, lh: 1.45 }); }),
  T('grid', '格子', 4, 9, (p) => {
    const d = p.page, n = Math.max(4, p.ph.length), c = n > 4 ? 3 : 2, r = Math.ceil(n / c), g = 12, x = d.m ? 60 : 660, w = (480 - g * (c - 1)) / c, h = r === 2 && c === 3 ? w * 1.34 : w, y = (H - h * r - g * (r - 1)) / 2 - 12; for (let i = 0; i < n; i++) p.photo(i, x + (i % c) * (w + g), y + Math.floor(i / c) * (h + g), w, h);
    const X = d.m ? 672 : 72, t = p.text('h', d.h, X, 104, 440, 130, { size: 36, min: 24, f: p.st.face, b: 1, lh: 1.42, hint: '標題' }), b = p.text('s', d.s, X, 104 + (t ? t.h + 24 : 0), 420, 300, { size: 23, min: 17.5, lh: 1.95, hint: '一段話' }); void b; const caps = p.ph.map((q, i) => (q.s ? cn(i + 1) + '　' + q.s : '')).filter(Boolean).join('\n'); if (caps) p.text('', caps, X, 470, 420, 258, { size: 19, min: 15.5, lh: 1.7, c: SOFT, pin: 'lb' }); else p.text('q', d.q, X, 690, 420, 38, { size: 18, c: SOFT, pin: 'lb', hint: '日期' });
  }, ['h', 's', 'q']),
  T('proof', '樣片', 8, 18, (p) => {
    const g = p.g, n = Math.max(8, p.ph.length), c = n > 12 ? 6 : 4, r = Math.ceil(n / c), w = c === 6 ? 166 : 246, h = w * 2 / 3, bar = h * .17, row = h + bar * 2 + 26, tall = row * r - 26, note = p.page.h || p.edit ? 44 : 0, Y = (H - tall - note) / 2, X = c === 6 ? 52 : 74, gap = c === 6 ? 12 : 14, big = c === 6 ? 24 : 24; p.fill(0, 0, W, H, '#E9E6DE');   // lint-ok 內容美術
    for (let i = 0; i < r; i++) for (const [a, k] of [[X, c / 2], [600 + (600 - X - (c / 2) * w - (c / 2 - 1) * gap), c / 2]]) { const y = Y + i * row, L = k * w + (k - 1) * gap + big; g.fillStyle = '#211E1C'; g.fillRect(a - big / 2, y, L, h + bar * 2); g.fillStyle = '#E9E6DE'; const m = Math.round(L / 17), s = L / m; for (let j = 0; j < m; j++) for (const q of [y + bar * .24, y + h + bar * 1.2]) g.fillRect(a - big / 2 + j * s + s * .26, q, s * .48, bar * .54); }   // lint-ok 內容美術
    for (let i = 0; i < n; i++) { const col = i % c, right = col >= c / 2, a = right ? 600 + (600 - X - (c / 2) * w - (c / 2 - 1) * gap) : X, x = a + (col % (c / 2)) * (w + gap), y = Y + Math.floor(i / c) * row + bar; p.photo(i, x, y, w, h); }
    const pick = p.page.i ?? 2; if (p.ph[pick]) { const col = pick % c, right = col >= c / 2, a = right ? 600 + (600 - X - (c / 2) * w - (c / 2 - 1) * gap) : X, x = a + (col % (c / 2)) * (w + gap), y = Y + Math.floor(pick / c) * row + bar, q = rng(9); g.save(); g.strokeStyle = '#B9412F'; g.lineWidth = 5; g.lineCap = 'round'; for (let t = 0; t < 2; t++) { g.beginPath(); g.moveTo(x - 6 + q() * 6, y - 4 - q() * 5); g.lineTo(x + w + 5 - q() * 7, y - 6 + q() * 7); g.lineTo(x + w + 6 - q() * 6, y + h + 6 - q() * 7); g.lineTo(x - 7 + q() * 7, y + h + 4 + q() * 5); g.closePath(); g.stroke(); g.lineWidth = 2.6; } g.restore(); }   // lint-ok 內容美術
    p.text('h', p.page.h, X - big / 2, Y + tall + 12, 520, 40, { size: 22, c: '#4A443B', lh: 1.5, pin: 'lt', hint: '寫在樣片旁邊' });   // lint-ok 內容美術
  }, ['h']),
  T('corner', '相角散頁', 3, 4, (p) => {
    const n = Math.max(3, p.ph.length), c = '#393531'; p.fill(0, 0, W, H, c); const at = n > 3 ? [[74, 92, 400, 280, -2], [150, 452, 330, 250, 2.4], [700, 84, 300, 390, 1.8], [812, 520, 320, 214, -2.6]] : [[88, 130, 420, 540, -1.6], [690, 82, 420, 292, 2], [742, 446, 350, 262, -2.2]];   // lint-ok 內容美術
    at.forEach(([x, y, w, h, r], i) => { const q = p.ph[i]; if (q) p.photo(i, x, y, w, h, { frame: 'corner', r, cc: '#D8CDB6' }); else p.photo(i, x, y, w, h); }); const s = [p.page.h, p.page.q].filter(Boolean).join('\n'); if (n > 3) p.text('h', s, 1022, 100, 130, 340, { size: 25, min: 17, f: 'kai', v: 1, lh: 1.8, c: '#F1EBDD', pin: 'ct', hint: '用白筆寫一句' }); else p.text('h', s, 1112, 100, 60, 260, { size: 24, min: 16, f: 'kai', v: 1, lh: 1.6, c: '#F1EBDD', pin: 'rt', hint: '用白筆寫一句' });   // lint-ok 內容美術
  }, ['h']),
  T('trip', '旅行', 1, 3, (p) => {
    const d = p.page, ev = d.ev || [], a = deep(p); p.text('h', d.h, 372, 84, 176, 440, { size: 92, min: 40, f: p.st.face, b: 1, v: 1, lh: 1.2, ls: .04, c: a, pin: 'rt', hint: '去了哪裡' }); p.text('q', d.q, 72, 84, 270, 60, { size: 21, f: 'lite', lh: 1.4, c: INK, hint: '哪幾天' });
    const n = Math.min(8, ev.length), y0 = 178, step = Math.min(66, 470 / Math.max(1, n)); if (n) { const g = p.g, r = rng(seedOf(d.h || 'x')); g.save(); g.strokeStyle = a; g.lineWidth = 2.2; g.setLineDash([1, 7]); g.lineCap = 'round'; g.beginPath(); g.moveTo(84, y0 + 14); for (let i = 1; i < n; i++) { const y = y0 + 14 + i * step, k = (r() - .5) * 30; g.bezierCurveTo(84 + k, y - step * .66, 84 - k, y - step * .33, 84, y); } g.stroke(); g.setLineDash([]); for (let i = 0; i < n; i++) { g.beginPath(); g.arc(84, y0 + 14 + i * step, i === 0 || i === n - 1 ? 7 : 4.6, 0, 7); g.fillStyle = i === 0 || i === n - 1 ? a : PAPER; g.fill(); g.lineWidth = 2; g.stroke(); } g.restore(); ev.slice(0, n).forEach((e, i) => p.text('', (e.d ? e.d + '　' : '') + e.s, 112, y0 - 6 + i * step, 240, step, { size: 21, min: 16, lh: 1.5 })); }
    p.hit('ev', 66, y0 - 14, 290, Math.max(60, n * step + 14), n ? '改停留的地方' : '寫下去了哪些地方'); if (!n && p.edit) p.text('', '去了哪些地方', 72, y0, 260, 60, { size: 20, c: 'rgba(43,39,35,.42)' }); p.text('s', d.s, 72, 580, 456, 150, { size: 21, min: 17, lh: 1.85, pin: 'lb', hint: '一段話，不寫也可以' });   // lint-ok 內容美術
    const k = Math.max(1, p.ph.length); if (k === 1) { p.photo(0, 672, 72, 456, 608); p.cap(0, 672, 696, 456, { h: 40 }); } else (k === 2 ? [[676, 74, 420, 300, -1.6], [712, 424, 400, 286, 1.7]] : [[668, 66, 330, 236, -2.4], [800, 270, 336, 240, 2], [672, 496, 330, 236, -1]]).forEach(([x, y, w, h, r], i) => p.photo(i, x, y, w, h, { frame: 'white', r }));
  }, ['h', 'q', 'ev', 's']),
  T('line', '時間軸', 0, 0, (p) => {
    const ev = (p.page.ev || []).slice(0, 9), y = 414, n = ev.length, a = deep(p); p.text('h', p.page.h, 72, 62, 460, 60, { size: 30, min: 20, f: p.st.face, b: 1, lh: 1.5, hint: '這段時間' }); p.line(40, y, 1160, y, { w: 1.6, c: INK }); const xs = ev.map((_, i) => { const x = n > 1 ? 92 + i * 1016 / (n - 1) : 600; return Math.abs(x - 600) < 40 ? (x < 600 ? 556 : 644) : x; });
    ev.forEach((e, i) => { const up = i % 2 === 0, x = xs[i], g = p.g; g.fillStyle = a; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); p.line(x, up ? y - 40 : y + 6, x, up ? y - 6 : y + 40, { w: 1, c: a }); p.text('', e.d, x - 50, up ? y + 12 : y - 40, 100, 28, { size: 19, f: 'dido', lh: 1.4, pin: 'ct', a: 'c' }); p.text('', e.s, x - 45, up ? 136 : y + 50, 90, up ? y - 186 : 290, { size: 22, min: 16, v: 1, lh: 1.42, pin: up ? 'cb' : 'ct' }); }); p.hit('ev', 40, 130, 1120, 610, n ? '改時間軸' : '寫下發生的事'); if (!n && p.edit) p.text('', '點這裡，一件一件寫下來', 700, 340, 380, 40, { size: 22, c: 'rgba(43,39,35,.42)', pin: 'ct' });   // lint-ok 內容美術
  }, ['h', 'ev']),
  T('nums', '數字', 0, 0, (p) => {
    const u = (p.page.nu || []).filter((x) => x.l), a = deep(p), [f, ...r] = u; p.fill(0, 0, 600, H, tint(p, .86)); if (f) { p.text('', String(f.v), 56, 190, 500, 260, { size: 210, min: 70, f: 'dido', lh: 1.1, c: a, pin: 'lb' }); p.text('', (f.u || '') + f.l, 66, 470, 460, 50, { size: 28, lh: 1.6 }); }
    const n = Math.min(6, r.length), step = Math.min(108, 620 / Math.max(1, n)), y0 = (H - step * n) / 2; r.slice(0, 6).forEach((x, i) => { const y = y0 + i * step; if (i) p.line(672, y, 1128, y); const v = p.text('', String(x.v), 672, y, 236, step, { size: String(x.v).length > 5 ? 34 : 50, min: 24, f: 'dido', lh: 1.2, pin: 'lm' }); if (x.u && v) p.text('', x.u, v.x + v.w + 8, y + step / 2 - 14, 60, 30, { size: 19, min: 16, lh: 1.5, c: SOFT }); p.text('', x.l, 940, y, 188, step, { size: 22, min: 16, lh: 1.5, a: 'r', pin: 'rm' }); });
    p.hit('nu', 56, 180, 1072, 560, u.length ? '改數字' : '放上數字'); p.text('h', p.page.h, 66, 72, 460, 60, { size: 26, min: 18, f: p.st.face, b: 1, lh: 1.5, hint: '這段時間的數字' }); if (!u.length && p.edit) p.text('', '點這裡放上數字', 672, 380, 456, 40, { size: 22, c: 'rgba(43,39,35,.42)', pin: 'cm' });   // lint-ok 內容美術
  }, ['h', 'nu']),
  T('dots', '一年的點點', 0, 0, (p) => {
    const d = p.page, by = decode(d.dy), from = d.d1, a = deep(p), g = p.g, months = []; if (from) { const [y, m] = from.split('-').map(Number); for (let i = 0; i < 12; i++) months.push([y + Math.floor((m - 1 + i) / 12), (m - 1 + i) % 12]); } const most = Math.max(1, ...by), t0 = from ? Date.UTC(...from.split('-').map((v, i) => (i === 1 ? +v - 1 : +v))) : 0;
    p.text('h', d.h, 72, 56, 460, 56, { size: 28, min: 18, f: p.st.face, b: 1, lh: 1.5, hint: '每一天' }); months.forEach(([y, m], i) => { const x = i < 6 ? 88 + i * 84 : 692 + (i - 6) * 84, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); p.text('', cn(m + 1) + '月', x - 34, 132, 68, 30, { size: 17, min: 12, lh: 1.4, a: 'c', pin: 'ct', c: SOFT }); for (let k = 1; k <= days; k++) { const n = by[Math.round((Date.UTC(y, m, k) - t0) / 864e5)], Y = 178 + (k - 1) * 17.6, r = n ? 2.6 + 5.6 * Math.sqrt(n / most) : 1; g.beginPath(); g.arc(x, Y, r, 0, 7); g.fillStyle = n ? a : 'rgba(43,39,35,.28)'; g.fill(); } }); p.text('q', d.q, 672, 64, 456, 40, { size: 19, c: SOFT, lh: 1.5, a: 'r', pin: 'rm', hint: '一個點是一天，越大話越多' });   // lint-ok 內容美術
  }, ['h', 'q']),
  T('quote', '一句話', 0, 1, (p) => { const d = p.page, L = d.m ? 0 : 600; p.fill(L, 0, 600, H, tint(p, .8)); p.text('s', d.s, L + 70, 110, 460, 520, { size: 34, min: 19, f: 'kai', v: 1, lh: 2, pin: 'cm', nice: 1, hint: '把那一句抄在這裡' }); p.text('q', d.q, L + 70, 690, 460, 40, { size: 19, c: mix(INK, p.A, .3), a: 'c', pin: 'cb', hint: '誰在哪一天寫的' }); if (p.ph.length || p.edit) { const q = p.ph[0], a = q ? Math.max(.7, Math.min(1.5, q.w / q.h)) : 1.3, w = a >= 1 ? 300 : 300 * a; p.photo(0, 900 - L - w / 2, 390 - w / a / 2, w, w / a); p.cap(0, 900 - L - w / 2, 390 + w / a / 2 + 16, w); } }, ['s', 'q']),
  T('letter', '長信', 0, 0, (p) => {
    const d = p.page, t = p.text('h', d.h, 72, 88, 456, 110, { size: 34, min: 22, f: p.st.face, b: 1, lh: 1.45, hint: '標題' }), y = 88 + (t ? t.h + 30 : 0), s = String(d.s || ''); if (!s) { p.text('s', '', 72, y, 456, 300, { size: 23, hint: '寫長一點的' }); return; }
    let z = 23, a, b; for (;;) { const f = (q) => layout({ s: q, f: 'song', size: z, lh: 1.98, w: 456 }), h1 = 712 - y, ls = f(s).lines.length, n1 = Math.floor(h1 / (z * 1.98)), n2 = Math.floor(624 / (z * 1.98)); if (ls <= n1 + n2 || z < 14.5) { a = cutAt(s, n1, (q) => f(q).lines.length); b = s.slice(a.length).replace(/^\s+/, ''); break; } z *= .95; }
    p.text('s', a, 72, y, 456, 720 - y, { size: z, min: 13, lh: 1.98 }); if (b) p.text('s', b, 672, 88, 456, 632, { size: z, min: 13, lh: 1.98 });
  }, ['h', 's']),
  T('faces', '寫給對方', 0, 2, (p) => { const who = p.page.who || []; [0, 1].forEach((i) => { const id = who[i], L = i * 600, n = p.o.who?.(id); if (!id) return; if (i === 0) p.fill(0, 0, 600, H, tint(p, .88)); p.text('', n?.name || '', L + 72, 104, 270, 70, { size: 44, min: 24, f: p.st.face, b: 1, lh: 1.3 }); const q = p.ph.find((x) => x.p === id), k = p.ph.indexOf(q); if (q) p.photo(k, L + 358, 84, 170, 214); p.text('say', p.o.say?.(id), L + 72, q ? 340 : 320, 456, q ? 380 : 400, { size: 24, min: 17.5, f: 'kai', lh: 2, i: id, label: '寫' + (n?.name || '') + '的這一頁', hint: n?.me ? '這一頁由你寫。寫給一起做這本的人。' : '等' + (n?.name || '') + '寫' }); }); }),
  T('end', '版權頁', 0, 0, (p) => { const d = p.page, st = p.st, rows = [['書名', st.title], ['編者', st.names], ['時間', st.span], ['裝訂', d.d ? date(d.d) : '還沒裝訂'], ['印量', st.copies + ' 本']]; p.art('pl-gyps', 300, 380, 170, { r: 6, c: mix(p.A, PAPER, .25) }); p.text('s', d.s, 672, 90, 456, 300, { size: 23, min: 17.5, lh: 1.95, hint: '最後想說的話' }); const y = 728 - rows.length * 38; p.line(672, y - 12, 1128, y - 12, { w: 1.4, c: INK }); rows.forEach(([a, b], i) => { p.text('', a, 672, y + i * 38, 90, 38, { size: 18, c: SOFT, lh: 1.5, pin: 'lm' }); p.text('', b, 768, y + i * 38, 360, 38, { size: 19, min: 13, lh: 1.5, pin: 'lm' }); }); }, ['s'])
];
const BY = new Map(TEMPLATES.map((t) => [t.id, t])); export const templateOf = (id) => BY.get(id) || TEMPLATES[0];
/** 每一格大概的長寬比；沒寫的版型每格都一樣 */
const SEATS = { three: () => [.7, 1.57, 1.59], corner: (n) => (n > 3 ? [1.43, 1.32, .77, 1.5] : [.78, 1.44, 1.34]), trip: (n) => (n === 1 ? [.75] : [1.4, 1.4, 1.42]) };
/** 誰坐哪一格：照長寬比分，裁掉的最少 */
export function seat(t, photos) { const want = SEATS[t]?.(photos.length); if (!want || photos.length < 2 || photos.length > want.length) return photos; const left = [...photos], out = []; for (const i of want.slice(0, photos.length).map((r, k) => [Math.abs(Math.log(r)), k]).sort((a, b) => (want[a[1]] < 1 ? 0 : 1) - (want[b[1]] < 1 ? 0 : 1) || b[0] - a[0]).map((x) => x[1])) { let best = 0; left.forEach((p, k) => { const c = (q) => Math.abs(Math.log((q.w / q.h || 1) / want[i])); if (c(p) < c(left[best]) - .02) best = k; }); out[i] = left.splice(best, 1)[0]; } return out.filter(Boolean); }
/** 手機一次看一頁時，不用停下來看的那一面（題獻的左頁、沒有照片的那一句話旁邊）：0 左、1 右、-1 都要看 */
export const bareSide = (p, edit) => (p.t === 'give' ? 0 : p.t === 'quote' && !edit && !list(p).length ? (p.m ? 1 : 0) : p.t === 'faces' && (p.who || []).length < 2 ? 1 : -1);
/** 什麼都還沒放的頁：讀、裝訂、印出來的時候跳過 */
export const blankPage = (p, o = {}) => (['chapter', 'end'].includes(p.t) ? false : p.t === 'index' ? o.toc != null && !o.toc.length : p.t === 'faces' ? !(p.who || []).some((id) => o.say?.(id)) : p.t === 'dots' ? !p.dy : !(list(p).length || p.s || p.h && !['line', 'nums'].includes(p.t) || p.ev?.length || p.nu?.length));
/** 一頁上寫的字：給螢幕報讀用 */
export const textOf = (page, st, o = {}) => [page.h, page.s, ...(page.ev || []).map((e) => [e.d, e.s].filter(Boolean).join(' ')), ...(page.nu || []).map((u) => u.l + ' ' + u.v + (u.u || '')), ...list(page).map((p) => p.s && '照片：' + p.s), ...(page.who || []).map((id) => { const w = o.say?.(id); return w && (o.who?.(id)?.name || '') + '：' + w; }), page.q].filter(Boolean).join('。');
/** 這幾張照片放得進哪些版型 */
export const suits = (page) => { const n = list(page).length; return TEMPLATES.filter((t) => !['index', 'end', 'faces'].includes(t.id) && (n ? n >= t.min && t.max && n <= t.max + 2 : t.min === 0)); };
const cutAt = (s, n, count) => { let a = 0, b = s.length; if (count(s) <= n) return s; while (b - a > 1) { const m = (a + b) >> 1; if (count(s.slice(0, m)) <= n) a = m; else b = m; } const k = Math.max(s.lastIndexOf('。', a), s.lastIndexOf('\n', a), s.lastIndexOf('，', a)); return s.slice(0, k > a - 24 && k > 0 ? k + 1 : a); };
// 每天幾則訊息：一天一個字元（0–9a–z，開根號之後的份量），一年 366 個字
const Z = '0123456789abcdefghijklmnopqrstuvwxyz';
export const encode = (ns) => { const most = Math.max(1, ...ns); return ns.map((n) => (n ? Z[Math.max(1, Math.round(Math.sqrt(n / most) * 35))] : '0')).join(''); };
const decode = (s) => [...String(s || '')].map((c) => { const v = Z.indexOf(c); return v > 0 ? v * v : 0; });

/** 這一頁的字放得下嗎：放不下的話，後面會印不出來 */
export async function fits(page, st, o) { const c = await paintSpread(page, st, { ...o, px: 300, edit: false }), r = !c.over; c.width = 1; return r; }

// ---------- 畫 ----------
const tones = new Map();
async function image(b, look) { const im = await photoImg(b); if (!look) return im; const k = b + look; if (!tones.has(k)) { if (tones.size > 24) tones.delete(tones.keys().next().value); tones.set(k, toned(im, look, 1600)); } return tones.get(k); }
/** 書頁的紙和中間的書溝。print：要印出來的，不畫溝的影子 */
function sheetBack(g) { g.fillStyle = PAPER; g.fillRect(0, 0, W, H); grain(g, box(0, 0, W, H), .046, { soft: true, size: 1.5 }); }
export function gutter(g) { const a = g.createLinearGradient(540, 0, 660, 0); for (const [t, v] of [[0, 0], [.34, .035], [.47, .13], [.5, .26], [.53, .1], [.68, .025], [1, 0]]) a.addColorStop(t, 'rgba(48,40,30,' + v + ')'); g.fillStyle = a; g.fillRect(540, 0, 120, H); }   // lint-ok 書溝的影子
export async function paintSpread(page, st, o = {}) {
  const px = Math.round(o.px || W), k = px / W, c = o.into || document.createElement('canvas'), t = templateOf(page.t); await fontsReady(['dido', 'lite']);
  const imgs = new Map(); await Promise.all(list(page).slice(0, t.max || 0).map(async (p) => { try { imgs.set(p.b, await image(p.b, st.look)); } catch { /* 讀不到就畫灰色的格子 */ } }));
  c.width = px; c.height = Math.round(px * H / W); const g = c.getContext('2d'); g.scale(k, k); sheetBack(g); const p = new Pen(g, page, st, { ...o, k }, imgs); if (p.ph.length > t.max) p.ph.length = t.max; g.save(); t.fn(p); g.restore(); noShade(g);
  if (o.no != null && !['bleed', 'chapter', 'proof', 'corner'].includes(t.id)) { const half = t.id === 'one' ? (page.m ? 'l' : 'r') : 'lr', z = { size: 15, f: 'lite', lh: 1.4, c: SOFT }; if (half.includes('l')) p.text('', String(o.no), 40, 752, 60, 24, { ...z, pin: 'lt' }); if (half.includes('r')) p.text('', String(o.no + 1), 1100, 752, 60, 24, { ...z, pin: 'rt', a: 'r' }); }
  if (!o.print) gutter(g); c.hits = p.hits; c.over = p.over || null; return c;
}
