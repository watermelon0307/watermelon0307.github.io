// 分層的第三步：順序定了以後，決定每個節點的橫向位置（Brandes–Köpf）。
// 從「靠左上、靠右上、靠左下、靠右下」各排一次，取中間值：長的線會是直的，上下對齊，左右又平均。
// 每個節點填 v.x（中心），最左邊從 0 開始。
export function placeAcross(layers, o) {
  const bad = markConflicts(layers), runs = [];
  for (const way of ['up', 'down']) for (const lean of [1, -1]) runs.push(align(layers, bad, way, lean, o));
  const span = (xs) => { let a = Infinity, b = -Infinity; for (const [v, x] of xs) { a = Math.min(a, x - v.w / 2); b = Math.max(b, x + v.w / 2); } return [a, b]; };
  const spans = runs.map((r) => span(r.xs)), tight = spans.reduce((m, s, i) => (s[1] - s[0] < spans[m][1] - spans[m][0] ? i : m), 0);
  runs.forEach((r, i) => { r.shift = r.lean > 0 ? spans[tight][0] - spans[i][0] : spans[tight][1] - spans[i][1]; });
  let left = Infinity;
  for (const list of layers) for (const v of list) { const four = runs.map((r) => r.xs.get(v) + r.shift).sort((a, b) => a - b); v.x = (four[1] + four[2]) / 2; left = Math.min(left, v.x - v.w / 2); }
  for (const list of layers) for (const v of list) v.x = Math.round((v.x - left) * 10) / 10;
}

const spacing = (a, b, o) => (a.w + b.w) / 2 + (a.real && b.real ? o.gapNode : a.real || b.real ? o.gapNode * 0.75 : Math.max(12, o.gapNode * 0.5));

// 長線的中段（兩端都是佔位點）和別的線交叉時，讓別的線歪，長線保持直
function markConflicts(layers) {
  const bad = new Set(), inner = (s) => !s.a.real && !s.b.real;
  for (const list of layers) {
    const segs = list.flatMap((v) => v.down), straight = segs.filter(inner); if (!straight.length) continue;
    for (const s of segs) if (!inner(s) && straight.some((t) => (s.a.pos - t.a.pos) * (s.b.pos - t.b.pos) < 0)) bad.add(s);
  }
  return bad;
}

function align(layers, bad, way, lean, o) {
  const root = new Map(), next = new Map(), rows = way === 'up' ? layers : [...layers].reverse(), seq = (list) => (lean > 0 ? list : [...list].reverse()), rank = (v) => v.pos * lean;
  for (const list of layers) for (const v of list) { root.set(v, v); next.set(v, v); }
  for (const list of rows) {                       // 每個節點跟中間那個鄰居對齊成一直排
    let taken = -Infinity;
    for (const v of seq(list)) {
      const near = v[way].map((s) => ({ s, u: way === 'up' ? s.a : s.b })).sort((p, q) => rank(p.u) - rank(q.u)); if (!near.length) continue;
      const m = (near.length - 1) / 2;
      for (let i = Math.floor(m); i <= Math.ceil(m); i++) {
        const { s, u } = near[i]; if (next.get(v) !== v || rank(u) <= taken || bad.has(s)) continue;
        next.set(u, v); root.set(v, root.get(u)); next.set(v, root.get(v)); taken = rank(u);
      }
    }
  }
  return { lean, xs: compact(layers, root, lean, o) };
}

// 一直排當成一塊，塊與塊之間保持最小距離：先全部往左靠，再把空出來的補回去
function compact(layers, root, lean, o) {
  const after = new Map(), before = new Map(), blocks = [];
  const add = (m, a, b, d) => { if (!m.has(a)) m.set(a, new Map()); m.get(a).set(b, Math.max(m.get(a).get(b) || 0, d)); };
  for (const list of layers) {
    const row = lean > 0 ? list : [...list].reverse();
    row.forEach((v, i) => { if (root.get(v) === v) blocks.push(v); if (i) { const a = root.get(row[i - 1]), b = root.get(v), d = spacing(row[i - 1], v, o); add(after, a, b, d); add(before, b, a, d); } });
  }
  const order = topo(blocks, after, before), x = new Map();
  for (const b of order) { let at = 0; for (const [a, d] of before.get(b) || []) at = Math.max(at, x.get(a) + d); x.set(b, at); }
  for (const b of order.reverse()) { let most = Infinity; for (const [c, d] of after.get(b) || []) most = Math.min(most, x.get(c) - d); if (most !== Infinity) x.set(b, Math.max(x.get(b), most)); }
  const out = new Map(); for (const list of layers) for (const v of list) out.set(v, x.get(root.get(v)) * lean);
  return out;
}
function topo(blocks, after, before) {
  const left = new Map(blocks.map((b) => [b, before.get(b)?.size || 0])), queue = blocks.filter((b) => !left.get(b));
  for (let h = 0; h < queue.length; h++) for (const c of after.get(queue[h])?.keys() || []) { left.set(c, left.get(c) - 1); if (!left.get(c)) queue.push(c); }
  return queue;
}
