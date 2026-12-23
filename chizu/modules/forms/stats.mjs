// 把一題的回答整理成一張圖要的數字。純函式：畫圖、匯出、芝芝回答「大家怎麼說」都用這一份。
import { isBlank, isPick, isMany, pickIds, pickName, scaleOf, numberText, textOf } from './fill/logic.mjs';
const listOf = (v) => (isBlank(v) ? [] : Array.isArray(v) ? v : [v]);
const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const middle = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const NICE = [1, 2, 2.5, 5, 10];
/** 數字分組：組距取好讀的數（1、2、2.5、5、10 的倍數） */
export function bins(list, want = 8) {
  const lo = Math.min(...list), hi = Math.max(...list); if (lo === hi) return [{ from: lo, to: lo, count: list.length }]; const whole = list.every(Number.isInteger); if (whole && hi - lo < 10) return Array.from({ length: hi - lo + 1 }, (_, i) => ({ from: lo + i, to: lo + i, count: list.filter((v) => v === lo + i).length }));
  const raw = (hi - lo) / want, unit = 10 ** Math.floor(Math.log10(raw)), step = Math.max(whole ? 1 : 0, NICE.map((n) => n * unit).find((n) => n >= raw)), start = Math.floor(lo / step) * step, out = []; for (let a = start; a <= hi; a += step) { const from = +a.toFixed(6), to = +(a + step).toFixed(6); out.push({ from, to, count: list.filter((v) => v >= from && v < to).length }); } return out;
}
const others = (q, rows) => rows.flatMap((r) => listOf(r.answers[q.id]).filter((x) => x && typeof x === 'object' && x.other?.trim()).map((x) => ({ text: x.other.trim(), who: r.title, id: r.id })));
export function statOf(q, rows) {
  const got = rows.filter((r) => !isBlank(r.answers[q.id])), n = got.length, base = { q, n, total: rows.length }; if (!n) return { ...base, kind: 'none' }; const val = (r) => r.answers[q.id];
  if (isPick(q)) {
    const list = [...(q.options || []).map((o, i) => ({ id: o.id, name: o.name || `第 ${i + 1} 個`, img: o.img })), ...(q.other ? [{ id: 'other', name: q.otherName || '其他' }] : [])].map((o) => { const count = got.filter((r) => pickIds(val(r)).includes(o.id)).length; return { ...o, count, share: count / n }; });
    return { ...base, kind: 'choice', many: isMany(q), items: list, others: others(q, got) };
  }
  if (q.type === 'rating' || q.type === 'scale') { const v = got.map(val), steps = q.type === 'rating' ? Array.from({ length: q.max || 5 }, (_, i) => i + 1) : scaleOf(q), nps = q.type === 'scale' && q.from === 0 && q.to === 10 ? { up: v.filter((x) => x >= 9).length / n, down: v.filter((x) => x <= 6).length / n } : null; return { ...base, kind: 'scale', mean: mean(v), max: steps.at(-1), items: steps.map((s) => ({ id: s, name: String(s), count: v.filter((x) => x === s).length })), nps: nps && Math.round((nps.up - nps.down) * 100) }; }
  if (q.type === 'number' || q.type === 'slider' || (q.type === 'calc' && got.every((r) => typeof val(r) === 'number'))) { const v = got.map(val).filter((x) => typeof x === 'number'); return v.length ? { ...base, kind: 'number', mean: mean(v), middle: middle(v), min: Math.min(...v), max: Math.max(...v), sum: v.reduce((a, b) => a + b, 0), bins: bins(v) } : { ...base, kind: 'none' }; }
  if (q.type === 'matrix') { const cols = q.cols || []; return { ...base, kind: 'matrix', cols, rows: (q.rows || []).map((r) => { const a = got.map((x) => listOf(val(x)[r.id])).filter((l) => l.length); return { id: r.id, name: r.name, n: a.length, counts: cols.map((c) => a.filter((l) => l.includes(c.id)).length) }; }) }; }
  if (q.type === 'rank') { const size = (q.options || []).length; return { ...base, kind: 'rank', items: (q.options || []).map((o) => { const at = got.map((r) => val(r).indexOf(o.id)).filter((i) => i >= 0); return { id: o.id, name: o.name, first: at.filter((i) => i === 0).length, picked: at.length, avg: at.length ? mean(at) + 1 : null, score: at.reduce((s, i) => s + size - i, 0) / n }; }).sort((a, b) => b.score - a.score) }; }
  if (q.type === 'date') { const m = new Map(); for (const r of got) { const k = q.want === 'time' ? String(val(r)).slice(0, 2) + ':00' : String(val(r)).slice(0, 10); m.set(k, (m.get(k) || 0) + 1); } return { ...base, kind: 'date', items: [...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, count]) => ({ id, name: id, count })) }; }
  if (q.type === 'file' || q.type === 'sign') return { ...base, kind: 'files', items: got.flatMap((r) => (q.type === 'sign' ? val(r).images || [] : val(r)).map((f) => ({ ...f, who: r.title, id: r.id }))) };
  return { ...base, kind: 'text', items: got.map((r) => ({ id: r.id, who: r.title, text: textOf(q, val(r)), at: r.at })) };
}
/** 依另一題分開看：→ [{ id, name, rows }]，複選題的人會出現在好幾組 */
export function splitBy(by, rows) { const all = [...(by.options || []).map((o) => ({ id: o.id, name: o.name })), ...(by.other ? [{ id: 'other', name: by.otherName || '其他' }] : [])]; return all.map((g) => ({ ...g, rows: rows.filter((r) => pickIds(r.answers[by.id]).includes(g.id)) })).filter((g) => g.rows.length); }
/** 一句話說完一題的結果，給芝芝和圖的標題用 */
export function sayOf(s) {
  const { q } = s; if (s.kind === 'none') return '還沒有人回答'; const pct = (x) => Math.round(x * 100) + '%';
  if (s.kind === 'choice') { const l = [...s.items].sort((a, b) => b.count - a.count), top = l.filter((x) => x.count === l[0].count); return top.length > 1 ? `${top.slice(0, 3).map((x) => x.name).join('、')}一樣多，各 ${l[0].count} 人` : `最多人選「${l[0].name}」（${pct(l[0].share)}）`; }
  if (s.kind === 'scale') return `平均 ${s.mean.toFixed(1)}${q.type === 'rating' ? ` / ${s.max}` : ''}${s.nps != null ? `，淨推薦值 ${s.nps > 0 ? '+' : ''}${s.nps}` : ''}`;
  if (s.kind === 'number') return `平均 ${numberText({ ...q, digits: undefined }, +s.mean.toFixed(1))}，合計 ${numberText({ ...q, digits: undefined }, +s.sum.toFixed(2))}`;
  if (s.kind === 'matrix') return s.rows.filter((r) => r.n).map((r) => { const i = r.counts.indexOf(Math.max(...r.counts)); return `${r.name}多半是「${s.cols[i]?.name}」`; }).slice(0, 3).join('，');
  if (s.kind === 'rank') return `第一名是「${s.items[0].name}」`; if (s.kind === 'date') { const t = [...s.items].sort((a, b) => b.count - a.count)[0]; return `最多人填 ${t.name}（${t.count} 人）`; }
  return s.kind === 'files' ? `收到 ${s.items.length} 個檔案` : `${s.n} 則回答`;
}
export { pickName };
