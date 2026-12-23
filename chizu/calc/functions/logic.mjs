import { define } from './registry.mjs';
import { CalcError, Grid, Lambda, flat, isBlank, isDate, isNumeric, sameValue, single, toBool, toNumber } from '../values.mjs';
import { parseDate } from '../dates.mjs';
import { attempt, broadcast, callLambda, fail, isMany, need, MAX_CELLS } from './shared.mjs';

/** 條件是一整個範圍時逐格判斷，否則只算需要的那一邊。 */
function choose(cond, yes, no, lenient) {
  if (cond instanceof CalcError) return cond;
  if (isMany(cond)) return broadcast([cond, yes(), no()], (c, a, b) => (toBool(c, lenient) ? a : b));
  return attempt(() => (toBool(cond, lenient) ? yes() : no()));
}
const lazyIf = (args, { ctx, run }) => choose(run(args[0]), () => (args.length > 1 ? run(args[1]) : true), () => (args.length > 2 ? run(args[2]) : false), ctx.lenient);

function lazyIfs(args, { ctx, run }) {
  if (args.length % 2) return new CalcError('#VALUE!', 'IFS 的條件和結果要成對出現。');
  const step = (i) => (i >= args.length ? new CalcError('#N/A', '沒有任何一個條件成立。最後可以加一組 TRUE, "其他"。') : choose(run(args[i]), () => run(args[i + 1]), () => step(i + 2), ctx.lenient));
  return step(0);
}

function lazySwitch(args, { ctx, run }) {
  const value = run(args[0]);
  if (value instanceof CalcError) return value;
  const hasDefault = args.length % 2 === 0, last = hasDefault ? args.length - 1 : args.length;
  const find = (v) => {
    for (let i = 1; i < last; i += 2) {
      const key = single(run(args[i]));
      if (key instanceof CalcError) return key;
      if (sameValue(v, key, ctx.lenient)) return run(args[i + 1]);
    }
    return hasDefault ? run(args[last]) : new CalcError('#N/A', '沒有符合的選項。最後可以多加一個預設值。');
  };
  return isMany(value) ? broadcast([value], (v) => (v instanceof CalcError ? v : single(find(v)))) : find(single(value));
}

const recover = (test) => (args, { run }) => {
  const v = attempt(() => run(args[0]));
  if (isMany(v)) { let other; return broadcast([v], (x) => (test(x) ? single(other ??= run(args[1])) : x)); }
  return test(single(v)) ? run(args[1]) : v;
};

/** AND／OR／XOR：範圍裡的文字和空白略過；一個是非值都沒有就是錯誤。 */
function truths(ctx, args) {
  const out = [];
  for (const a of args) {
    if (a instanceof Grid) a.each((v) => { if (v instanceof CalcError) throw v; if (typeof v === 'boolean' || isNumeric(v)) out.push(toBool(v)); else if (ctx.lenient && v !== null) out.push(toBool(v, true)); });
    else out.push(toBool(a, ctx.lenient));
  }
  if (!out.length && !ctx.lenient) fail('#VALUE!', '這裡沒有可以判斷的 TRUE 或 FALSE。');
  return out;
}

const grid = (rows, cols, fn) => { need(rows >= 1 && cols >= 1 && rows * cols <= MAX_CELLS, '列數和欄數要是合理的正整數。', '#VALUE!'); return Grid.make(rows, cols, fn); };
const eachRow = (g, fn) => Array.from({ length: g.rows }, (_, r) => fn(Grid.make(1, g.cols, (_r, c) => g.at(r, c))));
const eachCol = (g, fn) => Array.from({ length: g.cols }, (_, c) => fn(Grid.make(g.rows, 1, (r) => g.at(r, c))));
const mapGrids = (...rest) => { const f = rest.pop(); need(rest.length, 'MAP 至少要一個範圍和一個 LAMBDA。', '#VALUE!'); return broadcast(rest, (...v) => single(callLambda(f, ...v))); };
function scan(start, g, f) { let acc = start; return Grid.make(g.rows, g.cols, (r, c) => (acc = single(callLambda(f, acc, g.at(r, c))))); }

