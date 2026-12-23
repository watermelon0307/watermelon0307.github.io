// 把看得到的那一塊畫到畫布上。只畫螢幕裡的格子，一萬列和一百列一樣快。
// 順序：底色 → 格線 → 框線 → 字 → 選取 → 欄列標題。凍結的部分是另外幾塊，各自裁切，互不蓋到。
import { toLch, fromLch, readable, contrast, inkOn } from '../../../core/color.mjs';
import { fontOf, widthOf, wrapLines, lineHeight, uiFont, pxOf } from '../text.mjs';
import { colName, MAX_ROWS, MAX_COLS } from '../../../calc/refs.mjs';
import { formatText } from '../../../calc/sheet.mjs';
import { refSpans } from '../fx.mjs';

const slot = (r, c) => r * 16384 + c, REACH = 14;                                     // 字太長往旁邊空格伸出去時，最多找幾欄

// ── 顏色：使用者選的底色在夜晚換成同色相的深色，字再確認看得清楚 ──
export class Colors {
  constructor(theme) { this.t = theme; this.memo = new Map(); }
  bg(hex) { if (!this.t.dark) return hex; return this.keep('b' + hex, () => { const [L, C, H] = toLch(hex); return fromLch([0.26 + (1 - L) * 0.5, Math.min(C * 0.8, 0.07), H]); }); }
  ink(hex, bg) { return this.keep(`i${hex}|${bg}`, () => { const under = bg || this.t.surface; if (!hex) return !bg || contrast(this.t.ink, bg) >= 3 ? this.t.ink : inkOn(bg); return this.t.dark ? readable(hex, under, 4.2) : hex; }); }
  keep(k, make) { let v = this.memo.get(k); if (v === undefined) { try { v = make(); } catch { v = this.t.ink; } this.memo.set(k, v); } return v; }
}
const box = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };

export function paint(g) {
  const { ctx, w, h, t } = g; ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0); ctx.fillStyle = t.bg; ctx.fillRect(0, 0, w, h); ctx.textBaseline = 'alphabetic';
  const list = panes(g); g.zones = list; g.shownText = 0; for (const p of list) { if (p.w <= 0 || p.h <= 0) continue; ctx.save(); ctx.beginPath(); ctx.rect(p.x, p.y, p.w, p.h); ctx.clip(); cells(g, p); marks(g, p); ctx.restore(); }
  if (!g.bare) heads(g);
  ctx.fillStyle = t.edge; if (g.fr) ctx.fillRect(g.hw, g.hh + g.fy - 1, Math.min(w, g.endX) - g.hw, 1.5); if (g.fc) ctx.fillRect(g.hw + g.fx - 1, g.hh, 1.5, Math.min(h, g.endY) - g.hh);
}
/** 凍結把畫面切成最多四塊。 */
function panes(g) {
  const { w, h, hw, hh, fx, fy, fr, fc, sx, sy, z, rows, cols } = g, out = [], endX = Math.min(w, g.endX), endY = Math.min(h, g.endY);
  const c0 = cols.find((sx + fx) / z), r0 = rows.find((sy + fy) / z), last = (axis, from, at, end, off) => { let i = from; while (i < axis.count - 1 && at + g.px(axis.start(i + 1)) - off < end) i++; return i; };
  const c1 = last(cols, Math.max(fc, c0), hw, endX, sx), r1 = last(rows, Math.max(fr, r0), hh, endY, sy), body = { c0: Math.max(fc, c0), c1, r0: Math.max(fr, r0), r1 };
  out.push({ ...body, ox: hw - sx, oy: hh - sy, x: hw + fx, y: hh + fy, w: endX - hw - fx, h: endY - hh - fy });
  if (fr) out.push({ ...body, r0: 0, r1: fr - 1, ox: hw - sx, oy: hh, x: hw + fx, y: hh, w: endX - hw - fx, h: Math.min(fy, endY - hh) }); if (fc) out.push({ ...body, c0: 0, c1: fc - 1, ox: hw, oy: hh - sy, x: hw, y: hh + fy, w: Math.min(fx, endX - hw), h: endY - hh - fy }); if (fr && fc) out.push({ r0: 0, r1: fr - 1, c0: 0, c1: fc - 1, ox: hw, oy: hh, x: hw, y: hh, w: Math.min(fx, endX - hw), h: Math.min(fy, endY - hh) }); return out;
}

