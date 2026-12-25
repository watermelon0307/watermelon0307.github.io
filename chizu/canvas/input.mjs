// 輸入：滑鼠、觸控、觸控筆、滾輪、觸控板捏合、從外面拖進來的東西，統一整理成「按下 → 點／拖／按住」，交給 tools 決定要做什麼。
// 移動每一幀最多處理一次（flush 在畫面更新前呼叫）；筆畫例外，中間的取樣點一個都不能漏。
import { wheelDelta, wheelZoomFactor, releaseVelocity } from './camera.mjs';
import { dist } from './geom.mjs';

const SLOP = { mouse: 3, pen: 5, touch: 9 };             // 移動超過幾 px 才算拖曳
const DOUBLE = { mouse: 420, pen: 380, touch: 340 };     // 連點兩下的間隔（毫秒）
const HOLD = 460;                                        // 按住多久算長按
const PALM = 220;                                        // 剛下筆就多一根手指，是要縮放，不是要畫
// 節點裡這些元素自己處理點按；使用端可以用 data-cv-live 標出其他需要自己處理的區塊
export const LIVE = 'input,textarea,select,button,a[href],summary,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"],video[controls],audio[controls],[data-cv-live]';
export const isMac = () => /Mac|iP(hone|ad|od)/.test(globalThis.navigator?.platform || '');

// 一個指標現在的狀態。世界座標用當下的鏡頭換算：拖到邊緣自動捲動時，手沒動、位置也會變
class Pointer {
  constructor(input, e) {
    const { rect, k } = input;
    this.input = input; this.id = e.pointerId; this.type = e.pointerType || 'mouse';
    this.clientX = e.clientX; this.clientY = e.clientY;
    this.x = (e.clientX - rect.left) / k; this.y = (e.clientY - rect.top) / k;
    this.t = e.timeStamp || performance.now(); this.pressure = e.pressure; this.target = e.target;
    this.button = e.button; this.shift = e.shiftKey; this.alt = e.altKey; this.ctrl = e.ctrlKey; this.mod = e.ctrlKey || e.metaKey;
  }
  get p() { return this.input.s.cam.toWorld(this.x, this.y); }
}

export class Input {
  constructor(s) {
    this.s = s;
    this.points = new Map(); this.last = null; this.pending = false; this.space = false; this.sawPen = false;
    this.press = null; this.gesture = null; this.pinch = null; this.tapped = null; this.rect = { left: 0, top: 0 }; this.k = 1;
    const { root } = s, on = (el, name, fn, opts) => { el.addEventListener(name, fn, opts); s.off.push(() => el.removeEventListener(name, fn, opts)); };
    on(root, 'pointerdown', this.down); on(root, 'pointermove', this.move); on(root, 'pointerup', this.up); on(root, 'pointercancel', this.lost);
    on(root, 'lostpointercapture', this.dropped); on(root, 'pointerleave', this.leave); on(root, 'pointerenter', () => this.measure());
    on(root, 'wheel', this.wheel, { passive: false });
    // 不讓瀏覽器自己搬焦點、選文字、拖圖片；焦點由 claim 處理
    on(root, 'mousedown', (e) => { const live = e.target.closest(LIVE); if (!live || !this.leaveAlone(live)) e.preventDefault(); });
    on(root, 'dragstart', (e) => { if (!e.target.closest('[draggable="true"]')) e.preventDefault(); });
    on(root, 'contextmenu', this.menu);
    for (const name of ['gesturestart', 'gesturechange', 'gestureend']) on(root, name, this.safariPinch, { passive: false });
    for (const name of ['dragenter', 'dragover', 'dragleave', 'drop']) on(root, name, this.external);
    on(window, 'blur', () => { this.setSpace(false); });
    on(window, 'scroll', () => { this.stale = true; }, { passive: true, capture: true });
  }

  measure() {
    const { root } = this.s;
    this.rect = root.getBoundingClientRect(); this.k = root.offsetWidth ? this.rect.width / root.offsetWidth || 1 : 1; this.stale = false;
  }
  read(e) { if (this.stale) this.measure(); return new Pointer(this, e); }

