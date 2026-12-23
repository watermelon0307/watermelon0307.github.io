// 鏡頭：世界座標 ↔ 畫面座標、縮放、平移、慣性與鏡頭動畫（純計算，時間由外面給）。
// x、y 是「畫面正中央對到的世界座標」：同一份文件在手機和電腦打開、手機轉向時，看的都是同一個地方。
import { clamp, lerp } from './geom.mjs';

export const ease = (t) => 1 - Math.pow(1 - t, 3);
const GLIDE = 325;               // 慣性衰減的時間常數（毫秒）
const STOP = 0.02;               // 慢到這個速度（px/ms）就停

export class Camera {
  constructor({ minZoom = 0.01, maxZoom = 8 } = {}) {
    this.x = 0; this.y = 0; this.zoom = 1; this.w = 1; this.h = 1;
    this.minZoom = minZoom; this.maxZoom = maxZoom;
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };   // 工具列擋住的邊，置中與「看全部」要避開
    this.anim = null; this.glide = null; this.limit = null;
  }

  get view() { return { x: this.x, y: this.y, zoom: this.zoom }; }
  clampZoom(z) { return clamp(Number.isFinite(z) && z > 0 ? z : 1, this.minZoom, this.maxZoom); }

  resize(w, h) { this.w = Math.max(1, w); this.h = Math.max(1, h); }
  set(view) { Object.assign(this, this.sane(view)); this.keepInside(); }
  // 壞掉的數字（NaN、無限大）一律當作沒給，不然整張畫布會消失而且救不回來
  sane({ x, y, zoom } = {}) { return { x: Number.isFinite(x) ? x : this.x, y: Number.isFinite(y) ? y : this.y, zoom: zoom === undefined ? this.zoom : this.clampZoom(zoom) }; }

  toScreen(x, y) { return { x: (x - this.x) * this.zoom + this.w / 2, y: (y - this.y) * this.zoom + this.h / 2 }; }
  toWorld(x, y) { return { x: (x - this.w / 2) / this.zoom + this.x, y: (y - this.h / 2) / this.zoom + this.y }; }
  boxToScreen(b) { const p = this.toScreen(b.x, b.y); return { x: p.x, y: p.y, w: b.w * this.zoom, h: b.h * this.zoom, rot: b.rot || 0 }; }
  // 看得到的世界範圍；pad 是畫面像素
  visible(pad = 0) { const w = (this.w + pad * 2) / this.zoom, h = (this.h + pad * 2) / this.zoom; return { x: this.x - w / 2, y: this.y - h / 2, w, h }; }

  panBy(dx, dy) { this.x -= dx / this.zoom; this.y -= dy / this.zoom; this.keepInside(); }
  // 縮放時游標（或兩指中間）底下的內容要黏在原地
  zoomAt(sx, sy, zoom) {
    const p = this.toWorld(sx, sy);
    this.zoom = this.clampZoom(zoom);
    this.x = p.x - (sx - this.w / 2) / this.zoom;
    this.y = p.y - (sy - this.h / 2) / this.zoom;
    this.keepInside();
  }

  // 使用端可以限制活動範圍：畫面中心不能離開這個框，就不會滑到找不到東西的地方
  keepInside() {
    const b = this.limit;
    if (!b) return;
    this.x = clamp(this.x, b.x, b.x + b.w);
    this.y = clamp(this.y, b.y, b.y + b.h);
  }

  // 讓整個框剛好放進（扣掉工具列後的）畫面
  fitView(box, { padding = 48, maxZoom = 1, minZoom = this.minZoom } = {}) {
    const { top, right, bottom, left } = this.insets, freeW = this.w - left - right, freeH = this.h - top - bottom;
    const pad = Math.min(padding, freeW * 0.18, freeH * 0.18);
    const zoom = this.clampZoom(clamp(Math.min((freeW - pad * 2) / Math.max(box.w, 1), (freeH - pad * 2) / Math.max(box.h, 1)), minZoom, maxZoom));
    return this.centerView(box.x + box.w / 2, box.y + box.h / 2, zoom);
  }
  centerView(x, y, zoom = this.zoom) {
    const { top, right, bottom, left } = this.insets;
    return { x: x - (left - right) / 2 / zoom, y: y - (top - bottom) / 2 / zoom, zoom };
  }
  // 剛好讓這個框進到畫面裡的最小移動；本來就看得到就回 null
  revealView(box, pad = 24) {
    const { top, right, bottom, left } = this.insets, s = this.boxToScreen(box);
    const shift = (a, size, lo, hi) => (size > hi - lo ? lo - a : a < lo ? lo - a : a + size > hi ? hi - a - size : 0);
    const dx = shift(s.x, s.w, left + pad, this.w - right - pad), dy = shift(s.y, s.h, top + pad, this.h - bottom - pad);
    return dx || dy ? { x: this.x - dx / this.zoom, y: this.y - dy / this.zoom, zoom: this.zoom } : null;
  }

  // ——— 動畫與慣性：step(now) 每幀呼叫，還在動就回傳 true ———
  flyTo(view, { now, ms = 280 }) {
    const to = this.sane(view);
    this.glide = null;
    if (ms <= 0) { this.anim = null; this.set(to); return; }
    this.anim = { from: this.view, to, start: now, ms };
  }
  startGlide(vx, vy, now) { if (Math.hypot(vx, vy) > 0.12) this.glide = { vx, vy, t: now }; }
  stop() { this.anim = null; this.glide = null; }
  get moving() { return !!(this.anim || this.glide); }

  step(now) {
    if (this.anim) this.stepAnim(now); else if (this.glide) this.stepGlide(now);
    return this.moving;
  }
  stepAnim(now) {
    const { from, to, start, ms } = this.anim, k = ease(clamp((now - start) / ms, 0, 1));
    const zoom = Math.exp(lerp(Math.log(from.zoom), Math.log(to.zoom), k));
    // 中心跟著 1/zoom 走，等於繞著一個固定點縮放；直接內插中心會在縮放差很多時甩一下
    const s = Math.abs(from.zoom - to.zoom) < 1e-6 ? k : (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / to.zoom);
    if (now - start >= ms) { this.set(to); this.anim = null; } else this.set({ x: lerp(from.x, to.x, s), y: lerp(from.y, to.y, s), zoom });
  }
  stepGlide(now) {
    const g = this.glide, dt = clamp(now - g.t, 0, 64), k = Math.exp(-dt / GLIDE);
    // 速度指數衰減，位移用積分算：掉幀時走的距離也一樣
    this.panBy(g.vx * GLIDE * (1 - k), g.vy * GLIDE * (1 - k));
    g.vx *= k; g.vy *= k; g.t = now;
    if (Math.hypot(g.vx, g.vy) < STOP) this.glide = null;
  }
}

// 放手那一刻的速度：只看最後 90 毫秒，手指停住再放開就不會飛出去
export function releaseVelocity(samples, now) {
  const recent = samples.filter((s) => now - s.t <= 90);
  if (recent.length < 2) return { vx: 0, vy: 0 };
  const a = recent[0], b = recent[recent.length - 1], dt = Math.max(b.t - a.t, 1);
  if (now - b.t > 60) return { vx: 0, vy: 0 };
  return { vx: clamp((b.x - a.x) / dt, -6, 6), vy: clamp((b.y - a.y) / dt, -6, 6) };
}

// 滾輪事件 → 位移（統一單位成像素）。滑鼠一格約 100，觸控板是連續的小數字
export function wheelDelta(e, pageH = 800) {
  const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? pageH : 1;
  let dx = e.deltaX * unit, dy = e.deltaY * unit;
  // Windows／Linux 的 Shift＋滾輪仍然回報成直向，要自己轉成橫向
  if (e.shiftKey && !dx) { dx = dy; dy = 0; }
  return { dx, dy };
}
// 一格滑鼠滾輪約放大 1.2 倍；觸控板捏合則跟著手指的幅度
export const wheelZoomFactor = (dy) => Math.exp(-clamp(dy, -18, 18) * 0.01);