function cells(g, p) {
  const { ctx, sheet, rows, cols, z, t, colors } = g, X = (c) => p.ox + g.px(cols.start(c)), Y = (r) => p.oy + g.px(rows.start(r)), merged = new Map(), whole = [], noR = new Set(), noB = new Set(), texts = [];
  ctx.fillStyle = t.surface; ctx.fillRect(p.x, p.y, p.w, p.h);
  for (const m of sheet.merges) if (m.r1 <= p.r1 && m.r2 >= p.r0 && m.c1 <= p.c1 && m.c2 >= p.c0) { whole.push(m); for (let r = Math.max(m.r1, p.r0); r <= Math.min(m.r2, p.r1); r++) for (let c = Math.max(m.c1, p.c0); c <= Math.min(m.c2, p.c1); c++) { merged.set(slot(r, c), m); if (c < m.c2) noR.add(slot(r, c)); if (r < m.r2) noB.add(slot(r, c)); } }
  const paper = (look, x, y, w, h) => { if (look.bg) { ctx.fillStyle = colors.bg(look.bg); ctx.fillRect(x, y, w, h); } if (look.bar) { const b = look.bar, a = Math.min(b.from, b.to), len = Math.abs(b.to - b.from); if (len > 0) { ctx.globalAlpha = t.dark ? 0.32 : 0.42; ctx.fillStyle = b.color; box(ctx, x + 2 + (w - 5) * a, y + 3, Math.max(1.5, (w - 5) * len), h - 7, 3); ctx.fill(); ctx.globalAlpha = 1; } } };
  for (let r = p.r0; r <= p.r1; r++) {
    const hgt = g.px(rows.start(r + 1)) - g.px(rows.start(r)); if (hgt <= 0) continue; const y = Y(r);
    for (let c = p.c0; c <= p.c1; c++) {
      const wid = g.px(cols.start(c + 1)) - g.px(cols.start(c)); if (wid <= 0 || merged.has(slot(r, c))) continue; const look = g.look(r, c); if (!look) continue; const x = X(c); paper(look, x, y, wid, hgt);
      if (shows(look)) { const tx = { r, c, look, x, y, w: wid, h: hgt, x0: x, x1: x + wid }; stretch(g, tx, cols, merged, noR, p); texts.push(tx); }
    }
    // 左邊畫面外的長字可能伸進來
    for (let c = p.c0 - 1, n = 0; c >= 0 && n < REACH; c--, n++) { const look = g.look(r, c); if (look && shows(look)) { const wid = g.px(cols.start(c + 1)) - g.px(cols.start(c)); if (wid > 0 && look.align === 'left' && !sheet.merges.length) { const x = X(c), tx = { r, c, look, x, y, w: wid, h: hgt, x0: x, x1: x + wid }; stretch(g, tx, cols, merged, noR, p); if (tx.x1 > p.x) texts.push(tx); } break; } if (sheet.peek(r, c)?.value != null) break; }
  }
  for (const m of whole) { const look = g.look(m.r1, m.c1), x = X(m.c1), y = Y(m.r1), w = g.px(cols.start(m.c2 + 1)) - g.px(cols.start(m.c1)), h = g.px(rows.start(m.r2 + 1)) - g.px(rows.start(m.r1)); if (!look || w <= 0 || h <= 0) continue; paper(look, x, y, w, h); if (shows(look)) texts.push({ r: m.r1, c: m.c1, look, x, y, w, h, x0: x, x1: x + w }); }
  lines(g, p, X, Y, noR, noB); borders(g, p, X, Y, merged); for (const tx of texts) text(g, tx); buttons(g, p, X, Y);
}
const isNow = (g, { r, c }) => { const v = g.s.sel.value; return v.row === r && v.col === c; };
const shows = (l) => l.text !== '' || l.checked !== undefined || l.icon || l.options || l.note || l.error;
// 靠左的長字伸到右邊空著的格子，靠右的往左，跟平常的試算表一樣；數字不伸，伸出去會被看成別格的
function stretch(g, tx, cols, merged, noR, p) {
  const { look, r, c } = tx; if (look.wrap || look.text === '' || look.checked !== undefined || look.num_) return; const need = widthOf(look.text.length > 400 ? look.text.slice(0, 400) : look.text, fontOf(look, g.font)) * g.z + 12 * g.z + (look.icon ? 18 * g.z : 0); if (need <= tx.w) return;
  const free = (k) => k >= 0 && k < cols.count && !merged.has(slot(r, k)) && !(g.sheet.peek(r, k)?.value != null) && !g.isButton(r, k), size = (k) => g.px(cols.start(k + 1)) - g.px(cols.start(k)); let left = need - tx.w;
  const go = (step, want) => { let k = c, got = 0, n = 0; while (got < want && n++ < REACH && free(k + step)) { k += step; got += size(k); noR.add(slot(r, step > 0 ? k - 1 : k)); if (step > 0) tx.x1 += size(k); else tx.x0 -= size(k); } }; if (look.align === 'right') go(-1, left); else if (look.align === 'center') { go(1, left / 2); go(-1, left / 2); } else go(1, left);
}
function lines(g, p, X, Y, noR, noB) {
  const { ctx, t, rows, cols } = g; if (g.sheet.extra.plain) return; ctx.fillStyle = t.line; const top = Math.max(p.y, Y(p.r0)), bottom = Math.min(p.y + p.h, Y(p.r1 + 1));
  const x0 = Math.max(p.x, X(p.c0)), x1 = Math.min(p.x + p.w, X(p.c1 + 1));
  for (let c = p.c0; c <= p.c1; c++) { if (!cols.width(c)) continue; const x = X(c + 1) - 1; if (!noR.size) { ctx.fillRect(x, top, 1, bottom - top); continue; } let from = null; for (let r = p.r0; r <= p.r1 + 1; r++) { const cut = r > p.r1 || noR.has(slot(r, c)); if (!cut) from ??= r; else if (from !== null) { ctx.fillRect(x, Y(from), 1, Y(r) - Y(from)); from = null; } } }
  for (let r = p.r0; r <= p.r1; r++) { if (!rows.width(r)) continue; const y = Y(r + 1) - 1; if (!noB.size) { ctx.fillRect(x0, y, x1 - x0, 1); continue; } let from = null; for (let c = p.c0; c <= p.c1 + 1; c++) { const cut = c > p.c1 || noB.has(slot(r, c)); if (!cut) from ??= c; else if (from !== null) { ctx.fillRect(X(from), y, X(c) - X(from), 1); from = null; } } }
}
const THICK = { thin: 1, medium: 2, thick: 3, dashed: 1, dotted: 1, double: 1 };
function borders(g, p, X, Y, merged) {
  const { ctx, sheet, rows, cols, t } = g, seg = (x, y, w, h, v, flat) => { const [kind, color] = String(v).split(' '), n = THICK[kind] || 1, hex = color || '#000000', c = t.dark ? readableLine(g, hex) : hex; ctx.fillStyle = c; if (kind === 'dashed' || kind === 'dotted') { const step = kind === 'dashed' ? 6 : 3, on = kind === 'dashed' ? 4 : 1.5; if (flat) for (let i = 0; i < w; i += step) ctx.fillRect(x + i, y, Math.min(on, w - i), 1); else for (let i = 0; i < h; i += step) ctx.fillRect(x, y + i, 1, Math.min(on, h - i)); return; } if (kind === 'double') { if (flat) { ctx.fillRect(x, y - 1, w, 1); ctx.fillRect(x, y + 1, w, 1); } else { ctx.fillRect(x - 1, y, 1, h); ctx.fillRect(x + 1, y, 1, h); } return; } const d = Math.floor((n - 1) / 2); if (flat) ctx.fillRect(x, y - d, w, n); else ctx.fillRect(x - d, y, n, h); };
  for (let r = Math.max(0, p.r0 - 1); r <= p.r1; r++) { if (!rows.width(r)) continue; for (let c = Math.max(0, p.c0 - 1); c <= p.c1; c++) { const e = sheet.styleAt(r, c).border; if (!e || !cols.width(c)) continue; const m = merged.get(slot(r, c)), x = X(c), y = Y(r), x2 = X(c + 1), y2 = Y(r + 1); if (e.t && !(m && r > m.r1)) seg(x - 1, y - 1, x2 - x + 1, 1, e.t, true); if (e.b && !(m && r < m.r2)) seg(x - 1, y2 - 1, x2 - x + 1, 1, e.b, true); if (e.l && !(m && c > m.c1)) seg(x - 1, y - 1, 1, y2 - y + 1, e.l); if (e.r && !(m && c < m.c2)) seg(x2 - 1, y - 1, 1, y2 - y + 1, e.r); } }
}
const readableLine = (g, hex) => g.colors.keep('l' + hex, () => readable(hex, g.t.surface, 2.4));

