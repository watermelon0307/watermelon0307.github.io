// 桌寵的腳：量現在畫面的地形、落下、走路、讓開按鈕。位置一律用 transform，交給瀏覽器自己補間。
import { surfaces, under, hold, bestSpot, fallMs } from './brain.mjs';
const HOT = 'a[href],button,input,textarea,select,summary,[role=button],[role=checkbox],[role=switch],[role=slider],[role=menuitem],[contenteditable=true],[contenteditable=""],[draggable=true]';
const seen = (r) => r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight, rects = (q) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()).filter(seen);
// 停在畫面底部的輸入列（對話、留言…）：從輸入框往外找到整條，牠可以坐在上面，不能站在前面
const typers = (root, bottom) => [...document.querySelectorAll('textarea,input:not([type=range]):not([type=checkbox]):not([type=radio]),[contenteditable=true]')].filter((e) => { const r = e.getBoundingClientRect(); return !root.contains(e) && seen(r) && r.width > 120 && r.height < 200 && r.bottom > bottom - 90 && r.bottom < bottom + 30 && r.top > innerHeight * 0.5; })
  .map((e) => { let n = e; const w = e.getBoundingClientRect().width; while (n.parentElement) { const p = n.parentElement.getBoundingClientRect(); if (p.height > Math.max(96, e.offsetHeight + 60) || p.width > w + 260) break; n = n.parentElement; } return n.getBoundingClientRect(); });

export class Mover {
  constructor(root, el, on) { Object.assign(this, { root, el, on, x: 0, y: 0, size: 112, still: false, floor: null, done: null, t: 0, watch: null }); }
  get foot() { return this.size * 0.95; }                                           // 圖的下緣留了一點邊，腳底在這裡
  // 外殼上固定的東西：側欄、芝芝面板、手機底部列、輸入列、加號按鈕（class 名稱來自 css/shell.css）
  room() {
    const R = this.root.getBoundingClientRect(), rel = (r) => ({ left: r.left - R.left, right: r.right - R.left, top: r.top - R.top, bottom: r.bottom - R.top }), at = (q) => rects(q).map(rel);
    const nav = at('.sh-nav')[0], ai = at('.sh-ai')[0], safe = parseFloat(getComputedStyle(this.root).paddingBottom) || 0;
    const bottom = Math.min(R.height - safe, ...at('.sh-bar, .sh-slot-dock > *').filter((b) => b.top > R.height / 2).map((b) => b.top));
    return { W: R.width, H: R.height, left: nav && nav.left < 40 ? nav.right : 0, right: ai && ai.left > R.width * 0.3 ? ai.left : R.width, bottom, blocks: [...at('.sh-ask.is-float, .sh-fab'), ...typers(this.root, R.top + bottom).map(rel)] };
  }
  // 站在這裡會蓋到幾個可以按的東西
  covers(x, y = this.y) {
    const R = this.root.getBoundingClientRect(), got = new Set();
    for (const fx of [0.12, 0.31, 0.5, 0.69, 0.88]) for (const fy of [0.32, 0.6, 0.9]) { const e = document.elementsFromPoint(R.left + x + this.size * fx, R.top + y + this.size * fy).find((n) => !this.root.contains(n)), h = e?.closest(HOT); if (h) got.add(h); }
    return got.size;
  }
  here() { const m = new DOMMatrixReadOnly(getComputedStyle(this.el).transform); return { x: m.m41, y: m.m42 }; }
  put(x, y, ms = 0, ease = 'linear') {
    this.stop(); this.x = x; this.y = y; if (this.still) ms = 0; this.watch?.();           // 頭上的泡泡跟著換位置
    this.el.style.transition = ms ? `transform ${Math.round(ms)}ms ${ease}` : 'none'; this.el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    if (!ms) return Promise.resolve(true);
    return new Promise((ok) => { this.done = ok; this.t = setTimeout(() => { this.done = null; ok(true); }, ms + 30); });
  }
  // 走到一半被打斷：停在現在的位置
  stop() { if (!this.done) return; const ok = this.done, p = this.here(); this.done = null; clearTimeout(this.t); this.x = p.x; this.y = p.y; this.el.style.transition = 'none'; this.el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`; ok(false); }
  async settle() {
    const s = this.floor = under(surfaces(this.room(), this.size), this.x + this.size / 2, this.y + this.foot), x = hold(s, this.x, this.size), y = s.y - this.foot, h = y - this.y;
    if (Math.abs(h) < 1 && Math.abs(x - this.x) < 1) return false;
    if (await this.put(x, y, fallMs(Math.abs(h) + Math.abs(x - this.x) / 3), h >= 0 ? 'cubic-bezier(.5,0,.9,.55)' : 'ease-out')) this.on.land?.(h); return true;
  }
  async walkTo(x) {
    if (Math.abs(x - this.x) < 6) return true; this.on.flip(x < this.x); if (!this.still) this.on.pose('walk');
    const ok = await this.put(x, this.y, Math.abs(x - this.x) / (this.size * 0.42) * 1000); if (ok) this.on.pose('idle'); return ok;
  }
  stroll(rnd = Math.random) {
    if (!this.floor || this.still) return Promise.resolve(false); const dir = rnd() < 0.5 ? -1 : 1, d = this.size * (0.9 + rnd() * 2.4), a = hold(this.floor, this.x + dir * d, this.size), want = Math.abs(a - this.x) > 50 ? a : hold(this.floor, this.x - dir * d, this.size);
    return this.walkTo(bestSpot(this.floor, this.size, want, (x) => this.covers(x)).x);
  }
  async giveWay() { if (!this.floor) return; const now = this.covers(this.x); if (!now) return; const b = bestSpot(this.floor, this.size, this.x, (x) => this.covers(x)); if (b.n < now) await this.walkTo(b.x); }
}
