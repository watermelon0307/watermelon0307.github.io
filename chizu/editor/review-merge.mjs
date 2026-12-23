// 差異預覽的資料部分（純函式）：把兩個版本排成一段一段，再照每一段的選擇合回一份內容。
import { diffBlocks } from '../text/diff.mjs';

// 同一段只換了別的鍵（id、收合）不算改
const MINOR = new Set(['id', 'open', 'collapsed', 'nw', 'nh']);
/** → [{ kind:'same', rows } | { kind:'change', rows:[{ op, a, b, words, fields, moved }], n }]；n 是第幾處修改 */
export function hunksOf(before, after) {
  const rows = diffBlocks(before || [], after || []).map((r) => (r.op === 'edit' && !r.moved && !(r.words || []).some((w) => w.op !== 'same') && (r.fields || []).every((f) => MINOR.has(f)) ? { ...r, op: 'same' } : r)), out = [];
  let n = 0;
  const change = (list) => out.push({ kind: 'change', rows: list, n: n++ });
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].op === 'same') { const last = out[out.length - 1]; if (last?.kind === 'same') last.rows.push(rows[i]); else out.push({ kind: 'same', rows: [rows[i]] }); continue; }
    if (rows[i].op !== 'add' && rows[i].op !== 'del') { change([rows[i]]); continue; }
    let j = i; while (j < rows.length && (rows[j].op === 'add' || rows[j].op === 'del')) j++;
    const run = rows.slice(i, j), mixed = run.some((r) => r.op === 'add') && run.some((r) => r.op === 'del');
    // 有刪又有加：是整段重寫，要一起決定；只有加或只有刪：一塊一塊選，縮排在底下的跟著上面那塊
    if (mixed) change(run); else { let part = []; for (const r of run) { const b = r.b || r.a, top = part[0] && (part[0].b || part[0].a); if (part.length && (b.indent || 0) <= (top.indent || 0)) { change(part); part = []; } part.push(r); } change(part); }
    i = j - 1;
  }
  return out;
}
/** keep：要保留原本的那幾處（n 的集合）→ 區塊陣列 */
export function mergeHunks(hunks, keep = new Set(), before = []) {
  const out = [], back = [];
  for (const h of hunks) {
    if (h.kind === 'same') { out.push(...h.rows.map((r) => r.a || r.b)); continue; }
    const old = keep.has(h.n);
    for (const r of h.rows) {
      if (r.op === 'add') { if (!old) out.push(r.b); } else if (r.op === 'del') { if (old) out.push(r.a); } else if (!old) out.push({ ...r.b, id: r.a?.id || r.b.id }); else if (r.op === 'move' || r.moved) back.push(r.a); else out.push(r.a);
    }
  }
  // 不要搬動的那幾塊放回原本前一塊的後面
  for (const a of back) { const i = before.findIndex((b) => b.id === a.id), prev = before.slice(0, i).reverse().find((b) => out.some((x) => x.id === b.id)); out.splice(prev ? out.findIndex((x) => x.id === prev.id) + 1 : 0, 0, a); }
  return out;
}
export const countOf = (hunks) => hunks.filter((h) => h.kind === 'change').length;
export const textRows = (text) => String(text ?? '').replace(/\r\n?/g, '\n').split('\n').map((content, i) => ({ id: 'l' + i, type: 'paragraph', content, indent: 0 }));
