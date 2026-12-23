import { define } from './registry.mjs';
import { CalcError, DateValue, Grid, isNumeric, tidy, toNumber } from '../values.mjs';
import { eachNumber, fail, floorTo, mean, need, numbersOf, pairs, roundBy, roundTo, sorted, sum } from './shared.mjs';

const angle = (x) => x * Math.PI / 180;

function addUp({ s, clocks, count }, each) {
  each((v) => { count++; if (typeof v === 'number') s += v; else { s += v.serial; if (v.kind === 'time' || v.kind === 'duration') clocks++; } });
  return { s, clocks, count };
}
/** 全部都是時刻或時數，加起來就是總時數（可以超過 24 小時）。 */
function sumOf(args) {
  const [only] = args, start = { s: 0, clocks: 0, count: 0 };
  const { s, clocks, count } = (args.length === 1 && only instanceof Grid && only.resume?.('SUM', start, addUp)) || addUp(start, (fn) => eachNumber(args, fn));
  if (count && clocks === count) return new DateValue(s, 'duration');
  return count > 1 && Math.abs(s) < 1e-9 ? snap(s, args) : s;
}
/** 0.3-0.2-0.1 會剩下 -2.8e-17，當成 0 才合理。 */
function snap(s, args) {
  let big = 0;
  eachNumber(args, (v) => { big = Math.max(big, Math.abs(+v)); });
  return Math.abs(s) < big * 1e-14 ? 0 : s;
}

export function power(a, b) {
  if (a === 0 && b === 0) fail('#NUM!', '0 的 0 次方沒有定義。');
  if (a === 0 && b < 0) fail('#DIV/0!', '0 的負次方等於除以 0。');
  const r = a ** b;
  need(!Number.isNaN(r), '負數不能開根號，也不能取小數次方。');
  return r;
}
export function modulo(n, d) {
  if (d === 0) fail('#DIV/0!', '除數是 0，沒有餘數。');
  const r = n - d * floorTo(n / d);
  return Math.abs(r) < Math.abs(d) * 1e-13 ? 0 : tidy(r);
}

/** 以 step 為單位往上或往下取。tidy 是為了讓 0.3/0.1 剛好是 3。 */
const toStep = (x, step, how) => { const n = tidy(x / step), near = Math.round(n); return tidy((Math.abs(n - near) < 1e-12 ? near : how(n)) * step); };
function ceilingOld(x, step = 1) {
  if (x === 0 || step === 0) return 0;
  need(!(x > 0 && step < 0), '數字是正的，倍數就不能是負的。');
  return x < 0 && step < 0 ? -toStep(-x, -step, Math.ceil) : toStep(x, step, Math.ceil);
}
function floorOld(x, step = 1) {
  if (x === 0) return 0;
  if (step === 0) fail('#DIV/0!', '倍數不能是 0。');
  need(!(x > 0 && step < 0), '數字是正的，倍數就不能是負的。');
  return x < 0 && step < 0 ? -toStep(-x, -step, Math.floor) : toStep(x, step, Math.floor);
}
const awayFromZero = (x, n) => Math.sign(x) * n;
const evenUp = (x) => awayFromZero(x, Math.ceil(tidy(Math.abs(x)) / 2) * 2) || 0;
const oddUp = (x) => (x === 0 ? 1 : awayFromZero(x, Math.max(1, Math.ceil((tidy(Math.abs(x)) - 1) / 2) * 2 + 1)));

const gcd2 = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
function wholeList(args, name) {
  const list = numbersOf(args).map(Math.trunc);
  need(list.length && list.every((n) => n >= 0 && n < 2 ** 53), `${name} 只能用 0 或正整數。`);
  return list;
}

function factorial(n) {
  n = Math.trunc(n);
  need(n >= 0, '負數沒有階乘。');
  need(n <= 170, '超過 170 的階乘大到算不出來。');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}
