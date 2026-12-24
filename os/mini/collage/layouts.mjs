// 版型：每一種都是照著真的東西排的（樣片、郵票冊、照相亭、展牆…），不是把照片塞進格子。
// 座標：紙寬 1000。make(k) 用 k.p 放照片（左上角）、k.t 放字、k.a 放素材（正中間），誰放哪一格最後才依照片的長寬比分配，裁掉的最少。
import { photoPad, sizeOf, windowOf, FORMATS } from './paint.mjs';
import { layout } from './type.mjs';
import { artOf } from './art.mjs';

const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export const zh = (n) => (n <= 10 ? NUM[n] : n < 20 ? '十' + NUM[n - 10] : NUM[Math.floor(n / 10)] + '十' + NUM[n % 10]);
const ink = '#2F3238', soft = '#6B6257', cream = '#FBF8F0';

const long1 = (s, o) => { const l = layout({ ...o, s, w: undefined }); return o.v ? l.h : l.w; };
/** 標題要剛好放得下：先一行、再縮一點、還是太長就從中間斷成兩行（不會只掉一個字到下一行） */
export function fitTitle(s, o, two) {
  const w = o.w || 900, all = long1(s, o); if (all <= w && !two) return { ...o, s, w: undefined }; if (!two && all * .74 <= w) return { ...o, s, size: Math.floor(o.size * w / all), w: undefined };
  const cs = [...s], mid = cs.length / 2; let at = 0, best = 1e9; if (cs.length < 4) return { ...o, s, size: Math.min(o.size, Math.floor(o.size * w / all)), w: undefined };
  for (let i = 1; i < cs.length; i++) { const word = /[\w]/.test(cs[i - 1]) && /[\w]/.test(cs[i]), d = Math.abs(i - mid) * 1.02 + (word ? 9 : 0) + (/[，。、」』）的了們]/.test(cs[i]) ? 6 : 0) + (/[「『（]/.test(cs[i - 1]) ? 6 : 0) - (/[\s，、的]/.test(cs[i - 1]) ? 1.2 : 0); if (d < best) { best = d; at = i; } }
  const t = cs.slice(0, at).join('').trimEnd() + '\n' + cs.slice(at).join('').trimStart(), l = long1(t, o); return { ...o, s: t, size: l > w ? Math.floor(o.size * w / l) : o.size, w: undefined };
}
function board(f, n, c) {
  const H = 1000 * FORMATS[f].r, out = []; let z = 0;
  const add = (e) => { e.z = ++z * 1024; e.o = e.o || 1; for (const k of ['x', 'y', 'w', 'h', 'size']) if (e[k] != null) e[k] = Math.round(e[k] * 10) / 10; out.push(e); return e; };
  return {
    H, n, out, title: c.title, day: c.day, names: c.names, dots: c.y + '.' + String(c.m).padStart(2, '0') + '.' + String(c.d).padStart(2, '0'), iso: c.iso, y: c.y, m: c.m, d: c.d,
    /** 照片：x,y 是照片（不含邊框）的左上角 */
    p(x, y, w, h, r = 0, m = '', o = {}) { const e = { t: 'p', w, h, r, m, ...o }, [pt, pr, pb, pl] = photoPad(e), a = r * Math.PI / 180, dx = (pr - pl) / 2, dy = (pb - pt) / 2; e.x = x + w / 2 + dx * Math.cos(a) - dy * Math.sin(a); e.y = y + h / 2 + dx * Math.sin(a) + dy * Math.cos(a); if (!m) delete e.m; return add(e); },
    /** 字：pin 是 x,y 對到方塊的哪裡（l c r ＋ t m b） */
    t(s, x, y, o = {}) { const { pin = 'lt', r = 0, ...rest } = o, e = { t: 't', s, f: 'song', size: 30, c: ink, ...rest }, b = sizeOf(e), ox = { l: 1, c: 0, r: -1 }[pin[0]] * b.w / 2, oy = { t: 1, m: 0, b: -1 }[pin[1]] * b.h / 2, a = r * Math.PI / 180; e.x = x + ox * Math.cos(a) - oy * Math.sin(a); e.y = y + ox * Math.sin(a) + oy * Math.cos(a); if (r) e.r = r; if (o.on != null) e.pin = [x, y, pin]; return add(e); },
    /** 標題 */
    head(x, y, { two, ...o } = {}) { const { pin, r, ...style } = o, z = fitTitle(c.title, { f: 'song', b: 1, ls: .08, ...style }, two); return Object.assign(this.t(z.s, x, y, { ...z, w: undefined, pin, r }), { o: 'title' }); },
    a(i, x, y, w, r = 0, col, o = {}) { const a = artOf(i), e = { t: 'a', i, x, y, w, c: col || a.tints[0], q: 1 + out.length * 7, ...o }; if (r) e.r = r; if (a.long && !e.h) e.h = a.h; return add(e); }
  };
}
/** 一排一排剛好填滿的格子：試過所有斷行方式，選裁得最少的。回傳每張 [x, y, w, h] */
export function justify(asp, X, Y, W, H, g) {
  const n = asp.length; let best = null;
  const tryRows = (rows, turn) => {
    const [bw, bh] = turn ? [H, W] : [W, H], hs = rows.map((r) => (bw - g * (r.length - 1)) / r.reduce((s, i) => s + (turn ? 1 / asp[i] : asp[i]), 0)), sum = hs.reduce((a, b) => a + b, 0), k = (bh - g * (rows.length - 1)) / sum; if (k <= 0) return;
    const area = rows.flatMap((r, j) => { const all = r.reduce((s, i) => s + (turn ? 1 / asp[i] : asp[i]), 0); return r.map((i) => hs[j] * k * (bw - g * (r.length - 1)) * (turn ? 1 / asp[i] : asp[i]) / all); }), cost = Math.abs(Math.log(k)) * 3 + Math.max(0, Math.log(Math.max(...area) / Math.min(...area)) - .8) * .62; if (best && best.cost <= cost) return;
    const at = []; let y = 0; rows.forEach((r, j) => { const h = hs[j] * k, all = r.reduce((s, i) => s + (turn ? 1 / asp[i] : asp[i]), 0); let x = 0; for (const i of r) { const w = (bw - g * (r.length - 1)) * (turn ? 1 / asp[i] : asp[i]) / all; at[i] = turn ? [X + y, Y + x, h, w] : [X + x, Y + y, w, h]; x += w + g; } y += h + g; }); best = { cost, at };
  };
  for (let m = 0; m < 1 << Math.min(12, n - 1); m++) { const rows = [[0]]; for (let i = 1; i < n; i++) if (m >> (i - 1) & 1) rows.push([i]); else rows.at(-1).push(i); if (rows.some((r) => r.length > 5)) continue; tryRows(rows, false); tryRows(rows, true); }
  return best.at;
}

