// 力導向模擬：同樣輸入同樣結果、放開後穩穩停下、加減節點時其他的不亂跑、存檔的位置原樣放回、Worker 版和直接算一致。
import test from 'node:test';
import assert from 'node:assert/strict';
import { ForceSim } from '../../chizu/graph/force.mjs';
import { createRunner } from '../../chizu/graph/force-run.mjs';
import { QuadTree, Grid } from '../../chizu/graph/quad.mjs';
import { rng } from '../../chizu/graph/community.mjs';

// 仿知識庫：大小不一的主題群、每群有樞紐、少量跨群、一些孤立的
function vault(n, seed = 1) {
  const r = rng(seed), G = Math.max(3, Math.round(Math.sqrt(n) * 0.55)), lone = Math.round(n * 0.06), by = Array.from({ length: G }, () => []), nodes = [], edges = [], deg = new Array(n).fill(0);
  const link = (a, b) => { if (a !== b) { edges.push({ from: 'n' + a, to: 'n' + b }); deg[a]++; deg[b]++; } };
  for (let i = 0; i < n; i++) { const g = i < n - lone ? Math.min(G - 1, Math.floor(-Math.log(1 - r()) * G * 0.4)) : -1; nodes.push({ id: 'n' + i, ...(g < 0 ? null : { group: g }) }); if (g >= 0) by[g].push(i); }
  for (const list of by) list.forEach((i, k) => { for (let t = 0; k && t < 1 + (r() < 0.6); t++) link(i, list[Math.floor(r() * r() * k)]); });
  for (let i = 0; i < n * 0.1; i++) link(Math.floor(r() * (n - lone)), Math.floor(r() * (n - lone)));
  nodes.forEach((x, i) => { x.r = Math.min(24, 5 + 2.3 * Math.sqrt(deg[i])); });
  return { nodes, edges };
}
const laid = (g, options) => new ForceSim(options).setGraph(g.nodes, g.edges).settle();
const flat = (sim) => [...sim.read(new Float64Array(sim.size * 2))];
const shift = (a, b) => a.map((v, i) => (i % 2 ? 0 : Math.hypot(v - b[i], a[i + 1] - b[i + 1]))).filter((_, i) => i % 2 === 0);
const overlaps = (sim) => { const { x, y, r, n } = sim.body; let worst = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) worst = Math.max(worst, r[i] + r[j] - Math.hypot(x[i] - x[j], y[i] - y[j])); return worst; };

test('同樣的資料與種子，結果一模一樣；換種子就換排法', () => {
  const g = vault(240, 3), a = flat(laid(g)), b = flat(laid(g));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, flat(laid(g, { seed: 2 })));
  assert.ok(a.every(Number.isFinite));
});

test('節點、連線的先後順序不影響排出來的樣子', () => {
  const g = vault(120, 5), a = laid(g).positions(), r = rng(9), mix = (list) => list.map((v) => [r(), v]).sort((p, q) => p[0] - q[0]).map(([, v]) => v);
  // 筆記清單常依修改時間排，每次打開順序都不同：圖不可以跟著變樣
  const nodes = mix(g.nodes), sim = new ForceSim().setGraph(nodes, mix(g.edges)).settle(); assert.deepEqual(sim.positions(), a);
  const xy = sim.read(new Float64Array(sim.size * 2)); nodes.forEach((n, k) => assert.deepEqual({ x: xy[k * 2], y: xy[k * 2 + 1] }, sim.position(n.id), '讀出來的順序要跟傳進去的一樣'));
});

test('會停、不重疊、連在一起的比沒關係的近', () => {
  for (const [n, seed] of [[2, 1], [12, 2], [60, 3], [300, 4]]) {
    const g = vault(n, seed), sim = laid(g), { x, y } = sim.body, d = (a, b) => Math.hypot(x[a] - x[b], y[a] - y[b]);
    assert.equal(sim.settled, true, `${n} 個節點沒有停下來`);
    assert.ok(overlaps(sim) < 1.5, `${n} 個節點有重疊 ${overlaps(sim).toFixed(2)}`);
    if (n < 60) continue;
    const near = g.edges.map((e) => d(sim.at.get(e.from), sim.at.get(e.to))), all = []; for (let i = 0; i < n; i += 3) for (let j = i + 1; j < n; j += 5) all.push(d(i, j));
    const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
    assert.ok(mean(near) < mean(all) * 0.4, `${n}：連線平均 ${mean(near).toFixed(0)}、任兩點平均 ${mean(all).toFixed(0)}`);
  }
});

