import { define } from './registry.mjs';
import { CalcError, Grid, compareValues, isNumeric, sameValue, single, toGrid, toNumber, toText } from '../values.mjs';
import { MAX_COLS, MAX_ROWS, colName, parseRange, quoteSheet } from '../refs.mjs';
import { compileRegex } from '../regex.mjs';
import { fail, flat, need } from './shared.mjs';
import { hasWildcard, wildcard } from './criteria.mjs';

const kind = (v) => (isNumeric(v) ? 1 : typeof v === 'string' ? 2 : typeof v === 'boolean' ? 3 : 0);
const missing = (v) => fail('#N/A', `找不到「${toText(v ?? '')}」。確認有沒有多的空白，或數字被存成文字。`);

/** 一整列或一整欄，用同一種方式讀。 */
function vector(g) {
  need(g.rows === 1 || g.cols === 1, '查找的範圍只能是一欄或一列。', '#VALUE!');
  return g.cols === 1 ? { n: g.rows, at: (i) => g.at(i, 0), grid: g } : { n: g.cols, at: (i) => g.at(0, i), grid: g };
}
const column = (g, c) => ({ n: g.rows, at: (i) => g.at(i, c), grid: g, col: c });
const line = (g, r) => ({ n: g.cols, at: (i) => g.at(r, i) });

/** 完全符合的第一個位置；同一欄被查很多次時改用對照表。 */
function exact(ctx, vec, v) {
  if (v === null || v === undefined) v = 0;
  if (v instanceof CalcError) throw v;
  if (typeof v === 'string' && hasWildcard(v)) { const re = wildcard(v); return firstOf(vec, (x) => typeof x === 'string' && re.test(x)); }
  const index = vec.grid && ctx.lookupIndex?.(vec.grid, vec.col ?? 0);
  if (index && (isNumeric(v) || typeof v === 'string')) return index.first(isNumeric(v) ? +v : v);
  const k = kind(v);
  return firstOf(vec, (x) => kind(x) === k && sameValue(x, v));
}
function firstOf(vec, test, backwards = false) {
  if (backwards) { for (let i = vec.n - 1; i >= 0; i--) if (test(vec.at(i))) return i; return -1; }
  for (let i = 0; i < vec.n; i++) if (test(vec.at(i))) return i;
  return -1;
}

/** 排序好的資料用二分法找「不超過 v 的最後一個」；型別不同或空白的格子跳過。sign＝-1 是由大到小。 */
function lastWithin(vec, v, sign = 1) {
  const k = kind(v ?? 0);
  let lo = 0, hi = vec.n - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    let m = mid;
    while (m >= lo && kind(vec.at(m)) !== k) m--;
    if (m < lo) { lo = mid + 1; continue; }
    if (compareValues(vec.at(m), v ?? 0) * sign <= 0) { found = m; lo = mid + 1; } else hi = m - 1;
  }
  return found;
}

/** XLOOKUP／XMATCH：mode 0 完全符合、-1 或較小、1 或較大、2 萬用字元、3 正規表示式。 */
function xmatch(ctx, v, vec, mode = 0, order = 1) {
  if (v instanceof CalcError) throw v;
  need([-1, 0, 1, 2, 3].includes(mode) && [1, -1, 2, -2].includes(order), '比對方式是 -1、0、1、2、3，搜尋順序是 1、-1、2、-2。', '#VALUE!');
  const back = order === -1;
  if (mode === 2 || mode === 3) {
    const made = mode === 3 ? compileRegex(toText(v), 'i') : { regex: wildcard(toText(v)) };
    if (made.error) fail('#VALUE!', made.error);
    return firstOf(vec, (x) => x !== null && !(x instanceof CalcError) && made.regex.test(toText(x)), back);
  }
  if (v === null) { const i = firstOf(vec, (x) => x === null, back); if (i >= 0 || mode === 0) return i; }
  const k = kind(v), same = (x) => kind(x) === k && sameValue(x, v);
  if (!back && order === 1) { const index = vec.grid && ctx.lookupIndex?.(vec.grid, 0); if (index && k !== 3) { const i = index.first(isNumeric(v) ? +v : v); if (i >= 0 || mode === 0) return i; } }
  const hit = firstOf(vec, same, back);
  if (hit >= 0 || mode === 0) return hit;
  let best = -1;
  for (let i = 0; i < vec.n; i++) {
    const x = vec.at(i);
    if (kind(x) !== k || compareValues(x, v) !== mode) continue;
    if (best < 0 || compareValues(x, vec.at(best)) === -mode) best = i;
  }
  return best;
}

