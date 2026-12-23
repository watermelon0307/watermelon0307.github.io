// 樹狀八種結構與格狀、圓形、同心圓：不重疊、方向對、收合的藏得乾淨、父子連得上。
import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutTree, STRUCTURES, grid, circle, concentric, toTree, rim, boundsOf } from '../../chizu/graph/layout.mjs';
import { rng } from '../../chizu/graph/community.mjs';

const EPS = 0.5;
// 大小不一的亂數樹：有的很深、有的很寬、文字長短差很多
function tree(n, seed, { deep = 0.5, fold = 0 } = {}) {
  const r = rng(seed), make = (id) => ({ id: 't' + id, w: 40 + Math.floor(r() * r() * 260), h: 26 + Math.floor(r() * 3) * 21, children: [] }), root = make(0), all = [root];
  for (let i = 1; i < n; i++) { const p = r() < deep ? all[Math.floor(all.length * (0.5 + r() * 0.5))] : all[Math.floor(r() * Math.min(all.length, 8))], c = make(i); p.children.push(c); all.push(c); }
  for (const v of all) if (v !== root && v.children.length && r() < fold) v.collapsed = true;
  return root;
}
const walk = (n, fn, parent = null) => { fn(n, parent); if (!n.collapsed) for (const c of n.children) walk(c, fn, n); };
const under = (n) => n.children.reduce((s, c) => s + 1 + under(c), 0);
const apart = (a, b) => a.x + a.w <= b.x + EPS || b.x + b.w <= a.x + EPS || a.y + a.h <= b.y + EPS || b.y + b.h <= a.y + EPS;
function noOverlap(nodes, name) { for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) assert.ok(apart(nodes[i], nodes[j]), `${name}：${nodes[i].id} 和 ${nodes[j].id} 疊在一起`); }
// 點有沒有落在框的邊上（或裡面一點點）
const touches = (p, n, slack = 1) => p.x >= n.x - slack && p.x <= n.x + n.w + slack && p.y >= n.y - slack && p.y <= n.y + n.h + slack;

test('八種結構：每個節點都在、不重疊、在範圍內、連線接得上父子', () => {
  for (const structure of STRUCTURES) for (let seed = 1; seed <= 14; seed++) {
    const root = tree([1, 2, 6, 15, 40, 90, 160][seed % 7], seed, { deep: (seed % 3) / 2.5, fold: seed % 4 === 0 ? 0.3 : 0 }), out = layoutTree(root, { structure, dir: seed % 2 ? 'h' : 'v', head: seed % 5 ? 'right' : 'left' }), name = `${structure} #${seed}`;
    const want = []; walk(root, (n, p) => want.push([n.id, p?.id ?? null, n.collapsed ? under(n) : 0]));
    assert.deepEqual(out.nodes.map((n) => [n.id, n.parent, n.hidden]).sort(), want.sort(), name + ' 少了或多了節點'); noOverlap(out.nodes, name);
    const at = new Map(out.nodes.map((n) => [n.id, n])), b = out.bounds; assert.ok(Math.abs(at.get('t0').cx) < EPS && Math.abs(at.get('t0').cy) < EPS, name + ' 根節點要在原點');
    for (const n of out.nodes) assert.ok(n.x >= b.x - EPS && n.y >= b.y - EPS && n.x + n.w <= b.x + b.w + EPS && n.y + n.h <= b.y + b.h + EPS, name + ' 超出範圍');
    assert.equal(out.edges.length, out.nodes.length - 1);
    for (const e of out.edges) { const to = at.get(e.to), last = e.points[e.points.length - 1]; assert.equal(to.parent, e.from); assert.ok(e.points.length >= 2 && e.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)), name); assert.ok(touches(last, to), `${name} 線沒有接到 ${e.to}`); if (structure !== 'fishbone' && structure !== 'timeline') assert.ok(touches(e.points[0], at.get(e.from)), `${name} 線沒有從 ${e.from} 出發`); }
  }
});

