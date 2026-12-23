// 力模擬的物理核心：一組點、它們之間的力、一輪一輪往前算。只有數字陣列，不認得節點 id。
// 對外請用 force.mjs 的 ForceSim；這裡分開放，是因為「排一堆節點」和「排一堆群」用的是同一套物理。
import { QuadTree, Grid } from './quad.mjs';

const GRAVITY = 0.052;
const NEAR2 = 36;            // 靠得比 6 還近時斥力不再變大，避免節點被炸飛
const FIELDS = ['x', 'y', 'vx', 'vy', 'fx', 'fy', 'r', 'q', 'mob'];

export class Body {
  constructor(n) {
    this.n = n;
    for (const k of FIELDS) this[k] = new Float64Array(n);      // q＝斥力份量　mob＝這一點現在能動多少（0 靜止、1 全開）
    this.fixed = new Uint8Array(n);
    this.group = new Int32Array(n).fill(-1);
    this.groups = 0;
    this.tree = new QuadTree();
    this.grid = new Grid();
    this.free = false;       // true＝第一次排版（可以大步走），false＝平常互動（小步、不彈）
    this.unit = 1;           // 每一輪最多走多遠的比例
    this.most = 0;           // 上一輪走最遠的那個點走了多少
    this.link([], () => 0, () => 0, () => 0);
  }

  // 連線：len 理想長度，ka、kb 是兩端各自受到的拉力（連線多的那端比較重，動得少）
  link(list, len, ka, kb) {
    this.links = list.length;
    this.a = Int32Array.from(list, (l) => l.a);
    this.b = Int32Array.from(list, (l) => l.b);
    this.len = Float64Array.from(list, len);
    this.ka = Float64Array.from(list, ka);
    this.kb = Float64Array.from(list, kb);
  }

  still() { this.vx.fill(0); this.vy.fill(0); }

  // 一輪。中途會讓出（yield），但位置要等全部的力算完才更新，所以分幾次算結果都一樣
  *step(alpha, o) {
    const { n, x, y, q, fx, fy, mob, fixed, tree } = this, theta2 = o.theta * o.theta;
    fx.fill(0); fy.fill(0);
    tree.build(x, y, q, n);
    let work = 0;
    for (let i = 0; i < n; i++) {
      if (mob[i] <= 0 || fixed[i]) continue;
      tree.repel(i, x, y, q, fx, fy, theta2, NEAR2);
      if ((++work & 127) === 0) yield;
    }
    this.springs();
    this.gather(o);
    if (o.cluster > 0 && this.groups > 1) this.flock(o);
    this.move(alpha);
    this.unstick(o.padding);
  }

  springs() {
    const { links, a, b, len, ka, kb, x, y, fx, fy, mob } = this;
    for (let e = 0; e < links; e++) {
      const i = a[e], j = b[e];
      if (mob[i] <= 0 && mob[j] <= 0) continue;
      const dx = x[j] - x[i], dy = y[j] - y[i], d = Math.sqrt(dx * dx + dy * dy) || 0.01, f = (d - len[e]) / d;
      fx[i] += dx * f * ka[e]; fy[i] += dy * f * ka[e];
      fx[j] -= dx * f * kb[e]; fy[j] -= dy * f * kb[e];
    }
  }

  // 往中心的微弱引力。aspect 讓圖長成畫面的形狀：直式手機上會長得比較高，縮放後字才夠大
  gather(o) {
    const { n, x, y, fx, fy, mob } = this, g = GRAVITY * o.gravity * 2, gx = g / (1 + o.aspect), gy = g - gx;
    for (let i = 0; i < n; i++) {
      if (mob[i] <= 0) continue;
      fx[i] -= x[i] * gx; fy[i] -= y[i] * gy;
    }
  }

  // 群聚力：成員往自己群的中心靠；兩群的範圍重疊時，整群互相讓開
  flock(o) {
    const { n, x, y, fx, fy, mob, group, groups } = this, make = () => new Float64Array(groups);
    const cx = make(), cy = make(), size = make(), px = make(), py = make();
    for (let i = 0; i < n; i++) {
      const g = group[i];
      if (g >= 0) { cx[g] += x[i]; cy[g] += y[i]; size[g]++; }
    }
    for (let g = 0; g < groups; g++) if (size[g]) { cx[g] /= size[g]; cy[g] /= size[g]; }
    this.partGroups({ cx, cy, size, px, py }, 34 * o.spacing);
    for (let i = 0; i < n; i++) {
      const g = group[i];
      if (g < 0 || mob[i] <= 0 || size[g] < 2) continue;
      fx[i] += ((cx[g] - x[i]) * 0.16 + px[g]) * o.cluster;
      fy[i] += ((cy[g] - y[i]) * 0.16 + py[g]) * o.cluster;
    }
  }

  partGroups({ cx, cy, size, px, py }, reach) {
    for (let g = 0; g < this.groups; g++) {
      if (size[g] < 3) continue;
      for (let h = g + 1; h < this.groups; h++) {
        if (size[h] < 3) continue;
        const dx = cx[g] - cx[h], dy = cy[g] - cy[h], d = Math.sqrt(dx * dx + dy * dy) || 1;
        const over = reach * (Math.sqrt(size[g]) + Math.sqrt(size[h]) + 1.5) - d;
        if (over <= 0) continue;
        const f = (over * 0.5) / d, share = size[h] / (size[g] + size[h]);      // 小群讓大群
        px[g] += dx * f * share; py[g] += dy * f * share;
        px[h] -= dx * f * (1 - share); py[h] -= dy * f * (1 - share);
      }
    }
  }