test('空的、一個、全部孤立、完全重疊、怪資料都不會壞', () => {
  assert.equal(new ForceSim().setGraph([], []).settle().settled, true);
  const one = new ForceSim().setGraph([{ id: 'a' }], []).settle(); assert.ok(Math.hypot(one.position('a').x, one.position('a').y) < 1);
  const lone = laid({ nodes: Array.from({ length: 40 }, (_, i) => ({ id: 'l' + i })), edges: [] }); assert.ok(overlaps(lone) < 1.5);
  const same = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['s' + i, { x: 5, y: 5 }])), pile = new ForceSim().setGraph(Object.keys(same).map((id) => ({ id })), [], { positions: same });
  pile.heatUp(1).settle(); assert.ok(overlaps(pile) < 1.5, '疊在同一點的要分開'); assert.ok(flat(pile).every(Number.isFinite));
  const odd = new ForceSim().setGraph([{ id: 'a', r: NaN }, { id: 'a' }, null, { id: 'b', r: -3 }, { title: '沒有 id' }], [{ from: 'a', to: 'b', weight: NaN }, { from: 'a', to: '不存在' }, { from: 'b', to: 'b' }, { from: 'a', to: 'b' }], { positions: { a: { x: NaN, y: 1 }, b: { x: 'x' } } }).settle();
  assert.equal(odd.size, 2); assert.ok(flat(odd).every(Number.isFinite));
  assert.equal(odd.hold('沒有這個', 1, 1), false); assert.equal(odd.hold('a', NaN, 1), false); assert.equal(odd.release('a'), false); assert.equal(odd.position('沒有'), null);
});

test('固定的節點不動；固定、拖曳、解除都照實回報', () => {
  const g = vault(80, 7), sim = laid(g), at = sim.position('n3');
  sim.pin('n3', at.x + 200, at.y); sim.settle();
  assert.deepEqual(sim.position('n3'), { x: at.x + 200, y: at.y }); assert.equal(sim.isPinned('n3'), true); assert.equal(sim.positions().n3.pinned, true);
  sim.rearrange(5).settle(); assert.deepEqual(sim.position('n3'), { x: at.x + 200, y: at.y }, '重新排版也要留在原位');
  sim.unpin('n3'); sim.settle(); assert.equal(sim.isPinned('n3'), false); assert.equal('pinned' in sim.positions().n3, false);
  const pinned = new ForceSim().setGraph([{ id: 'a', pinned: true }, { id: 'b' }], [{ from: 'a', to: 'b' }], { positions: { a: { x: 30, y: 40 }, b: { x: 31, y: 40 } } }).heatUp().settle();
  assert.deepEqual(pinned.position('a'), { x: 30, y: 40 });
});

test('拖曳：跟著手走，放開後不彈、不抖，很快停下', () => {
  const g = vault(200, 11), sim = laid(g), from = sim.position('n8'), to = { x: from.x + 260, y: from.y - 140 };
  for (let k = 1; k <= 30; k++) { sim.hold('n8', from.x + (260 * k) / 30, from.y - (140 * k) / 30); sim.tick(); const p = sim.position('n8'); assert.ok(Math.hypot(p.x - from.x - (260 * k) / 30, p.y - from.y + (140 * k) / 30) < 1e-9, '要貼著游標'); }
  sim.release('n8');
  const step = []; let prev = flat(sim), rounds = 0;
  while (!sim.settled && rounds < 400) { sim.tick(); const now = flat(sim); step.push(Math.max(...shift(now, prev))); prev = now; rounds++; }
  assert.ok(sim.settled && rounds < 120, `放開後 ${rounds} 輪才停`);
  // 高阻尼：每一輪走的距離一路變小，不會走走停停或來回彈
  const peak = Math.max(...step.slice(0, 12)), late = Math.max(...step.slice(30)), end = sim.position('n8');
  assert.ok(late < peak * 0.25 + 0.05, `三十輪後還在大動：${late.toFixed(2)} 對 ${peak.toFixed(2)}`);
  assert.ok(step[step.length - 1] < 0.06);
  // 連線會把它拉回去一些，但要停在「原位」和「放下的地方」之間，不會衝過頭
  const way = ((end.x - from.x) * (to.x - from.x) + (end.y - from.y) * (to.y - from.y)) / ((to.x - from.x) ** 2 + (to.y - from.y) ** 2); assert.ok(way > 0.1 && way < 1, `停在 ${(way * 100).toFixed(0)}% 的地方`);
});

