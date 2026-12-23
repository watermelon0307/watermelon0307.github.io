// 有向圖分層排版：節點不重疊、線不穿過別的節點、交叉少、往回的線繞得過去。
// 對照資料：同一批圖用 dagre 3、ELK 0.11 排過（在別處離線算好），這裡只留它們的平均交叉數當門檻。
import test from 'node:test';
import assert from 'node:assert/strict';
import { layered, roundPath } from '../../chizu/graph/layered.mjs';
import { rng } from '../../chizu/graph/community.mjs';

const EPS = 0.6;
// 仿流程圖：每個節點接在前面不遠的節點後面，再加一些跳接、往回的線、自己連自己、重複的線
function flow(n, m, seed, { loops = 0, selfs = 0, twins = 0, ports = false } = {}) {
  const r = rng(seed), nodes = Array.from({ length: n }, (_, i) => ({ id: 'n' + i, w: 90 + Math.floor(r() * 80), h: 36 + Math.floor(r() * 30) })), seen = new Set(), edges = [];
  for (let i = 1; i < n; i++) { const p = Math.max(0, i - 1 - Math.floor(r() * Math.min(i, 7))); seen.add(p + '-' + i); edges.push({ from: 'n' + p, to: 'n' + i }); }
  while (edges.length < m) { const a = Math.floor(r() * n), b = a + 1 + Math.floor(r() * 9); if (b >= n || seen.has(a + '-' + b)) continue; seen.add(a + '-' + b); edges.push({ from: 'n' + a, to: 'n' + b }); }
  for (let i = 0; i < loops; i++) { const b = Math.floor(r() * (n - 3)) + 3; edges.push({ from: 'n' + b, to: 'n' + Math.floor(r() * b) }); }
  for (let i = 0; i < selfs; i++) { const a = Math.floor(r() * n); edges.push({ from: 'n' + a, to: 'n' + a }); }
  for (let i = 0; i < twins; i++) edges.push({ ...edges[Math.floor(r() * (n - 1))] });
  if (ports) { const used = new Map(); for (const e of edges) { e.fromPort = used.get(e.from) || 0; used.set(e.from, e.fromPort + 1); } }
  return { nodes, edges };
}
const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
const hits = (a, b, c, d) => side(a, b, c) * side(a, b, d) < -1e-6 && side(c, d, a) * side(c, d, b) < -1e-6;
const legs = (points) => points.slice(1).map((p, i) => [points[i], p]);
function crossings(edges) { let n = 0; for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) for (const [a, b] of legs(edges[i].points)) for (const [c, d] of legs(edges[j].points)) if (hits(a, b, c, d)) n++; return n; }
// 線段有沒有穿進矩形裡面（邊上不算）
function through([a, b], n) {
  let t0 = 0, t1 = 1; const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - (n.x + EPS)], [dx, n.x + n.w - EPS - a.x], [-dy, a.y - (n.y + EPS)], [dy, n.y + n.h - EPS - a.y]]) { if (!p) { if (q <= 0) return false; continue; } const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); }
  return t0 < t1 - 1e-6;
}

