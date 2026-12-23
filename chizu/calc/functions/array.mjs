import { define } from './registry.mjs';
import { CalcError, DateValue, Grid, compareNatural, compareValues, isBlank, isNumeric, toBool, toGrid, toNumber, toText } from '../values.mjs';
import { fail, flat, isMany, MAX_CELLS, need } from './shared.mjs';

const NONE = '沒有符合條件的資料。可以在最後加一個「沒有資料時顯示什麼」。';
const rowOf = (g, r) => Array.from({ length: g.cols }, (_, c) => g.at(r, c));
const rowsOf = (g) => Array.from({ length: g.rows }, (_, r) => rowOf(g, r));
const flip = (g) => Grid.make(g.cols, g.rows, (r, c) => g.at(c, r));
const make = (rows, cols, fn) => { need(rows >= 1 && cols >= 1, '列數和欄數至少是 1。', '#VALUE!'); need(rows * cols <= MAX_CELLS, `結果有 ${rows * cols} 格，太大了。`); return Grid.make(rows, cols, fn); };

/** 條件一個值一個值地看；錯誤值直接往外丟，不然會默默少掉資料。 */
const passes = (ctx, v) => { if (v instanceof CalcError) throw v; return v !== null && v !== '' && toBool(v, ctx.lenient); };
function filter(ctx, g, include, third, ...more) {
  // Google 試算表的寫法可以一直加條件：FILTER(範圍, 條件1, 條件2)。大小對得上就當成條件，不是「沒資料時」
  const isCondition = (x) => x instanceof Grid && isMany(x) && (x.rows === g.rows ? x.cols === 1 : x.cols === g.cols && x.rows === 1);
  const conditions = [toGrid(include), ...[third, ...more].filter(isCondition)], byRow = conditions[0].rows === g.rows && (conditions[0].cols === 1 || g.cols !== conditions[0].cols);
  const n = byRow ? g.rows : g.cols;
  need(conditions.every((c) => (byRow ? c.rows : c.cols) === n && (byRow ? c.cols : c.rows) === 1), '條件的長度要和資料一樣（同樣的列數或欄數）。', '#VALUE!');
  const keep = [];
  for (let i = 0; i < n; i++) if (conditions.every((c) => passes(ctx, byRow ? c.at(i, 0) : c.at(0, i)))) keep.push(i);
  if (!keep.length) return third !== undefined && !isCondition(third) ? third : fail('#CALC!', NONE);
  return byRow ? Grid.make(keep.length, g.cols, (r, c) => g.at(keep[r], c)) : Grid.make(g.rows, keep.length, (r, c) => g.at(r, keep[c]));
}

