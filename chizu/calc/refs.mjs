// 儲存格參照的換算：A1 ↔ 列欄索引、範圍、工作表名稱的引號。內部一律從 0 起算，給人看的才從 1。
export const MAX_ROWS = 1048576;
export const MAX_COLS = 16384;

const NAMES = [];
export function colName(col) {
  if (NAMES[col]) return NAMES[col];
  let s = '';
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
  return (NAMES[col] = s);
}

export function colIndex(name) {
  let n = 0;
  for (let i = 0; i < name.length; i++) n = n * 26 + (name.charCodeAt(i) & 31);
  return n - 1;
}

export const cellName = (row, col) => colName(col) + (row + 1);

const PLAIN_NAME = /^[\p{L}_][\p{L}\p{N}_.]*$/u;
const LIKE_CELL = /^(?:[A-Za-z]{1,3}\d{1,7}|[Rr]\d*[Cc]?\d*|true|false)$/i;
/** 工作表名稱放進公式時，有空白或長得像儲存格就要加單引號。 */
export function quoteSheet(name) {
  return PLAIN_NAME.test(name) && !LIKE_CELL.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

const SHEET = String.raw`(?:(?:'((?:[^']|'')+)'|([^'!:\s]+))!)?`;
const RE_CELL = new RegExp(`^${SHEET}(\\$?)([A-Za-z]{1,3})(\\$?)([1-9]\\d{0,6})$`);
const RE_RANGE = new RegExp(`^${SHEET}\\$?([A-Za-z]{1,3})?\\$?([1-9]\\d{0,6})?(?::\\$?([A-Za-z]{1,3})?\\$?([1-9]\\d{0,6})?)?$`);
const sheetOf = (m) => (m[1] ? m[1].replace(/''/g, "'") : m[2] || null);

/** 'A1'、"'工作表 2'!$B$3" → { sheet, row, col, absRow, absCol }；看不懂回 null。 */
export function parseRef(text) {
  const m = RE_CELL.exec(String(text).trim());
  if (!m) return null;
  const col = colIndex(m[4]), row = +m[6] - 1;
  if (col >= MAX_COLS || row >= MAX_ROWS) return null;
  return { sheet: sheetOf(m), row, col, absRow: m[5] === '$', absCol: m[3] === '$' };
}

/** 'A1'、'A1:B3'、'A:C'、'2:5'、'A2:A'（一路到底）→ { sheet, r1, c1, r2, c2 }；看不懂回 null。 */
export function parseRange(text) {
  if (text && typeof text === 'object') return normalizeRange(text);
  const src = String(text).trim(), m = RE_RANGE.exec(src);
  if (!m) return null;
  const [, , , colA, rowA, colB, rowB] = m, two = src.includes(':', src.lastIndexOf('!') + 1);
  if (!two) {
    if (!colA || !rowA) return null;
    return clampRange({ sheet: sheetOf(m), r1: +rowA - 1, c1: colIndex(colA), r2: +rowA - 1, c2: colIndex(colA) });
  }
  if ((!colA && !rowA) || (!colB && !rowB)) return null;
  if (!colA !== !colB && !(colA && rowA) && !(colB && rowB)) return null;
  return clampRange(normalizeRange({
    sheet: sheetOf(m),
    r1: rowA ? +rowA - 1 : 0, c1: colA ? colIndex(colA) : 0,
    r2: rowB ? +rowB - 1 : MAX_ROWS - 1, c2: colB ? colIndex(colB) : MAX_COLS - 1
  }));
}

const clampRange = (r) => (r.r2 >= MAX_ROWS || r.c2 >= MAX_COLS ? null : r);

function normalizeRange(r) {
  const { r1, c1, r2 = r1, c2 = c1 } = r;
  return { sheet: r.sheet ?? null, r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) };
}

/** 要給程式用、看不懂就直接講清楚的版本。 */
export function needRange(text) {
  const r = parseRange(text);
  if (!r) throw new RangeError(`看不懂範圍「${typeof text === 'string' ? text : JSON.stringify(text)}」，要像 A1、A1:C5、B:B 或 3:3`);
  return r;
}

export const isWholeCols = (r) => r.r1 === 0 && r.r2 === MAX_ROWS - 1;
export const isWholeRows = (r) => r.c1 === 0 && r.c2 === MAX_COLS - 1;

export function rangeName(r) {
  if (isWholeCols(r)) return `${colName(r.c1)}:${colName(r.c2)}`;
  if (isWholeRows(r)) return `${r.r1 + 1}:${r.r2 + 1}`;
  const a = cellName(r.r1, r.c1);
  if (r.r1 === r.r2 && r.c1 === r.c2) return a;
  return `${a}:${r.r2 === MAX_ROWS - 1 ? colName(r.c2) : r.c2 === MAX_COLS - 1 ? r.r2 + 1 : cellName(r.r2, r.c2)}`;
}

export const inRange = (r, row, col) => row >= r.r1 && row <= r.r2 && col >= r.c1 && col <= r.c2;
export const overlaps = (a, b) => a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;
export const contains = (a, b) => a.r1 <= b.r1 && a.r2 >= b.r2 && a.c1 <= b.c1 && a.c2 >= b.c2;

/**
 * 插入或刪除列（欄）之後，一段 [a, b] 會變成什麼。count > 0 是在 at 前面插入，count < 0 是從 at 刪掉 |count| 個。
 * 回傳新的 [a, b]，整段被刪光回 null。儲存格、範圍、合併、格式範圍都用同一條規則。
 */
export function shiftSpan(a, b, at, count, max) {
  if (count > 0) {
    const na = a >= at ? a + count : a, nb = b >= at ? b + count : b;
    return na >= max ? null : [na, Math.min(nb, max - 1)];
  }
  const end = at - count;
  if (a >= at && b < end) return null;
  const na = a >= end ? a + count : Math.min(a, at), nb = b >= end ? b + count : Math.min(b, at - 1);
  return nb < na ? null : [na, nb];
}

/** 對範圍做插入／刪除位移。整欄、整列的範圍在另一個方向不會變。 */
export function shiftRange(r, axis, at, count) {
  const rows = axis === 'row';
  if (rows ? isWholeCols(r) : isWholeRows(r)) return r;
  const max = rows ? MAX_ROWS : MAX_COLS, s = rows ? shiftSpan(r.r1, r.r2, at, count, max) : shiftSpan(r.c1, r.c2, at, count, max);
  if (!s) return null;
  if ((rows ? r.r2 : r.c2) === max - 1) s[1] = max - 1; // A2:A 這種一路到底的，刪了列還是一路到底
  if (s[0] === (rows ? r.r1 : r.c1) && s[1] === (rows ? r.r2 : r.c2)) return r;
  return rows ? { ...r, r1: s[0], r2: s[1] } : { ...r, c1: s[0], c2: s[1] };
}

/** 'B2' → [列, 欄]；存檔的鑰匙都是這種寫法，不必動用正規表示式。寫法不對回 null。 */
export function readName(name) {
  let col = 0, row = 0, i = 0;
  for (; i < name.length; i++) { const c = name.charCodeAt(i) & 223; if (c < 65 || c > 90) break; col = col * 26 + c - 64; }
  if (!i) return null;
  for (let k = i; k < name.length; k++) { const d = name.charCodeAt(k) - 48; if (d < 0 || d > 9) return null; row = row * 10 + d; }
  return row < 1 || row > MAX_ROWS || col > MAX_COLS ? null : [row - 1, col - 1];
}