export function combine(n, k) {
  n = Math.trunc(n); k = Math.trunc(k);
  need(n >= 0 && k >= 0 && k <= n, '要選的個數不能是負的，也不能比全部還多。');
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k && r !== Infinity; i++) r = r * (n - k + i) / i; // 很快就會大到裝不下，不用乘完
  return r < 2 ** 53 ? Math.round(r) : r;
}
function permute(n, k) {
  n = Math.trunc(n); k = Math.trunc(k);
  need(n >= 0 && k >= 0 && k <= n, '要排的個數不能是負的，也不能比全部還多。');
  let r = 1;
  for (let i = 0; i < k && r !== Infinity; i++) r *= n - i;
  return r;
}

const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
function toRoman(n) {
  need(n >= 0 && n <= 3999, '羅馬數字只能表示 0 到 3999。', '#VALUE!');
  let out = '';
  for (const [v, s] of ROMAN) while (n >= v) { out += s; n -= v; }
  return out;
}
function fromRoman(text) {
  const s = text.trim().toUpperCase(), neg = s[0] === '-', body = neg ? s.slice(1) : s;
  need(/^[MDCLXVI]*$/.test(body), `「${text}」不是羅馬數字。`, '#VALUE!');
  const value = { M: 1000, D: 500, C: 100, L: 50, X: 10, V: 5, I: 1 };
  const total = [...body].reduce((t, ch, i, all) => t + (value[ch] < (value[all[i + 1]] || 0) ? -value[ch] : value[ch]), 0);
  return neg ? -total : total;
}

function toBase(n, radix, width = 0) {
  need(n >= 0 && n < 2 ** 53 && radix >= 2 && radix <= 36, '數字要是正整數，進位要在 2 到 36 之間。');
  need(width >= 0 && width <= 255, '位數要在 0 到 255 之間。');
  return Math.trunc(n).toString(radix).toUpperCase().padStart(Math.trunc(width), '0');
}
function fromBase(text, radix) {
  const s = text.trim().toLowerCase();
  need(radix >= 2 && radix <= 36 && s && [...s].every((c) => parseInt(c, 36) < radix), `「${text}」不是 ${radix} 進位的數字。`);
  return parseInt(s, radix);
}
/** 二、八、十六進位都用固定 10 位的補數表示負數，跟 Excel 一樣。 */
const signedFrom = (radix) => (text) => {
  need(text.trim().length <= 10, '最多 10 位數。');
  const n = text.trim() ? fromBase(text, radix) : 0, full = radix ** 10;
  return n >= full / 2 ? n - full : n;
};
const signedTo = (radix) => (n, width) => {
  const full = radix ** 10, x = Math.trunc(n);
  need(x >= -full / 2 && x < full / 2, `只能轉換 ${-full / 2} 到 ${full / 2 - 1} 之間的整數。`);
  const s = (x < 0 ? x + full : x).toString(radix).toUpperCase();
  need(width === undefined || x < 0 || (s.length <= width && width <= 10), '指定的位數放不下這個數字，或超過 10 位。');
  return width === undefined || x < 0 ? s : s.padStart(width, '0');
};

const between = (from, to) => (text, width) => signedTo(to)(signedFrom(from)(text), width);

const bits = (fn) => (a, b) => {
  need([a, b].every((n) => Number.isInteger(n) && n >= 0 && n < 2 ** 48), '只能用 0 以上、2 的 48 次方以下的整數。');
  return Number(fn(BigInt(a), BigInt(b)));
};
const shiftBits = (dir) => (n, by) => {
  need(Number.isInteger(n) && n >= 0 && n < 2 ** 48 && Math.abs(by) <= 53, '只能移動 0 以上的整數，最多 53 位。');
  const move = Math.trunc(by) * dir, r = move >= 0 ? BigInt(n) << BigInt(move) : BigInt(n) >> BigInt(-move);
  need(r < 1n << 48n, '移動之後的數字太大了。');
  return Number(r);
};

/** 每一格相乘再加總；不是數字的格子當 0。 */
function sumProduct(grids) {
  const [first] = grids;
  need(grids.every((g) => g.rows === first.rows && g.cols === first.cols), '每個範圍的大小要一樣。', '#VALUE!');
  let total = 0;
  first.each((v, r, c) => {
    let p = 1;
    for (const g of grids) {
      const x = g === first ? v : g.at(r, c);
      if (x instanceof CalcError) throw x;
      p *= isNumeric(x) ? +x : 0;
    }
    total += p;
  });
  return total;
}

