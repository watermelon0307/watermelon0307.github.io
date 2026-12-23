// 各種版型怎麼把內容排進主題給的範圍（body）。每個函式回傳一串東西，位置都是絕對的。
import { text, fitted, rect, disc, rule, over, mix, each } from './kit.mjs';
import { fit, plain, textWidth, wrap, lineCount } from './measure.mjs';
import { groups } from './model.mjs';

// ── 重點清單 ──
const LEVEL = [{ k: 1, gap: 0.62 }, { k: 0.86, gap: 0.24 }, { k: 0.78, gap: 0.16 }];
/** 重點 → 一段一段。numbered 的自己往下數；只有一段長文字時不放項目符號 */
export function parasOf(c, items, { bullet = c.T.bullet, dense = 1 } = {}) {
  const lone = items.length === 1 && !items[0].n, no = [0, 0, 0];
  return items.map((x) => {
    const lv = Math.min(2, x.lv || 0), L = LEVEL[lv]; if (x.n) { no[lv]++; for (let i = lv + 1; i < 3; i++) no[i] = 0; } else for (let i = lv; i < 3; i++) no[i] = 0;
    const mark = lone ? null : x.n ? 'num' : lv ? (lv === 1 ? 'mini' : 'thin') : bullet === 'none' ? null : bullet, step = bullet === 'none' ? 0.9 : 1.15;
    return { id: x.id, t: x.t || '', lv, k: L.k, gap: L.gap * dense, in: lone ? 0 : bullet === 'none' ? lv * step + (x.n && !lv ? 1.2 : 0) : (lv + 1) * step, mark, label: x.n ? `${no[lv]}.` : undefined };
  });
}
/** 內容不多時把段落之間拉開，字級不變，整份才會一致 */
function loosen(c, lists, box, size) {
  const need = lists.map((x) => { const p = parasOf(c, x), h = fit(p, { w: box.w, h: 1e6, size, font: c.F.body, line: c.T.lh }).h, gaps = p.reduce((n, q, i) => n + (i ? q.gap * size : 0), 0); return gaps ? 1 + (box.h * 0.64 - h) / gaps : 9; });
  return Math.max(1, Math.min(2, ...need));
}
/** 一塊重點。空的時候是提示 */
export function list(c, path, items, box, { size = c.size, ph = '寫重點，一行一個', dense, ...o } = {}) {
  const real = items.filter((x) => plain(x.t).trim());
  if (!real.length) return { el: text(path, '', { ...box, h: size * 1.6 }, { size, ghost: true, ph, color: c.C.sub, lh: c.T.lh, list: true }), h: size * 1.6, empty: true };
  const paras = parasOf(c, real, { dense: dense || loosen(c, [real], box, size) }), use = fit(paras, { w: box.w, h: box.h, size, font: c.F.body, line: c.T.lh });
  return { el: text(path, paras, box, { size: use.size, lh: c.T.lh, color: c.C.ink, list: true, over: use.over, fill: use.fill, shrink: use.r, ...o }), h: Math.min(box.h, use.h), over: use.over };
}
const cell = (c, path, t, box, o) => fitted(c, path, t, { ...box, color: c.C.ink, lh: 1.5, ...o });

// ── 標題＋重點 ──
export function bullets(c, f) { const b = f.body, got = list(c, 'items', c.s.items, b, { valign: f.valign || 'top' }); return [got.el]; }

