// 把力模擬放到背景跑：有 Worker 就用 Worker，沒有（或圖很小）就在主執行緒每一格畫面算一點點。兩邊結果完全一樣。
//
//   const run = createRunner({ onFrame({ ids, xy, alpha, settled, ready }) { … } });   xy 是 [x0, y0, x1, y1, …]，順序同 ids
//   run.load(nodes, edges, { positions, options });      欄位同 force.mjs 的 ForceSim.setGraph
//   run.pump(dt);                                         每一格畫面叫一次；算好了就會呼叫 onFrame。停下來之後叫它也不花力氣
//   run.hold(id, x, y)　run.release(id, { pin })　run.pin(id, x, y)　run.unpin(id)
//   run.setOptions(patch)　run.heatUp()　run.rearrange(seed)　run.destroy()
//   run.settled　run.ready（第一次排版差不多好了，可以開始畫）　run.mode：'worker' 或 'main'
import { ForceSim } from './force.mjs';

const SMALL = 120;                 // 這麼小的圖一輪不到 0.1 毫秒，不值得送去 Worker
const FRAME = 1000 / 60;
const FIRST_LOOK = 400;            // 大圖最多先算這麼久就開始給畫面看，不要讓人乾等

// ---------- 模擬的主人：Worker 裡外都用這一份 ----------
export class Host {
  constructor(budget) { this.sim = new ForceSim(); this.budget = budget; this.gen = 0; this.ready = false; }

  handle(m) {
    const { sim } = this;
    if (m.t === 'load') return this.load(m);
    if (m.t === 'pump') return this.pump(m);
    if (m.t === 'hold') sim.hold(m.id, m.x, m.y);
    else if (m.t === 'release') sim.release(m.id, m);
    else if (m.t === 'pin') sim.pin(m.id, m.x, m.y);
    else if (m.t === 'unpin') sim.unpin(m.id);
    else if (m.t === 'options') sim.setOptions(m.patch);
    else if (m.t === 'heat') sim.heatUp(m.alpha);
    else if (m.t === 'redo') { sim.rearrange(m.seed); this.restart(); }
    return null;
  }
  load({ gen, ids, r, group, pinned, from, to, weight, positions, options }) {
    this.gen = gen; Object.assign(this.sim.options, options);
    const nodes = ids.map((id, i) => ({ id, r: r[i], group: group[i], pinned: pinned[i] === undefined ? undefined : pinned[i] }));
    const edges = Array.from(from, (a, e) => ({ from: ids[a], to: ids[to[e]], weight: weight[e] }));
    this.sim.setGraph(nodes, edges, { positions });
    this.restart();
    return null;
  }
  restart() { this.ready = !this.sim.laying; this.spent = 0; }

  pump({ ticks }) {
    const { sim } = this, t0 = performance.now(), hurry = !this.ready || sim.body.free;
    // 排版階段能算多少算多少，平常照畫面的節奏一輪一輪走；每次都只佔一小段時間，拖曳的訊息才插得進來
    sim.advance(this.budget, hurry ? Infinity : ticks);
    const ms = performance.now() - t0;
    this.spent += ms;
    if (!sim.laying && (sim.alpha < 0.12 || this.spent > FIRST_LOOK)) this.ready = true;
    return { t: 'frame', gen: this.gen, xy: sim.read(), alpha: sim.alpha, settled: sim.settled, ready: this.ready, ms };
  }
}

// ---------- 整個網頁共用一個 Worker：同時開好幾張小圖也不會開出一堆執行緒 ----------
const pool = { worker: null, users: new Map(), next: 1, broken: false, idle: 0 };
function workerFor(runner) {
  if (pool.broken || typeof Worker === 'undefined') return null;
  clearTimeout(pool.idle);
  if (!pool.worker) {
    try { pool.worker = new Worker(new URL('./force-worker.mjs', import.meta.url), { type: 'module', name: 'chizu-graph' }); } catch { pool.broken = true; return null; }
    pool.worker.onmessage = ({ data }) => pool.users.get(data.key)?.receive(data);
    // Worker 開不起來（舊瀏覽器、被政策擋住、離線沒快取）：大家改回主執行緒，畫面照常
    pool.worker.onerror = (e) => { e.preventDefault?.(); pool.broken = true; pool.worker?.terminate(); pool.worker = null; for (const u of [...pool.users.values()]) u.fallBack(); };
  }
  const key = pool.next++; pool.users.set(key, runner);
  return key;
}
function leave(key) {
  if (!pool.users.delete(key)) return;
  pool.worker?.postMessage({ key, t: 'bye' });
  if (!pool.users.size) pool.idle = setTimeout(() => { if (!pool.users.size) { pool.worker?.terminate(); pool.worker = null; } }, 30000);
}

