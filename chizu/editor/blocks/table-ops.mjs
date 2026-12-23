// 表格的資料動作（純函式）：每個都回傳要改的欄位 { rows, align, widths }，直接交給 update。
import { parseDelimited } from '../../calc/csv.mjs';
import { inlineText } from '../../fmt/blocks.mjs';
import { textRun, writeInline } from '../inline.mjs';

const fill = (n, v) => Array.from({ length: n }, () => v);
export const colsOf = (b) => Math.max(1, ...(b.rows || []).map((r) => r.length));
/** 每一列補成一樣長，後面才不用一直檢查 */
export function square(b) { const n = colsOf(b), pad = (a, v) => [...(a || []).slice(0, n), ...fill(Math.max(0, n - (a || []).length), v)]; return { rows: (b.rows?.length ? b.rows : [['']]).map((r) => pad(r, '')), align: pad(b.align, ''), widths: pad(b.widths, 0) }; }
const at = (a, i, ...x) => [...a.slice(0, i), ...x, ...a.slice(i)], cut = (a, i) => a.filter((_, j) => j !== i);
const swap = (a, i, j) => { const n = a.slice(); [n[i], n[j]] = [n[j], n[i]]; return n; };

export const addRow = (b, i) => { const t = square(b); return { ...t, rows: at(t.rows, i, fill(t.rows[0].length, '')) }; };
export const copyRow = (b, i) => { const t = square(b); return { ...t, rows: at(t.rows, i + 1, t.rows[i].slice()) }; };
export const dropRow = (b, i) => { const t = square(b); return { ...t, rows: t.rows.length > 1 ? cut(t.rows, i) : [fill(t.rows[0].length, '')] }; };
export const moveRow = (b, i, d) => { const t = square(b); return t.rows[i + d] ? { ...t, rows: swap(t.rows, i, i + d) } : t; };
// 新的一欄跟著旁邊那欄的寬度；全部都是自動寬度時就維持自動
export const addCol = (b, i) => { const t = square(b), near = t.widths[Math.min(i, t.widths.length - 1)] || 0; return { rows: t.rows.map((r) => at(r, i, '')), align: at(t.align, i, ''), widths: at(t.widths, i, near && Math.min(near, 160)) }; };
export const dropCol = (b, i) => { const t = square(b); return t.rows[0].length > 1 ? { rows: t.rows.map((r) => cut(r, i)), align: cut(t.align, i), widths: cut(t.widths, i) } : { ...t, rows: t.rows.map(() => ['']) }; };
export const moveCol = (b, i, d) => { const t = square(b), j = i + d; return j < 0 || j >= t.align.length ? t : { rows: t.rows.map((r) => swap(r, i, j)), align: swap(t.align, i, j), widths: swap(t.widths, i, j) }; };
export const alignCol = (b, i, v) => { const t = square(b); return { ...t, align: t.align.map((x, j) => (j === i ? v : x)) }; };

const order = new Intl.Collator('zh-Hant-TW', { numeric: true, sensitivity: 'base' });
const num = (s) => { const t = s.replace(/[,\s]|NT\$|[$€¥£]/g, ''); return /^[+-]?\d+(?:\.\d+)?%?$/.test(t) ? parseFloat(t) : null; };
/** 照某一欄排序；整欄都是數字就比大小，空的永遠放最後，同樣的維持原來的順序 */
export function sortRows(b, c, down = false) {
  const t = square(b), head = b.header ? t.rows.slice(0, 1) : [], body = t.rows.slice(head.length).map((row, i) => ({ row, i, s: inlineText(row[c]).trim() })), all = body.filter((x) => x.s), byNum = all.length > 0 && all.every((x) => num(x.s) !== null);
  body.sort((x, y) => (!x.s || !y.s ? (x.s ? -1 : y.s ? 1 : x.i - y.i) : (byNum ? num(x.s) - num(y.s) : order.compare(x.s, y.s)) * (down ? -1 : 1) || x.i - y.i));
  return { ...t, rows: [...head, ...body.map((x) => x.row)] };
}
/** 貼上的文字是不是一塊儲存格：試算表複製出來的是 Tab 分隔 */
export function readCells(text, richHtml = '') {
  const t = String(text || '').replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!/\t/.test(t) && !(/<t[dr][\s>]/i.test(richHtml) && /\n/.test(t))) return null;
  return parseDelimited(t, { delimiter: '\t' }).rows.map((r) => r.map((x) => String(x ?? '')));
}
export const cellText = (plain) => writeInline(textRun(plain.trim()));
/** 從 (r, c) 這一格開始往右下放，放不下就加欄加列 */
export function pasteCells(b, r, c, cells) {
  const w = Math.max(...cells.map((x) => x.length)), t = square(b), cols = Math.max(t.rows[0].length, c + w), n = Math.max(t.rows.length, r + cells.length), big = square({ rows: [...t.rows.map((x) => [...x, ...fill(cols - x.length, '')]), ...fill(n - t.rows.length, 0).map(() => fill(cols, ''))], align: t.align, widths: t.widths });
  return { ...big, rows: big.rows.map((row, i) => row.map((v, j) => (i >= r && i < r + cells.length && j >= c && j < c + w ? cellText(cells[i - r][j - c] ?? '') : v))) };
}
export const plainRows = (b) => square(b).rows.map((r) => r.map((x) => inlineText(x)));
const quote = (s) => (/["\t\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
export const toTsv = (b) => plainRows(b).map((r) => r.map(quote).join('\t')).join('\n');
