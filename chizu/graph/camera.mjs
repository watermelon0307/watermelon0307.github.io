// 鏡頭：世界座標 ↔ 畫面座標、縮放、平移、慣性、平滑飛過去。純計算，時間由外面給。圖譜和心智圖共用。
// x、y 是「畫面正中央對到的世界座標」：視窗變大變小、手機轉向時，看的都還是同一個地方。
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - t) ** 3;
const GLIDE = 300;               // 慣性衰減的時間常數（毫秒）
const KEEP = 72;                 // 平移、滑行之後，內容至少留這麼多像素在畫面裡

export class Camera {
  constructor({ min = 0.02, max = 4 } = {}) {
    Object.assign(this, { x: 0, y: 0, z: 1, w: 1, h: 1, min, max, anim: null, glide: null, limits: null });
    this.inset = { top: 0, right: 0, bottom: 0, left: 0 };        // 工具列擋住的邊，置中時要避開
  }
  get view() { return { x: this.x, y: this.y, z: this.z }; }
  get moving() { return !!(this.anim || this.glide); }
  // 正在飛的時候，用「飛到之後」的位置來判斷，才不會把還沒飛到的又拉回來
  settled(fn) { const now = this.view; if (this.anim) this.set(this.anim.to); const out = fn(); this.set(now); return out; }
  size(w, h) { this.w = Math.max(1, w); this.h = Math.max(1, h); }
  set({ x = this.x, y = this.y, z = this.z }) { this.x = x; this.y = y; this.z = this.fence(z); }
  fence(z) { return clamp(Number.isFinite(z) && z > 0 ? z : 1, this.min, this.max); }

