// community.mjs 的核心：分群、中心度、橋接、最短路徑。用法與說明都寫在 community.mjs。
// 分開放是因為畫圖只需要這些；community.mjs 另外帶了知識缺口，會一起載入文字引擎的詞庫。

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
// 群的名字可以是編號，也可以是資料夾名稱；沒有、空的、-1 都算沒分群
export const inGroup = (c) => c != null && c !== '' && c !== -1;

// 小型可重現亂數（mulberry32）：只用來換走訪順序，不影響「同樣輸入同樣結果」
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- 鄰接表 ----------
// 壓成整數索引與連續陣列（CSR）：5,000 節點的圖也能在幾十毫秒內算完
export function indexGraph(nodes, edges, { directed = false } = {}) {
  const ids = [...new Set(nodes.map((n) => n.id))].sort(byText), n = ids.length;
  const at = new Map(ids.map((id, i) => [id, i])), pairs = new Map();
  edges.forEach((e, i) => {
    const a = at.get(e.from), b = at.get(e.to);
    if (a === undefined || b === undefined || a === b) return;
    const lo = directed ? a : Math.min(a, b), hi = directed ? b : Math.max(a, b), key = lo * n + hi, w = e.weight > 0 ? +e.weight : 1, old = pairs.get(key);
    if (old) old.w += w; else pairs.set(key, { a: lo, b: hi, w, edge: i });
  });
  const list = [...pairs.values()].sort((p, q) => p.a - q.a || p.b - q.b);
  return { n, ids, at, list, ...toCSR(n, list, directed) };
}

function toCSR(n, list, directed) {
  const start = new Int32Array(n + 1);
  for (const p of list) { start[p.a + 1]++; if (!directed) start[p.b + 1]++; }
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const nbr = new Int32Array(start[n]), wt = new Float64Array(start[n]), fill = start.slice(0, n);
  const put = (a, b, w) => { const k = fill[a]++; nbr[k] = b; wt[k] = w; };
  for (const p of list) { put(p.a, p.b, p.w); if (!directed) put(p.b, p.a, p.w); }
  return { start, nbr, wt };
}
const degreeOf = (g, i) => g.start[i + 1] - g.start[i];

// ---------- 分群（Louvain） ----------
// 每一輪：每個節點搬到「讓模組度增加最多」的鄰居群，搬不動就把群縮成一個點，再來一次
function localMove(g, selfLoop, comm, order, resolution) {
  const { n, start, nbr, wt } = g, k = new Float64Array(n), tot = new Float64Array(n), toComm = new Float64Array(n), seen = new Int32Array(n);
  let m2 = 0, moved = false;
  for (let i = 0; i < n; i++) { let s = selfLoop[i]; for (let e = start[i]; e < start[i + 1]; e++) s += wt[e]; k[i] = s; m2 += s; tot[comm[i]] += s; }
  if (!m2) return false;
  for (let pass = 0; pass < 60; pass++) {
    let changed = 0;
    for (const i of order) {
      const old = comm[i]; let cnt = 0;
      seen[cnt++] = old; toComm[old] = 0;
      for (let e = start[i]; e < start[i + 1]; e++) { const c = comm[nbr[e]]; if (toComm[c] === 0 && c !== old) seen[cnt++] = c; toComm[c] += wt[e]; }
      tot[old] -= k[i];
      let best = old, gain = toComm[old] - (resolution * tot[old] * k[i]) / m2;
      for (let s = 1; s < cnt; s++) { const c = seen[s], g2 = toComm[c] - (resolution * tot[c] * k[i]) / m2; if (g2 > gain + 1e-10 || (g2 > gain - 1e-10 && best !== old && c < best)) { best = c; gain = g2; } }
      tot[best] += k[i];
      for (let s = 0; s < cnt; s++) toComm[seen[s]] = 0;
      if (best !== old) { comm[i] = best; changed++; moved = true; }
    }
    if (!changed) break;
  }
  return moved;
}

// 群號壓成 0..k-1（依第一次出現的順序）
function compact(comm) { const map = new Map(), out = new Int32Array(comm.length); comm.forEach((c, i) => { let v = map.get(c); if (v === undefined) map.set(c, v = map.size); out[i] = v; }); return { of: out, count: map.size }; }

