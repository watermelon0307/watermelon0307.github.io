// 力導向模擬：連在一起的靠近、沒關係的讓開、同一群聚在一起。純計算，不碰畫面；同樣的輸入與種子永遠得到同樣的結果。
//
//   const sim = new ForceSim({ seed: 1, spacing: 1, cluster: 0 });
//   sim.setGraph(nodes, edges, { positions });    nodes [{ id, r=8, group?, pinned? }]　edges [{ from, to, weight? }]
//   sim.settle();                                  跑到停（sim.settled === true）；sim.tick(n) 只跑 n 輪
//   sim.positions();                               { id: { x, y, pinned? } }，原點是整張圖的中心；節點、連線用什麼順序傳進來都一樣
//   再呼叫一次 setGraph：留下來的節點從原地繼續，新的從鄰居旁邊長出來，只有附近會讓位；內容沒變就完全不動。
//   positions 給上次存的位置：原樣放回去，不會重排。
//   sim.hold(id, x, y) 拖著走　sim.release(id, { pin }) 放開　sim.pin(id, x?, y?)、sim.unpin(id) 固定與取消
//   sim.heatUp() 整張重新鬆開　sim.rearrange(seed) 從頭重排　sim.setOptions({ spacing: 1.4 })
//   sim.advance(毫秒, 最多幾輪) 分批計算（一輪沒算完會留到下次）。畫面請用 force-run.mjs 的 createRunner，它會放到 Worker 跑。
//
// 手感：高阻尼（慢慢靠過去，不是彈過去）、拖曳時只叫醒附近的節點、放開後快速降溫，所以會穩穩停下。
import { Body } from './body.mjs';
import { arrange, tidy } from './arrange.mjs';
import { indexGraph } from './network.mjs';

export const FORCE_DEFAULTS = { seed: 1, spacing: 1, repel: 1, link: 1, gravity: 1, cluster: 0, aspect: 1, theta: 0.9, padding: 5 };
const GOLDEN = 2.399963229728653, COLD = 0.004;
const CHARGE = 130, LINK = 34;
const HOPS = [1, 1, 0.7, 0.36, 0.16, 0.06];       // 拖曳或加節點時，離得越遠動得越少
const NEARBY = [260, 900];                        // 260 以內全力配合，900 以外完全不動
const sane = (v) => typeof v === 'number' && isFinite(v);

export class ForceSim {
  constructor(options = {}) {
    this.options = { ...FORCE_DEFAULTS, ...options };
    this.body = new Body(0);
    this.ids = []; this.at = new Map(); this.show = new Int32Array(0); this.nodes = []; this.adj = []; this.sig = [];
    this.alpha = 0; this.target = 0; this.decay = 0.05;      // 溫度、要維持的溫度、降溫速度
    this.held = -1; this.ticks = 0;
    this.job = null;                 // 算到一半的那一輪（或那次重排）
    this.laying = false;             // 正在從頭排版，位置還不能看
  }

  get size() { return this.ids.length; }
  get settled() { return this.alpha === 0 && !this.job; }

  setOptions(patch) {
    const next = { ...this.options, ...patch };
    if (Object.keys(next).every((k) => next[k] === this.options[k])) return this;
    this.options = next;
    if (this.size) { this.finish(); this.tune(); this.heatUp(0.45); }
    return this;
  }

