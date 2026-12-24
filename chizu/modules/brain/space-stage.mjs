// 立體地圖的舞台：鏡頭、手勢、亮哪些、什麼時候要重畫。
// 對外的方法和 graph/stage.mjs 同名，搜尋框、圖例、卡片才能兩邊共用。只有在動的時候才重畫，看不見就停。
import { buildScene, findNodes, fingerprint } from '../../graph/scene.mjs';
import { attachGestures, wheelFactor } from '../../graph/gesture.mjs';
import { readTheme, watchTheme } from '../../graph/theme.mjs';
import { makePaints } from '../../graph/paint.mjs';
import { forgetWidths } from '../../graph/text.mjs';
import { solidLayout } from './data.mjs';
import { layout3 } from './space-layout.mjs';
import { Dots, NEAR, Names } from './space-draw.mjs';

const HALF = Math.tan((19 * Math.PI) / 180), BIG = 0.42, STEEP = 1.45, TURN = 0.0062, DRIFT = 0.045, DRIFT_MS = 45000, SOON = 160;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => 1 - (1 - t) ** 3;
const kept = new Map();                                                        // 排好的位置先留著：平面、立體切來切去不用重算
const keep = (key, p) => { kept.delete(key); kept.set(key, p); if (kept.size > 8) kept.delete(kept.keys().next().value); return p; };