/** 數字、文字、是非的順序跟 Excel 一樣；空白永遠放最後，文字裡的數字照大小排（第 2 週在第 10 週前）。 */
export function compareForSort(a, b, dir = 1) {
  const ea = isBlank(a), eb = isBlank(b);
  if (ea || eb) return ea && eb ? 0 : ea ? 1 : -1;
  const xa = a instanceof CalcError, xb = b instanceof CalcError;
  if (xa || xb) return xa && xb ? 0 : xa ? 1 : -1;
  return dir * (typeof a === 'string' && typeof b === 'string' ? compareNatural(a, b) : typeof a === 'object' && !isNumeric(a) ? compareNatural(toText(a), toText(b)) : compareValues(a, b));
}
/** 排序方向：1／-1，也接受 TRUE（由小到大）、FALSE。 */
const direction = (v) => { if (typeof v === 'boolean') return v ? 1 : -1; const n = toNumber(v); need(n === 1 || n === -1, '順序是 1（由小到大）或 -1（由大到小）。', '#VALUE!'); return n; };
const listOf = (v, fallback) => (v === undefined || v === null ? [fallback] : flat(toGrid(v)));
function orderBy(n, keys) {
  return Array.from({ length: n }, (_, i) => i).sort((i, j) => { for (const { at, dir } of keys) { const d = compareForSort(at(i), at(j), dir); if (d) return d; } return i - j; });
}
function sort(g, by, order, sideways = false) {
  if (sideways) return flip(sort(flip(g), by, order));
  const cols = listOf(by, 1).map(toNumber), dirs = listOf(order, 1).map(direction);
  need(cols.every((c) => c >= 1 && c <= g.cols), `排序的欄位要在 1 到 ${g.cols} 之間。`, '#VALUE!');
  const list = orderBy(g.rows, cols.map((c, i) => ({ at: (r) => g.at(r, Math.trunc(c) - 1), dir: dirs[i] ?? dirs[dirs.length - 1] })));
  return Grid.make(g.rows, g.cols, (r, c) => g.at(list[r], c));
}
function sortBy(g, ...rest) {
  const keys = [];
  for (let i = 0; i < rest.length; i += 2) keys.push({ by: toGrid(rest[i]), dir: rest[i + 1] === undefined || rest[i + 1] === null ? 1 : direction(rest[i + 1] instanceof Grid ? rest[i + 1].at(0, 0) : rest[i + 1]) });
  const down = keys[0].by.cols === 1 && keys[0].by.rows === g.rows, n = down ? g.rows : g.cols;
  need(keys.every((k) => (down ? k.by.rows === n && k.by.cols === 1 : k.by.cols === n && k.by.rows === 1)), '排序依據的長度要和資料一樣。', '#VALUE!');
  const list = orderBy(n, keys.map((k) => ({ at: (i) => (down ? k.by.at(i, 0) : k.by.at(0, i)), dir: k.dir })));
  return Grid.make(g.rows, g.cols, (r, c) => (down ? g.at(list[r], c) : g.at(r, list[c])));
}

/** 比對用的鑰匙：文字不分大小寫，數字和日期看數值。 */
export const keyOf = (v) => (isNumeric(v) ? 'n' + +v : typeof v === 'string' ? 's' + v.toLowerCase() : v === null || v === undefined ? '' : typeof v === 'object' ? 'o' + (v.id ?? toText(v instanceof CalcError ? v.code : v)) : 'b' + v);
function unique(g, sideways = false, once = false) {
  if (sideways) return flip(unique(flip(g), false, once));
  const seen = new Map();
  rowsOf(g).forEach((row) => { const k = JSON.stringify(row.map(keyOf)), hit = seen.get(k); if (hit) hit.n++; else seen.set(k, { row, n: 1 }); });
  const rows = [...seen.values()].filter((x) => !once || x.n === 1).map((x) => x.row);
  return rows.length ? new Grid(rows) : fail('#CALC!', '沒有只出現一次的資料。');
}

/** 起點是日期就產生一串日期，不用再另外設定格式。 */
function sequence(rows, cols = 1, start = 1, step = 1) {
  const from = start === null ? 0 : toNumber(start), by = toNumber(step), day = start instanceof DateValue ? start : null;
  return make(Math.trunc(rows), Math.trunc(cols), (r, c) => { const v = from + (r * Math.trunc(cols) + c) * by; return day ? new DateValue(v, day.kind === 'date' && !Number.isInteger(v) ? 'datetime' : day.kind, day.offset) : v; });
}

/** 正數取前面、負數取後面 → [開始, 個數]。 */
const headTail = (n, size) => { if (n === undefined || n === null) return [0, size]; n = Math.trunc(n); return n >= 0 ? [0, Math.min(n, size)] : [Math.max(0, size + n), Math.min(-n, size)]; };
const block = (g, [r, h], [c, w]) => (h > 0 && w > 0 ? Grid.make(h, w, (i, j) => g.at(r + i, c + j)) : fail('#CALC!', '取完之後沒有剩下資料。'));
const take = (g, rows, cols) => block(g, headTail(rows, g.rows), headTail(cols, g.cols));
const dropSpan = (n, size) => { if (n === undefined || n === null) return [0, size]; n = Math.trunc(n); return n >= 0 ? [n, size - n] : [0, size + n]; };
const drop = (g, rows, cols) => block(g, dropSpan(rows, g.rows), dropSpan(cols, g.cols));

