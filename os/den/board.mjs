// 自由擺放的板子：痛包、祭壇、娃娃搭配都用這一塊。單位是公釐（或自己定的單位），畫面多大都一樣準。
//
//   const b = new Board({ w: 300, h: 260, draw: (it) => 節點, size: (it) => [寬, 高], items, onpick(it), onchange(items), hold: (it, x, y) => [x, y] });
//   box.append(b.el);  b.set(items);  b.add(it);  b.pick(id);  b.edit(id, { s: 1.2 });  b.undo();  b.redo();  b.stop();
//
// 一件＝{ id, x, y（中心）, r 角度, s 倍率, …自己的 }，陣列的順序就是疊的順序。
// 拖一件只動那一個節點的 transform，80 個徽章也不會重畫；存檔由外面在 onchange 收。
// 一指移動；選到之後兩指縮放、旋轉；方向鍵微調，Delete 拿掉。snap 給格線或磁吸：(it, x, y) => [x, y, 要顯示的輔助線]。
import { h } from '../social/kit.mjs';

let n = 0; export const nid = () => 'b' + Date.now().toString(36).slice(-5) + (n = (n + 1) % 1296).toString(36);
const near = (a, b, d) => Math.abs(a - b) < d;

export class Board {
  constructor(o) {
    Object.assign(this, { w: 100, h: 100, items: [], min: .3, max: 4, turn: true, scale: true, lockOut: true, ...o });
    this.nodes = new Map(); this.on = null; this.past = []; this.next = []; this.fingers = new Map();
    this.guides = h('div.bd-guides', { 'aria-hidden': 'true' }); this.layer = h('div.bd-layer'); this.el = h('div.bd-base', { class: this.class, 'data-no-press': '' }, this.layer, this.guides);
    this.el.addEventListener('pointerdown', (e) => this.#down(e)); this.el.addEventListener('pointermove', (e) => this.#move(e));
    for (const t of ['pointerup', 'pointercancel']) this.el.addEventListener(t, (e) => this.#up(e));
    this.el.addEventListener('keydown', (e) => this.#key(e));
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(this.el); this.set(this.items, { quiet: true });
  }
  get k() { return (this.width || this.el.clientWidth || 1) / this.w; }
  fit() { const w = this.el.clientWidth; if (!w || w === this.width) return; this.width = w; for (const it of this.items) this.#place(it); }
  set(items, { quiet } = {}) {
    this.items = items.map((x) => ({ r: 0, s: 1, ...x, id: x.id || nid() })); const keep = new Set(this.items.map((x) => x.id));
    for (const [id, el] of this.nodes) if (!keep.has(id)) { el.remove(); this.nodes.delete(id); }
    for (const it of this.items) this.#node(it); this.#stack(); if (this.on && !keep.has(this.on)) this.pick(null); if (!quiet) this.onchange?.(this.items);
  }
  #node(it) {
    let el = this.nodes.get(it.id);
    if (!el) { el = h('div.bd-it', { tabindex: '0', role: 'button', 'aria-label': this.label?.(it) || '一件' }); el.dataset.id = it.id; el.addEventListener('focus', () => el.matches(':focus-visible') && this.pick(it.id)); this.nodes.set(it.id, el); this.layer.append(el); }
    const key = JSON.stringify({ ...it, x: 0, y: 0, r: 0, s: 0 }); if (el.__key !== key) { el.__key = key; el.replaceChildren(this.draw(it)); }
    this.#place(it, el); return el;
  }
  #place(it, el = this.nodes.get(it.id)) {
    if (!el) return; const k = this.k, [w, hh] = this.size(it);
    el.style.width = w * k * it.s + 'px'; el.style.height = hh * k * it.s + 'px';
    el.style.transform = `translate3d(${it.x * k}px,${it.y * k}px,0) translate(-50%,-50%) rotate(${it.r || 0}deg)`;
  }
  #stack() { this.items.forEach((it, i) => { const el = this.nodes.get(it.id); if (el) el.style.zIndex = i + 1; }); }
  get(id) { return this.items.find((x) => x.id === id) || null; }
  get picked() { return this.on ? this.get(this.on) : null; }
  pick(id) { if (this.on === id) return; this.nodes.get(this.on)?.classList.remove('on'); this.on = id && this.nodes.has(id) ? id : null; this.nodes.get(this.on)?.classList.add('on'); this.onpick?.(this.picked); }
  /** 動之前先記一份，才能復原 */
  mark() { this.past.push(JSON.stringify(this.items)); if (this.past.length > 60) this.past.shift(); this.next = []; }
  #done() { this.onchange?.(this.items); }
  add(it, { pick = true } = {}) { this.mark(); const x = { r: 0, s: 1, x: this.w / 2, y: this.h / 2, ...it, id: it.id || nid() }; this.items.push(x); this.#node(x); this.#stack(); if (pick) this.pick(x.id); this.#done(); return x; }
  edit(id, patch, { mark = true } = {}) { const it = this.get(id); if (!it) return; if (mark) this.mark(); Object.assign(it, patch); this.#node(it); this.#done(); }
  all(fn) { this.mark(); this.set(fn(this.items.map((x) => ({ ...x })))); }
  drop(id) { this.mark(); this.set(this.items.filter((x) => x.id !== id)); }
  copy(id) { const it = this.get(id); if (it) this.add({ ...it, id: nid(), x: Math.min(this.w, it.x + this.w * .06), y: Math.min(this.h, it.y + this.h * .06) }); }
  /** 'top' 'up' 'down' 'bottom'：疊的順序 */
  order(id, to) { const i = this.items.findIndex((x) => x.id === id); if (i < 0) return; this.mark(); const [it] = this.items.splice(i, 1), j = to === 'top' ? this.items.length : to === 'bottom' ? 0 : Math.max(0, Math.min(this.items.length, i + (to === 'up' ? 1 : -1))); this.items.splice(j, 0, it); this.#stack(); this.#done(); }
  undo() { const p = this.past.pop(); if (!p) return; this.next.push(JSON.stringify(this.items)); this.set(JSON.parse(p)); }
  redo() { const p = this.next.pop(); if (!p) return; this.past.push(JSON.stringify(this.items)); this.set(JSON.parse(p)); }
  #at(e) { const r = this.el.getBoundingClientRect(), z = r.width / (this.width || r.width) || 1; return [(e.clientX - r.left) / z / this.k, (e.clientY - r.top) / z / this.k]; }
  #down(e) {
    if (this.frozen || e.button) return; const el = e.target.closest?.('.bd-it'); this.fingers.set(e.pointerId, this.#at(e));
    if (this.fingers.size === 2 && this.on) { this.#pinch(); return; }
    if (this.fingers.size > 2) return;
    if (!el || !this.el.contains(el)) { if (!this.free) this.pick(null); this.drag = null; this.blank = true; return; }
    const it = this.get(el.dataset.id); this.blank = false; if (!it) return; if (this.ontap && this.tapOnly) return;
    const [px, py] = this.#at(e); this.drag = { it, dx: it.x - px, dy: it.y - py, x0: it.x, y0: it.y, px, py, moved: false, was: JSON.stringify(this.items) };
    this.pick(it.id); try { this.el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
  }
  #pinch() { const it = this.picked, [a, b] = [...this.fingers.values()]; this.drag = null; this.two = { it, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, a: Math.atan2(b[1] - a[1], b[0] - a[0]), s: it.s, r: it.r || 0, was: JSON.stringify(this.items) }; }
  #move(e) {
    if (!this.fingers.has(e.pointerId)) return; this.fingers.set(e.pointerId, this.#at(e));
    if (this.two && this.fingers.size >= 2) {
      const [a, b] = [...this.fingers.values()], t = this.two, d = Math.hypot(a[0] - b[0], a[1] - b[1]); t.moved = true;
      if (this.scale) t.it.s = Math.max(this.min, Math.min(this.max, t.s * d / t.d));
      if (this.turn) { let r = t.r + (Math.atan2(b[1] - a[1], b[0] - a[0]) - t.a) * 180 / Math.PI; r = ((r + 540) % 360) - 180; t.it.r = near(r, 0, 4) ? 0 : Math.round(r); }
      this.#place(t.it); return;
    }
    const g = this.drag; if (!g) return; const [px, py] = this.#at(e);
    if (!g.moved && Math.hypot(px - g.px, py - g.py) * this.k < 4) return;
    if (!g.moved) { g.moved = true; this.nodes.get(g.it.id)?.classList.add('move'); }
    let x = px + g.dx, y = py + g.dy, lines = null; if (this.snap) [x, y, lines] = this.snap(g.it, x, y); if (this.hold) [x, y] = this.hold(g.it, x, y); else if (this.lockOut) { x = Math.max(0, Math.min(this.w, x)); y = Math.max(0, Math.min(this.h, y)); }
    g.it.x = x; g.it.y = y; if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.#place(g.it); this.#guide(lines); });
  }
  #guide(l) { this.guides.replaceChildren(...(l || []).map(([d, at]) => { const i = document.createElement('i'); i.className = d; i.style[d === 'v' ? 'left' : 'top'] = at * this.k + 'px'; return i; })); }
  #up(e) {
    if (!this.fingers.delete(e.pointerId)) return; const g = this.drag, t = this.two;
    if (t && this.fingers.size < 2) { this.two = null; if (t.moved) { this.past.push(t.was); this.next = []; this.#done(); this.onpick?.(this.picked); } return; }
    if (!g) { if (this.blank && e.type === 'pointerup') this.onblank?.(this.#at(e)); return; }
    this.drag = null; this.nodes.get(g.it.id)?.classList.remove('move'); this.#guide(null); this.#place(g.it);
    if (g.moved) { this.past.push(g.was); if (this.past.length > 60) this.past.shift(); this.next = []; this.#done(); } else if (e.type === 'pointerup') this.ontap?.(g.it);
  }
  #key(e) {
    const it = this.picked; if (!it || this.frozen) return; const step = e.shiftKey ? this.w / 20 : this.w / 200, m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (m) { e.preventDefault(); let x = it.x + m[0], y = it.y + m[1]; if (this.hold) [x, y] = this.hold(it, x, y); this.edit(it.id, { x, y }); } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.drop(it.id); }
  }
  stop() { this.ro.disconnect(); cancelAnimationFrame(this.raf); }
}
