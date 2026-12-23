// 機率分布與檢定。
import { define } from './registry.mjs';
import { deviation } from './stats.mjs';
import { combine } from './math.mjs';
import { fail, flat, mean, need, numbersOf, pairs, sum } from './shared.mjs';
import { isNumeric } from '../values.mjs';
import { betaI, erf, erfc, gamma, gammaLn, gammaP, gammaQ, invert, normalCdf, normalInv, normalPdf, studentCdf } from './distributions.mjs';

const prob = (p) => need(p > 0 && p < 1, '機率要在 0 和 1 之間。');
const MOST_SHAPE = 1e8, MOST = 1e9, TOO_MANY = '次數太多了，最多 10 億。';
function binomial(k, n, p, cumulative) {
  k = Math.trunc(k); n = Math.trunc(n);
  need(k >= 0 && k <= n && p >= 0 && p <= 1, '次數要在 0 到總次數之間，機率要在 0 到 1。');
  need(n <= MOST, TOO_MANY);
  const one = (i) => (p === 0 ? +(i === 0) : p === 1 ? +(i === n) : n < 1000 ? combine(n, i) * p ** i * (1 - p) ** (n - i) : Math.exp(gammaLn(n + 1) - gammaLn(i + 1) - gammaLn(n - i + 1) + i * Math.log(p) + (n - i) * Math.log(1 - p)));
  if (!cumulative) return one(k);
  return k >= n || p === 0 ? 1 : p === 1 ? 0 : 1 - betaI(p, k + 1, n - k);
}
const poisson = (k, m, cumulative) => { k = Math.trunc(k); need(k >= 0 && m >= 0, '不能是負的。'); return cumulative ? gammaQ(k + 1, m) : m === 0 ? +(k === 0) : Math.exp(-m + k * Math.log(m) - gammaLn(k + 1)); };
const normal = (x, m, sd, cumulative) => { need(sd > 0, '標準差要大於 0。'); const z = (x - m) / sd; return cumulative ? normalCdf(z) : normalPdf(z) / sd; };
const normalInverse = (p, m, sd) => { prob(p); need(sd > 0, '標準差要大於 0。'); return m + sd * normalInv(p); };
const degree = (df) => { need(df >= 1 && df <= MOST_SHAPE, '自由度要在 1 到 1 億之間。'); return Math.trunc(df); };
const chiCdf = (x, df) => (x < 0 ? 0 : gammaP(df / 2, x / 2));

const studentPdf = (t, df) => Math.exp(gammaLn((df + 1) / 2) - gammaLn(df / 2)) / Math.sqrt(df * Math.PI) * (1 + t * t / df) ** (-(df + 1) / 2);
const chiPdf = (x, df) => gammaPdf(x, df / 2, 2);

const fCdf = (x, a, b) => betaI(a * x / (a * x + b), a / 2, b / 2);
const fTail = (x, a, b) => betaI(b / (b + a * x), b / 2, a / 2);
function fPdf(x, a, b) {
  if (x === 0) { need(a >= 2, '自由度小於 2 時，0 的密度是無限大。'); return a === 2 ? 1 : 0; }
  return Math.exp(lnBeta(a / 2, b / 2) + a / 2 * Math.log(a / b) + (a / 2 - 1) * Math.log(x) - (a + b) / 2 * Math.log(1 + a * x / b));
}
const fInverse = (p, a, b) => { need(p >= 0 && p < 1, '機率要在 0 和 1 之間。'); const m = degree(a), n = degree(b); return p === 0 ? 0 : invert((x) => fCdf(x, m, n), p, 0, 4); };