function aggregate(g, selfLoop, of, count) {
  const loops = new Float64Array(count), sums = new Map();
  for (let i = 0; i < g.n; i++) {
    loops[of[i]] += selfLoop[i];
    for (let e = g.start[i]; e < g.start[i + 1]; e++) { const a = of[i], b = of[g.nbr[e]]; if (a === b) loops[a] += g.wt[e]; else if (a < b) sums.set(a * count + b, (sums.get(a * count + b) || 0) + g.wt[e]); }
  }
  const list = [...sums].map(([key, w]) => ({ a: Math.floor(key / count), b: key % count, w })).sort((p, q) => p.a - q.a || p.b - q.b);
  return { g: { n: count, list, ...toCSR(count, list, false) }, loops };
}

// 從一個起始分法往上縮，直到縮不動。回傳每一層「原節點 → 群」的對照
function climb(g, startComm, order, resolution) {
  let cur = g, loops = new Float64Array(g.n), comm = startComm.slice(), of = null; const levels = [];
  for (let depth = 0; depth < 30; depth++) {
    const seq = depth === 0 ? order : Int32Array.from({ length: cur.n }, (_, i) => i);
    const moved = localMove(cur, loops, comm, seq, resolution), c = compact(comm);
    of = of ? of.map((x) => c.of[x]) : c.of;
    if (depth === 0 || moved) levels.push({ of, count: c.count });
    if (!moved || c.count === cur.n || c.count <= 1) break;
    ({ g: cur, loops } = aggregate(cur, loops, c.of, c.count));
    comm = Int32Array.from({ length: cur.n }, (_, i) => i);
  }
  return levels;
}

function modularityOf(g, of, resolution = 1) {
  const inside = new Map(), tot = new Map(); let m2 = 0;
  for (let i = 0; i < g.n; i++) for (let e = g.start[i]; e < g.start[i + 1]; e++) { const w = g.wt[e], c = of[i]; m2 += w; tot.set(c, (tot.get(c) || 0) + w); if (of[g.nbr[e]] === c) inside.set(c, (inside.get(c) || 0) + w); }
  if (!m2) return 0;
  let q = 0; for (const [c, t] of tot) q += (inside.get(c) || 0) / m2 - resolution * (t / m2) ** 2;
  return q;
}

// Louvain 偶爾會留下「同一群但中間斷開」的結果，拆成連得起來的幾塊
function splitDisconnected(g, of) {
  const out = new Int32Array(g.n).fill(-1), stack = []; let next = 0;
  for (let i = 0; i < g.n; i++) {
    if (out[i] >= 0) continue;
    out[i] = next; stack.push(i);
    while (stack.length) { const u = stack.pop(); for (let e = g.start[u]; e < g.start[u + 1]; e++) { const v = g.nbr[e]; if (out[v] < 0 && of[v] === of[u]) { out[v] = next; stack.push(v); } } }
    next++;
  }
  return out;
}

// 換幾種走訪順序各跑一次，挑模組度最高的：小圖多試幾次，大圖只試兩次
export function louvain(g, { resolution = 1, tries } = {}) {
  const n = g.n, base = Int32Array.from({ length: n }, (_, i) => i), runs = tries ?? (n < 400 ? 12 : n < 1500 ? 5 : 2);
  let best = null;
  for (let t = 0; t < runs; t++) {
    let levels = climb(g, base, orderFor(g, t), resolution), of = splitDisconnected(g, levels[levels.length - 1].of);
    for (let again = 0; again < 4; again++) {           // 從最後結果回頭微調，補救早期搬錯的節點
      const more = climb(g, of, base, resolution), next = splitDisconnected(g, more[more.length - 1].of);
      if (modularityOf(g, next, resolution) <= modularityOf(g, of, resolution) + 1e-9) break;
      of = next;
    }
    const q = modularityOf(g, of, resolution);
    if (!best || q > best.q + 1e-9) best = { q, of, levels };
  }
  return best || { q: 0, of: base, levels: [] };
}
function orderFor(g, t) {
  const order = Int32Array.from({ length: g.n }, (_, i) => i);
  if (t === 0) return order;
  if (t === 1) return order.sort((a, b) => degreeOf(g, b) - degreeOf(g, a) || a - b);
  const r = rng(t * 7919); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return order;
}

