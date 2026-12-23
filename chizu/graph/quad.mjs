// 四叉樹（Barnes–Hut）與鄰近格：力模擬專用。全部用連續陣列，跑的時候不產生垃圾，5,000 節點一輪只要幾毫秒。

export class QuadTree {
  constructor() { this.cap = 0; this.cells = 0; this.stack = new Int32Array(512); this.next = new Int32Array(0); }

  grow(cap) {
    const copy = (T, old, len) => { const a = new T(len); if (old) a.set(old); return a; };
    this.child = copy(Int32Array, this.child, cap * 4);
    for (const k of ['mass', 'mx', 'my', 'w2']) this[k] = copy(Float64Array, this[k], cap);
    this.cap = cap;
  }

  cell(width) {
    if (this.cells === this.cap) this.grow(this.cap * 2);
    const c = this.cells++; this.child.fill(0, c * 4, c * 4 + 4); this.mass[c] = this.mx[c] = this.my[c] = 0; this.w2[c] = width * width;
    return c;
  }

  // child 的值：0＝空、正數＝子格、負數＝節點（-(i+1)）；重疊在同一點的節點用 next 串起來
  build(x, y, q, n) {
    if (this.cap < n * 2 + 16) this.grow(n * 2 + 16);
    if (this.next.length < n) this.next = new Int32Array(n);
    this.next.fill(0, 0, n); this.cells = 0; if (!n) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { if (x[i] < x0) x0 = x[i]; if (x[i] > x1) x1 = x[i]; if (y[i] < y0) y0 = y[i]; if (y[i] > y1) y1 = y[i]; }
    const half = Math.max(x1 - x0, y1 - y0, 1) / 2 + 1, ox = (x0 + x1) / 2, oy = (y0 + y1) / 2;
    this.cell(half * 2);
    for (let i = 0; i < n; i++) this.insert(i, x, y, q, ox, oy, half);
    for (let c = 0; c < this.cells; c++) { this.mx[c] /= this.mass[c]; this.my[c] /= this.mass[c]; }
  }

  insert(i, x, y, q, cx, cy, h) {
    const xi = x[i], yi = y[i], qi = q[i]; let c = 0;
    for (;;) {
      this.mass[c] += qi; this.mx[c] += qi * xi; this.my[c] += qi * yi;
      const k = c * 4 + (xi > cx ? 1 : 0) + (yi > cy ? 2 : 0), ch = this.child[k];
      if (!ch) { this.child[k] = -(i + 1); return; }
      h /= 2; cx += k & 1 ? h : -h; cy += k & 2 ? h : -h;
      if (ch > 0) { c = ch; continue; }
      const j = -ch - 1;
      if (h < 1e-4) { this.next[i] = j + 1; this.child[k] = -(i + 1); return; }
      const d = this.cell(h * 2), qj = q[j];
      this.child[k] = d; this.mass[d] = qj; this.mx[d] = qj * x[j]; this.my[d] = qj * y[j];
      this.child[d * 4 + (x[j] > cx ? 1 : 0) + (y[j] > cy ? 2 : 0)] = ch;
      c = d;
    }
  }

  // 節點 i 受到的斥力，加進 fx[i]、fy[i]。距離夠遠的一整格當成一個點算
  repel(i, x, y, q, fx, fy, theta2, near2) {
    const { child, mass, mx, my, w2, next } = this; let stack = this.stack, sp = 0; const xi = x[i], yi = y[i]; let sx = 0, sy = 0;
    if (!this.cells) return;
    stack[sp++] = 0;
    while (sp) {
      const c = stack[--sp], dx = xi - mx[c], dy = yi - my[c], d2 = dx * dx + dy * dy;
      if (w2[c] < theta2 * d2) { const f = mass[c] / d2; sx += dx * f; sy += dy * f; continue; }
      if (sp + 4 >= stack.length) { const bigger = new Int32Array(stack.length * 2); bigger.set(stack); stack = this.stack = bigger; }
      for (let k = c * 4; k < c * 4 + 4; k++) {
        const ch = child[k]; if (ch > 0) { stack[sp++] = ch; continue; }
        for (let j = -ch - 1; j >= 0; j = next[j] - 1) {
          if (j === i) continue;
          let ex = xi - x[j], ey = yi - y[j], e2 = ex * ex + ey * ey;
          if (e2 < 1e-6) { ex = (i < j ? -1 : 1) * 0.1; ey = ((i * 7 + j * 3) % 5 - 2) * 0.05; e2 = ex * ex + ey * ey; }   // 完全重疊時給固定的小方向，才分得開又可重現
          const f = q[j] / (e2 < near2 ? near2 : e2); sx += ex * f; sy += ey * f;
        }
      }
    }
    fx[i] += sx; fy[i] += sy;
  }
}

// 等寬格子：找「身邊有誰」用（碰撞、點選）。cell 至少要是最大直徑
export class Grid {
  constructor() { this.head = new Int32Array(0); this.link = new Int32Array(0); }
  build(x, y, n, cell) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { if (x[i] < x0) x0 = x[i]; if (x[i] > x1) x1 = x[i]; if (y[i] < y0) y0 = y[i]; if (y[i] > y1) y1 = y[i]; }
    if (!n) { x0 = y0 = x1 = y1 = 0; }
    // 節點很分散時把格子放大，格數不超過節點數的四倍
    while (((x1 - x0) / cell + 1) * ((y1 - y0) / cell + 1) > Math.max(64, n * 4)) cell *= 1.5;
    this.cell = cell; this.x0 = x0; this.y0 = y0; this.cols = Math.floor((x1 - x0) / cell) + 1; this.rows = Math.floor((y1 - y0) / cell) + 1;
    const size = this.cols * this.rows; if (this.head.length < size) this.head = new Int32Array(size); if (this.link.length < n) this.link = new Int32Array(n);
    this.head.fill(0, 0, size);
    for (let i = n - 1; i >= 0; i--) { const c = this.of(x[i], y[i]); this.link[i] = this.head[c]; this.head[c] = i + 1; }
  }
  of(px, py) { return Math.floor((py - this.y0) / this.cell) * this.cols + Math.floor((px - this.x0) / this.cell); }
  // 逐一走訪與矩形相交的格子裡的節點
  each(ax, ay, bx, by, fn) {
    const c = this.cell, i0 = Math.max(0, Math.floor((ax - this.x0) / c)), i1 = Math.min(this.cols - 1, Math.floor((bx - this.x0) / c)), j0 = Math.max(0, Math.floor((ay - this.y0) / c)), j1 = Math.min(this.rows - 1, Math.floor((by - this.y0) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let k = this.head[j * this.cols + i]; k; k = this.link[k - 1]) fn(k - 1);
  }
}
