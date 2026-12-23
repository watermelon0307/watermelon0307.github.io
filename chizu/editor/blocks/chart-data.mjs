// 圖表資料 ↔ 小表格（純函式）。存的是一列一個物件：[{ 項目:'一月', 收入:100 }, …]，匯出成 Markdown、Word 時才讀得懂。
import { inlineText } from '../../fmt/blocks.mjs';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const readNumber = (v) => { if (typeof v === 'number') return Number.isFinite(v) ? v : null; const t = String(v ?? '').normalize('NFKC').replace(/[,\s]|NT\$|[$€¥£元]/g, ''), m = /^([+-]?\d+(?:\.\d+)?)(萬|億|%)?$/.exec(t); return m ? +m[1] * ({ 萬: 1e4, 億: 1e8 }[m[2]] || 1) : null; };
const START = { cols: ['項目', '數值'], rows: [['', ''], ['', ''], ['', '']] };
/** 各種存法 → { cols:[欄名], rows:[[格子]] }，格子都是文字 */
export function readData(data) {
  if (isObj(data) && Array.isArray(data.rows)) return readData(data.rows);
  if (isObj(data) && Array.isArray(data.labels)) return text(['項目', ...(data.series || []).map((s, i) => s.name || `數值 ${i + 1}`)], data.labels.map((l, i) => [l, ...(data.series || []).map((s) => (s.values || s.data || [])[i])]));
  if (isObj(data)) return text(START.cols, Object.entries(data));
  if (!Array.isArray(data) || !data.length) return { cols: START.cols.slice(), rows: START.rows.map((r) => r.slice()) };
  if (data.every(isObj)) { const cols = [...new Set(data.flatMap((r) => Object.keys(r)))]; return text(cols, data.map((r) => cols.map((c) => r[c]))); }
  if (data.every(Array.isArray)) { const head = data[0].slice(1).every((x) => readNumber(x) === null); return head ? text(data[0], data.slice(1)) : text(data[0].map((_, i) => (i ? (data[0].length > 2 ? `數值 ${i}` : '數值') : '項目')), data); }
  return text(START.cols, data.map((v, i) => [String(i + 1), v]));
}
const text = (cols, rows) => ({ cols: cols.map((c, i) => String(c ?? '') || `欄 ${i + 1}`), rows: rows.map((r) => cols.map((_, i) => (r[i] === null || r[i] === undefined ? '' : isObj(r[i]) ? JSON.stringify(r[i]) : String(r[i])))) });
/** 小表格 → 存的樣子。整列空的不存；看得懂的數字存成數字；欄名重複時加編號 */
export function writeData({ cols, rows }) {
  const names = []; cols.forEach((c, i) => { const base = c.trim() || (i ? `數值 ${i}` : '項目'); let n = base, k = 2; while (names.includes(n)) n = `${base} ${k++}`; names.push(n); });
  return rows.filter((r) => r.some((x) => String(x).trim())).map((r) => Object.fromEntries(names.map((n, i) => { const v = String(r[i] ?? '').trim(), num = i ? readNumber(v) : null; return [n, num !== null ? num : v]; })));
}
export const hasNumbers = (data) => { const { cols, rows } = readData(data); return cols.some((_, i) => i > 0 && rows.some((r) => readNumber(r[i]) !== null)); };
/** 表格區塊 → 圖表欄位；找不到數字欄回 null */
export function tableToChart(b) {
  const rows = (b.rows || []).map((r) => r.map((x) => inlineText(x).trim())); if (!rows.length) return null;
  const head = b.header ? rows[0] : rows[0].map((_, i) => (i ? `數值 ${i}` : '項目')), body = (b.header ? rows.slice(1) : rows).filter((r) => r.some(Boolean)), nums = head.map((_, i) => i).filter((i) => body.filter((r) => readNumber(r[i]) !== null).length >= Math.max(1, body.filter((r) => r[i]).length * 0.6));
  if (!body.length || !nums.length) return null;
  const name = head.findIndex((_, i) => !nums.includes(i)), at = name < 0 ? (nums.length > 1 ? nums.shift() : -1) : name, cols = [at < 0 ? '項目' : head[at] || '項目', ...nums.map((i) => head[i] || '數值')];
  const time = body.every((r) => /^\d{4}[-/年.]\d{1,2}|^\d{1,2}[/月]\d{1,2}|^\d{1,2}\s*月$/.test(at < 0 ? '' : r[at]));
  return { chartType: time && body.length > 2 ? 'line' : 'bar', data: writeData({ cols, rows: body.map((r, k) => [at < 0 ? String(k + 1) : r[at], ...nums.map((i) => r[i])]) }), content: undefined, rows: undefined };
}