test('方向：向右都在父節點右邊，組織圖同一層對齊，左右對稱兩邊差不多高', () => {
  const root = tree(70, 5), at = (out) => new Map(out.nodes.map((n) => [n.id, n])), right = layoutTree(root, { structure: 'right' }), m = at(right);
  for (const n of right.nodes) if (n.parent) { const p = m.get(n.parent); assert.ok(n.x >= p.x + p.w + 20, `${n.id} 沒有在父節點右邊`); assert.equal(n.side, 'right'); }
  const left = layoutTree(root, { structure: 'left' }), l = at(left); for (const n of right.nodes) { assert.ok(Math.abs(l.get(n.id).cx + n.cx) < EPS); assert.ok(Math.abs(l.get(n.id).cy - n.cy) < EPS); }
  const few = { id: 'r', w: 100, h: 40, children: [0, 1, 2].map((i) => ({ id: 'a' + i, w: 90, h: 30, children: [0, 1].map((j) => ({ id: `a${i}${j}`, w: 60 + j * 40, h: 30, children: [] })) })) };
  const org = layoutTree(few, { structure: 'org' }); for (const d of [1, 2]) { const tops = org.nodes.filter((n) => n.depth === d).map((n) => Math.round(n.y)); assert.equal(new Set(tops).size, 1, '同一層要對齊'); } assert.ok(org.nodes.every((n) => !n.parent || n.side === 'down'));
  const both = layoutTree(tree(90, 9, { deep: 0.2 }), { structure: 'both' }), tall = (s) => { const list = both.nodes.filter((n) => n.side === s); return list.length ? Math.max(...list.map((n) => n.y + n.h)) - Math.min(...list.map((n) => n.y)) : 0; }; assert.ok(Math.min(tall('left'), tall('right')) > Math.max(tall('left'), tall('right')) * 0.45, `左 ${tall('left')}、右 ${tall('right')}`);
});

test('左右對稱：有指定邊的照指定，順序不亂', () => {
  const root = { id: 'r', w: 80, h: 40, children: ['left', 'right', 'left', null, 'right'].map((side, i) => ({ id: 'k' + i, w: 80, h: 30, side, children: [] })) }, out = layoutTree(root, { structure: 'both' }), side = (id) => out.nodes.find((n) => n.id === id).side;
  assert.equal(side('k0'), 'left'); assert.equal(side('k1'), 'right'); assert.equal(side('k2'), 'left'); assert.equal(side('k4'), 'right');
  for (const s of ['left', 'right']) { const list = out.nodes.filter((n) => n.side === s), ys = list.map((n) => n.cy); assert.deepEqual(ys, [...ys].sort((a, b) => a - b), '同一邊由上到下照原本的順序'); }
});

test('魚骨有脊、時間軸有軸；直式時間軸往下走', () => {
  const root = tree(40, 3), fish = layoutTree(root, { structure: 'fishbone' }), line = layoutTree(root, { structure: 'timeline' }), down = layoutTree(root, { structure: 'timeline', dir: 'v' });
  assert.equal(fish.lines[0].role, 'spine'); assert.equal(line.lines[0].role, 'axis'); const run = (o) => { const [a, b] = o.lines[0].points; return [Math.abs(b.x - a.x), Math.abs(b.y - a.y)]; };
  assert.ok(run(fish)[0] > run(fish)[1] && run(line)[0] > run(line)[1]); assert.ok(run(down)[1] > run(down)[0]);
  const first = (o, key) => root.children.map((c) => o.nodes.find((n) => n.id === c.id)[key]); assert.deepEqual(first(line, 'cx'), [...first(line, 'cx')].sort((a, b) => a - b), '時間軸要照順序'); assert.deepEqual(first(down, 'cy'), [...first(down, 'cy')].sort((a, b) => a - b));
});

test('尺寸由函式給、沒給就用預設；空的、怪結構名稱', () => {
  const out = layoutTree({ id: 'a', children: [{ id: 'b' }] }, { size: (n) => (n.id === 'a' ? { w: 200, h: 50 } : {}) }); assert.deepEqual(out.nodes.map((n) => [n.w, n.h]), [[200, 50], [120, 36]]);
  assert.deepEqual(layoutTree(null).nodes, []); assert.throws(() => layoutTree({ id: 'a' }, { structure: '蜘蛛網' }), /沒有「蜘蛛網」這種排法，可以用：right、/);
  assert.deepEqual(layoutTree(tree(60, 8)), layoutTree(tree(60, 8)), '同樣的樹排出來一樣');
});