  // ——— 指標 ———
  down = (e) => {
    const { s } = this;
    if (e.pointerType === 'mouse' && e.button > 2) return;               // 側鍵留給瀏覽器的上一頁
    const live = e.target.closest(LIVE);
    if (live && this.leaveAlone(live)) return this.touchLive(e);
    this.measure();
    const ev = this.read(e), gliding = !!s.cam.glide;
    this.points.set(ev.id, ev); this.last = ev;
    if (ev.type === 'pen') this.sawPen = true;
    try { s.root.setPointerCapture(ev.id); } catch { /* 指標已經放開 */ }
    // 先停住滑行再收尾：打完字時鏡頭要飛回原位，順序反過來會把它一起停掉
    s.cam.stop();
    this.claim();
    const fingers = this.fingers();
    if (ev.type === 'touch' && fingers.length > 1) return this.second(fingers);
    if (this.press || this.gesture) return;
    this.begin(ev, gliding);
  };
  fingers() { return [...this.points.values()].filter((p) => p.type === 'touch'); }

  // 選取工具時，節點裡的按鈕、輸入框照常能用；拿著筆的時候整張畫布都是紙
  leaveAlone(el) { return (this.s.tool.name === 'select' && !this.space) || !!el.closest('.cv-label-edit,.cv-edit,.cv-ui'); }
  touchLive(e) {
    const id = e.target.closest('.cv-node')?.dataset.id;
    if (id && this.s.edit?.id !== id && !this.s.sel.has(this.s.model.unitOf(id))) this.s.select([id]);
    this.stale = true;
  }

  // 點到畫布：編輯中的先存好，再把鍵盤焦點拿回來，快捷鍵才會有反應
  claim() {
    const { s } = this;
    s.finishEdit(true); s.links?.endLabel(true);
    if (!s.root.contains(document.activeElement) || document.activeElement !== s.root) { s.focusId = null; s.root.focus({ preventScroll: true }); s.root.classList.add('is-ptr'); }
  }

  begin(ev, gliding) {
    // Mac 的 Control＋點一下就是右鍵
    const { s } = this, right = ev.button === 2 || (ev.button === 0 && ev.type === 'mouse' && ev.ctrl && isMac());
    this.active = ev.id; this.startEv = ev; this.held = false;
    const got = right ? s.tools.right(ev) : ev.button === 1 || this.space ? s.tools.pan(ev) : s.tools.down(ev);
    if (!got) return;
    if (got.move) this.setGesture(got); else this.press = got;
    // 還在滑行時點一下只是要讓它停住，不是要選東西
    if (gliding && this.press) this.press = { ...got, tap: () => {} };
    if (this.press?.hold && ev.type !== 'mouse') this.holdTimer = setTimeout(this.hold, HOLD);
    s.invalidate();
  }
  setGesture(g) { this.gesture = this.s.gesture = g || null; if (g) this.gestureAt = performance.now(); this.s.root.classList.toggle('is-busy', !!g); this.s.setCursor(g?.cursor || null); }

  hold = () => {
    if (!this.press?.hold) return;
    const next = this.press.hold(this.last);
    globalThis.navigator?.vibrate?.(8);
    // 長按之後還有下文（空白處：放開是選單、拖曳是框選），沒有就算處理完了
    this.press = next || { tap: () => {}, drag: () => null, done: true }; this.held = true;
    this.s.invalidate();
  };

  move = (e) => {
    const ev = this.read(e), known = this.points.get(ev.id);
    if (e.target.closest?.('.cv-ui') && !known) return this.leave();
    this.away = false;
    this.last = known && ev.id !== this.active && !this.pinch ? this.last : ev;
    if (known) { ev.target = known.target; this.points.set(ev.id, ev); }
    if (this.gesture?.sample && ev.id === this.active) this.samples(e);
    if (this.press && ev.id === this.active && dist(ev, this.startEv) > (SLOP[ev.type] || SLOP.mouse)) this.startDrag(ev);
    this.pending = true; this.s.invalidate();
  };
  samples(e) {
    let list = [];
    try { list = e.getCoalescedEvents?.() || []; } catch { list = []; }
    for (const one of list.length ? list : [e]) this.gesture.sample(this.read(one));
  }
  startDrag(ev) {
    const { press } = this;
    clearTimeout(this.holdTimer);
    this.press = null; this.s.cam.stop();
    this.setGesture(press.drag?.(this.startEv, ev));
  }

  // 拖曳途中按下或放開 Shift、Alt、⌘：手沒動，結果也要馬上變
  modifiers(e) { if (!this.last) return; Object.assign(this.last, { shift: e.shiftKey, alt: e.altKey, ctrl: e.ctrlKey, mod: e.ctrlKey || e.metaKey }); this.pending = true; this.s.invalidate(); }

