// 函式庫共用的小工具：收集數字、逐格套用、捨入。
import { CalcError, DateValue, Grid, Lambda, flat, isBlank, isNumeric, tidy, toNumber } from '../values.mjs';

export const fail = (code, why) => { throw new CalcError(code, why); };
export const need = (ok, why, code = '#NUM!') => { if (!ok) throw new CalcError(code, why); };
export const MAX_CELLS = 1000000;

/** 彙總函式的共同規則：直接寫在括號裡的值會換算成數字，範圍裡的文字、是非、空白都略過。 */
export function eachNumber(args, fn) {
  for (const a of args) {
    if (a instanceof Grid) a.eachNumber(fn);
    else if (a instanceof CalcError) throw a;
    else if (isNumeric(a)) fn(a);
    else if (a !== undefined) fn(toNumber(a));
  }
}
/** 原本的值（可能是日期）。 */
export const numericList = (args) => { const out = []; eachNumber(args, (v) => out.push(v)); return out; };
export const numbersOf = (args) => { const out = []; eachNumber(args, (v) => out.push(+v)); return out; };

/** COUNTA、AVERAGEA 那一類：文字算 0、TRUE 算 1，空白不算。 */
export function eachValueA(args, fn) {
  const one = (v) => { if (v === null || v === undefined) return; if (v instanceof CalcError) throw v; fn(typeof v === 'string' ? 0 : +toNumber(v)); };
  for (const a of args) if (a instanceof Grid) a.each(one); else one(a);
}

export const sum = (list) => { let s = 0; for (const x of list) s += x; return s; };
export const mean = (list) => { need(list.length, '沒有數字可以平均。', '#DIV/0!'); return sum(list) / list.length; };
export const sorted = (list) => Float64Array.from(list).sort();

/** 好幾個 Grid／單值一起逐格計算；大小不同時，只有一列或一欄的會重複使用，補不到的格子是 #N/A。 */
export function broadcast(values, fn) {
  let rows = 1, cols = 1;
  for (const v of values) if (v instanceof Grid) { if (v.rows > rows) rows = v.rows; if (v.cols > cols) cols = v.cols; }
  need(rows * cols <= MAX_CELLS, `結果有 ${rows * cols} 格，太大了。縮小範圍再試。`);
  return Grid.make(rows, cols, (r, c) => {
    const picked = values.map((v) => (v instanceof Grid ? pick(v, r, c) : v));
    return attempt(() => fn(...picked));
  });
}
export function pick(g, r, c) {
  const row = g.rows === 1 ? 0 : r, col = g.cols === 1 ? 0 : c;
  return row < g.rows && col < g.cols ? g.at(row, col) : new CalcError('#N/A', '兩邊的範圍大小不一樣，這一格對不到。');
}
export const isMany = (v) => v instanceof Grid && v.rows * v.cols !== 1;

/** 執行一小段，把丟出來的錯誤值接回來當結果。 */
export function attempt(fn) {
  try { return fn(); } catch (e) { if (e instanceof CalcError) return e; throw e; }
}

/** 兩組要成對的數字（CORREL、SLOPE…）；其中一邊不是數字就整對略過。 */
export function pairs(a, b) {
  const x = flat(a), y = flat(b), out = [];
  need(x.length === y.length, `兩組資料的個數不同（${x.length} 個和 ${y.length} 個）。`, '#N/A');
  x.forEach((v, i) => {
    if (v instanceof CalcError) throw v;
    if (y[i] instanceof CalcError) throw y[i];
    if (isNumeric(v) && isNumeric(y[i])) out.push([+v, +y[i]]);
  });
  return out;
}

/** 十進位的位移：1.005 往左移兩位就是 100.5，不會變成 100.49999。 */
function shift(x, d) {
  const [m, e = '0'] = String(x).split('e');
  return Number(`${m}e${+e + d}`);
}
/** how：把放大後的數字變成整數的方法。四捨五入是「0.5 往外」，不是 JS 的往上。 */
export function roundBy(x, digits, how) {
  const d = Math.trunc(digits);
  if (!Number.isFinite(x) || x === 0) return x;
  if (d > 20) return x;
  if (d < -300) return 0;
  const n = shift(how(shift(tidy(Math.abs(x)), d)), -d);
  return x < 0 ? -n : n;
}
export const roundTo = (x, d = 0) => roundBy(x, d, (n) => Math.floor(n + 0.5));

/** 409.99999999999994 其實是 410：先收掉二進位的誤差再取整。 */
export function floorTo(x) {
  const near = Math.round(x);
  return Math.abs(x - near) <= Math.abs(x) * 1e-15 ? near : Math.floor(x);
}

/** 對齊原本的型別：挑出來的是日期，結果就還是日期。 */
export const likeDate = (n, sample) => (sample instanceof DateValue ? new DateValue(n, Number.isInteger(n) || sample.kind !== 'date' ? sample.kind : 'datetime', sample.offset) : n);

export const callLambda = (f, ...args) => {
  need(f instanceof Lambda, '這裡要放 LAMBDA(參數, 算式)。', '#VALUE!');
  const v = f.call(args);
  if (v instanceof CalcError) throw v;
  return v;
};
export { flat, isBlank, isNumeric };
