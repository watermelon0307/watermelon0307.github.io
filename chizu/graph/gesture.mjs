// 手勢：滑鼠、手指、觸控筆、滾輪、觸控板 → 同一組事件。圖譜和心智圖共用，兩邊的手感才會一致。
//   const off = attachGestures(元素, handlers, { embed })
//   位置 p = { x, y（元素座標）, clientX, clientY, touch, shift, mod（⌘ 或 Ctrl）, alt }
//   handlers（都可以不給）：
//     grab(p) → 按下的東西或 null　　lift(東西, p) → 這次移動要拖它嗎（不拖就是平移畫面）
//     dragStart(東西, p)　dragMove(東西, p)　dragEnd(東西, p, 是否取消)
//     pan(dx, dy)　panEnd(vx, vy)　pinch(p, 倍率, dx, dy)　wheel(p, { dx, dy, zoom })
//     tap(p, 第幾下, 東西)　press(p, 東西)（長按；回傳 'drag' 就接著拖）　context(p)（右鍵）　hover(p | null)　down(p)
//   embed()：回傳 true 時是嵌在長頁面裡的小圖，直向滑動與一般滾輪留給頁面捲動。
const LONG = 460, TWICE = 340, KEEP = 90;
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function attachGestures(el, handlers, { embed = () => false } = {}) {
  const g = new Gestures(el, handlers, embed);
  return () => g.detach();
}

