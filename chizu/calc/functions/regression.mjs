// 趨勢線：一個或好幾個 X 的最小平方法，LINEST、LOGEST、TREND、GROWTH 共用。
import { define } from './registry.mjs';
import { CalcError, Grid, isNumeric, tidy } from '../values.mjs';
import { mean, need, sum } from './shared.mjs';

const NA = new CalcError('#N/A', '這一格沒有對應的統計數字。');
const numberAt = (g, r, c) => { const v = g.at(r, c); if (v instanceof CalcError) throw v; need(isNumeric(v), 'X 和 Y 的每一格都要是數字，不能有空白。', '#VALUE!'); return +v; };
const cellsOf = (g) => { const out = []; for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) out.push(numberAt(g, r, c)); return out; };

/** X 有幾組：跟 Y 一樣大就是一組；Y 是直的，每一欄一組；Y 是橫的，每一列一組。 */
function variables(ys, xs, news = xs) {
  if (!news) return [Array.from({ length: ys.rows * ys.cols }, (_, i) => i + 1)];
  if (!xs || (xs.rows === ys.rows && xs.cols === ys.cols)) return [cellsOf(news)];
  if (ys.cols === 1) { need(news.cols === xs.cols, '新的 X 欄數要和原本的一樣。', '#REF!'); return Array.from({ length: news.cols }, (_, c) => Array.from({ length: news.rows }, (_r, r) => numberAt(news, r, c))); }
  need(news.rows === xs.rows, '新的 X 列數要和原本的一樣。', '#REF!');
  return Array.from({ length: news.rows }, (_, r) => Array.from({ length: news.cols }, (_c, c) => numberAt(news, r, c)));
}
const checkSize = (ys, xs) => need(!xs || (xs.rows === ys.rows && xs.cols === ys.cols) || (ys.cols === 1 && xs.rows === ys.rows) || (ys.rows === 1 && xs.cols === ys.cols), 'X 和 Y 的筆數要一樣。', '#REF!');

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/**
 * 先減掉平均再逐一正交化（比直接解方程式準）。跟前面幾組重複的 X 係數是 0，不參加自由度。
 * 回傳 { slopes, base, spread: 每個係數的誤差放大倍數, … }。
 */
function fit(y, columns, withBase) {
  const n = y.length, k = columns.length, center = withBase ? columns.map(mean) : columns.map(() => 0), my = withBase ? mean(y) : 0;
  const Y = y.map((v) => v - my), Q = [], R = Array.from({ length: k }, () => new Array(k).fill(0)), used = [];
  columns.forEach((column, j) => {
    const v = column.map((x) => x - center[j]), size = Math.sqrt(dot(v, v));
    for (let pass = 0; pass < 2; pass++) for (const i of used) { const p = dot(Q[i], v); R[i][j] += p; for (let t = 0; t < n; t++) v[t] -= p * Q[i][t]; }
    const left = Math.sqrt(dot(v, v));
    if (!(left > size * 1e-10)) return;
    R[j][j] = left; Q[j] = v.map((x) => x / left); used.push(j);
  });
  const slopes = new Array(k).fill(0), rest = Y.slice();
  const lengths = used.map((j) => { const p = dot(Q[j], rest); for (let t = 0; t < n; t++) rest[t] -= p * Q[j][t]; return p; });
  for (let a = used.length - 1; a >= 0; a--) slopes[used[a]] = (lengths[a] - sum(used.slice(a + 1).map((j) => R[used[a]][j] * slopes[j]))) / R[used[a]][used[a]];
  // R 的反矩陣：每一列的長度就是係數誤差的放大倍數
  const inverse = invertUpper(R, used), spread = slopes.map((_, j) => (used.includes(j) ? Math.sqrt(dot(inverse[j], inverse[j])) : 0));
  const reach = withBase ? Math.sqrt(1 / n + sum(used.map((_, c) => sum(used.map((j) => center[j] * inverse[j][c])) ** 2))) : 0;
  const lost = dot(rest, rest), all = dot(Y, Y);
  return { slopes, base: withBase ? my - sum(slopes.map((m, j) => m * center[j])) : 0, spread, reach, lost, won: Math.max(0, all - lost), all, terms: used.length, free: n - used.length - (withBase ? 1 : 0) };
}
function invertUpper(R, used) {
  const out = [];
  used.forEach((row, a) => { out[row] = new Array(used.length).fill(0); out[row][a] = 1 / R[row][row]; });
  for (let c = 0; c < used.length; c++) for (let a = c - 1; a >= 0; a--) { const i = used[a]; let s = 0; for (let b = a + 1; b <= c; b++) s += R[i][used[b]] * out[used[b]][c]; out[i][c] = -s / R[i][i]; }
  return out;
}