test('方向不來回：放開後每個節點幾乎只往一個方向走', () => {
  const g = vault(150, 12), sim = laid(g), from = sim.position('n5'); sim.hold('n5', from.x + 180, from.y + 90); sim.tick(20); sim.release('n5');
  let prev = flat(sim), last = null, turns = 0, moves = 0;
  while (!sim.settled) { sim.tick(); const now = flat(sim), d = now.map((v, i) => v - prev[i]); if (last) for (let i = 0; i < d.length; i += 2) { const big = Math.hypot(d[i], d[i + 1]) > 0.15 && Math.hypot(last[i], last[i + 1]) > 0.15; if (big) { moves++; if (d[i] * last[i] + d[i + 1] * last[i + 1] < 0) turns++; } } last = d; prev = now; }
  assert.ok(turns <= moves * 0.01, `${moves} 步裡有 ${turns} 步突然回頭`);
});

test('加節點、減節點：其他的留在附近；內容沒變就完全不動', () => {
  const g = vault(200, 21), sim = laid(g), before = flat(sim);
  sim.setGraph(g.nodes.map((n) => ({ ...n })), g.edges.map((e) => ({ ...e }))); assert.equal(sim.settled, true); assert.deepEqual(flat(sim), before);
  const hub = 'n1', plus = { nodes: [...g.nodes, { id: 'new1' }, { id: 'new2' }], edges: [...g.edges, { from: hub, to: 'new1' }, { from: 'new1', to: 'new2' }] };
  sim.setGraph(plus.nodes, plus.edges);
  const at = sim.position('new1'), h = sim.position(hub); assert.ok(Math.hypot(at.x - h.x, at.y - h.y) < 120, '新節點從鄰居旁邊長出來');
  sim.settle();
  const moved = shift(flat(sim).slice(0, before.length), before).sort((a, b) => a - b);
  assert.ok(moved[Math.floor(moved.length * 0.5)] < 4, `一半以上的節點不該動，中位數 ${moved[100].toFixed(1)}`); assert.ok(moved[moved.length - 1] < 160, `最多移動 ${moved[moved.length - 1].toFixed(0)}`);
  const less = plus.nodes.filter((n) => n.id !== 'n7'), kept = sim.positions(); sim.setGraph(less, plus.edges).settle();
  const after = sim.positions(), far = less.map((n) => Math.hypot(kept[n.id].x - after[n.id].x, kept[n.id].y - after[n.id].y)).sort((a, b) => a - b);
  assert.equal(sim.size, less.length); assert.ok(far[Math.floor(far.length * 0.5)] < 4); assert.ok(far[far.length - 1] < 160);
});

test('存下來的位置原樣放回去，不會重排', () => {
  const g = vault(150, 31), saved = JSON.parse(JSON.stringify(laid(g).positions())), sim = new ForceSim().setGraph(g.nodes, g.edges, { positions: saved });
  assert.equal(sim.settled, true); assert.deepEqual(sim.positions(), saved);
  const map = new ForceSim().setGraph(g.nodes, g.edges, { positions: new Map(Object.entries(saved)) }); assert.deepEqual(map.positions(), saved);
});

test('間距與群聚力：放大間距整張等比例變鬆，開了群聚同一群更靠近', () => {
  const g = vault(160, 41), spread = (s) => { const { x, y, n } = s.body; let sum = 0; for (let i = 0; i < n; i++) sum += Math.hypot(x[i], y[i]); return sum / n; };
  const one = spread(laid(g)), wide = spread(laid(g, { spacing: 1.6 })); assert.ok(wide > one * 1.35 && wide < one * 1.8, `${(wide / one).toFixed(2)} 倍`);
  const tight = (sim) => { const { x, y, group, n } = sim.body, c = new Map(); for (let i = 0; i < n; i++) if (group[i] >= 0) { const v = c.get(group[i]) || [0, 0, 0]; v[0] += x[i]; v[1] += y[i]; v[2]++; c.set(group[i], v); } let s = 0, k = 0; for (let i = 0; i < n; i++) if (group[i] >= 0) { const v = c.get(group[i]); s += Math.hypot(x[i] - v[0] / v[2], y[i] - v[1] / v[2]); k++; } return s / k / spread(sim); };
  assert.ok(tight(laid(g, { cluster: 0.8 })) < tight(laid(g)) * 0.92);
});