function stack(grids, down) {
  const list = grids.map(toGrid), width = Math.max(...list.map((g) => (down ? g.cols : g.rows))), length = list.reduce((s, g) => s + (down ? g.rows : g.cols), 0);
  const find = (i) => { let k = 0; while (i >= (down ? list[k].rows : list[k].cols)) i -= down ? list[k].rows : list[k].cols, k++; return [list[k], i]; };
  const blank = new CalcError('#N/A', '這裡的欄數或列數比較少，沒有資料可以補。');
  const at = (i, j) => { const [g, k] = find(i); return j < (down ? g.cols : g.rows) ? (down ? g.at(k, j) : g.at(j, k)) : blank; };
  return down ? make(length, width, at) : make(width, length, (r, c) => at(c, r));
}
/** ignore：0 全留、1 略過空白、2 略過錯誤、3 都略過。 */
function lineUp(g, ignore = 0, byCol = false) {
  const src = byCol ? flip(g) : g;
  const out = flat(src).filter((v) => !((ignore & 1) && v === null) && !((ignore & 2) && v instanceof CalcError));
  return out.length ? out : fail('#CALC!', '沒有剩下資料。');
}
function wrap(g, n, pad, across) {
  const list = lineUp(g), w = Math.trunc(n), blank = pad === undefined ? new CalcError('#N/A', '最後一排沒有填滿。') : pad;
  need(w >= 1, '每排至少 1 個。');
  const lines = Math.ceil(list.length / w), at = (i, j) => (i * w + j < list.length ? list[i * w + j] : blank);
  return across ? make(lines, w, at) : make(w, lines, (r, c) => at(c, r));
}
function pickLines(g, args, cols) {
  const size = cols ? g.cols : g.rows;
  const list = args.flatMap((a) => flat(toGrid(a))).map((v) => { const n = Math.trunc(toNumber(v)); need(n !== 0 && Math.abs(n) <= size, `只有 ${size} ${cols ? '欄' : '列'}，沒有第 ${n} ${cols ? '欄' : '列'}。`, '#VALUE!'); return n > 0 ? n - 1 : size + n; });
  return cols ? Grid.make(g.rows, list.length, (r, c) => g.at(r, list[c])) : Grid.make(list.length, g.cols, (r, c) => g.at(list[r], c));
}
function expand(g, rows, cols, pad) {
  const r2 = rows === undefined || rows === null ? g.rows : Math.trunc(rows), c2 = cols === undefined || cols === null ? g.cols : Math.trunc(cols);
  need(r2 >= g.rows && c2 >= g.cols, '新的大小不能比原本小。', '#VALUE!');
  const blank = pad === undefined ? new CalcError('#N/A', '超出原本的範圍。') : pad;
  return make(r2, c2, (r, c) => (r < g.rows && c < g.cols ? g.at(r, c) : blank));
}