/** 1 ÷ B(a, b) 的對數。 */
const lnBeta = (a, b) => gammaLn(a + b) - gammaLn(a) - gammaLn(b);
const shape = (...list) => need(list.every((x) => x > 0 && x <= MOST_SHAPE), '形狀和大小的參數要大於 0，最多 1 億。');
function gammaPdf(x, a, scale) {
  if (x === 0) { need(a >= 1, '形狀小於 1 時，0 的密度是無限大。'); return a === 1 ? 1 / scale : 0; }
  return Math.exp((a - 1) * Math.log(x) - x / scale - a * Math.log(scale) - gammaLn(a));
}
function gammaDist(x, a, scale, cumulative) { shape(a, scale); need(x >= 0, '不能是負的。'); return cumulative ? gammaP(a, x / scale) : gammaPdf(x, a, scale); }
function gammaInverse(p, a, scale) { shape(a, scale); need(p >= 0 && p < 1, '機率要在 0 和 1 之間。'); return p === 0 ? 0 : scale * invert((x) => gammaP(a, x), p, 0, a + 4 * Math.sqrt(a)); }

/** 有上下限的 Beta 分布，沒給就是 0 到 1。 */
function betaDist(x, a, b, cumulative, lo = 0, hi = 1) {
  shape(a, b); need(hi > lo && x >= lo && x <= hi, '數字要在下限和上限之間。');
  const y = (x - lo) / (hi - lo);
  if (cumulative) return betaI(y, a, b);
  if (y === 0 || y === 1) { const k = y === 0 ? a : b; need(k >= 1, '邊界上的密度是無限大。'); return k > 1 ? 0 : (a + b - 1) / (hi - lo); }
  return Math.exp(lnBeta(a, b) + (a - 1) * Math.log(y) + (b - 1) * Math.log(1 - y)) / (hi - lo);
}
function betaInverse(p, a, b, lo = 0, hi = 1) { shape(a, b); prob(p); need(hi > lo, '上限要比下限大。'); return lo + (hi - lo) * invert((x) => betaI(x, a, b), p, 0, 1); }

const logNormal = (x, m, sd, cumulative) => { need(x > 0 && sd > 0, '數字和標準差都要大於 0。'); const z = (Math.log(x) - m) / sd; return cumulative ? normalCdf(z) : normalPdf(z) / (x * sd); };
const weibull = (x, a, scale, cumulative) => { shape(a, scale); need(x >= 0, '不能是負的。'); const r = (x / scale) ** a; return cumulative ? -Math.expm1(-r) : x === 0 ? (a === 1 ? 1 / scale : a > 1 ? 0 : fail('#NUM!', '形狀小於 1 時，0 的密度是無限大。')) : a / x * r * Math.exp(-r); };

/** 失敗 f 次之後才成功 s 次的機率。 */
function negativeBinomial(f, s, p, cumulative) {
  f = Math.trunc(f); s = Math.trunc(s);
  need(f >= 0 && s >= 1 && p > 0 && p <= 1, '失敗次數不能是負的，成功次數至少 1，機率要在 0 到 1。');
  if (cumulative) return betaI(p, s, f + 1);
  return p === 1 ? +(f === 0) : Math.exp(gammaLn(f + s) - gammaLn(f + 1) - gammaLn(s) + s * Math.log(p) + f * Math.log1p(-p));
}
/** 抽出 n 個、裡面剛好有 k 個是要的；全部有 total 個，其中 good 個是要的。 */
function hypergeometric(k, n, good, total, cumulative) {
  [k, n, good, total] = [k, n, good, total].map(Math.trunc);
  need(k >= 0 && n >= 0 && n <= total && good >= 0 && good <= total, '個數不能是負的，也不能超過全部。');
  const one = (i) => (i > good || n - i > total - good || i > n ? 0 : Math.exp(lnChoose(good, i) + lnChoose(total - good, n - i) - lnChoose(total, n)));
  need(total <= MOST, TOO_MANY);
  if (!cumulative) return total < 1000 && k <= good && k <= n && n - k <= total - good ? combine(good, k) * combine(total - good, n - k) / combine(total, n) : one(k);
  const low = Math.max(0, n - (total - good)), high = Math.min(n, good);
  if (k >= high) return 1;
  // 從 k 往比較小的那一頭加，加到看不出差別就停，個數很多時才不用全部加完
  const down = k < n * good / total, first = down ? k : k + 1;
  let s = 0;
  for (let i = first, t = one(first); i >= low && i <= high; i += down ? -1 : 1) {
    s += t;
    if (t < s * 1e-18) break;
    t *= down ? i * (total - good - n + i) / ((good - i + 1) * (n - i + 1)) : (good - i) * (n - i) / ((i + 1) * (total - good - n + i + 1));
  }
  return down ? Math.min(1, s) : Math.max(0, 1 - s);
}
const lnChoose = (n, k) => gammaLn(n + 1) - gammaLn(k + 1) - gammaLn(n - k + 1);