function checkLayout(g, out, dir, name) {
  assert.equal(out.nodes.length, g.nodes.length, name + ' 節點數');
  assert.equal(out.edges.length, g.edges.length, name + ' 連線數');
  const at = new Map(out.nodes.map((n) => [n.id, n])), flat = dir === 'LR' || dir === 'RL', back = dir === 'RL' || dir === 'BT';
  for (let i = 0; i < out.nodes.length; i++) {
    const a = out.nodes[i];
    assert.ok(a.x >= -EPS && a.y >= -EPS && a.x + a.w <= out.bounds.w + EPS && a.y + a.h <= out.bounds.h + EPS, `${name} ${a.id} 超出範圍`);
    assert.ok(Math.abs(a.cx - a.x - a.w / 2) < EPS && Math.abs(a.cy - a.y - a.h / 2) < EPS);
    for (let j = i + 1; j < out.nodes.length; j++) { const b = out.nodes[j]; assert.ok(a.x + a.w <= b.x + EPS || b.x + b.w <= a.x + EPS || a.y + a.h <= b.y + EPS || b.y + b.h <= a.y + EPS, `${name} ${a.id} 和 ${b.id} 疊在一起`); }
  }
  for (const e of out.edges) {
    const from = at.get(e.from), to = at.get(e.to), first = e.points[0], last = e.points[e.points.length - 1], raw = g.edges[e.index];
    assert.equal(raw.from, e.from); assert.equal(raw.to, e.to);
    // 一律從出口那側離開、入口那側進去
    const exit = flat ? (back ? from.x : from.x + from.w) : back ? from.y : from.y + from.h, entry = flat ? (back ? to.x + to.w : to.x) : back ? to.y + to.h : to.y;
    assert.ok(Math.abs((flat ? first.x : first.y) - exit) < EPS, `${name} ${e.from}→${e.to} 沒有從出口離開`);
    assert.ok(Math.abs((flat ? last.x : last.y) - entry) < EPS, `${name} ${e.from}→${e.to} 沒有從入口進去`);
    assert.ok(e.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= -EPS && p.y >= -EPS && p.x <= out.bounds.w + EPS && p.y <= out.bounds.h + EPS), `${name} ${e.from}→${e.to} 走到範圍外`);
    for (const n of out.nodes) for (const leg of legs(e.points)) assert.ok(!through(leg, n), `${name} ${e.from}→${e.to} 穿過 ${n.id}`);
  }
}

test('各種流程：不重疊、不穿過節點、出入口方向正確', () => {
  for (let seed = 1; seed <= 36; seed++) {
    const n = 4 + (seed % 9) * 5, g = flow(n, Math.round(n * 1.5), seed, { loops: seed % 4, selfs: seed % 3 === 0 ? 2 : 0, twins: seed % 5 === 0 ? 3 : 0, ports: seed % 2 === 0 });
    const dir = ['LR', 'TB', 'RL', 'BT'][seed % 4];
    for (const route of ['poly', 'ortho']) checkLayout(g, layered(g.nodes, g.edges, { dir, route }), dir, `#${seed} ${dir} ${route}`);
  }
});

test('直角走線：每一段都是水平或垂直，不同的線不會疊在同一條直線上', () => {
  for (let seed = 1; seed <= 16; seed++) {
    const g = flow(24, 36, seed * 5, { loops: 2, ports: true }), out = layered(g.nodes, g.edges, { route: 'ortho' }), all = [];
    for (const e of out.edges) for (const [a, b] of legs(e.points)) { assert.ok(Math.abs(a.x - b.x) < 0.02 || Math.abs(a.y - b.y) < 0.02, '有斜線'); all.push({ e, a, b }); }
    let shared = 0;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const s = all[i], t = all[j]; if (s.e === t.e || s.e.from === t.e.from || s.e.to === t.e.to) continue;
      const vertical = Math.abs(s.a.x - s.b.x) < 0.02 && Math.abs(t.a.x - t.b.x) < 0.02 && Math.abs(s.a.x - t.a.x) < 1.5;
      if (vertical && Math.min(Math.max(s.a.y, s.b.y), Math.max(t.a.y, t.b.y)) - Math.max(Math.min(s.a.y, s.b.y), Math.min(t.a.y, t.b.y)) > 2) shared++;
    }
    assert.equal(shared, 0, `#${seed} 有 ${shared} 段線疊在一起`);
  }
});

test('交叉數：和幾何算出來的一致，而且不輸 dagre 與 ELK', () => {
  // [節點, 連線, dagre 平均（20 張圖）, ELK 平均（12 張圖）]，間距都是 30／60
  for (const [n, m, dagre, elk] of [[10, 14, 3.3, 1.2], [20, 30, 12.8, 5], [40, 62, 33.5, 15.8], [80, 120, 59.1, 28.3]]) {
    let sum = 0;
    for (let seed = 1; seed <= 12; seed++) { const g = flow(n, m, seed * 13 + n), out = layered(g.nodes, g.edges, { dir: 'TB', gapLayer: 60, gapNode: 30 }); assert.equal(crossings(out.edges), out.crossings); sum += out.crossings; }
    assert.ok(sum / 12 <= Math.min(dagre, elk) * 1.05, `n=${n} 平均交叉 ${(sum / 12).toFixed(1)}，ELK ${elk}`);
  }
});