const T = (id, f, name, min, max, bg, make, o = {}) => ({ id, f, name, min, max, bg, make, ...o });
export const TEMPLATES = [
  // ===== 直式 =====
  T('quiet', 'tall', '留白', 1, 3, { c: '#FBFAF6', p: 'press' }, (k) => {
    if (k.n === 1) { k.p(150, 128, 700, 860); k.a('pl-foxtail', 838, 900, 176, 8); k.head(150, 1052, { size: 54, w: 700 }); k.t(k.dots, 150, 1144, { f: 'lite', size: 36, c: soft }); return; }
    if (k.n === 2) { k.p(96, 120, 590, 760); k.p(560, 704, 344, 430); k.head(800, 130, { size: 60, v: 1, ls: .18, w: 520, pin: 'ct' }); k.t(k.dots, 96, 940, { f: 'lite', size: 36, c: soft }); k.t(k.names, 96, 996, { size: 25, c: soft, ls: .06, w: 420 }); return; }
    k.p(330, 104, 574, 700); k.p(96, 640, 330, 430); k.p(478, 884, 426, 300); k.head(212, 112, { size: 60, v: 1, ls: .18, w: 470, pin: 'ct' }); k.t(k.dots, 96, 1130, { f: 'lite', size: 36, c: soft }); k.a('pl-foxtail', 886, 800, 130, 10); }),
  T('poster', 'tall', '海報', 1, 4, { c: '#2A2C31', p: '' }, (k) => {
    k.p(0, 0, 1000, k.H); k.head(908, 92, { size: 108, v: 1, ls: .12, c: cream, w: 860, pin: 'rt', lh: 1.35, on: 0 }); k.t(k.dots, 76, k.H - 78, { f: 'dido', size: 46, c: cream, pin: 'lb', on: 0 });
    if (k.n > 1) { const m = k.n - 1, w = 168; for (let i = 0; i < m; i++) k.p(924 - (m - i) * (w + 18) + 18, k.H - 78 - 210, w, 210, 0, 'white'); } }),
  T('desk', 'tall', '桌上', 3, 6, { c: '#E8DDCA', p: 'linen' }, (k) => {
    k.a('pl-fern', 838, 330, 300, 24); if (k.n >= 4) k.a('pp-graph', 270, 960, 430, -5, '#9DB4C8');
    const S = { 3: [[92, 104, 480, 610, -4], [478, 470, 430, 330, 5], [150, 800, 480, 340, -2]], 4: [[84, 96, 470, 580, -4], [500, 310, 400, 310, 5], [452, 700, 430, 420, 3], [112, 770, 300, 350, -6]], 5: [[80, 88, 430, 520, -4], [490, 210, 410, 290, 5], [540, 570, 360, 260, -3], [96, 690, 380, 290, 4], [440, 860, 400, 290, -5]], 6: [[78, 84, 410, 500, -4], [508, 180, 390, 280, 4], [84, 650, 330, 240, 5], [470, 530, 430, 300, -2], [120, 930, 350, 240, -4], [550, 880, 330, 270, 5]] }[k.n];
    S.forEach(([x, y, w, h, r]) => k.p(x, y, w, h, r, 'white')); const [a, b, c] = S; k.a('tp-check', a[0] + a[2] * .5, a[1] - 14, 190, -7, '#CB9279'); k.a('tp-plain', b[0] + b[2] * .84, b[1] - 6, 150, 34, '#9DB4C8'); k.a('tl-clip', c[0] + c[2] * .2, c[1] - 6, 46, 6);
    k.t(k.dots, 84, 1274, { f: 'dido', size: 40, pin: 'lb' }); k.head(916, 1276, { f: 'kai', b: 0, size: 46, ls: .02, pin: 'rb', w: 540 }); }),
  T('diary', 'tall', '日記頁', 2, 5, { c: '#F5EFE3', p: 'rule' }, (k) => {
    k.a('pp-day', 162, 196, 210, -3, '', { s: k.iso });
    const S = { 2: [[330, 92, 470, 470, 3], [520, 720, 380, 380, -4]], 3: [[340, 84, 420, 410, 3], [548, 640, 360, 350, -4], [92, 590, 370, 360, 2]], 4: [[320, 86, 330, 330, -2], [670, 190, 260, 260, 5], [92, 540, 370, 370, 2], [560, 620, 350, 340, -4]], 5: [[316, 84, 320, 320, -2], [668, 176, 260, 260, 5], [84, 520, 300, 300, 3], [420, 580, 270, 270, -3], [712, 660, 220, 220, 4]] }[k.n], low = k.n === 2 ? 730 : k.n === 5 ? 1006 : 1112;
    S.forEach(([x, y, w, h, r], i) => k.p(x, y, w, h, r, 'pola', i ? {} : { n: k.title })); k.a('tp-stripe', S[0][0] + S[0][2] * .5, S[0][1] - 26, 170, 4, '#D0AE68'); k.a('tp-grid', S[1][0] + S[1][2] * .46, S[1][1] - 20, 150, -6, '#DCAEB0');
    k.t('寫一點那天的事', 84, low, { f: 'kai', size: 38, lh: 1, g: 1, w: k.n === 2 ? 400 : 700 }); k.a('pl-clover', 850, 1210, 110, 14); }),
  T('window', 'tall', '窗', 3, 6, { c: '#D8DFD2', p: 'press' }, (k) => {
    if (k.n === 3) { k.a('ct-sun', 728, 250, 300, 0, '#D0AE68'); k.p(90, 320, 380, 640, 0, 'arch'); k.p(530, 460, 380, 500, 0, 'arch'); k.p(90, 1000, 820, 200, 0, ''); k.head(90, 104, { size: 70, w: 440, two: [...k.title].length > 5 }); k.t(k.dots, 90, 1232, { f: 'lite', size: 34, c: soft }); return; }
    const c = k.n === 4 ? 2 : 3, r = 2, g = 34, w = (820 - g * (c - 1)) / c, h = k.n === 4 ? 460 : 450; k.a('ct-sun', 806, 176, 190, 0, '#D0AE68'); k.head(90, 92, { size: 62, w: 580 }); k.t(k.names, 92, 194, { size: 27, c: soft, ls: .06, w: 560 });
    let i = 0; for (let y = 0; y < r; y++) { const m = k.n === 5 && y === 1 ? 2 : c, ww = m === c ? w : (820 - g) / 2; for (let x = 0; x < m; x++, i++) k.p(90 + x * (ww + g), 280 + y * (h + g), ww, h, 0, 'arch'); } k.t(k.dots, 910, 1244, { f: 'lite', size: 34, c: soft, pin: 'rt' }); }),
  T('herbarium', 'tall', '標本', 2, 5, { c: '#F5EFE3', p: 'press' }, (k) => {
    k.a('pl-gum', 300, 520, 430, -8); k.a('tp-plain', 330, 900, 130, 76, '#F7F2E8');
    const S = { 2: [[560, 96, 344, 440], [560, 620, 344, 260]], 3: [[584, 92, 320, 320], [584, 470, 320, 320], [96, 900, 430, 310]], 4: [[584, 92, 320, 250], [584, 390, 320, 250], [584, 688, 320, 250], [96, 920, 420, 300]], 5: [[600, 90, 304, 230], [600, 362, 304, 230], [600, 634, 304, 230], [96, 930, 380, 290], [524, 930, 380, 290]] }[k.n], tag = [...k.title].length <= 14;
    S.forEach(([x, y, w, h]) => k.p(x, y, w, h)); if (k.n === 2) { if (tag) k.a('lb-index', 730, 1040, 350, 0, '#7E8E6A', { s: k.title, o: 'title' }); else k.head(560, 960, { size: 40, w: 344, two: true }); k.t('采集　' + k.names, 560, 1160, { size: 25, c: soft, w: 344 }); k.t(k.dots, 96, 1180, { f: 'dido', size: 52 }); }
    else if (k.n < 5) { if (tag) k.a('lb-index', 742, k.n === 3 ? 1010 : 1066, 324, 0, '#7E8E6A', { s: k.title, o: 'title' }); else k.head(584, k.n === 3 ? 910 : 990, { size: 38, w: 320, two: true }); k.t(k.dots, 904, 1222, { f: 'lite', size: 34, c: soft, pin: 'rb' }); } else k.head(96, 84, { size: 46, v: 1, ls: .14, w: 420 }); }),
  T('contact', 'tall', '樣片', 4, 9, { c: '#2A2C31', p: '' }, (k) => {
    const c = k.n < 7 ? 2 : 3, w = { 4: 440, 5: 372, 6: 372 }[k.n] || 290, h = { 4: 320, 5: 250, 6: 250 }[k.n] || 220, rows = Math.ceil(k.n / c), u = Math.sqrt(w * h), pw = w + u * .04, ph = h + u * .3, room = k.H - 60 - 150, gap = Math.min(64, (room - rows * ph) / Math.max(1, rows - .4)), X = (1000 - pw * c) / 2, Y = 60 + Math.max(0, (room - rows * ph - (rows - 1) * gap) / 2); let pick = null;
    for (let i = 0; i < k.n; i++) { const y = Math.floor(i / c), x = i % c, e = k.p(X + x * pw + u * .02, Y + y * (ph + gap) + u * .15, w, h, 0, 'film'); if (i === (k.n > 6 ? 4 : k.n > 4 ? 3 : 1)) pick = e; }
    k.a('mk-ring', pick.x + 6, pick.y, pw * 1.12, -5, '#C4574A'); k.head(76, k.H - 70, { size: 46, c: cream, pin: 'lb', w: 600 }); k.t(k.dots, 924, k.H - 76, { f: 'lite', size: 38, c: '#C9C5BA', pin: 'rb' }); }),
  T('stamps', 'tall', '郵票冊', 5, 9, { c: '#3B4A44', p: 'linen' }, (k) => {
    const R = { 5: [2, 3], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3] }[k.n], top = 196, hh = (k.H - top - 84) / R.length; let i = 0;
    R.forEach((c, j) => { const y = top + j * hh, h = hh * (R.length === 2 ? .7 : .74), w = Math.min(h * (c === 2 ? 1.3 : .92), (850 - (c - 1) * 26) / c / (1 + .14 * (c === 2 ? .88 : 1.04))), pad = Math.sqrt(w * h) * .14, all = c * (w + pad) + (c - 1) * 26, x0 = (1000 - all) / 2; for (let x = 0; x < c; x++, i++) k.p(x0 + pad / 2 + x * (w + pad + 26), y + pad / 2, w, h, (x + j) % 2 ? .8 : -.7, 'stamp'); });
    k.head(74, 78, { size: 56, c: cream, ls: .1, w: 600 }); k.t(k.dots, 926, 98, { f: 'lite', size: 38, c: '#C6CFC4', pin: 'rt' }); const z = k.out.filter((e) => e.t === 'p').at(-1); k.a('mk-post', z.x + z.w * .18, z.y + z.h * .42, 290, -10, '#23262C', { s: k.iso }); }),
  T('grid', 'tall', '格子', 2, 16, { c: '#FBFAF6', p: '' }, (k) => { justify(k.asp, 60, 60, 880, k.H - 60 - 172, 14).forEach(([x, y, w, h]) => k.p(x, y, w, h)); k.head(60, k.H - 66, { size: 48, ls: .06, pin: 'lb', w: 620 }); k.t(k.dots, 940, k.H - 72, { f: 'lite', size: 36, c: soft, pin: 'rb' }); }, { fit: true }),
  // ===== 方形 =====
  T('mosaic', 'square', '四方', 2, 16, { c: '#FBFAF6', p: '' }, (k) => { justify(k.asp, 0, 0, 1000, 1000, 10).forEach(([x, y, w, h]) => k.p(x, y, w, h)); }, { fit: true }),
  T('polaroid', 'square', '拍立得', 1, 6, { c: '#DDE6EC', p: 'dot' }, (k) => {
    const S = { 1: [[240, 120, 520, 540, -2]], 2: [[100, 130, 390, 410, -5], [520, 310, 380, 400, 4]], 3: [[70, 76, 340, 340, -5], [588, 96, 330, 340, 5], [350, 510, 330, 330, -1.5]], 4: [[96, 70, 318, 326, -4], [574, 88, 318, 326, 5], [128, 510, 318, 326, 3], [560, 524, 318, 326, -4]], 5: [[62, 78, 262, 272, -5], [376, 110, 258, 268, 3], [680, 76, 256, 266, 6], [190, 520, 280, 290, 4], [560, 530, 280, 290, -5]], 6: [[62, 84, 262, 262, -4], [372, 66, 262, 262, 3], [682, 100, 262, 262, -2], [72, 520, 262, 262, 4], [378, 542, 262, 262, -3], [686, 508, 262, 262, 5]] }[k.n];
    S.forEach(([x, y, w, h, r], i) => k.p(x, y, w, h, r, 'pola', i ? {} : { n: k.title })); k.a('tp-line', S[0][0] + S[0][2] / 2, S[0][1] - 24, 160, -8, '#F7F2E8'); if (k.n > 1) k.a('tp-dot', S[1][0] + S[1][2] / 2, S[1][1] - 20, 150, 9, '#6F999A'); k.t(k.dots, 948, 962, { f: 'dido', size: 32, pin: 'rb', c: '#4F6E88' }); }),
  T('gallery', 'square', '展牆', 2, 7, { c: '#CDCCC6', p: 'press' }, (k) => {
    const S = { 2: [[140, 220, 300, 400], [600, 260, 270, 270]], 3: [[110, 200, 300, 400], [530, 150, 330, 220], [560, 520, 260, 260]], 4: [[90, 190, 280, 380], [470, 130, 230, 230], [470, 480, 240, 320], [786, 220, 130, 190]], 5: [[86, 250, 270, 370], [440, 110, 200, 260], [440, 480, 300, 210], [724, 150, 190, 190], [800, 520, 120, 160]], 6: [[76, 130, 230, 300], [390, 90, 220, 220], [700, 120, 220, 300], [80, 580, 230, 170], [394, 420, 220, 330], [700, 560, 220, 160]], 7: [[70, 100, 210, 280], [364, 80, 280, 200], [730, 110, 190, 260], [74, 520, 210, 210], [366, 392, 130, 180], [366, 690, 140, 140], [600, 480, 320, 320]] }[k.n];
    S.forEach(([x, y, w, h]) => k.p(x, y, w, h, 0, 'mat')); k.head(90, 940, { size: 34, ls: .06, pin: 'lb', w: 560 }); k.t(k.dots, 910, 936, { f: 'lite', size: 32, c: soft, pin: 'rb' }); }),
  T('torn', 'square', '撕頁', 2, 4, { c: '#C7A47C', p: 'kraft' }, (k) => {
    k.a('pp-poem', 800, 270, 330, 5, '#F1E6CE'); const S = { 2: [[70, 110, 520, 620, -3], [470, 520, 440, 330, 3]], 3: [[64, 90, 470, 540, -3], [470, 420, 440, 330, 4], [110, 660, 380, 270, 2]], 4: [[60, 80, 430, 480, -3], [470, 310, 440, 300, 3], [90, 600, 340, 310, 3], [460, 640, 430, 280, -2]] }[k.n];
    S.forEach(([x, y, w, h, r]) => k.p(x, y, w, h, r, 'torn')); k.a('tp-word', S[0][0] + 90, S[0][1] + 4, 210, -28, '#F7F2E8'); k.a('pl-ginkgo', 876, 846, 150, 24); k.head(500, 966, { size: 40, p: 'strip', pin: 'cb', r: -1.5, w: 760, lh: 1.5 }); }),
  T('cameo', 'square', '圓窗', 2, 5, { c: '#5B3238', p: 'linen' }, (k) => {
    const S = { 2: [[104, 170, 376, 500], [520, 170, 376, 500]], 3: [[322, 84, 356, 470], [80, 420, 284, 370], [636, 420, 284, 370]], 4: [[104, 76, 340, 400], [556, 76, 340, 400], [104, 510, 340, 340], [556, 510, 340, 340]], 5: [[336, 210, 328, 440], [74, 74, 250, 310], [676, 74, 250, 310], [74, 500, 250, 310], [676, 500, 250, 310]] }[k.n];
    S.forEach(([x, y, w, h]) => k.p(x, y, w, h, 0, 'oval')); k.head(500, 938, { b: 0, size: 42, c: '#EBD9BF', ls: .24, pin: 'cb', w: 820 }); if (k.n === 3) k.t(k.dots, 500, 622, { f: 'lite', size: 36, c: '#D8BFA6', pin: 'ct' }); }),
  // ===== 明信片 =====
  T('postcard', 'post', '明信片', 1, 3, { c: '#F5EFE3', p: '' }, (k) => {
    const H = k.H, m = 34; if (k.n === 1) k.p(m, m, 500, H - m * 2); else if (k.n === 2) { k.p(m, m, 500, (H - m * 2 - 14) * .6); k.p(m, m + (H - m * 2 - 14) * .6 + 14, 500, (H - m * 2 - 14) * .4); } else { k.p(m, m, 500, (H - m * 2 - 14) * .62); const y = m + (H - m * 2 - 14) * .62 + 14, h = (H - m * 2 - 14) * .38; k.p(m, y, 243, h); k.p(m + 257, y, 243, h); }
    k.a('mk-stamp2', 896, 118, 128); k.a('mk-post', 792, 122, 230, 4, '#3B404A', { s: k.iso }); for (let i = 0; i < 4; i++) k.a('mk-line', 768, 330 + i * 62, 390, 0, '#6B6257', { h: 5, q: 3 + i }); k.t('寫給', 580, 300, { f: 'kai', size: 32, g: 1, w: 380 }); k.head(580, 578, { size: 32, ls: .06, w: 380 }); }),
  T('triptych', 'post', '三聯', 2, 5, { c: '#2A2C31', p: '' }, (k) => { const g = 12, m = 40, w = (1000 - m * 2 - g * (k.n - 1)) / k.n, h = k.H - m - 118; for (let i = 0; i < k.n; i++) k.p(m + i * (w + g), m, w, h); k.head(m, k.H - 36, { size: 36, c: cream, ls: .14, pin: 'lb', w: 660 }); k.t(k.dots, 1000 - m, k.H - 42, { f: 'lite', size: 32, c: '#C9C5BA', pin: 'rb' }); }),
  T('view', 'post', '寬景', 1, 5, { c: '#FBFAF6', p: 'press' }, (k) => {
    if (k.n === 1) { k.p(40, 40, 920, 470); k.head(40, 548, { size: 46, w: 680 }); k.t(k.dots, 960, 560, { f: 'lite', size: 34, c: soft, pin: 'rt' }); return; }
    const m = k.n - 1, s = 150, g = 12; k.p(40, 40, 920, 382); for (let i = 0; i < m; i++) k.p(960 - (m - i) * (s + g) + g, 436, s, 200); k.head(40, 462, { size: 44, ls: .06, w: 920 - m * (s + g) - 24 }); k.t(k.dots, 40, 638, { f: 'lite', size: 32, c: soft, pin: 'lb' }); }),
  T('route', 'post', '旅行信', 2, 6, { c: '#DDE6EC', p: '' }, (k) => {
    k.a('pp-map', 400, 338, 770, -3, '#E8E6D3'); const S = { 2: [[96, 96, 350, 270, -4], [480, 280, 340, 260, 3]], 3: [[60, 84, 270, 220, -4], [352, 130, 250, 260, 3], [606, 290, 220, 270, -3]], 4: [[70, 74, 270, 220, -4], [400, 58, 270, 240, 3], [150, 366, 270, 220, 3], [500, 350, 270, 240, -3]], 5: [[56, 72, 230, 200, -4], [330, 54, 230, 220, 3], [604, 96, 220, 200, -2], [130, 366, 250, 210, 3], [440, 354, 260, 230, -3]], 6: [[50, 64, 230, 200, -4], [320, 50, 220, 210, 3], [586, 80, 226, 200, -2], [70, 362, 230, 210, 3], [350, 350, 230, 220, -3], [620, 376, 200, 200, 4]] }[k.n];
    S.forEach(([x, y, w, h, r]) => k.p(x, y, w, h, r, 'stamp')); k.a('mk-air', 884, 58, 170, 4); k.head(950, 128, { size: 40, v: 1, ls: .14, pin: 'rt', w: 390, c: '#2F4A6B' }); k.a('mk-post', 862, 596, 206, -8, '#2F4A6B', { s: k.iso }); }),
  // ===== 長條 =====
  T('booth', 'strip', '照相亭', 3, 5, { c: '#FBFAF6', p: '' }, (k) => { const m = 70, g = 34, foot = 330, h = (k.H - m - foot - g * (k.n - 1)) / k.n; for (let i = 0; i < k.n; i++) k.p(m, m + i * (h + g), 1000 - m * 2, h, 0, '', { k: 'mono' }); k.head(500, k.H - 252, { size: 76, ls: .12, pin: 'ct', a: 'c', w: 860 }); k.t(k.dots, 500, k.H - 118, { f: 'lite', size: 60, c: soft, pin: 'ct' }); }),
  T('road', 'strip', '一路', 3, 9, { c: '#F5EFE3', p: 'press' }, (k) => {
    const n = k.n, top = 350, step = (k.H - top - 110) / (n + (n > 6 ? .34 : .1)), h = Math.min(step * (n > 6 ? 1.46 : 1.16), 560); k.a('tl-twine', 500, top + (k.H - top) / 2 - 40, k.H - top - 60, 90, '#AB594D', { h: 26 }); k.head(90, 96, { size: 92, w: 820 }); k.t(k.dots, 90, 224, { f: 'lite', size: 60, c: soft });
    for (let i = 0; i < n; i++) { const w = Math.min(500, h * 1.16), L = i % 2 === 0; k.p(L ? 92 : 908 - w, top + i * step, w, h * .88, L ? -2 : 2, 'white'); k.a('tl-pin', L ? 92 + w * .5 : 908 - w * .5, top + i * step - 2, 56, 0, ['#AB594D', '#9DB4C8', '#D0AE68'][i % 3]); } }),
  T('scroll', 'strip', '長捲', 2, 16, { c: '#2A2C31', p: '' }, (k) => { justify(k.asp, 50, 50, 900, k.H - 50 - 300, 16).forEach(([x, y, w, h]) => k.p(x, y, w, h)); k.head(50, k.H - 236, { size: 80, c: cream, w: 900 }); k.t(k.dots, 50, k.H - 48, { f: 'lite', size: 56, c: '#C9C5BA', pin: 'lb' }); }, { fit: true })
];
export const fits = (f, n) => TEMPLATES.filter((t) => t.f === f && n >= t.min && n <= t.max);
export const templateOf = (id) => TEMPLATES.find((t) => t.id === id) || null;