  // 第一次排版帶一點慣性，才能快速解開糾結；平常幾乎沒有慣性，所以放開後不會彈
  move(alpha) {
    const { n, x, y, vx, vy, fx, fy, mob, fixed, free } = this;
    const keep = Math.min(free ? 0.85 : 0.6, 0.25 + (free ? 2.4 : 0.5) * alpha);
    const step = (1 - keep) * (1.5 + (free ? 12 * alpha : 0)) * alpha, cap = (free ? 40 : 16) * this.unit, cap2 = cap * cap;
    let most = 0;
    for (let i = 0; i < n; i++) {
      if (mob[i] <= 0 || fixed[i]) { vx[i] = vy[i] = 0; continue; }
      let u = vx[i] * keep + fx[i] * step * mob[i], v = vy[i] * keep + fy[i] * step * mob[i], s = u * u + v * v;
      if (s > cap2) { const k = cap / Math.sqrt(s); u *= k; v *= k; s = cap2; }
      vx[i] = u; vy[i] = v;
      x[i] += u; y[i] += v;
      if (s > most) most = s;
    }
    this.most = Math.sqrt(most);
  }

  // 碰撞：直接把重疊的部分推開一半，不加速度，才不會彈
  unstick(pad) {
    const { n, x, y, r, mob, grid } = this;
    if (n < 2) return;
    let big = 0;
    for (let i = 0; i < n; i++) if (r[i] > big) big = r[i];
    grid.build(x, y, n, Math.max(24, (big + pad) * 1.2));
    const { head, link, cols, rows, cell, x0, y0 } = grid;
    for (let i = 0; i < n; i++) {
      if (mob[i] <= 0) continue;
      const near = r[i] + pad + big;
      const i0 = Math.max(0, Math.floor((x[i] - near - x0) / cell)), i1 = Math.min(cols - 1, Math.floor((x[i] + near - x0) / cell));
      const j0 = Math.max(0, Math.floor((y[i] - near - y0) / cell)), j1 = Math.min(rows - 1, Math.floor((y[i] + near - y0) / cell));
      for (let gy = j0; gy <= j1; gy++) {
        for (let gx = i0; gx <= i1; gx++) {
          for (let k = head[gy * cols + gx]; k; k = link[k - 1]) {
            const j = k - 1;
            if (j !== i && (j > i || mob[j] <= 0)) this.part(i, j, pad);
          }
        }
      }
    }
  }

  part(i, j, pad) {
    const { x, y, r, mob, fixed } = this, min = r[i] + r[j] + pad;
    let dx = x[i] - x[j], dy = y[i] - y[j], d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    if (d2 < 1e-6) { dx = i < j ? -0.1 : 0.1; dy = ((i * 7 + j * 3) % 5 - 2) * 0.05; d2 = dx * dx + dy * dy; }
    const d = Math.sqrt(d2), over = (min - d) * 0.5;
    if (over < 0.01) return;
    const wi = fixed[i] ? 0 : 1 / (r[i] * r[i]), wj = fixed[j] ? 0 : 1 / (r[j] * r[j]), w = wi + wj;     // 大的節點重，動得少
    if (!w) return;
    const ux = (dx / d) * over, uy = (dy / d) * over;
    x[i] += (ux * wi) / w; y[i] += (uy * wi) / w;
    x[j] -= (ux * wj) / w; y[j] -= (uy * wj) / w;
    if (wj && mob[j] < 0.4) mob[j] = 0.4;       // 被碰到的也醒過來，等一下才會自己歸位
  }

  // 凌亂程度：連線交叉幾次、有幾條線壓過不相干的節點。小圖用它挑最清楚的一種排法
  tangle() {
    const { links, a, b, x, y, r, n } = this, side = (p, q, k) => (x[q] - x[p]) * (y[k] - y[p]) - (y[q] - y[p]) * (x[k] - x[p]);
    let score = 0;
    for (let e = 0; e < links; e++) {
      const p = a[e], q = b[e];
      for (let f = e + 1; f < links; f++) {
        const s = a[f], t = b[f];
        if (p === s || p === t || q === s || q === t) continue;
        if (side(p, q, s) * side(p, q, t) < 0 && side(s, t, p) * side(s, t, q) < 0) score++;
      }
      const dx = x[q] - x[p], dy = y[q] - y[p], l2 = dx * dx + dy * dy || 1;
      for (let k = 0; k < n; k++) {
        if (k === p || k === q) continue;
        const u = Math.max(0, Math.min(1, ((x[k] - x[p]) * dx + (y[k] - y[p]) * dy) / l2)), ex = x[p] + dx * u - x[k], ey = y[p] + dy * u - y[k];
        if (ex * ex + ey * ey < (r[k] + 3) ** 2) score += 0.7;
      }
    }
    return score;
  }
}
