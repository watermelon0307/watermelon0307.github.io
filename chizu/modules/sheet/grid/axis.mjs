// 一個方向（列或欄）的位置：第幾條線在哪裡、某個位置是第幾條。大部分的線一樣寬，只記不一樣的那幾條，一百萬列也不用排一百萬個數字。
export class Axis {
  constructor(count, size, sizes = new Map(), hidden = null) {
    this.count = count; this.size = size; const odd = new Map();
    for (const [i, v] of sizes) if (i < count && v !== size) odd.set(i, v - size);
    if (hidden) for (const i of hidden) if (i < count) odd.set(i, -size);
    this.at_ = [...odd.keys()].sort((a, b) => a - b); let sum = 0; this.sum = this.at_.map((i) => (sum += odd.get(i))); this.odd = odd; this.total = count * size + sum;
  }
  width(i) { return this.size + (this.odd.get(i) || 0); }
  /** 第 i 條線開頭的位置。 */
  start(i) { let lo = 0, hi = this.at_.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.at_[m] < i) lo = m + 1; else hi = m; } return i * this.size + (lo ? this.sum[lo - 1] : 0); }
  /** 位置 px 落在第幾條（藏起來的不算）。 */
  find(px) { let lo = 0, hi = this.count - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.start(m) <= px) lo = m; else hi = m - 1; } while (lo > 0 && this.width(lo) === 0) lo--; return lo; }
  /** 從 i 往 step 方向找下一條看得到的；沒有就回 null。 */
  next(i, step) { let n = i + step; while (n >= 0 && n < this.count && this.width(n) === 0) n += step; return n >= 0 && n < this.count ? n : null; }
}