/** 誰放哪一格：讓長寬比最接近（大的格子比較重要）。turn＝換一種分配 */
function assign(slots, photos, turn) {
  const n = photos.length, idx = [...Array(n).keys()]; for (let i = 0; i < turn % n; i++) idx.push(idx.shift());
  const cost = (s, p) => Math.abs(Math.log((slots[s].w / slots[s].h) / (photos[p].w / photos[p].h))) * Math.sqrt(slots[s].w * slots[s].h);
  if (!turn) for (let go = true, k = 0; go && k < 40; k++) { go = false; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (cost(a, idx[b]) + cost(b, idx[a]) + 2 < cost(a, idx[a]) + cost(b, idx[b])) { [idx[a], idx[b]] = [idx[b], idx[a]]; go = true; } }
  return idx;
}
/** 壓在照片上的字：挑比較平靜的一邊，再看那裡是亮是暗決定用深字還是淺字 */
function sit(e, p, img) {
  if (!img) return; const N = 48, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; const [sx, sy, sw, sh] = windowOf(iw, ih, p.w, p.h, p.c); let d; try { g.drawImage(img, sx, sy, sw, sh, 0, 0, N, N); d = g.getImageData(0, 0, N, N).data; } catch { return; }
  const b = sizeOf(e), look = (x) => { let n = 0, hi = 0, lo = 0; const X = (v) => Math.max(0, Math.min(N, Math.round((v - (p.x - p.w / 2)) / p.w * N))), Y = (v) => Math.max(0, Math.min(N, Math.round((v - (p.y - p.h / 2)) / p.h * N))); for (let y = Y(e.y - b.h / 2); y < Y(e.y + b.h / 2) + 1 && y < N; y++) for (let i = X(x - b.w / 2); i < X(x + b.w / 2) + 1 && i < N; i++) { const j = (y * N + i) * 4, l = (d[j] * .299 + d[j + 1] * .587 + d[j + 2] * .114) / 255; n++; if (l > .56) hi++; if (l < .6) lo++; } const dark = hi > lo; return { dark, bad: n ? 1 - Math.max(hi, lo) / n : 0 }; };
  let a = look(e.x); if (e.v) { const o = look(1000 - e.x); if (o.bad < a.bad - .08) { e.x = Math.round((1000 - e.x) * 10) / 10; a = o; } } e.c = a.dark ? ink : cream; if (a.bad > .16) { e.p = 'strip'; e.c = ink; }   // 深淺都壓得到：貼一張題簽
}
/** 把照片排進版型。photos：[{ b, w, h, k?, c?, key? }]。回傳 { bg, list:[元素…] }（照片的順序跟 photos 對得上：el.from） */
export function arrange(tpl, photos, ctx, turn = 0, see = null) {
  const k = board(tpl.f, photos.length, ctx), asp = photos.map((p) => Math.max(.5, Math.min(2.2, p.w / p.h))); k.asp = tpl.fit && turn ? asp.map((_, i) => asp[(i + turn) % asp.length]) : asp; tpl.make(k);
  const list = k.out.filter((e) => e.t !== 'x'), slots = list.filter((e) => e.t === 'p'), to = tpl.fit ? photos.map((_, i) => (i + turn) % photos.length) : assign(slots, photos, turn);
  slots.forEach((s, i) => { const p = photos[to[i]]; s.from = to[i]; s.b = p.b; s.pw = p.w; s.ph = p.h; delete s.o; if (p.k) s.k = p.k; else if (s.k) s.kt = 1; if (p.n) s.n = p.n; else if (s.n) s.nt = 1; });   // kt、nt：色調、寫的字是版型給的，換版型時不用留
  for (const e of list) if (e.on != null) { sit(e, slots[e.on], see?.(slots[e.on].b)); delete e.on; delete e.pin; }
  return { bg: { ...tpl.bg }, list };
}
/** 標題、日期、名字：沒有標題就用日期，不放假的字 */
export function wordsFor(title, day, names) { const d = day || new Date(), y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate(); return { title: title || zh(m) + '月' + zh(dd) + '日', names, y, m, d: dd, iso: y + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0'), day: zh(m) + '月' + zh(dd) + '日' }; }

/** 紙上現在的照片，照疊放的順序 */
export const photosOn = (data) => Object.keys(data || {}).filter((k) => k.startsWith('e:') && data[k]?.t === 'p').map((k) => ({ id: k.slice(2), z: data[k].z || 0, b: data[k].b, w: data[k].pw || data[k].w, h: data[k].ph || data[k].h, k: data[k].kt ? '' : data[k].k, n: data[k].nt ? '' : data[k].n })).sort((a, b) => a.z - b.z);
/** 換一個版型：回傳要改的欄位。照片留著（編號不變），上一個版型帶來的字和素材拿掉，自己加的留在最上面 */
export function compose(data, tpl, photos, ctx, { turn = 0, see, id } = {}) {
  const { bg, list } = arrange(tpl, photos, ctx, turn, see), out = { f: tpl.f, bg, tpl: { id: tpl.id, turn } }, keep = new Set(photos.map((p) => p.id).filter(Boolean)); let top = 0;
  for (const k in data || {}) if (k.startsWith('e:') && (data[k].o || (data[k].t === 'p' && !keep.has(k.slice(2))))) out[k] = null;
  for (const { from, ...e } of list) { const key = 'e:' + ((e.t === 'p' && photos[from].id) || id()); out[key] = e; top = Math.max(top, e.z); }
  const H = 1000 * FORMATS[tpl.f].r, H0 = 1000 * (FORMATS[data?.f] || FORMATS[tpl.f]).r;
  Object.keys(data || {}).filter((k) => k.startsWith('e:') && !data[k].o && data[k].t !== 'p').sort((a, b) => (data[a].z || 0) - (data[b].z || 0)).forEach((k) => { out[k] = { ...data[k], y: Math.round(data[k].y * H / H0 * 10) / 10, z: (top += 1024) }; });
  return out;
}
