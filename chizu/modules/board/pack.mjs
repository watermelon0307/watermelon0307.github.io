// 自動排列（純函式）：把大小不一的圖排得又緊又整齊。items：[{ id, w, h }]，回傳 Map(id → { x, y, w, h })，左上角從 0,0 開始。
export const PACKS = [{ v: 'rows', label: '一樣高', icon: 'rows-3' }, { v: 'cols', label: '一樣寬', icon: 'columns-3' }, { v: 'keep', label: '不改大小', icon: 'layout-dashboard' }];
const r1 = (v) => Math.round(v * 10) / 10, areaOf = (l) => l.reduce((n, i) => n + i.w * i.h, 0);

/** 一列一列填滿：每列等高、左右切齊。最後一列太少時不硬撐大 */
function rows(items, gap, ratio) {
  const ar = items.map((i) => i.w / i.h), high = Math.sqrt(areaOf(items) / items.length), all = ar.reduce((a, b) => a + b, 0); let best = null;
  for (let n = 1; n <= Math.min(items.length, 40); n++) {
    // 照順序切成 n 列，每列的寬高比盡量一樣
    const want = all / n, cut = []; let row = [], sum = 0, left = all; ar.forEach((a, i) => { const rest = n - cut.length, goal = left / rest; if (row.length && rest > 1 && Math.abs(sum - goal) <= Math.abs(sum + a - goal)) { cut.push(row); left -= sum; row = []; sum = 0; } row.push(i); sum += a; }); cut.push(row);
    const W = want * high, hs = cut.map((l) => (W - gap * (l.length - 1)) / l.reduce((s, i) => s + ar[i], 0)), H = hs.reduce((a, b) => a + b, 0) + gap * (cut.length - 1), even = Math.max(...hs) / Math.min(...hs), score = Math.abs(Math.log(W / H / ratio)) + Math.log(even) * 0.5 + (Math.min(...hs) <= 0 ? 99 : 0); if (!best || score < best.score) best = { score, cut, hs };
  }
  const out = new Map(); let y = 0; best.cut.forEach((l, k) => { let x = 0; for (const i of l) { const w = ar[i] * best.hs[k]; out.set(items[i].id, { x: r1(x), y: r1(y), w: r1(w), h: r1(best.hs[k]) }); x += w + gap; } y += best.hs[k] + gap; }); return out;
}
/** 一欄一欄：每欄等寬，下一張放到最短的那一欄 */
function cols(items, gap, ratio) {
  const n = Math.max(1, Math.min(items.length, Math.round(Math.sqrt(items.reduce((s, i) => s + i.h / i.w, 0) * ratio)))), w = Math.sqrt(areaOf(items) / items.length), high = Array(n).fill(0), out = new Map();
  for (const i of items) { const c = high.indexOf(Math.min(...high)), h = (w * i.h) / i.w; out.set(i.id, { x: r1(c * (w + gap)), y: r1(high[c]), w: r1(w), h: r1(h) }); high[c] += h + gap; } return out;
}
/** 大小不動，像拼圖一樣塞：大的先放，每張找最低、最靠左又放得下的地方 */
function keep(items, gap, ratio) {
  const wide = Math.max(...items.map((i) => i.w), Math.sqrt(items.reduce((n, i) => n + (i.w + gap) * (i.h + gap), 0) * ratio * 1.08)), out = new Map(); let line = [{ x: 0, y: 0, w: wide + gap }];
  for (const i of [...items].sort((a, b) => b.h - a.h || b.w - a.w)) {
    const w = i.w + gap, h = i.h + gap; let best = null;
    line.forEach((s, k) => { if (s.x + w > wide + gap + 0.01) return; let y = 0, left = w; for (let j = k; left > 0.01 && j < line.length; j++) { y = Math.max(y, line[j].y); left -= line[j].w; } if (left <= 0.01 && (!best || y < best.y - 0.01)) best = { x: s.x, y }; });
    out.set(i.id, { x: r1(best.x), y: r1(best.y), w: i.w, h: i.h });
    const a = best.x, b = a + w, next = []; for (const s of line) { const e = s.x + s.w; if (e <= a || s.x >= b) { next.push(s); continue; } if (s.x < a) next.push({ x: s.x, y: s.y, w: a - s.x }); if (e > b) next.push({ x: b, y: s.y, w: e - b }); } next.push({ x: a, y: best.y + h, w }); line = next.sort((p, q) => p.x - q.x);
  }
  return out;
}
export function pack(items, { mode = 'rows', gap = 12, ratio = 1.5 } = {}) { const l = items.filter((i) => i.w > 0 && i.h > 0); return l.length ? ({ rows, cols, keep }[mode] || rows)(l, gap, ratio) : new Map(); }
export function sizeOf(spots) { let w = 0, h = 0; for (const s of spots.values()) { w = Math.max(w, s.x + s.w); h = Math.max(h, s.y + s.h); } return { w, h }; }

/** 分好的每一堆各自排緊，再把堆排在一起。回傳 { spots, frames:[{ title, ids, x, y, w, h }] } */
export function packGroups(groups, sizeById, { mode = 'rows', gap = 12, ratio = 1.5 } = {}) {
  const HEAD = 44, EDGE = 16, made = groups.filter((g) => g.ids.length).map((g) => { const at = pack(g.ids.map((id) => ({ id, ...sizeById(id) })), { mode, gap, ratio: Math.min(2.2, Math.max(0.9, g.ids.length / 2.4)) }), s = sizeOf(at); return { ...g, at, w: s.w + EDGE * 2, h: s.h + HEAD + EDGE }; });
  const place = keep(made.map((g, i) => ({ id: i, w: g.w, h: g.h })), 48, ratio), spots = new Map(), frames = made.map((g, i) => { const p = place.get(i); for (const [id, s] of g.at) spots.set(id, { ...s, x: r1(p.x + EDGE + s.x), y: r1(p.y + HEAD + s.y) }); return { title: g.title, ids: g.ids, x: p.x, y: p.y, w: r1(g.w), h: r1(g.h) }; }); return { spots, frames };
}