test('2,000 個節點的樹也很快', () => {
  const root = tree(2000, 4, { deep: 0.7 }); for (const structure of STRUCTURES) { const t = performance.now(), out = layoutTree(root, { structure }), ms = performance.now() - t; assert.equal(out.nodes.length, 2000); assert.ok(ms < 1500, `${structure} ${ms.toFixed(0)} ms`); }
});

test('格狀、圓形、同心圓：不重疊；圓形同一圈一樣遠；同心圓重要的在裡面', () => {
  const r = rng(12), list = Array.from({ length: 37 }, (_, i) => ({ id: 'g' + i, w: 30 + r() * 90, h: 24 + r() * 30, rank: i < 1 ? 3 : i < 7 ? 2 : i < 18 ? 1 : 0 }));
  const g = grid(list, { cols: 6 }); noOverlap(g.nodes, 'grid'); assert.equal(Math.max(...g.nodes.map((n) => n.col)), 5); assert.deepEqual([g.nodes[7].row, g.nodes[7].col], [1, 1]); assert.ok(g.bounds.x >= -EPS && g.bounds.y >= -EPS);
  const auto = grid(list, { aspect: 2 }), tall = grid(list, { aspect: 0.5 }); assert.ok(auto.bounds.w / auto.bounds.h > tall.bounds.w / tall.bounds.h);
  const c = circle(list); noOverlap(c.nodes, 'circle'); const mid = { x: c.bounds.x + c.bounds.w / 2, y: c.bounds.y + c.bounds.h / 2 }, cx = c.nodes.reduce((s, n) => s + n.cx, 0) / 37, far = c.nodes.map((n) => Math.hypot(n.cx - c.nodes[0].cx, n.cy - c.nodes[0].cy)); assert.ok(Math.max(...far) > 100 && Math.abs(cx - mid.x) < 80);
  const o = concentric(list, { level: (n) => n.rank }); noOverlap(o.nodes, 'concentric'); const heart = o.nodes[0], away = (n) => Math.hypot(n.cx - heart.cx, n.cy - heart.cy), ring = (k) => o.nodes.filter((n) => n.rank === k || list.find((v) => v.id === n.id).rank === k).map(away);
  assert.ok(Math.max(...ring(2)) < Math.min(...ring(1)) && Math.max(...ring(1)) < Math.min(...ring(0)));
  for (const f of [grid, circle, concentric]) { assert.deepEqual(f([]).nodes, []); assert.equal(f([{ id: 'a' }]).nodes.length, 1); }
});

test('一般的圖沿著連線展開成樹：每個節點剛好一次，沒連到的也接得上', () => {
  const nodes = [...'abcdefgh'].map((id) => ({ id, w: 40, h: 20 })), edges = [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd'], ['d', 'a'], ['e', 'f']].map(([from, to]) => ({ from, to })), t = toTree(nodes, edges, 'a'), ids = []; walk({ ...t, children: t.children || [] }, (n) => ids.push(n.id));
  assert.equal(t.id, 'a'); assert.deepEqual(ids.filter((id) => 'abcdefgh'.includes(id)).sort(), [...'abcdefgh']); assert.equal(new Set(ids).size, ids.length);
});

test('連線碰到框的邊；範圍算得對', () => {
  const p = rim({ cx: 0, cy: 0, w: 100, h: 40 }, { cx: 200, cy: 0 }); assert.deepEqual(p, { x: 50, y: 0 }); const q = rim({ cx: 0, cy: 0, w: 100, h: 40 }, { cx: 0, cy: -90 }); assert.deepEqual([q.x, q.y], [0, -20]);
  assert.deepEqual(boundsOf([{ x: -5, y: 2, w: 10, h: 4 }, { x: 20, y: -8, w: 5, h: 5 }], []), { x: -5, y: -8, w: 30, h: 14 });
});