// ── 兩欄與比較 ──
function columns(c, b, gap) { return c.P ? [0, 1].map((i) => ({ x: b.x, y: b.y + i * ((b.h + gap) / 2), w: b.w, h: (b.h - gap) / 2 })) : [0, 1].map((i) => ({ x: b.x + i * ((b.w + gap) / 2), y: b.y, w: (b.w - gap) / 2, h: b.h })); }
const colItems = (c, i) => c.s.items.filter((x) => (x.c || 0) === i);
const written = (items) => items.filter((x) => plain(x.t).trim());
export function two(c, f) {
  const { z, C, T } = c, named = c.s.heads.some((h) => h?.trim()), boxes = columns(c, f.body, z(c.P ? 40 : 56)), hs = c.size * 1.04, cols = [0, 1].map((i) => colItems(c, i)), skip = named ? hs * 1.4 + z(16) : 0, dense = loosen(c, cols.map(written).filter((x) => x.length), { w: boxes[0].w, h: boxes[0].h - skip }, c.size);
  return [...(T.compare === 'mid' && !c.P ? [rule(f.body.x + f.body.w / 2, f.body.y + z(4), f.body.x + f.body.w / 2, f.body.y + f.body.h * 0.86, C.line, z(1.2))] : []), ...boxes.flatMap((b, i) => {
    const h = named ? cell(c, 'head:' + i, c.s.heads[i], { x: b.x, y: b.y, w: b.w, h: hs * 1.4 }, { size: hs, weight: T.one ? 400 : 700, ph: i ? '右邊的標題' : '左邊的標題', color: C.text }) : null;
    return [...(h ? [h.el] : []), list(c, 'items:' + i, cols[i], { x: b.x, y: b.y + skip, w: b.w, h: b.h - skip }, { dense, ph: i ? '右邊的重點' : '左邊的重點' }).el];
  })];
}
export function compare(c, f) {
  const { z, C, T } = c, mode = T.compare, gap = mode === 'mid' ? z(72) : z(26), boxes = columns(c, f.body, gap), hs = c.size * 1.1, size = c.size * 0.94, pad = { panel: z(34), tint: z(34), fill: z(34), head: z(26), top: 0, mid: 0 }[mode], out = [], cols = [0, 1].map((i) => colItems(c, i)), headH = hs * 1.4 + (mode === 'head' ? z(18) : 0), before = (mode === 'top' ? z(22) : mode === 'mid' || mode === 'head' ? 0 : pad * 0.8) + headH + z(mode === 'head' ? 22 : 18), after = Math.max(z(8), pad * 0.8), inner = { w: boxes[0].w - pad * 2, h: boxes[0].h - before - after }, dense = loosen(c, cols.map(written).filter((x) => x.length), inner, size);
  // 兩格一樣高，高度跟著內容，不留一大塊空的
  const tall = Math.max(...cols.map((x) => (written(x).length ? fit(parasOf(c, written(x), { dense }), { ...inner, size, font: c.F.body, line: T.lh }).h : size * 1.6))), H = Math.min(boxes[0].h, Math.max(before + tall + after, c.P ? 0 : boxes[0].h * 0.62));
  if (mode === 'mid') out.push(c.P ? rule(f.body.x, f.body.y + f.body.h / 2, f.body.x + f.body.w, f.body.y + f.body.h / 2, C.line, z(1.4)) : rule(f.body.x + f.body.w / 2, f.body.y, f.body.x + f.body.w / 2, f.body.y + Math.max(H, f.body.h * 0.8), C.line, z(1.4)));
  each(out, boxes, (b, i) => {
    const fill = mode === 'panel' ? (i ? C.soft : C.panel) : mode === 'tint' ? mix(C.white, C.series[i ? 1 : 0], 0.3) : mode === 'fill' ? C.series[(Math.max(0, c.sec) + 1 + i) % C.series.length] : null, ink = mode === 'fill' ? over(fill, C) : C.ink;
    if (fill) out.push(rect(b.x, b.y, b.w, H, fill, { r: T.r }));
    if (mode === 'head') out.push(rect(b.x, b.y, b.w, H, null, { line: C.line, lw: z(1.4) }), rect(b.x, b.y, b.w, headH, i ? C.deep : mix(C.deep, C.bg, 0.25), {}));
    if (mode === 'top') out.push(rule(b.x, b.y, b.x + b.w, b.y, i ? C.accent : C.ink, z(5)));
    const h = cell(c, 'head:' + i, c.s.heads[i], { x: b.x + pad, y: b.y + before - headH - z(mode === 'head' ? 22 : 18), w: b.w - pad * 2, h: headH }, { size: mode === 'head' ? hs * 0.9 : hs, weight: T.one ? 400 : 700, font: mode === 'mid' ? 'title' : 'body', valign: 'middle', color: mode === 'head' ? '#ffffff' : ink, ph: i ? '之後、B、優點…' : '之前、A、缺點…' });
    out.push(h.el, list(c, 'items:' + i, cols[i], { x: b.x + pad, y: b.y + before, w: b.w - pad * 2, h: b.h - before - after }, { dense, color: ink, size, ...(mode === 'fill' ? { markColor: ink } : {}), ph: i ? '右邊的重點' : '左邊的重點' }).el);
  });
  return out;
}

