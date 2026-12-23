// 參考板的牆：鏡頭（平移、縮放、慣性）、手勢、只畫看得到的。資料與面板在 board.mjs，計算在 board-model.mjs。
//
//   const wall = new Wall(v.body, { node(pin) → 節點, onpick(ids, how), onopen(id), onmove([[id, { x, y }]]), onsize(id, { w, h }), onlink(from, to), onhand(手上的 [[id, x, y]] 或 null), onview(k), locked() });
//   wall.set({ pins, sel, held, multi, linking });  held：Map(id → { x, y, who })，別人手上的
//   wall.fit() · wall.zoom(k) · wall.show(ids) · wall.center() 畫面中間在牆上的座標 · wall.stop()
//
// 單指在空白處＝移動畫面；沒選的那張要按住才拿得起來（才不會滑一滑就把別人的東西拖走），選起來的直接拖。
// 兩指＝縮放加平移。滑鼠：直接拖得動，滾輪移動，Ctrl＋滾輪縮放，Shift 拖曳圈選。
import { h, svg, paint } from '../social/kit.mjs';
import * as M from './board-model.mjs';

const HOLD = 230, SLOP = 9, MINK = .03, MAXK = 3, PAD = 320;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const signs = new WeakMap(), sign = (p) => { let s = signs.get(p); if (s === undefined) { const { x, y, ...d } = p.data; signs.set(p, (s = JSON.stringify([p.title, p.body, d]))); } return s; };   // 只有位置變的時候不用重畫裡面
export class Wall {
  constructor(box, o) {
    this.box = box; this.o = o; this.cam = { x: 0, y: 0, k: 1 }; this.s = { pins: [], sel: new Set(), held: new Map() }; this.by = new Map(); this.size = new Map(); this.nodes = new Map(); this.touches = new Map(); this.over = new Map();
    this.ink = svg('svg.bd-ink', { 'data-so': '', width: 1, height: 1 }); this.guide = svg('svg.bd-guide', { 'data-so': '', width: 1, height: 1 }); this.world = h('div.bd-world', this.ink); this.pick = h('i.bd-lasso', { hidden: true });
    this.el = h('div.bd-wall', { tabindex: '-1', 'data-no-press': '' }, this.world, this.pick); this.world.append(this.guide); this.keep = [];
    const on = (t, f, opt) => { this.el.addEventListener(t, f, opt); };
    on('pointerdown', this.#down); on('wheel', this.#wheel, { passive: false }); on('contextmenu', (e) => { e.preventDefault(); const id = this.#idAt(e.target); if (id && e.button === 2 && !this.act) this.o.onpick([id], 'menu', e); });
    on('dragstart', (e) => e.preventDefault()); on('touchmove', (e) => e.preventDefault(), { passive: false }); on('gesturestart', (e) => e.preventDefault());
    on('focusin', (e) => { const id = this.#idAt(e.target); if (id && e.target.matches(':focus-visible')) this.show([id], { zoom: false }); });
    this.ro = new ResizeObserver(() => { const r = this.el.getBoundingClientRect(); if (!r.width) return; if (!this.w) { this.w = this.el.clientWidth; this.h = this.el.clientHeight; if (this.want) { this.want = false; this.fit({ animate: false }); } } this.w = this.el.clientWidth; this.h = this.el.clientHeight; this.#draw(true); }); this.ro.observe(this.el);
  }
  stop() { this.dead = true; this.ro.disconnect(); cancelAnimationFrame(this.fly); cancelAnimationFrame(this.raf); this.#end(); }

  // ---------- 座標 ----------
  #zoomed() { return this.el.getBoundingClientRect().width / (this.el.offsetWidth || 1) || 1; }   // 外殼把整頁縮放時，指標的座標也要換算
  #at(e) { const r = this.el.getBoundingClientRect(), z = this.#zoomed(); return [(e.clientX - r.left) / z, (e.clientY - r.top) / z]; }
  toWorld([x, y]) { return { x: (x - this.cam.x) / this.cam.k, y: (y - this.cam.y) / this.cam.k }; }
  center() { return this.toWorld([this.w / 2, (this.h - (this.o.shade?.() || 0)) / 2]); }
  /** 現在畫在哪：手上的、別人手上的、存好的 */
  at(p) { const a = this.over.get(p.id) || this.s.held.get(p.id); return a ? [a.x, a.y] : null; }
  rect(p) { const r = M.rect(p, this.size, this.at(p)), o = this.over.get(p.id); if (o?.w) { r.w = o.w; r.h = o.h; } return r; }
  rects(list = this.s.pins) { return list.filter((p) => p.data.t !== 'arrow').map((p) => this.rect(p)); }

  // ---------- 鏡頭 ----------
  #cam(x, y, k) { this.cam = { x, y, k }; const s = this.world.style; s.transform = `translate3d(${x}px,${y}px,0) scale(${k})`; let g = 28 * k; while (g < 18) g *= 2; while (g > 56) g /= 2; this.el.style.backgroundSize = g + 'px ' + g + 'px'; this.el.style.backgroundPosition = x + 'px ' + y + 'px'; this.el.style.setProperty('--ik', String(1 / k)); this.el.classList.toggle('far', k < .34); this.raf ||= requestAnimationFrame(() => { this.raf = 0; this.#draw(); this.o.onview?.(k); }); }
  #scaleAt(sx, sy, k) { k = Math.max(MINK, Math.min(MAXK, k)); const c = this.cam, r = k / c.k; this.#cam(sx - (sx - c.x) * r, sy - (sy - c.y) * r, k); }
  #to(x, y, k, animate = true) {
    cancelAnimationFrame(this.fly); if (!animate || still()) { this.#cam(x, y, k); return; } const a = { ...this.cam }, t0 = performance.now();
    const step = (t) => { const p = Math.min(1, (t - t0) / 320), e = 1 - (1 - p) ** 3; this.#cam(a.x + (x - a.x) * e, a.y + (y - a.y) * e, a.k * (k / a.k) ** e); if (p < 1 && !this.dead) this.fly = requestAnimationFrame(step); }; this.fly = requestAnimationFrame(step);
  }
  #frame(b, { max = 1, pad = 28, animate } = {}) { const H = this.h - (this.o.shade?.() || 0), k = Math.max(MINK, Math.min(max, (this.w - pad * 2) / Math.max(1, b.w), (H - pad * 2) / Math.max(1, b.h))); this.#to((this.w - b.w * k) / 2 - b.x * k, (H - b.h * k) / 2 - b.y * k, k, animate); }
  fit(o = {}) { if (!this.w) { this.want = true; return; } const b = M.bounds(this.rects()); if (b) this.#frame(b, o); else this.#to(this.w / 2, this.h / 2.4, 1, o.animate); }
  /** 捲到看得見這幾張 */
  show(ids, { zoom = true, animate } = {}) { const b = M.bounds(this.rects(this.s.pins.filter((p) => ids.includes(p.id)))); if (!b || !this.w) return; const c = this.cam, H = this.h - (this.o.shade?.() || 0), v = { x: b.x * c.k + c.x, y: b.y * c.k + c.y, w: b.w * c.k, h: b.h * c.k }; if (v.x > 8 && v.y > 8 && v.x + v.w < this.w - 8 && v.y + v.h < H - 8 && (!zoom || c.k > .5)) return; this.#frame(b, { max: zoom ? 1 : c.k, animate }); }
  zoom(k) { const H = this.h - (this.o.shade?.() || 0), sx = this.w / 2, sy = H / 2, c = this.cam, r = k / c.k; this.#to(sx - (sx - c.x) * r, sy - (sy - c.y) * r, k); }
  #glide(vx, vy) { if (still() || Math.hypot(vx, vy) < .06) return; let last = performance.now(); const step = (t) => { const dt = Math.min(40, t - last); last = t; const f = Math.exp(-dt / 325); this.#cam(this.cam.x + vx * dt, this.cam.y + vy * dt, this.cam.k); vx *= f; vy *= f; if (Math.hypot(vx, vy) > .02 && !this.dead) this.fly = requestAnimationFrame(step); }; this.fly = requestAnimationFrame(step); }

  // ---------- 畫 ----------
  set(s) { this.s = { sel: new Set(), held: new Map(), ...s }; this.by = new Map(s.pins.map((p) => [p.id, p])); for (const id of [...this.over.keys()]) if (!this.by.has(id)) this.over.delete(id); this.el.classList.toggle('multi', !!s.multi); this.el.classList.toggle('linking', !!s.linking); this.#draw(true); }
  #seen() { const c = this.cam, m = PAD / Math.max(.3, c.k), a = this.toWorld([0, 0]), b = this.toWorld([this.w || 400, this.h || 700]); return { x: a.x - m, y: a.y - m, w: b.x - a.x + m * 2, h: b.y - a.y + m * 2 }; }
  #draw(force) {
    if (this.dead) return; const s = this.s, view = this.#seen(); if (!force && this.last && Math.abs(this.last.x - view.x) < 120 / this.cam.k && Math.abs(this.last.y - view.y) < 120 / this.cam.k && this.lastK === this.cam.k) return; this.last = view; this.lastK = this.cam.k;
    const one = s.sel.size === 1, list = [], fresh = []; for (const p of s.pins) { if (p.data.t === 'arrow') continue; const r = this.rect(p); if (M.touch(r, view) || s.sel.has(p.id)) list.push([p, r]); }
    list.sort((a, b) => (b[0].data.t === 'frame') - (a[0].data.t === 'frame') || a[0].pos - b[0].pos || a[0].made - b[0].made); const keep = new Set(list.map(([p]) => p.id));
    let cur = this.ink.nextSibling; for (const [id, n] of this.nodes) if (!keep.has(id)) { if (cur === n.el) cur = n.el.nextSibling; n.el.remove(); this.nodes.delete(id); }
    for (const [p, r] of list) {
      const held = this.over.has(p.id) ? null : s.held.get(p.id), sel = s.sel.has(p.id), mark = [sel, sel && one, held?.who, this.o.locked(), sign(p)].join('|'); let n = this.nodes.get(p.id);
      if (!n) { n = { p, el: h('div.bd-pin', { data: { i: p.id }, role: 'button', tabindex: '0', onkeydown: (e) => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter') this.o.onopen(p.id); else if (e.key === ' ') { e.preventDefault(); this.o.onpick([p.id], 'tap'); } } }) }; this.nodes.set(p.id, n); if (cur) this.world.insertBefore(n.el, cur); else this.world.append(n.el); }
      n.p = p; if (n.mark !== mark) { n.mark = mark; n.el.className = ['bd-pin p-' + M.type(p), p.data.c, sel && 'sel', held && 'held', this.act?.t === 'drag' && this.over.has(p.id) && 'up'].filter(Boolean).join(' '); n.el.setAttribute('aria-pressed', String(sel)); n.el.setAttribute('aria-label', this.o.name(p)); paint(n.el, this.o.node(p), held && h('span.bd-who', { key: 'who', 'data-no-hans': '' }, held.who), sel && one && !this.o.locked() && h('i.bd-grip', { key: 'grip', 'aria-hidden': 'true' })); fresh.push(n); }
      if (n.el === cur) cur = cur.nextSibling; else if (n.el.nextSibling !== cur) this.world.insertBefore(n.el, cur); this.#put(n.el, r, p);
    }
    for (const n of fresh) if (['note', 'text', 'link'].includes(M.type(n.p))) { const hh = n.el.offsetHeight; if (hh && this.size.get(n.p.id) !== hh) this.size.set(n.p.id, hh); }   // 字的高度量過才準：箭頭、選取框、整理都靠它
    this.#lines();
  }
  #put(el, r, p) { const t = `translate3d(${r.x}px,${r.y}px,0)`; if (el.__t !== t) { el.__t = t; el.style.transform = t; } if (el.__w !== r.w) { el.__w = r.w; el.style.width = r.w + 'px'; } if (['pic', 'color', 'frame'].includes(M.type(p)) && el.__h !== r.h) { el.__h = r.h; el.style.height = r.h + 'px'; } }
  #lines() {
    paint(this.ink, this.s.pins.filter((p) => p.data.t === 'arrow').map((p) => { const a = this.by.get(p.data.a), b = this.by.get(p.data.b), l = a && b && M.arrow(this.rect(a), this.rect(b)); if (!l) return null; const sel = this.s.sel.has(p.id); return svg('g', { key: p.id, class: ['bd-arrow', sel && 'sel'], data: { i: p.id }, role: 'button', 'aria-label': '箭頭' }, svg('path', { class: 'hit', d: l.d }), svg('path', { d: l.d }), svg('path', { d: l.head })); }));
    for (const [i, n] of this.labels || []) if (!this.s.pins.some((p) => p.id === i)) n.remove();
    this.labels = new Map(this.s.pins.filter((p) => p.data.t === 'arrow' && p.body).map((p) => { const a = this.by.get(p.data.a), b = this.by.get(p.data.b), l = a && b && M.arrow(this.rect(a), this.rect(b)), el = this.labels?.get(p.id) || h('span.bd-word', { data: { i: p.id }, 'data-no-hans': '' }); if (!l) { el.remove(); return [p.id, el]; } if (el.textContent !== p.body) el.textContent = p.body; el.style.transform = `translate3d(${l.mid[0]}px,${l.mid[1]}px,0) translate(-50%,-50%)`; if (!el.isConnected) this.guide.before(el); return [p.id, el]; }));
  }

  // ---------- 手勢 ----------
  #idAt(t) { return t.closest?.('[data-i]')?.dataset.i || null; }
  #down = (e) => {
    if (e.button || this.dead) return; if (e.target.closest('[data-own]')) return; const at = this.#at(e); cancelAnimationFrame(this.fly); if (document.activeElement?.matches?.('input,textarea')) document.activeElement.blur();
    this.touches.set(e.pointerId, { at, from: at }); try { this.el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
    if (!this.keep.length) for (const [t, f] of [['pointermove', this.#move], ['pointerup', this.#up], ['pointercancel', this.#up], ['keydown', this.#key]]) { addEventListener(t, f, true); this.keep.push(() => removeEventListener(t, f, true)); }
    if (this.touches.size === 2) { this.#cancel(); this.act = { t: 'pinch' }; this.#pinch(true); return; } if (this.touches.size > 2) return;
    const id = this.#idAt(e.target), grip = e.target.closest('.bd-grip'), sel = id && this.s.sel.has(id), mouse = e.pointerType === 'mouse', lock = this.o.locked(), arrow = id && this.by.get(id)?.data.t === 'arrow';
    const a = this.act = { t: 'wait', id, at, cam: { ...this.cam }, trail: [[performance.now(), ...at]], mouse, shift: e.shiftKey, touch: !mouse };
    if (grip && !lock) { a.t = 'size'; const p = this.by.get(id); a.r = this.rect(p); a.p = p; return; }
    a.can = id && !lock && !arrow && !this.s.linking; if (a.can && !mouse && !sel && !this.s.multi) a.timer = setTimeout(() => { if (this.act === a && a.t === 'wait') { try { navigator.vibrate?.(8); } catch { /* 沒有震動 */ } this.#lift(a); } }, HOLD); a.now = a.can && (sel || mouse);
  };
  #move = (e) => {
    const t = this.touches.get(e.pointerId); if (!t) return; t.at = this.#at(e); const a = this.act; if (!a) return; if (a.t === 'pinch') { this.#pinch(); return; } const [x, y] = t.at, dx = x - a.at[0], dy = y - a.at[1], far = Math.hypot(dx, dy);
    if (a.t === 'wait') { if (far < (a.mouse ? 4 : SLOP)) return; clearTimeout(a.timer); if (a.now) this.#lift(a); else if ((a.shift || this.s.multi) && !this.o.locked()) { a.t = 'lasso'; a.was = this.s.multi || a.shift ? new Set(this.s.sel) : new Set(); } else { a.t = 'pan'; this.el.classList.add('panning'); } }
    if (a.t === 'pan') { this.#cam(a.cam.x + dx, a.cam.y + dy, this.cam.k); a.trail.push([performance.now(), x, y]); if (a.trail.length > 12) a.trail.shift(); }
    else if (a.t === 'drag') { a.p = [x, y]; if (!a.moved && far > 3) a.moved = true; this.#drag(a); }
    else if (a.t === 'size') { const p = a.p, ty = M.type(p), k = this.cam.k, w = Math.round(Math.max(M.MIN[ty], Math.min(M.MAX, a.r.w + (['pic', 'color'].includes(ty) ? Math.max(dx, dy * (a.r.w / a.r.h)) : dx) / k))), hh = ty === 'frame' ? Math.round(Math.max(100, a.r.h + dy / k)) : ty === 'pic' || ty === 'color' ? (w * a.r.h) / a.r.w : null; a.out = { w, ...(ty === 'frame' ? { h: hh } : {}) }; this.over.set(p.id, { x: a.r.x, y: a.r.y, w, h: hh ?? this.nodes.get(p.id)?.el.offsetHeight ?? a.r.h }); this.#draw(true); }
    else if (a.t === 'lasso') { const x0 = Math.min(a.at[0], x), y0 = Math.min(a.at[1], y), w = Math.abs(dx), hh = Math.abs(dy); this.pick.hidden = false; this.pick.style.cssText = `left:${x0}px;top:${y0}px;width:${w}px;height:${hh}px`; const o = this.toWorld([x0, y0]), q = { x: o.x, y: o.y, w: w / this.cam.k, h: hh / this.cam.k }, got = new Set([...a.was, ...this.rects(this.s.pins.filter((p) => p.data.t !== 'frame')).filter((r) => M.touch(r, q)).map((r) => r.id)]); if (got.size !== this.s.sel.size || [...got].some((i) => !this.s.sel.has(i))) this.o.onpick([...got], 'set'); }
  };
  #lift(a) {
    const ids = this.s.sel.has(a.id) ? [...this.s.sel] : [a.id]; if (!this.s.sel.has(a.id)) this.o.onpick([a.id], 'lift'); a.t = 'drag'; a.p = a.at; const all = new Set(ids.filter((i) => this.by.get(i)?.data.t !== 'arrow')), R = this.rects();
    for (const i of ids) if (this.by.get(i)?.data.t === 'frame') for (const j of M.within(this.rect(this.by.get(i)), R)) all.add(j);   // 拖框，裡面的跟著走
    a.start = [...all].map((i) => this.rect(this.by.get(i))); a.box = M.bounds(a.start); a.k0 = this.toWorld(a.at); const view = this.#seen(); a.others = R.filter((r) => !all.has(r.id) && M.touch(r, view)).slice(0, 120); this.el.classList.add('lifting'); for (const i of all) this.nodes.get(i)?.el.classList.add('up'); this.#auto(a);
  }
  #drag(a) {
    const w = this.toWorld(a.p); let dx = w.x - a.k0.x, dy = w.y - a.k0.y; if (!a.moved) return; const s = M.snapTo({ ...a.box, x: a.box.x + dx, y: a.box.y + dy }, a.others, 6 / this.cam.k); dx += s.dx; dy += s.dy;
    for (const r of a.start) { const o = { x: Math.round(r.x + dx), y: Math.round(r.y + dy) }; this.over.set(r.id, o); const n = this.nodes.get(r.id); if (n) this.#put(n.el, { ...r, ...o }, n.p); }
    paint(this.guide, s.lines.map((l, i) => svg('line', { key: i, x1: l.x ?? l.a, x2: l.x ?? l.b, y1: l.y ?? l.a, y2: l.y ?? l.b }))); this.#lines(); this.o.onhand?.(a.start.slice(0, 30).map((r) => { const o = this.over.get(r.id); return [r.id, o.x, o.y]; }));
  }
  #auto(a) { const step = () => { if (this.act !== a || a.t !== 'drag') return; const [x, y] = a.p, H = this.h - (this.o.shade?.() || 0), e = 44, f = (v, m) => (v < e ? (e - Math.max(0, v)) / e : v > m - e ? -(Math.min(m, v) - m + e) / e : 0), vx = a.moved ? f(x, this.w) : 0, vy = a.moved ? f(y, H) : 0; if (vx || vy) { this.#cam(this.cam.x + vx * 9, this.cam.y + vy * 9, this.cam.k); this.#drag(a); } requestAnimationFrame(step); }; requestAnimationFrame(step); }   // 拖到邊邊，畫面跟著走
  #pinch(first) { const [p, q] = [...this.touches.values()].map((t) => t.at), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], d = Math.max(24, Math.hypot(p[0] - q[0], p[1] - q[1])); if (first) { this.g = { mid, d, cam: { ...this.cam } }; return; } const g = this.g, k = Math.max(MINK, Math.min(MAXK, g.cam.k * (d / g.d))), r = k / g.cam.k; this.#cam(mid[0] - (g.mid[0] - g.cam.x) * r, mid[1] - (g.mid[1] - g.cam.y) * r, k); }
  #up = (e) => {
    const t = this.touches.get(e.pointerId); if (!t) return; this.touches.delete(e.pointerId); const a = this.act; if (!a) { if (!this.touches.size) this.#end(); return; }
    if (a.t === 'pinch') { if (this.touches.size === 1) { const [l] = this.touches.values(); this.act = { t: 'pan', at: l.at, cam: { ...this.cam }, trail: [[performance.now(), ...l.at]] }; } else if (!this.touches.size) this.#end(); return; }
    clearTimeout(a.timer); const lost = e.type === 'pointercancel';
    if (a.t === 'wait' && !lost) this.#tap(a); else if (a.t === 'pan') { const now = performance.now(), l = a.trail.filter((q) => now - q[0] < 90); if (l.length > 1 && !lost) { const [t0, x0, y0] = l[0], [t1, x1, y1] = l.at(-1), dt = Math.max(16, t1 - t0); this.#glide((x1 - x0) / dt, (y1 - y0) / dt); } }
    else if (a.t === 'drag') { this.#settle(a, lost); if (!a.moved && !lost && a.touch) this.o.onpick([a.id], 'hold', e); } else if (a.t === 'size') { const id = a.p.id; if (a.out && !lost) this.o.onsize(id, a.out, a.r); this.over.delete(id); this.size.delete(id); this.#draw(true); }
    this.#end();
  };
  #settle(a, back) { const out = []; for (const r of a.start) { const o = this.over.get(r.id); this.over.delete(r.id); this.nodes.get(r.id)?.el.classList.remove('up'); if (o && !back && (o.x !== r.x || o.y !== r.y)) out.push([r.id, { x: o.x, y: o.y }, { x: r.x, y: r.y }]); } this.el.classList.remove('lifting'); paint(this.guide); this.o.onhand?.(null); if (out.length) this.o.onmove(out); this.#draw(true); }
  #tap(a) { const now = performance.now(), twice = this.lastTap && this.lastTap.id === a.id && now - this.lastTap.t < 320; this.lastTap = { id: a.id, t: now };
    if (this.s.linking) { if (a.id && a.id !== this.s.linking) this.o.onlink(this.s.linking, a.id); else this.o.onpick([], 'tap'); return; } if (!a.id) { if (twice && !this.s.multi) { this.lastTap = null; this.o.onblank?.(this.toWorld(a.at)); } else if (!this.s.multi) this.o.onpick([], 'tap'); return; }
    if (this.s.multi || a.shift) { const s = new Set(this.s.sel); if (s.has(a.id)) s.delete(a.id); else s.add(a.id); this.o.onpick([...s], 'set'); return; } if (this.s.sel.has(a.id)) this.o.onopen(a.id); else this.o.onpick([a.id], 'tap'); }
  #cancel() { const a = this.act; if (!a) return; clearTimeout(a.timer); if (a.t === 'drag') this.#settle(a, true); if (a.t === 'size') { this.over.delete(a.p.id); this.#draw(true); } this.pick.hidden = true; this.act = null; }
  #end() { this.act = null; this.pick.hidden = true; this.el.classList.remove('panning'); if (!this.touches.size) this.keep.splice(0).forEach((f) => f()); }
  #key = (e) => { if (e.key === 'Escape' && this.act && this.act.t !== 'wait') { e.preventDefault(); e.stopPropagation(); this.#cancel(); this.touches.clear(); this.#end(); } };
  #wheel = (e) => { e.preventDefault(); cancelAnimationFrame(this.fly); const [x, y] = this.#at(e), u = e.deltaMode === 1 ? 18 : 1; if (e.ctrlKey || e.metaKey) this.#scaleAt(x, y, this.cam.k * Math.exp(-e.deltaY * u * (Math.abs(e.deltaY) < 40 ? .01 : .0022))); else this.#cam(this.cam.x - (e.shiftKey ? e.deltaY : e.deltaX) * u, this.cam.y - (e.shiftKey ? 0 : e.deltaY) * u, this.cam.k); };
}
