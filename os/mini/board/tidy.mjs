// 整理：把一堆東西排整齊。只算位置，不寫資料。每一張照原來的樣子等比縮放，不裁、不變形。
import { size, around } from './pins.mjs';
const mid = (l) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1] || 0; };
/** 讀的順序：差不多高的算同一排，從左到右 */
export function reading(list) { const h = mid(list.map((b) => b.h)) || 1, rows = []; for (const b of [...list].sort((a, z) => a.y - b0(a) - (z.y - b0(z)))) { const r = rows.find((x) => Math.abs(x.y - (b.y - b0(b))) < h * .55); if (r) r.l.push(b); else rows.push({ y: b.y - b0(b), l: [b] }); } return rows.flatMap((r) => r.l.sort((a, z) => a.x - z.x)); }
const b0 = (b) => b.h / 2;
/** 縮放到這個寬 */
function wide(b, w) { const t = b.p.data.t, g = { w: Math.round(w), h: b.h, s: b.s }; if (t === 'note') g.h = Math.round(b.h * w / b.w); if (t === 'text') { g.s = Math.max(12, Math.round((b.s || 32) * w / b.w)); } const s = size(b.p, g); return { ...g, w: s.w, h: s.h, ...(t !== 'note' && { keep: 1 }) }; }
const out = (b, g, x, y) => [b.id, { x: Math.round(x), y: Math.round(y), r: 0, w: g.w, ...(b.p.data.t === 'note' && { h: g.h }), ...(b.p.data.t === 'text' && { s: g.s }) }, g];
/** how：grid 格狀、rows 一排一排、masonry 錯落。list：[{ id, p, x, y, w, h, s }]。回傳 Map(id → 新的位置) */
export function tidy(list, how, gap = 22) {
  const all = reading(list), n = all.length; if (!n) return new Map(); const was = around(list), W = Math.max(110, Math.min(280, mid(all.map((b) => b.w)))); let put = [];
  if (how === 'rows') {   // 每一排一樣高，像相簿
    const H = Math.max(110, Math.min(260, mid(all.map((b) => b.h)))), total = all.reduce((t, b) => t + b.w * H / b.h + gap, 0), line = Math.max(W, Math.sqrt(total * (H + gap) * 1.35)); let row = [], x = 0, y = 0;
    const flush = (last) => { if (!row.length) return; const free = row.reduce((t, b) => t + b.w / b.h, 0), hh = last ? Math.min(H, (line - gap * (row.length - 1)) / free) : (line - gap * (row.length - 1)) / free; let px = 0, tall = 0; for (const b of row) { const g = wide(b, hh * b.w / b.h); put.push(out(b, g, px + g.w / 2, y + g.h / 2)); px += g.w + gap; tall = Math.max(tall, g.h); } y += tall + gap; row = []; x = 0; };
    for (const b of all) { row.push(b); x += b.w * H / b.h + gap; if (x >= line) flush(false); } flush(true);
  } else if (how === 'masonry') {   // 一樣寬，哪一欄短就放哪一欄
    const sized = all.map((b) => [b, wide(b, W)]), sum = sized.reduce((t, [, g]) => t + g.h + gap, 0), cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(sum * 1.25 / (W + gap))))), tall = Array(cols).fill(0);
    for (const [b, g] of sized) { let c = 0; for (let i = 1; i < cols; i++) if (tall[i] < tall[c] - 1) c = i; put.push(out(b, g, c * (W + gap) + W / 2, tall[c] + g.h / 2)); tall[c] += g.h + gap; }
  } else {   // 格子一樣大，東西放在格子中間
    const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.2))), sized = all.map((b) => { const k = Math.min(W / b.w, W / b.h); return [b, wide(b, b.w * k)]; }); let y = 0;
    for (let i = 0; i < n; i += cols) { const row = sized.slice(i, i + cols), tall = Math.max(...row.map(([, g]) => g.h)); row.forEach(([b, g], c) => put.push(out(b, g, c * (W + gap) + W / 2, y + tall / 2))); y += tall + gap; }
  }
  const now = around(put.map(([, a, g]) => ({ ...a, h: g.h }))), dx = (was.l + was.r - now.l - now.r) / 2, dy = was.t - now.t;   // 留在原來的地方：上緣和左右中心不動
  return new Map(put.map(([id, a]) => [id, { ...a, x: Math.round(a.x + dx), y: Math.round(a.y + dy) }]));
}
