// 拼貼的一頁長什麼樣子：編輯、列表的小圖、存成圖片都用同一支，所以看到的就是存下來的。
//
//   page(data, { k, big, over, eye })   k＝縮放（1＝輸出大小）；big＝用原圖；over(el)＝正在拖的那一個的新樣子
//   render(data)                        1080 寬的 PNG
// 圖樣都是自己畫的線條與紙片（art）；顏色只來自版型與使用者選的，跟介面主題無關（存下來的圖不該因為夜間模式變色）。
import { h, svg, css } from '../social/kit.mjs';
import { snap } from '../social/snap.mjs';
import { photo, thumb } from './album-photos.mjs';
import { SIZES, dark, elsOf } from './collage-layouts.mjs';
css(import.meta.url, './collage.css');

const px = (n) => n + 'px', S = (sel, p, ...k) => svg(sel, p, ...k), art = (w, hh, ...kids) => S('svg', { viewBox: `0 0 ${w} ${hh}`, preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, ...kids);
const line = (d, o = {}) => S('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o }), shape = (d, o = {}) => S('path', { d, fill: 'currentColor', ...o });

/** 郵票的齒孔邊：照大小算出有幾個齒 */
export function perf(w, hh, r = 7, step = 21) {
  const side = (len) => { const n = Math.max(3, Math.round(len / step)); return [n, len / n]; }, [nx, sx] = side(w), [ny, sy] = side(hh); let d = 'M0 0';
  for (let i = 0; i < nx; i++) d += `H${(i + .5) * sx - r}a${r} ${r} 0 0 0 ${2 * r} 0`; d += `H${w}`; for (let i = 0; i < ny; i++) d += `V${(i + .5) * sy - r}a${r} ${r} 0 0 0 0 ${2 * r}`; d += `V${hh}`;
  for (let i = nx - 1; i >= 0; i--) d += `H${(i + .5) * sx + r}a${r} ${r} 0 0 0 ${-2 * r} 0`; d += 'H0'; for (let i = ny - 1; i >= 0; i--) d += `V${(i + .5) * sy + r}a${r} ${r} 0 0 0 0 ${-2 * r}`; return d + 'Z';
}
const ARTS = {
  rule: (e) => h('i.co-fill', { style: { background: 'currentColor' } }), dot: () => h('i.co-fill', { style: { background: 'currentColor', borderRadius: '50%' } }),
  rule2: () => h('i.co-fill', { style: { borderTop: '6px solid', borderBottom: '2px solid' } }),
  card: () => h('i.co-fill.co-sheet', { style: { background: 'currentColor' } }),
  postback: (e) => h('i.co-fill.co-sheet', { style: { background: 'currentColor' } }, art(e.w, e.h, line(`M${e.w * .53} 40V${e.h - 40}`, { stroke: '#C9BFA9', 'stroke-width': 2 }), [.64, .86].map((y) => line(`M${e.w * .565} ${e.h * y}H${e.w - 50}`, { stroke: '#C9BFA9', 'stroke-width': 2 })))),
  film: (e) => { const n = Math.ceil(e.h / 46), v = e.v || {}, m = e.w * .13, holes = []; for (let i = 0; i < n; i++) for (const x of [m * .24, e.w - m * .76]) holes.push(S('rect', { x, y: i * 46 + 12, width: m * .52, height: 24, rx: 5 }));
    return art(e.w, e.h, S('path', { d: `M0 0H${e.w}V${e.h}H0Z`, fill: '#1B1C1E' }), S('g', { fill: '#E9E6DF' }, holes), S('g', { fill: '#E0A24A', 'font-size': 17, 'font-family': 'CoSans, sans-serif', 'letter-spacing': 1 }, Array.from({ length: v.n || 0 }, (_, i) => S('text', { x: m * 1.06, y: v.y + v.step * i + 8 }, String(v.from + i))))); },
  ticket: (e) => { const c = e.v?.cut || e.w * .8, r = 22, { w, h: H } = e; return art(w, H, shape(`M14 0H${c - r}a${r} ${r} 0 0 0 ${2 * r} 0H${w - 14}a14 14 0 0 1 14 14V${H - 14}a14 14 0 0 1 -14 14H${c + r}a${r} ${r} 0 0 0 ${-2 * r} 0H14a14 14 0 0 1 -14 -14V14a14 14 0 0 1 14 -14Z`), line(`M${c} ${r + 14}V${H - r - 10}`, { stroke: '#27313D', 'stroke-opacity': .35, 'stroke-width': 3, 'stroke-dasharray': '1 12' }),
    S('g', { fill: '#27313D' }, bars(H - 60).map(([y, t]) => S('rect', { x: w - 66, y: 30 + y, width: 38, height: t }))), S('text', { x: 0, y: 0, transform: `translate(${c + 66} ${H / 2}) rotate(-90)`, 'text-anchor': 'middle', fill: '#27313D', 'font-size': 40, 'font-family': 'CoLatin, serif', 'font-weight': 600, 'letter-spacing': 3 }, 'No. ' + (e.v?.no || '01'))); },
  month: (e) => { const { y, m, h: rh, head } = e.v, lead = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), cw = e.w / 7, out = [];
    for (let i = 0; i < 7; i++) out.push(S('text', { x: cw * (i + .5), y: 34, 'text-anchor': 'middle', 'font-size': 24, fill: i ? '#5D6B7B' : '#A2574E' }, '日一二三四五六'[i])); for (let r = 0; r <= Math.ceil((lead + days) / 7); r++) out.push(line(`M0 ${head + r * rh}H${e.w}`, { stroke: '#CFC6B4', 'stroke-width': 2 }));
    for (let d = 1; d <= days; d++) { const i = lead + d - 1; out.push(S('text', { x: cw * (i % 7 + .5), y: head + Math.floor(i / 7) * rh + rh / 2 + 11, 'text-anchor': 'middle', 'font-size': 32, fill: i % 7 ? '#27313D' : '#A2574E', 'font-family': 'CoLatin, serif' }, String(d))); } return art(e.w, e.h, ...out); },
  mark: (e) => h('i.co-mark', S('svg', { viewBox: '0 0 240 150', 'aria-hidden': 'true', 'data-so': '' }, S('g', { fill: 'none', stroke: 'currentColor', 'stroke-width': 3.4 }, S('circle', { cx: 74, cy: 75, r: 64 }), S('circle', { cx: 74, cy: 75, r: 46 }), [40, 62, 84, 106].map((y) => S('path', { d: `M142 ${y}q12 -9 24 0t24 0t24 0t24 0` }))), S('text', { x: 74, y: 82, 'text-anchor': 'middle', 'font-size': 15, fill: 'currentColor', 'font-family': 'CoSans, sans-serif' }, e.v || ''))),
  washi: (e) => art(e.w, e.h, shape(tornTape(e.w, e.h), { 'fill-opacity': .78 }), S('g', { stroke: '#fff', 'stroke-opacity': .42, 'stroke-width': 5 }, Array.from({ length: Math.ceil(e.w / 24) }, (_, i) => S('path', { d: `M${i * 24 + 12} 0L${i * 24 - 4} ${e.h}` })))),
  ring: () => art(100, 60, line('M56 6C28 1 5 13 5 31s24 25 48 23 43-13 41-29C92 11 66 4 38 9', { 'stroke-width': 2.6 })), under: () => art(100, 16, line('M3 9C22 3 40 5 58 7s28 2 39-2M14 13c20-3 46-3 66-1', { 'stroke-width': 2.2 })),
  arrow: () => art(100, 60, line('M6 12c10 26 40 38 82 28M88 40L70 30M88 40L74 54', { 'stroke-width': 3 })), star: () => art(60, 60, line('M30 5l7 17 19 2-14 12 4 19-16-10-16 10 4-19L4 24l19-2Z', { 'stroke-width': 2.8 })),
  heart: () => art(60, 56, line('M30 51C10 37 4 26 5 17 7 5 22 2 30 15 38 2 53 5 55 17c1 9-5 20-25 34Z', { 'stroke-width': 2.8 })), spark: () => art(60, 60, shape('M30 2c2 20 8 26 28 28-20 2-26 8-28 28-2-20-8-26-28-28 20-2 26-8 28-28Z')),
  flower: () => art(60, 60, line('M30 24c-12-24 12-24 0 0c12-24 28-4 6 4 26-2 18 20-1 8 11 24-13 24-10 0-16 17-28-4-1-8C0 24 18 4 30 24Z', { 'stroke-width': 2.4 }), S('circle', { cx: 30, cy: 31, r: 4, fill: 'currentColor' })), leaf: () => art(60, 60, line('M8 52C6 24 22 8 52 8c0 30-14 46-44 44ZM8 52C22 36 32 28 42 20', { 'stroke-width': 2.6 })),
  cloud: () => art(90, 56, line('M22 50C2 50 2 28 20 27 22 6 50 2 57 20 74 14 88 26 82 40c-2 7-8 10-14 10Z', { 'stroke-width': 2.8 })), rain: () => art(60, 60, line('M14 8L8 24M34 8L24 34M54 8L42 40M24 40l-4 12M44 46l-2 8', { 'stroke-width': 2.8 })), box: () => h('i.co-fill', { style: { border: '4px solid' } }), label: () => h('i.co-fill', { style: { background: 'currentColor', boxShadow: '0 3px 8px rgba(30, 38, 50, .14)' } })
};
/** 給使用者加的小圖樣：[種類, 名字, 寬, 高, 顏色] */
export const STICKERS = [['washi', '紙膠帶', 260, 52, '#A9C3CC'], ['ring', '圈起來', 300, 180, '#B9765A'], ['under', '底線', 300, 48, '#B9765A'], ['arrow', '箭頭', 200, 120, '#27313D'], ['star', '星星', 130, 130, '#B7793B'], ['heart', '愛心', 130, 122, '#B4565C'], ['spark', '亮光', 110, 110, '#B7793B'], ['flower', '小花', 140, 140, '#8E6A9E'], ['leaf', '葉子', 140, 140, '#4C6F5B'], ['cloud', '雲', 190, 118, '#3F628A'], ['rain', '雨', 140, 140, '#3F628A'], ['mark', '郵戳', 260, 162, '#4A5E78'], ['label', '便條', 360, 150, '#F6E7B8'], ['box', '框線', 320, 240, '#27313D']];
const tornTape = (w, hh) => { let d = 'M0 0'; const n = 5, s = hh / n; d += `H${w}`; for (let i = 0; i < n; i++) d += `L${w - 6} ${(i + .5) * s}L${w} ${(i + 1) * s}`; d += 'H0'; for (let i = n - 1; i >= 0; i--) d += `L6 ${(i + .5) * s}L0 ${i * s}`; return d + 'Z'; };
function bars(len) { const out = []; let y = 0, i = 0; while (y < len) { const t = [3, 7, 4, 10, 3, 5][i++ % 6]; if (y + t > len) break; out.push([y, t]); y += t + [5, 3, 7, 4][i % 4]; } return out; }
export const sticker = (k, c, w, hh) => h('span.co-st', { style: { color: c, aspectRatio: w + '/' + hh } }, ARTS[k]({ w, h: hh, v: k === 'mark' ? '' : undefined }));

const FONT = { serif: 'var(--serif)', sans: 'var(--sans)', hand: 'CoLatin, "Klee One", "Kaiti TC", BiauKai, "DFKai-SB", STKaiti, KaiTi, var(--serif)', latin: 'CoLatin, var(--serif)', round: '"Yuanti TC", "Hiragino Maru Gothic ProN", "PingFang TC", var(--sans)' };
export const FONTS = [['serif', '宋體'], ['sans', '黑體'], ['hand', '楷體'], ['round', '圓體'], ['latin', '細明']];

function picture(e, o) {
  const pad = e.f === 'polaroid' ? [e.w * .055, e.w * .055, e.h * .17] : e.f === 'white' ? [12, 12, 12] : e.f === 'stamp' ? [Math.min(24, e.w * .08), Math.min(24, e.w * .08), Math.min(24, e.w * .08)] : [0, 0, 0], w = e.w - pad[1] * 2, hh = e.h - pad[0] - pad[2];
  const r0 = (e.w0 || 1) / (e.h0 || 1), k = e.ck || 1, bw = Math.max(w, hh * r0) * k, bh = bw / r0, cx = e.cx ?? .5, cy = e.cy ?? .5;
  const img = h('img', { key: e.b + (o.big ? '!' : ''), keep: true, style: { width: px(bw), height: px(bh), left: px(-(bw - w) * cx), top: px(-(bh - hh) * cy) } }); source(img, e.b, o);
  return h('span.co-pic', { class: ['f-' + (e.f || 'none')] }, e.f === 'stamp' && S('svg.co-perf', { viewBox: `0 0 ${e.w} ${e.h}`, 'aria-hidden': 'true', 'data-so': '' }, S('path', { d: perf(e.w, e.h), fill: '#FFFEFA' })),
    h('span.co-win', { style: { left: px(pad[1]), top: px(pad[0]), width: px(w), height: px(hh) } }, img), e.cap && e.f === 'polaroid' && h('b.co-cap', { style: { fontSize: px(Math.max(18, Math.min(38, e.w * .1, e.w * .84 / Math.max(1, wideOf(e.cap))))), height: px(pad[2]), lineHeight: px(pad[2]) } }, e.cap), e.no && h('b.co-no', { style: { fontSize: px(e.f === 'stamp' ? Math.min(44, e.w * .13) : 26), right: px(pad[1] + 8), top: px(pad[0] + 4) } }, e.no));
}
/** 把照片放進 <img>：o.wait 收集「載好了」（要存成圖片時）、o.eye 捲到才載、o.big 用原圖 */
export function source(img, id, o) {
  if (o.wait) { o.wait.push((o.big ? photo(id).catch(() => thumb(id)) : thumb(id)).then((u) => new Promise((ok) => { img.onload = img.onerror = ok; img.src = u; img.classList.add('ok'); }), () => {})); return; }
  if (o.eye) { o.eye.put(img, id, false); return; }
  requestAnimationFrame(() => { if (!img.isConnected) return;   // 重畫時沒用到的那一個不用載
  thumb(id).then((u) => { if (!img.src) img.src = u; img.classList.add('ok'); if (o.big) photo(id).then((full) => { img.src = full; }, () => {}); }, () => img.classList.add('lost')); });
}
const wideOf = (t) => [...String(t)].reduce((n, c) => n + (c > '\u2e80' ? 1 : .55), 0);
const strokes = (d) => (typeof d === 'string' && /^[MLQ0-9 .,-]*$/.test(d) ? d : '');
/** 一個元件。外框放位置與角度，內容在裡面 */
export function piece(e, o = {}) {
  const at = { left: px(e.x), top: px(e.y), width: px(e.w), height: e.t === 't' && !e.v ? null : px(e.h), transform: `translate(-50%, ${e.t === 't' && e.top ? '0' : '-50%'}) rotate(${e.r || 0}deg)`, color: e.c };
  if (e.t === 't') { if (e.v) { at.width = 'auto'; at.height = px(e.w); at.maxHeight = null; } return h('div.co-el.co-t', { key: e.k, class: [e.v && 'v'], data: { k: e.k }, style: { ...at, fontFamily: FONT[e.f] || FONT.serif, fontSize: px(e.fs), fontWeight: e.b ? 700 : 400, letterSpacing: px(e.ls || 0), lineHeight: e.lh || 1.6, textAlign: e.a === 'justify' ? 'justify' : e.a || 'left' } }, e.s); }
  if (e.t === 'p') return h('div.co-el.co-p', { key: e.k, data: { k: e.k }, style: at }, picture(e, o));
  if (e.t === 'i') return h('div.co-el.co-i', { key: e.k, data: { k: e.k }, style: at }, S('svg', { viewBox: `0 0 ${e.vw} ${e.vh}`, 'aria-hidden': 'true', 'data-so': '' }, S('path.hit', { d: strokes(e.d), fill: 'none', stroke: 'transparent', 'stroke-width': 70 }), S('path', { d: strokes(e.d), fill: 'none', stroke: 'currentColor', 'stroke-width': e.sw || 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
  return Object.hasOwn(ARTS, e.g || '') ? h('div.co-el.co-d', { key: e.k, class: [e.lock && 'lock'], data: { k: e.k }, style: at }, ARTS[e.g](e)) : null;
}
/** 整頁。data 是拼貼那一列的 data */
export function page(data, o = {}) {
  const [W, H] = SIZES[data.size] || SIZES.a, k = o.k || 1, bg = data.bg || { c: '#FBFAF7' };
  return h('div.co-box', { key: o.key, class: o.class, style: { width: px(W * k), height: px(H * k) } }, h('div.co-page', { class: ['g-' + (bg.k || 'plain'), dark(bg.c) && 'dark'], style: { width: px(W), height: px(H), backgroundColor: bg.c, transform: k === 1 ? null : `scale(${k})` } },
    elsOf(data).map((e) => piece(o.over ? o.over(e) : e, o))));
}
/** 畫成 PNG。照片先全部載好才拍 */
export async function render(data, o = {}) {
  await css(import.meta.url, './collage.css'); const wait = [], el = page(data, { k: 1, big: true, wait }), [W, H] = SIZES[data.size] || SIZES.a, box = h('div.so.co-off', { 'aria-hidden': 'true', style: { width: px(W), height: px(H) } }, el); document.body.append(box);
  try { await Promise.all(wait); return await snap(el, { scale: o.scale || 1, width: W, height: H, type: o.type, quality: o.quality }); } finally { box.remove(); }
}