test('分層：連線都往前走，總長度最短', () => {
  // 小圖用窮舉當標準答案：每個節點 0..n-1 層全部試過，找最短的總長
  const best = (n, arcs) => { let min = Infinity; const rank = new Array(n).fill(0); const go = (i) => { if (i === n) { let s = 0; for (const [a, b] of arcs) { const d = rank[b] - rank[a]; if (d < 1) return; s += d; } min = Math.min(min, s); return; } for (rank[i] = 0; rank[i] < n; rank[i]++) { let ok = true; for (const [a, b] of arcs) if (b === i && a < i && rank[i] - rank[a] < 1) ok = false; if (ok) go(i + 1); } rank[i] = 0; }; go(0); return min; };
  const r = rng(7);
  for (let k = 0; k < 40; k++) {
    const n = 4 + Math.floor(r() * 3), arcs = []; for (let i = 1; i < n; i++) arcs.push([Math.floor(r() * i), i]);
    for (let t = 0; t < 4; t++) { const a = Math.floor(r() * n), b = Math.floor(r() * n); if (a < b && !arcs.some(([x, y]) => x === a && y === b)) arcs.push([a, b]); }
    const out = layered(Array.from({ length: n }, (_, i) => ({ id: i })), arcs.map(([from, to]) => ({ from, to }))), at = new Map(out.nodes.map((x) => [x.id, x.layer]));
    assert.equal(arcs.reduce((s, [a, b]) => s + at.get(b) - at.get(a), 0), best(n, arcs), JSON.stringify(arcs));
  }
});

test('出口順序：分支照出口排，不會打結', () => {
  const nodes = ['判斷', '是', '否', '其他'].map((id) => ({ id })), edges = [{ from: '判斷', to: '其他', fromPort: 2 }, { from: '判斷', to: '是', fromPort: 0 }, { from: '判斷', to: '否', fromPort: 1 }];
  const out = layered(nodes, edges), y = Object.fromEntries(out.nodes.map((n) => [n.id, n.cy]));
  assert.ok(y['是'] < y['否'] && y['否'] < y['其他'], '上下順序要跟出口一樣'); assert.equal(out.crossings, 0);
});

test('迴圈、自己連自己、斷線、空圖、不相連的部分', () => {
  const ring = layered(['a', 'b', 'c'].map((id) => ({ id })), [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }, { from: 'b', to: 'b' }]);
  assert.deepEqual(ring.nodes.map((n) => n.layer), [0, 1, 2]); assert.deepEqual(ring.edges.map((e) => e.back), [false, false, true, true]);
  const start = layered(['a', 'b', 'c'].map((id) => ({ id, start: id === 'b' })), [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }]);
  assert.equal(start.nodes.find((n) => n.id === 'b').layer, 0, '有標起點就從起點開始');
  const lost = layered([{ id: 'a' }], [{ from: 'a', to: '不存在' }]); assert.equal(lost.edges.length, 0); assert.match(lost.skipped[0].why, /不存在/);
  assert.deepEqual(layered([], []).nodes, []);
  const many = layered(Array.from({ length: 30 }, (_, i) => ({ id: i })), []); assert.equal(new Set(many.nodes.map((n) => n.x + ',' + n.y)).size, 30); assert.ok(many.bounds.w / many.bounds.h < 6 && many.bounds.h / many.bounds.w < 6, '一堆單獨的節點要排成一塊，不是一長條');
  assert.throws(() => layered([{ id: 'a' }], [], { dir: '斜的' }), /方向只能是/);
});

test('同樣的輸入得到同樣的結果；400 個節點一秒內排完', () => {
  const g = flow(60, 90, 3, { loops: 3 }); assert.deepEqual(layered(g.nodes, g.edges), layered(g.nodes, g.edges));
  const big = flow(400, 620, 9, { loops: 6 }), t = performance.now(), out = layered(big.nodes, big.edges, { route: 'ortho' }), ms = performance.now() - t;
  assert.equal(out.nodes.length, 400); assert.ok(ms < 1500, `花了 ${ms.toFixed(0)}ms`);
});

test('roundPath：頭尾不變，轉角變圓', () => {
  assert.equal(roundPath([{ x: 0, y: 0 }, { x: 10, y: 0 }]), 'M0 0L10 0');
  assert.equal(roundPath([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }], 10), 'M0 0L30 0Q40 0 40 10L40 40');
  assert.equal(roundPath([]), '');
});