export function communities(nodes, edges, { resolution = 1, prev = null, tries } = {}) {
  const g = indexGraph(nodes, edges), { of, q } = louvain(g, { resolution, tries }), bins = new Map();
  for (let i = 0; i < g.n; i++) if (degreeOf(g, i)) { const c = of[i]; if (!bins.has(c)) bins.set(c, []); bins.get(c).push(i); }
  const ordered = [...bins.values()].sort((a, b) => b.length - a.length || a[0] - b[0]);
  const number = keepNumbers(ordered.map((list) => list.map((i) => g.ids[i])), prev);
  const groups = ordered.map((list, i) => ({ index: number[i], ids: list.map((k) => g.ids[k]), size: list.length, hub: g.ids[list.reduce((a, b) => (degreeOf(g, b) > degreeOf(g, a) ? b : a))] })).sort((a, b) => a.index - b.index);
  const map = new Map(g.ids.map((id) => [id, -1])); for (const c of groups) for (const id of c.ids) map.set(id, c.index);
  return { of: map, groups, count: groups.length, modularity: q };
}

// 圖多了幾個節點時群號不要亂跳（顏色才不會每天換）：和上次重疊最多的群沿用同一個號碼
function keepNumbers(lists, prev) {
  if (!prev) return lists.map((_, i) => i);
  const was = prev instanceof Map ? prev : prev.of instanceof Map ? prev.of : new Map(Object.entries(prev)), pairs = [];
  lists.forEach((ids, i) => { const hit = new Map(); for (const id of ids) { const c = was.get(id); if (c >= 0) hit.set(c, (hit.get(c) || 0) + 1); } for (const [c, k] of hit) pairs.push([k, i, c]); });
  pairs.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
  const out = new Array(lists.length).fill(-1), used = new Set();
  for (const [, i, c] of pairs) if (out[i] < 0 && !used.has(c)) { out[i] = c; used.add(c); }
  let next = 0; return out.map((c) => { if (c >= 0) return c; while (used.has(next)) next++; used.add(next); return next; });
}

export function modularity(nodes, edges, of, { resolution = 1 } = {}) {
  const g = indexGraph(nodes, edges), get = of instanceof Map ? (id) => of.get(id) : (id) => of[id], seen = new Map();
  return modularityOf(g, g.ids.map((id) => { const v = get(id) ?? `孤立:${id}`; if (!seen.has(v)) seen.set(v, seen.size); return seen.get(v); }), resolution);
}

// ---------- 中心度（數值定義和常見圖論工具一致，方便對照） ----------
export function centrality(nodes, edges, { by = 'degree', directed = false, samples } = {}) {
  const g = indexGraph(nodes, edges, { directed: by === 'pagerank' && directed });
  const calc = { degree: degreeCentrality, betweenness: (x) => betweenness(x, samples), closeness, pagerank }[by];
  if (!calc) throw new Error(`沒有「${by}」這種中心度，可以用 degree、betweenness、closeness、pagerank`);
  const v = calc(g); return new Map(g.ids.map((id, i) => [id, v[i]]));
}
const degreeCentrality = (g) => Float64Array.from({ length: g.n }, (_, i) => (g.n > 1 ? degreeOf(g, i) / (g.n - 1) : 0));

// Brandes 演算法。節點很多時改用平均分佈的樣本點估計，順序仍然可靠
function betweenness(g, samples) {
  const { n, start, nbr } = g, out = new Float64Array(n), limit = samples ?? (n > 1200 ? 256 : n), step = Math.max(1, n / limit);
  const dist = new Int32Array(n), sigma = new Float64Array(n), delta = new Float64Array(n), queue = new Int32Array(n); let used = 0;
  for (let k = 0; k < n; k += step) {
    const s = Math.floor(k); used++;
    dist.fill(-1); sigma.fill(0); delta.fill(0); dist[s] = 0; sigma[s] = 1; queue[0] = s;
    let head = 0, tail = 1;
    while (head < tail) { const u = queue[head++]; for (let e = start[u]; e < start[u + 1]; e++) { const v = nbr[e]; if (dist[v] < 0) { dist[v] = dist[u] + 1; queue[tail++] = v; } if (dist[v] === dist[u] + 1) sigma[v] += sigma[u]; } }
    for (let q = tail - 1; q > 0; q--) { const v = queue[q]; for (let e = start[v]; e < start[v + 1]; e++) { const u = nbr[e]; if (dist[u] === dist[v] - 1) delta[u] += (sigma[u] / sigma[v]) * (1 + delta[v]); } out[v] += delta[v]; }
  }
  const scale = n > 2 && used ? (n / used) / ((n - 1) * (n - 2)) : 0;
  for (let i = 0; i < n; i++) out[i] *= scale;
  return out;
}