test('分批算和一次算完，結果相同', () => {
  const g = vault(300, 51), whole = flat(laid(g)), sim = new ForceSim().setGraph(g.nodes, g.edges); let now = 0, calls = 0;
  while (!sim.settled) { sim.advance(1, Infinity, () => (now += 0.4)); if (++calls > 1e6) assert.fail('停不下來'); }
  assert.deepEqual(flat(sim), whole); assert.ok(calls > 50);
});

test('給畫面用的 createRunner：和直接算一致，拖曳中也不漏訊息，換資料不會收到舊結果', () => {
  const g = vault(100, 61), frames = [], run = createRunner({ worker: false, onFrame: (f) => frames.push(f) });
  run.load(g.nodes, g.edges); assert.equal(run.mode, 'main');
  let k = 0; while (!run.settled && k++ < 5000) run.pump(16.7);
  assert.ok(run.ready && run.settled); assert.deepEqual([...run.xy], [...laid(g).read()]);
  run.hold('n2', 300, 300); run.pump(16.7); const i = run.ids.indexOf('n2'); assert.deepEqual([run.xy[i * 2], run.xy[i * 2 + 1]], [300, 300]);
  run.release('n2', { pin: true }); while (!run.settled) run.pump(16.7); assert.deepEqual([run.xy[i * 2], run.xy[i * 2 + 1]], [300, 300]);
  const n = frames.length; run.pump(16.7); assert.equal(frames.length, n, '停下來之後不再送畫面');
  run.load(g.nodes.slice(0, 10), []); run.receive({ gen: 1, xy: new Float32Array(200), ready: true, settled: true }); assert.equal(run.ids.length, 10); assert.equal(run.ready, false, '上一份資料的結果要丟掉');
  run.destroy(); run.pump(16.7);
});

test('四叉樹的斥力和逐一硬算幾乎一樣；鄰近格不漏人', () => {
  const r = rng(71), n = 600, x = Float64Array.from({ length: n }, () => (r() - 0.5) * 900 + (r() < 0.3 ? 700 : 0)), y = Float64Array.from({ length: n }, () => (r() - 0.5) * 700), q = Float64Array.from({ length: n }, () => 40 + r() * 200), tree = new QuadTree(); tree.build(x, y, q, n);
  let bad = 0, size = 0;
  for (let i = 0; i < n; i += 7) {
    const fx = new Float64Array(n), fy = new Float64Array(n); tree.repel(i, x, y, q, fx, fy, 0.81, 36); let ex = 0, ey = 0;
    for (let j = 0; j < n; j++) { if (j === i) continue; const dx = x[i] - x[j], dy = y[i] - y[j], d2 = Math.max(36, dx * dx + dy * dy); ex += (dx * q[j]) / d2; ey += (dy * q[j]) / d2; }
    bad += Math.hypot(fx[i] - ex, fy[i] - ey); size += Math.hypot(ex, ey);
  }
  assert.ok(bad / size < 0.04, `平均誤差 ${((bad / size) * 100).toFixed(1)}%`);
  const grid = new Grid(); grid.build(x, y, n, 48);
  for (let k = 0; k < 40; k++) { const cx = (r() - 0.5) * 1200, cy = (r() - 0.5) * 800, got = new Set(); grid.each(cx - 48, cy - 48, cx + 48, cy + 48, (i) => got.add(i)); for (let i = 0; i < n; i++) if (Math.abs(x[i] - cx) <= 48 && Math.abs(y[i] - cy) <= 48) assert.ok(got.has(i)); }
});

test('5,000 個節點：排得完，拖曳時每一輪遠低於一格畫面', () => {
  const g = vault(5000, 81), t0 = performance.now(), sim = new ForceSim().setGraph(g.nodes, g.edges).settle(), whole = performance.now() - t0;
  assert.ok(sim.settled && flat(sim).every(Number.isFinite)); assert.ok(whole < 20000, `第一次排版 ${whole.toFixed(0)} ms`);
  const p = sim.position('n20'); sim.hold('n20', p.x, p.y); const t1 = performance.now(); for (let k = 1; k <= 60; k++) { sim.hold('n20', p.x + k * 3, p.y); sim.tick(); }
  const each = (performance.now() - t1) / 60; assert.ok(each < 16, `拖曳每一輪 ${each.toFixed(1)} ms`);
});