class Gestures {
  constructor(el, handlers, embed) {
    this.el = el; this.on = handlers; this.embed = embed;
    this.fingers = new Map(); this.mode = ''; this.main = null; this.lastTap = null; this.trail = [];
    this.offs = [];
    const add = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); this.offs.push(() => target.removeEventListener(type, fn, opts)); };
    add(el, 'pointerdown', (e) => this.down(e));
    add(el, 'pointermove', (e) => this.move(e));
    add(el, 'pointerup', (e) => this.up(e));
    add(el, 'pointercancel', (e) => this.up(e, true));
    add(el, 'pointerleave', (e) => { if (e.pointerType !== 'touch' && !this.fingers.size) this.on.hover?.(null); });
    add(el, 'contextmenu', (e) => this.context(e));
    add(el, 'wheel', (e) => this.wheel(e), { passive: false });
    // 桌面 Safari 的觸控板捏合不走滾輪，走自己的 gesture 事件；手指在螢幕上時由 pointer 事件處理，這裡只擋掉預設行為
    add(el, 'gesturestart', (e) => { e.preventDefault(); this.scale = 1; });
    add(el, 'gesturechange', (e) => { e.preventDefault(); if (this.fingers.size) return; this.on.pinch?.(this.point(e), e.scale / this.scale, 0, 0); this.scale = e.scale; });
    add(el, 'gestureend', (e) => e.preventDefault());
    // 嵌在長頁面裡時（touch-action: pan-y），手指拿著東西就不能讓頁面跟著捲走
    add(el, 'touchmove', (e) => { if (this.holding()) e.preventDefault(); }, { passive: false });
    add(window, 'blur', () => this.abort());
  }
  detach() { this.abort(); for (const off of this.offs) off(); this.offs = []; }

  // 元素可能被外層放大縮小（例如放在白板的節點裡），座標要換回元素自己的尺度
  point(e) {
    const r = this.el.getBoundingClientRect(), k = r.width ? this.el.clientWidth / r.width : 1;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, clientX: e.clientX, clientY: e.clientY, touch: e.pointerType === 'touch', shift: e.shiftKey, mod: isMac ? e.metaKey : e.ctrlKey, alt: e.altKey };
  }

  // ---------- 按下 ----------
  down(e) {
    const p = this.point(e), middle = e.button === 1;
    if (e.button === 2 || (isMac && e.ctrlKey && e.button === 0)) return;      // 右鍵交給 contextmenu
    if (middle) e.preventDefault();
    this.fingers.set(e.pointerId, p);
    try { this.el.setPointerCapture(e.pointerId); } catch { /* 合成事件沒有真的指標 */ }
    if (this.fingers.size === 2 && this.mode !== 'drag') { this.startPinch(); return; }
    if (this.fingers.size > 1) return;
    this.on.down?.(p);
    this.main = { id: e.pointerId, start: p, last: p, thing: middle ? null : this.on.grab?.(p) ?? null, still: true, middle };
    this.mode = 'down'; this.trail = [{ ...p, t: e.timeStamp }];
    clearTimeout(this.timer);
    if (p.touch) this.timer = setTimeout(() => this.long(), LONG);
  }
  long() {
    const m = this.main;
    if (this.mode !== 'down' || !m) return;
    const next = this.on.press?.(m.last, m.thing);
    navigator.vibrate?.(8);
    if (next === 'drag' && m.thing) { this.mode = 'drag'; this.on.dragStart?.(m.thing, m.last); } else this.mode = 'held';     // 放開時不要再算一次點擊
  }

  holding() { const m = this.main; return this.mode === 'drag' || this.mode === 'pinch' || this.mode === 'held' || (this.mode === 'down' && !!m?.thing && (this.on.lift ? !!this.on.lift(m.thing, m.last) : true)); }

  // ---------- 移動 ----------
  move(e) {
    const p = this.point(e), old = this.fingers.get(e.pointerId);
    if (!old) { if (!p.touch) this.on.hover?.(p); return; }
    this.fingers.set(e.pointerId, p);
    if (this.mode === 'pinch') { this.pinch(); return; }
    const m = this.main;
    if (!m || m.id !== e.pointerId) return;
    if (this.mode === 'down' && gap(p, m.start) > (p.touch ? 9 : 4)) this.startMove(p);
    if (this.mode === 'drag') this.on.dragMove?.(m.thing, p);
    else if (this.mode === 'pan') { this.on.pan?.(p.x - m.last.x, p.y - m.last.y); this.trail.push({ ...p, t: e.timeStamp }); if (this.trail.length > 24) this.trail.shift(); }
    m.last = p;
  }
  startMove(p) {
    const m = this.main;
    clearTimeout(this.timer);
    if (m.thing && (this.on.lift ? this.on.lift(m.thing, p) : true)) { this.mode = 'drag'; this.on.dragStart?.(m.thing, m.start); } else this.mode = 'pan';
    this.on.hover?.(null);
  }

  startPinch() {
    clearTimeout(this.timer);
    this.mode = 'pinch';
    const [a, b] = [...this.fingers.values()];
    this.span = Math.max(1, gap(a, b)); this.center = mid(a, b);
  }
  pinch() {
    const [a, b] = [...this.fingers.values()], c = mid(a, b), span = Math.max(1, gap(a, b));
    this.on.pinch?.({ ...a, ...c }, span / this.span, c.x - this.center.x, c.y - this.center.y);
    this.span = span; this.center = c;
  }

  // ---------- 放開 ----------
  up(e, cancelled = false) {
    const p = this.point(e), m = this.main;
    if (!this.fingers.delete(e.pointerId)) return;
    if (this.mode === 'pinch') { this.afterPinch(); return; }
    if (!m || m.id !== e.pointerId) return;
    clearTimeout(this.timer);
    const mode = this.mode;
    this.mode = ''; this.main = null;
    if (mode === 'drag') this.on.dragEnd?.(m.thing, p, cancelled);
    else if (mode === 'pan') { const v = cancelled ? { vx: 0, vy: 0 } : this.speed(e.timeStamp); this.on.panEnd?.(v.vx, v.vy); } else if (mode === 'down' && !cancelled && !m.middle) this.tap(p, e.timeStamp, m.thing);
  }
  // 捏合後還有一根手指在螢幕上：接著當成平移，畫面不會跳
  afterPinch() {
    const [left] = [...this.fingers.entries()];
    if (!left) { this.mode = ''; this.main = null; this.on.panEnd?.(0, 0); return; }
    this.mode = 'pan'; this.trail = []; this.main = { id: left[0], start: left[1], last: left[1], thing: null };
  }
  tap(p, t, thing) {
    const was = this.lastTap, again = was && t - was.t < TWICE && gap(p, was) < (p.touch ? 26 : 8);
    this.lastTap = { x: p.x, y: p.y, t, n: again ? was.n + 1 : 1 };
    this.on.tap?.(p, this.lastTap.n, thing);
  }
  // 放手那一刻的速度：手指停住再放開就不會飛出去
  speed(now) {
    const recent = this.trail.filter((s) => now - s.t <= KEEP);
    if (recent.length < 2) return { vx: 0, vy: 0 };
    const a = recent[0], b = recent[recent.length - 1], dt = Math.max(8, b.t - a.t), cap = (v) => Math.max(-5, Math.min(5, v));
    return { vx: cap((b.x - a.x) / dt), vy: cap((b.y - a.y) / dt) };
  }
  // 視窗失去焦點、元件被拿掉：把拖到一半的東西放回去
  abort() {
    clearTimeout(this.timer);
    const m = this.main, mode = this.mode;
    this.mode = ''; this.main = null; this.fingers.clear();
    if (mode === 'drag') this.on.dragEnd?.(m.thing, m.last, true); else if (mode === 'pan' || mode === 'pinch') this.on.panEnd?.(0, 0);
  }

  // ---------- 右鍵與滾輪 ----------
  context(e) {
    e.preventDefault();
    // 有些手機長按也會送 contextmenu，和自己的長按重複
    if (e.pointerType === 'touch' || this.fingers.size) return;
    this.on.context?.(this.point(e));
  }
  wheel(e) {
    const zoom = e.ctrlKey || e.metaKey;
    if (this.embed() && !zoom) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.el.clientHeight : 1;
    let dx = e.deltaX * unit, dy = e.deltaY * unit;
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }                                // Windows、Linux 的 Shift＋滾輪仍回報成直向
    this.on.wheel?.(this.point(e), { dx, dy, zoom });
  }
}

// 滾輪一格約放大 1.2 倍；觸控板捏合（帶 Ctrl 的小數字）跟著手指的幅度
export const wheelFactor = (dy, pinch) => Math.exp(-Math.max(-60, Math.min(60, dy)) * (pinch && Math.abs(dy) < 40 ? 0.012 : 0.0031));