// ── 圖 ──
const shift = (e, dx) => (e.k === 'line' ? { ...e, x1: e.x1 + dx, x2: e.x2 + dx } : { ...e, x: e.x + dx });
/** 圖＋文。有的主題讓圖貼齊一整邊，有的放在版面裡。回傳 { els, bg, grid }，因為標題的寬度也跟著變 */
export function image(c) {
  const { z, W, H, T } = c, p = c.s.pics[0], left = c.s.side === 'left', words = c.s.items, cap = (b, dark) => (p?.cap ? [text('cap:' + p.id, p.cap, b, { size: c.size * 0.6, color: dark ? '#ffffff' : c.C.sub, lh: 1.45, align: T.center || T.prints ? 'center' : 'left' })] : []);
  const strip = (x, y, w, h) => (p?.cap ? [rect(x, y + h - z(54), w, z(54), '#14120f', { op: 0.55 }), ...cap({ x: x + z(18), y: y + h - z(43), w: w - z(36), h: z(34) }, true)] : []);
  if (T.image === 'bleed' && !c.P) {
    const pw = W * 0.42, f = T.frame({ ...c, W: W - pw, P: T.id === 'grid' }), dx = left ? pw : 0, x = left ? 0 : W - pw, body = { ...f.body, x: f.body.x + dx };
    return { ...f, els: [...f.els.map((e) => shift(e, dx)), c.image(p, 0, { x, y: 0, w: pw, h: H }, { r: 0 }), ...strip(x, 0, pw, H), list(c, 'items', words, body, { valign: f.valign || 'top' }).el] };
  }
  const f = T.frame(c), b = f.body;
  if (T.image === 'under' && !c.P) { const x = left ? 0 : W * 0.55, w = W * 0.45, y = f.cut || 0; return { ...f, els: [...f.els, c.image(p, 0, { x, y, w, h: H - y }, { r: 0 }), ...strip(x, y, w, H - y), list(c, 'items', words, left ? { ...b, x: w + z(52), w: W - w - z(52) - b.x } : { ...b, w: x - b.x - z(52) }).el] }; }
  const ch = p?.cap ? z(44) : 0, gap = z(46), box = c.P ? { x: b.x, y: b.y, w: b.w, h: b.h * 0.46 - ch } : { x: left ? b.x : b.x + b.w * 0.52 + gap / 2, y: b.y, w: b.w * 0.48 - gap / 2, h: Math.min(b.h - ch, p?.ar > 0.8 ? (b.w * 0.48 - gap / 2) / p.ar : 1e6) }, tb = c.P ? { ...b, y: b.y + b.h * 0.46 + gap * 0.8, h: b.h * 0.54 - gap * 0.8 } : { ...b, x: left ? b.x + b.w * 0.48 + gap / 2 : b.x, w: b.w * 0.52 - gap / 2 };
  return { ...f, els: [...f.els, c.image(p, 0, box, { r: z(T.imgR), border: T.prints, rot: T.prints ? (left ? -1.2 : 1.2) : 0 }), ...cap({ x: box.x, y: box.y + box.h + z(12), w: box.w, h: ch }), list(c, 'items', words, tb, { valign: c.P ? 'top' : f.valign || (T.prints ? 'middle' : 'top') }).el] };
}
/** 幾張圖排成幾列：每一列等高、寬度照原本的比例分，盡量不裁切。試過幾種分法，挑圖最大的 */
function rowsOf(pics, W, H, gap, ch) {
  const ar = (p) => Math.min(2.2, Math.max(0.5, p?.ar || 1.33)); let best = null;
  for (let n = 1; n <= pics.length; n++) {
    const per = Math.ceil(pics.length / n), rows = []; for (let i = 0; i < pics.length; i += per) rows.push(pics.slice(i, i + per)); if (rows.length !== n) continue;
    const hs = rows.map((r) => (W - gap * (r.length - 1)) / r.reduce((a, p) => a + ar(p), 0)), k = Math.min(1, (H - gap * (n - 1) - ch * n) / hs.reduce((a, x) => a + x, 0)), area = rows.reduce((a, r, i) => a + r.reduce((q, p) => q + ar(p) * (hs[i] * k) ** 2, 0), 0);
    if (k > 0 && (!best || area > best.area * 1.05)) best = { area, rows, hs: hs.map((h) => h * k), ar };
  }
  return best;
}
export function gallery(c, f) {
  const { z, T } = c, pics = c.s.pics.length ? c.s.pics.slice(0, 6) : [null, null, null].map((_, i) => ({ id: 'new' + i })), b = f.body, gap = z(T.prints ? 34 : 18), caps = pics.some((p) => p.cap), cs = c.size * 0.62, ch = caps ? cs * 1.9 : 0, { rows, hs, ar } = rowsOf(pics, b.w, b.h, gap, ch), total = hs.reduce((a, h) => a + h + ch, 0) + gap * (rows.length - 1), out = []; let y = b.y + (b.h - total) * (T.mid ? 0.5 : 0.3), k = 0;
  rows.forEach((row, r) => {
    const h = hs[r], wide = row.reduce((a, p) => a + ar(p) * h, 0) + gap * (row.length - 1); let x = b.x + (b.w - wide) / 2;
    for (const p of row) {
      const w = ar(p) * h, i = k++, x0 = x, y0 = y; x += w + gap;
      each(out, [p], () => out.push(c.image(p, i, { x: x0, y: y0, w, h }, { r: z(T.imgR), border: T.prints, rot: T.prints ? [-1.2, 0.9, -0.6][i % 3] : 0 }), ...(caps && p.src ? [cell(c, 'cap:' + p.id, p.cap, { x: x0, y: y0 + h + cs * 0.4, w, h: ch }, { size: cs, color: c.C.sub, align: T.center || T.prints ? 'center' : 'left', ph: '圖說', min: 0.7 }).el] : [])));
      out.forEach((e) => { if (e.g === 0 && !e.gx) { e.g = i; e.gx = 1; } });
    }
    y += h + ch + gap;
  });
  return out;
}
const DARK = '#14120f';
export function photo(c) {
  const { z, W, H, P, C, T } = c, p = c.s.pics[0], bold = T.one ? 400 : 700, said = !!(plain(c.s.title) || plain(c.s.sub));
  // 圖版：像書裡的一頁，圖放在中間、字在下面
  if (T.photo === 'plate') {
    const mx = z(P ? 52 : 110), top = z(P ? 90 : 52), foot = z(P ? 260 : 150), box = { x: mx, y: top, w: W - mx * 2, h: H - top - foot }, y = top + box.h + z(26);
    return { grid: T.paper?.(c), els: [c.image(p, 0, box, { r: 0, border: T.prints }), fitted(c, 'title', c.s.title, { x: mx, y, w: box.w, h: z(P ? 120 : 58), size: z(38), weight: T.one ? 400 : 600, lh: 1.35, font: 'title', align: 'center', color: C.ink, ph: '一句話' }).el, fitted(c, 'sub', c.s.sub, { x: mx, y: y + z(P ? 124 : 60), w: box.w, h: z(P ? 90 : 40), size: z(23), align: 'center', color: C.sub, ph: '說明', min: 0.7 }).el] };
  }
  const slab = T.photo === 'slab', card = T.photo === 'card', mx = z(P ? 52 : 72), pad = z(slab ? 40 : 38), inner = W * (P ? 0.86 : 0.7), fill = slab ? C.accent : '#ffffff', ink = slab ? C.on : card ? '#3a332c' : '#ffffff', lh = 1.25;
  if ((slab || card) && p?.src) {
    const t = fitted(c, 'title', c.s.title, { x: 0, y: 0, w: inner - pad * 2, h: H * 0.34, size: z(slab ? 56 : 48), weight: slab ? 900 : 400, lh, font: 'title', color: ink, ph: '一句話' }), s = fitted(c, 'sub', c.s.sub, { x: 0, y: 0, w: inner - pad * 2, h: z(90), size: z(25), color: ink, lh: 1.45, ph: '說明', min: 0.7 }), th = t.empty ? 0 : t.h, sh = s.empty ? 0 : s.h, w = Math.max(t.empty ? 0 : t.w, s.empty ? 0 : s.w) + pad * 2 + z(8), h = th + sh + pad * 1.7 + (th && sh ? z(10) : 0), x = slab ? 0 : z(P ? 40 : 48), y = H - h - z(slab ? (P ? 120 : 64) : 48), tx = x + (slab ? mx : pad);
    return { bg: DARK, els: [c.image(p, 0, { x: 0, y: 0, w: W, h: H }, { r: 0 }), ...(said ? [rect(x, y, w + (slab ? mx - pad : 0), h, fill, { r: slab ? 0 : z(28) })] : []), { ...t.el, x: tx, y: said ? y + pad * 0.85 : H - z(190), w: w - pad * 2, h: th || t.el.h, ...(t.empty ? { color: '#ffffff' } : {}) }, { ...s.el, x: tx, y: said ? y + pad * 0.85 + th + z(10) : H - z(110), w: w - pad * 2, h: sh || s.el.h, ...(said ? {} : { color: '#ffffff' }) }] };
  }
  const t = fitted(c, 'title', c.s.title, { x: mx, y: H * 0.42, w: W * (P ? 0.86 : 0.74), h: H * 0.58 - z(c.s.sub ? 130 : 70), size: z(64), weight: T.big.w < 400 ? 400 : bold, lh, font: 'title', valign: 'bottom', color: '#ffffff', ph: '一句話' }), s = fitted(c, 'sub', c.s.sub, { x: mx, y: H - z(120), w: W * 0.8, h: z(72), size: z(26), color: '#ffffff', lh: 1.45, ph: '說明', min: 0.7 });
  return { bg: p?.src ? DARK : C.panel, els: [c.image(p, 0, { x: 0, y: 0, w: W, h: H }, { r: 0 }), ...(said && p?.src ? [{ ...rect(0, H * 0.38, W, H * 0.62, DARK), grad: [[0, 0], [0.55, 0.5], [1, 0.8]] }] : []), ...[t.el, s.el].map((e) => (p?.src ? e : { ...e, color: C.ink }))] };
}

