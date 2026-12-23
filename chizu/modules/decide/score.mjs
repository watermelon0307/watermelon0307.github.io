// 決策室的算分：加權總分，以及「哪一項的比重變了，第一名會換人」。
export const MAX = 5;
/** 每個選項的總分（0–100）與各項貢獻。沒打分的那格不算，full 說明是不是都打完了 */
export function totals(options, criteria, scores = {}, weightOf = (c) => c.weight ?? 3) {
  return options.map((o) => { const got = criteria.map((c) => ({ id: c.id, w: weightOf(c), s: scores[o.id]?.[c.id] })), done = got.filter((x) => x.s > 0), sum = done.reduce((a, x) => a + x.w, 0); return { id: o.id, name: o.name, full: criteria.length > 0 && done.length === criteria.length, total: sum ? (done.reduce((a, x) => a + x.w * x.s, 0) / (sum * MAX)) * 100 : null, parts: got.map((x) => ({ id: x.id, value: x.s > 0 && sum ? ((x.w * x.s) / (sum * MAX)) * 100 : 0 })) }; });
}
const best = (l) => l.filter((x) => x.total !== null).reduce((a, x) => (!a || x.total > a.total + 1e-9 ? x : a), null);
export const winner = (...a) => best(totals(...a));
export function gap(list) { const l = list.filter((x) => x.total !== null).sort((a, b) => b.total - a.total); return l.length > 1 ? l[0].total - l[1].total : null; }
/** 一項在意的事從「完全不管」到「最重要」，每一段是誰贏。flip 是離現在最近、會讓結果改變的比重 */
export function sensitivity(options, criteria, scores, step = 0.05) {
  const now = winner(options, criteria, scores)?.id; if (!now) return [];
  return criteria.map((c) => {
    const segments = []; let flip = null; const at = c.weight ?? 3; for (let i = 0; i <= Math.round(MAX / step); i++) { const w = +(i * step).toFixed(4), x = winner(options, criteria, scores, (k) => (k.id === c.id ? w : k.weight ?? 3)); if (!x) continue; const last = segments.at(-1); if (last?.id === x.id) last.to = w; else segments.push({ id: x.id, name: x.name, from: last ? last.to : w, to: w }); if (x.id !== now && (!flip || Math.abs(w - at) < Math.abs(flip.weight - at))) flip = { weight: w, id: x.id, name: x.name, up: w > at }; }
    return { id: c.id, name: c.name, weight: at, segments, flip };
  });
}