/** 累積機率第一次到達 goal 的次數。 */
function binomialInverse(n, p, goal) {
  n = Math.trunc(n);
  need(n >= 0 && p >= 0 && p <= 1 && goal > 0 && goal < 1, '次數不能是負的，機率要在 0 和 1 之間。');
  need(n <= MOST, TOO_MANY);
  let lo = 0, hi = n;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (binomial(mid, n, p, true) >= goal) hi = mid; else lo = mid + 1; }
  return lo;
}
function binomialRange(n, p, from, to = from) {
  need(from >= 0 && from <= to && to <= n, '次數的範圍不對。');
  return binomial(to, n, p, true) - (Math.trunc(from) > 0 ? binomial(Math.trunc(from) - 1, n, p, true) : 0);
}

/** 兩組的變異數有沒有差別（雙尾）。 */
function fTest(a, b) {
  const x = numbersOf([a]), y = numbersOf([b]), vx = deviation(x, 1), vy = deviation(y, 1);
  need(vx && vy, '其中一組的數字全部都一樣，沒辦法比。', '#DIV/0!');
  const [f, m, n] = vx > vy ? [vx / vy, x.length - 1, y.length - 1] : [vy / vx, y.length - 1, x.length - 1];
  return Math.min(1, 2 * Math.min(fTail(f, m, n), fCdf(f, m, n)));
}
function zTest(g, x, sigma) {
  const list = numbersOf([g]), sd = sigma ?? Math.sqrt(deviation(list, 1));
  need(sd > 0, '標準差要大於 0。', '#DIV/0!');
  return normalCdf(-(mean(list) - x) / (sd / Math.sqrt(list.length)));
}
function probability(values, chances, lo, hi = lo) {
  const x = flat(values), p = flat(chances);
  need(x.length === p.length, '數值和機率的個數要一樣。', '#N/A');
  need(p.every((q) => isNumeric(q) && +q > 0 && +q <= 1) && Math.abs(sum(p.map(Number)) - 1) < 1e-9, '機率都要大於 0，加起來要是 1。');
  return sum(p.filter((_, i) => isNumeric(x[i]) && +x[i] >= lo && +x[i] <= hi).map(Number));
}

/** T.TEST：tails 1 單尾、2 雙尾；type 1 成對、2 變異數相同、3 變異數不同。 */
function tTest(a, b, tails, type) {
  need([1, 2].includes(tails) && [1, 2, 3].includes(type), '尾數是 1 或 2，類型是 1 到 3。');
  let t, df;
  if (type === 1) {
    const d = pairs(a, b).map(([x, y]) => x - y);
    t = mean(d) / Math.sqrt(deviation(d, 1) / d.length); df = d.length - 1;
  } else {
    const x = numbersOf([a]), y = numbersOf([b]), vx = deviation(x, 1) / x.length, vy = deviation(y, 1) / y.length;
    if (type === 2) { df = x.length + y.length - 2; const pooled = (vx * x.length * (x.length - 1) + vy * y.length * (y.length - 1)) / df; t = (mean(x) - mean(y)) / Math.sqrt(pooled * (1 / x.length + 1 / y.length)); } else { t = (mean(x) - mean(y)) / Math.sqrt(vx + vy); df = (vx + vy) ** 2 / (vx ** 2 / (x.length - 1) + vy ** 2 / (y.length - 1)); }
  }
  return (1 - studentCdf(Math.abs(t), df)) * tails;
}