// ── 大數字 ──
export function big(c, f) {
  const { z, C, T } = c, src = c.s.items.length ? c.s.items.slice(0, 3) : [{ id: 'i_first' }], n = src.length, b = f.body, al = T.center || T.big.center ? 'center' : 'left', numFont = c.F.num === 'mono' ? 'title' : 'num', gap = z(44), out = [];
  const cw = c.P || n === 1 ? b.w : (b.w - gap * (n - 1)) / n, rowH = c.P ? (b.h - gap * (n - 1)) / n : b.h, ns = z(n === 1 ? 210 : n === 2 ? 132 : 104), size = Math.min(...src.map((x) => { const t = plain(x.t) || '100%'; return Math.min(ns, ((cw * 0.98) / Math.max(0.1, textWidth(t, 1, { font: c.F.title, weight: T.big.w }))) ); }));
  each(out, src, (x, i) => {
    const x0 = c.P || n === 1 ? b.x : b.x + i * (cw + gap), y0 = c.P ? b.y + i * (rowH + gap) : b.y, ls = c.size * (n === 1 ? 1.1 : 0.96), nh = size * 1.12, d = fitted(c, 'item:' + x.id + ':d', x.d, { x: x0, y: 0, w: n === 1 && al === 'left' ? cw * 0.82 : cw, h: Math.max(ls * 1.6, rowH - nh - z(16)), size: ls, align: al, color: C.sub, lh: 1.5, ph: '這個數字代表什麼' }), total = nh + z(12) + d.h, top = c.P || n === 1 ? y0 + Math.max(0, (rowH - total) / 2) * 0.8 : y0 + Math.max(0, (rowH - total) * 0.3);
    if (i && !c.P) out.push(rule(x0 - gap / 2, b.y + b.h * 0.1, x0 - gap / 2, b.y + b.h * 0.8, C.line, z(1.4)));
    const num = fitted(c, 'item:' + x.id + ':t', x.t, { x: x0, y: top, w: cw, h: nh, size, weight: T.big.w, lh: 1.12, track: T.big.w > 700 ? -0.02 : 0, font: numFont, align: al, color: c.nums(), ph: '87%', min: 0.5 }), nw = Math.min(cw, num.w * (T.big.w > 700 ? 0.98 : 1));
    // 主色太淡、當字看不清楚時，字用深色，主色變成底下的一道螢光
    if (C.faint && !num.empty) out.push(rect(al === 'center' ? x0 + (cw - nw) / 2 - z(6) : x0 - z(6), top + size * 0.74, nw + z(12), size * 0.26, C.accent));
    out.push(num.el, { ...d.el, y: top + nh + z(12), h: d.empty ? ls * 1.5 : d.h + 2 });
  });
  return out;
}

