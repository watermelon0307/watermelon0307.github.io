// 八套主題。每一套有自己的字體、比例、留白和構圖，不是只換顏色。
//   frame(c)    一般頁：標題放哪裡、內容可以用的範圍、頁尾
//   cover(c)    封面（感謝頁也用，尾巴換成聯絡方式）　section(c) 章節　quote(c) 引言
// c：{ W, H, P 直式, z(px) 依比例縮放, C 顏色, F 字體, s 投影片, n 第幾張, N 共幾張, secs, sec, foot, tail, shot }，尺寸都用 z()。
import { text, fitted, rect, disc, rule, over, mix, readable } from './kit.mjs';

const pageNo = (c, box, o = {}) => (c.showNo ? [text('', String(c.n), box, { font: 'num', size: c.z(16), color: c.C.sub, align: 'right', deco: true, role: 'no', ...o })] : []);
const footText = (c, box, o = {}) => (c.foot ? [text('', c.foot, box, { size: c.z(15), color: c.C.sub, deco: true, role: 'foot', ...o })] : []);
// 沒有標題時內容往上移，把整張讓給內容；提示字放在上緣的留白裡
const head = (c, o) => { const t = fitted(c, 'title', c.s.title, { ph: '加標題', font: 'title', min: 0.6, ...o }); return t.empty ? { ...t, el: { ...t.el, y: Math.max(4, o.y * 0.3), h: c.z(30), size: c.z(20), valign: 'top' }, h: 0 } : t; };
const sub = (c, o) => fitted(c, 'sub', c.s.sub, { ph: '副標題', font: 'body', lh: 1.55, color: c.C.sub, ...o });
const secNo = (c) => String(Math.max(1, c.sec + 1)).padStart(2, '0');
const CN = '一二三四五六七八九十'.split('');