define('統計', [
  ['NORM.DIST', '數字, 平均, 標準差, 累計', '常態分布，累計填 TRUE 是小於這個數字的機率', 'ROUND(NORM.DIST(85, 70, 10, TRUE), 4)', '0.9332', 'nnnb', normal, { alias: ['NORMDIST'] }],
  ['NORM.INV', '機率, 平均, 標準差', '常態分布的反函數', 'ROUND(NORM.INV(0.9, 70, 10), 2)', '82.82', 'nnn', normalInverse, { alias: ['NORMINV'] }],
  ['NORM.S.DIST', 'z, [累計]', '標準常態分布', 'ROUND(NORM.S.DIST(1.96, TRUE), 4)', '0.975', 'nb?', (z, c = true) => (c ? normalCdf(z) : normalPdf(z)), { alias: ['NORMSDIST'] }],
  ['NORM.S.INV', '機率', '標準常態分布的反函數', 'ROUND(NORM.S.INV(0.975), 2)', '1.96', 'n', (p) => { prob(p); return normalInv(p); }, { alias: ['NORMSINV'] }],
  ['BINOM.DIST', '成功次數, 總次數, 機率, 累計', '丟硬幣那種試驗，剛好（或最多）成功幾次的機率', 'ROUND(BINOM.DIST(3, 10, 0.5, FALSE), 4)', '0.1172', 'nnnb', binomial, { alias: ['BINOMDIST'] }],
  ['POISSON.DIST', '次數, 平均次數, 累計', '一段時間內發生幾次的機率', 'ROUND(POISSON.DIST(2, 3, FALSE), 4)', '0.224', 'nnb', poisson, { alias: ['POISSON'] }],
  ['EXPON.DIST', '數字, 每單位次數, 累計', '指數分布，等待時間的機率', 'ROUND(EXPON.DIST(1, 2, TRUE), 4)', '0.8647', 'nnb', (x, l, c) => { need(x >= 0 && l > 0, '數字不能是負的，次數要大於 0。'); return c ? 1 - Math.exp(-l * x) : l * Math.exp(-l * x); }, { alias: ['EXPONDIST'] }],
  ['CONFIDENCE.NORM', '顯著水準, 標準差, 樣本數', '信賴區間的一半寬度', 'ROUND(CONFIDENCE.NORM(0.05, 10, 25), 2)', '3.92', 'nnn', (a, sd, n) => { prob(a); need(sd > 0 && n >= 1, '標準差要大於 0，樣本至少 1 個。'); return normalInv(1 - a / 2) * sd / Math.sqrt(Math.trunc(n)); }, { alias: ['CONFIDENCE'] }],
  ['T.DIST', 't, 自由度, 累計', 't 分布的左尾機率', 'ROUND(T.DIST(2, 10, TRUE), 4)', '0.9633', 'nnb', (t, df, c) => { df = degree(df); return (c ? studentCdf : studentPdf)(t, df); }],
  ['T.DIST.2T', 't, 自由度', 't 分布的雙尾機率', 'ROUND(T.DIST.2T(2, 10), 4)', '0.0734', 'nn', (t, df) => { need(t >= 0, 't 不能是負的。'); return 2 * (1 - studentCdf(t, degree(df))); }],
  ['T.DIST.RT', 't, 自由度', 't 分布的右尾機率', 'ROUND(T.DIST.RT(2, 10), 4)', '0.0367', 'nn', (t, df) => 1 - studentCdf(t, degree(df))],
  ['T.INV', '機率, 自由度', 't 分布的反函數（左尾）', 'ROUND(T.INV(0.975, 10), 3)', '2.228', 'nn', (p, df) => { prob(p); const d = degree(df); return p === 0.5 ? 0 : invert((t) => studentCdf(t, d), p, -10, 10); }],
  ['T.INV.2T', '機率, 自由度', 't 分布的反函數（雙尾）', 'ROUND(T.INV.2T(0.05, 10), 3)', '2.228', 'nn', (p, df) => { need(p > 0 && p <= 1, '機率要在 0 和 1 之間。'); const d = degree(df); return invert((t) => studentCdf(t, d), 1 - p / 2, 0, 10); }, { alias: ['TINV'] }],
  ['T.TEST', '範圍1, 範圍2, 尾數, 類型', '兩組資料的平均有沒有明顯差別，結果小於 0.05 通常當成有', 'ROUND(T.TEST({3,4,5,8,9}, {6,19,3,2,14}, 2, 3), 4)', '0.4313', 'ggii', tTest, { alias: ['TTEST'] }],
  ['CHISQ.DIST', '數字, 自由度, 累計', '卡方分布', 'ROUND(CHISQ.DIST(3, 2, TRUE), 4)', '0.7769', 'nnb', (x, df, c) => { df = degree(df); need(x >= 0, '不能是負的。'); return (c ? chiCdf : chiPdf)(x, df); }],
  ['CHISQ.DIST.RT', '數字, 自由度', '卡方分布的右尾機率', 'ROUND(CHISQ.DIST.RT(18.307, 10), 4)', '0.05', 'nn', (x, df) => { need(x >= 0, '不能是負的。'); return gammaQ(degree(df) / 2, x / 2); }, { alias: ['CHIDIST'] }],
  ['CHISQ.INV', '機率, 自由度', '卡方分布的反函數', 'ROUND(CHISQ.INV(0.95, 10), 3)', '18.307', 'nn', (p, df) => { need(p >= 0 && p < 1, '機率要在 0 和 1 之間。'); const d = degree(df); return p === 0 ? 0 : invert((x) => chiCdf(x, d), p, 0, d * 2); }],
  ['CHISQ.TEST', '實際次數, 期望次數', '實際和期望差得多不多，結果越小差越多', 'ROUND(CHISQ.TEST({58,35;11,25}, {45.35,47.65;17.56,18.44}), 5)', '0.00063', 'gg', (o, e) => { need(o.rows === e.rows && o.cols === e.cols, '兩個範圍的大小要一樣。', '#N/A'); const x = sum(pairs(o, e).map(([a, b]) => (a - b) ** 2 / b)), df = o.rows > 1 && o.cols > 1 ? (o.rows - 1) * (o.cols - 1) : o.rows * o.cols - 1; return gammaQ(df / 2, x / 2); }, { alias: ['CHITEST'] }],
  ['F.DIST.RT', '數字, 自由度1, 自由度2', 'F 分布的右尾機率', 'ROUND(F.DIST.RT(3, 5, 10), 4)', '0.0656', 'nnn', (x, a, b) => { need(x >= 0, '不能是負的。'); return fTail(x, degree(a), degree(b)); }, { alias: ['FDIST'] }],
  ['GAMMA', '數字', 'Gamma 函數，整數時是前一個數的階乘', 'GAMMA(5)', '24', 'n', (x) => { need(!(x <= 0 && Number.isInteger(x)), '0 和負整數沒有 Gamma 值。'); return gamma(x); }],
  ['GAMMALN', '數字', 'Gamma 函數的自然對數', 'ROUND(GAMMALN(10), 4)', '12.8018', 'n', (x) => { need(x > 0, '只能用正數。'); return gammaLn(x); }, { alias: ['GAMMALN.PRECISE'] }],
  ['ERF', '下限, [上限]', '誤差函數', 'ROUND(ERF(1), 4)', '0.8427', 'nn?', (a, b) => (b === undefined ? erf(a) : erf(b) - erf(a)), { alias: ['ERF.PRECISE'] }],
  ['ERFC', '數字', '1 減去誤差函數', 'ROUND(ERFC(1), 4)', '0.1573', 'n', erfc, { alias: ['ERFC.PRECISE'] }],
  ['PHI', 'z', '標準常態分布的密度', 'ROUND(PHI(0), 4)', '0.3989', 'n', normalPdf],
  ['GAUSS', 'z', '落在平均和 z 個標準差之間的機率', 'ROUND(GAUSS(2), 4)', '0.4772', 'n', (z) => erf(z / Math.SQRT2) / 2],
  ['BINOM.DIST.RANGE', '總次數, 機率, 最少, [最多]', '成功次數落在一個範圍裡的機率', 'ROUND(BINOM.DIST.RANGE(10, 0.5, 4, 6), 4)', '0.6563', 'nnnn?', binomialRange],
  ['BINOM.INV', '總次數, 機率, 累積機率', '累積機率第一次到達目標時，成功了幾次', 'BINOM.INV(6, 0.5, 0.75)', '4', 'nnn', binomialInverse, { alias: ['CRITBINOM'] }],
  ['NEGBINOM.DIST', '失敗次數, 成功次數, 機率, 累計', '湊滿成功次數之前，失敗了幾次的機率', 'ROUND(NEGBINOM.DIST(10, 5, 0.25, FALSE), 4)', '0.055', 'nnnb', negativeBinomial],
  ['NEGBINOMDIST', '失敗次數, 成功次數, 機率', '湊滿成功次數之前，剛好失敗幾次的機率', 'ROUND(NEGBINOMDIST(10, 5, 0.25), 4)', '0.055', 'nnn', (f, s, p) => negativeBinomial(f, s, p, false)],
  ['HYPGEOM.DIST', '抽中幾個, 抽幾個, 全部有幾個要的, 全部幾個, 累計', '抽籤不放回，剛好（或最多）抽中幾個的機率', 'ROUND(HYPGEOM.DIST(1, 4, 8, 20, FALSE), 4)', '0.3633', 'nnnnb', hypergeometric],
  ['HYPGEOMDIST', '抽中幾個, 抽幾個, 全部有幾個要的, 全部幾個', '抽籤不放回，剛好抽中幾個的機率', 'ROUND(HYPGEOMDIST(1, 4, 8, 20), 4)', '0.3633', 'nnnn', (k, n, m, t) => hypergeometric(k, n, m, t, false)],
  ['WEIBULL.DIST', '數字, 形狀, 大小, 累計', '韋伯分布，常用在產品壽命', 'ROUND(WEIBULL.DIST(105, 20, 100, TRUE), 4)', '0.9296', 'nnnb', weibull, { alias: ['WEIBULL'] }],
  ['GAMMA.DIST', '數字, 形狀, 大小, 累計', 'Gamma 分布', 'ROUND(GAMMA.DIST(10, 9, 2, TRUE), 4)', '0.0681', 'nnnb', gammaDist, { alias: ['GAMMADIST'] }],
  ['GAMMA.INV', '機率, 形狀, 大小', 'Gamma 分布的反函數', 'ROUND(GAMMA.INV(0.5, 9, 2), 3)', '17.338', 'nnn', gammaInverse, { alias: ['GAMMAINV'] }],
  ['BETA.DIST', '數字, α, β, 累計, [下限], [上限]', 'Beta 分布，常用在比例的估計', 'ROUND(BETA.DIST(0.5, 8, 10, TRUE), 4)', '0.6855', 'nnnbn?n?', betaDist],
  ['BETADIST', '數字, α, β, [下限], [上限]', 'Beta 分布的累積機率', 'ROUND(BETADIST(0.5, 8, 10), 4)', '0.6855', 'nnnn?n?', (x, a, b, lo, hi) => betaDist(x, a, b, true, lo, hi)],
  ['BETA.INV', '機率, α, β, [下限], [上限]', 'Beta 分布的反函數', 'ROUND(BETA.INV(0.5, 8, 10), 4)', '0.4423', 'nnnn?n?', betaInverse, { alias: ['BETAINV'] }],
  ['LOGNORM.DIST', '數字, 平均, 標準差, 累計', '對數常態分布', 'ROUND(LOGNORM.DIST(4, 3.5, 1.2, TRUE), 4)', '0.0391', 'nnnb', logNormal],
  ['LOGNORMDIST', '數字, 平均, 標準差', '對數常態分布的累積機率', 'ROUND(LOGNORMDIST(4, 3.5, 1.2), 4)', '0.0391', 'nnn', (x, m, sd) => logNormal(x, m, sd, true)],
  ['LOGNORM.INV', '機率, 平均, 標準差', '對數常態分布的反函數', 'ROUND(LOGNORM.INV(0.5, 1, 1), 4)', '2.7183', 'nnn', (p, m, sd) => Math.exp(normalInverse(p, m, sd)), { alias: ['LOGINV'] }],
  ['TDIST', 't, 自由度, 尾數', 't 分布的單尾或雙尾機率', 'ROUND(TDIST(2, 10, 2), 4)', '0.0734', 'nni', (t, df, tails) => { need(t >= 0 && (tails === 1 || tails === 2), 't 不能是負的，尾數是 1 或 2。'); return tails * (1 - studentCdf(t, degree(df))); }],
  ['CONFIDENCE.T', '顯著水準, 標準差, 樣本數', '樣本少的時候用的信賴區間，一半寬度', 'ROUND(CONFIDENCE.T(0.05, 10, 25), 2)', '4.13', 'nnn', (a, sd, n) => { prob(a); need(sd > 0, '標準差要大於 0。'); need(Math.trunc(n) >= 2, '樣本至少 2 個。', '#DIV/0!'); const size = Math.trunc(n); return invert((t) => studentCdf(t, size - 1), 1 - a / 2, 0, 10) * sd / Math.sqrt(size); }],
  ['CHISQ.INV.RT', '機率, 自由度', '卡方分布的反函數（右尾），查臨界值用', 'ROUND(CHISQ.INV.RT(0.05, 10), 3)', '18.307', 'nn', (p, df) => { need(p > 0 && p <= 1, '機率要在 0 和 1 之間。'); const d = degree(df); return p === 1 ? 0 : invert((x) => -gammaQ(d / 2, x / 2), -p, 0, d * 2); }, { alias: ['CHIINV'] }],
  ['F.DIST', '數字, 自由度1, 自由度2, 累計', 'F 分布', 'ROUND(F.DIST(3, 5, 10, TRUE), 4)', '0.9344', 'nnnb', (x, a, b, c) => { need(x >= 0, '不能是負的。'); return (c ? fCdf : fPdf)(x, degree(a), degree(b)); }],
  ['F.INV', '機率, 自由度1, 自由度2', 'F 分布的反函數（左尾）', 'ROUND(F.INV(0.95, 5, 10), 3)', '3.326', 'nnn', fInverse],
  ['F.INV.RT', '機率, 自由度1, 自由度2', 'F 分布的反函數（右尾），查臨界值用', 'ROUND(F.INV.RT(0.05, 5, 10), 3)', '3.326', 'nnn', (p, a, b) => { need(p > 0 && p <= 1, '機率要在 0 和 1 之間。'); return p === 1 ? 0 : 1 / fInverse(p, b, a); }, { alias: ['FINV'] }],
  ['F.TEST', '範圍1, 範圍2', '兩組資料的分散程度有沒有明顯差別', 'ROUND(F.TEST({6,7,9,15,21}, {20,28,31,38,40}), 4)', '0.6483', 'gg', fTest, { alias: ['FTEST'] }],
  ['Z.TEST', '範圍, 要比的平均, [標準差]', '平均是不是明顯比某個數字大，結果越小越明顯', 'ROUND(Z.TEST({3,6,7,8,6,5,4,2,1,9}, 4), 4)', '0.0906', 'gnn?', zTest, { alias: ['ZTEST'] }],
  ['PROB', '數值範圍, 機率範圍, 下限, [上限]', '數值落在範圍裡的機率加總', 'PROB({0,1,2,3}, {0.2,0.3,0.1,0.4}, 1, 3)', '0.8', 'ggnn?', probability],
  ['FISHER', '相關係數', '把相關係數轉換成接近常態分布的值', 'ROUND(FISHER(0.5), 4)', '0.5493', 'n', (x) => { need(x > -1 && x < 1, '要在 -1 和 1 之間。'); return Math.atanh(x); }],
  ['FISHERINV', '數字', 'FISHER 的反函數', 'ROUND(FISHERINV(0.5493), 4)', '0.5', 'n', Math.tanh]
]);
