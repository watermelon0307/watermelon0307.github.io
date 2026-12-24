// 牆上的每一張：多大、長什麼樣子。位置記的是「中心點」，單位是縮放 100% 時的 px。
//   pin.data { t 種類, x, y, w, h, r 角度, k 鎖住 }，另外
//     photo b 檔案、iw ih 原圖大小、a 主色、p 怎麼貼（nail 圖釘、tape 紙膠帶、none）　note c 哪一色的紙　link u 網址
//     color c 色碼　text s 字多大　line a、b 兩張的 id，s thread 線、arrow 箭頭，c 哪一種線
//   title 是圖說、連結的標題、顏色的名字；body 是便利貼和文字的內容；pos 是疊在第幾層
import { h, svg, icon } from '../../social/kit.mjs';

export const PAPERS = [['米白', '#F5EEDC'], ['鵝黃', '#F6E3A0'], ['粉紅', '#F3D3CF'], ['水藍', '#CBDDEA'], ['嫩綠', '#D1E1C7'], ['淡紫', '#DBD4E8']];
export const THREADS = [['磚紅', '#A8524A'], ['藍', '#55779A'], ['墨', '']];   // 墨色跟著牆上的字走
export const KINDS = { photo: ['照片', 'image'], note: ['便利貼', 'sticky-note'], link: ['連結', 'link'], color: ['色票', 'palette'], text: ['文字', 'type'], line: ['線', 'route'] };
export const START = { photo: 220, note: 156, link: 232, color: 104, text: 260 };
export const LEAST = { photo: 64, note: 84, link: 150, color: 64, text: 60 };

// ---------- 量字：便利貼的字要剛好放滿，標題要先知道會變幾行 ----------
let pen = null, fonts = null; const memo = new Map();
const family = () => (fonts ||= (() => { const s = getComputedStyle(document.querySelector('.so') || document.body); return { sans: s.getPropertyValue('--sans') || 'sans-serif', serif: s.getPropertyValue('--serif') || 'serif' }; })());
/** 這些字在這個寬度裡會變成幾行 */
export function lines(text, weight, px, face, width) {
  const key = weight + face + px + '|' + Math.round(width) + '|' + text, old = memo.get(key); if (old) return old; if (memo.size > 3000) memo.clear();
  pen ||= document.createElement('canvas').getContext('2d'); pen.font = weight + ' ' + px + 'px ' + family()[face]; let n = 0;
  for (const para of String(text).split('\n')) { n++; let x = 0; for (const w of para.match(/[\u0021-\u024f]+\s*|[^\u0021-\u024f]/gu) || []) { const m = pen.measureText(w).width; if (x && x + pen.measureText(w.trimEnd()).width > width) { n++; x = 0; } if (m > width) { n += Math.floor(m / width); x = m % width; } else x += m; } }
  memo.set(key, n); return n;
}
/** 一行寫得完的話要多寬 */
export function natural(text, px, most = 420) { pen ||= document.createElement('canvas').getContext('2d'); pen.font = '700 ' + px + 'px ' + family().serif; return Math.ceil(Math.max(60, Math.min(most, Math.max(...String(text).split('\n').map((x) => pen.measureText(x).width)) + 6))); }
const BIG = [36, 30, 25, 21, 18, 16, 14, 12.5];
/** 放得下的最大字；小一點點就能少斷一行的話，寧可小一點（「站不／起來」這種斷法很醜） */
const fit = (text, w, hh) => { const i = BIG.findIndex((s) => lines(text, 500, s, 'sans', w) * s * 1.45 <= hh); if (i < 0) return 12.5; const n = lines(text, 500, BIG[i], 'sans', w); for (const s of BIG.slice(i + 1, i + 3)) if (s >= 15 && lines(text, 500, s, 'sans', w) < n) return s; return BIG[i]; };