  // 每一幀一開始呼叫：把累積的移動處理掉
  flush() {
    if (!this.pending) return;
    this.pending = false;
    if (this.pinch) this.pinch.move(this.fingers());
    else if (this.gesture) this.gesture.move(this.last);
    else if (!this.points.size && this.last?.type !== 'touch') this.s.tools.hover(this.last);
  }

  up = (e) => {
    const ev = this.read(e), was = this.points.get(ev.id);
    if (!was) return;
    ev.target = was.target; this.points.delete(ev.id);
    if (this.pinch) return this.liftPinch(ev);
    if (ev.id !== this.active) return;
    clearTimeout(this.holdTimer);
    this.active = null; this.last = ev;
    const { gesture, press } = this;
    if (gesture) { if (this.pending) this.flush(); this.setGesture(null); this.s.guard(() => gesture.up(ev)); } else if (press) { this.press = null; this.tap(press, ev); }
    this.s.invalidate();
    if (ev.type !== 'touch') { this.pending = true; }
  };
  tap(press, ev) {
    const t = this.tapped, near = t && ev.t - t.t < (DOUBLE[ev.type] || 400) && dist(ev, t) < (ev.type === 'touch' ? 26 : 7) && t.button === ev.button, count = near ? t.count + 1 : 1;
    this.tapped = this.held ? null : { x: ev.x, y: ev.y, t: ev.t, button: ev.button, count };
    this.s.guard(() => press.tap?.(ev, count));
    // 進到打字之後，下一次點按重新算起
    if (this.s.edit || this.s.labelEdit) this.tapped = null;
  }

  // 系統把指標收走（來電、手勢返回）：當作沒做過這次操作
  lost = (e) => {
    if (!this.points.delete(e.pointerId)) return;
    if (this.pinch) { if (this.fingers().length < 2) this.endPinch(); } else if (e.pointerId === this.active) this.cancel();
  };
  dropped = (e) => { if (this.points.has(e.pointerId) && !e.target.hasPointerCapture?.(e.pointerId)) this.lost(e); };
  leave = () => { if (this.points.size) return; this.away = true; this.s.tools.unhover(); };
  // 滑鼠沒動，但鏡頭或節點自己動了（動畫、滾輪、復原）：游標底下已經換人，滑過的提示要重算
  rehover() {
    const { last } = this;
    if (!last || this.away || last.type === 'touch' || this.points.size || this.busy) return;
    last.target = this.s.root; this.pending = true; this.s.invalidate();
  }

  cancel() {
    clearTimeout(this.holdTimer);
    const g = this.gesture;
    this.press = null; this.active = null; this.pinch = null; this.points.clear();
    if (g) { this.setGesture(null); this.s.guard(() => g.cancel?.()); this.s.invalidate(); }
    return !!g;
  }
  get busy() { return !!(this.gesture || this.pinch); }

  // ——— 兩指 ———
  second(fingers) {
    const g = this.gesture, age = performance.now() - (this.gestureAt || 0);
    clearTimeout(this.holdTimer);
    this.press = null;
    // 已經畫了一大段，多出來的多半是手掌
    if (g?.sample && age > PALM) return;
    if (g) { this.setGesture(null); this.s.guard(() => (age < PALM || g.sample ? g.cancel?.() : g.up(this.last))); }
    this.active = null; this.tapped = null;
    this.pinch = this.makePinch(fingers);
  }
  makePinch(start) {
    const { cam } = this.s, mid = (f) => ({ x: (f[0].x + f[1].x) / 2, y: (f[0].y + f[1].y) / 2 }), gap = (f) => Math.max(12, dist(f[0], f[1]));
    let m = mid(start), d = gap(start), path = { x: 0, y: 0 };
    const trail = [];
    return {
      trail,
      move: (f) => {
        if (f.length < 2) return;
        const n = mid(f), g = gap(f);
        cam.panBy(n.x - m.x, n.y - m.y); cam.zoomAt(n.x, n.y, (cam.zoom * g) / d);
        path = { x: path.x + n.x - m.x, y: path.y + n.y - m.y }; trail.push({ ...path, t: Math.max(f[0].t, f[1].t) });
        if (trail.length > 16) trail.shift();
        m = n; d = g;
      }
    };
  }
  // 放開一根手指：剩下那根接著平移，畫面不跳；都放開就順著慣性滑
  liftPinch(ev) {
    const rest = this.fingers(), { trail } = this.pinch;
    if (this.pending && rest.length === 1) { this.pinch.move([rest[0], ev]); this.pending = false; }
    if (rest.length > 1) { this.pinch = this.makePinch(rest); return; }
    this.endPinch();
    if (rest.length === 1) { this.active = rest[0].id; this.startEv = rest[0]; this.setGesture(this.s.tools.pan(rest[0], trail)); }
  }
  endPinch() { this.pinch = null; this.s.invalidate(); }