  // ---------- 換資料 ----------
  setGraph(nodes, edges, { positions = null } = {}) {
    this.finish();
    const old = { body: this.body, at: this.at, sig: this.sig }, seen = new Set();
    const given = nodes.filter((n) => n && n.id != null && !seen.has(n.id) && seen.add(n.id));
    this.nodes = [...given].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));      // 清單常依修改時間排：先照 id 排好再算，順序換了圖也不會變樣
    this.ids = this.nodes.map((n) => n.id);
    this.at = new Map(this.ids.map((id, i) => [id, i]));
    this.show = Int32Array.from(given, (n) => this.at.get(n.id));
    this.held = -1; this.target = 0;
    this.body = new Body(this.size);
    this.wire(indexGraph(this.nodes, edges));
    const { has, kept } = this.recall(old, positions), fresh = has.reduce((a, v) => a + (v ? 0 : 1), 0);
    if (fresh > this.size * 0.4) { this.rearrange(); return this; }       // 大部分是新的：整張重排
    if (fresh) this.sprout(has);
    const touched = [];
    this.ids.forEach((id, i) => { if (!has[i] || (kept[i] && old.sig[old.at.get(id)] !== this.sig[i])) touched.push(i); });
    if (touched.length) this.wake(touched, 0.3);
    else this.cool();
    return this;
  }

  // 節點與連線換成物理參數；sig 記住「鄰居有誰」，下次才知道哪些節點真的變了
  wire(graph) {
    const { body, nodes, ids } = this, names = new Map(), local = graph.ids.map((id) => this.at.get(id));
    this.graph = graph; this.local = local;
    this.pairs = graph.list.map((p) => ({ a: local[p.a], b: local[p.b], w: p.w }));
    this.adj = Array.from({ length: body.n }, () => []);
    for (const p of this.pairs) { this.adj[p.a].push(p.b); this.adj[p.b].push(p.a); }
    this.deg = Int32Array.from(this.adj, (list) => list.length);
    this.sig = this.adj.map((list, i) => list.map((j) => ids[j]).sort().join('\u0001') + '\u0002' + (nodes[i].group ?? ''));
    nodes.forEach((n, i) => {
      body.r[i] = sane(n.r) && n.r > 0 ? n.r : 8;
      if (n.group == null || n.group === '' || n.group === -1) return;
      if (!names.has(n.group)) names.set(n.group, names.size);
      body.group[i] = names.get(n.group);
    });
    body.groups = names.size;
    this.tune();
  }

  // 數值都以 spacing 為比例：放大間距時整張圖等比例變鬆
  tune() {
    const { body, options: o, deg } = this, s = o.spacing;
    for (let i = 0; i < body.n; i++) body.q[i] = CHARGE * s * s * o.repel * (deg[i] ? 0.45 + 0.55 * (body.r[i] / 8) : 0.4);
    const across = (l) => o.cluster > 0 && body.group[l.a] !== body.group[l.b];       // 跨群的線鬆一點、長一點，群才分得開
    const least = (l) => Math.min(deg[l.a], deg[l.b]);
    const stiff = (l) => Math.min(1, (o.link * Math.min(2, Math.sqrt(l.w)) * (across(l) ? 1 - 0.75 * o.cluster : 1)) / least(l));
    const length = (l) => tidy(s * (LINK + 7 * Math.log2(least(l))) * (across(l) ? 1 + 0.6 * o.cluster : 1)) + body.r[l.a] + body.r[l.b];
    body.link(this.pairs, length, (l) => (stiff(l) * deg[l.b]) / (deg[l.a] + deg[l.b]), (l) => (stiff(l) * deg[l.a]) / (deg[l.a] + deg[l.b]));
  }

  // 找回位置：先看傳進來的 positions，再看目前畫面上的
  recall(old, positions) {
    const { body } = this, saved = positions instanceof Map ? (id) => positions.get(id) : (id) => positions?.[id];
    const has = new Uint8Array(body.n), kept = new Uint8Array(body.n);
    this.nodes.forEach((n, i) => {
      const p = saved(n.id), o = old.at.get(n.id), known = o !== undefined;
      if (sane(p?.x) && sane(p?.y)) { body.x[i] = p.x; body.y[i] = p.y; }
      else if (known) { body.x[i] = old.body.x[o]; body.y[i] = old.body.y[o]; }
      else return;
      has[i] = 1; kept[i] = known ? 1 : 0;
      body.fixed[i] = (n.pinned ?? p?.pinned ?? (known && old.body.fixed[o])) ? 1 : 0;
    });
    return { has, kept };
  }

  // 新節點從已經在畫面上的鄰居旁邊長出來；完全沒連線的放到外圍空位
  sprout(has) {
    const { body: b, adj } = this, s = this.options.spacing, ready = has.slice();
    let edge = 60;
    for (let i = 0; i < b.n; i++) if (ready[i]) edge = Math.max(edge, Math.sqrt(b.x[i] ** 2 + b.y[i] ** 2));
    const grow = (queue) => {
      for (let h = 0; h < queue.length; h++) {
        const i = queue[h]; if (ready[i]) continue;
        const near = adj[i].filter((j) => ready[j]); let cx = 0, cy = 0;
        for (const j of near) { cx += b.x[j] / near.length; cy += b.y[j] / near.length; }
        this.settleIn(i, cx, cy, near.length > 1 ? 18 : b.r[i] + b.r[near[0]] + 26 * s, 12, ready);
        for (const j of adj[i]) if (!ready[j]) queue.push(j);
      }
    };
    grow(adj.map((list, i) => i).filter((i) => !ready[i] && adj[i].some((j) => ready[j])));
    for (let i = 0; i < b.n; i++) {
      if (ready[i]) continue;
      this.settleIn(i, 0, 0, edge + 40 * s, 24, ready);
      grow(adj[i].filter((j) => !ready[j]));
    }
  }
  // 繞著 (cx, cy) 一圈找最空的方向放下去
  settleIn(i, cx, cy, dist, slots, ready) {
    const { x, y, n } = this.body, crowded = n * slots > 4e5;
    let best = -1;
    for (let k = 0; k < slots; k++) {
      const t = (k / slots) * 2 * Math.PI + i * GOLDEN, px = tidy(cx + Math.cos(t) * dist), py = tidy(cy + Math.sin(t) * dist);
      let room = Infinity;
      if (crowded) room = slots - k; else for (let j = 0; j < n; j++) if (ready[j]) room = Math.min(room, (x[j] - px) ** 2 + (y[j] - py) ** 2);
      if (room > best) { best = room; x[i] = px; y[i] = py; }
    }
    ready[i] = 1;
  }

  // 從頭重排（固定住的節點留在原位）
  rearrange(seed = this.options.seed) {
    this.finish(); this.options.seed = seed;
    const { body } = this, anchors = [];
    for (let i = 0; i < body.n; i++) if (body.fixed[i]) anchors.push({ i, x: body.x[i], y: body.y[i] });
    this.alpha = 0; this.laying = true; this.job = this.layOut(anchors);
    return this;
  }
  *layOut(anchors) {
    this.alpha = yield* arrange({ body: this.body, graph: this.graph, local: this.local, deg: this.deg, options: this.options }, anchors);
    this.target = 0; this.decay = this.size > 1500 ? 0.022 : 0.0165; this.laying = false;
  }

  // ---------- 時間往前 ----------
  *round() {
    const { body } = this;
    this.follow();
    this.alpha += (this.target - this.alpha) * this.decay;
    yield* body.step(this.alpha, this.options);
    this.follow(); this.ticks++;
    const quiet = body.most < 0.05 || this.alpha < COLD / 5;
    if (!this.target && this.alpha < COLD && quiet) this.cool();
  }
  follow() { if (this.held >= 0) { this.body.x[this.held] = this.hx; this.body.y[this.held] = this.hy; } }
  cool() { this.alpha = 0; this.target = 0; this.body.mob.fill(0); this.body.still(); this.body.free = false; }

  // 分批：最多算 ms 毫秒、最多完成 rounds 輪就先回來。回傳這次完成了幾輪
  advance(ms, rounds = Infinity, clock = () => performance.now()) {
    const end = clock() + ms; let done = 0;
    while (!this.settled && done < rounds) {
      this.job ||= this.round();
      if (this.job.next().done) { this.job = null; done++; }
      if (clock() >= end) break;
    }
    return done;
  }
  finish() { if (this.job) { while (!this.job.next().done); this.job = null; } }
  tick(n = 1) {
    this.finish();
    for (let i = 0; i < n && this.alpha > 0; i++) { this.job = this.round(); this.finish(); }
    return this;
  }
  settle(max = 3000) { return this.tick(max); }

  // ---------- 互動 ----------
  // 只叫醒這些節點附近幾步、而且真的在旁邊的鄰居：拖一個點時，遠處的不會跟著晃
  wake(list, alpha) {
    const { body, adj } = this, { x, y, mob } = body, s = this.options.spacing, [full, none] = NEARBY, floor = body.n <= 300 ? 0.08 : 0;
    for (let i = 0; i < body.n; i++) if (mob[i] < floor) mob[i] = floor;
    const from = new Map(list.map((i) => [i, i]));            // 節點 → 是被哪個起點叫醒的
    let ring = list;
    for (const heat of HOPS) {
      const next = [];
      for (const i of ring) {
        const o = from.get(i), d = Math.sqrt((x[i] - x[o]) ** 2 + (y[i] - y[o]) ** 2) / s, near = Math.max(0, Math.min(1, (none - d) / (none - full)));
        mob[i] = Math.max(mob[i], heat * near);
        if (near) for (const j of adj[i]) if (!from.has(j)) { from.set(j, o); next.push(j); }
      }
      ring = next;
    }
    if (body.free && this.alpha > alpha) return;              // 第一次排版還沒完成：照原本的步調走完
    body.free = false; body.unit = s; this.alpha = Math.max(this.alpha, alpha); this.decay = 0.05;
  }
  heatUp(alpha = 0.6) {
    this.finish(); this.body.mob.fill(1); this.body.unit = this.options.spacing;
    this.alpha = Math.max(this.alpha, alpha); this.decay = 0.0228;
    return this;
  }

  hold(id, x, y) {
    const i = this.at.get(id);
    if (i === undefined || !sane(x) || !sane(y)) return false;
    if (this.held !== i) {
      this.finish();
      if (this.held >= 0) this.release(this.ids[this.held]);
      this.wasFixed = this.body.fixed[i]; this.held = i; this.body.fixed[i] = 1;
      this.wake([i], 0.14); this.target = 0.2;
    }
    this.hx = x; this.hy = y;
    if (!this.job) this.follow();
    return true;
  }
  release(id, { pin = false } = {}) {
    const i = this.at.get(id);
    if (i === undefined || i !== this.held) return false;
    this.finish(); this.follow();
    this.body.vx[i] = this.body.vy[i] = 0; this.body.fixed[i] = pin || this.wasFixed ? 1 : 0;
    this.held = -1; this.target = 0;
    if (!this.body.free) this.decay = 0.075;
    return true;
  }
  pin(id, x, y) {
    const i = this.at.get(id), moved = sane(x) && sane(y);
    if (i === undefined) return false;
    this.finish(); this.body.fixed[i] = 1;
    if (moved) { this.body.x[i] = x; this.body.y[i] = y; this.wake([i], 0.2); }
    return true;
  }
  unpin(id) {
    const i = this.at.get(id);
    if (i === undefined) return false;
    this.finish(); this.body.fixed[i] = 0; this.wake([i], 0.2);
    return true;
  }
  isPinned(id) { const i = this.at.get(id); return i !== undefined && i !== this.held && !!this.body.fixed[i]; }

  // ---------- 讀出 ----------
  position(id) { const i = this.at.get(id); return i === undefined ? null : { x: this.body.x[i], y: this.body.y[i] }; }
  positions() {
    const { x, y } = this.body, round = (v) => Math.round(v * 100) / 100;
    return Object.fromEntries(this.ids.map((id, i) => [id, { x: round(x[i]), y: round(y[i]), ...(this.isPinned(id) ? { pinned: true } : null) }]));
  }
  // 依 setGraph 傳進來的節點順序寫成 [x0, y0, x1, y1, …]，給畫面與 Worker 用
  read(out = new Float32Array(this.size * 2)) {
    const { x, y } = this.body;
    this.show.forEach((i, k) => { out[k * 2] = x[i]; out[k * 2 + 1] = y[i]; });
    return out;
  }
}