  sx(x) { return (x - this.x) * this.z + this.w / 2; }
  sy(y) { return (y - this.y) * this.z + this.h / 2; }
  toWorld(sx, sy) { return { x: (sx - this.w / 2) / this.z + this.x, y: (sy - this.h / 2) / this.z + this.y }; }
  // 看得到的世界範圍；pad 是畫面像素
  visible(pad = 0) { const a = this.toWorld(-pad, -pad), b = this.toWorld(this.w + pad, this.h + pad); return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }; }

  pan(dx, dy) { this.anim = null; this.x -= dx / this.z; this.y -= dy / this.z; this.keep(); }
  // 用力一滑不會滑到什麼都沒有的地方，找不到路回來。limits() 回傳內容的世界範圍，沒給就不限制
  keep() {
    const b = this.limits?.(); if (!b) return false; const { x, y, z } = this, { top, right, bottom, left } = this.inset, m = Math.min(KEEP, this.w / 3, this.h / 3);
    this.x = clamp(x, b.x - (this.w / 2 - right - m) / z, b.x + b.w + (this.w / 2 - left - m) / z); this.y = clamp(y, b.y - (this.h / 2 - bottom - m) / z, b.y + b.h + (this.h / 2 - top - m) / z);
    return this.x !== x || this.y !== y;
  }
  // 縮放時游標（或兩指中間）底下的東西要黏在原地
  zoomAt(sx, sy, z) {
    const p = this.toWorld(sx, sy);
    this.anim = null; this.z = this.fence(z);
    this.x = p.x - (sx - this.w / 2) / this.z;
    this.y = p.y - (sy - this.h / 2) / this.z;
    this.keep();
  }

  // 讓整個框剛好放進（扣掉工具列後的）畫面。回傳鏡頭位置，不直接移動
  fit({ x, y, w, h }, { pad = 48, max = 1 } = {}) {
    const { top, right, bottom, left } = this.inset, freeW = Math.max(40, this.w - left - right), freeH = Math.max(40, this.h - top - bottom);
    const edge = Math.min(pad, freeW * 0.16, freeH * 0.16);
    const z = this.fence(Math.min(max, (freeW - edge * 2) / Math.max(w, 1), (freeH - edge * 2) / Math.max(h, 1)));
    return this.center(x + w / 2, y + h / 2, z);
  }
  center(x, y, z = this.z) {
    const { top, right, bottom, left } = this.inset;
    return { x: x - (left - right) / 2 / z, y: y - (top - bottom) / 2 / z, z };
  }
  // 剛好讓這個框進到畫面裡的最小移動；本來就看得到就回 null
  reveal({ x, y, w, h }, pad = 24) {
    return this.settled(() => {
      const { top, right, bottom, left } = this.inset, z = this.z;
      const nudge = (a, size, lo, hi) => (size > hi - lo || a < lo ? lo - a : a + size > hi ? hi - a - size : 0);
      const dx = nudge(this.sx(x), w * z, left + pad, this.w - right - pad), dy = nudge(this.sy(y), h * z, top + pad, this.h - bottom - pad);
      return dx || dy ? { x: this.x - dx / z, y: this.y - dy / z, z } : null;
    });
  }
  // 面板、卡片（rect，畫面座標）蓋住這個框：回傳讓開的最小移動；沒蓋到就回 null
  dodge({ x, y, w, h }, rect, pad = 14) {
    return this.settled(() => {
      const z = this.z, a = this.sx(x) - pad, b = this.sy(y) - pad, c = a + w * z + pad * 2, d = b + h * z + pad * 2, { top, right, bottom, left } = this.inset;
      if (c <= rect.x || a >= rect.x + rect.w || d <= rect.y || b >= rect.y + rect.h) return null;
      const ways = [[rect.x - c, 0], [rect.x + rect.w - a, 0], [0, rect.y - d], [0, rect.y + rect.h - b]].map(([dx, dy]) => ({ dx, dy, far: Math.abs(dx + dy), out: Math.max(0, left - a - dx, c + dx - this.w + right, top - b - dy, d + dy - this.h + bottom) }));
      const { dx, dy } = ways.sort((p, q) => p.out - q.out || p.far - q.far)[0];            // 四個方向裡挑不會跑出畫面、移動最少的
      return { x: this.x - dx / z, y: this.y - dy / z, z };
    });
  }

  // ---------- 動畫與慣性：step(now) 每一格畫面叫一次，還在動就回傳 true ----------
  fly(view, now, ms = 420) {
    const to = { x: view.x, y: view.y, z: this.fence(view.z) };
    this.glide = null;
    if (!(ms > 0)) { this.anim = null; this.set(to); return; }
    this.anim = { from: this.view, to, start: now, ms };
  }
  throw(vx, vy, now) { if (Math.hypot(vx, vy) > 0.08) this.glide = { vx, vy, t: now }; }
  stop() { this.anim = this.glide = null; }

  step(now) {
    if (this.anim) this.stepFly(now); else if (this.glide) this.stepGlide(now);
    return this.moving;
  }
  stepFly(now) {
    const { from, to, start, ms } = this.anim, u = clamp((now - start) / ms, 0, 1), k = easeOut(u);
    if (u >= 1) { this.anim = null; this.set(to); return; }
    const z = Math.exp(lerp(Math.log(from.z), Math.log(to.z), k));
    // 中心跟著 1/z 走，等於繞著一個固定點縮放；直接內插中心，縮放差很多時會甩一下
    const s = Math.abs(from.z - to.z) < 1e-6 ? k : (1 / from.z - 1 / z) / (1 / from.z - 1 / to.z);
    this.set({ x: lerp(from.x, to.x, s), y: lerp(from.y, to.y, s), z });
  }
  stepGlide(now) {
    const g = this.glide, dt = clamp(now - g.t, 0, 64), k = Math.exp(-dt / GLIDE);
    // 位移用積分算：掉格時滑行的距離也一樣
    this.x -= (g.vx * GLIDE * (1 - k)) / this.z; this.y -= (g.vy * GLIDE * (1 - k)) / this.z;
    g.vx *= k; g.vy *= k; g.t = now;
    if (this.keep() || Math.hypot(g.vx, g.vy) < 0.02) this.glide = null;
  }
}
export { clamp, lerp, easeOut };