/** LINEST 的版面：係數由後往前排，最後一格是截距；開了統計才有下面四列。 */
function describe(ys, xs, withBase, stats, asPower) {
  checkSize(ys, xs);
  const y = cellsOf(ys);
  if (asPower) need(y.every((v) => v > 0), 'LOGEST 的 Y 只能用正數。');
  const f = fit(asPower ? y.map(Math.log) : y, variables(ys, xs), withBase), k = f.slopes.length, show = asPower ? Math.exp : (v) => v;
  const first = [...f.slopes.slice().reverse().map(show), show(f.base)];
  if (!stats) return new Grid([first]);
  const sigma = f.free > 0 ? Math.sqrt(f.lost / f.free) : 0, pad = (a, b) => [a, b, ...new Array(k - 1).fill(NA)];
  const r2 = f.all ? f.won / f.all : 1;
  const F = f.free > 0 && f.lost ? f.won / f.terms / (f.lost / f.free) : new CalcError('#NUM!', '資料剛好完全落在線上，F 值是無限大。');
  return new Grid([first, [...f.spread.map((s) => s * sigma).reverse(), withBase ? f.reach * sigma : NA], pad(r2, sigma), pad(F, f.free), pad(f.won, f.lost)]);
}

/** 用趨勢線推估新的位置；沒給 X 就當成 1、2、3… */
function trend(ys, xs, news, withBase, asPower) {
  checkSize(ys, xs);
  const y = cellsOf(ys);
  if (asPower) need(y.every((v) => v > 0), 'GROWTH 只能用正數。');
  const columns = variables(ys, xs), f = fit(asPower ? y.map(Math.log) : y, columns, withBase);
  need(f.terms, 'X 全部都一樣，畫不出趨勢線。', '#DIV/0!');
  const target = news ? variables(ys, xs, news) : columns, shape = !news ? ys : columns.length === 1 ? news : ys.cols === 1 ? { rows: news.rows, cols: 1 } : { rows: 1, cols: news.cols };
  return Grid.make(shape.rows, shape.cols, (r, c) => { const i = r * shape.cols + c, v = f.base + sum(f.slopes.map((m, j) => m * target[j][i])); return asPower ? Math.exp(v) : tidy(v); });
}

define('統計', [
  ['TREND', 'Y範圍, [X範圍], [新的X], [要截距]', '照直線趨勢推估一整排；X 可以有好幾欄', 'SUM(TREND({3;5;7}, {1;2;3}, {4;5}))', '20', 'gg?g?b?', (y, x, n, b = true) => trend(y, x, n, b, false)],
  ['GROWTH', 'Y範圍, [X範圍], [新的X], [要截距]', '照指數成長推估一整排', 'ROUND(SUM(GROWTH({2;4;8}, {1;2;3}, {4;5})), 4)', '48', 'gg?g?b?', (y, x, n, b = true) => trend(y, x, n, b, true)],
  ['LINEST', 'Y範圍, [X範圍], [要截距], [要統計]', '直線趨勢的斜率和截距；最後填 TRUE 還會列出誤差、R²、F 值', 'INDEX(LINEST({3;5;7}, {1;2;3}), 1)', '2', 'gg?b?b?', (y, x, b = true, s = false) => describe(y, x, b, s, false)],
  ['LOGEST', 'Y範圍, [X範圍], [要起始值], [要統計]', '指數成長的每期倍數和起始值', 'ROUND(INDEX(LOGEST({2;4;8}, {1;2;3}), 1), 4)', '2', 'gg?b?b?', (y, x, b = true, s = false) => describe(y, x, b, s, true)]
]);