function matrixOf(g) {
  const m = Array.from({ length: g.rows }, (_, r) => Array.from({ length: g.cols }, (_, c) => {
    const v = g.at(r, c);
    if (v instanceof CalcError) throw v;
    need(isNumeric(v), '矩陣裡每一格都要是數字。', '#VALUE!');
    return +v;
  }));
  return m;
}
/** 高斯消去：回傳行列式；給了 right 會同時把它變成解。 */
function eliminate(m, right) {
  const n = m.length;
  let det = 1;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r;
    if (Math.abs(m[p][i]) < 1e-14) return 0;
    if (p !== i) { [m[i], m[p]] = [m[p], m[i]]; if (right) [right[i], right[p]] = [right[p], right[i]]; det = -det; }
    det *= m[i][i];
    for (let r = 0; r < n; r++) {
      if (r === i || (!right && r < i)) continue;
      const k = m[r][i] / m[i][i];
      if (!k) continue;
      for (let c = i; c < n; c++) m[r][c] -= k * m[i][c];
      if (right) for (let c = 0; c < right[r].length; c++) right[r][c] -= k * right[i][c];
    }
  }
  return det;
}
const square = (g) => { const m = matrixOf(g); need(g.rows === g.cols, '矩陣的列數和欄數要一樣。', '#VALUE!'); return m; };
function inverse(g) {
  const m = square(g), n = m.length, right = m.map((_, i) => Array.from({ length: n }, (_, j) => +(i === j)));
  if (!eliminate(m, right)) fail('#NUM!', '這個矩陣沒有反矩陣。');
  return new Grid(right.map((line, i) => line.map((x) => tidy(x / m[i][i]))));
}
function matrixProduct(a, b) {
  const x = matrixOf(a), y = matrixOf(b);
  need(a.cols === b.rows, '第一個矩陣的欄數要等於第二個矩陣的列數。', '#VALUE!');
  return Grid.make(a.rows, b.cols, (r, c) => sum(x[r].map((v, k) => v * y[k][c])));
}

// ── SUBTOTAL 與 AGGREGATE：略過篩選掉的列、其他小計 ──
const variance = (list, less) => { need(list.length > less, '數字太少，算不出來。', '#DIV/0!'); const m = mean(list); return sum(list.map((x) => (x - m) ** 2)) / (list.length - less); };
const TOTALS = {
  1: mean, 2: (l) => l.length, 4: (l) => (l.length ? l.reduce((a, b) => Math.max(a, b)) : 0), 5: (l) => (l.length ? l.reduce((a, b) => Math.min(a, b)) : 0),
  6: (l) => (l.length ? l.reduce((a, b) => a * b, 1) : 0), 7: (l) => Math.sqrt(variance(l, 1)), 8: (l) => Math.sqrt(variance(l, 0)), 9: sum, 10: (l) => variance(l, 1), 11: (l) => variance(l, 0),
  12: (l) => { need(l.length, '沒有數字。'); const s = sorted(l), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }
};
function visibleValues(ctx, grids, { hidden, manual, errors }) {
  const out = [];
  for (const g of grids) {
    g.each((v, r, c) => {
      if (g.ref && ctx.skipRow && hidden && ctx.skipRow(g.ref, r, manual)) return;
      if (g.ref && ctx.isSubtotal && ctx.isSubtotal(g.ref, r, c)) return;
      if (v instanceof CalcError) { if (errors) return; throw v; }
      out.push(v);
    });
  }
  return out;
}
function subtotal(ctx, code, ...grids) {
  const manual = code > 100, id = manual ? code - 100 : code;
  need(id >= 1 && id <= 11, '第一個參數要是 1 到 11（或 101 到 111），例如 9 是加總。', '#VALUE!');
  return total(id, visibleValues(ctx, grids, { hidden: true, manual }));
}
function total(id, values) {
  if (id === 3) return values.filter((v) => v !== null).length;
  return TOTALS[id](values.filter(isNumeric).map(Number));
}
function aggregate(ctx, code, option, ...rest) {
  need(code >= 1 && code <= 19 && option >= 0 && option <= 7, '第一個參數是 1 到 19，第二個是 0 到 7。', '#VALUE!');
  const how = { hidden: [1, 3, 5, 7].includes(option), manual: true, errors: [2, 3, 6, 7].includes(option) };
  if (code <= 12) return total(code, visibleValues(ctx, rest, how));
  const s = sorted(visibleValues(ctx, rest.slice(0, 1), how).filter(isNumeric).map(Number)), k = rest[1] ? toNumber(rest[1]) : NaN;
  need(s.length && !Number.isNaN(k), '最後要給第幾個，或百分位數。');
  const at = (p) => { need(p >= 0 && p <= s.length - 1, '超出資料的範圍。'); const i = Math.floor(p); return s[i] + (p - i) * ((s[i + 1] ?? s[i]) - s[i]); };
  switch (code) {
    case 13: return modeOf(s);
    case 14: return at(s.length - Math.trunc(k));
    case 15: return at(Math.trunc(k) - 1);
    case 16: return at(k * (s.length - 1));
    case 17: return at(Math.trunc(k) / 4 * (s.length - 1));
    case 18: return at(k * (s.length + 1) - 1);
    default: return at(Math.trunc(k) / 4 * (s.length + 1) - 1);
  }
}
function modeOf(list) {
  let best = null, top = 1;
  const seen = new Map();
  for (const x of list) { const n = (seen.get(x) || 0) + 1; seen.set(x, n); if (n > top) { top = n; best = x; } }
  if (best === null) fail('#N/A', '沒有重複出現的數字，所以沒有眾數。');
  return best;
}

