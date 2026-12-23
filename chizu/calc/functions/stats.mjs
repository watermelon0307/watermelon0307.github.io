import { define } from './registry.mjs';
import { CalcError, DateValue, Grid, flat, isBlank, isNumeric, tidy, toGrid, toNumber, toText } from '../values.mjs';
import { eachNumber, eachValueA, fail, likeDate, mean, need, numbersOf, numericList, pairs, sorted, sum } from './shared.mjs';
import { modeOf } from './math.mjs';

/** 全是日期的平均還是日期、全是時數的平均還是時數。 */
function averageOf(args) {
  const list = numericList(args);
  need(list.length, '沒有數字可以平均。', '#DIV/0!');
  const m = sum(list.map(Number)) / list.length, [first] = list;
  return first instanceof DateValue && list.every((v) => v instanceof DateValue && v.kind === first.kind) ? likeDate(m, first) : m;
}
function extreme(args, better) {
  let best = null;
  eachNumber(args, (v) => { if (best === null || better(+v, +best)) best = v; });
  return best ?? 0;
}
export function deviation(list, sample) {
  need(list.length > sample, sample ? '至少要有 2 個數字。' : '沒有數字。', '#DIV/0!');
  const m = mean(list);
  let s = 0, drift = 0;
  for (const x of list) { s += (x - m) ** 2; drift += x - m; }
  return (s - drift * drift / list.length) / (list.length - sample);
}
const kth = (g, k, fromTop) => {
  const list = numericList([g]).sort((a, b) => a - b), i = Math.ceil(k);
  need(i >= 1 && i <= list.length, `只有 ${list.length} 個數字，沒有第 ${i} 個。`);
  return list[fromTop ? list.length - i : i - 1];
};

/** 百分位數落在兩筆資料中間時，按比例取中間值。 */
function at(list, pos) {
  const i = Math.floor(pos), rest = pos - i;
  return rest < 1e-12 ? list[i] : list[i] + rest * (list[i + 1] - list[i]);
}
function percentile(g, k) {
  const s = sorted(numbersOf([g]));
  need(s.length && k >= 0 && k <= 1, '百分位要在 0 到 1 之間，而且要有資料。');
  return at(s, k * (s.length - 1));
}
function percentileExc(g, k) {
  const s = sorted(numbersOf([g])), pos = k * (s.length + 1) - 1;
  need(k > 0 && k < 1 && pos >= -1e-9 && pos <= s.length - 1 + 1e-9, '資料太少，或百分位太靠近 0 和 1。');
  return at(s, Math.min(Math.max(pos, 0), s.length - 1));
}
const quarter = (q) => { const n = Math.trunc(q); need(n >= 0 && n <= 4, '四分位要是 0 到 4。'); return n / 4; };
function percentRank(g, x, digits, exclusive) {
  const s = sorted(numbersOf([g])), n = s.length;
  need(n && x >= s[0] && x <= s[n - 1], '這個數字不在資料的範圍裡。', '#N/A');
  let i = 0;
  while (s[i] < x) i++;
  const pos = s[i] === x ? i : i - 1 + (x - s[i - 1]) / (s[i] - s[i - 1]);
  const p = exclusive ? (pos + 1) / (n + 1) : n === 1 ? 1 : pos / (n - 1), unit = 10 ** digits;
  return Math.floor(tidy(p * unit)) / unit;
}

function rank(x, g, order, average) {
  const list = numbersOf([g]), same = list.filter((v) => v === x).length;
  if (!same) fail('#N/A', `資料裡沒有 ${x}，排不出名次。`);
  const ahead = list.filter((v) => (order ? v < x : v > x)).length;
  return average ? ahead + (same + 1) / 2 : ahead + 1;
}