function match(ctx, v, g, type = 1) {
  const vec = vector(g), i = type === 0 ? exact(ctx, vec, v) : lastWithin(vec, v, type > 0 ? 1 : -1);
  return i < 0 ? missing(v) : i + 1;
}
/** VLOOKUP 與 HLOOKUP 只差方向：在第一欄（列）找，回第幾欄（列）。 */
function tableLookup(ctx, v, g, index, approx, byRow) {
  const k = Math.trunc(index), size = byRow ? g.rows : g.cols;
  need(k >= 1, `第幾${byRow ? '列' : '欄'}要從 1 開始。`, '#VALUE!');
  if (k > size) fail('#REF!', `範圍只有 ${size} ${byRow ? '列' : '欄'}，沒有第 ${k} ${byRow ? '列' : '欄'}。`);
  const vec = byRow ? line(g, 0) : column(g, 0), i = approx ? lastWithin(vec, v) : exact(ctx, vec, v);
  if (i < 0) missing(v);
  return byRow ? g.at(k - 1, i) : g.at(i, k - 1);
}
function xlookup(ctx, v, keys, values, other, mode = 0, order = 1) {
  const vec = vector(keys), down = keys.cols === 1 && !(keys.rows === 1 && values.rows !== 1);
  need(down ? values.rows === keys.rows : values.cols === keys.cols, '查找範圍和回傳範圍的長度要一樣。', '#VALUE!');
  const i = xmatch(ctx, v, vec, mode, order);
  if (i < 0) return other === undefined ? missing(v) : other;
  return down ? area(ctx, values, i, 0, 1, values.cols) : area(ctx, values, 0, i, values.rows, 1);
}
function lookup(ctx, v, g, result) {
  const wide = g.cols > g.rows, vec = result || g.rows === 1 || g.cols === 1 ? vector(g) : wide ? line(g, 0) : column(g, 0), i = lastWithin(vec, v);
  if (i < 0) missing(v);
  if (result) { const out = vector(result); return i < out.n ? out.at(i) : null; }
  return wide ? g.at(g.rows - 1, i) : g.at(i, g.cols - 1);
}

/** 取出一塊；來源是儲存格範圍時保留參照，外面才能再接 : 或 OFFSET。 */
function area(ctx, g, r, c, rows, cols) {
  if (g.ref && ctx.area) return ctx.area(g.ref.sheet, g.ref.r1 + r, g.ref.c1 + c, g.ref.r1 + r + rows - 1, g.ref.c1 + c + cols - 1);
  if (rows === 1 && cols === 1) return g.at(r, c);
  return Grid.make(rows, cols, (i, j) => g.at(r + i, c + j));
}
function index(ctx, g, row, col) {
  let r = Math.trunc(row ?? 0), c = col === undefined ? undefined : Math.trunc(col ?? 0);
  if (c === undefined) { if (g.rows === 1 && g.cols > 1) { c = r; r = 1; } else c = g.cols === 1 ? 1 : 0; }
  need(r >= 0 && c >= 0, '列和欄不能是負的。', '#VALUE!');
  if (r > g.rows || c > g.cols) fail('#REF!', `範圍是 ${g.rows} 列 ${g.cols} 欄，沒有第 ${r > g.rows ? r + ' 列' : c + ' 欄'}。`);
  return area(ctx, g, r ? r - 1 : 0, c ? c - 1 : 0, r ? 1 : g.rows, c ? 1 : g.cols);
}