define('邏輯', [
  ['IF', '條件, 成立時, [不成立時]', '條件成立就給前面的值，不成立給後面的', 'IF(85 >= 60, "及格", "再加油")', '及格', 'xxx?', lazyIf, { lazy: true }],
  ['IFS', '條件1, 結果1, [條件2, 結果2], …', '從上往下找第一個成立的條件', 'IFS(85 >= 90, "優", 85 >= 80, "甲", TRUE, "乙")', '甲', '(xx)+', lazyIfs, { lazy: true }],
  ['SWITCH', '值, 選項1, 結果1, …, [預設]', '看值等於哪個選項，就給對應的結果', 'SWITCH(2, 1, "低", 2, "中", 3, "高", "不明")', '中', 'xxxx*', lazySwitch, { lazy: true }],
  ['IFERROR', '算式, 出錯時顯示', '算式出錯時改顯示別的內容', 'IFERROR(1/0, "無法計算")', '無法計算', 'xx', recover((v) => v instanceof CalcError), { lazy: true }],
  ['IFNA', '算式, 找不到時顯示', '只處理找不到資料（#N/A）的情況', 'IFNA(MATCH(9, {1,2,3}, 0), "沒有")', '沒有', 'xx', recover((v) => v instanceof CalcError && v.code === '#N/A'), { lazy: true }],
  ['AND', '條件1, [條件2], …', '全部成立才是 TRUE', 'AND(3 > 1, 5 > 2)', 'TRUE', 'a+', (ctx, ...a) => truths(ctx, a).every(Boolean), { ctx: true }],
  ['OR', '條件1, [條件2], …', '有一個成立就是 TRUE', 'OR(3 > 5, 5 > 2)', 'TRUE', 'a+', (ctx, ...a) => truths(ctx, a).some(Boolean), { ctx: true }],
  ['NOT', '條件', '反過來，TRUE 變 FALSE', 'NOT(3 > 5)', 'TRUE', 'b', (b) => !b],
  ['XOR', '條件1, [條件2], …', '成立的個數是奇數就是 TRUE', 'XOR(TRUE, FALSE)', 'TRUE', 'a+', (ctx, ...a) => truths(ctx, a).filter(Boolean).length % 2 === 1, { ctx: true }],
  ['TRUE', '', '是', 'TRUE()', 'TRUE', '', () => true],
  ['FALSE', '', '否', 'FALSE()', 'FALSE', '', () => false],
  ['LET', '名稱1, 值1, …, 算式', '先幫中間結果取名字，算式比較好讀', 'LET(小計, 120*3, 稅, 5%, 小計*(1+稅))', '378', 'xxxx*', () => new CalcError('#VALUE!'), { lazy: true }],
  ['LAMBDA', '參數1, …, 算式', '自己做一個函式，搭配 MAP、REDUCE 使用', 'LAMBDA(x, x*2)(21)', '42', 'xx*', () => new CalcError('#VALUE!'), { lazy: true }],
  ['MAP', '範圍1, …, LAMBDA', '每一格都用 LAMBDA 算一次', 'SUM(MAP({1,2,3}, LAMBDA(x, x*x)))', '14', 'aa*', mapGrids],
  ['REDUCE', '起始值, 範圍, LAMBDA', '從起始值開始，一格一格累積成一個結果', 'REDUCE(0, {1,2,3}, LAMBDA(a, b, a+b))', '6', 'agl', (start, g, f) => { let acc = start; g.each((v) => { acc = callLambda(f, acc, v); }); return acc; }],
  ['SCAN', '起始值, 範圍, LAMBDA', '跟 REDUCE 一樣，但每一步的結果都留下來', 'MAX(SCAN(0, {1,2,3}, LAMBDA(a, b, a+b)))', '6', 'vgl', scan],
  ['BYROW', '範圍, LAMBDA', '每一列算出一個結果', 'MAX(BYROW({1,2;3,4}, LAMBDA(r, SUM(r))))', '7', 'gl', (g, f) => Grid.column(eachRow(g, (r) => single(callLambda(f, r))))],
  ['BYCOL', '範圍, LAMBDA', '每一欄算出一個結果', 'MAX(BYCOL({1,2;3,4}, LAMBDA(c, SUM(c))))', '6', 'gl', (g, f) => Grid.row(eachCol(g, (c) => single(callLambda(f, c))))],
  ['MAKEARRAY', '列數, 欄數, LAMBDA', '用 LAMBDA(列, 欄) 算出一個表格', 'SUM(MAKEARRAY(2, 3, LAMBDA(r, c, r*c)))', '18', 'iil', (r, c, f) => grid(r, c, (i, j) => single(callLambda(f, i + 1, j + 1)))]
]);