define('動態陣列', [
  ['FILTER', '範圍, 條件, [沒資料時]', '只留下符合條件的列，會自動往下展開', 'SUM(FILTER({10;20;30}, {1;0;1}))', '40', 'gaa?a*', filter, { ctx: true }],
  ['SORT', '範圍, [第幾欄], [順序], [橫向]', '排序；順序 1 由小到大、-1 由大到小', 'INDEX(SORT({3;1;2}), 1)', '1', 'ga?a?b?', sort],
  ['SORTBY', '範圍, 依據1, [順序1], [依據2, 順序2], …', '用另一個範圍當排序依據', 'INDEX(SORTBY({"甲";"乙";"丙"}, {3;1;2}), 1)', '乙', 'gaa?a*', sortBy],
  ['UNIQUE', '範圍, [橫向], [只留出現一次的]', '去掉重複的資料', 'COUNTA(UNIQUE({"蘋果";"香蕉";"蘋果"}))', '2', 'gb?b?', unique],
  ['SEQUENCE', '列數, [欄數], [開始], [間隔]', '產生一串連續的數字，開始填日期就是一串日期', 'SUM(SEQUENCE(4))', '10', 'nn?v?v?', sequence],
  ['RANDARRAY', '[列數], [欄數], [最小], [最大], [整數]', '產生一整片亂數', 'ROWS(RANDARRAY(3, 2))', '3', 'n?n?n?n?b?', (ctx, r = 1, c = 1, lo = 0, hi = 1, whole = false) => { need(lo <= hi, '最小值不能比最大值大。', '#VALUE!'); return make(Math.trunc(r), Math.trunc(c), () => (whole ? Math.ceil(lo) + Math.floor(ctx.random() * (Math.floor(hi) - Math.ceil(lo) + 1)) : lo + ctx.random() * (hi - lo))); }, { ctx: true, volatile: true }],
  ['TRANSPOSE', '範圍', '列和欄對調', 'COLUMNS(TRANSPOSE({1;2;3}))', '3', 'g', flip],
  ['TAKE', '範圍, 幾列, [幾欄]', '取前面幾列，負數是取最後幾列', 'SUM(TAKE({1;2;3;4}, 2))', '3', 'gvv?', (g, r, c) => take(g, r === null ? null : toNumber(r), c === undefined || c === null ? undefined : toNumber(c))],
  ['DROP', '範圍, 幾列, [幾欄]', '去掉前面幾列，負數是去掉最後幾列', 'SUM(DROP({1;2;3;4}, 1))', '9', 'gvv?', (g, r, c) => drop(g, r === null ? null : toNumber(r), c === undefined || c === null ? undefined : toNumber(c))],
  ['CHOOSECOLS', '範圍, 第幾欄, …', '挑出幾欄，也可以重新排順序', 'SUM(CHOOSECOLS({1,2,3;4,5,6}, 1, 3))', '14', 'ga+', (g, ...n) => pickLines(g, n, true)],
  ['CHOOSEROWS', '範圍, 第幾列, …', '挑出幾列，負數從最後面數', 'SUM(CHOOSEROWS({1,2,3;4,5,6}, -1))', '15', 'ga+', (g, ...n) => pickLines(g, n, false)],
  ['VSTACK', '範圍1, [範圍2], …', '上下疊在一起', 'ROWS(VSTACK({1;2}, {3;4;5}))', '5', 'a+', (...g) => stack(g, true), { errs: true }],
  ['HSTACK', '範圍1, [範圍2], …', '左右並排', 'COLUMNS(HSTACK({1;2}, {3;4}))', '2', 'a+', (...g) => stack(g, false), { errs: true }],
  ['TOCOL', '範圍, [略過], [照欄讀]', '全部排成一直欄；略過填 1 是跳過空白', 'ROWS(TOCOL({1,2;3,4}))', '4', 'gi?b?', (g, i, by) => Grid.column(lineUp(g, i, by)), { alias: ['FLATTEN'] }],
  ['TOROW', '範圍, [略過], [照欄讀]', '全部排成一橫列', 'COLUMNS(TOROW({1,2;3,4}))', '4', 'gi?b?', (g, i, by) => Grid.row(lineUp(g, i, by))],
  ['WRAPROWS', '範圍, 每列幾個, [補空格]', '一長串資料每幾個換一列', 'ROWS(WRAPROWS({1,2,3,4,5}, 2, ""))', '3', 'gnv?', (g, n, pad) => wrap(g, n, pad, true)],
  ['WRAPCOLS', '範圍, 每欄幾個, [補空格]', '一長串資料每幾個換一欄', 'COLUMNS(WRAPCOLS({1,2,3,4,5}, 2, ""))', '3', 'gnv?', (g, n, pad) => wrap(g, n, pad, false)],
  ['EXPAND', '範圍, [列數], [欄數], [補什麼]', '擴大成指定的大小', 'COUNTA(EXPAND({1,2}, 2, 2, 0))', '4', 'gv?v?v?', (g, r, c, pad) => expand(g, r === undefined || r === null ? null : toNumber(r), c === undefined || c === null ? null : toNumber(c), pad)],
  ['ARRAYFORMULA', '算式', '整個範圍一起算；這裡本來就會自動展開，留著是為了相容', 'SUM(ARRAYFORMULA({1,2,3}*2))', '12', 'a', (v) => v]
]);