// ── 時間軸 ──
export function timeline(c, f) {
  const { z, C, T } = c, src = c.s.items.length ? c.s.items.slice(0, 8) : [1, 2, 3].map((i) => ({ id: 'i_t' + i })), n = src.length, b = f.body, bold = T.one ? 400 : 700, long = Math.max(...src.map((x) => plain(x.d || '').length + plain(x.t || '').length)), flat = !c.P && n < 7 && long < 260 / n + 14, dot = z(18), out = [];
  if (flat) {
    const gap = z(28), w = (b.w - gap * (n - 1)) / n, ls = c.size * 0.84, y = b.y + Math.min(b.h * 0.3, z(130)), top = y + z(36);
    out.push(rule(b.x, y, b.x + b.w, y, C.line, z(3)));
    // 標題字級全部一樣大，取最擠的那一格
    const ts = Math.min(...src.map((x) => fit([{ t: x.t || ' ' }], { w, h: ls * 1.35 * 2.9, size: c.size, line: 1.35, font: c.F.body, weight: bold }).size)), th = Math.max(...src.map((x) => wrap(x.t || ' ', w, ts, { font: c.F.body, weight: bold }).length)) * ts * 1.35;
    each(out, src, (x, i) => { const x0 = b.x + i * (w + gap); out.push(disc(x0 + dot / 2, y, dot, i % 2 && T.compare === 'fill' ? C.series[i % C.series.length] : C.mark, { line: C.bg, lw: z(4) }), cell(c, `item:${x.id}:w`, x.w, { x: x0, y: y - z(22) - ls * 1.4, w, h: ls * 1.4 }, { size: ls, font: 'num', weight: bold, color: C.text, ph: '時間', valign: 'bottom', min: 0.6 }).el, cell(c, `item:${x.id}:t`, x.t, { x: x0, y: top, w, h: th + 2 }, { size: ts, weight: bold, lh: 1.35, ph: '發生什麼' }).el, cell(c, `item:${x.id}:d`, x.d, { x: x0, y: top + th + z(12), w, h: b.y + b.h - top - th - z(12) }, { size: c.size * 0.8, color: C.sub, lh: 1.55, ph: '說明', min: 0.7 }).el); });
    return out;
  }
  const rowH = b.h / n, tw = Math.min(b.w * 0.24, Math.max(z(96), ...src.map((x) => textWidth(plain(x.w || '時間'), c.size * 0.86, { font: c.F.num, weight: bold }) + z(10)))), lx = b.x + tw + z(24), tx = lx + z(36), size = Math.min(c.size * 0.96, rowH * 0.36);
  out.push(rule(lx, b.y + size * 0.75, lx, b.y + rowH * (n - 1) + size * 0.75, C.line, z(3)));
  each(out, src, (x, i) => { const y = b.y + rowH * i, t = cell(c, `item:${x.id}:t`, x.t, { x: tx, y, w: b.x + b.w - tx, h: Math.min(rowH - z(8), size * 1.45 * (x.d ? 1 : 2)) }, { size, weight: bold, lh: 1.45, ph: '發生什麼' }); out.push(disc(lx, y + size * 0.75, dot, C.mark, { line: C.bg, lw: z(4) }), cell(c, `item:${x.id}:w`, x.w, { x: b.x, y: y + size * 0.06, w: tw, h: size * 1.4 }, { size: size * 0.9, font: 'num', weight: bold, color: C.text, align: 'right', ph: '時間', min: 0.6 }).el, t.el, cell(c, `item:${x.id}:d`, x.d, { x: tx, y: y + t.h + z(2), w: b.x + b.w - tx, h: Math.max(size, rowH - t.h - z(10)) }, { size: size * 0.8, color: C.sub, ph: '說明', min: 0.7 }).el); });
  return out;
}