function text(g, tx) {
  const { ctx, z, t, colors } = g, { look, x, y, w, h } = tx, under = look.bg ? colors.bg(look.bg) : null, pad = 6 * z; let left = x + pad, right = x + w - pad;
  if (look.note) { ctx.fillStyle = t.note; ctx.beginPath(); ctx.moveTo(x + w - 7, y); ctx.lineTo(x + w - 1, y); ctx.lineTo(x + w - 1, y + 6); ctx.fill(); } if (look.error) { ctx.fillStyle = t.bad; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 6); ctx.fill(); }
  if (look.checked !== undefined) { check(g, look, x, y, w, h); return; } if (look.icon) { icon(g, look.icon, left, y + h / 2, 12 * z); left += 17 * z; }
  if (look.options && !g.bare && isNow(g, tx)) { const cx = x + w - 11 * z, cy = y + h / 2; ctx.strokeStyle = t.ink3; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(cx - 3.5 * z, cy - 1.8 * z); ctx.lineTo(cx, cy + 1.8 * z); ctx.lineTo(cx + 3.5 * z, cy - 1.8 * z); ctx.stroke(); right -= 14 * z; } if (g.isButton(tx.r, tx.c)) right -= 20 * z;
  let str = look.text; if (str === '' || right <= left - 4) return; const font = fontOf(look, g.font, z), lh = lineHeight(look) * z; ctx.font = font; ctx.fillStyle = look.error ? t.bad : look.link && !look.color ? t.link : colors.ink(look.color, under);
  const wide = tx.x0 < x || tx.x1 > x + w, x0 = wide ? Math.min(left, tx.x0 + pad) : left, x1 = wide ? Math.max(right, tx.x1 - 2) : right; let rowsOf = look.wrap || str.includes('\n') ? (look._k === w + '|' + z ? look._l : ((look._k = w + '|' + z), (look._l = look.wrap ? wrapLines(str, (right - left) / z + 0.5, fontOf(look, g.font)) : str.split('\n')))) : [str.length > 600 ? str.slice(0, 600) : str];
  if (look.num_ && !wide && rowsOf.length === 1) { const fit = (v) => widthOf(v, fontOf(look, g.font)) * z <= right - left + 3; if (!fit(str)) rowsOf = [shorter(g, tx, fit)]; }
  const total = rowsOf.length * lh, base = pxOf(look) * z, top = look.valign === 'top' ? y + 4 * z : look.valign === 'bottom' ? y + h - total - 4 * z : Math.max(y + 1, y + (h - 1 - total) / 2), clip = wide || total > h || true; ctx.save(); if (clip) { ctx.beginPath(); ctx.rect(wide ? Math.min(tx.x0, x) : x, y, (wide ? Math.max(tx.x1, x + w) : x + w) - (wide ? Math.min(tx.x0, x) : x) - 1, h - 1); ctx.clip(); }
  const align = look.align || 'left'; ctx.textAlign = align; const ax = align === 'right' ? right : align === 'center' ? (left + right) / 2 : left + (look.indent || 0) * 12 * z;
  for (let i = 0; i < rowsOf.length; i++) { const ly = top + i * lh + lh / 2 + base * 0.36; if (ly - lh > y + h) break; ctx.fillText(rowsOf[i], ax, ly); g.shownText++; if (look.u || look.s || (look.link && !look.color)) { const lw = ctx.measureText(rowsOf[i]).width, lx = align === 'right' ? ax - lw : align === 'center' ? ax - lw / 2 : ax; if (look.u || look.link) ctx.fillRect(lx, Math.round(ly + 2 * z), lw, 1); if (look.s) ctx.fillRect(lx, Math.round(ly - base * 0.3), lw, 1); } } ctx.restore(); void x0; void x1;
}
// 欄太窄時：一般數字少顯示幾位小數；還是放不下就畫 ###，切掉一半的數字會被看錯
function shorter(g, tx, fit) { const v = g.sheet.peek(tx.r, tx.c)?.value; if (typeof v === 'number' && !tx.look.num && !Number.isInteger(v)) for (let d = 6; d >= 0; d--) { const s = formatText(v, d ? '0.' + '#'.repeat(d) : '0'); if (fit(s)) return s; } let s = '###'; while (s.length > 1 && !fit(s)) s = s.slice(1); return s; }
function check(g, look, x, y, w, h) { const { ctx, z, t } = g, n = Math.round(16 * z), bx = Math.round(look.align === 'left' ? x + 7 * z : look.align === 'right' ? x + w - 7 * z - n : x + (w - n) / 2), by = Math.round(y + (h - n) / 2); box(ctx, bx, by, n, n, 4 * z); if (look.checked) { ctx.fillStyle = t.accent; ctx.fill(); ctx.strokeStyle = t.onAccent; ctx.lineWidth = 1.9 * z; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(bx + n * 0.25, by + n * 0.53); ctx.lineTo(bx + n * 0.43, by + n * 0.7); ctx.lineTo(bx + n * 0.76, by + n * 0.32); ctx.stroke(); } else { ctx.strokeStyle = t.ink3; ctx.lineWidth = 1.4; ctx.stroke(); } }
function icon(g, { set, index, count }, x, cy, n) {
  const { ctx, t } = g, good = index / Math.max(1, count - 1), tone = good > 0.66 ? t.ok : good < 0.34 ? t.bad : t.warn; ctx.fillStyle = tone; ctx.strokeStyle = tone;
  if (/arrow/.test(set)) { ctx.save(); ctx.translate(x + n / 2, cy); ctx.rotate(((1 - good) * 180 * Math.PI) / 180); ctx.beginPath(); ctx.moveTo(0, -n / 2); ctx.lineTo(n * 0.42, 0); ctx.lineTo(n * 0.15, 0); ctx.lineTo(n * 0.15, n / 2); ctx.lineTo(-n * 0.15, n / 2); ctx.lineTo(-n * 0.15, 0); ctx.lineTo(-n * 0.42, 0); ctx.fill(); ctx.restore(); return; }
  if (/bar/.test(set)) { for (let i = 0; i < 4; i++) { ctx.globalAlpha = i <= index ? 1 : 0.25; ctx.fillStyle = t.ink2; const h = n * (0.3 + i * 0.23); ctx.fillRect(x + i * (n / 4), cy + n / 2 - h, n / 4 - 1, h); } ctx.globalAlpha = 1; return; }
  if (/star/.test(set)) { const star = () => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? n * 0.22 : n * 0.52; ctx.lineTo(x + n / 2 + Math.cos(a) * r, cy + Math.sin(a) * r); } ctx.closePath(); }; ctx.fillStyle = t.star; ctx.save(); star(); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1; ctx.clip(); ctx.fillRect(x, cy - n, n * good, n * 2); ctx.restore(); return; } ctx.beginPath(); ctx.arc(x + n / 2, cy, n * 0.42, 0, 7); ctx.fill();
}
function buttons(g, p, X, Y) { const f = g.sheet.filtering; if (!f || f.box.r1 < p.r0 || f.box.r1 > p.r1) return; const { ctx, t, z } = g, r = f.box.r1, y = Y(r), h = Y(r + 1) - y; for (let c = Math.max(p.c0, f.box.c1); c <= Math.min(p.c1, f.box.c2); c++) { const x2 = X(c + 1), w = x2 - X(c); if (w < 20) continue; const on = f.cols.has(c), n = Math.min(18, h - 6), bx = x2 - n - 4, by = Math.round(y + (h - n) / 2); box(ctx, bx, by, n, n, 5); ctx.fillStyle = on ? t.accent : t.chip; ctx.fill(); ctx.strokeStyle = on ? t.onAccent : t.ink2; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); const cx = bx + n / 2, cy = by + n / 2; if (on) { for (const [k, d] of [[4.2, -3], [2.7, 0], [1.2, 3]]) { ctx.moveTo(cx - k, cy + d); ctx.lineTo(cx + k, cy + d); } } else { ctx.moveTo(cx - 3.4, cy - 1.6); ctx.lineTo(cx, cy + 1.8); ctx.lineTo(cx + 3.4, cy - 1.6); } ctx.stroke(); } void z; }