/** 線性迴歸的共同統計量。 */
function regress(ys, xs) {
  const list = pairs(ys, xs);
  need(list.length, '沒有成對的數字。', '#DIV/0!');
  const my = mean(list.map((p) => p[0])), mx = mean(list.map((p) => p[1]));
  let sxx = 0, syy = 0, sxy = 0;
  for (const [y, x] of list) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  return { n: list.length, mx, my, sxx, syy, sxy };
}
const slope = (ys, xs) => { const r = regress(ys, xs); need(r.sxx, 'X 全部都一樣，畫不出趨勢線。', '#DIV/0!'); return r.sxy / r.sxx; };
const correlation = (a, b) => { const r = regress(a, b); need(r.sxx && r.syy, '其中一組資料全部都一樣，算不出相關性。', '#DIV/0!'); return r.sxy / Math.sqrt(r.sxx * r.syy); };
const covariance = (a, b, less) => { const r = regress(a, b); need(r.n > less, '成對的數字太少。', '#DIV/0!'); return r.sxy / (r.n - less); };

function frequency(data, bins) {
  const edges = sorted(numbersOf([bins])), counts = new Array(edges.length + 1).fill(0);
  eachNumber([data], (v) => { let i = 0; while (i < edges.length && +v > edges[i]) i++; counts[i]++; });
  return Grid.column(counts);
}
function modes(args) {
  const seen = new Map();
  for (const x of numbersOf(args)) seen.set(x, (seen.get(x) || 0) + 1);
  const top = Math.max(...seen.values());
  if (!(top > 1)) fail('#N/A', '沒有重複出現的數字，所以沒有眾數。');
  return Grid.column([...seen].filter(([, n]) => n === top).map(([x]) => x));
}
const moments = (args, min) => { const l = numbersOf(args); need(l.length >= min, `至少要有 ${min} 個數字。`, '#DIV/0!'); const m = mean(l), sd = Math.sqrt(deviation(l, 1)); need(sd, '數字全部都一樣，算不出來。', '#DIV/0!'); return { n: l.length, z: l.map((x) => (x - m) / sd) }; };
const skew = (args) => { const { n, z } = moments(args, 3); return n / ((n - 1) * (n - 2)) * sum(z.map((x) => x ** 3)); };
const kurt = (args) => { const { n, z } = moments(args, 4); return n * (n + 1) / ((n - 1) * (n - 2) * (n - 3)) * sum(z.map((x) => x ** 4)) - 3 * (n - 1) ** 2 / ((n - 2) * (n - 3)); };
const positive = (args) => { const l = numbersOf(args); need(l.length && l.every((x) => x > 0), '只能用正數。'); return l; };

const countBlank = (g) => { let n = 0; g.each((v) => { if (v === null || v === '') n++; }); return n + (g.hiddenBlank || 0); };
function count(args) {
  let n = 0;
  for (const a of args) if (a instanceof Grid) a.each((v) => { if (isNumeric(v)) n++; }); else if (!(a instanceof CalcError) && a !== undefined) { try { toNumber(a); n++; } catch { /* 文字不算數字 */ } }
  return n;
}
function countAll(args) {
  let n = 0;
  for (const a of args) if (a instanceof Grid) a.each((v) => { if (v !== null) n++; }); else if (a !== undefined) n++;
  return n;
}
/** 大小寫、全形半形不同算同一種，跟 UNIQUE 的判斷一樣；空白不算。 */
function distinct(args) {
  const seen = new Set();
  for (const v of args.flatMap((a) => flat(toGrid(a)))) if (!isBlank(v)) seen.add(v instanceof CalcError ? v.code : isNumeric(v) ? +v : typeof v === 'string' ? `文字${v.toLowerCase()}` : typeof v === 'boolean' ? v : toText(v));
  return seen.size;
}
const valuesA = (args) => { const out = []; eachValueA(args, (v) => out.push(v)); return out; };
const DATA = '{2,4,4,5,7,9}';

