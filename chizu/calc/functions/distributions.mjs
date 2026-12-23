// 機率分布的數學核心：誤差函數、Gamma、不完全 Beta／Gamma 與反函數。精度目標是 12 位以上。
const SQRT2PI = Math.sqrt(2 * Math.PI);
const MOST_STEPS = 200000; // 參數很大時要跑「參數開根號」那麼多步才會收斂

/** Lanczos 近似（g=7, n=9）。 */
const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function gammaLn(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - gammaLn(1 - x);
  x -= 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
export function gamma(x) {
  if (Number.isInteger(x) && x > 0 && x < 171) { let r = 1; for (let i = 2; i < x; i++) r *= i; return r; }
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  return Math.exp(gammaLn(x));
}

/** 正規化的下不完全 Gamma P(a, x)。小的 x 用級數、大的用連分數，兩邊都收斂得快。 */
export function gammaP(a, x) {
  if (x <= 0) return 0;
  return x < a + 1 ? gammaSeries(a, x) : 1 - gammaFraction(a, x);
}
export const gammaQ = (a, x) => (x <= 0 ? 1 : x < a + 1 ? 1 - gammaSeries(a, x) : gammaFraction(a, x));
function gammaSeries(a, x) {
  let term = 1 / a, total = term;
  for (let n = 1; n < MOST_STEPS; n++) { term *= x / (a + n); total += term; if (Math.abs(term) < Math.abs(total) * 1e-17) break; }
  return total * Math.exp(-x + a * Math.log(x) - gammaLn(a));
}
function gammaFraction(a, x) {
  const tiny = 1e-300;
  let b = x + 1 - a, c = 1 / tiny, d = 1 / b, h = d;
  for (let i = 1; i < MOST_STEPS; i++) {
    const an = -i * (i - a);
    b += 2;
    d = 1 / (Math.abs(an * d + b) < tiny ? tiny : an * d + b);
    c = Math.abs(b + an / c) < tiny ? tiny : b + an / c;
    const step = d * c;
    h *= step;
    if (Math.abs(step - 1) < 1e-16) break;
  }
  return h * Math.exp(-x + a * Math.log(x) - gammaLn(a));
}

export const erf = (x) => (x < 0 ? -gammaP(0.5, x * x) : gammaP(0.5, x * x));
export const erfc = (x) => (x < 0 ? 2 - gammaQ(0.5, x * x) : gammaQ(0.5, x * x));

export const normalPdf = (z) => Math.exp(-z * z / 2) / SQRT2PI;
export const normalCdf = (z) => erfc(-z / Math.SQRT2) / 2;

/** 常態分布的反函數：Acklam 的有理式先抓近似，再用牛頓法修到底。 */
const A = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
const B = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
const C = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
const D = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
export function normalInv(p) {
  const tail = (q) => (((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) / ((((D[0] * q + D[1]) * q + D[2]) * q + D[3]) * q + 1);
  let z;
  if (p < 0.02425) z = tail(Math.sqrt(-2 * Math.log(p)));
  else if (p > 1 - 0.02425) z = -tail(Math.sqrt(-2 * Math.log(1 - p)));
  else { const q = p - 0.5, r = q * q; z = (((((A[0] * r + A[1]) * r + A[2]) * r + A[3]) * r + A[4]) * r + A[5]) * q / (((((B[0] * r + B[1]) * r + B[2]) * r + B[3]) * r + B[4]) * r + 1); }
  for (let i = 0; i < 3; i++) { const e = (normalCdf(z) - p) / normalPdf(z); z -= e / (1 + z * e / 2); }
  return z;
}

/** 正規化的不完全 Beta I_x(a, b)。 */
export function betaI(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(gammaLn(a + b) - gammaLn(a) - gammaLn(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? front * betaFraction(x, a, b) / a : 1 - front * betaFraction(1 - x, b, a) / b;
}
function betaFraction(x, a, b) {
  const tiny = 1e-300, guard = (v) => (Math.abs(v) < tiny ? tiny : v);
  let c = 1, d = 1 / guard(1 - (a + b) * x / (a + 1)), h = d;
  for (let m = 1; m < MOST_STEPS; m++) {
    const m2 = 2 * m, even = m * (b - m) * x / ((a + m2 - 1) * (a + m2)), odd = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
    d = 1 / guard(1 + even * d); c = guard(1 + even / c); h *= d * c;
    d = 1 / guard(1 + odd * d); c = guard(1 + odd / c);
    const step = d * c;
    h *= step;
    if (Math.abs(step - 1) < 1e-16) break;
  }
  return h;
}

/** t 分布：左尾機率。 */
export function studentCdf(t, df) {
  const tail = betaI(df / (df + t * t), df / 2, 0.5) / 2;
  return t > 0 ? 1 - tail : tail;
}

/** 單調遞增函數的反函數，用二分法夾到浮點數的極限。 */
export function invert(cdf, p, lo, hi) {
  while (cdf(hi) < p) { lo = hi; hi = hi * 2 + 1; if (hi > 1e12) return hi; }
  while (cdf(lo) > p) { hi = lo; lo = lo * 2 - 1; if (lo < -1e12) return lo; }
  for (let i = 0; i < 200 && hi - lo > Math.abs(hi) * 1e-16; i++) { const mid = (lo + hi) / 2; if (mid === lo || mid === hi) break; if (cdf(mid) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