// ── 選取、參照的顏色框、找到的格子 ──
function marks(g, p) {
  const { ctx, t, s, sheet, rows, cols } = g, v = s.sel.value, e = s.edit.value, X = (c) => p.ox + g.px(cols.start(c)), Y = (r) => p.oy + g.px(rows.start(r));
  const rect = (b) => { const r2 = Math.min(b.r2, rows.count - 1), c2 = Math.min(b.c2, cols.count - 1); if (b.r1 > r2 || b.c1 > c2) return null; const x = X(b.c1), y = Y(b.r1); return { x, y, w: X(c2 + 1) - x, h: Y(r2 + 1) - y }; }, seen = (q) => q && q.w > 0 && q.h > 0 && q.x < p.x + p.w + 4 && q.x + q.w > p.x - 4 && q.y < p.y + p.h + 4 && q.y + q.h > p.y - 4;
  const frame = (q, color, width, dash) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []); const d = width / 2; ctx.strokeRect(q.x - 1 + d, q.y - 1 + d, q.w + 1 - width, q.h + 1 - width); ctx.setLineDash([]); };
  const f = s.finding.value; if (f?.hits) for (const hit of f.hits.slice(0, 3000)) { if (hit.sheet !== sheet) continue; const q = rect({ r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col }); if (!seen(q)) continue; ctx.globalAlpha = hit === f.hits[f.at] ? 0.55 : 0.28; ctx.fillStyle = t.accent; ctx.fillRect(q.x, q.y, q.w - 1, q.h - 1); ctx.globalAlpha = 1; }
  if (e && refSpans(e.text).length) { for (const r of refSpans(e.text)) { const home = r.sheet === null ? e.sheet : s.book.find(r.sheet); if (home !== sheet) continue; const q = rect(r.box); if (!seen(q)) continue; const c = t.tones[r.tone]; ctx.globalAlpha = 0.12; ctx.fillStyle = c; ctx.fillRect(q.x, q.y, q.w - 1, q.h - 1); ctx.globalAlpha = 1; frame(q, c, 2); } if (e.sheet === sheet && e.where === 'bar') { const q = rect({ r1: e.row, c1: e.col, r2: e.row, c2: e.col }); if (seen(q)) frame(q, t.focus, 2); } return; }
  const shown = g.preview ? null : v; if (!g.bare && shown) { const multi = v.boxes.length > 1 || !s.single; v.boxes.forEach((b, i) => { const q = rect(b); if (!seen(q)) return; if (multi) { const a = rect(s.mergeOf(v.row, v.col) || { r1: v.row, c1: v.col, r2: v.row, c2: v.col }); ctx.fillStyle = t.pick; ctx.save(); ctx.beginPath(); ctx.rect(q.x, q.y, q.w - 1, q.h - 1); if (a && v.row >= b.r1 && v.row <= b.r2 && v.col >= b.c1 && v.col <= b.c2) { ctx.rect(a.x + a.w - 1, a.y, -(a.w - 1), a.h - 1); } ctx.fill('evenodd'); ctx.restore(); } frame(q, t.focus, i === v.boxes.length - 1 ? 2 : 1.4); }); if (multi) { const a = rect({ r1: v.row, c1: v.col, r2: v.row, c2: v.col }); if (seen(a) && !s.mergeOf(v.row, v.col)) frame(a, t.focus, 1.2); } }
  if (g.preview) { const q = rect(g.preview.box); if (seen(q)) { if (g.preview.from) { const a = rect(g.preview.from); if (seen(a)) frame(a, t.focus, 2); } frame(q, t.focus, 2, [5, 4]); } } const cp = s.copied.value; if (cp && cp.sheet === sheet) { const q = rect(cp.box); if (seen(q)) frame(q, t.focus, 2, [5, 4]); }
  const pr = s.panel.value?.show; if (pr && pr.sheet === sheet) { const q = rect(pr.box); if (seen(q)) { ctx.globalAlpha = 0.05; ctx.fillStyle = t.tones.sea; ctx.fillRect(q.x, q.y, q.w - 1, q.h - 1); ctx.globalAlpha = 1; frame(q, t.tones.sea, 2, [6, 4]); } }
  if (!g.bare && !g.touch && !s.locked && !e && !g.preview && v.boxes.length === 1 && v.boxes[0].r2 < MAX_ROWS - 1 && v.boxes[0].c2 < MAX_COLS - 1) { const q = rect(v.boxes[0]); if (seen(q)) { ctx.fillStyle = t.surface; ctx.fillRect(q.x + q.w - 6, q.y + q.h - 6, 9, 9); ctx.fillStyle = t.focus; ctx.fillRect(q.x + q.w - 5, q.y + q.h - 5, 7, 7); } }
}

