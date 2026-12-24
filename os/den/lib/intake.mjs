// 辨識出來的一列列 → 對照表：已經有的比一比會改什麼，新的補上預設，最後變成要送出去的東西。沒有畫面，node 裡就能測。
import { stateName, unitName, unitOf, num, stars, dayText } from './base.mjs';
import { settle } from './parse.mjs';
import { keyOf, keysOf } from './key.mjs';

const RANK = { want: 0, hold: 1, drop: 1, doing: 2, done: 3 };
/** 沒寫的才補；寫了而且不一樣的才改。回傳 { patch, diff:['12 → 15 集'], back }；back＝看起來是比較舊的資料，預設不改 */
export function compare(row, old) {
  const patch = {}, diff = [], more = []; let back = false; const unit = row.unit || old.unit;
  if (row.state && row.state !== old.state) { patch.state = row.state; diff.push(stateName(old.state, old.kind) + ' → ' + stateName(row.state, old.kind)); if (RANK[row.state] < RANK[old.state]) back = true; }
  if (row.total > 0 && row.total !== old.total && (!old.total || row.total > old.total)) { patch.total = row.total; if (!row.progress || row.progress === old.progress) diff.push('共 ' + num(row.total) + ' ' + unitName({ ...old, unit })); }
  if (row.progress > 0 && row.progress !== old.progress && !(old.state === 'done' && row.state !== 'done' && old.progress >= row.progress)) { patch.progress = old.total && !patch.total ? Math.min(old.total, row.progress) : row.progress; if (patch.progress === old.progress) delete patch.progress; else { if (!old.progress && row.unit && row.unit !== old.unit) { patch.unit = row.unit; if (row.unit_name) patch.unit_name = row.unit_name; } diff.push(num(old.progress || 0) + ' → ' + num(patch.progress) + ' ' + unitName({ ...old, ...patch })); if (patch.progress < (old.progress || 0)) back = true; } }
  if (row.rating && row.rating !== old.rating) { patch.rating = row.rating; diff.push(old.rating ? stars(old.rating) + ' → ' + stars(row.rating) + ' 顆星' : stars(row.rating) + ' 顆星'); }
  if (row.again > (old.again || 0)) { patch.again = row.again; more.push('重看'); }
  for (const [k, name] of [['finished', '看完的日子'], ['started', '開始的日子'], ['alt', '別名'], ['year', '年份'], ['creator', '作者'], ['link', '連結'], ['say', '短評']]) if (row[k] && !old[k] && !(k === 'finished' && (patch.state || old.state) !== 'done')) { patch[k] = row[k]; more.push(name); }
  const tags = (row.tags || []).filter((t) => !(old.tags || []).includes(t)); if (tags.length && (old.tags || []).length < 12) { patch.tags = [...(old.tags || []), ...tags].slice(0, 12); more.push('標籤'); }
  if (more.length) diff.push('補上' + more.join('、')); return { patch, diff, back };
}
/** 寫簡稱的：「芙莉蓮」就是坑單裡的《葬送的芙莉蓮》。只認得出唯一一部的時候；名字比較長的多半是續作，不算 */
export function shortFor(w, all) {
  const k = keyOf(w.title); if (!k || (/[^\x00-\x7f]/.test(k) ? [...k].length < 2 : k.length < 4)) return null;
  let hit = all.filter((x) => (!w.kind || x.kind === w.kind) && keysOf(x).some((y) => y !== k && y.includes(k))); if (hit.length > 1 && w.progress) hit = hit.filter((x) => x.state === 'doing'); return hit.length === 1 ? hit[0] : null;
}
/** 一批辨識結果 → 對照表。find(row)＝坑單裡同名的那幾部；id()＝產生編號；all＝整份坑單，拿來認簡稱 */
export function intake(rows, find, id, all = []) {
  return rows.map((w) => { const { raw = '', sure = 1, why = [], ...rest } = w, same = find(w).find((x) => !w.kind || x.kind === w.kind), guess = same ? null : shortFor(w, all); return match({ id: id(), w: rest, raw, sure: guess ? Math.min(sure, 0.5) : sure, why, on: true, own: false, guess: !!guess }, same || guess, true); }).map((x) => { if (!x.near && x.why.includes('talk')) x.on = false; return x; });
}
/** 對上坑單裡的那一部（或改成「另一部」）；first＝第一次決定要不要勾 */
export function match(x, near, first) {
  x.near = near?.id || null; if (!near) { x.patch = null; x.diff = []; x.same = false; if (first) x.on = true; return x; }
  const { patch, diff, back } = compare(x.w, near); x.patch = patch; x.diff = diff; x.same = !diff.length; if (first || x.same) x.on = !x.same && !back; return x;
}
/** 勾起來的那些 → 要送的一批。own＝就算同名也當成另一部 */
export function ready(list, d) {
  return list.filter((x) => x.on && (x.own || !x.same)).map((x) => { if (x.near && !x.own) return { id: x.near, ...x.patch };
    const w = settle(x.w, d), out = { id: x.id, title: w.title, kind: w.kind, state: w.state, unit: w.unit || unitOf(w.kind) }; for (const k of ['alt', 'year', 'creator', 'progress', 'total', 'unit_name', 'rating', 'started', 'finished', 'again', 'link', 'say', 'cover', 'art', 'private']) if (w[k]) out[k] = w[k]; for (const k of ['tags', 'roles']) if (w[k]?.length) out[k] = w[k];
    if (out.state === 'done' && out.total && !out.progress) out.progress = out.total; if (x.own) out.dup = true; return out; });
}
/** 一列的說明：在看，12／28 集，2024 年 3 月 */
export const facts = (w) => [w.finished && w.state !== 'want' && dayText(w.finished), w.year && !w.finished && w.year + ' 年', w.creator].filter(Boolean);