export class Space {
  constructor(T, root, gl, ink, on) {
    Object.assign(this, { root, gl, ink, on, pen: ink.getContext('2d'), options: {}, scene: buildScene([], []), names: new Names(), dots: new Dots(T, gl) });
    Object.assign(this, { yaw: 0.5, pitch: 0.3, dist: 400, at: [0, 0, 0], home: 400, auto: true, spin: [0, 0], flight: null, slide: null, grow: 1, w: 1, h: 1, inset: { top: 0, right: 0, bottom: 0, left: 0 }, blocks: [], select: -1, hover: -1, hits: [], marked: null, markIds: null, query: '', awake: 0, last: 0, visible: true, ready: false, moving: true, stats: { paint: 0, frame: 0, frames: 0, layout: 0 } });
    this.theme = readTheme(root); this.paints = makePaints(this.theme, this.scene); this.p = new Float32Array(0); this.alloc(0); this.drift = !this.theme.calm; this.born = performance.now();
    const sizes = new ResizeObserver(() => this.resize()), eyes = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.wake(); }), back = () => this.wake();
    sizes.observe(root); eyes.observe(root); document.addEventListener('visibilitychange', back); gl.addEventListener('webglcontextrestored', back);
    this.offs = [watchTheme((fonts) => { if (fonts) forgetWidths(); this.retheme(); }), attachGestures(ink, this.handlers()), () => sizes.disconnect(), () => eyes.disconnect(), () => document.removeEventListener('visibilitychange', back), () => gl.removeEventListener('webglcontextrestored', back)];
    this.resize();
  }
  destroy() { this.dead = true; cancelAnimationFrame(this.awake); clearTimeout(this.soon); clearTimeout(this.intent); for (const off of this.offs) off(); this.dots.free(); }
  alloc(n) { Object.assign(this, { sx: new Float32Array(n), sy: new Float32Array(n), sz: new Float32Array(n), sr: new Float32Array(n), big: new Float32Array(n), mood: new Float32Array(n), order: Uint32Array.from({ length: n }, (_, i) => i) }); this.tone = new Float32Array(this.scene.edges.length); this.names.size(n); }

  // ---------- 資料與位置 ----------
  set(nodes, edges, options) {
    // laid：現在這份位置是替哪一批節點排的。上一批還在排的時候又來一批，位置和節點的數目會對不上
    const old = this.scene, oldP = this.p, laid = this.laid, chosen = old.nodes[this.select]?.id, focus = this.options.focus, had = old.nodes.length > 0; this.options = options;
    const scene = this.scene = buildScene(nodes, edges, options, old), withGroups = options.cluster > 0, key = fingerprint(scene, withGroups), n = scene.nodes.length;
    const spots = laid?.nodes.length && oldP.length === laid.nodes.length * 3 ? Object.fromEntries(laid.nodes.map((o, i) => [o.id, [oldP[i * 3], oldP[i * 3 + 1], oldP[i * 3 + 2]]])) : null;
    this.alloc(n); this.big.set(scene.r.map((r) => r * BIG)); this.paints = makePaints(this.theme, scene); this.select = scene.at.get(chosen) ?? -1; this.hover = -1; if (chosen !== undefined && this.select < 0) this.on.select?.(null);
    if (focus !== options.focus) this.auto = true; if (key === this.key && oldP.length === n * 3) { this.dress(); return this.show(oldP); }
    this.key = key; this.slide = null; this.ready = this.ready && had; this.waiting = true; const p = new Float32Array(n * 3), fresh = []; scene.nodes.forEach((o, i) => { const s = spots?.[o.id]; if (s) p.set(s, i * 3); else fresh.push(i); });
    const got = kept.get(key), graph = { ids: scene.nodes.map((o) => String(o.id)), from: scene.edges.map((e) => e.a), to: scene.edges.map((e) => e.b), weight: scene.edges.map((e) => e.weight), group: withGroups ? [...scene.cluster.of] : [] }, begin = performance.now();
    const done = (to) => { if (this.dead || this.key !== key) return; this.waiting = false; this.stats.layout = performance.now() - begin; keep(key, to); this.dress(); const slide = fresh.length < n * 0.5 && !this.theme.calm; for (const i of fresh) for (let c = 0; c < 3; c++) p[i * 3 + c] = to[i * 3 + c]; if (slide) { this.show(p.slice()); this.slide = { from: p, to, t: 0 }; } else { if (!this.theme.calm) this.grow = 0; this.show(to); } };
    if (got) return done(got); if (n <= SOON) return done(layout3(graph, spots)); return void solidLayout(graph, spots).then(done, (e) => { console.warn(e); done(layout3(graph, spots)); });
  }
  dress() { this.dots.load(this.scene); this.dots.paint(this.scene, this.paints, this.theme); this.dots.put('big', (a) => a.set(this.big)); }
  show(p) { this.p = p; this.laid = this.scene; this.dots.move(this.scene, p); if (!this.ready) { this.ready = true; this.on.ready?.(); } if (this.auto) this.fit(null, 0); this.hold(this.markIds); if (this.query) this.hits = findNodes(this.scene, this.query, 400); this.aim(); }
  retheme() { this.theme = readTheme(this.root); this.paints = makePaints(this.theme, this.scene); if (this.theme.calm) this.drift = false; this.dots.paint(this.scene, this.paints, this.theme); this.on.dressed?.(); this.redraw(); }
  resize() {
    const w = this.root.clientWidth, h = this.root.clientHeight; if (!w || !h) return; const dpr = Math.min(2, devicePixelRatio || 1); if (w === this.w && h === this.h && dpr === this.dpr) return;
    Object.assign(this, { w, h, dpr }); this.dots.size(w, h, dpr); this.ink.width = Math.round(w * dpr); this.ink.height = Math.round(h * dpr); if (this.auto && this.ready) this.fit(null, 0); this.redraw(true);
  }

  // ---------- 鏡頭 ----------
  eye() {
    const { yaw, pitch, dist, at, w, h, inset } = this, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), out = [cp * sy, sp, cp * cy], far = this.wide || 1, front = Math.max(NEAR, dist - far * 0.92);
    return { cam: at.map((v, i) => v + out[i] * dist), ahead: out.map((v) => -v), right: [cy, 0, -sy], up: [-sp * sy, cp, -sp * cy], k: h / 2 / HALF, w, h, cx: (w + inset.left - inset.right) / 2, cy: (h + inset.top - inset.bottom) / 2, fog: [front, Math.max(front + far * 0.5, dist + far)] };
  }
  // 要多遠才放得下：照「轉到哪個角度都不會跑出去」算，自己轉動時才不會切到邊
  reach(list, at) {
    const k = this.h / 2 / HALF, tx = Math.max(60, this.w - this.inset.left - this.inset.right - 36) / 2 / k, ty = Math.max(60, this.h - this.inset.top - this.inset.bottom - 52) / 2 / k, all = [];
    for (const i of list) { const x = this.p[i * 3] - at[0], y = Math.abs(this.p[i * 3 + 1] - at[1]), z = this.p[i * 3 + 2] - at[2], flat = Math.hypot(x, z), r = this.big[i]; all.push(Math.max(flat * Math.hypot(1, 1 / tx) + r / tx, (y + flat * 0.3 + r) / ty + flat * 0.7)); }
    all.sort((a, b) => a - b); return clamp(all[all.length > 60 ? Math.floor(all.length * 0.98) : all.length - 1] || 200, 70, 9000);
  }
  middle(list) { const at = [0, 0, 0]; for (const i of list) for (let c = 0; c < 3; c++) at[c] += this.p[i * 3 + c] / list.length; return at; }
  fit(ids, ms = 620) {
    const list = ids?.map((id) => this.scene.at.get(id)).filter((i) => i !== undefined), some = list?.length ? list : this.scene.nodes.map((_, i) => i); this.auto = !list?.length; if (!some.length) return;
    const at = this.scene.focus != null && this.auto ? this.spot(this.scene.at.get(this.scene.focus)) : this.middle(some), dist = this.reach(some, at); if (this.auto) { this.home = dist; this.wide = Math.max(30, ...some.map((i) => Math.hypot(this.p[i * 3] - at[0], this.p[i * 3 + 1] - at[1], this.p[i * 3 + 2] - at[2]))); }
    this.fly({ at, dist }, ms);
  }
  spot(i) { return [this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]]; }
  fly(to, ms = 620) { this.spin = [0, 0]; if (this.theme.calm || !ms) { Object.assign(this, to); this.flight = null; } else this.flight = { from: { at: this.at, dist: this.dist, yaw: this.yaw, pitch: this.pitch }, to: { yaw: this.yaw, pitch: this.pitch, at: this.at, dist: this.dist, ...to }, t: 0, ms }; this.redraw(); }
  goTo(i) { if (i < 0 || !this.ready) return; this.still(); this.auto = false; const at = this.spot(i), near = [i, ...this.scene.links[i].map((l) => l.to).slice(0, 14)]; const close = Math.max(110, (this.big[i] * this.h) / 2 / HALF / 19); this.fly({ at, dist: Math.max(close, Math.min(this.reach(near, at), this.home * 0.72)) }, 760); }        // 再近點會變成一顆大球，名字反而看不到幾個
  zoomBy(k) { this.still(); this.auto = false; this.fly({ dist: this.limit(this.dist / k) }, 240); }
  limit(d) { return clamp(d, 30, this.home * 3); }
  turnBy(x, y) { this.still(); this.auto = false; this.fly({ yaw: this.yaw + x, pitch: clamp(this.pitch + y, -STEEP, STEEP) }, 220); }
  slideBy(dx, dy) { const e = this.eye(), k = this.dist / e.k; this.at = this.at.map((v, c) => v - e.right[c] * dx * k + e.up[c] * dy * k); }
  // 往手指或滑鼠指的地方靠近，不是永遠往正中間
  zoomAt(p, k) { const e = this.eye(), next = this.limit(this.dist / k), s = (this.dist - next) / e.k, dx = p.x - e.cx, dy = p.y - e.cy; this.at = this.at.map((v, c) => v + e.right[c] * dx * s - e.up[c] * dy * s); this.dist = next; }
  still() { this.drift = false; this.spin = [0, 0]; this.flight = null; }       // 一碰就不再自己轉

  // ---------- 手勢 ----------
  handlers() {
    return {
      down: (p) => { this.still(); this.sliding = p.shift; this.root.dataset.by = 'pointer'; this.root.focus({ preventScroll: true }); },
      pan: (dx, dy) => { this.auto = false; if (this.sliding) this.slideBy(dx, dy); else { this.yaw -= dx * TURN; this.pitch = clamp(this.pitch + dy * TURN, -STEEP, STEEP); } this.redraw(); },
      panEnd: (vx, vy) => { if (!this.theme.calm && !this.sliding) this.spin = [-vx * TURN * 1000, vy * TURN * 1000]; this.redraw(); },
      pinch: (p, k, dx, dy) => { this.auto = false; this.zoomAt(p, k); this.slideBy(dx, dy); this.redraw(); },
      wheel: (p, { dx, dy, zoom }) => { this.still(); this.auto = false; this.zoomAt(p, wheelFactor(dy || dx, zoom)); this.redraw(); },
      tap: (p, n) => this.tap(p, n), context: (p) => { const i = this.hit(p); if (i >= 0) this.setSelect(i); },
      hover: (p) => this.setHover(p ? this.hit(p) : -1)
    };
  }
  // 疊在一起時點到前面那個；點名字也算點到
  hit(p) {
    if (this.waiting) return -1; const slack = p.touch ? 18 : 5; let best = -1, score = slack;
    for (let k = this.order.length - 1; k >= 0; k--) { const i = this.order[k]; if (this.sz[i] < NEAR) continue; const d = Math.hypot(this.sx[i] - p.x, this.sy[i] - p.y) - Math.max(1.5, this.sr[i]); if (d <= 0) return i; if (d < score) { score = d; best = i; } }
    if (best >= 0) return best; return this.names.spots.find((l) => p.x >= l.x && p.x <= l.x + l.w && p.y >= l.y && p.y <= l.y + l.h)?.i ?? -1;
  }
  tap(p, n) { const i = this.hit(p), again = i >= 0 && i === this.select; if (i < 0) { this.setSelect(-1); return; } this.setSelect(i); if ((n === 2 && !p.touch) || (p.touch && again)) this.on.open?.(this.scene.nodes[i]); }

  // ---------- 亮哪些：指著的 → 圖例或外面指定的一群 → 搜尋結果 → 選到的 ----------
  aim() {
    const { scene } = this, one = this.hover >= 0 ? this.hover : this.marked || this.hits.length ? -1 : this.select; let set = null, edge = null;
    if (one >= 0) { set = new Set([one, ...scene.links[one].map((l) => l.to)]); edge = (e) => (e.a === one || e.b === one ? 1 : -1); } else if (this.marked) { set = this.marked; edge = (e) => (set.has(e.a) && set.has(e.b) ? 0.2 : -1); } else if (this.hits.length) { set = new Set(this.hits); edge = () => -1; }
    this.lit = set && set.size < 90 ? set : null; this.moodGoal = Float32Array.from(this.mood, (_, i) => (set ? (set.has(i) ? 1 : -1) : 0)); this.toneGoal = Float32Array.from(scene.edges, (e) => (set ? edge(e) : 0)); this.redraw(true);
  }
  setHover(i) { clearTimeout(this.intent); if (i === this.hover) return; const apply = () => { this.hover = i; this.aim(); }; this.ink.style.cursor = i >= 0 ? 'pointer' : ''; if (this.hover < 0 && i >= 0) this.intent = setTimeout(apply, 60); else apply(); }
  setSelect(i) { if (i === this.select) return; this.select = i; this.still(); this.aim(); this.on.select?.(i >= 0 ? this.scene.nodes[i] : null); }
  hold(ids) { this.markIds = ids; this.marked = ids ? new Set(ids.map((id) => this.scene.at.get(id)).filter((i) => i !== undefined)) : null; }
  mark(ids) { this.hold(ids?.length ? ids : null); this.aim(); }
  /** 找到的亮起來，打字停下來就飛到最像的那一顆 */
  search(query) {
    if (query !== this.query) { clearTimeout(this.soon); this.hover = -1; if (query) this.soon = setTimeout(() => { if (this.hits.length && this.query === query) this.goTo(this.hits[0]); }, 380); }
    this.query = query; this.hits = findNodes(this.scene, query, 400); return this.hits;
  }
  /** Tab：照重要的先後一個一個走。走到頭回傳 false，焦點就離開這張圖 */
  walk(step) { const { order } = this.scene, was = order.indexOf(this.select), next = was < 0 ? (step > 0 ? 0 : -1) : was + step; if (next < 0 || next >= order.length) return false; this.setSelect(order[next]); this.goTo(order[next]); return true; }

  // ---------- 一格一格畫 ----------
  wake() { if (this.awake || this.dead || !this.visible || document.hidden) return; this.awake = requestAnimationFrame((t) => this.tick(t)); }
  redraw() { this.dirty = true; this.wake(); }
  tick(now) {
    this.awake = 0; if (this.dead || !this.visible || document.hidden || !this.ready || this.waiting) { this.last = 0; return; }        // 位置還在算的時候，畫面停在上一張
    const gap = this.last ? now - this.last : 16, dt = Math.min(0.05, gap / 1000); this.last = now; const begin = performance.now(); let busy = this.fade(dt); busy = this.step(dt) || busy; busy = this.frame(dt) || busy;
    const s = this.stats, k = s.frames++ ? 0.1 : 1; s.paint += (performance.now() - begin - s.paint) * k; if (gap < 400) s.frame += (gap - s.frame) * k;
    this.dirty = false; this.moving = busy; if (busy) this.wake(); else this.last = 0;
  }
  step(dt) {
    let busy = false, [vx, vy] = this.spin;
    if (this.drift) { if (performance.now() - this.born > DRIFT_MS) this.drift = false; this.yaw += DRIFT * dt; busy = true; }
    if (Math.abs(vx) + Math.abs(vy) > 0.02) { this.yaw += vx * dt; this.pitch = clamp(this.pitch + vy * dt, -STEEP, STEEP); const slow = Math.exp(-dt * 4.2); this.spin = [vx * slow, vy * slow]; busy = true; }
    const f = this.flight; if (f) { f.t = Math.min(1, f.t + (dt * 1000) / f.ms); const k = ease(f.t), mid = (a, b) => a + (b - a) * k; this.at = f.from.at.map((v, c) => mid(v, f.to.at[c])); for (const q of ['dist', 'yaw', 'pitch']) this[q] = mid(f.from[q], f.to[q]); if (f.t >= 1) this.flight = null; busy = true; }
    const s = this.slide; if (s) { s.t = Math.min(1, s.t + dt / 0.6); const k = ease(s.t); for (let i = 0; i < this.p.length; i++) this.p[i] = s.from[i] + (s.to[i] - s.from[i]) * k; this.dots.move(this.scene, this.p); if (s.t >= 1) this.slide = null; busy = true; }
    if (this.grow < 1) { this.grow = Math.min(1, this.grow + dt / 0.45); busy = true; } return busy;
  }
  // 亮暗慢慢換，不要整張閃一下
  fade(dt) {
    const k = this.theme.calm ? 1 : 1 - Math.exp(-dt * 12); let moved = false, busy = false;
    for (const [now, goal] of [[this.mood, this.moodGoal], [this.tone, this.toneGoal]]) if (goal) for (let i = 0; i < now.length; i++) { const d = goal[i] - now[i]; if (!d) continue; moved = true; if (Math.abs(d) < 0.02) now[i] = goal[i]; else { now[i] += d * k; busy = true; } }
    if (moved || this.dirty) this.dots.moods(this.mood, this.tone); return busy;
  }
  project(e) {
    const { p, sx, sy, sz, sr, big } = this, [cx, cy, cz] = e.cam, [rx, , rz] = e.right, [ux, uy, uz] = e.up, [fx, fy, fz] = e.ahead;
    for (let i = 0, a = 0; i < sx.length; i++, a += 3) { const x = p[a] - cx, y = p[a + 1] - cy, z = p[a + 2] - cz, d = x * fx + y * fy + z * fz, s = d > NEAR ? e.k / d : 0; sz[i] = d; sx[i] = s ? e.cx + (x * rx + z * rz) * s : -9999; sy[i] = s ? e.cy - (x * ux + y * uy + z * uz) * s : -9999; sr[i] = clamp(big[i] * s, 1.4, 96) * this.grow; }
    this.order.sort((a, b) => sz[b] - sz[a]);
  }
  frame(dt) {
    const e = this.eye(); this.project(e); this.dots.draw(e, this.order, this.grow); const { pen, dpr } = this; pen.setTransform(dpr, 0, 0, dpr, 0, 0); pen.clearRect(0, 0, this.w, this.h);
    if (this.select >= 0 && this.sz[this.select] > NEAR) { const i = this.select; pen.strokeStyle = `rgb(${this.theme.accentLine.slice(0, 3).map((v) => Math.round(v * 255)).join(',')})`; pen.lineWidth = 2; pen.beginPath(); pen.arc(this.sx[i], this.sy[i], this.sr[i] + 4, 0, 7); pen.stroke(); }
    if (this.options.labels === false || this.grow < 0.6) return false; return this.names.draw(pen, { scene: this.scene, theme: this.theme, eye: e, sx: this.sx, sy: this.sy, sz: this.sz, sr: this.sr, select: this.select, hover: this.hover, lit: this.lit, blocks: this.blocks, dt });
  }
}
