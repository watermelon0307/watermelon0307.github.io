// 正在寫的那一筆的畫布：只有看得到的範圍那麼大，跟下面的方塊對齊到同一個像素，換手時才不會跳一下。
export class Wet {
  constructor() {
    this.el = document.createElement('canvas'); this.el.className = 'ik-wet'; this.el.setAttribute('aria-hidden', 'true');
    this.ctx = this.el.getContext('2d', { desynchronized: true }); this.stale = true; this.box = null; this.last = null;
    // 低延遲模式會直接畫在螢幕上，「先擦再畫」的中間狀態會被看到；所以先畫在背後，再一次貼過去
    this.fast = !!this.ctx.getContextAttributes?.().desynchronized; this.back = this.fast ? document.createElement('canvas') : null; this.pen = this.back ? this.back.getContext('2d') : this.ctx;
  }
  destroy() { this.el.width = this.el.height = 0; if (this.back) this.back.width = this.back.height = 0; this.el.remove(); }
  under(on, alpha = 1) { this.el.classList.toggle('is-under', on); this.el.style.opacity = on ? alpha : ''; }
  /** 蓋在看得到的範圍上。view：紙面上的 CSS 像素 */
  place(view, dpr) {
    const x = Math.floor(view.x * dpr) / dpr, y = Math.floor(view.y * dpr) / dpr, w = Math.ceil(view.w * dpr) + 1, h = Math.ceil(view.h * dpr) + 1, b = this.box;
    this.stale = false; if (b && b.x === x && b.y === y && b.w === w && b.h === h && b.dpr === dpr) return;
    if (!b || b.w !== w || b.h !== h) { for (const c of [this.el, this.back]) if (c) { c.width = w; c.height = h; } this.last = null; } else this.wipe();
    Object.assign(this.el.style, { left: x + 'px', top: y + 'px', width: w / dpr + 'px', height: h / dpr + 'px' }); this.box = { x, y, w, h, dpr };
  }
  /** 重畫一塊：area 是紙面上的 CSS 像素；draw(ctx, 換算) 裡的座標由呼叫的人用 at() 設定 */
  paint(area, draw) {
    const b = this.box; if (!b) return; const now = area && { x: Math.floor((area.x - b.x) * b.dpr) - 2, y: Math.floor((area.y - b.y) * b.dpr) - 2, r: Math.ceil((area.x + area.w - b.x) * b.dpr) + 2, b: Math.ceil((area.y + area.h - b.y) * b.dpr) + 2 }, was = this.last;
    const u = now && was ? { x: Math.min(now.x, was.x), y: Math.min(now.y, was.y), r: Math.max(now.r, was.r), b: Math.max(now.b, was.b) } : now || was; this.last = now; if (!u) return;
    const X = Math.max(0, u.x), Y = Math.max(0, u.y), W = Math.min(b.w, u.r) - X, H = Math.min(b.h, u.b) - Y; if (W <= 0 || H <= 0) return;
    const g = this.pen; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.clearRect(X, Y, W, H); if (area) draw(g); g.restore();
    if (this.back) { const c = this.ctx; c.save(); c.beginPath(); c.rect(X, Y, W, H); c.clip(); c.globalCompositeOperation = 'copy'; c.drawImage(this.back, 0, 0); c.restore(); }
  }
  /** 把 ctx 的座標換成某一頁的單位 */
  at(g, spot, unit) { const b = this.box, k = unit * b.dpr; g.setTransform(k, 0, 0, k, (spot.left - b.x) * b.dpr, (spot.top - b.y) * b.dpr); }
  wipe() { if (this.last) this.paint(null); }
}