const randomBetween = (ctx, lo, hi) => { const a = Math.ceil(lo), b = Math.floor(hi); need(a <= b, '最小值不能比最大值大。'); return a + Math.floor(ctx.random() * (b - a + 1)); };

define('數學', [
  ['SUM', '數字1, [數字2], …', '把數字加起來，範圍裡的文字和空白會略過', 'SUM(12, 30, 8)', '50', 'a+', (...a) => sumOf(a)],
  ['PRODUCT', '數字1, [數字2], …', '把數字全部乘起來', 'PRODUCT(2, 3, 4)', '24', 'a+', (...a) => { const l = numbersOf(a); return l.length ? l.reduce((x, y) => x * y, 1) : 0; }],
  ['SUMPRODUCT', '範圍1, [範圍2], …', '同位置的格子相乘再加總，常用來算單價乘數量的總額', 'SUMPRODUCT({120,80}, {3,2})', '520', 'g+', (...g) => sumProduct(g)],
  ['SUMSQ', '數字1, [數字2], …', '先平方再加起來', 'SUMSQ(3, 4)', '25', 'a+', (...a) => sum(numbersOf(a).map((x) => x * x))],
  ['SUMX2MY2', '範圍1, 範圍2', '兩邊各自平方再相減，全部加起來', 'SUMX2MY2({3,4}, {1,2})', '20', 'gg', (a, b) => sum(pairs(a, b).map(([x, y]) => x * x - y * y))],
  ['SUMX2PY2', '範圍1, 範圍2', '兩邊各自平方再相加，全部加起來', 'SUMX2PY2({3,4}, {1,2})', '30', 'gg', (a, b) => sum(pairs(a, b).map(([x, y]) => x * x + y * y))],
  ['SUMXMY2', '範圍1, 範圍2', '兩邊相減再平方，全部加起來', 'SUMXMY2({3,4}, {1,2})', '8', 'gg', (a, b) => sum(pairs(a, b).map(([x, y]) => (x - y) ** 2))],
  ['SERIESSUM', 'x, 起始次方, 次方間隔, 係數範圍', '冪級數的和', 'SERIESSUM(2, 0, 1, {1,1,0.5})', '5', 'nnng', (x, n, m, g) => sum(numbersOf([g]).map((k, i) => k * power(x, n + i * m)))],
  ['DELTA', '數字1, [數字2]', '兩個數字一樣是 1，不一樣是 0', 'DELTA(5, 5)', '1', 'nn?', (a, b = 0) => +(a === b)],
  ['GESTEP', '數字, [門檻]', '達到門檻是 1，沒有是 0', 'GESTEP(5, 4)', '1', 'nn?', (x, step = 0) => +(x >= step)],
  ['PERCENTOF', '部分, 全部', '部分佔全部的比例', 'PERCENTOF({20,30}, {20,30,50})', '0.5', 'gg', (a, b) => { const all = sum(numbersOf([b])); if (!all) fail('#DIV/0!', '全部加起來是 0，算不出比例。'); return sum(numbersOf([a])) / all; }],
  ['SUBTOTAL', '功能代號, 範圍1, …', '小計：略過篩選掉的列和其他小計。9 加總、1 平均、3 個數；100 開頭也略過手動隱藏的列', 'SUBTOTAL(9, A1:A3)', '6', 'ig+', subtotal, { ctx: true, filter: true }],
  ['AGGREGATE', '功能代號, 略過選項, 範圍, [第幾個]', '進階小計，選項 6 可以略過錯誤值', 'AGGREGATE(9, 6, A1:A3)', '6', 'iig+', aggregate, { ctx: true, filter: true, errs: true }],
  ['ABS', '數字', '絕對值，去掉負號', 'ABS(-5)', '5', 'n', Math.abs],
  ['SIGN', '數字', '正數是 1、負數是 -1、零是 0', 'SIGN(-8)', '-1', 'n', Math.sign],
  ['ROUND', '數字, [位數]', '四捨五入到小數第幾位；位數是負的就從整數捨入，-3 是到千位', 'ROUND(3.14159, 2)', '3.14', 'nn?', (x, d = 0) => roundTo(x, d)],
  ['ROUNDUP', '數字, [位數]', '無條件進位', 'ROUNDUP(3.141, 2)', '3.15', 'nn?', (x, d = 0) => roundBy(x, d, (n) => Math.ceil(tidy(n)))],
  ['ROUNDDOWN', '數字, [位數]', '無條件捨去', 'ROUNDDOWN(3.149, 2)', '3.14', 'nn?', (x, d = 0) => roundBy(x, d, (n) => Math.floor(tidy(n)))],
  ['MROUND', '數字, 倍數', '四捨五入到某個數的倍數，例如最接近的 5 元', 'MROUND(63, 5)', '65', 'nn', (x, m) => { if (!x || !m) return 0; need(Math.sign(x) === Math.sign(m), '數字和倍數要同樣是正的或負的。'); return tidy(roundTo(x / m) * m); }],
  ['INT', '數字', '往下取整數，-2.5 會變成 -3', 'INT(8.9)', '8', 'n', floorTo],
  ['TRUNC', '數字, [位數]', '直接去掉小數，不進位', 'TRUNC(-2.7)', '-2', 'nn?', (x, d = 0) => roundBy(x, d, Math.floor)],
  ['CEILING', '數字, [倍數]', '往上取到倍數', 'CEILING(23, 5)', '25', 'nn?', ceilingOld, { alias: ['ISO.CEILING'] }],
  ['CEILING.MATH', '數字, [倍數], [負數往外]', '往上取到倍數，倍數不分正負', 'CEILING.MATH(-5.5, 2)', '-4', 'nnn?', (x, s = 1, mode = 0) => (s === 0 ? 0 : x < 0 && mode ? -toStep(-x, Math.abs(s), Math.ceil) : toStep(x, Math.abs(s), Math.ceil)), { alias: ['CEILING.PRECISE'] }],
  ['FLOOR', '數字, [倍數]', '往下取到倍數', 'FLOOR(23, 5)', '20', 'nn?', floorOld],
  ['FLOOR.MATH', '數字, [倍數], [負數往內]', '往下取到倍數，倍數不分正負', 'FLOOR.MATH(-5.5, 2)', '-6', 'nnn?', (x, s = 1, mode = 0) => (s === 0 ? 0 : x < 0 && mode ? -toStep(-x, Math.abs(s), Math.floor) : toStep(x, Math.abs(s), Math.floor)), { alias: ['FLOOR.PRECISE'] }],
  ['EVEN', '數字', '往外取到最近的偶數', 'EVEN(3)', '4', 'n', evenUp],
  ['ODD', '數字', '往外取到最近的奇數', 'ODD(4)', '5', 'n', oddUp],
  ['MOD', '數字, 除數', '除完的餘數', 'MOD(10, 3)', '1', 'nn', modulo],
  ['QUOTIENT', '數字, 除數', '除完的整數部分', 'QUOTIENT(10, 3)', '3', 'nn', (a, b) => (b === 0 ? fail('#DIV/0!', '除數是 0。') : Math.trunc(tidy(a / b)))],
  ['POWER', '數字, 次方', '次方，和 ^ 一樣', 'POWER(2, 10)', '1024', 'nn', power],
  ['SQRT', '數字', '開根號', 'SQRT(144)', '12', 'n', (x) => (x < 0 ? fail('#NUM!', '負數不能開根號。') : Math.sqrt(x))],
  ['SQRTPI', '數字', '數字乘上圓周率再開根號', 'ROUND(SQRTPI(2), 4)', '2.5066', 'n', (x) => (x < 0 ? fail('#NUM!', '負數不能開根號。') : Math.sqrt(x * Math.PI))],
  ['EXP', '次方', '自然數 e 的次方', 'ROUND(EXP(1), 5)', '2.71828', 'n', Math.exp],
  ['LN', '數字', '自然對數', 'LN(EXP(2))', '2', 'n', (x) => (x <= 0 ? fail('#NUM!', '只有正數才有對數。') : tidy(Math.log(x)))],
  ['LOG', '數字, [底數]', '對數，沒寫底數就是 10', 'LOG(8, 2)', '3', 'nn?', (x, b = 10) => { need(x > 0 && b > 0, '只有正數才有對數。'); if (b === 1) fail('#DIV/0!', '底數不能是 1。'); return b === 10 ? Math.log10(x) : b === 2 ? Math.log2(x) : tidy(Math.log(x) / Math.log(b)); }],
  ['LOG10', '數字', '以 10 為底的對數', 'LOG10(1000)', '3', 'n', (x) => (x <= 0 ? fail('#NUM!', '只有正數才有對數。') : Math.log10(x))],
  ['PI', '', '圓周率', 'ROUND(PI(), 4)', '3.1416', '', () => Math.PI],
  ['GCD', '數字1, [數字2], …', '最大公因數', 'GCD(24, 36)', '12', 'a+', (...a) => wholeList(a, 'GCD').reduce(gcd2)],
  ['LCM', '數字1, [數字2], …', '最小公倍數', 'LCM(4, 6)', '12', 'a+', (...a) => wholeList(a, 'LCM').reduce((x, y) => (x && y ? x / gcd2(x, y) * y : 0))],
  ['FACT', '數字', '階乘，5 的階乘是 5×4×3×2×1', 'FACT(5)', '120', 'n', factorial],
  ['FACTDOUBLE', '數字', '雙階乘，7×5×3×1', 'FACTDOUBLE(7)', '105', 'i', (n) => { need(n >= -1 && n <= 300, '只能用 -1 到 300 的整數。'); let r = 1; for (let i = n; i > 1; i -= 2) r *= i; return r; }],
  ['COMBIN', '全部, 選幾個', '組合數，不管順序有幾種選法', 'COMBIN(5, 2)', '10', 'nn', combine],
  ['COMBINA', '全部, 選幾個', '可以重複選的組合數', 'COMBINA(4, 3)', '20', 'ii', (n, k) => (n === 0 && k === 0 ? 1 : combine(n + k - 1, k))],
  ['PERMUT', '全部, 排幾個', '排列數，順序不同算不同', 'PERMUT(5, 2)', '20', 'nn', permute],
  ['PERMUTATIONA', '全部, 排幾個', '可以重複的排列數', 'PERMUTATIONA(3, 2)', '9', 'ii', (n, k) => { need(n >= 0 && k >= 0, '不能是負的。'); return n ** k; }],
  ['MULTINOMIAL', '數字1, [數字2], …', '總和的階乘除以各自的階乘', 'MULTINOMIAL(2, 3, 4)', '1260', 'a+', (...a) => { const l = wholeList(a, 'MULTINOMIAL'); let n = 0, r = 1; for (const x of l) { n += x; r *= combine(n, x); } return r; }],
  ['RAND', '', '0 到 1 之間的亂數，每次重算都會變', 'RAND() < 1', 'TRUE', '', (ctx) => ctx.random(), { ctx: true, volatile: true }],
  ['RANDBETWEEN', '最小, 最大', '範圍內的隨機整數', 'RANDBETWEEN(5, 5)', '5', 'nn', randomBetween, { ctx: true, volatile: true }],
  ['RADIANS', '角度', '角度換成弧度', 'ROUND(RADIANS(180), 4)', '3.1416', 'n', angle],
  ['DEGREES', '弧度', '弧度換成角度', 'DEGREES(PI())', '180', 'n', (x) => x * 180 / Math.PI],
  ['SIN', '弧度', '正弦；角度要先用 RADIANS 換算', 'ROUND(SIN(RADIANS(30)), 4)', '0.5', 'n', Math.sin],
  ['COS', '弧度', '餘弦', 'ROUND(COS(RADIANS(60)), 4)', '0.5', 'n', Math.cos],
  ['TAN', '弧度', '正切', 'ROUND(TAN(RADIANS(45)), 4)', '1', 'n', Math.tan],
  ['ASIN', '數字', '反正弦，結果是弧度', 'ROUND(DEGREES(ASIN(0.5)), 2)', '30', 'n', Math.asin],
  ['ACOS', '數字', '反餘弦，結果是弧度', 'ROUND(DEGREES(ACOS(0.5)), 2)', '60', 'n', Math.acos],
  ['ATAN', '數字', '反正切，結果是弧度', 'ROUND(DEGREES(ATAN(1)), 2)', '45', 'n', Math.atan],
  ['ATAN2', 'x, y', '從原點看 (x, y) 的方向，結果是弧度', 'ROUND(DEGREES(ATAN2(1, 1)), 2)', '45', 'nn', (x, y) => (x === 0 && y === 0 ? fail('#DIV/0!', 'x 和 y 不能都是 0。') : Math.atan2(y, x))],
  ['SINH', '數字', '雙曲正弦', 'ROUND(SINH(1), 4)', '1.1752', 'n', Math.sinh],
  ['COSH', '數字', '雙曲餘弦', 'ROUND(COSH(1), 4)', '1.5431', 'n', Math.cosh],
  ['TANH', '數字', '雙曲正切', 'ROUND(TANH(1), 4)', '0.7616', 'n', Math.tanh],
  ['ASINH', '數字', '反雙曲正弦', 'ROUND(ASINH(1), 4)', '0.8814', 'n', Math.asinh],
  ['ACOSH', '數字', '反雙曲餘弦', 'ROUND(ACOSH(2), 4)', '1.317', 'n', Math.acosh],
  ['ATANH', '數字', '反雙曲正切', 'ROUND(ATANH(0.5), 4)', '0.5493', 'n', Math.atanh],
  ['COT', '弧度', '餘切', 'ROUND(COT(1), 4)', '0.6421', 'n', (x) => (x === 0 ? fail('#DIV/0!', '0 沒有餘切。') : 1 / Math.tan(x))],
  ['SEC', '弧度', '正割', 'ROUND(SEC(1), 4)', '1.8508', 'n', (x) => 1 / Math.cos(x)],
  ['CSC', '弧度', '餘割', 'ROUND(CSC(1), 4)', '1.1884', 'n', (x) => (x === 0 ? fail('#DIV/0!', '0 沒有餘割。') : 1 / Math.sin(x))],
  ['COTH', '數字', '雙曲餘切', 'ROUND(COTH(1), 4)', '1.313', 'n', (x) => (x === 0 ? fail('#DIV/0!', '0 沒有雙曲餘切。') : 1 / Math.tanh(x))],
  ['SECH', '數字', '雙曲正割', 'ROUND(SECH(1), 4)', '0.6481', 'n', (x) => 1 / Math.cosh(x)],
  ['CSCH', '數字', '雙曲餘割', 'ROUND(CSCH(1), 4)', '0.8509', 'n', (x) => (x === 0 ? fail('#DIV/0!', '0 沒有雙曲餘割。') : 1 / Math.sinh(x))],
  ['ACOT', '數字', '反餘切，結果是弧度', 'ROUND(ACOT(2), 4)', '0.4636', 'n', (x) => Math.PI / 2 - Math.atan(x)],
  ['ACOTH', '數字', '反雙曲餘切', 'ROUND(ACOTH(2), 4)', '0.5493', 'n', (x) => { need(Math.abs(x) > 1, '要大於 1 或小於 -1。'); return Math.atanh(1 / x); }],
  ['ROMAN', '數字', '換成羅馬數字', 'ROMAN(2026)', 'MMXXVI', 'i', toRoman],
  ['ARABIC', '羅馬數字', '羅馬數字換回一般數字', 'ARABIC("MMXXVI")', '2026', 's', fromRoman],
  ['BASE', '數字, 進位, [最少位數]', '換成 2 到 36 進位', 'BASE(255, 16)', 'FF', 'iii?', toBase],
  ['DECIMAL', '文字, 進位', '把 2 到 36 進位的文字換回十進位', 'DECIMAL("FF", 16)', '255', 'si', fromBase],
  ['BIN2DEC', '二進位', '二進位換十進位', 'BIN2DEC("1010")', '10', 's', signedFrom(2)],
  ['DEC2BIN', '數字, [位數]', '十進位換二進位', 'DEC2BIN(10, 8)', '00001010', 'ni?', signedTo(2)],
  ['OCT2DEC', '八進位', '八進位換十進位', 'OCT2DEC("17")', '15', 's', signedFrom(8)],
  ['DEC2OCT', '數字, [位數]', '十進位換八進位', 'DEC2OCT(15)', '17', 'ni?', signedTo(8)],
  ['HEX2DEC', '十六進位', '十六進位換十進位', 'HEX2DEC("FF")', '255', 's', signedFrom(16)],
  ['DEC2HEX', '數字, [位數]', '十進位換十六進位', 'DEC2HEX(255)', 'FF', 'ni?', signedTo(16)],
  ['BIN2OCT', '二進位, [位數]', '二進位換八進位', 'BIN2OCT("1111")', '17', 'si?', between(2, 8)],
  ['BIN2HEX', '二進位, [位數]', '二進位換十六進位', 'BIN2HEX("11111111")', 'FF', 'si?', between(2, 16)],
  ['OCT2BIN', '八進位, [位數]', '八進位換二進位', 'OCT2BIN("17")', '1111', 'si?', between(8, 2)],
  ['OCT2HEX', '八進位, [位數]', '八進位換十六進位', 'OCT2HEX("377")', 'FF', 'si?', between(8, 16)],
  ['HEX2BIN', '十六進位, [位數]', '十六進位換二進位', 'HEX2BIN("F")', '1111', 'si?', between(16, 2)],
  ['HEX2OCT', '十六進位, [位數]', '十六進位換八進位', 'HEX2OCT("F")', '17', 'si?', between(16, 8)],
  ['BITAND', '數字1, 數字2', '每個位元都是 1 才是 1', 'BITAND(12, 10)', '8', 'nn', bits((a, b) => a & b)],
  ['BITOR', '數字1, 數字2', '其中一個位元是 1 就是 1', 'BITOR(12, 10)', '14', 'nn', bits((a, b) => a | b)],
  ['BITXOR', '數字1, 數字2', '兩個位元不同才是 1', 'BITXOR(12, 10)', '6', 'nn', bits((a, b) => a ^ b)],
  ['BITLSHIFT', '數字, 幾位', '位元往左移', 'BITLSHIFT(4, 2)', '16', 'ni', shiftBits(1)],
  ['BITRSHIFT', '數字, 幾位', '位元往右移', 'BITRSHIFT(16, 2)', '4', 'ni', shiftBits(-1)],
  ['MMULT', '矩陣1, 矩陣2', '矩陣相乘', 'SUM(MMULT({1,2;3,4}, {1;1}))', '10', 'gg', matrixProduct],
  ['MDETERM', '矩陣', '行列式', 'MDETERM({1,2;3,4})', '-2', 'g', (g) => { const m = square(g); return tidy(eliminate(m, null)); }],
  ['MINVERSE', '矩陣', '反矩陣', 'SUM(MINVERSE({2,0;0,4}))', '0.75', 'g', inverse],
  ['MUNIT', '大小', '單位矩陣', 'SUM(MUNIT(3))', '3', 'i', (n) => { need(n >= 1 && n <= 1000, '大小要在 1 到 1000。', '#VALUE!'); return Grid.make(n, n, (r, c) => +(r === c)); }]
]);

export { modeOf };
