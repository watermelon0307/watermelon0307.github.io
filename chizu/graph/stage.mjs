// 圖譜的舞台：把資料、模擬、鏡頭、手勢、時間播放接在一起，只在有東西在動的時候才重畫。view.mjs 的元件包著它。
import { buildScene, fingerprint, findNodes } from './scene.mjs';
import { createRunner } from './force-run.mjs';
import { layoutTree, layered, circle, concentric, grid, toTree } from './layout.mjs';
import { centrality, shortestPath } from './network.mjs';
import { Camera, clamp, lerp, easeOut } from './camera.mjs';
import { attachGestures, wheelFactor } from './gesture.mjs';
import { readTheme, watchTheme } from './theme.mjs';
import { Painter, makePaints, pointOn, textScaleAt } from './paint.mjs';
import { nameOf } from './labels.mjs';
import { Clock } from './clock.mjs';
import { css } from './color.mjs';
import { SvgPen, toPng, loadIcons } from './pen.mjs';
import { forgetWidths } from './text.mjs';

const FLOW = { tree: 'h', layered: 'v' }, MOVE = 620;
const ease = (v, goal, k) => (Math.abs(goal - v) < 0.02 ? goal : v + (goal - v) * k);

export class Stage {
  constructor(root, canvas, on) {
    Object.assign(this, { root, canvas, on, pen: canvas.getContext('2d'), options: {}, scene: buildScene([], []), camera: new Camera({ min: 0.03, max: 4 }), clock: new Clock(), painter: new Painter() });
    Object.assign(this, { auto: true, ready: false, awake: 0, visible: true, last: 0, hover: -1, select: -1, marked: null, markIds: null, path: null, hits: [], blocks: [], pinned: new Set(), layoutKey: '', shift: null, grabbed: null, waiting: false, hush: 0, stats: { paint: 0, frame: 0 } });
    this.alloc(0);
    this.theme = readTheme(root); this.paints = makePaints(this.theme, this.scene); this.camera.limits = () => this.bounds();
    this.runner = createRunner({ onFrame: (f) => this.receive(f) });
    this.offs = [watchTheme((fonts) => this.retheme(fonts)), attachGestures(canvas, this.handlers(), { embed: () => !!this.options.embed })];
    const sizes = new ResizeObserver(() => this.resize()), eyes = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.wake(); });
    sizes.observe(root); eyes.observe(root);
    this.offs.push(() => sizes.disconnect(), () => eyes.disconnect());
    loadIcons()?.then(() => this.redraw());
    this.resize();
  }
  destroy() { cancelAnimationFrame(this.awake); clearTimeout(this.intent); clearTimeout(this.saving); clearTimeout(this.sharpen); this.dead = true; this.runner.destroy(); for (const off of this.offs) off(); }
  alloc(n) { Object.assign(this, { x: new Float32Array(n), y: new Float32Array(n), tx: new Float32Array(n), ty: new Float32Array(n), mood: new Float32Array(n) }); this.tone = new Float32Array(0); }

  get floating() { return !this.options.layout || this.options.layout === 'force'; }

  // ---------- 資料 ----------
  set(nodes, edges, options) {
    const old = this.scene, before = this.options, oldIds = old.nodes.map((n) => n.id), was = { x: this.x, y: this.y, mood: this.mood };
    this.options = options;
    const scene = this.scene = buildScene(nodes, edges, options, old), from = (i) => old.at.get(scene.nodes[i].id) ?? -1, keep = (id) => (id === undefined ? -1 : scene.at.get(id) ?? -1);
    const selected = oldIds[this.select], hovered = oldIds[this.hover], path = this.path?.map((i) => keep(oldIds[i]));
    this.alloc(scene.nodes.length); this.tone = new Float32Array(scene.edges.length);
    // 還不知道位置的先記成 NaN（不畫），等排版算好才長出來，不會全部疊在原點
    for (let i = 0; i < scene.nodes.length; i++) { const j = from(i), has = j >= 0; this.x[i] = this.tx[i] = has ? was.x[j] : NaN; this.y[i] = this.ty[i] = has ? was.y[j] : NaN; this.mood[i] = has ? was.mood[j] : 0; }
    this.fresh = scene.nodes.map((n, i) => from(i) < 0);
    if (!this.fresh.includes(false)) { this.ready = false; this.auto = true; }
    this.painter.labeler.carry(oldIds, scene.at); this.clock.load(scene.times, scene.time, from); if (!this.theme.calm) this.clock.sprout(this.fresh);
    this.paints = makePaints(this.theme, scene); this.select = keep(selected); this.hover = keep(hovered); this.path = path && !path.includes(-1) ? path : null;
    if (selected !== undefined && this.select < 0) this.on.select?.(null, -1);
    this.search(this.query || ''); this.hold(this.markIds);
    if (before.focus !== options.focus && options.focus != null) this.auto = true;
    this.heavy = false; this.arrange(before); this.aim(); this.redraw();
  }
  // 決定位置：自由排法交給力模擬，其他排法一次算好
  arrange(before) {
    const { scene, options } = this, kind = options.layout || 'force', withGroups = options.cluster > 0, key = `${kind}|${fingerprint(scene, withGroups)}`, turned = before.layout !== options.layout;
    const force = { spacing: options.spacing || 1, cluster: options.cluster || 0, aspect: clamp(this.camera.w / this.camera.h, 0.5, 1.9), seed: options.seed || 1 };
    if (kind !== 'force') { if (key !== this.layoutKey || before.spacing !== options.spacing) this.arrangeStatic(kind, force.spacing); this.layoutKey = key; return; }
    if (key !== this.layoutKey) {
      // 第一次打開用上次存的位置；從別的排法切回來就回到原本的自由排法
      const known = this.free || this.saved(options.positions), nodes = scene.nodes.map((n, i) => ({ id: n.id, r: scene.r[i], group: withGroups && scene.cluster.of[i] >= 0 ? scene.cluster.of[i] : null, pinned: n.pinned ?? (this.pinned.has(n.id) || undefined) }));
      const kept = this.fresh.filter((f) => !f).length;
      if ((turned && this.layoutKey) || (kept && kept < scene.nodes.length * 0.6)) this.jump = true;      // 大部分是新的會整張重排，舊的要滑過去，不是跳過去
      for (const n of nodes) if (n.pinned || known?.[n.id]?.pinned) this.pinned.add(n.id);
      if (known) this.restore(known);
      this.runner.load(nodes, scene.edges.map((e) => ({ from: scene.nodes[e.a].id, to: scene.nodes[e.b].id, weight: e.weight })), { positions: known, options: force });
      this.waiting = true;
      if (!scene.nodes.length) this.ready = true;
    } else if (before.spacing !== options.spacing || before.cluster !== options.cluster) this.runner.setOptions({ spacing: force.spacing, cluster: force.cluster });
    this.layoutKey = key;
  }
  // 上次存的位置只給「現在畫面上沒有的」節點用，不然每次更新資料都會把拖過的節點拉回去
  saved(positions) { if (!positions) return null; const here = new Set(this.runner.ids), out = {}; for (const n of this.scene.nodes) if (!here.has(n.id) && positions[n.id]) out[n.id] = positions[n.id]; return out; }
  restore(known) { this.scene.nodes.forEach((n, i) => { const p = known[n.id]; if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) { this.tx[i] = p.x; this.ty[i] = p.y; } }); }
  arrangeStatic(kind, spacing) {
    const { scene } = this, n = scene.nodes.length, list = scene.nodes.map((v, i) => ({ id: v.id, w: scene.r[i] * 2, h: scene.r[i] * 2, i })), edges = scene.edges.map((e) => ({ from: scene.nodes[e.a].id, to: scene.nodes[e.b].id }));
    const root = scene.focus ?? (this.select >= 0 ? scene.nodes[this.select].id : undefined), wide = (v) => ({ ...v, w: v.w + 74 * spacing, h: v.h + 26 * spacing });
    let out = [];
    if (n) {
      if (kind === 'tree' || kind === 'radial') { const t = toTree(list, edges, root ?? this.hubId()); out = layoutTree(t, { structure: kind === 'tree' ? 'right' : 'radial', gapX: 90 * spacing, gapY: 16 * spacing }).nodes; }
      else if (kind === 'layered') out = layered(list.map(wide), edges, { dir: 'TB', gapLayer: 64 * spacing, gapNode: 10 }).nodes;
      else if (kind === 'circle') out = circle(this.byGroup(list).map((v) => ({ ...v, w: v.w + 8 * spacing, h: v.h + 8 * spacing })), { gap: 10 * spacing }).nodes;
      else if (kind === 'concentric') { const c = centrality(list, edges, { by: 'degree' }), top = Math.max(...c.values(), 1); out = concentric(list.map((v) => ({ ...v, w: v.w + 14 * spacing, h: v.h + 14 * spacing })), { level: (v) => Math.ceil(Math.sqrt(c.get(v.id) / top) * 5), gap: 12 * spacing }).nodes; }
      else out = grid(this.byGroup(list).map(wide), { aspect: clamp(this.camera.w / this.camera.h, 0.6, 2.2), gapX: 8, gapY: 10 }).nodes;
    }
    if (this.ready) this.slideFrom();
    this.keepFree();
    for (const p of out) { const i = scene.at.get(p.id); if (i !== undefined) { this.tx[i] = p.cx; this.ty[i] = p.cy; } }
    this.waiting = false; this.auto = true; this.placed(true);
  }
  byGroup(list) { const { slot, cluster, deg } = this.scene; return [...list].sort((a, b) => slot[a.i] - slot[b.i] || cluster.of[a.i] - cluster.of[b.i] || deg[b.i] - deg[a.i]); }
  hubId() { return this.scene.nodes[this.scene.order[0]]?.id; }
  keepFree() { if (this.runner.ids.length && this.runner.ready && !this.free) this.free = this.withPins(this.runner.positions()); }
  withPins(all) { for (const id of this.pinned) if (all[id]) all[id].pinned = true; return all; }

  // 換排法時從現在的位置滑過去，看得出誰跑去哪裡
  slideFrom() { this.shift = this.theme.calm ? null : { x: this.x.slice(), y: this.y.slice(), t: 0 }; }
  receive({ xy, settled }) {
    if (this.dead || xy.length !== this.tx.length * 2 || !this.floating) return;
    if (this.jump) { this.jump = false; this.slideFrom(); }
    for (let i = 0; i < this.tx.length; i++) { this.tx[i] = xy[i * 2]; this.ty[i] = xy[i * 2 + 1]; }
    // 背景算好的結果會晚一兩格，正在拖的那一個以手指的位置為準
    if (this.grabbed) { const { i, x, y } = this.grabbed; this.tx[i] = x; this.ty[i] = y; }
    this.free = null; this.waiting = false; this.placed(settled); this.redraw();
  }
  placed(settled) {
    this.stale = true;
    if (!this.ready) { this.ready = true; this.follow(Infinity); this.on.ready?.(); }
    if (!settled) return;
    clearTimeout(this.saving);
    if (this.on.layout) this.saving = setTimeout(() => this.on.layout(this.positions()), 300);
  }
  positions() { const out = {}; this.scene.nodes.forEach((n, i) => { out[n.id] = { x: Math.round(this.tx[i] * 10) / 10, y: Math.round(this.ty[i] * 10) / 10, ...(this.pinned.has(n.id) ? { pinned: true } : null) }; }); return out; }

  // ---------- 畫面尺寸與主題 ----------
  resize() {
    const w = this.root.clientWidth, h = this.root.clientHeight, k = Math.min(3, window.devicePixelRatio || 1);
    if (!w || !h) return;
    const cw = Math.round(w * k), ch = Math.round(h * k);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    this.k = this.fine = k; this.camera.size(w, h); this.changed = true; this.on.resized?.();
    if (this.auto && this.ready) this.follow(Infinity);
    // 尺寸一變畫布就被清空：同一格立刻補畫，拉視窗時才不會閃
    if (this.awake) cancelAnimationFrame(this.awake);
    this.awake = 0; this.tick(performance.now());
  }
  retheme(fonts) {
    if (fonts) { forgetWidths(); this.painter.labeler.forget(); }
    const next = readTheme(this.root);
    if (!fonts && next.key === this.theme.key) return;
    this.theme = next; this.paints = makePaints(next, this.scene); this.painter.labeler.forget(); this.on.theme?.(next); this.redraw();
  }

  // ---------- 每一格 ----------
  wake() { if (this.awake || this.dead) return; this.awakeNext = true; this.awake = requestAnimationFrame((t) => this.tick(t)); }
  redraw() { this.changed = true; this.wake(); }
  tick(now) {
    this.awake = 0;
    if (this.dead || !this.visible || !this.k) return;
    const dt = clamp(now - this.last, 1, 50), t0 = performance.now(); this.last = now;
    if (Math.min(3, window.devicePixelRatio || 1) !== this.fine) { this.resize(); return; }              // 搬到另一個螢幕、瀏覽器縮放
    this.runner.pump(dt);
    const flying = this.camera.step(now), playing = !this.waiting && (this.clock.on || this.clock.born) ? this.runClock(dt) : false;
    if (this.shift && (this.shift.t += dt / MOVE) >= 1) { this.shift = null; this.stale = true; }
    this.place(); const fading = this.lighten(dt), following = this.stale && this.auto && this.follow(dt); this.stale = following;
    const moving = playing || fading || following || !!this.shift || !this.runner.settled || !!this.grabbed;
    this.watchLoad(dt);
    if (this.changed || moving || !this.glance()) this.render(dt, moving);
    this.stats.paint = performance.now() - t0; this.stats.frame++;
    if (flying || moving || this.labels || this.rough) this.wake();
    this.on.frame?.();
  }
  // ---------- 畫不動的時候 ----------
  // 幾千個節點在小機器上，一格可能要畫好幾十毫秒。真的慢下來才啟用：動的時候畫粗一點，停下來再畫細的；只移動鏡頭就先搬上一張圖
  watchLoad(dt) {
    this.pace = this.busy ? this.pace * 0.75 + dt * 0.25 : 16; this.busy = !!this.awakeNext; this.awakeNext = false;
    if (this.scene.nodes.length + this.scene.edges.length > 1800 && this.pace > 27) this.heavy = true;
  }
  render(dt, moving) {
    const rough = !!this.heavy && moving, k = rough ? Math.min(this.fine, 1.25) : this.fine, cw = Math.round(this.camera.w * k), ch = Math.round(this.camera.h * k);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    this.k = k; this.rough = rough; this.changed = false; this.photo = null;
    this.labels = this.draw(dt); this.shot = { x: this.camera.x, y: this.camera.y, z: this.camera.z };
  }
  // 只有鏡頭在動：把上一張完整的圖挪一挪。露出太多空白或停下來了就重畫
  glance() {
    const c = this.camera, s = this.shot; if (!this.heavy || !s || this.rough) return false;
    const grow = c.z / s.z, left = c.w / 2 + (s.x - c.x) * c.z - (c.w / 2) * grow, top = c.h / 2 + (s.y - c.y) * c.z - (c.h / 2) * grow, miss = Math.max(0, left, c.w - left - c.w * grow) / c.w + Math.max(0, top, c.h - top - c.h * grow) / c.h;
    if (grow > 1.7 || grow < 0.6 || miss > 0.22) return false;
    if (!this.photo) { const p = this.album ||= document.createElement('canvas'); p.width = this.canvas.width; p.height = this.canvas.height; p.getContext('2d').drawImage(this.canvas, 0, 0); this.photo = p; }
    const { pen, k } = this; pen.setTransform(k, 0, 0, k, 0, 0); pen.globalAlpha = 1; pen.clearRect(0, 0, c.w, c.h); pen.drawImage(this.photo, left, top, c.w * grow, c.h * grow);
    this.painter.project({ scene: this.scene, x: this.x, y: this.y, born: this.clock.born, cam: c, seen: this.painter.seen });          // 點得到、抓得準靠的是節點現在的位置，搬圖的時候也要更新
    clearTimeout(this.sharpen); this.sharpen = setTimeout(() => { this.changed = true; this.wake(); }, 120);
    return true;
  }
  place() {
    const { x, y, tx, ty, shift: s, clock: { born }, scene: { parent } } = this, k = s ? easeOut(Math.min(1, s.t)) : 1;
    for (let i = 0; i < x.length; i++) { const from = s && s.x[i] === s.x[i]; x[i] = from ? lerp(s.x[i], tx[i], k) : tx[i]; y[i] = from ? lerp(s.y[i], ty[i], k) : ty[i]; }
    // 剛出生的從鄰居身邊滑到自己的位置
    if (born && parent) for (let i = 0; i < x.length; i++) if (born[i] < 1 && parent[i] >= 0) { const q = easeOut(born[i]), j = parent[i]; x[i] = lerp(tx[j], x[i], q); y[i] = lerp(ty[j], y[i], q); }
  }
  runClock(dt) { const was = this.clock.t, moving = this.clock.step(dt, this.theme.calm); if (this.clock.t !== was || !this.clock.playing) this.on.time?.(this.clock); return moving; }
  // 亮暗慢慢變：goal 是目標，mood 是現在
  lighten(dt) {
    const k = this.theme.calm ? 1 : 1 - Math.exp(-dt / 80); let moving = false;
    const go = (now, goal) => { for (let i = 0; i < now.length; i++) { const g = goal ? goal[i] : 0; if (now[i] !== g) { now[i] = ease(now[i], g, k); if (now[i] !== g) moving = true; } } };
    go(this.mood, this.moodGoal); go(this.tone, this.toneGoal);
    const quiet = this.moodGoal ? 1 : 0; if (this.hush !== quiet) { this.hush = ease(this.hush, quiet, k); moving = true; }
    return moving;
  }
  draw(dt) {
    const { pen, k, camera: cam } = this;
    pen.setTransform(k, 0, 0, k, 0, 0); pen.globalAlpha = 1; pen.clearRect(0, 0, cam.w, cam.h);
    return this.ready ? this.painter.paint(pen, this.frame(cam, dt)) : false;
  }
  frame(cam, dt) {
    const { scene } = this, special = [], add = (i) => { if (i >= 0 && !special.includes(i)) special.push(i); };
    add(this.hover); add(this.select); if (this.path) for (const i of this.path) add(i);
    if (scene.focus != null) add(scene.at.get(scene.focus) ?? -1);
    const big = new Set([this.hover, this.select].filter((i) => i >= 0)), pinned = [...this.pinned].map((id) => scene.at.get(id)).filter((i) => i !== undefined);
    return { scene, cam, dt, special, big, pinned, paints: this.paints, theme: this.theme, x: this.x, y: this.y, born: this.clock.born, mood: this.mood, tone: this.tone, near: this.near || [], hover: this.hover, select: this.select, hits: this.hits, options: this.options, blocks: this.blocks, hush: this.hush, flow: FLOW[this.options.layout] || '', still: false };
  }

  // ---------- 鏡頭 ----------
  bounds(ids) {
    const { scene: { r }, tx, ty } = this; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const eat = (i) => { if (tx[i] !== tx[i]) return; x0 = Math.min(x0, tx[i] - r[i]); y0 = Math.min(y0, ty[i] - r[i]); x1 = Math.max(x1, tx[i] + r[i]); y1 = Math.max(y1, ty[i] + r[i]); };
    if (ids) for (const i of ids) eat(i); else for (let i = 0; i < tx.length; i++) eat(i);
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  fitView(ids) {
    const b = this.bounds(ids); if (!b) return null;
    const few = (ids || this.scene.nodes).length <= 4, go = (box) => this.camera.fit({ ...box, h: box.h + 12 }, { pad: 44, max: few ? 1.5 : 1.25 }), view = go(b), wide = this.withNames(b, ids, view.z);
    return wide === b ? view : go(wide);
  }
  // 名稱比節點寬：最靠左右兩邊的幾個要連字一起算，不然會被畫面切掉
  withNames(b, ids, z) {
    if (this.options.labels === false) return b;
    const pad = Math.min(44, this.camera.w * 0.16) - 8, f = { scene: this.scene, theme: this.theme, textScale: textScaleAt(this.theme, z) }; let left = 0, right = 0;
    const eat = (i) => {
      const l = (this.tx[i] - b.x) * z, r = (b.x + b.w - this.tx[i]) * z; if (!(l < 90 || r < 90)) return;
      const half = nameOf(f, i).w / 2 - pad; left = Math.max(left, half - l); right = Math.max(right, half - r);
    };
    if (ids) for (const i of ids) eat(i); else for (let i = 0; i < this.tx.length; i++) eat(i);
    return left || right ? { ...b, x: b.x - left / z, w: b.w + (left + right) / z } : b;
  }
  // 還沒有人動過鏡頭時，畫面自動跟著整張圖
  follow(dt) {
    const v = this.fitView(), c = this.camera; if (!v) return false;
    if (dt === Infinity || this.theme.calm) { c.stop(); c.set(v); return false; }
    const k = 1 - Math.exp(-dt / 140), far = Math.abs(v.x - c.x) + Math.abs(v.y - c.y) > 0.4 / c.z || Math.abs(v.z / c.z - 1) > 0.002;
    if (!c.moving) c.set({ x: lerp(c.x, v.x, k), y: lerp(c.y, v.y, k), z: lerp(c.z, v.z, k) });
    return far;
  }
  fly(view, ms = 460) { if (!view) return; this.camera.fly(view, performance.now(), this.theme.calm ? 0 : ms); this.wake(); }
  fit(ids) { const list = ids?.map((id) => this.scene.at.get(id)).filter((i) => i !== undefined); this.auto = !list; this.fly(this.fitView(list?.length ? list : null)); }
  zoomBy(k) { const { camera: c } = this; this.auto = false; const p = c.toWorld(c.w / 2, c.h / 2); this.fly({ x: p.x, y: p.y, z: c.z * k }, 220); }
  // 平滑移到某個節點；太遠看不清楚就順便拉近
  goTo(i, zoom) { const c = this.camera, z = zoom || clamp(c.z, clamp(13 / this.scene.r[i], 0.7, 1.4), 2.2); this.auto = false; this.fly(c.center(this.tx[i], this.ty[i], z), 560); }
  // 卡片、面板打開時蓋到選到的節點：讓開
  dodge(rect) { const i = this.select; if (i < 0 || this.tx[i] !== this.tx[i]) return; const r = this.scene.r[i] + 8, v = this.camera.dodge({ x: this.tx[i] - r, y: this.ty[i] - r, w: r * 2, h: r * 2 + 16 }, rect, 26); if (v) { this.auto = false; this.fly(v, 320); } }
  reveal(i) { const r = this.scene.r[i] + 14, v = this.camera.reveal({ x: this.tx[i] - r, y: this.ty[i] - r, w: r * 2, h: r * 2 + 16 }); if (v) { this.auto = false; this.fly(v, 320); } }

  // ---------- 亮哪些 ----------
  // 優先順序：指著的 → 路徑 → 圖例或外面指定的一群 → 搜尋結果 → 選到的
  aim() {
    const { scene } = this, one = this.hover >= 0 ? this.hover : this.path || this.marked || this.hits.length ? -1 : this.select;
    this.near = []; this.moodGoal = this.toneGoal = null;
    if (one >= 0) { const lit = new Set([one, ...scene.links[one].map((l) => l.to)]); this.near = [...lit]; this.light(lit, (e) => e.a === one || e.b === one); }
    else if (this.path) { const at = new Set(this.path), step = new Set(this.path.slice(1).map((b, k) => `${Math.min(this.path[k], b)}-${Math.max(this.path[k], b)}`)); this.near = this.path; this.light(at, (e) => step.has(`${Math.min(e.a, e.b)}-${Math.max(e.a, e.b)}`)); }
    else if (this.marked) this.light(this.marked, (e) => this.marked.has(e.a) && this.marked.has(e.b), 0.35);
    else if (this.hits.length) { this.near = this.hits.slice(0, 60); this.light(new Set(this.hits), () => false); }
    this.redraw();
  }
  light(set, edge, strength = 1) { this.moodGoal = Float32Array.from(this.mood, (_, i) => (set.has(i) ? 1 : -1)); this.toneGoal = Float32Array.from(this.scene.edges, (e) => (edge(e) ? strength : -1)); }

  setHover(i) {
    clearTimeout(this.intent); if (i === this.hover) return;                    // 先取消還沒發生的：滑鼠飛快掠過節點就離開，不能事後才亮起來
    const apply = () => { this.hover = i; this.aim(); this.on.hover?.(i); };
    this.canvas.style.cursor = i >= 0 ? 'pointer' : '';
    // 滑鼠只是經過時不要整張閃一下；已經在看某個節點就立刻換
    if (this.hover < 0 && i >= 0) this.intent = setTimeout(apply, 60); else apply();
  }
  setSelect(i, { quiet = false } = {}) { if (i !== this.select) { this.select = i; if (i >= 0) this.path = null; this.aim(); if (!quiet) this.on.select?.(i >= 0 ? this.scene.nodes[i] : null, i); } }
  hold(ids) { this.markIds = ids; this.marked = ids ? new Set(ids.map((id) => this.scene.at.get(id)).filter((i) => i !== undefined)) : null; }
  mark(ids) { this.hold(ids?.length ? ids : null); this.aim(); }
  search(query) {
    if (query && query !== this.query) { clearTimeout(this.intent); this.hover = -1; }          // 滑鼠剛好停在節點上時，也要看得到搜尋結果
    this.query = query; this.hits = findNodes(this.scene, query, 400);
    return this.hits;
  }
  showPath(a, b) {
    const found = shortestPath(this.scene.nodes, this.scene.edges.map((e) => ({ from: this.scene.nodes[e.a].id, to: this.scene.nodes[e.b].id })), a, b); if (!found) return null;
    this.path = found.ids.map((id) => this.scene.at.get(id)); this.select = -1; this.aim(); this.fit(found.ids); return found;
  }

  // ---------- 手勢 ----------
  hit(p) {
    const { px, py, pr, seen } = this.painter, slack = p.touch ? 18 : 5; let best = -1, score = Infinity;
    for (const i of seen) { const d = Math.hypot(px[i] - p.x, py[i] - p.y) - pr[i]; if (d < slack && d < score) { score = d; best = i; } }
    return best;
  }
  hitEdge(p) {
    const slack = p.touch ? 14 : 6, f = this.frame(this.camera, 0); let best = -1, score = slack;
    Object.assign(f, { z: this.camera.z });
    for (let k = 0; k < Math.min(6000, this.scene.edges.length); k++) {
      const e = this.scene.edges[k]; if (!this.painter.shown[e.a] && !this.painter.shown[e.b]) continue;
      const g = this.painter.shape(f, k), steps = g.kind ? 10 : 1; let a = pointOn(g, 0);
      for (let s = 1; s <= steps; s++) { const b = pointOn(g, s / steps), dx = b.x - a.x, dy = b.y - a.y, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y); if (d < score) { score = d; best = k; } a = b; }
    }
    return best;
  }
  handlers() {
    const cam = this.camera, stop = () => { this.auto = false; };
    return {
      down: () => { cam.stop(); this.root.dataset.by = 'pointer'; this.root.focus({ preventScroll: true }); },          // 用指標點的不用亮外框，鍵盤才要
      grab: (p) => { const i = this.hit(p); return i < 0 ? null : { i, id: this.scene.nodes[i].id, dx: this.painter.px[i] - p.x, dy: this.painter.py[i] - p.y }; },
      // 手指很粗：點太密的時候，沒先選到的節點不會被誤抓，那一劃是要平移
      lift: (t, p) => this.options.drag !== false && (!p.touch || t.i === this.select || (this.painter.pr[t.i] + 8 > Math.hypot(t.dx, t.dy) && (this.scene.nodes.length <= 80 || this.painter.pr[t.i] > 14))),
      dragStart: (t, p) => { stop(); this.drag(t, p); this.canvas.style.cursor = 'grabbing'; this.hover = t.i; this.aim(); },
      dragMove: (t, p) => this.drag(t, p),
      dragEnd: (t, p, cancelled) => this.drop(t, p, cancelled),
      pan: (dx, dy) => { stop(); cam.pan(dx, dy); this.wake(); },
      panEnd: (vx, vy) => { if (!this.theme.calm) cam.throw(vx, vy, performance.now()); this.wake(); },
      pinch: (p, k, dx, dy) => { stop(); cam.zoomAt(p.x, p.y, cam.z * k); cam.pan(dx, dy); this.wake(); },
      wheel: (p, { dx, dy, zoom }) => { stop(); if (this.options.wheel === 'pan' && !zoom) cam.pan(-dx, -dy); else cam.zoomAt(p.x, p.y, cam.z * wheelFactor(dy || dx, zoom)); this.wake(); },
      tap: (p, n) => this.tap(p, n), press: (p) => { this.menu(p); }, context: (p) => this.menu(p),
      hover: (p) => this.setHover(p ? this.hit(p) : -1)
    };
  }
  tap(p, n) {
    const i = this.hit(p), again = i >= 0 && i === this.select, one = this.options.open === 'single';
    if (i < 0) { const k = this.on.edge ? this.hitEdge(p) : -1; this.path = null; this.setSelect(-1); this.aim(); if (k >= 0) this.on.edge(this.scene.edges[k].raw); return; }
    this.setSelect(i);
    if (one ? n === 1 : (n === 2 && !p.touch) || (p.touch && again)) this.on.open?.(this.scene.nodes[i]);
  }
  menu(p) {
    const i = this.hit(p), k = i < 0 ? this.hitEdge(p) : -1;
    if (i >= 0) this.setSelect(i);
    this.on.context?.({ type: i >= 0 ? 'node' : k >= 0 ? 'edge' : 'canvas', node: i >= 0 ? this.scene.nodes[i] : null, edge: k >= 0 ? this.scene.edges[k].raw : null, x: p.clientX, y: p.clientY });
  }
  drag(t, p) {
    const i = this.scene.at.get(t.id); if (i === undefined) return;
    const w = this.camera.toWorld(p.x + t.dx, p.y + t.dy);
    this.grabbed = { i, x: w.x, y: w.y }; this.tx[i] = w.x; this.ty[i] = w.y;
    if (this.floating) this.runner.hold(t.id, w.x, w.y);
    this.redraw();
  }
  drop(t, p, cancelled) {
    const pin = !cancelled && (this.options.dragPins || p.shift);
    this.canvas.style.cursor = ''; this.grabbed = null;
    if (this.floating) this.runner.release(t.id, { pin }); else this.placed(true);
    if (pin) this.pinned.add(t.id);
    if (p.touch) this.hover = -1;
    this.aim(); this.on.moved?.(t.id);
  }

  // ---------- 固定 ----------
  pin(id) { const i = this.scene.at.get(id); if (i === undefined) return false; this.pinned.add(id); if (this.floating) this.runner.pin(id); this.placed(true); this.redraw(); return true; }
  unpin(id) { if (!this.pinned.delete(id)) return false; if (this.floating) this.runner.unpin(id); this.placed(true); this.redraw(); return true; }
  rearrange(seed) { this.auto = true; this.free = null; if (this.floating) { this.jump = true; this.runner.rearrange(seed); } else { this.layoutKey = ''; this.arrange(this.options); } this.redraw(); }

  // ---------- 鍵盤：往那個方向找最近的鄰居 ----------
  step(dx, dy) {
    const { select: from, scene, tx, ty } = this, pool = from >= 0 && scene.links[from].length ? [...new Set(scene.links[from].map((l) => l.to))] : [...scene.nodes.keys()], ox = from >= 0 ? tx[from] : this.camera.x, oy = from >= 0 ? ty[from] : this.camera.y;
    const best = (list, need) => { let hit = -1, score = Infinity; for (const i of list) { if (i === from) continue; const ax = tx[i] - ox, ay = ty[i] - oy, d = Math.hypot(ax, ay) || 1, cos = from < 0 ? 1 : (ax * dx + ay * dy) / d; if (cos < need) continue; const s = d * (2 - cos); if (s < score) { score = s; hit = i; } } return hit; };
    const next = best(pool, 0.35) >= 0 ? best(pool, 0.35) : best(scene.nodes.keys(), 0.5);
    if (next >= 0) { this.setSelect(next); this.reveal(next); }
    return next;
  }

  // ---------- 匯出 ----------
  still(pen, scale) {
    const b = this.bounds(), pad = 40, box = b ? { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 } : { x: 0, y: 0, w: 200, h: 200 }, w = box.w * scale, h = box.h * scale;
    const cam = { x: box.x + box.w / 2, y: box.y + box.h / 2, z: scale, w, h }, painter = new Painter(), n = this.scene.nodes.length;
    return { w, h, draw: (p) => { painter.paint(p, { ...this.frame(cam, 1000), x: this.tx, y: this.ty, born: null, mood: new Float32Array(n), tone: new Float32Array(this.scene.edges.length), hover: -1, select: -1, hits: [], special: [], big: new Set(), near: [], blocks: [], hush: 0, still: true }); } };
  }
  // 節點多時整張圖很大，但每個都很小：放大到葉子看得清楚的程度
  exportSize() { const n = this.scene.nodes.length; return n > 1500 ? 0.8 : n > 400 ? 1 : 1.25; }
  async toPNG({ scale = 2, background = true } = {}) { await loadIcons(); const s = this.still(null, this.exportSize()); return toPng({ ...s, scale, background: background ? css(this.theme.bg) : '' }); }
  async toSVG({ title = '', background = true } = {}) { await loadIcons(); const s = this.still(null, this.exportSize()), pen = new SvgPen(); s.draw(pen); return pen.toString({ w: s.w, h: s.h, title, background: background ? css(this.theme.bg) : '' }); }
}