const needRef = (g) => g?.ref ?? fail('#VALUE!', '這裡要放儲存格或範圍，例如 A1。');
function offset(ctx, g, rows, cols, height, width) {
  const ref = needRef(g), h = height === undefined || height === null ? g.rows : Math.trunc(height), w = width === undefined || width === null ? g.cols : Math.trunc(width);
  need(h && w, '高度和寬度不能是 0。', '#REF!');
  const r = ref.r1 + Math.trunc(rows), c = ref.c1 + Math.trunc(cols), r1 = h < 0 ? r + h + 1 : r, c1 = w < 0 ? c + w + 1 : c, r2 = r1 + Math.abs(h) - 1, c2 = c1 + Math.abs(w) - 1;
  if (r1 < 0 || c1 < 0 || r2 >= MAX_ROWS || c2 >= MAX_COLS) fail('#REF!', '移動之後超出表格了。');
  return ctx.area(ref.sheet, r1, c1, r2, c2);
}
function indirect(ctx, text, a1 = true) {
  need(a1, 'INDIRECT 只支援 A1 這種寫法。', '#REF!');
  const r = parseRange(text);
  if (r) return ctx.area(r.sheet, r.r1, r.c1, r.r2, r.c2);
  const named = ctx.name?.(text.trim());
  if (named instanceof Grid) return named;
  return fail('#REF!', `看不懂「${text}」這個位置，要像 A1 或 工作表2!B3。`);
}
function address(row, col, abs = 1, a1 = true, sheet) {
  need(row >= 1 && col >= 1 && row <= MAX_ROWS && col <= MAX_COLS && abs >= 1 && abs <= 4, '列、欄要從 1 開始，第三個參數是 1 到 4。', '#VALUE!');
  need(a1, 'ADDRESS 只支援 A1 這種寫法。', '#VALUE!');
  const c = colName(Math.trunc(col) - 1), r = Math.trunc(row);
  return `${sheet ? quoteSheet(sheet) + '!' : ''}${abs === 1 || abs === 3 ? '$' : ''}${c}${abs <= 2 ? '$' : ''}${r}`;
}
/** ROW(A1:A3) 會展開成一直欄；沒寫參數就是算式自己那一格。 */
const position = (axis) => (ctx, g) => {
  if (g === undefined) { need(ctx.here, '這裡沒有儲存格位置。', '#VALUE!'); return ctx.here[axis] + 1; }
  const ref = needRef(g), start = axis === 'row' ? ref.r1 : ref.c1, n = axis === 'row' ? g.rows : g.cols;
  if (n === 1) return start + 1;
  const list = Array.from({ length: n }, (_, i) => start + i + 1);
  return axis === 'row' ? Grid.column(list) : Grid.row(list);
};
const extent = (axis) => (v) => { const g = toGrid(v); if (g.ref) return axis === 'rows' ? g.ref.r2 - g.ref.r1 + 1 : g.ref.c2 - g.ref.c1 + 1; return g[axis]; };

function chooseNth(args, { run }) {
  const v = run(args[0]);
  if (single(v) instanceof CalcError) return single(v);
  const pickOne = (n) => { const i = Math.trunc(toNumber(n)); return i >= 1 && i < args.length ? run(args[i]) : fail('#VALUE!', `只有 ${args.length - 1} 個選項，沒有第 ${i} 個。`); };
  if (v instanceof Grid && v.rows * v.cols > 1) {
    const parts = flat(v).map((n) => toGrid(pickOne(n))), rows = Math.max(...parts.map((p) => p.rows));
    return Grid.make(rows, parts.reduce((s, p) => s + p.cols, 0), (r, c) => { let k = 0; while (c >= parts[k].cols) c -= parts[k++].cols; return parts[k].at(Math.min(r, parts[k].rows - 1), c); });
  }
  return pickOne(single(v));
}