function closeness(g) {
  const out = new Float64Array(g.n);
  for (let s = 0; s < g.n; s++) { const { order, dist } = bfs(g, s); let sum = 0; for (const u of order) sum += dist[u]; const r = order.length - 1; if (sum > 0 && g.n > 1) out[s] = (r / sum) * (r / (g.n - 1)); }
  return out;
}

function pagerank(g, damping = 0.85) {
  const { n, start, nbr, wt } = g; let rank = new Float64Array(n).fill(1 / (n || 1));
  const out = new Float64Array(n); for (let i = 0; i < n; i++) for (let e = start[i]; e < start[i + 1]; e++) out[i] += wt[e];
  for (let it = 0; it < 200; it++) {
    const next = new Float64Array(n); let lost = 0, diff = 0;
    for (let i = 0; i < n; i++) { if (!out[i]) { lost += rank[i]; continue; } for (let e = start[i]; e < start[i + 1]; e++) next[nbr[e]] += (damping * rank[i] * wt[e]) / out[i]; }
    for (let i = 0; i < n; i++) { next[i] += (damping * lost + 1 - damping) / n; diff += Math.abs(next[i] - rank[i]); }
    rank = next; if (diff < 1e-10) break;
  }
  return rank;
}

// ---------- 走訪 ----------
function bfs(g, s, max = Infinity) {
  const dist = new Int32Array(g.n).fill(-1), order = [s]; dist[s] = 0;
  for (let h = 0; h < order.length; h++) { const u = order[h]; if (dist[u] >= max) continue; for (let e = g.start[u]; e < g.start[u + 1]; e++) { const v = g.nbr[e]; if (dist[v] < 0) { dist[v] = dist[u] + 1; order.push(v); } } }
  return { dist, order };
}

export function orphans(nodes, edges) { const g = indexGraph(nodes, edges); return g.ids.filter((_, i) => !degreeOf(g, i)); }

export function components(nodes, edges) {
  const g = indexGraph(nodes, edges), seen = new Uint8Array(g.n), out = [];
  for (let i = 0; i < g.n; i++) if (!seen[i]) { const { order } = bfs(g, i); order.forEach((u) => { seen[u] = 1; }); out.push(order.sort((a, b) => a - b).map((u) => g.ids[u])); }
  return out.sort((a, b) => b.length - a.length || byText(a[0], b[0]));
}

// 局部圖：從一個節點往外走 depth 步，回傳每個節點離它幾步
export function neighborhood(nodes, edges, id, depth = 1) {
  const g = indexGraph(nodes, edges), s = g.at.get(id); if (s === undefined) return new Map();
  const { dist, order } = bfs(g, s, depth); return new Map(order.map((u) => [g.ids[u], dist[u]]));
}

// 兩點之間最短的路。預設不管方向、每條連線算一步；cost(edge) 可以自己定每條連線的距離（要大於 0）
export function shortestPath(nodes, edges, a, b, { directed = false, cost = null } = {}) {
  const known = new Set(nodes.map((n) => n.id)); if (!known.has(a) || !known.has(b)) return null;
  if (a === b) return { ids: [a], edges: [], length: 0 };
  const next = new Map(), link = (u, v, e, c) => { if (!next.has(u)) next.set(u, []); next.get(u).push({ v, e, c }); };
  for (const e of edges) { if (!known.has(e.from) || !known.has(e.to) || e.from === e.to) continue; const c = cost ? +cost(e) : 1; if (!(c > 0)) continue; link(e.from, e.to, e, c); if (!directed || e.directed === false) link(e.to, e.from, e, c); }
  for (const l of next.values()) l.sort((p, q) => p.c - q.c || byText(p.v, q.v));
  const best = new Map([[a, 0]]), via = new Map(), done = new Set(), heap = [[0, a]];
  while (heap.length) {
    const [d, u] = heapPop(heap); if (done.has(u)) continue; done.add(u);
    if (u === b) return trace(via, a, b, d);
    for (const { v, e, c } of next.get(u) || []) if (!done.has(v) && d + c < (best.get(v) ?? Infinity)) { best.set(v, d + c); via.set(v, { u, e }); heapPush(heap, [d + c, v]); }
  }
  return null;
}
function trace(via, a, b, length) { const ids = [b], used = []; for (let v = b; v !== a;) { const { u, e } = via.get(v); ids.unshift(u); used.unshift(e); v = u; } return { ids, edges: used, length }; }
const less = (p, q) => p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);
function heapPush(h, x) { let i = h.push(x) - 1; while (i > 0) { const p = (i - 1) >> 1; if (!less(h[i], h[p])) break; [h[i], h[p]] = [h[p], h[i]]; i = p; } }
function heapPop(h) { const top = h[0], last = h.pop(); if (h.length) { h[0] = last; for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && less(h[l], h[m])) m = l; if (r < h.length && less(h[r], h[m])) m = r; if (m === i) break; [h[i], h[m]] = [h[m], h[i]]; i = m; } } return top; }

