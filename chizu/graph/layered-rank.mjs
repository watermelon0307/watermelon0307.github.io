// 分層的第一步：決定每個節點在第幾層。目標是所有連線加起來最短（network simplex），流程看起來才緊湊。
// 每個節點填 v.layer（0 起算）。links 裡 back 的線當作反方向。
export function assignLayers(nodes, links) {
  const at = new Map(nodes.map((v, i) => [v, i])), arcs = mergeArcs(links, at), n = nodes.length;
  const rank = longestPath(n, arcs);
  if (arcs.length) simplex(n, arcs, rank);
  const low = Math.min(...rank);
  for (let i = 0; i < n; i++) rank[i] -= low;
  balance(n, arcs, rank);
  nodes.forEach((v, i) => { v.layer = rank[i]; });
}

function mergeArcs(links, at) {
  const by = new Map();
  for (const l of links) { const a = at.get(l.back ? l.to : l.from), b = at.get(l.back ? l.from : l.to), key = a * at.size + b, old = by.get(key); if (old) old.w += l.weight; else by.set(key, { a, b, w: l.weight }); }
  return [...by.values()];
}

// 起始解：每個節點排在所有上游的下一層
function longestPath(n, arcs) {
  const rank = new Array(n).fill(0), left = new Array(n).fill(0), out = Array.from({ length: n }, () => []), queue = [];
  for (const e of arcs) { left[e.b]++; out[e.a].push(e); }
  for (let i = 0; i < n; i++) if (!left[i]) queue.push(i);
  for (let h = 0; h < queue.length; h++) for (const e of out[queue[h]]) { rank[e.b] = Math.max(rank[e.b], rank[e.a] + 1); if (!--left[e.b]) queue.push(e.b); }
  return rank;
}

// 樹上每砍一條邊，就知道「把其中一邊整塊移一層」會不會讓總長變短；會就換邊，直到都不會
function simplex(n, arcs, rank) {
  const slack = (e) => rank[e.b] - rank[e.a] - 1, tree = tightTree(n, arcs, rank, slack), near = Array.from({ length: n }, () => []);
  for (const e of tree) { near[e.a].push(e); near[e.b].push(e); }
  const pull = new Float64Array(n); for (const e of arcs) { pull[e.a] += e.w; pull[e.b] -= e.w; }
  const sum = new Float64Array(n), order = [], via = new Array(n), first = new Int32Array(n), last = new Int32Array(n);
  for (let round = 0; round < n * 6 + 50; round++) {
    walkTree(near, order, via, first, last);
    sum.set(pull); let worst = -1e-9, leave = -1;
    for (let k = order.length - 1; k > 0; k--) {
      const v = order[k], e = via[v], up = e.a === v ? e.b : e.a, cut = e.a === v ? sum[v] : -sum[v];
      sum[up] += sum[v]; if (cut < worst) { worst = cut; leave = v; }
    }
    if (leave < 0) return;
    const e = via[leave], inside = (v) => first[v] >= first[leave] && first[v] <= last[leave], tailIn = e.a === leave;
    let enter = null; for (const f of arcs) if (inside(f.a) !== inside(f.b) && inside(f.a) !== tailIn && (!enter || slack(f) < slack(enter))) enter = f;
    if (!enter) return;
    const shift = tailIn ? -slack(enter) : slack(enter);      // 整塊平移，讓新的邊剛好差一層
    for (let v = 0; v < n; v++) if (inside(v)) rank[v] += shift;
    for (const v of [e.a, e.b]) near[v] = near[v].filter((x) => x !== e);
    near[enter.a].push(enter); near[enter.b].push(enter);
  }
}

// 只用「剛好差一層」的線長出一棵樹；長不下去就把整棵樹移到剛好碰到下一條線
function tightTree(n, arcs, rank, slack) {
  const inTree = new Uint8Array(n), tree = []; inTree[0] = 1; let count = 1;
  while (count < n) {
    let grew = false, best = null;
    for (const e of arcs) { if (inTree[e.a] === inTree[e.b]) continue; const s = slack(e); if (s === 0) { inTree[e.a] = inTree[e.b] = 1; tree.push(e); count++; grew = true; } else if (!best || s < slack(best)) best = e; }
    if (grew) continue;
    const d = inTree[best.a] ? slack(best) : -slack(best);
    for (let v = 0; v < n; v++) if (inTree[v]) rank[v] += d;
  }
  return tree;
}
function walkTree(near, order, via, first, last) {
  order.length = 0; via[0] = null; const stack = [[0, 0]]; first[0] = 0; order.push(0);
  while (stack.length) {
    const top = stack[stack.length - 1], v = top[0], e = near[v][top[1]++];
    if (!e) { last[v] = order.length - 1; stack.pop(); continue; }
    if (e === via[v]) continue;
    const u = e.a === v ? e.b : e.a; via[u] = e; first[u] = order.length; order.push(u); stack.push([u, 0]);
  }
}

// 放哪一層都一樣長的節點，移到比較空的那一層，圖才不會擠成一條
function balance(n, arcs, rank) {
  const top = Math.max(...rank), count = new Array(top + 1).fill(0), io = new Float64Array(n), lo = new Array(n).fill(0), hi = new Array(n).fill(top), used = new Uint8Array(n);
  for (const r of rank) count[r]++;
  for (const e of arcs) { io[e.a] += e.w; io[e.b] -= e.w; used[e.a] |= 1; used[e.b] |= 2; }
  for (let v = 0; v < n; v++) {
    if (used[v] !== 3 || io[v]) continue;
    lo[v] = 0; hi[v] = top; for (const e of arcs) { if (e.b === v) lo[v] = Math.max(lo[v], rank[e.a] + 1); if (e.a === v) hi[v] = Math.min(hi[v], rank[e.b] - 1); }
    let best = rank[v]; for (let r = lo[v]; r <= hi[v]; r++) if (count[r] + (r === rank[v] ? 0 : 1) < count[best] + (best === rank[v] ? 0 : 1)) best = r;
    count[rank[v]]--; count[best]++; rank[v] = best;
  }
}
