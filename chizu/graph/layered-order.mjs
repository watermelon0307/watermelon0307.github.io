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
  if (list.length < 2) return;
  const free = [], up = side === 'up';
  for (const v of list) {
    const edges = v[side];
    if (!edges.length) continue;
    let want;
    if (edges.length === 1) {
      const s = edges[0];
      want = up ? s.a.pos + s.pa : s.b.pos + s.pb;
    } else {
      const near = edges.map(s => up ? s.a.pos + s.pa : s.b.pos + s.pb);
      if (near.length > 2) near.sort((a, b) => a - b);
      want = middle(near);
    }
    free.push({ v, want });
  }
  free.sort((a, b) => a.want - b.want || (tilt ? b.v.pos - a.v.pos : a.v.pos - b.v.pos));
  for (let i = 0, k = 0; i < list.length; i++) {
    if (list[i][side].length) list[i] = free[k++].v;
    list[i].pos = i;
  }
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
      const v = list[i], w = list[i + 1];
      if (swapGain(v, w) > 0) { list[i] = w; list[i + 1] = v; w.pos = i; v.pos = i + 1; better = true; }
    }
  }
}
// 相鄰兩點只有彼此的連線需要比較。一次計算兩種順序的差值，保留相同端點的容差。
function swapGain(v, w) {
  let gain = 0;
  for (const s of v.up) {
    const x = s.a.pos + s.pa;
    for (const t of w.up) {
      const y = t.a.pos + t.pa;
      if (x > y + 1e-9) gain++;
      else if (y > x + 1e-9) gain--;
    }
  }
  for (const s of v.down) {
    const x = s.b.pos + s.pb;
    for (const t of w.down) {
      const y = t.b.pos + t.pb;
      if (x > y + 1e-9) gain++;
      else if (y > x + 1e-9) gain--;
    }
  }
  return gain;
}

// 上端相同的線按下端從小到大排，彼此不算交叉。合併排序只計算嚴格的逆序對，
// 避免每一層每一輪都建立端點集合、排名表和累加樹。兩個陣列在各層間重用。
function inversions(a, temp, start, end) {
  if (end - start <= 16) {
    let n = 0;
    for (let i = start + 1; i < end; i++) {
      const x = a[i];
      let j = i;
      while (j > start && x < a[j - 1]) { a[j] = a[j - 1]; j--; }
      a[j] = x;
      n += i - j;
    }
    return n;
  }
  const mid = (start + end) >> 1;
  let n = inversions(a, temp, start, mid) + inversions(a, temp, mid, end);
  if (a[mid - 1] <= a[mid]) return n;
  for (let i = start; i < mid; i++) temp[i] = a[i];
  let i = start, j = mid;
  for (let k = start; i < mid; k++) {
    if (j === end || temp[i] <= a[j]) a[k] = temp[i++];
    else { a[k] = a[j++]; n += mid - i; }
  }
  return n;
}

export function countCrossings(layers) {
  const low = [], temp = [], segs = [];
  let total = 0;
  for (const list of layers) {
    let size = 0;
    for (const v of list) {
      for (const s of v.down) {
        const edge = segs[size] || (segs[size] = {});
        edge.top = v.pos + s.pa;
        edge.low = s.b.pos + s.pb;
        size++;
      }
    }
    if (size < 2) continue;
    segs.length = size;
    segs.sort((a, b) => a.top - b.top || a.low - b.low);
    for (let i = 0; i < size; i++) low[i] = segs[i].low;
    total += inversions(low, temp, 0, size);
  }
  return total;
}
