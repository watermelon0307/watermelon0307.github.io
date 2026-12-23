// 照片自動排版：給幾張照片的長寬比和一塊範圍，排出每一張的位置。1～9 張都排得滿，盡量不裁到人。
import { rng, f } from './draw.mjs';

export const COLLAGES = [{ id: 'rows', name: '整齊' }, { id: 'hero', name: '一大幾小' }, { id: 'columns', name: '直排' }, { id: 'scatter', name: '隨手貼' }, { id: 'strip', name: '底片' }, { id: 'album', name: '相角' }];
export const AREAS = [['full', '整頁', [22, 26, 356, 508]], ['top', '上半', [22, 26, 356, 300]], ['bottom', '下半', [22, 236, 356, 300]], ['mid', '中間', [30, 130, 340, 300]]];
const sum = (a) => a.reduce((x, y) => x + y, 0);
/** 一列一列排：試每一種分法，選最接近這塊範圍的，照片裁得最少 */
function rows(rs, [x, y, w, h], gap) {
  const n = rs.length; let best = null;
  for (let m = 0; m < 1 << (n - 1); m++) {
    const list = [[0]]; for (let i = 1; i < n; i++) if ((m >> (i - 1)) & 1) list.push([i]); else list.at(-1).push(i);
    const hs = list.map((r) => (w - gap * (r.length - 1)) / sum(r.map((i) => rs[i]))), all = sum(hs), room = h - gap * (list.length - 1), cost = Math.abs(Math.log(all / room)) + 0.3 * Math.log(Math.max(...hs) / Math.min(...hs));
    if (room > 20 * list.length && (!best || cost < best.cost)) best = { cost, list, hs, k: room / all };
  }
  // 照片很少又很扁時不硬撐到滿，置中就好
  const k = Math.min(best.k, 1.45), used = sum(best.hs) * k + gap * (best.list.length - 1); let top = y + (h - used) / 2; const out = [];
  best.list.forEach((r, j) => { const hh = best.hs[j] * k, wide = w - gap * (r.length - 1), t = sum(r.map((i) => rs[i])); let left = x; for (const i of r) { const ww = (wide * rs[i]) / t; out[i] = { x: left, y: top, w: ww, h: hh }; left += ww + gap; } top += hh + gap; });
  return out;
}
function hero(rs, [x, y, w, h], gap) {
  if (rs.length < 3) return rows(rs, [x, y, w, h], gap); const rest = rs.slice(1), side = rs[0] < 0.9 && w > 260 && rest.length < 5;
  if (side) { const a = Math.min(w * 0.64, h * 0.8); return [{ x, y, w: a, h }, ...columns(rest, [x + a + gap, y, w - a - gap, h], gap, 1)]; }
  const big = Math.min(h * 0.64, w / Math.max(0.9, rs[0])); return [{ x, y, w, h: big }, ...rows(rest, [x, y + big + gap, w, h - big - gap], gap).map((p) => p)];
}
function columns(rs, [x, y, w, h], gap, force) {
  const n = rs.length, c = force || (n < 2 ? 1 : n < 7 ? 2 : 3), cw = (w - gap * (c - 1)) / c, cols = Array.from({ length: c }, () => []), tall = Array(c).fill(0);
  rs.forEach((r, i) => { const j = tall.indexOf(Math.min(...tall)); cols[j].push(i); tall[j] += cw / r + gap; }); const out = [];
  cols.forEach((list, j) => { if (!list.length) return; const hs = list.map((i) => cw / rs[i]), k = Math.min(1.6, (h - gap * (list.length - 1)) / sum(hs)); let top = y + (h - sum(hs) * k - gap * (list.length - 1)) / 2; list.forEach((i, m) => { out[i] = { x: x + j * (cw + gap), y: top, w: cw, h: hs[m] * k }; top += hs[m] * k + gap; }); });
  return out;
}
const cells = (n, w, h) => { let c = Math.max(1, Math.round(Math.sqrt((n * w) / h))); if (n === 2) c = w > h ? 2 : 1; const r = Math.ceil(n / c); return { c, r }; };
function grid(rs, [x, y, w, h], fn) { const n = rs.length, { c, r } = cells(n, w, h), cw = w / c, ch = h / r; return rs.map((ratio, i) => { const row = Math.floor(i / c), inRow = row === r - 1 ? n - c * (r - 1) : c, off = ((c - inRow) * cw) / 2; return fn(x + off + ((i % c) + 0.5) * cw, y + (row + 0.5) * ch, cw, ch, ratio, i); }); }
function scatter(rs, box, seed) {
  const r = rng(seed + 11); return grid(rs, box, (cx, cy, cw, ch, ratio) => { const s = Math.min(cw * 1.14, ch * 1.06, 220), rr = Math.min(1.25, Math.max(0.8, ratio)), w = rr >= 1 ? s : s * rr, h = w / rr + w * 0.16; return { x: cx - w / 2 + (r() - 0.5) * cw * 0.12, y: cy - h / 2 + (r() - 0.5) * ch * 0.1, w, h, r: f((r() - 0.5) * 11), frame: 'polaroid' }; });
}
function strip(rs, box) { return grid(rs, box, (cx, cy, cw, ch) => { const w = Math.min(cw - 8, (ch - 8) * 1.42), h = w / 1.42; return { x: cx - w / 2, y: cy - h / 2, w, h, frame: 'film' }; }); }
function album(rs, box) { return grid(rs, box, (cx, cy, cw, ch, ratio) => { const rr = Math.min(1.5, Math.max(0.67, ratio)), w = Math.min(cw - 22, (ch - 22) * rr), h = w / rr; return { x: cx - w / 2, y: cy - h / 2, w, h, frame: 'corner' }; }); }
/** photos：[{iw,ih}]；box：[x,y,w,h]。回傳同樣順序的 { x,y,w,h,r,frame } */
export function arrange(id, photos, box, { gap = 6, seed = 1, frame } = {}) {
  const rs = photos.map((p) => Math.min(2.4, Math.max(0.42, (p.iw || 4) / (p.ih || 3)))); if (!rs.length) return [];
  const list = { rows, hero, columns }[id]?.(rs, box, gap) || { scatter, strip, album }[id]?.(rs, box, seed) || rows(rs, box, gap);
  return list.map((p) => ({ x: f(p.x), y: f(p.y), w: f(p.w), h: f(p.h), r: p.r || 0, frame: p.frame || frame || 'none' }));
}