  glide(trail, t) { const v = releaseVelocity(trail, t); if (!this.s.still) { this.s.cam.startGlide(v.vx, v.vy, performance.now()); this.s.invalidate(); } }

  // ——— 滾輪與觸控板 ———
  wheel = (e) => {
    if (this.scrollsInside(e)) return;
    e.preventDefault();
    const { s } = this, { cam } = s;
    if (performance.now() - (this.wheelAt || 0) > 250) this.measure();
    this.wheelAt = performance.now();
    s.cam.stop();
    const { dx, dy } = wheelDelta(e, cam.h), x = (e.clientX - this.rect.left) / this.k, y = (e.clientY - this.rect.top) / this.k;
    if (e.ctrlKey || e.metaKey || (s.opts.wheel === 'zoom' && !e.shiftKey)) cam.zoomAt(x, y, cam.zoom * wheelZoomFactor(dy || dx)); else cam.panBy(-dx, -dy);
    this.pending = !!this.gesture;                       // 邊拖邊捲：手沒動，東西也要跟著走
    s.invalidate();
  };
  // 節點裡可以捲的區塊（選到或編輯中）先讓它捲，捲到底才輪到畫布
  scrollsInside(e) {
    if (e.ctrlKey || e.metaKey) return false;
    if (e.target.closest('.cv-ui')) return true;
    const box = e.target.closest('textarea,[data-cv-scroll]'), id = box?.closest('.cv-node')?.dataset.id;
    if (!box || !id || !(this.s.edit?.id === id || this.s.sel.has(id))) return false;
    const vertical = Math.abs(e.deltaY) >= Math.abs(e.deltaX), d = vertical ? e.deltaY : e.deltaX;
    const [at, size, full] = vertical ? [box.scrollTop, box.clientHeight, box.scrollHeight] : [box.scrollLeft, box.clientWidth, box.scrollWidth];
    return full > size + 1 && (d < 0 ? at > 0 : at + size < full - 1);
  }
  // Mac 的 Safari 觸控板捏合不走滾輪，有自己的事件；iPhone 也會發，但那邊已經用指標處理了
  safariPinch = (e) => {
    e.preventDefault();
    const { s } = this;
    if (this.points.size) return;
    if (e.type === 'gesturestart') { this.measure(); this.pinchZoom = s.cam.zoom; s.cam.stop(); return; }
    if (this.pinchZoom) s.cam.zoomAt((e.clientX - this.rect.left) / this.k, (e.clientY - this.rect.top) / this.k, this.pinchZoom * e.scale);
    if (e.type === 'gestureend') this.pinchZoom = 0;
    s.invalidate();
  };

  // ——— 選單 ———
  // 右鍵放開時由 tools.right 處理；這裡只擋瀏覽器的選單，並接住鍵盤的選單鍵
  menu = (e) => {
    const { s } = this;
    if (e.target.closest(LIVE) && this.leaveAlone(e.target)) return;
    if (!s.opts.onContext) return;
    e.preventDefault();
    const byKey = e.button !== 2 && !this.points.size && e.pointerType !== 'touch' && !this.held && performance.now() - (this.rightAt || 0) > 400;
    if (byKey) s.openContextByKey();
  };

  setSpace(on) { if (this.space === on) return; this.space = on; this.s.root.classList.toggle('is-space', on); this.s.setCursor(null); }

  // ——— 從外面拖進來 ———
  external = (e) => {
    const { s } = this, ok = s.opts.onDropExternal && !s.locked;
    if (!ok || e.target.closest?.('.cv-ui')) return;
    if (e.type === 'dragleave') { if (!s.root.contains(e.relatedTarget)) s.root.classList.remove('is-drop'); return; }
    e.preventDefault();
    if (e.type !== 'drop') { if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; s.root.classList.add('is-drop'); return; }
    s.root.classList.remove('is-drop');
    this.measure();
    const p = s.cam.toWorld((e.clientX - this.rect.left) / this.k, (e.clientY - this.rect.top) / this.k), hit = s.pick(p, { edges: false });
    s.root.focus({ preventScroll: true });
    s.call('onDropExternal', e.dataTransfer, { x: p.x, y: p.y }, { node: hit?.node || null, clientX: e.clientX, clientY: e.clientY, from: 'drop' });
  };
}