// ---------- 橋接節點 ----------
// 一次走訪找出「拿掉就斷開」的節點與連線（Tarjan；用自己的堆疊，圖很深也不會爆）
function cuts(g) {
  const { n, start, nbr } = g, seen = new Int32Array(n).fill(-1), low = new Int32Array(n), size = new Int32Array(n).fill(1), parent = new Int32Array(n).fill(-1), at = start.slice(0, n), split = new Map(), lines = []; let clock = 0;
  for (let root = 0; root < n; root++) {
    if (seen[root] >= 0) continue;
    const stack = [root]; seen[root] = low[root] = clock++;
    while (stack.length) {
      const u = stack[stack.length - 1];
      if (at[u] < start[u + 1]) { const v = nbr[at[u]++]; if (seen[v] < 0) { parent[v] = u; seen[v] = low[v] = clock++; stack.push(v); } else if (v !== parent[u]) low[u] = Math.min(low[u], seen[v]); continue; }
      stack.pop(); const p = parent[u]; if (p < 0) continue;
      size[p] += size[u]; low[p] = Math.min(low[p], low[u]);
      if (low[u] >= seen[p]) { if (!split.has(p)) split.set(p, []); split.get(p).push(size[u]); }
      if (low[u] > seen[p]) lines.push([p, u]);
    }
    const parts = split.get(root); if (parts && parts.length < 2) split.delete(root);
  }
  return { split, lines };
}

export function bridges(nodes, edges, { of = null, limit = 20 } = {}) {
  const g = indexGraph(nodes, edges), group = of || communities(nodes, edges).of, { split, lines } = cuts(g), flow = betweenness(g);
  const compSize = componentSizes(g), out = [];
  for (let i = 0; i < g.n; i++) {
    const own = group.get(g.ids[i]), linked = new Map();
    for (let e = g.start[i]; e < g.start[i + 1]; e++) { const c = group.get(g.ids[g.nbr[e]]); if (inGroup(c)) linked.set(c, (linked.get(c) || 0) + 1); }
    const groups = [...linked.keys()].sort(byText), parts = split.get(i) || [];
    // 只是帶著一兩片葉子的節點不算橋：切開後至少要有兩塊各兩個以上
    const pieces = parts.length ? [...parts, compSize[i] - 1 - parts.reduce((a, b) => a + b, 0)].filter((x) => x >= 2) : [], cut = pieces.length >= 2;
    if (!cut && groups.length < 2) continue;
    out.push({ id: g.ids[i], score: flow[i], cut, groups, own, why: cut ? `拿掉它，圖會斷成 ${pieces.length} 塊` : `連著 ${groups.length} 個不同的群` });
  }
  out.sort((a, b) => b.score - a.score || Number(b.cut) - Number(a.cut) || byText(a.id, b.id));
  return { nodes: out.slice(0, limit), edges: lines.map(([a, b]) => ({ from: g.ids[Math.min(a, b)], to: g.ids[Math.max(a, b)] })).sort((p, q) => byText(p.from, q.from) || byText(p.to, q.to)), cutNodes: [...split.keys()].sort((a, b) => a - b).map((i) => g.ids[i]) };
}
function componentSizes(g) { const out = new Int32Array(g.n), seen = new Uint8Array(g.n); for (let i = 0; i < g.n; i++) if (!seen[i]) { const { order } = bfs(g, i); for (const u of order) { seen[u] = 1; out[u] = order.length; } } return out; }