// ── 流程 ──
export function steps(c, f) {
  const { z, C, T } = c, src = c.s.items.length ? c.s.items.slice(0, 8) : [1, 2, 3].map((i) => ({ id: 'i_s' + i })), n = src.length, b = f.body, bold = T.one ? 400 : 700, cols = c.P ? 1 : n < 5 ? n : Math.ceil(n / 2), rows = Math.ceil(n / cols), gap = z(c.P ? 18 : 40), gy = z(rows > 1 ? 30 : 0) || gap, w = (b.w - gap * (cols - 1)) / cols, kind = T.card, pad = { panel: z(28), line: z(26), fill: z(28), tint: z(28), top: 0, none: 0 }[kind], out = [], ns = z(rows > 1 || c.P ? 28 : 38);
  const inner = w - pad * 2 - (c.P ? ns * 1.9 : 0), ts = Math.min(...src.map((x) => fit([{ t: x.t || ' ' }], { w: inner, h: c.size * 1.35 * 2.2, size: c.size, line: 1.35, font: c.F.body, weight: bold }).size)), ds = c.size * 0.82;
  // 每一格一樣高，剛好裝得下最長的那一格
  const most = c.P ? (b.h - gap * (n - 1)) / n : (b.h - gy * (rows - 1)) / rows, need = Math.max(...src.map((x) => (c.P ? 0 : ns * 1.3 + z(14)) + lineCount(x.t || ' ', inner, ts, { font: c.F.body, weight: bold }) * ts * 1.35 + (x.d ? z(10) + lineCount(x.d, inner, ds, { font: c.F.body }) * ds * 1.55 : 0))) + pad * 2 + (kind === 'top' ? z(18) : 0) + z(6), h = Math.min(most, Math.max(need, c.P ? Math.min(most, z(130)) : z(rows > 1 ? 150 : 210))), y0 = b.y + Math.max(0, b.h - h * rows - (c.P ? gap : gy) * (rows - 1)) * (c.P ? 0 : T.mid ? 0.42 : 0.26);
  each(out, src, (x, i) => {
    const col = i % cols, row = Math.floor(i / cols), x0 = b.x + col * (w + gap), y = y0 + row * (h + (c.P ? gap : gy)), fill = kind === 'panel' ? C.panel : kind === 'fill' ? C.series[(Math.max(0, c.sec) + 1 + i) % C.series.length] : kind === 'tint' ? mix(C.white, C.series[i % C.series.length], 0.32) : null, ink = kind === 'fill' ? over(fill, C) : C.ink;
    if (fill) out.push(rect(x0, y, w, h, fill, { r: T.r })); if (kind === 'line') out.push(rect(x0, y, w, h, null, { line: C.line, lw: z(1.4), r: T.r })); if (kind === 'top') out.push(rule(x0, y, x0 + w, y, C.ink, z(4)));
    const top = y + (kind === 'top' ? z(18) : pad || z(4)), num = text('', String(i + 1), c.P ? { x: x0 + pad, y: top, w: ns * 1.5, h: ns * 1.3 } : { x: x0 + pad, y: top, w: w - pad * 2, h: ns * 1.3 }, { deco: true, font: 'num', size: ns, weight: T.big.w > 600 ? 800 : 600, lh: 1.2, color: kind === 'fill' ? ink : C.text }), tx = x0 + pad + (c.P ? ns * 1.9 : 0), ty = c.P ? top : top + ns * 1.3 + z(14), lines = wrap(x.t || ' ', inner, ts, { font: c.F.body, weight: bold }).length, th = Math.max(1, lines) * ts * 1.35;
    out.push(num, cell(c, `item:${x.id}:t`, x.t, { x: tx, y: ty, w: inner, h: th + 2 }, { size: ts, weight: bold, lh: 1.35, color: ink, ph: '步驟' }).el, cell(c, `item:${x.id}:d`, x.d, { x: tx, y: ty + th + z(10), w: inner, h: Math.max(ts, y + h - ty - th - z(14) - pad * 0.6) }, { size: ds, color: kind === 'fill' ? ink : C.sub, lh: 1.55, ph: '做什麼', min: 0.7 }).el);
    // 箭頭放在兩格中間；換行時不畫，順序看編號
    const at = y + (kind === 'top' ? 0 : kind === 'none' ? z(4) + ns * 0.6 : h / 2);
    if (col < cols - 1 && i < n - 1) out.push(rule(x0 + w + gap * 0.22, at, x0 + w + gap * 0.78, at, kind === 'top' ? C.accent : C.mark, z(2.5), { a2: 'arrow' }));
  });
  return out;
}