const T = '{"蘋果",30;"香蕉",20;"芒果",50}';
define('查找', [
  ['VLOOKUP', '要找的值, 表格, 第幾欄, [約略比對]', '在表格第一欄找，回傳同一列的第幾欄。最後一定要填 FALSE 才是完全符合', `VLOOKUP("香蕉", ${T}, 2, FALSE)`, '20', 'vgnb?', (ctx, v, g, i, near = true) => tableLookup(ctx, v, g, i, near, false), { ctx: true }],
  ['HLOOKUP', '要找的值, 表格, 第幾列, [約略比對]', '在表格第一列找，回傳同一欄的第幾列', 'HLOOKUP("二月", {"一月","二月";100,200}, 2, FALSE)', '200', 'vgnb?', (ctx, v, g, i, near = true) => tableLookup(ctx, v, g, i, near, true), { ctx: true }],
  ['XLOOKUP', '要找的值, 查找範圍, 回傳範圍, [找不到時], [比對方式], [搜尋順序]', '最好用的查找：左右都能查，還能設定找不到時顯示什麼', 'XLOOKUP("芒果", {"蘋果","香蕉","芒果"}, {30,20,50}, "沒有")', '50', 'vgga?i?i?', xlookup, { ctx: true }],
  ['LOOKUP', '要找的值, 查找範圍, [回傳範圍]', '在排好序的資料裡找最接近、不超過的那個，常用來分級距', 'LOOKUP(85, {0,60,80,90}, {"丁","丙","乙","甲"})', '乙', 'vgg?', lookup, { ctx: true }],
  ['MATCH', '要找的值, 範圍, [比對方式]', '在第幾個位置。0 是完全符合、1 是不超過的最大值', 'MATCH("香蕉", {"蘋果","香蕉","芒果"}, 0)', '2', 'vgi?', match, { ctx: true }],
  ['XMATCH', '要找的值, 範圍, [比對方式], [搜尋順序]', '在第幾個位置，預設就是完全符合', 'XMATCH("芒果", {"蘋果","香蕉","芒果"})', '3', 'vgi?i?', (ctx, v, g, m, o) => { const i = xmatch(ctx, v, vector(g), m, o); return i < 0 ? missing(v) : i + 1; }, { ctx: true }],
  ['INDEX', '範圍, 第幾列, [第幾欄]', '取出範圍裡某一列某一欄的值；填 0 是整列或整欄', `INDEX(${T}, 3, 2)`, '50', 'gvv?', (ctx, g, r, c) => index(ctx, g, r === null ? 0 : toNumber(r), c === undefined ? undefined : toNumber(c)), { ctx: true }],
  ['CHOOSE', '第幾個, 值1, [值2], …', '從後面的選項挑第幾個', 'CHOOSE(2, "早餐", "午餐", "晚餐")', '午餐', 'xx+', chooseNth, { lazy: true }],
  ['OFFSET', '起點, 往下幾列, 往右幾欄, [高], [寬]', '從起點移動之後的範圍', 'SUM(OFFSET(A1, 1, 0, 2, 1))', '5', 'gnnv?v?', (ctx, g, r, c, h, w) => offset(ctx, g, r, c, h === undefined || h === null ? h : toNumber(h), w === undefined || w === null ? w : toNumber(w)), { ctx: true, dynamic: true }],
  ['INDIRECT', '位置文字, [A1 寫法]', '把文字當成儲存格位置', 'INDIRECT("A" & 2)', '2', 'sb?', indirect, { ctx: true, dynamic: true }],
  ['ADDRESS', '列, 欄, [固定方式], [A1 寫法], [工作表]', '組出儲存格位置的文字', 'ADDRESS(3, 2)', '$B$3', 'nni?b?s?', address],
  ['ROW', '[儲存格]', '第幾列', 'ROW(A3)', '3', 'g?', position('row'), { ctx: true }],
  ['COLUMN', '[儲存格]', '第幾欄', 'COLUMN(C1)', '3', 'g?', position('col'), { ctx: true }],
  ['ROWS', '範圍', '有幾列', 'ROWS(A1:B5)', '5', 'a', extent('rows'), { errs: true }],
  ['COLUMNS', '範圍', '有幾欄', 'COLUMNS(A1:B5)', '2', 'a', extent('cols'), { errs: true }],
  ['FORMULATEXT', '儲存格', '把算式顯示成文字', 'IFERROR(FORMULATEXT(A1), "不是算式")', '不是算式', 'g', (ctx, g) => ctx.formulaAt?.(needRef(g)) || fail('#N/A', '這一格不是算式。'), { ctx: true }],
  ['SHEET', '[儲存格]', '是第幾張工作表', 'SHEET() >= 1', 'TRUE', 'g?', (ctx, g) => ctx.sheetNumber?.(g?.ref?.sheet ?? null) ?? 1, { ctx: true }],
  ['SHEETS', '', '總共有幾張工作表', 'SHEETS() >= 1', 'TRUE', '', (ctx) => ctx.sheetCount ?? 1, { ctx: true }],
  ['HYPERLINK', '網址, [顯示文字]', '顯示成連結', 'HYPERLINK("https://example.com", "官網")', '官網', 'sv?', (url, label) => (label === undefined || label === null ? url : label)]
]);