const kindOf = (v) => (v instanceof Grid ? 64 : v instanceof CalcError ? 16 : v instanceof Lambda ? 128 : typeof v === 'boolean' ? 4 : typeof v === 'string' ? 2 : 1);
const CODES = ['#NULL!', '#DIV/0!', '#VALUE!', '#REF!', '#NAME?', '#NUM!', '#N/A'];
const parity = (want) => (v) => { if (typeof v === 'boolean') fail('#VALUE!', '這裡要放數字。'); return Math.abs(Math.trunc(toNumber(v))) % 2 === want; };
/** 清單就看有幾項，文字就看有沒有字。 */
const isEmpty = (v) => (v instanceof Grid ? !flat(v).some((x) => !isBlank(x)) : isBlank(v) || (typeof v === 'string' && !v.trim()));

define('資訊', [
  ['ISBLANK', '值', '是不是空白格', 'ISBLANK("")', 'FALSE', 'v', (v) => v === null, { errs: true }],
  ['ISNUMBER', '值', '是不是數字（日期也算）', 'ISNUMBER(12)', 'TRUE', 'v', isNumeric, { errs: true }],
  ['ISTEXT', '值', '是不是文字', 'ISTEXT("你好")', 'TRUE', 'v', (v) => typeof v === 'string', { errs: true }],
  ['ISNONTEXT', '值', '是不是文字以外的東西', 'ISNONTEXT(12)', 'TRUE', 'v', (v) => typeof v !== 'string', { errs: true }],
  ['ISLOGICAL', '值', '是不是 TRUE 或 FALSE', 'ISLOGICAL(TRUE)', 'TRUE', 'v', (v) => typeof v === 'boolean', { errs: true }],
  ['ISDATE', '值', '是不是日期', 'ISDATE(DATE(2026,12,24))', 'TRUE', 'v', (v) => isDate(v) || (typeof v === 'string' && !!parseDate(v)), { errs: true }],
  ['ISERROR', '值', '是不是錯誤', 'ISERROR(1/0)', 'TRUE', 'v', (v) => v instanceof CalcError, { errs: true }],
  ['ISERR', '值', '是不是 #N/A 以外的錯誤', 'ISERR(NA())', 'FALSE', 'v', (v) => v instanceof CalcError && v.code !== '#N/A', { errs: true }],
  ['ISNA', '值', '是不是找不到資料（#N/A）', 'ISNA(NA())', 'TRUE', 'v', (v) => v instanceof CalcError && v.code === '#N/A', { errs: true }],
  ['ISEVEN', '數字', '是不是偶數', 'ISEVEN(4)', 'TRUE', 'v', parity(0)],
  ['ISODD', '數字', '是不是奇數', 'ISODD(4)', 'FALSE', 'v', parity(1)],
  ['ISREF', '值', '是不是儲存格參照', 'ISREF(A1)', 'TRUE', 'a', (v) => v instanceof Grid && !!v.ref, { errs: true }],
  ['ISFORMULA', '儲存格', '這一格是不是算式', 'ISFORMULA(A1)', 'FALSE', 'g', (ctx, g) => !!ctx.formulaAt?.(g.ref), { ctx: true, errs: true }],
  ['EMPTY', '值', '有沒有內容；清單沒有項目也算空', 'EMPTY("")', 'TRUE', 'a', isEmpty, { errs: true }],
  ['N', '值', '換成數字，文字會變成 0', 'N(TRUE)', '1', 'v', (v) => (isNumeric(v) ? +v : v === true ? 1 : 0)],
  ['NA', '', '產生「找不到資料」的錯誤，畫圖表時會略過', 'ISNA(NA())', 'TRUE', '', () => new CalcError('#N/A')],
  ['TYPE', '值', '值的種類：1 數字、2 文字、4 是非、16 錯誤、64 範圍', 'TYPE("你好")', '2', 'a', (v) => kindOf(isMany(v) ? v : single(v)), { errs: true }],
  ['ERROR.TYPE', '值', '錯誤的編號，2 是除以零、7 是找不到', 'ERROR.TYPE(1/0)', '2', 'v', (v) => { const i = v instanceof CalcError ? CODES.indexOf(v.code) : -1; return i < 0 ? new CalcError('#N/A', '這不是錯誤值。') : i + 1; }, { errs: true }]
]);