/** 有多大。g 是現在的 {w,h,s}（拖的時候跟存著的不一樣） */
export function size(p, g = p.data) {
  const t = p.data.t, w = Math.max(LEAST[t] || 40, g.w || START[t] || 160);
  if (t === 'photo') { const e = edge(w); return { w, h: Math.round(e + (w - e * 2) * (p.data.ih || 3) / (p.data.iw || 4) + (p.title ? capSize(w) * 1.5 * Math.min(2, lines(p.title, 500, capSize(w), 'sans', w - e * 2 - 4)) + e * 1.5 : e)) }; }
  if (t === 'note') return { w, h: Math.max(64, g.h || w) };
  if (t === 'link') { const n = Math.min(4, lines(p.title || host(p.data.u), 700, 17, 'serif', w - 32)), m = p.body ? Math.min(4, lines(p.body, 400, 13.5, 'sans', w - 32)) : 0; return { w, h: 41 + 14 + n * 25 + (m ? 6 + m * 21 : 0) + 15 }; }
  if (t === 'color') return { w, h: Math.round(w * 1.3) };
  if (t === 'text') { const s = g.s || 32; return { w, h: Math.round(lines(p.body || ' ', 700, s, 'serif', w) * s * 1.4) }; }
  return { w, h: w };
}
const edge = (w) => Math.max(3, Math.min(11, w * .032)), capSize = (w) => Math.max(11, Math.min(17, w * .062));
export const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const seed = (id) => { let n = 0; for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
/** 新貼上去的東西稍微歪一點，像真的用手貼的；同一張每次都一樣 */
export const tilt = (id, t) => (t === 'color' || t === 'text' || t === 'line' ? 0 : ((seed(id) % 41) - 20) / (t === 'note' ? 8 : 12));
const stick = (p) => p.data.p || (seed(p.id) % 3 ? 'nail' : 'tape');
/** 讀屏和清單用的一句話 */
export const say = (p) => { const [n] = KINDS[p.data.t] || ['一張']; const x = p.data.t === 'note' || p.data.t === 'text' ? p.body : p.data.t === 'color' ? (p.title ? p.title + ' ' : '') + p.data.c : p.data.t === 'link' ? p.title || host(p.data.u) : p.title; return n + (x ? '：' + x.replace(/\s+/g, ' ').slice(0, 60) : ''); };

/** 一張的內容。people：[人] → 誰貼了圓點；外框（位置、角度、陰影）由牆來管 */
export function face(p, s, dots = []) {
  const d = p.data, dot = dots.length ? h('span.brd-dots', { key: 'dots', 'aria-hidden': 'true' }, dots.slice(0, 6).map((n, i) => h('i', { key: i, class: 't' + n }))) : null;
  if (d.t === 'photo') { const e = edge(s.w); return [h('span.im', { key: 'im', keep: true, style: { margin: e + 'px ' + e + 'px 0', height: (s.w - e * 2) * (d.ih || 3) / (d.iw || 4) + 'px', background: d.a || undefined } }, h('img', { alt: '' })), p.title ? h('span.cap', { key: 'cap', 'data-no-hans': '', style: { fontSize: capSize(s.w) + 'px', padding: e * .75 + 'px ' + (e + 2) + 'px 0' } }, p.title) : null, stick(p) === 'none' ? null : h('i', { key: 'on', class: 'brd-' + stick(p) }), dot]; }
  if (d.t === 'note') return [h('p', { key: 'p', 'data-no-hans': '', style: { fontSize: fit(p.body || ' ', s.w - 28, s.h - 28) + 'px' } }, p.body), dot];
  if (d.t === 'link') return [h('small', { key: 'h' }, icon('link', { style: { '--i': '13px' } }), h('span.so-clip', host(d.u) || '連結')), h('b', { key: 'b', 'data-no-hans': '' }, p.title || host(d.u)), p.body ? h('span.tx', { key: 't', 'data-no-hans': '' }, p.body) : null, h('i.brd-nail', { key: 'on' }), dot];
  if (d.t === 'color') return [h('span.sw', { key: 'sw', style: { background: d.c } }), h('span.nm', { key: 'nm', style: { fontSize: Math.max(11, s.w * .115) + 'px' } }, p.title && h('b.so-clip', { 'data-no-hans': '' }, p.title), h('small', d.c)), dot];
  if (d.t === 'text') return [h('p', { key: 'p', 'data-no-hans': '', style: { fontSize: (s.s || 32) + 'px' } }, p.body), dot];
  return null;
}
/** 線的兩頭：跟線同一個顏色的大頭針，線繞在上面 */
export const tack = () => [svg('circle.ks', { cx: 1.4, cy: 3.4, r: 5.4 }), svg('circle.kn', { r: 6 }), svg('circle.kh', { cx: -1.7, cy: -1.9, r: 1.9 })];
export const paper = (p) => (p.data.t === 'note' ? { '--pc': (PAPERS[p.data.c] || PAPERS[0])[1] } : {});

// ---------- 線：兩張中間的一條 ----------
const turn = (x, y, r) => { const a = r * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
/** 從 box 中心往 (tx,ty) 走，碰到紙邊的那一點（多留 pad） */
function rim(b, tx, ty, pad) { const [lx, ly] = turn(tx - b.x, ty - b.y, -(b.r || 0)), k = Math.min(lx ? (b.w / 2 + pad) / Math.abs(lx) : 9e9, ly ? (b.h / 2 + pad) / Math.abs(ly) : 9e9, .48), [x, y] = turn(lx * k, ly * k, b.r || 0); return [b.x + x, b.y + y]; }
/** 兩張的位置 → 這條線怎麼畫：{ d, head, mid, ends } */
export function route(kind, a, b, text = '') {
  if (kind === 'arrow') {
    const [x1, y1] = rim(a, b.x, b.y, 10), [x2, y2] = rim(b, a.x, a.y, 12), dx = x2 - x1, dy = y2 - y1, n = Math.hypot(dx, dy) || 1; if (n < Math.max(14, Math.hypot(b.x - a.x, b.y - a.y) * .1)) return null;   // 兩張疊在一起：先不畫，分開就回來
    const bow = Math.min(34, n * .12), cx = (x1 + x2) / 2 - dy / n * bow, cy = (y1 + y2) / 2 + dx / n * bow, ang = Math.atan2(y2 - cy, x2 - cx), L = Math.min(17, n * .3), wing = (t) => 'M' + (x2 + Math.cos(ang + t) * L).toFixed(1) + ' ' + (y2 + Math.sin(ang + t) * L).toFixed(1) + 'L' + x2.toFixed(1) + ' ' + y2.toFixed(1);
    // 字放在線的中間；線太短、放不下的時候移到彎出去的那一側，不蓋住箭頭
    const mx = (x1 + 2 * cx + x2) / 4, my = (y1 + 2 * cy + y2) / 4, ux = dx / n, uy = dy / n, tw = [...text].reduce((s, c) => s + (c > '\u2e7f' ? 14 : 8), 0), out = n < Math.abs(ux) * tw + Math.abs(uy) * 16 + 56 ? 9 + Math.abs(uy) * tw / 2 + Math.abs(ux) * 8 : 0;
    return { d: `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, head: wing(Math.PI - .46) + wing(Math.PI + .5), say: out ? [mx - uy * out, my + ux * out + 5] : [mx, my - 9] };
  }
  const top = (q) => { const [x, y] = turn(0, -q.h / 2 + (q.t === 'photo' || q.t === 'link' ? 9 : 7), q.r || 0); return [q.x + x, q.y + y]; }, [x1, y1] = top(a), [x2, y2] = top(b), n = Math.hypot(x2 - x1, y2 - y1), sag = Math.min(70, n * .17), cx = (x1 + x2) / 2, cy = (y1 + y2) / 2 + sag;
  return { d: `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, say: [cx, (y1 + y2) / 4 + cy / 2 - 9], ends: [[x1, y1], [x2, y2]] };
}
/** 線的顏色 */
export const hue = (p) => (THREADS[p.data.c] || THREADS[0])[1] || 'var(--wall-ink)';
/** 畫一條線：箭頭底下墊一圈牆的顏色，壓過白紙的時候也看得到；兩頭釘圖釘的線有影子 */
export const strand = (p, g, more) => [svg(p.data.s === 'arrow' ? 'path.halo' : 'path.sh', { d: g.d + (g.head || '') }), svg('path.ln', { d: g.d + (g.head || '') }), (g.ends || []).map(([x, y], i) => svg('g', { key: 'k' + i, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, tack())), more, p.title && svg('text', { x: g.say[0], y: g.say[1], 'text-anchor': 'middle' }, p.title)];
/** 轉過角度之後，實際佔的長方形 */
export function hull(b) { const a = (b.r || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = (b.w * c + b.h * s) / 2, hh = (b.w * s + b.h * c) / 2; return { l: b.x - w, r: b.x + w, t: b.y - hh, b: b.y + hh }; }
export const around = (list) => list.reduce((q, b) => { const u = hull(b); return q ? { l: Math.min(q.l, u.l), r: Math.max(q.r, u.r), t: Math.min(q.t, u.t), b: Math.max(q.b, u.b) } : u; }, null);