function heads(g) {
  const { ctx, w, h, hw, hh, t, rows, cols, s } = g, v = s.sel.value, hitCol = (c) => v.boxes.reduce((n, b) => (c >= b.c1 && c <= b.c2 ? Math.max(n, b.r1 === 0 && b.r2 >= MAX_ROWS - 1 ? 2 : 1) : n), 0), hitRow = (r) => v.boxes.reduce((n, b) => (r >= b.r1 && r <= b.r2 ? Math.max(n, b.c1 === 0 && b.c2 >= MAX_COLS - 1 ? 2 : 1) : n), 0), size = g.touch ? 12 : 11.5;
  ctx.fillStyle = t.head; ctx.fillRect(0, 0, w, hh); ctx.fillRect(0, 0, hw, h); ctx.textAlign = 'center'; const label = (str, x, y, on) => { ctx.font = `${on ? 600 : 500} ${size}px ${g.font}`; ctx.fillStyle = on ? t.ink : t.ink2; ctx.fillText(str, x, y); }, done = new Set();
  for (const z of g.zones) if (z.y === hh) { ctx.save(); ctx.beginPath(); ctx.rect(z.x, 0, z.w, hh); ctx.clip(); for (let c = z.c0; c <= z.c1; c++) { const x = z.ox + g.px(cols.start(c)), x2 = z.ox + g.px(cols.start(c + 1)); if (x2 <= x) { ctx.fillStyle = t.focus; ctx.fillRect(x - 2, 6, 1.5, hh - 12); ctx.fillRect(x + 0.5, 6, 1.5, hh - 12); continue; } const n = hitCol(c); if (n) { ctx.fillStyle = n === 2 ? t.accent : t.soft; ctx.fillRect(x, 0, x2 - x - 1, hh); } if (n === 2) { ctx.font = `600 ${size}px ${g.font}`; ctx.fillStyle = t.onAccent; if (x2 - x > 12) ctx.fillText(colName(c), (x + x2) / 2, hh / 2 + 4); } else if (x2 - x > 12) label(colName(c), (x + x2) / 2, hh / 2 + 4, n); ctx.fillStyle = t.line; ctx.fillRect(x2 - 1, 0, 1, hh); done.add(c); } ctx.restore(); }
  for (const z of g.zones) if (z.x === hw) { ctx.save(); ctx.beginPath(); ctx.rect(0, z.y, hw, z.h); ctx.clip(); for (let r = z.r0; r <= z.r1; r++) { const y = z.oy + g.px(rows.start(r)), y2 = z.oy + g.px(rows.start(r + 1)); if (y2 <= y) { if (rows.width(r + 1) || r === rows.count - 1) { ctx.fillStyle = t.focus; ctx.fillRect(6, y - 1.5, hw - 12, 1.5); } continue; } const n = hitRow(r); if (n) { ctx.fillStyle = n === 2 ? t.accent : t.soft; ctx.fillRect(0, y, hw, y2 - y - 1); } if (y2 - y > 9) { if (n === 2) { ctx.font = `600 ${size}px ${g.font}`; ctx.fillStyle = t.onAccent; ctx.fillText(String(r + 1), hw / 2, (y + y2) / 2 + 4); } else label(String(r + 1), hw / 2, (y + y2) / 2 + 4, n); } ctx.fillStyle = t.line; ctx.fillRect(0, y2 - 1, hw, 1); } ctx.restore(); }
  ctx.fillStyle = t.head; ctx.fillRect(0, 0, hw, hh); ctx.fillStyle = t.ink3; ctx.beginPath(); ctx.moveTo(hw - 6, hh - 14); ctx.lineTo(hw - 6, hh - 6); ctx.lineTo(hw - 14, hh - 6); ctx.fill(); ctx.fillStyle = t.edge; ctx.fillRect(0, hh - 1, Math.min(w, g.endX), 1); ctx.fillRect(hw - 1, 0, 1, Math.min(h, g.endY));
}
export { uiFont };