// ── 表格 ──
/** 欄寬照內容分，放不下整張一起縮字 */
export function tableEl(c, path, table, b, o = {}) {
  const { z, C, T } = c, rows = table.rows, cols = Math.max(1, ...rows.map((r) => r.length)), px = z(16), bold = T.one ? 400 : 700, want = Array.from({ length: cols }, (_, j) => Math.max(...rows.map((r) => Math.min(24, textWidth(plain(r[j] ?? '').split('\n')[0], 1, { font: c.F.body }))), 2)), sum = want.reduce((a, x) => a + x, 0), widths = want.map((x) => (x / sum) * 0.7 + 0.3 / cols), wide = b.w;
  const full = o.size || c.size * 0.88; let size = full * 1.06, hs, total, py;
  do { size /= 1.06; py = size * 0.42; hs = rows.map((r) => Math.max(...Array.from({ length: cols }, (_, j) => wrap(r[j] ?? '', wide * widths[j] - px * 2, size, { font: c.F.body, weight: 500 }).length)) * size * 1.45 + py * 2); total = hs.reduce((a, x) => a + x, 0); } while (total > b.h && size > z(12));
  // 列數不多時把每一列拉高一點，看起來才不會全擠在上面
  if (!o.size && total < b.h * 0.7) { const more = Math.min(size * 1.1, (b.h * 0.7 - total) / rows.length); hs = hs.map((h) => h + more); total += more * rows.length; }
  const num = Array.from({ length: cols }, (_, j) => j > 0 && rows.slice(1).every((r) => !plain(r[j] ?? '').trim() || /^[\s$¥€NT+\-−\d,.%％()萬億元]+$/.test(plain(r[j] ?? ''))) && rows.length > 1);
  const mode = { panel: 'soft', tint: 'soft', fill: 'fill', top: 'rule', line: 'rule', none: 'rule' }[T.card];
  return { id: path, k: 'table', path, x: b.x, y: b.y, w: wide, h: Math.min(total, b.h), rows, head: table.head !== false, widths, heights: hs, align: num.map((x) => (x ? 'right' : 'left')), size, px, py, over: total > b.h + 2, shrink: size / full, look: mode, headFill: mode === 'fill' ? C.ink : mode === 'soft' ? C.soft : null, headColor: mode === 'fill' ? C.bg : C.ink, color: C.ink, lineColor: mode === 'rule' ? C.ink : C.line, soft: C.line, bold, font: 'body' };
}
export function tableLay(c, f) { return c.s.table?.rows?.length ? [tableEl(c, 'table', c.s.table, f.body)] : [text('table', '', { ...f.body, h: c.size * 1.6 }, { size: c.size, ghost: true, ph: '點一下填表格', color: c.C.sub })]; }
export function chartLay(c, f) {
  const b = f.body, s = fitted(c, 'sub', c.s.sub, { x: b.x, y: 0, w: b.w, h: c.size * 3, size: c.size * 0.82, color: c.C.sub, lh: 1.5, ph: '一句話說明這張圖', min: 0.75 }), sh = s.empty ? 0 : s.h + c.z(18), h = b.h - sh;
  return [{ id: 'chart', k: 'chart', path: 'chart', x: b.x, y: b.y, w: b.w, h, rows: c.s.table?.rows || [], chart: c.s.chart || { type: 'bar' }, textSize: c.size * 0.66 }, { ...s.el, y: s.empty ? b.y + b.h - c.size : b.y + h + c.z(18), ...(s.empty ? { h: c.size * 1.2, size: c.size * 0.62 } : { h: s.h }), role: 'note' }];
}
export { groups };