define('統計', [
  ['AVERAGE', '數字1, [數字2], …', '平均值，空白和文字不算', 'AVERAGE(80, 90, 100)', '90', 'a+', (...a) => averageOf(a)],
  ['AVERAGEA', '值1, [值2], …', '平均值，文字算 0、TRUE 算 1', 'AVERAGEA(80, 90, TRUE)', '57', 'a+', (...a) => mean(valuesA(a))],
  ['MEDIAN', '數字1, [數字2], …', '中位數，排序後最中間的那個', `MEDIAN(${DATA})`, '4.5', 'a+', (...a) => { const l = numericList(a).sort((x, y) => x - y), h = l.length >> 1; need(l.length, '沒有數字。'); return l.length % 2 ? l[h] : likeDate((+l[h - 1] + +l[h]) / 2, l[h]); }],
  ['MODE', '數字1, [數字2], …', '眾數，出現最多次的數字', `MODE(${DATA})`, '4', 'a+', (...a) => modeOf(numbersOf(a)), { alias: ['MODE.SNGL'] }],
  ['MODE.MULT', '數字1, [數字2], …', '所有並列的眾數，會往下展開', 'SUM(MODE.MULT({1,1,2,2,3}))', '3', 'a+', (...a) => modes(a)],
  ['MIN', '數字1, [數字2], …', '最小值，日期也可以', 'MIN(12, 5, 30)', '5', 'a+', (...a) => extreme(a, (x, y) => x < y)],
  ['MAX', '數字1, [數字2], …', '最大值，日期也可以', 'MAX(12, 5, 30)', '30', 'a+', (...a) => extreme(a, (x, y) => x > y)],
  ['MINA', '值1, [值2], …', '最小值，文字算 0', 'MINA(3, 5)', '3', 'a+', (...a) => { const l = valuesA(a); return l.length ? l.reduce((x, y) => Math.min(x, y)) : 0; }],
  ['MAXA', '值1, [值2], …', '最大值，文字算 0', 'MAXA(3, 5)', '5', 'a+', (...a) => { const l = valuesA(a); return l.length ? l.reduce((x, y) => Math.max(x, y)) : 0; }],
  ['COUNT', '值1, [值2], …', '有幾個數字（日期也算）', 'COUNT(1, 2, "三")', '2', 'a+', (...a) => count(a), { errs: true }],
  ['COUNTA', '值1, [值2], …', '有幾格不是空白', 'COUNTA(1, 2, "三")', '3', 'a+', (...a) => countAll(a), { errs: true }],
  ['COUNTUNIQUE', '值1, [值2], …', '有幾種不同的內容，重複的只算一次', 'COUNTUNIQUE({"台北","高雄","台北"})', '2', 'a+', (...a) => distinct(a), { errs: true }],
  ['COUNTBLANK', '範圍', '有幾格是空白', 'COUNTBLANK({1,"",3})', '1', 'g', countBlank],
  ['LARGE', '範圍, 第幾大', '第幾大的數字', `LARGE(${DATA}, 2)`, '7', 'gn', (g, k) => kth(g, k, true)],
  ['SMALL', '範圍, 第幾小', '第幾小的數字', `SMALL(${DATA}, 2)`, '4', 'gn', (g, k) => kth(g, k, false)],
  ['RANK', '數字, 範圍, [由小到大]', '排第幾名，同分同名次；第三個參數填 1 是由小到大', `RANK(7, ${DATA})`, '2', 'ngn?', (x, g, o = 0) => rank(x, g, o, false), { alias: ['RANK.EQ'] }],
  ['RANK.AVG', '數字, 範圍, [由小到大]', '排第幾名，同分取平均名次', `RANK.AVG(4, ${DATA})`, '4.5', 'ngn?', (x, g, o = 0) => rank(x, g, o, true)],
  ['STDEV', '數字1, [數字2], …', '樣本標準差，資料是抽樣時用', `ROUND(STDEV(${DATA}), 3)`, '2.483', 'a+', (...a) => Math.sqrt(deviation(numbersOf(a), 1)), { alias: ['STDEV.S'] }],
  ['STDEVP', '數字1, [數字2], …', '母體標準差，資料是全部時用', `ROUND(STDEVP(${DATA}), 3)`, '2.267', 'a+', (...a) => Math.sqrt(deviation(numbersOf(a), 0)), { alias: ['STDEV.P'] }],
  ['STDEVA', '值1, [值2], …', '樣本標準差，文字算 0、TRUE 算 1', 'ROUND(STDEVA(2, 4, TRUE), 4)', '1.5275', 'a+', (...a) => Math.sqrt(deviation(valuesA(a), 1))],
  ['STDEVPA', '值1, [值2], …', '母體標準差，文字算 0、TRUE 算 1', 'ROUND(STDEVPA(2, 4, TRUE), 4)', '1.2472', 'a+', (...a) => Math.sqrt(deviation(valuesA(a), 0))],
  ['VAR', '數字1, [數字2], …', '樣本變異數', `ROUND(VAR(${DATA}), 3)`, '6.167', 'a+', (...a) => deviation(numbersOf(a), 1), { alias: ['VAR.S'] }],
  ['VARP', '數字1, [數字2], …', '母體變異數', `ROUND(VARP(${DATA}), 3)`, '5.139', 'a+', (...a) => deviation(numbersOf(a), 0), { alias: ['VAR.P'] }],
  ['VARA', '值1, [值2], …', '樣本變異數，文字算 0、TRUE 算 1', 'ROUND(VARA(2, 4, TRUE), 4)', '2.3333', 'a+', (...a) => deviation(valuesA(a), 1)],
  ['VARPA', '值1, [值2], …', '母體變異數，文字算 0、TRUE 算 1', 'ROUND(VARPA(2, 4, TRUE), 4)', '1.5556', 'a+', (...a) => deviation(valuesA(a), 0)],
  ['PERCENTILE', '範圍, 百分位', '第幾百分位的數值，0.9 是前 10% 的門檻', `PERCENTILE(${DATA}, 0.9)`, '8', 'gn', percentile, { alias: ['PERCENTILE.INC'] }],
  ['PERCENTILE.EXC', '範圍, 百分位', '第幾百分位的數值，不含頭尾', `PERCENTILE.EXC(${DATA}, 0.5)`, '4.5', 'gn', percentileExc],
  ['QUARTILE', '範圍, 第幾個', '四分位數，1 是前四分之一', `QUARTILE(${DATA}, 1)`, '4', 'gn', (g, q) => percentile(g, quarter(q)), { alias: ['QUARTILE.INC'] }],
  ['QUARTILE.EXC', '範圍, 第幾個', '四分位數，不含頭尾', `QUARTILE.EXC(${DATA}, 1)`, '3.5', 'gn', (g, q) => percentileExc(g, quarter(q))],
  ['PERCENTRANK', '範圍, 數字, [小數位]', '這個數字贏過百分之幾的資料', `PERCENTRANK(${DATA}, 7)`, '0.8', 'gni?', (g, x, d = 3) => percentRank(g, x, d, false), { alias: ['PERCENTRANK.INC'] }],
  ['PERCENTRANK.EXC', '範圍, 數字, [小數位]', '百分比名次，不含頭尾', `PERCENTRANK.EXC(${DATA}, 7)`, '0.714', 'gni?', (g, x, d = 3) => percentRank(g, x, d, true)],
  ['CORREL', '範圍1, 範圍2', '相關係數，1 是完全同方向、-1 是完全反方向', 'CORREL({1,2,3}, {2,4,6})', '1', 'gg', correlation, { alias: ['PEARSON'] }],
  ['COVAR', '範圍1, 範圍2', '母體共變異數', 'ROUND(COVAR({1,2,3}, {2,4,6}), 3)', '1.333', 'gg', (a, b) => covariance(a, b, 0), { alias: ['COVARIANCE.P'] }],
  ['COVARIANCE.S', '範圍1, 範圍2', '樣本共變異數', 'COVARIANCE.S({1,2,3}, {2,4,6})', '2', 'gg', (a, b) => covariance(a, b, 1)],
  ['SLOPE', 'Y範圍, X範圍', '趨勢線的斜率', 'SLOPE({3,5,7}, {1,2,3})', '2', 'gg', slope],
  ['INTERCEPT', 'Y範圍, X範圍', '趨勢線的截距', 'INTERCEPT({3,5,7}, {1,2,3})', '1', 'gg', (y, x) => { const k = slope(y, x), r = regress(y, x); return tidy(r.my - k * r.mx); }],
  ['RSQ', 'Y範圍, X範圍', '趨勢線的準確程度，越接近 1 越準', 'RSQ({3,5,7}, {1,2,3})', '1', 'gg', (y, x) => correlation(y, x) ** 2],
  ['STEYX', 'Y範圍, X範圍', '趨勢線的標準誤差', 'ROUND(STEYX({3,5,8}, {1,2,3}), 4)', '0.4082', 'gg', (y, x) => { const r = regress(y, x); need(r.n > 2 && r.sxx, '至少要有 3 組不同的資料。', '#DIV/0!'); return Math.sqrt(Math.max(0, r.syy - r.sxy ** 2 / r.sxx) / (r.n - 2)); }],
  ['FORECAST', '新的X, Y範圍, X範圍', '照趨勢線推估', 'FORECAST(4, {3,5,7}, {1,2,3})', '9', 'ngg', (x, ys, xs) => { const k = slope(ys, xs), r = regress(ys, xs); return tidy(r.my + k * (x - r.mx)); }, { alias: ['FORECAST.LINEAR'] }],
  ['GEOMEAN', '數字1, [數字2], …', '幾何平均，常用在平均成長率', 'GEOMEAN(2, 8)', '4', 'a+', (...a) => { const l = positive(a); return tidy(Math.exp(sum(l.map(Math.log)) / l.length)); }],
  ['HARMEAN', '數字1, [數字2], …', '調和平均，常用在平均速度', 'HARMEAN(40, 60)', '48', 'a+', (...a) => { const l = positive(a); return tidy(l.length / sum(l.map((x) => 1 / x))); }],
  ['TRIMMEAN', '範圍, 去掉的比例', '去掉頭尾極端值再平均', `TRIMMEAN(${DATA}, 0.4)`, '5', 'gn', (g, p) => { const s = [...sorted(numbersOf([g]))]; need(p >= 0 && p < 1 && s.length, '比例要在 0 到 1 之間。'); const cut = Math.floor(tidy(s.length * p) / 2); return mean(s.slice(cut, s.length - cut)); }],
  ['AVEDEV', '數字1, [數字2], …', '離平均值平均差多少', `AVEDEV(${DATA})`, '1.888888889', 'a+', (...a) => { const l = numbersOf(a), m = mean(l); return mean(l.map((x) => Math.abs(x - m))); }],
  ['DEVSQ', '數字1, [數字2], …', '離平均值的平方和', 'DEVSQ(1, 2, 3)', '2', 'a+', (...a) => { const l = numbersOf(a), m = mean(l); return sum(l.map((x) => (x - m) ** 2)); }],
  ['SKEW', '數字1, [數字2], …', '偏度，正的代表右邊尾巴比較長', `ROUND(SKEW(${DATA}), 3)`, '0.54', 'a+', (...a) => skew(a)],
  ['SKEW.P', '數字1, [數字2], …', '母體的偏度', `ROUND(SKEW.P(${DATA}), 3)`, '0.394', 'a+', (...a) => { const l = numbersOf(a), sd = l.length > 2 ? Math.sqrt(deviation(l, 0)) : 0; need(sd, '至少要有 3 個不同的數字。', '#DIV/0!'); const m = mean(l); return mean(l.map((x) => ((x - m) / sd) ** 3)); }],
  ['KURT', '數字1, [數字2], …', '峰度，越大代表資料越集中', `ROUND(KURT(${DATA}), 3)`, '-0.148', 'a+', (...a) => kurt(a)],
  ['STANDARDIZE', '數字, 平均, 標準差', '換成標準分數（z 分數）', 'STANDARDIZE(85, 70, 10)', '1.5', 'nnn', (x, m, sd) => { need(sd > 0, '標準差要大於 0。'); return (x - m) / sd; }],
  ['FREQUENCY', '資料, 分組上限', '各組有幾個，會往下展開；最後一格是超過上限的', 'SUM(FREQUENCY({1,5,9,12}, {5,10}))', '4', 'gg', frequency]
]);
