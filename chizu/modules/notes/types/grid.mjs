// 資料表的計算：table 區塊 ↔ 試算表。值存在 rows（所以匯出、搜尋都看得到算好的數字），公式原文存在 formulas。純函式。
import { Book, cellName, colName } from '../../../calc/sheet.mjs';
import { inlineText } from '../../../fmt/blocks.mjs';
import { cellText } from '../../../editor/blocks/table-ops.mjs';
export { colName, cellName };
export const sizeOf = (t) => ({ rows: Math.max(1, t.rows?.length || 0), cols: Math.max(1, ...(t.rows || [[]]).map((r) => r.length)) });
/** 區塊 → 可以算的一張表 */
export function load(t) { const s = new Book(null).sheets[0], { rows, cols } = sizeOf(t), out = []; for (let r = 0; r < rows; r++) { const line = []; for (let c = 0; c < cols; c++) line.push(t.formulas?.[cellName(r, c)] ?? inlineText(t.rows[r]?.[c] || '')); out.push(line); } s.setMany('A1', out); return s; }
export const rawAt = (s, r, c) => { const v = s.get(cellName(r, c)); return v === null || v === undefined ? '' : String(v); };
export const showAt = (s, r, c) => { const v = rawAt(s, r, c); return v[0] === '=' ? s.display(cellName(r, c)) : v; };
/** 算完寫回區塊要改的欄位 */
export function dump(s, rows, cols) { const formulas = {}, out = []; for (let r = 0; r < rows; r++) { const line = []; for (let c = 0; c < cols; c++) { const v = rawAt(s, r, c); if (v[0] === '=') formulas[cellName(r, c)] = v; line.push(cellText(showAt(s, r, c))); } out.push(line); } return { rows: out, formulas: Object.keys(formulas).length ? formulas : undefined }; }
export const setCells = (t, r, c, cells) => { const s = load(t), size = sizeOf(t), w = Math.max(...cells.map((l) => l.length)); s.setMany(cellName(r, c), cells); return dump(s, Math.max(size.rows, r + cells.length), Math.max(size.cols, c + w)); };
// at 從 0 算起；引擎的列號從 1、欄用字母，在這裡換算
export function lines(t, op, at, n = 1) { const s = load(t), z = sizeOf(t); if (op === 'addRow') { s.insertRows(at + 1, n); z.rows += n; } if (op === 'delRow') { s.deleteRows(at + 1, n); z.rows = Math.max(1, z.rows - n); } if (op === 'addCol') { s.insertCols(colName(at), n); z.cols += n; } if (op === 'delCol') { s.deleteCols(colName(at), n); z.cols = Math.max(1, z.cols - n); } return dump(s, z.rows, z.cols); }
const num = (v) => { const s = String(v).trim().replace(/^(?:NT\$|US\$|HK\$|[$¥€£])\s*/, '').replace(/,/g, ''); return /^[-+]?\d+(?:\.\d+)?%?$/.test(s) ? parseFloat(s) / (s.endsWith('%') ? 100 : 1) : null; };
/** 依一欄排序：標題列不動。都是數字照大小，不然照筆畫注音的順序；空白永遠在最後 */
export function sortBy(t, col, down) {
  const s = load(t), z = sizeOf(t), from = t.header ? 1 : 0, key = [], all = []; for (let r = from; r < z.rows; r++) { all.push(Array.from({ length: z.cols }, (_, c) => rawAt(s, r, c))); key.push(showAt(s, r, col).trim()); }
  if (all.some((l) => l.some((v) => v[0] === '='))) { s.sort(`A${from + 1}:${cellName(z.rows - 1, z.cols - 1)}`, [{ col: colName(col), desc: down }]); return dump(s, z.rows, z.cols); }
  const nums = key.filter(Boolean).every((k) => num(k) !== null), order = all.map((_, i) => i).sort((a, b) => (!key[a] || !key[b] ? (key[a] ? -1 : key[b] ? 1 : a - b) : (nums ? num(key[a]) - num(key[b]) : key[a].localeCompare(key[b], 'zh-Hant', { numeric: true })) * (down ? -1 : 1) || a - b));
  s.setMany(cellName(from, 0), order.map((i) => all[i])); return dump(s, z.rows, z.cols);
}
/** 選到的格子：幾格、加總、平均（有數字才給） */
export function sums(s, a) { let n = 0, total = 0, filled = 0; for (let r = a.r1; r <= a.r2; r++) for (let c = a.c1; c <= a.c2; c++) { const v = showAt(s, r, c); if (!v.trim()) continue; filled++; const x = num(v); if (x !== null) { n++; total += x; } } return { filled, n, total: Math.round(total * 1e6) / 1e6, mean: n ? Math.round((total / n) * 1e4) / 1e4 : 0 }; }
export const isNum = (v) => num(v) !== null;
