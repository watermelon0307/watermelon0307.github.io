// 比較的資料部分（純函式）：排成左右兩欄。搬走的段落在原本的位置留一個影子，才看得出是從哪裡搬到哪裡。
import { hunksOf, mergeHunks } from '../../editor/review-merge.mjs';

const moved = (r) => r.op === 'move' || r.moved, kindOf = (rows) => (rows.every((r) => r.op === 'add') ? 'add' : rows.every((r) => r.op === 'del') ? 'del' : rows.length === 1 && moved(rows[0]) ? 'move' : 'edit');
/** → { rows:[{ same, a, b } | { n, type:'add'|'del'|'edit'|'move', rows } | { ghost, n, a }], hunks, total } */
export function pairsOf(before, after) {
  const hunks = hunksOf(before, after), out = []; for (const h of hunks) if (h.kind === 'same') h.rows.forEach((r) => out.push({ same: true, a: r.a || r.b, b: r.b || r.a })); else out.push({ n: h.n, type: kindOf(h.rows), rows: h.rows });
  const holds = (x, id) => (x.same ? x.a.id === id : !x.ghost && x.rows.some((r) => r.a?.id === id && !moved(r)));
  for (const h of hunks) if (h.kind === 'change') for (const r of h.rows) if (moved(r) && r.a) { let at = -1; for (let k = before.findIndex((b) => b.id === r.a.id) - 1; k >= 0 && at < 0; k--) at = out.findIndex((x) => holds(x, before[k].id)); out.splice(at + 1, 0, { ghost: true, n: h.n, a: r.a }); }
  return { rows: out, hunks, total: hunks.filter((h) => h.kind === 'change').length };
}
/** keep：要留原本的那幾處 */
export const merged = (pairs, keep, before) => mergeHunks(pairs.hunks, keep, before);
export const countKinds = (pairs) => pairs.rows.reduce((o, x) => { if (x.type) o[x.type] = (o[x.type] || 0) + 1; return o; }, {});
export const sayKinds = (c) => [['add', '加了'], ['del', '刪了'], ['edit', '改了'], ['move', '搬動']].filter(([k]) => c[k]).map(([k, w]) => `${w} ${c[k]} 段`).join('、');
/** 一樣的段落太多就收起來，前後各留一段 */
export function folded(rows, open = new Set()) {
  const out = []; for (let i = 0; i < rows.length; i++) { if (!rows[i].same) { out.push(rows[i]); continue; } let j = i; while (j < rows.length && rows[j].same) j++; const run = rows.slice(i, j), a = i ? 1 : 0, z = j < rows.length ? 1 : 0; if (run.length <= a + z + 2 || open.has(i)) out.push(...run); else out.push(...run.slice(0, a), { fold: i, count: run.length - a - z }, ...run.slice(run.length - z)); i = j - 1; }
  return out;
}
