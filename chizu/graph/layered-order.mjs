// 分層的第二步：同一層裡誰在前、誰在後，讓交叉最少。
// 做法是上下來回掃，每個節點靠向鄰居的中間（中位數），再把相鄰兩個試著對調；從幾種起始順序出發，留下最好的。
export function orderLayers(layers) {
  const starts = [layers.map((l) => l.slice()), dive(layers, 'down'), dive(layers, 'up')];
  let best = null;
  for (const start of starts) {
    const got = sweep(start, best?.cross ?? Infinity);
    if (!best || got.cross < best.cross) best = got;
    if (!best.cross) break;
  }
  best.order.forEach((list, k) => { layers[k].splice(0, layers[k].length, ...list); });
  number(layers);
}
const number = (layers) => { for (const list of layers) list.forEach((v, i) => { v.pos = i; }); };

// 起始順序：從最上層（或最下層）一路往下走，先碰到的先排
function dive(layers, way) {
  const out = layers.map(() => []), seen = new Set(), from = way === 'down' ? layers : [...layers].reverse();
  const visit = (root) => {
    const stack = [root];
    while (stack.length) {
      const v = stack.pop(); if (seen.has(v)) continue;
      seen.add(v); out[v.layer].push(v);
      const next = way === 'down' ? [...v.down].sort((s, t) => s.pa - t.pa).map((s) => s.b) : v.up.map((s) => s.a);
      for (let i = next.length - 1; i >= 0; i--) if (!seen.has(next[i])) stack.push(next[i]);
    }
  };
  for (const list of from) list.forEach(visit);
  return out;
}

function sweep(order, goal) {
  number(order);
  let best = { order: order.map((l) => l.slice()), cross: countCrossings(order) }, stale = 0;
  for (let round = 0; round < 28 && stale < 5 && best.cross; round++) {
    const down = round % 2 === 0;
    for (let k = down ? 1 : order.length - 2; down ? k < order.length : k >= 0; k += down ? 1 : -1) settle(order[k], down ? 'up' : 'down', round % 4 > 1);
    swapNeighbors(order);
    const cross = countCrossings(order);
    if (cross < best.cross) { best = { order: order.map((l) => l.slice()), cross }; stale = 0; } else stale++;
    if (stale > 2 && best.cross > goal * 1.6) break;      // 已經比別的起點差很多，不用再試
  }
  return best;
}

// 每個節點的理想位置＝上一層（或下一層）鄰居的中位數；沒有鄰居的留在原位
function settle(list, side, tilt) {
  const want = new Map();
  for (const v of list) { const near = v[side].map((s) => (side === 'up' ? s.a.pos + s.pa : s.b.pos + s.pb)).sort((a, b) => a - b); if (near.length) want.set(v, middle(near)); }
  const free = list.filter((v) => want.has(v)).sort((a, b) => want.get(a) - want.get(b) || (tilt ? b.pos - a.pos : a.pos - b.pos));
  let k = 0; const next = list.map((v) => (want.has(v) ? free[k++] : v));
  next.forEach((v, i) => { v.pos = i; list[i] = v; });
}
function middle(p) {
  const m = p.length >> 1; if (p.length % 2) return p[m]; if (p.length === 2) return (p[0] + p[1]) / 2;
  const left = p[m - 1] - p[0], right = p[p.length - 1] - p[m]; return left + right ? (p[m - 1] * right + p[m] * left) / (left + right) : (p[m - 1] + p[m]) / 2;
}

// 相鄰兩個對調會不會更好？會就換，換到沒有進步為止
function swapNeighbors(order) {
  for (let again = 0, better = true; better && again < 12; again++) {
    better = false;
    for (const list of order) for (let i = 0; i + 1 < list.length; i++) {
      const v = list[i], w = list[i + 1], now = pairCross(v, w), then = pairCross(w, v);
      if (then < now) { list[i] = w; list[i + 1] = v; w.pos = i; v.pos = i + 1; better = true; }
    }
  }
}
// v 在 w 左邊時，兩者的線彼此交叉幾次
function pairCross(v, w) {
  const count = (a, b, at) => { let c = 0; for (const s of a) for (const t of b) if (at(s) > at(t) + 1e-9) c++; return c; };
  return count(v.up, w.up, (s) => s.a.pos + s.pa) + count(v.down, w.down, (s) => s.b.pos + s.pb);
}

// 總交叉數。照上端排好後，下端的「逆序對」就是交叉（用累加樹算，線很多也快）
export function countCrossings(layers) {
  let total = 0;
  for (const list of layers) {
    const segs = list.flatMap((v) => v.down.map((s) => ({ top: v.pos + s.pa, low: s.b.pos + s.pb }))).sort((a, b) => a.top - b.top || a.low - b.low); if (segs.length < 2) continue;
    const slots = [...new Set(segs.map((s) => s.low))].sort((a, b) => a - b), at = new Map(slots.map((v, i) => [v, i])), tree = new Int32Array(slots.length + 1); let seen = 0;
    for (let i = 0; i < segs.length;) {
      let j = i; while (j < segs.length && segs[j].top === segs[i].top) j++;      // 同一個出口出來的線不算互相交叉
      for (let k = i; k < j; k++) { let below = 0; for (let t = at.get(segs[k].low) + 1; t > 0; t -= t & -t) below += tree[t]; total += seen - below; }
      for (let k = i; k < j; k++) { for (let t = at.get(segs[k].low) + 1; t < tree.length; t += t & -t) tree[t]++; seen++; }
      i = j;
    }
  }
  return total;
}