export const LOOKS = [
  // ── 奶油：暖、乾淨。標題左邊貼著一塊主色，封面右側整片主色 ──
  {
    id: 'cream', name: '奶油', image: 'bleed', desc: '暖暖的，什麼場合都可以', colors: { bg: '#fffdf8', ink: '#3b332b', sub: '#75695c', panel: '#fbf4e5', line: '#e9dfcd', accent: '#ffd66b', text: '#9a5a16' },
    fonts: { title: 'noto', body: 'noto', num: 'noto' }, size: 32, lh: 1.5, photo: 'fade', bullet: 'dot', card: 'panel', r: 18, imgR: 18, big: { w: 800 }, compare: 'panel',
    frame(c) {
      const { z, W, H, C } = c, mx = c.P ? z(56) : c.deckW * 0.0625, y = c.P ? z(84) : z(62), t = head(c, { x: mx, y, w: W - mx * 2, h: z(130), size: z(46), weight: 700, lh: 1.28, color: C.ink }), top = t.h ? y + t.h + z(34) : z(64);
      return { els: [...(t.h ? [rect(0, y + z(5), z(16), t.h - z(10), C.accent)] : []), t.el, ...pageNo(c, { x: W - mx - z(80), y: H - z(48), w: z(80), h: z(24) }), ...footText(c, { x: mx, y: H - z(48), w: W * 0.6, h: z(24) })], body: { x: mx, y: top, w: W - mx * 2, h: H - top - z(74) } };
    },
    cover(c) {
      const { z, W, H, P, C } = c, mx = P ? z(56) : W * 0.0625, px = P ? { x: 0, y: 0, w: W, h: H * 0.4 } : { x: W * 0.655, y: 0, w: W * 0.345, h: H }, w = P ? W - mx * 2 : px.x - mx - z(52), y = P ? px.h + z(64) : H * 0.2, h = P ? H * 0.26 : H * 0.42;
      const t = fitted(c, 'title', c.s.title, { x: mx, y, w, h, size: z(76), weight: 800, lh: 1.22, font: 'title', color: C.ink, valign: P ? 'top' : 'bottom', ph: '簡報標題' }), sy = (P ? y + t.h : y + h) + z(24);
      return { els: [rect(px.x, px.y, px.w, px.h, C.accent), ...c.shot(px, { r: 0 }), t.el, sub(c, { x: mx, y: sy, w, h: z(110), size: z(27) }).el, c.tail({ x: mx, y: H - z(P ? 170 : 112), w, h: z(P ? 120 : 62) }, { size: z(20), color: C.sub, valign: 'bottom' })] };
    },
    section(c) {
      const { z, W, H, C } = c, mx = c.P ? z(56) : W * 0.0625, col = C.on, t = fitted(c, 'title', c.s.title, { x: mx, y: H * 0.3, w: W * (c.P ? 0.84 : 0.72), h: H * 0.34, size: z(72), weight: 800, lh: 1.2, font: 'title', color: col, valign: 'middle', ph: '這一章的名字' });
      return { bg: C.accent, els: [text('', secNo(c), { x: mx, y: z(56), w: z(200), h: z(50) }, { deco: true, font: 'num', size: z(34), weight: 700, color: col, role: 'sec' }), t.el, sub(c, { x: mx, y: t.y + t.h + z(20), w: W * (c.P ? 0.84 : 0.62), h: z(110), size: z(27), color: mix(col, C.accent, 0.22) }).el] };
    },
    quote(c) { const { z, W, H, C, P } = c, x = P ? z(56) : W * 0.13; return { els: [rect(x, H * (P ? 0.2 : 0.2), z(12), H * (P ? 0.5 : 0.46), C.accent), ...c.said({ x: x + z(52), y: H * 0.2, w: W - x * 2 - z(10), h: H * (P ? 0.5 : 0.46) }, { size: z(50), weight: 700, lh: 1.5, color: C.ink, valign: 'middle' }, { y: H * (P ? 0.73 : 0.72), size: z(24), color: C.sub })] }; }
  },
  // ── 格線：瑞士風。標題在左欄、內容在右欄，粗黑字、一條粗線 ──
  {
    id: 'grid', name: '格線', image: 'bleed', desc: '黑白分明，標題站左邊', colors: { bg: '#ffffff', ink: '#141414', sub: '#5f5f5f', panel: '#f3f3f1', line: '#141414', accent: '#f0532d', series: ['#141414', '#f0b429', '#4d7ea8', '#8a8a86', '#7aa06a'] },
    fonts: { title: 'noto', body: 'noto', num: 'noto' }, size: 31, lh: 1.5, photo: 'slab', bullet: 'dash', card: 'top', r: 0, imgR: 0, big: { w: 900 }, compare: 'top',
    frame(c) {
      const { z, W, H, C, P } = c, mx = z(60), top = z(60), name = c.secs[c.sec]?.name || c.foot || '', bar = [rule(mx, top, W - mx, top, C.ink, z(3)), ...(name ? [text('', name, { x: mx, y: z(26), w: W * 0.6, h: z(24) }, { size: z(16), weight: 700, color: C.ink, deco: true, role: 'foot' })] : []), ...pageNo(c, { x: W - mx - z(90), y: z(26), w: z(90), h: z(24) }, { weight: 700, color: C.ink })];
      if (P) { const t = head(c, { x: mx, y: top + z(34), w: W - mx * 2, h: z(190), size: z(52), weight: 900, lh: 1.18, color: C.ink }), y = t.h ? top + z(34) + t.h + z(44) : top + z(44); return { els: [...bar, t.el], body: { x: mx, y, w: W - mx * 2, h: H - y - z(64) } }; }
      const cw = W * 0.27, t = head(c, { x: mx, y: top + z(26), w: cw, h: H - top - z(100), size: z(40), weight: 900, lh: 1.24, color: C.ink }), bx = t.h ? mx + cw + W * 0.05 : mx;
      return { els: [...bar, t.el], body: { x: bx, y: top + z(32), w: W - mx - bx, h: H - top - z(32) - z(58) } };
    },
    cover(c) {
      const { z, W, H, P, C } = c, mx = z(60), foot = H - z(P ? 250 : 168), half = c.has('pic'), w = half && !P ? W * 0.52 : W - mx * 2, t = fitted(c, 'title', c.s.title, { x: mx, y: z(76), w, h: (half && P ? H * 0.34 : foot - z(110)), size: z(half ? 84 : 116), weight: 900, lh: 1.1, track: -0.015, font: 'title', color: C.ink, ph: '簡報標題' }), box = P ? { x: 0, y: H * 0.42, w: W, h: foot - H * 0.42 - z(30) } : { x: W * 0.58, y: z(22), w: W * 0.42, h: H - z(22) }, ruleTo = half && !P ? W * 0.58 - z(40) : W - mx;
      return { els: [rect(0, 0, W, z(22), C.accent), ...c.shot(box, { r: 0 }), t.el, rule(mx, foot, ruleTo, foot, C.ink, z(3)), sub(c, { x: mx, y: foot + z(22), w: P ? W - mx * 2 : (ruleTo - mx) * 0.56, h: z(100), size: z(24), color: C.ink, weight: 700, lh: 1.45 }).el, c.tail({ x: P ? mx : mx + (ruleTo - mx) * 0.62, y: foot + z(P ? 120 : 22), w: P ? W - mx * 2 : (ruleTo - mx) * 0.38, h: z(100) }, { size: z(20), color: C.sub, lh: 1.6 })] };
    },
    section(c) {
      const { z, W, H, P, C } = c, box = P ? { x: 0, y: 0, w: W, h: H * 0.4 } : { x: 0, y: 0, w: W * 0.36, h: H }, x = P ? z(60) : W * 0.42, y = P ? H * 0.46 : H * 0.24, w = W - x - z(60), t = fitted(c, 'title', c.s.title, { x, y, w, h: H * 0.38, size: z(70), weight: 900, lh: 1.16, font: 'title', color: C.ink, ph: '這一章的名字' });
      return { els: [rect(box.x, box.y, box.w, box.h, C.accent), text('', secNo(c), { x: z(50), y: box.h - z(P ? 210 : 230), w: box.w - z(60), h: z(200) }, { deco: true, font: 'num', size: z(190), weight: 900, lh: 1, track: -0.04, color: over(C.accent, C), role: 'sec' }), t.el, sub(c, { x, y: y + t.h + z(24), w, h: z(130), size: z(27) }).el] };
    },
    quote(c) { const { z, W, H, C } = c, mx = z(60); return { els: [rule(mx, z(60), W - mx, z(60), C.ink, z(3)), ...c.said({ x: mx, y: z(110), w: W - mx * 2, h: H - z(290) }, { size: z(62), weight: 900, lh: 1.32, track: -0.01, color: C.ink }, { y: H - z(136), size: z(24), color: C.text, weight: 700 }), rule(mx, H - z(160), W - mx, H - z(160), C.ink, z(1.5))] }; }
  },
  // ── 書頁：明體、置中、細線，像一本書的內頁 ──
  {
    id: 'page', name: '書頁', image: 'in', desc: '明體置中，安靜得像一本書', colors: { bg: '#fbf8f1', ink: '#2f2923', sub: '#786c5f', panel: '#f4eee2', line: '#d9cdb9', accent: '#a2463a', series: ['#b98a3e', '#5d7f8c', '#7d8f5c', '#8a6f91', '#c08a6a'] },
    fonts: { title: 'serif', body: 'serif', num: 'serif' }, size: 30, lh: 1.7, photo: 'plate', bullet: 'none', card: 'line', r: 0, imgR: 0, big: { w: 600 }, center: true, compare: 'mid',
    frame(c) {
      const { z, W, H, C, P } = c, bw = P ? W - z(120) : Math.min(W * 0.8, z(1020)), x = (W - bw) / 2, y = P ? z(92) : z(62), t = head(c, { x, y, w: bw, h: z(120), size: z(42), weight: 600, lh: 1.35, track: 0.05, align: 'center', color: C.ink }), top = t.h ? y + t.h + z(56) : z(72);
      return { els: [t.el, ...(t.h ? [rule(W / 2 - z(26), top - z(34), W / 2 + z(26), top - z(34), C.accent, z(2))] : []), ...(c.showNo ? [text('', `· ${c.n} ·`, { x: W / 2 - z(60), y: H - z(54), w: z(120), h: z(26) }, { deco: true, font: 'num', size: z(17), color: C.sub, align: 'center', role: 'no' })] : []), ...footText(c, { x, y: H - z(52), w: bw * 0.36, h: z(24) })], body: { x, y: top, w: bw, h: H - top - z(80) } };
    },
    cover(c) {
      const { z, W, H, C, P } = c, a = z(30), b = z(39), art = c.has('pic'), pw = Math.min(W * 0.5, z(P ? 380 : 330)), ph = pw * 0.62, top = art ? H * 0.12 : 0, y = art ? top + ph + z(30) : H * 0.22, h = art ? H * 0.24 : H * 0.36, t = fitted(c, 'title', c.s.title, { x: W * 0.12, y, w: W * 0.76, h, size: z(art ? 54 : 68), weight: 600, lh: 1.4, track: 0.08, font: 'title', align: 'center', valign: 'middle', color: C.ink, ph: '簡報標題' });
      return { els: [rect(a, a, W - a * 2, H - a * 2, null, { line: C.line, lw: z(1.5) }), rect(b, b, W - b * 2, H - b * 2, null, { line: C.line, lw: z(1) }), ...c.shot({ x: (W - pw) / 2, y: top, w: pw, h: ph }, { r: 0 }), t.el, rule(W / 2 - z(30), y + h + z(20), W / 2 + z(30), y + h + z(20), C.accent, z(2)), sub(c, { x: W * 0.16, y: y + h + z(42), w: W * 0.68, h: z(100), size: z(25), align: 'center', lh: 1.7 }).el, c.tail({ x: W * 0.16, y: H - z(P ? 190 : 126), w: W * 0.68, h: z(P ? 120 : 66) }, { size: z(20), color: C.sub, align: 'center', valign: 'bottom', lh: 1.7 })] };
    },
    section(c) {
      const { z, W, H, C } = c, t = fitted(c, 'title', c.s.title, { x: W * 0.12, y: H * 0.36, w: W * 0.76, h: H * 0.26, size: z(60), weight: 600, lh: 1.4, track: 0.1, font: 'title', align: 'center', valign: 'middle', color: C.ink, ph: '這一章的名字' });
      return { els: [text('', `第${CN[c.sec] || c.sec + 1}章`, { x: W * 0.2, y: H * 0.26, w: W * 0.6, h: z(40) }, { deco: true, font: 'title', size: z(24), color: C.text, align: 'center', track: 0.3, role: 'sec' }), t.el, rule(W / 2 - z(30), H * 0.66, W / 2 + z(30), H * 0.66, C.accent, z(2)), sub(c, { x: W * 0.2, y: H * 0.7, w: W * 0.6, h: z(110), size: z(25), align: 'center', lh: 1.7 }).el] };
    },
    quote(c) { const { z, W, H, C } = c; return { els: c.said({ x: W * 0.14, y: H * 0.2, w: W * 0.72, h: H * 0.46 }, { size: z(46), weight: 600, lh: 1.75, track: 0.04, align: 'center', valign: 'middle', color: C.ink }, { y: H * 0.74, size: z(23), align: 'center', color: C.text }) }; }
  },
  // ── 夜場：深色。標題退成一行小字，內容放大置中，底下一條進度 ──
  {
    id: 'night', name: '夜場', image: 'bleed', desc: '深色，燈光暗的地方好看', colors: { bg: '#16171b', ink: '#f5f2ea', sub: '#a9a69e', panel: '#22242a', line: '#3b3d45', accent: '#ffd66b', series: ['#8fb8d6', '#e59aa1', '#a9c288', '#b8a7d9', '#e9af63'] },
    fonts: { title: 'noto', body: 'noto', num: 'mono' }, size: 35, lh: 1.5, photo: 'fade', bullet: 'bar', card: 'panel', r: 14, imgR: 14, big: { w: 300 }, mid: true, compare: 'panel',
    frame(c) {
      const { z, W, H, C, P } = c, mx = P ? z(56) : z(86), y = P ? z(84) : z(54), t = head(c, { x: mx, y, w: W - mx * 2 - (P ? 0 : z(120)), h: z(90), size: z(27), weight: 500, lh: 1.4, color: C.text }), top = t.h ? y + t.h + z(26) : z(60);
      return { els: [t.el, rect(0, H - z(6), W, z(6), C.panel), rect(0, H - z(6), Math.max(z(6), (W * c.n) / Math.max(1, c.N)), z(6), C.accent), ...pageNo(c, { x: W - mx - z(100), y: P ? H - z(54) : z(60), w: z(100), h: z(24) }), ...footText(c, { x: mx, y: H - z(52), w: W * 0.6, h: z(24) })], body: { x: mx, y: top, w: W - mx * 2, h: H - top - z(70) }, valign: 'middle' };
    },
    cover(c) {
      const { z, W, H, C, P } = c, mx = P ? z(56) : z(86), t = fitted(c, 'title', c.s.title, { x: mx, y: H * 0.2, w: W - mx * 2, h: H * 0.46, size: z(P ? 74 : 92), weight: 300, lh: 1.24, font: 'title', valign: 'middle', color: C.ink, ph: '簡報標題' });
      return { els: [...c.shot({ x: 0, y: 0, w: W, h: H }, { r: 0, dim: 0.62 }), c.tail({ x: mx, y: z(56), w: W - mx * 2, h: z(P ? 130 : 60) }, { font: 'body', size: z(20), color: C.text }), t.el, sub(c, { x: mx, y: H * 0.7, w: W * (P ? 0.84 : 0.66), h: z(110), size: z(28) }).el, rect(mx, H - z(74), z(64), z(6), C.accent)] };
    },
    section(c) {
      const { z, W, H, C, P } = c, mx = P ? z(56) : z(86), t = fitted(c, 'title', c.s.title, { x: mx, y: H * 0.34, w: W - mx * 2, h: H * 0.34, size: z(80), weight: 300, lh: 1.24, font: 'title', color: C.ink, ph: '這一章的名字' });
      return { bg: C.panel, els: [text('', secNo(c), { x: mx, y: H * 0.2, w: z(300), h: z(70) }, { deco: true, font: 'num', size: z(46), color: C.accent, role: 'sec' }), t.el, sub(c, { x: mx, y: H * 0.34 + t.h + z(24), w: W * (P ? 0.84 : 0.66), h: z(120), size: z(28) }).el] };
    },
    quote(c) { const { z, W, H, C, P } = c, mx = P ? z(56) : z(130); return { bg: C.bg, els: [text('', '“', { x: mx - z(8), y: H * 0.1, w: z(120), h: z(120) }, { deco: true, font: 'serif', size: z(150), lh: 1, color: C.accent }), ...c.said({ x: mx, y: H * 0.27, w: W - mx * 2, h: H * 0.42 }, { size: z(54), weight: 300, lh: 1.5, color: C.ink, valign: 'middle' }, { y: H * 0.75, size: z(24), color: C.sub })] }; }
  },
  // ── 色塊：海報感。上緣整條顏色、特粗的字，每一節換一個顏色 ──
  {
    id: 'block', name: '色塊', image: 'under', desc: '大字大色塊，像海報', colors: { bg: '#ffffff', ink: '#26211c', sub: '#6b6259', panel: '#f5f2ec', line: '#ded8ce', accent: '#ffcf4d', text: '#26211c', onDark: '#26211c', series: ['#a3c8de', '#eeaab0', '#b4cb95', '#b8a7d9', '#e9af63'] },
    fonts: { title: 'noto', body: 'noto', num: 'noto' }, size: 32, lh: 1.5, photo: 'slab', bullet: 'square', card: 'fill', r: 0, imgR: 0, big: { w: 900 }, compare: 'fill',
    tint(c) { return c.C.series[(c.sec < 0 ? 0 : c.sec) % c.C.series.length]; },
    frame(c) {
      const { z, W, H, C, P } = c, f = this.tint(c), ink = over(f, C), mx = z(P ? 52 : 66), t = head(c, { x: mx, y: z(P ? 96 : 52), w: W - mx * 2 - z(P ? 0 : 110), h: z(150), size: z(54), weight: 900, lh: 1.16, color: ink }), band = t.h ? z(P ? 96 : 52) + t.h + z(34) : z(26), top = band + z(t.h ? 44 : 40);
      return { cut: band, els: [rect(0, 0, W, band, f), t.el, ...(t.h ? pageNo(c, { x: W - mx - z(100), y: z(P ? 40 : 56), w: z(100), h: z(26) }, { weight: 700, color: ink }) : pageNo(c, { x: W - mx - z(100), y: H - z(48), w: z(100), h: z(26) })), ...footText(c, { x: mx, y: H - z(48), w: W * 0.6, h: z(24) })], body: { x: mx, y: top, w: W - mx * 2, h: H - top - z(c.foot ? 72 : 60) } };
    },
    cover(c) {
      const { z, W, H, C, P } = c, art = c.has('pic'), mx = z(P ? 52 : 66), ink = C.on, d = H * (P ? 0.56 : 0.98), t = fitted(c, 'title', c.s.title, { x: mx, y: H * (P ? 0.38 : 0.26), w: art && !P ? W * 0.5 : W - mx * 2, h: H * (P ? 0.36 : 0.44), size: z(P ? 88 : 108), weight: 900, lh: 1.1, track: -0.01, font: 'title', valign: 'bottom', color: ink, ph: '簡報標題' });
      return { bg: C.accent, els: [...(art ? c.shot(P ? { x: 0, y: 0, w: W, h: H * 0.36 } : { x: W * 0.58, y: 0, w: W * 0.42, h: H }, { r: 0 }) : [disc(W - d * 0.18, d * 0.16, d, C.series[1])]), t.el, sub(c, { x: mx, y: H * (P ? 0.76 : 0.73), w: art && !P ? W * 0.5 : W * 0.8, h: z(80), size: z(28), color: ink, weight: 500 }).el, c.tail({ x: mx, y: H - z(P ? 170 : 92), w: W * (art && !P ? 0.5 : 0.8), h: z(P ? 120 : 50) }, { size: z(20), color: ink, valign: 'bottom' })] };
    },
    section(c) {
      const { z, W, H, C, P } = c, f = this.tint(c), ink = over(f, C), mx = z(P ? 52 : 66), t = fitted(c, 'title', c.s.title, { x: mx, y: H * 0.36, w: W - mx * 2, h: H * 0.42, size: z(100), weight: 900, lh: 1.12, font: 'title', valign: 'bottom', color: ink, ph: '這一章的名字' });
      return { bg: f, els: [text('', String(c.sec + 1), { x: mx, y: z(44), w: z(300), h: z(170) }, { deco: true, font: 'num', size: z(150), weight: 900, lh: 1, color: mix(f, ink, 0.24), role: 'sec' }), t.el, sub(c, { x: mx, y: H * 0.8, w: W * 0.8, h: z(100), size: z(27), color: ink }).el] };
    },
    quote(c) { const { z, W, H, C, P } = c, f = this.tint(c), ink = over(f, C), mx = z(P ? 52 : 96); return { bg: f, els: c.said({ x: mx, y: H * 0.16, w: W - mx * 2, h: H * 0.54 }, { size: z(62), weight: 900, lh: 1.34, color: ink, valign: 'middle' }, { y: H * 0.78, size: z(25), color: ink, weight: 500 }) }; }
  },
  // ── 學報：上緣深色章節列、明體標題、字小一點放得多 ──
  {
    id: 'paper', name: '學報', image: 'in', desc: '課堂、論文、報告，放得下比較多字', colors: { bg: '#ffffff', ink: '#232b34', sub: '#5a6672', panel: '#f1f5f8', line: '#cfd8df', accent: '#2f6486', series: ['#c08a2e', '#5b9aa0', '#a65f56', '#7a8f4f', '#7c6fa6'] },
    fonts: { title: 'serif', body: 'noto', num: 'noto' }, size: 28, lh: 1.5, photo: 'fade', bullet: 'square', card: 'line', r: 4, imgR: 4, big: { w: 700 }, compare: 'head',
    frame(c) {
      const { z, W, H, C, P } = c, mx = z(P ? 52 : 64), bar = z(40), on = over(C.deep, C), many = c.secs.filter((x) => x.name), y = bar + z(P ? 40 : 28);
      const nav = many.length > 1 && many.length < 7 && !P ? many.map((x) => ({ name: x.name, on: x === c.secs[c.sec] })) : null, step = nav ? (W - mx * 2 - z(110)) / nav.length : 0;
      const t = head(c, { x: mx, y, w: W - mx * 2, h: z(104), size: z(38), weight: 700, lh: 1.3, color: readable(C.deep, C.bg, 6) }), top = t.h ? y + t.h + z(36) : bar + z(44);
      return { els: [rect(0, 0, W, bar, C.deep), ...(nav ? nav.map((x, i) => text('', x.name, { x: mx + step * i, y: 0, w: step - z(12), h: bar }, { deco: true, size: z(14.5), weight: x.on ? 700 : 400, valign: 'middle', color: x.on ? on : mix(on, C.deep, 0.42), role: 'nav' })) : [text('', c.foot || c.title, { x: mx, y: 0, w: W * 0.7, h: bar }, { deco: true, size: z(14.5), valign: 'middle', color: on, role: 'foot' })]), ...(c.showNo ? [text('', `${c.n} / ${c.N}`, { x: W - mx - z(100), y: 0, w: z(100), h: bar }, { deco: true, font: 'num', size: z(14.5), valign: 'middle', align: 'right', color: on, role: 'no' })] : []), t.el, ...(t.h ? [rule(mx, top - z(20), W - mx, top - z(20), C.line, z(1.2))] : []), ...(nav && c.foot ? footText(c, { x: mx, y: H - z(40), w: W * 0.7, h: z(22) }) : [])], body: { x: mx, y: top, w: W - mx * 2, h: H - top - z(54) } };
    },
    cover(c) {
      const { z, W, H, C, P } = c, art = c.has('pic'), mx = z(P ? 52 : 90), band = H * (P ? 0.2 : 0.2), y = band + z(P ? 80 : 54), w = art && !P ? W * 0.52 : W - mx * 2, t = fitted(c, 'title', c.s.title, { x: mx, y, w, h: H * 0.32, size: z(58), weight: 700, lh: 1.34, font: 'title', color: C.ink, ph: '報告題目' }), sy = y + t.h + z(20), s = sub(c, { x: mx, y: sy, w, h: z(92), size: z(26) });
      return { els: [rect(0, 0, W, band, C.deep), ...c.shot(P ? { x: mx, y: H * 0.62, w: W - mx * 2, h: H * 0.2 } : { x: W * 0.64, y: band + z(56), w: W * 0.36 - mx, h: H - band - z(112) }, { r: 0 }), t.el, s.el, rule(mx, H - z(P ? 200 : 156), mx + w, H - z(P ? 200 : 156), C.line, z(1.2)), c.tail({ x: mx, y: H - z(P ? 180 : 136), w, h: z(P ? 130 : 90) }, { size: z(20), color: C.sub, lh: 1.65, ph: '姓名、系所、日期' })] };
    },
    // 章節頁就是目錄：現在這一章亮起來，其他淡掉
    section(c) {
      const { z, W, H, C, P } = c, list = c.secs.filter((x) => x.name), mine = c.secs[c.sec], mx = z(P ? 52 : 90), many = list.length > 1 && list.length < 8, lh = Math.min(z(74), (H * 0.62) / Math.max(1, list.length)), y0 = H / 2 - (lh * list.length) / 2 + z(20);
      if (!many) { const t = fitted(c, 'title', c.s.title, { x: mx, y: H * 0.34, w: W - mx * 2, h: H * 0.3, size: z(60), weight: 700, lh: 1.3, font: 'title', color: C.ink, ph: '這一章的名字' }); return { els: [rect(0, 0, z(26), H, C.deep), t.el, sub(c, { x: mx, y: H * 0.34 + t.h + z(20), w: W * 0.7, h: z(110), size: z(26) }).el] }; }
      return { els: [rect(0, 0, z(26), H, C.deep), ...list.flatMap((x, i) => { const on = x === mine, y = y0 + lh * i, col = on ? C.ink : mix(C.sub, C.bg, 0.5), num = text('', String(i + 1), { x: mx, y, w: z(60), h: lh }, { deco: true, font: 'num', size: z(on ? 34 : 24), weight: 700, color: on ? C.text : col, valign: 'middle' }); return [num, on ? fitted(c, 'title', c.s.title, { x: mx + z(64), y, w: W - mx * 2 - z(64), h: lh, size: z(40), weight: 700, lh: 1.25, font: 'title', valign: 'middle', color: col, ph: '這一章的名字' }).el : text('', x.name, { x: mx + z(64), y, w: W - mx * 2 - z(64), h: lh }, { deco: true, size: z(25), color: col, valign: 'middle', font: 'title' })]; }), ...(c.s.sub ? [sub(c, { x: mx, y: H - z(100), w: W - mx * 2, h: z(64), size: z(22) }).el] : [])] };
    },
    quote(c) { const { z, W, H, C, P } = c, mx = z(P ? 52 : 150); return { els: [rect(0, 0, W, z(40), C.deep), rule(mx, H * 0.24, W - mx, H * 0.24, C.line, z(1.5)), ...c.said({ x: mx, y: H * 0.27, w: W - mx * 2, h: H * 0.4 }, { size: z(42), weight: 700, lh: 1.65, font: 'title', color: C.ink, valign: 'middle' }, { y: H * 0.74, size: z(22), color: C.sub, align: 'right' }), rule(mx, H * 0.7, W - mx, H * 0.7, C.line, z(1.5))] }; }
  },
  // ── 圓圓：粉圓體，淡色底上一張大白卡，標題置中 ──
  {
    id: 'round', name: '圓圓', image: 'in', desc: '圓圓的字，教學和親子都合適', colors: { bg: '#e9f1f5', ink: '#3f4a52', sub: '#6c7881', panel: '#f2f7f9', line: '#d4e1e8', accent: '#8fbfd9', series: ['#ffcf6b', '#f0a8ae', '#a9c98d', '#b6a5da', '#efb07a'] },
    fonts: { title: 'round', body: 'round', num: 'round' }, size: 32, lh: 1.55, photo: 'card', bullet: 'pill', card: 'tint', r: 26, imgR: 26, one: true, big: { w: 400, center: true }, compare: 'tint', inner: '#ffffff',
    frame(c) {
      const { z, W, H, C, P } = c, m = z(P ? 28 : 34), pad = z(P ? 48 : 74), t = head(c, { x: m + pad, y: m + z(P ? 56 : 38), w: W - (m + pad) * 2, h: z(120), size: z(44), weight: 400, lh: 1.35, align: 'center', color: C.ink }), top = t.h ? m + z(P ? 56 : 38) + t.h + z(28) : m + z(50), d = z(46);
      return { els: [rect(m, m, W - m * 2, H - m * 2, C.white, { r: z(36) }), t.el, ...(c.showNo ? [disc(W - m - z(14), H - m - z(14), d, C.accent), text('', String(c.n), { x: W - m - z(14) - d / 2, y: H - m - z(14) - d / 2, w: d, h: d }, { deco: true, font: 'num', size: z(18), align: 'center', valign: 'middle', color: C.on, role: 'no' })] : []), ...footText(c, { x: m + pad, y: H - m - z(44), w: W * 0.6, h: z(24) })], body: { x: m + pad, y: top, w: W - (m + pad) * 2, h: H - top - m - z(54) } };
    },
    cover(c) {
      const { z, W, H, C, P } = c, art = c.has('pic'), cw = W * (P ? 0.86 : art ? 0.86 : 0.76), ch = H * (P ? 0.62 : 0.66), x = (W - cw) / 2, y = (H - ch) / 2 - z(P ? 40 : 24), pad = z(36), pw = P ? cw - pad * 2 : ch - pad * 2, half = art ? (P ? { x: x + pad, y: y + pad, w: pw, h: ch * 0.42 } : { x: x + pad, y: y + pad, w: pw, h: pw }) : null;
      const bx = art && !P ? half.x + pw + z(44) : x + z(60), by = art && P ? half.y + half.h + z(24) : y, bw = art && !P ? x + cw - bx - z(44) : cw - z(120), bh = art && P ? y + ch - by - z(110) : ch * 0.72, al = art && !P ? 'left' : 'center', t = fitted(c, 'title', c.s.title, { x: bx, y: by, w: bw, h: bh, size: z(art ? 54 : 66), weight: 400, lh: 1.32, font: 'title', align: al, valign: 'middle', color: C.ink, ph: '簡報標題' });
      return { bg: C.accent, els: [rect(x, y, cw, ch, '#ffffff', { r: z(44) }), ...(half ? c.shot(half, { r: z(28) }) : []), t.el, sub(c, { x: bx, y: t.y + t.h + z(16), w: bw, h: z(92), size: z(25), align: al }).el, c.tail({ x: W * 0.12, y: y + ch + z(P ? 40 : 24), w: W * 0.76, h: H - y - ch - z(P ? 70 : 44) }, { size: z(21), color: C.on, align: 'center' })] };
    },
    section(c) {
      const { z, W, H, C } = c, f = C.series[Math.max(0, c.sec) % C.series.length], ink = over(f, C), d = z(92), t = fitted(c, 'title', c.s.title, { x: W * 0.1, y: H * 0.38, w: W * 0.8, h: H * 0.28, size: z(66), weight: 400, lh: 1.3, font: 'title', align: 'center', valign: 'middle', color: ink, ph: '這一章的名字' });
      return { bg: f, els: [disc(W / 2, H * 0.26, d, '#ffffff'), text('', String(c.sec + 1), { x: W / 2 - d / 2, y: H * 0.26 - d / 2, w: d, h: d }, { deco: true, font: 'num', size: z(42), align: 'center', valign: 'middle', color: C.ink, role: 'sec' }), t.el, sub(c, { x: W * 0.16, y: t.y + t.h + z(20), w: W * 0.68, h: z(100), size: z(26), align: 'center', color: ink }).el] };
    },
    quote(c) { const { z, W, H, C, P } = c, m = z(P ? 40 : 80); return { bg: C.accent, els: [rect(m, m, W - m * 2, H - m * 2, '#ffffff', { r: z(44) }), ...c.said({ x: m + z(P ? 44 : 90), y: m + z(50), w: W - (m + z(P ? 44 : 90)) * 2, h: H - m * 2 - z(170) }, { size: z(46), lh: 1.6, align: 'center', valign: 'middle', color: C.ink }, { y: H - m - z(92), size: z(24), align: 'center', color: C.sub })] }; }
  },
  // ── 手帳：方格紙、手寫字，標題像用螢光筆畫過 ──
  {
    id: 'memo', name: '手帳', image: 'in', desc: '方格紙和手寫字，旅行、自我介紹', colors: { bg: '#fefdf9', ink: '#33424f', sub: '#66737e', panel: '#f6f3e9', line: '#dcd8ca', accent: '#ffd97a', text: '#2f6486', series: ['#8fb3cc', '#e79c9c', '#a7bf86', '#b39fcf', '#dfa566'] },
    fonts: { title: 'hand', body: 'hand', num: 'hand' }, size: 35, lh: 1.5, photo: 'plate', bullet: 'dash', card: 'none', r: 0, imgR: 0, one: true, big: { w: 400 }, prints: true, compare: 'mid',
    paper(c) { return { gap: c.z(40), color: mix(c.C.bg, c.C.line, 0.55) }; },
    under(c, t) { return t.h ? [rect(t.el.align === 'center' ? (t.el.x + (t.el.w - t.last) / 2) - c.z(8) : t.el.x - c.z(8), t.y + t.h - t.size * 0.68, Math.min(t.last, t.el.w) + c.z(20), t.size * 0.42, c.C.dark ? mix(c.C.bg, c.C.accent, 0.4) : c.C.accent, { op: 0.85 })] : []; },
    frame(c) {
      const { z, W, H, C, P } = c, mx = z(P ? 54 : 80), y = z(P ? 84 : 48), t = head(c, { x: mx, y, w: W - mx * 2, h: z(140), size: z(52), weight: 400, lh: 1.3, color: C.ink }), top = t.h ? y + t.h + z(28) : z(60);
      return { grid: this.paper(c), els: [...this.under(c, t), t.el, ...pageNo(c, { x: W - mx - z(80), y: H - z(56), w: z(80), h: z(30) }, { size: z(22) }), ...footText(c, { x: mx, y: H - z(54), w: W * 0.6, h: z(28) }, { size: z(19) })], body: { x: mx, y: top, w: W - mx * 2, h: H - top - z(70) } };
    },
    cover(c) {
      const { z, W, H, C, P } = c, art = c.has('pic'), mx = z(P ? 54 : 88), w = art && !P ? W * 0.44 : W - mx * 2, t = fitted(c, 'title', c.s.title, { x: mx, y: H * (P ? (art ? 0.5 : 0.28) : 0.24), w, h: H * (P ? 0.2 : 0.38), size: z(84), weight: 400, lh: 1.26, font: 'title', valign: P ? 'top' : 'bottom', color: C.ink, ph: '簡報標題' }), y = t.y + t.h;
      return { grid: this.paper(c), els: [...(t.empty ? [] : this.under(c, t)), ...c.shot(P ? { x: mx, y: z(90), w: W - mx * 2, h: H * 0.38 } : { x: W * 0.56, y: H * 0.16, w: W * 0.36, h: H * 0.64 }, { r: 0, border: true, rot: 1.6 }), t.el, sub(c, { x: mx, y: y + z(26), w, h: z(110), size: z(30) }).el, c.tail({ x: mx, y: H - z(P ? 180 : 110), w, h: z(P ? 120 : 62) }, { size: z(24), color: C.sub, valign: 'bottom' })] };
    },
    section(c) {
      const { z, W, H, C, P } = c, mx = z(P ? 54 : 88), t = fitted(c, 'title', c.s.title, { x: mx, y: H * 0.3, w: W - mx * 2, h: H * 0.34, size: z(86), weight: 400, lh: 1.26, font: 'title', valign: 'middle', color: C.ink, ph: '這一章的名字' });
      return { grid: this.paper(c), els: [text('', `${c.sec + 1}`, { x: mx, y: H * 0.14, w: z(200), h: z(80) }, { deco: true, font: 'num', size: z(58), color: C.text, role: 'sec' }), ...(t.empty ? [] : this.under(c, t)), t.el, sub(c, { x: mx, y: t.y + t.h + z(26), w: W * 0.7, h: z(110), size: z(30) }).el] };
    },
    quote(c) { const { z, W, H, C, P } = c, mx = z(P ? 54 : 130); return { grid: this.paper(c), els: c.said({ x: mx, y: H * 0.18, w: W - mx * 2, h: H * 0.5 }, { size: z(60), lh: 1.6, color: C.ink, valign: 'middle' }, { y: H * 0.74, size: z(29), color: C.sub }) }; }
  }
];
export const lookOf = (id) => LOOKS.find((t) => t.id === id) || LOOKS[0];
export const ACCENTS = [['#ffd66b', '起司黃'], ['#f0532d', '橘紅'], ['#e07f8a', '草莓'], ['#9a88c9', '芋泥'], ['#84a865', '抹茶'], ['#5e9dbf', '海鹽'], ['#2f6486', '深海'], ['#7a5f4c', '可可'], ['#2b2b2b', '墨黑']];
export const FACES = [{ v: 'noto', label: '思源黑體' }, { v: 'serif', label: '明體' }, { v: 'round', label: '粉圓' }, { v: 'hand', label: '芫荽手寫' }, { v: 'system', label: '系統字' }];