export function createRunner(opts = {}) { return new Runner(opts); }

class Runner {
  constructor({ onFrame = () => {}, worker = 'auto' } = {}) {
    this.onFrame = onFrame; this.want = worker; this.key = 0; this.host = null;
    this.gen = 0; this.ids = []; this.xy = new Float32Array(0); this.settled = true; this.ready = false;
    this.waiting = false; this.debt = 0; this.last = null;
  }
  get mode() { return this.key ? 'worker' : 'main'; }

  load(nodes, edges, { positions = null, options = {} } = {}) {
    const seen = new Map(), list = [];
    for (const n of nodes) if (n?.id != null && !seen.has(n.id)) { seen.set(n.id, list.length); list.push(n); }
    const real = edges.filter((e) => seen.has(e.from) && seen.has(e.to));
    const msg = {
      t: 'load', gen: ++this.gen, options, positions: positions instanceof Map ? Object.fromEntries(positions) : positions,
      ids: list.map((n) => n.id), r: list.map((n) => n.r), group: list.map((n) => n.group ?? null), pinned: list.map((n) => n.pinned),
      from: Int32Array.from(real, (e) => seen.get(e.from)), to: Int32Array.from(real, (e) => seen.get(e.to)), weight: Float32Array.from(real, (e) => (e.weight > 0 ? e.weight : 1))
    };
    this.choose(list.length, msg);
    this.last = msg; this.ids = msg.ids; this.settled = false; this.ready = false; this.waiting = false; this.debt = 1;
    this.send(msg);
  }
  // 圖變大或變小時換地方跑，順便把目前的位置帶過去，畫面不會跳
  choose(n, msg) {
    const go = this.want === true || (this.want === 'auto' && n > SMALL), here = { ...this.positions(), ...msg.positions };
    if (go && !this.key) { const key = workerFor(this); if (key) { this.key = key; this.host = null; if (this.ids.length) msg.positions = here; } }
    else if (!go && this.key) { leave(this.key); this.key = 0; if (this.ids.length) msg.positions = here; }
    if (!this.key) this.host ||= new Host(8);
  }
  fallBack() {
    this.key = 0; this.host = new Host(8); this.waiting = false;
    if (this.last) { this.host.handle({ ...this.last, positions: { ...this.last.positions, ...(this.ready ? this.positions() : null) } }); this.settled = false; }
  }
  send(m) { if (this.key) pool.worker.postMessage({ ...m, key: this.key }); else return this.host?.handle(m) ?? null; return null; }

  // 換算成「每秒 60 輪」：螢幕更新率高或掉格時，動作快慢都一樣
  pump(dt = FRAME) {
    if (this.settled || this.waiting || !this.gen) return;
    this.debt = Math.min(4, this.debt + dt / FRAME);
    const ticks = Math.floor(this.debt + 0.05); if (!ticks) return;
    this.debt -= ticks;
    if (this.key) this.waiting = true;
    const reply = this.send({ t: 'pump', ticks }); if (reply) this.receive(reply);
  }
  receive(f) {
    if (f.gen !== this.gen) return;                       // 上一份資料的結果，晚到了
    this.waiting = false; this.settled = f.settled && !this.dirty; this.dirty = false; this.ready = f.ready;
    if (f.ready) { this.xy = f.xy; this.alpha = f.alpha; this.onFrame({ ids: this.ids, xy: f.xy, alpha: f.alpha, settled: this.settled, ready: true, ms: f.ms }); }
  }
  poke(m) { if (!this.gen) return; this.settled = false; if (this.waiting) this.dirty = true; this.send(m); }

  hold(id, x, y) { this.poke({ t: 'hold', id, x, y }); }
  release(id, { pin = false } = {}) { this.poke({ t: 'release', id, pin }); }
  pin(id, x, y) { this.poke({ t: 'pin', id, x, y }); }
  unpin(id) { this.poke({ t: 'unpin', id }); }
  setOptions(patch) { this.poke({ t: 'options', patch }); }
  heatUp(alpha = 0.6) { this.poke({ t: 'heat', alpha }); }
  rearrange(seed) { this.ready = false; this.poke({ t: 'redo', seed }); }

  positions() { const out = {}; this.ids.forEach((id, i) => { if (i * 2 + 1 < this.xy.length) out[id] = { x: this.xy[i * 2], y: this.xy[i * 2 + 1] }; }); return out; }
  destroy() { if (this.key) leave(this.key); this.key = 0; this.host = null; this.gen = 0; this.onFrame = () => {}; }
}
