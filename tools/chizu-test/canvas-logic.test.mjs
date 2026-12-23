// 畫布引擎裡不碰畫面的計算：幾何、文件與復原、鏡頭、選取縮放、吸附、整理、走線、排版、空間索引、貝茲曲線。
// 三種對照：另外寫一個笨但一定對的作法來比、隨機資料檢查不變的性質、以及 bezier-js 6.1.4 算出來的數字。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../chizu/canvas/geom.mjs';
import { Model, applyPatches, invert, newId } from '../../chizu/canvas/model.mjs';
import * as Ops from '../../chizu/canvas/ops.mjs';
import { Camera, releaseVelocity, wheelDelta } from '../../chizu/canvas/camera.mjs';
import * as S from '../../chizu/canvas/select.mjs';
import { buildSnap, snapMove, snapResize } from '../../chizu/canvas/snap.mjs';
import * as A from '../../chizu/canvas/arrange.mjs';
import { routeEdge, anchorAt, dropEnd, labelPoint, labelBox, SIDES } from '../../chizu/canvas/edges.mjs';
import { SHAPES, shapePolygon, sidePoint, textBox, shapeHit } from '../../chizu/canvas/shapes.mjs';
import { wrapText, fitFontSize, clampLines, pieces } from '../../chizu/canvas/text.mjs';
import { SpatialIndex } from '../../chizu/canvas/spatial.mjs';
import * as B from '../../chizu/canvas/bezier.mjs';
import { createHistory } from '../../chizu/canvas/history.mjs';

// 固定種子的亂數：失敗時每次都重現得出來
let seed = 1;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const between = (a, b) => a + rnd() * (b - a), pick = (list) => list[Math.floor(rnd() * list.length)];
const near = (a, b, tol = 1e-6, why = '') => assert.ok(Math.abs(a - b) <= tol, `${why} ${a} 和 ${b} 差太多`);
const nearPt = (p, q, tol = 1e-6, why = '') => { near(p.x, q.x, tol, why + ' x'); near(p.y, q.y, tol, why + ' y'); };
const box = (x, y, w, h, rot = 0) => ({ x, y, w, h, rot });
const node = (id, x, y, more = {}) => ({ id, type: 'text', x, y, w: 100, h: 60, ...more });
const strip = (doc) => JSON.parse(JSON.stringify({ nodes: doc.nodes, edges: doc.edges }));

test('旋轉過的框：座標換來換去都回得去，正框剛好包住四個角', () => {
  seed = 11;
  for (let i = 0; i < 500; i++) {
    const b = box(between(-500, 500), between(-500, 500), between(1, 400), between(1, 400), between(-180, 180)), p = { x: between(-900, 900), y: between(-900, 900) };
    nearPt(G.fromLocal(b, G.toLocal(b, p)), p, 1e-6);
    const u = G.aabb(b), c = G.corners(b), xs = c.map((q) => q.x), ys = c.map((q) => q.y);
    near(u.x, Math.min(...xs), 1e-6); near(u.y, Math.min(...ys), 1e-6); near(u.x + u.w, Math.max(...xs), 1e-6); near(u.y + u.h, Math.max(...ys), 1e-6);
    assert.equal(G.inRotBox(G.fromLocal(b, { x: b.w * rnd(), y: b.h * rnd() }), b, 1e-6), true);
    assert.equal(G.inRotBox(G.fromLocal(b, { x: b.w + 1, y: b.h * rnd() }), b), false);
  }
  // 順時針 90 度：右邊中點轉到下面
  nearPt(G.fromLocal(box(0, 0, 100, 40, 90), { x: 100, y: 20 }), { x: 50, y: 70 });
  assert.deepEqual([G.normDeg(190), G.normDeg(-180), G.normDeg(720), G.normDeg(-450)], [-170, 180, 0, -90]);
});

test('兩個轉過的框有沒有碰到：和密密麻麻取樣的結果一致', () => {
  seed = 5;
  let yes = 0;
  for (let i = 0; i < 400; i++) {
    const a = box(0, 0, between(40, 160), between(40, 160), between(-90, 90)), b = box(between(-200, 200), between(-200, 200), between(40, 160), between(40, 160), between(-90, 90));
    let hit = false;
    for (let u = 0; u <= 24 && !hit; u++) for (let v = 0; v <= 24 && !hit; v++) hit = G.inRotBox(G.fromLocal(a, { x: (a.w * u) / 24, y: (a.h * v) / 24 }), b);
    const said = G.convexOverlap(G.corners(a), G.corners(b));
    if (hit) { yes++; assert.ok(said, '取樣說有碰到'); }
    // 取樣可能漏掉只擦到一角的：往外放大一點還是碰不到，才一定要說沒有
    const grown = { ...b, x: b.x - 8, y: b.y - 8, w: b.w + 16, h: b.h + 16 };
    if (!G.convexOverlap(G.corners(a), G.corners(grown))) assert.equal(hit, false);
  }
  assert.ok(yes > 80 && yes < 320);
});

// ——— bezier-js 6.1.4 的答案：point at t、外框、在 0.37 切開、最近點、長度 ———
const CURVES = [
  { c: [0, 0, 40, 120, 160, -60, 200, 80], at: [[0.25, 42.5, 43.4375], [0.6, 123.84, 25.92]], box: [0, 0, 200, 80], split: [[0, 0], [14.8, 44.4], [40.552, 47.73], [69.1515, 41.3949], [117.848, 30.608], [174.8, -8.2], [200, 80]], near: [[90, 40, 88.7366, 36.0269], [200, 30, 182.9309, 43.0084], [120, 150, 200, 80]], len: 254.7233 },
  { c: [10, 10, 10, 200, 190, 200, 190, 10], at: [[0.25, 38.125, 116.875], [0.6, 126.64, 146.8]], box: [10, 10, 180, 142.5], split: [[10, 10], [10, 80.3], [34.642, 124.589], [65.6909, 142.867], [118.558, 173.989], [190, 129.7], [190, 10]], near: [[90, 40, 13.4325, 52.9073], [200, 30, 189.3539, 29.2518], [120, 150, 119.8341, 149.3787]], len: 372.9351 },
  { c: [0, 100, 300, 100, -100, 0, 200, 0], at: [[0.25, 115.625, 84.375], [0.6, 86.4, 35.2]], box: [0, 0, 200, 100], split: [[0, 100], [111, 100], [126.17, 86.31], [116.4242, 69.0606], [99.83, 39.69], [11, 0], [200, 0]], near: [[90, 40, 90.2402, 39.8629], [0, 0, 81.3985, 20.5998], [120, 150, 101.8434, 91.5348]], len: 320.1716 },
  { c: [50, 50, 50, 50, 120, 10, 200, 90], at: [[0.25, 62.1875, 45], [0.6, 112.64, 41.36]], box: [50, 40, 150, 50], split: [[50, 50], [50, 50], [59.583, 44.524], [75.7098, 41.6765], [103.169, 36.828], [149.6, 39.6], [200, 90]], near: [[90, 40, 90.0021, 40.1106], [200, 30, 173.3496, 67.246], [120, 150, 181.0227, 73.0221]], len: 165.9129 }
];
const curveData = ([ax, ay, bx, by, cx, cy, dx, dy]) => ({ points: [{ x: ax, y: ay, out: { x: bx, y: by } }, { x: dx, y: dy, in: { x: cx, y: cy } }], closed: false, bw: 200, bh: 200 });

test('貝茲曲線：位置、外框、切開、最近點、長度都和 bezier-js 一致', () => {
  for (const r of CURVES) {
    const p = [0, 2, 4, 6].map((i) => ({ x: r.c[i], y: r.c[i + 1] })), data = curveData(r.c);
    for (const [t, x, y] of r.at) nearPt(G.cubicAt(...p, t), { x, y }, 1e-4);
    const b = G.cubicBox(...p); r.box.forEach((v, i) => near([b.x, b.y, b.w, b.h][i], v, 1e-3, '外框'));
    const cut = B.insertPoint(data, 0, 0.37).data.points, flat = [cut[0], cut[0].out || cut[0], cut[1].in, cut[1], cut[1].out, cut[2].in, cut[2]];
    // 存檔只留兩位小數
    r.split.forEach(([x, y], i) => nearPt(flat[i], { x, y }, 0.0051, '切開後第 ' + i + ' 個控制點'));
    for (const [x, y, qx, qy] of r.near) { const mine = B.nearestOnPath(data, { x, y }), d = Math.hypot(x - qx, y - qy); assert.ok(mine.d <= d + 1e-3, `最近點 ${mine.d} 比 ${d} 遠`); near(mine.d, Math.hypot(x - mine.x, y - mine.y), 1e-6); }
    near(G.polylineLength(B.flattenPath(data, 200, 200, 60)), r.len, r.len * 0.001, '長度');
  }
});

test('插入錨點：線的形狀不變；移動、平滑、刪除、換節點大小都不會讓線跳走', () => {
  seed = 21;
  for (let i = 0; i < 200; i++) {
    const n = 2 + Math.floor(rnd() * 4), pts = Array.from({ length: n }, () => { const p = { x: between(0, 300), y: between(0, 300) }; if (rnd() < 0.6) p.in = { x: between(0, 300), y: between(0, 300) }; if (rnd() < 0.6) p.out = { x: between(0, 300), y: between(0, 300) }; return p; });
    const data = { points: pts, closed: n > 2 && rnd() < 0.5, bw: 300, bh: 300 }, seg = Math.floor(rnd() * B.segmentCount(data)), made = B.insertPoint(data, seg, between(0.1, 0.9));
    assert.equal(made.data.points.length, n + 1);
    const a = B.flattenPath(data, 300, 300, 80), b = B.flattenPath(made.data, 300, 300, 80);
    for (let k = 0; k < b.length; k += 7) assert.ok(G.polylineDist(b[k], a) < 0.35, '插點後離原本的線 ' + G.polylineDist(b[k], a));
    // 編輯完重新貼合外框：轉過、拉大過的節點，畫面上的位置都不能動
    const host = { ...box(between(-200, 200), between(-200, 200), between(100, 600), between(100, 600), between(-180, 180)) }, k = Math.floor(rnd() * n), kx = host.w / 300, ky = host.h / 300;
    const before = G.fromLocal(host, { x: pts[k].x * kx, y: pts[k].y * ky }), fit = B.refit(host, data), after = G.fromLocal(fit.box, { x: (fit.data.points[k].x * fit.box.w) / fit.data.bw, y: (fit.data.points[k].y * fit.box.h) / fit.data.bh });
    nearPt(after, before, 0.03, '重新貼合');
  }
  const line = { points: [{ x: 0, y: 0 }, { x: 60, y: 60 }, { x: 120, y: 0 }], closed: false, bw: 120, bh: 60 }, soft = B.toggleSmooth(line, 1).points[1];
  assert.deepEqual([soft.in.y, soft.out.y, soft.smooth], [60, 60, true]);
  // 平滑的點拉一邊，另一邊跟著轉、長度不變
  const turned = B.moveHandle({ ...line, points: [line.points[0], soft, line.points[2]] }, 1, 'out', 60, 90).points[1];
  near(turned.in.x, 60, 0.01); near(turned.in.y, 60 - Math.hypot(soft.in.x - 60, soft.in.y - 60), 0.02);
  const free = B.moveHandle({ ...line, points: [line.points[0], soft, line.points[2]] }, 1, 'out', 60, 90, { free: true }).points[1];
  assert.deepEqual([free.in, free.smooth], [soft.in, undefined]);
  assert.equal(B.removePoint({ points: line.points.slice(0, 2), closed: false }, 0), null);
  assert.equal(B.removePoint({ ...line, closed: true }, 0).closed, false, '剩兩點就不能再封閉');
  assert.deepEqual(line.points[1], { x: 60, y: 60 }, '原本的資料沒有被改到');
});

// ——— 文件與復原 ———
function randomDoc(n = 12) {
  const nodes = Array.from({ length: n }, (_, i) => node('n' + i, Math.round(between(0, 900)), Math.round(between(0, 900)), { z: Math.round(between(0, 4)), data: { text: '第' + i, list: [1, 2, { a: i }] }, style: rnd() < 0.5 ? { fill: 'taro' } : {} }));
  return { nodes, edges: Array.from({ length: n }, (_, i) => ({ id: 'e' + i, from: { node: 'n' + i }, to: rnd() < 0.8 ? { node: pick(nodes).id } : { x: i, y: i }, kind: 'curve', arrow: 'end' })), view: { x: 0, y: 0, zoom: 1 } };
}
const randomPatch = (doc, i) => {
  const n = pick(doc.nodes).id, r = rnd();
  if (r < 0.35) return { op: 'set', kind: 'node', id: n, value: { x: Math.round(between(0, 900)), 'data.text': '改' + i } };
  if (r < 0.5) return { op: 'set', kind: 'node', id: n, value: { 'style.fill': rnd() < 0.5 ? null : 'sea', 'data.list.2.a': 99, 'data.extra.deep': { v: i } } };
  if (r < 0.62) return { op: 'del', kind: 'node', id: n };
  if (r < 0.75) return { op: 'add', kind: 'node', id: 'new' + i, value: node('new' + i, i, i), at: rnd() < 0.3 ? 2.5 : undefined };
  if (r < 0.85) return { op: 'del', kind: 'edge', id: pick(doc.edges).id };
  if (r < 0.95) return { op: 'set', kind: 'edge', id: pick(doc.edges).id, value: { label: '線' + i, to: { x: 1, y: i } } };
  return { op: 'set', kind: 'node', id: '沒有這個', value: { x: 1 } };
};

test('任何一串改動套上去再反向，文件（含疊放順序）完全回到原樣', () => {
  seed = 77;
  for (let k = 0; k < 150; k++) {
    const doc = randomDoc(), m = new Model(doc), before = strip(m.toDoc()), done = m.apply(Array.from({ length: 14 }, (_, i) => randomPatch(doc, i))), after = strip(m.toDoc());
    const wire = JSON.parse(JSON.stringify(done));                  // 真的會先存成 JSON 再拿回來用
    m.apply(invert(wire)); assert.deepEqual(strip(m.toDoc()), before);
    m.apply(wire); assert.deepEqual(strip(m.toDoc()), after, '重做');
    assert.deepEqual(strip(applyPatches(doc, wire)), after, 'applyPatches 和畫布裡的結果一樣');
    assert.deepEqual(doc.nodes[0].id, 'n0');
  }
});

test('patch 的細節：裡層欄位、清空、沒變就不記、不存在的略過、id 不能改', () => {
  const doc = { nodes: [node('a', 0, 0, { data: { text: '原', keep: { deep: 1 } } })], edges: [] }, m = new Model(doc), was = m.get('a').data.keep;
  assert.deepEqual(m.apply([{ op: 'set', kind: 'node', id: 'a', value: { 'data.text': '新', x: 0, id: 'b' } }]), [{ op: 'set', kind: 'node', id: 'a', value: { 'data.text': '新' }, prev: { 'data.text': '原' } }]);
  assert.equal(m.get('a').data.keep, was, '沒碰到的部分共用同一份');
  assert.equal(doc.nodes[0].data.text, '原', '使用端的物件沒有被改到');
  m.apply([{ op: 'set', kind: 'node', id: 'a', value: { 'data.text': null } }]);
  assert.deepEqual(m.get('a').data, { keep: { deep: 1 } });
  // 中間那層原本不存在：復原後不能留下空殼
  const made = m.apply([{ op: 'set', kind: 'node', id: 'a', value: { 'data.new.deep.er': 5 } }]); assert.equal(m.get('a').data.new.deep.er, 5);
  m.apply(invert(made)); assert.deepEqual(m.get('a').data, { keep: { deep: 1 } });
  assert.deepEqual(m.apply([{ op: 'set', kind: 'node', id: 'a', value: { x: 0 } }, { op: 'del', kind: 'edge', id: '無' }, { op: 'set', kind: 'node', id: '無', value: { x: 3 } }]), []);
  // 兩台裝置同時新增同一個：後到的當作修改，不會多一個出來
  assert.equal(m.apply([{ op: 'add', kind: 'node', id: 'a', value: node('a', 9, 0) }])[0].op, 'set');
  assert.equal(m.nodes.size, 1);
  const ids = new Set(Array.from({ length: 5000 }, () => newId('n'))); assert.equal(ids.size, 5000); assert.match([...ids][0], /^n_[0-9a-z]{10}$/);
});

test('群組與容器：展開、最外層、少於兩個成員就解散、上層繞圈會切斷', () => {
  const m = new Model({ nodes: [node('f', 0, 0, { type: 'frame', w: 500, h: 500 }), node('a', 10, 10, { parentId: 'f' }), node('g', 0, 0, { type: 'group' }), node('h', 0, 0, { type: 'group', groupId: 'g' }), node('b', 200, 0, { groupId: 'g' }), node('c', 300, 100, { groupId: 'h' }), node('d', 420, 160, { groupId: 'h' })], edges: [] }, { isContainer: (n) => n.type === 'frame' });
  assert.deepEqual(m.expand(['g']).sort(), ['b', 'c', 'd']); assert.deepEqual(m.expand(['f']).sort(), ['a', 'f']);
  assert.deepEqual([m.unitOf('c'), m.unitOf('c', 'g'), m.unitOf('c', 'h'), m.unitOf('a')], ['g', 'h', 'c', 'a']);
  assert.deepEqual(m.units(['f', 'a', 'c', 'g']).sort(), ['f', 'g']);
  assert.deepEqual((({ x, y, w, h }) => [x, y, w, h])(m.box('g')), [200, 0, 320, 220]);
  const gone = m.apply([{ op: 'del', kind: 'node', id: 'd' }]), extra = m.settleGroups(gone);
  assert.equal(m.get('h'), null, '只剩一個成員的群組解散'); assert.equal(m.get('c').groupId, 'g', '成員接回外層群組');
  m.apply(invert([...gone, ...extra])); assert.equal(m.get('d').groupId, 'h'); assert.equal(m.get('c').groupId, 'h');
  const bad = new Model({ nodes: [node('x', 0, 0, { parentId: 'y' }), node('y', 0, 0, { parentId: 'z' }), node('z', 0, 0, { parentId: 'x' })], edges: [] });
  assert.ok(bad.problems.length >= 1); for (const id of ['x', 'y', 'z']) assert.ok(bad.depth(id) < 3);
});

test('上下順序：最上、最底、往上一層會跳過沒重疊的；外框永遠在底下', () => {
  const make = () => new Model({ nodes: [node('f', 0, 0, { type: 'frame', w: 400, h: 400 }), node('a', 0, 0), node('b', 900, 900), node('c', 50, 20), node('d', 60, 30)], edges: [] }, { isContainer: (n) => n.type === 'frame' });
  const after = (how, ids) => { const m = make(); m.apply(Ops.orderPatches(m, ids, how)); return m.ordered().map((n) => n.id).join(''); };
  assert.equal(after('front', ['a']), 'fbcda'); assert.equal(after('back', ['d']), 'fdabc');
  assert.equal(after('forward', ['a']), 'fbcad', '跳過沒重疊的 b'); assert.equal(after('backward', ['d']), 'fabdc');
  assert.equal(after('front', ['f']), 'fabcd'); assert.equal(after('front', ['a', 'c']), 'fbdac', '一起移動時彼此的先後不變');
  assert.equal(Ops.orderPatches(make(), ['d'], 'front').length, 0, '已經在最上面就沒有改動');
});

test('複製貼上：群組、容器、線都換成新的 id；只帶兩端都在裡面的線；貼一百次也不會撞', () => {
  const m = new Model({ nodes: [node('g', 0, 0, { type: 'group' }), node('a', 0, 0, { groupId: 'g' }), node('b', 200, 0, { groupId: 'g' }), node('c', 500, 0)], edges: [{ id: 'in', from: { node: 'a' }, to: { node: 'b' } }, { id: 'out', from: { node: 'b' }, to: { node: 'c' } }] });
  const packed = JSON.parse(JSON.stringify(Ops.pack(m, ['g']))); assert.deepEqual(packed.edges.map((e) => e.id), ['in']); assert.equal(packed.nodes.length, 3);
  for (let i = 0; i < 100; i++) m.apply(Ops.unpack(m, packed, { dx: 10 * i, dy: 5, newId }).patches);
  assert.equal(m.nodes.size, 4 + 300); assert.equal(m.edges.size, 2 + 100); assert.equal(new Set(m.ordered().map((n) => n.z)).size > 100, true);
  for (const e of m.edges.values()) for (const end of [e.from, e.to]) assert.ok(m.get(end.node));
  for (const n of m.nodes.values()) if (n.groupId) assert.equal(m.get(n.groupId).type, 'group');
});

test('復原紀錄：先進後出、做了新的就不能重做、有上限', () => {
  const h = createHistory({ limit: 3 }), step = (i) => [{ op: 'set', kind: 'node', id: 'a', value: { x: i + 1 }, prev: { x: i } }];
  for (let i = 0; i < 5; i++) h.push(step(i), '第' + i);
  assert.equal(h.undoLabel, '第4'); assert.equal(h.undo().patches[0].value.x, 4); assert.equal(h.redoLabel, '第4'); assert.equal(h.redo().patches[0].value.x, 5);
  h.undo(); h.push(step(9), '新'); assert.equal(h.canRedo, false);
  h.undo(); h.undo(); assert.equal(h.undo().label, '第2'); assert.equal(h.undo(), null);
});

// ——— 鏡頭 ———
test('鏡頭：座標互換、縮放時游標底下不動、看全部避開工具列、數字壞掉也不會壞', () => {
  seed = 3;
  const c = new Camera(); c.resize(1000, 700);
  for (let i = 0; i < 300; i++) {
    c.set({ x: between(-5e4, 5e4), y: between(-5e4, 5e4), zoom: Math.exp(between(-4.6, 2)) });
    const s = { x: between(0, 1000), y: between(0, 700) }, w = c.toWorld(s.x, s.y); nearPt(c.toScreen(w.x, w.y), s, 1e-6);
    c.zoomAt(s.x, s.y, Math.exp(between(-7, 4))); nearPt(c.toScreen(w.x, w.y), s, 1e-5, '游標底下的點'); assert.ok(c.zoom >= 0.01 && c.zoom <= 8);
  }
  c.insets = { top: 60, right: 0, bottom: 20, left: 300 };
  const b = box(-400, 100, 3000, 900); c.set(c.fitView(b, { maxZoom: 4 }));
  const r = c.boxToScreen(b); assert.ok(r.x >= 300 && r.y >= 60 && r.x + r.w <= 1000 && r.y + r.h <= 680); near(r.x - 300, 1000 - r.x - r.w, 1e-6, '左右置中');
  const v = c.view; c.set({ x: NaN, y: Infinity, zoom: NaN }); assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && c.zoom > 0); assert.deepEqual([c.x, c.y], [v.x, v.y]);
  c.limit = { x: 0, y: 0, w: 100, h: 100 }; c.set({ x: 900, y: -5 }); assert.deepEqual([c.x, c.y], [100, 0]);
});

test('慣性與鏡頭動畫：每秒幾幀都停在同一個地方；停住再放開不會飛', () => {
  const run = (fps) => { const c = new Camera(); c.resize(800, 600); c.startGlide(2, -1, 0); let t = 0; while (c.step(t += 1000 / fps) && t < 9000); return c.view; };
  const a = run(120), b = run(30); near(a.x, b.x, 1); near(a.y, b.y, 1); near(a.x, -2 * 325, 12, '走的距離');
  const c = new Camera(); c.resize(800, 600); c.flyTo({ x: 500, y: 90, zoom: 3 }, { now: 0, ms: 200 }); let seen = []; for (let t = 0; t <= 200; t += 20) { c.step(t); seen.push(c.zoom); }
  assert.deepEqual(c.view, { x: 500, y: 90, zoom: 3 }); assert.ok(seen.every((z, i) => !i || z >= seen[i - 1]));
  assert.deepEqual(releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 100, y: 0, t: 50 }], 200), { vx: 0, vy: 0 });
  near(releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 30, y: -15, t: 30 }], 32).vx, 1);
  assert.deepEqual(wheelDelta({ deltaX: 0, deltaY: 3, deltaMode: 1, shiftKey: false }), { dx: 0, dy: 54 });
  assert.deepEqual(wheelDelta({ deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: true }), { dx: 100, dy: 0 });
});

// ——— 選取 ———
test('拉手把：對面那一邊釘住不動（轉過的也是）；鎖比例、從中心、最小尺寸', () => {
  seed = 9;
  const opposite = { nw: 'se', n: 's', ne: 'sw', e: 'w', se: 'nw', s: 'n', sw: 'ne', w: 'e' };
  for (let i = 0; i < 600; i++) {
    const b = box(between(-300, 300), between(-300, 300), between(20, 300), between(20, 300), pick([0, 0, 90, 30, -47, 180, between(-180, 180)])), name = pick(Object.keys(opposite)), h = S.handlePoint(b, name), p = { x: h.x + between(-80, 80), y: h.y + between(-80, 80) };
    const opts = { ratio: rnd() < 0.4, minW: 8, minH: 8 }, r = S.resizeBox(b, name, p, opts);
    nearPt(S.handlePoint(r, opposite[name]), S.handlePoint(b, opposite[name]), 1e-6, name + ' 的對邊'); assert.ok(r.w >= 8 - 1e-9 && r.h >= 8 - 1e-9); near(r.rot, b.rot, 1e-9);
    if (opts.ratio) near(r.w / r.h, b.w / b.h, 1e-6 * (b.w / b.h) + 1e-6, '比例');
    else if (name.length === 2 && r.w > 8 && r.h > 8) nearPt(S.handlePoint(r, name), p, 1e-6, '角跟著游標');
    const c = S.resizeBox(b, name, p, { fromCenter: true, minW: 8, minH: 8 }); nearPt(G.centerOf(c), G.centerOf(b), 1e-6, '中心不動');
  }
  assert.deepEqual([S.handleCursor('e'), S.handleCursor('n'), S.handleCursor('se'), S.handleCursor('ne'), S.handleCursor('e', 90), S.handleCursor('n', 45)], ['ew-resize', 'ns-resize', 'nwse-resize', 'nesw-resize', 'ns-resize', 'nesw-resize']);
  assert.deepEqual([S.snapAngle(52, { step: 15 }), S.snapAngle(88, { magnet: 3 }), S.snapAngle(80, { magnet: 3 }), S.snapAngle(-179, { magnet: 3 })], [45, 90, 80, 180]);
});

test('多選整體縮放、旋轉：相對位置不變；框選從左到右要全包', () => {
  const items = [{ id: 'a', box: box(0, 0, 100, 50) }, { id: 'b', box: box(300, 150, 100, 50) }, { id: 'c', box: box(100, 100, 40, 40), fixed: true }], from = G.unionBoxes(items.map((i) => i.box)), out = S.scaleBoxes(items, from, { ...from, w: from.w * 2, h: from.h * 2 });
  assert.deepEqual(out.get('b'), box(600, 300, 200, 100)); assert.deepEqual(out.get('c'), box(220, 220, 40, 40), '不能改大小的只跟著移位');
  const turned = S.rotateBoxes(items, { x: 200, y: 100 }, 90), back = S.rotateBoxes([...turned].map(([id, b]) => ({ id, box: b })), { x: 200, y: 100 }, -90);
  for (const it of items) { nearPt(back.get(it.id), it.box, 1e-9); near(back.get(it.id).rot, 0, 1e-9); }
  const area = box(0, 0, 100, 100); assert.equal(S.marqueeHits(box(50, 50, 80, 20), area, 'contain'), false); assert.equal(S.marqueeHits(box(50, 50, 80, 20), area, 'touch'), true); assert.equal(S.marqueeHits(box(10, 10, 80, 20), area, 'contain'), true);
  // 斜的節點：外框碰到但本體沒碰到，不能算
  assert.equal(S.marqueeHits(box(95, 95, 200, 10, 45), box(90, 0, 40, 25), 'touch'), false);
});

// ——— 吸附 ———
test('吸附：邊、中線、等距、格線；太遠不吸；提示線剛好在對齊的位置', () => {
  const still = [box(0, 0, 100, 60), box(200, 0, 100, 60)], snap = buildSnap(still);
  const edge = snapMove(snap, box(203, 200, 80, 40), { tol: 6 }); assert.equal(edge.dx, -3); assert.deepEqual(edge.guides.filter((g) => g.axis === 'x').map((g) => g.at), [200]);
  const mid = snapMove(snap, box(13, 200, 80, 40), { tol: 6, gaps: false }); assert.equal(mid.dx, -3, '中線對中線');
  const gap = snapMove(snap, box(396, 5, 90, 60), { tol: 6 }); assert.equal(gap.dx, 4, '和前面兩個一樣間隔 100'); assert.ok(gap.guides.some((g) => g.kind === 'gap' && g.spans.length === 2)); assert.equal(gap.dy, -5);
  const between2 = snapMove(buildSnap([box(0, 0, 50, 50), box(250, 0, 50, 50)]), box(127, 0, 40, 50), { tol: 6, lines: false }); assert.equal(between2.dx, 3, '夾在兩個正中間');
  const far = snapMove(snap, box(550, 400, 33, 27), { tol: 6 }); assert.deepEqual([far.dx, far.dy, far.guides.length], [0, 0, 0]);
  const grid = snapMove(snap, box(553, 409, 33, 27), { tol: 6, grid: 20 }); assert.deepEqual([grid.dx, grid.dy], [7, -9]);
  const r = snapResize(snap, box(120, 200, 77, 40), 1, 0, { tol: 6 }); assert.equal(r.dx, 3); assert.equal(r.dy, null);
});

// ——— 整理 ———
const randomItems = (n) => Array.from({ length: n }, (_, i) => ({ id: 'i' + i, key: 'k' + (i % 3), box: box(Math.round(between(0, 900)), Math.round(between(0, 900)), Math.round(between(40, 200)), Math.round(between(40, 200))) }));
const placed = (items, moves) => items.map((it) => { const m = moves.get(it.id), k = m?.scale || 1; return m ? { ...it.box, x: it.box.x + m.dx, y: it.box.y + m.dy, w: it.box.w * k, h: it.box.h * k } : it.box; });
const crash = (list) => { for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (a.x + 0.01 < b.x + b.w && b.x + 0.01 < a.x + a.w && a.y + 0.01 < b.y + b.h && b.y + 0.01 < a.y + a.h) return [a, b]; } return null; };

test('自動整理：格狀、瀑布、等高排、依類型都不會互相疊到，左上角留在原地', () => {
  seed = 31;
  for (let i = 0; i < 80; i++) {
    const items = randomItems(2 + Math.floor(rnd() * 30)), u = G.unionBoxes(items.map((k) => k.box));
    for (const [how, opts] of [['grid', {}], ['masonry', {}], ['masonry', { fit: true }], ['rows', {}], ['type', {}], ['grid', { cols: 3, gap: 5 }]]) {
      const list = placed(items, A.tidy(items, how, opts)), now = G.unionBoxes(list); assert.equal(crash(list), null, how); near(now.x, u.x, 0.01, how); near(now.y, u.y, 0.01, how);
    }
  }
  const same = Array.from({ length: 9 }, (_, i) => ({ id: 'i' + i, box: box((i % 3) * 130 + ((i * 7) % 11), Math.floor(i / 3) * 90 + ((i * 5) % 9), 100, 60) }));
  assert.deepEqual(placed(same, A.tidy(same, 'grid', { cols: 3, gap: 24 })).map((b) => [b.x, b.y]), same.map((s, i) => [(i % 3) * 124, Math.floor(i / 3) * 84]), '本來就大致排好的，順序不變');
  assert.throws(() => A.tidy(same, '亂寫'), /不認得的整理方式/);
});

test('對齊、分布、統一大小、方向鍵走訪', () => {
  const items = [{ id: 'a', box: box(0, 0, 100, 50) }, { id: 'b', box: box(150, 80, 50, 50) }, { id: 'c', box: box(400, 20, 100, 90) }];
  assert.deepEqual(placed(items, A.align(items, 'right')).map((b) => b.x + b.w), [500, 500, 500]); assert.deepEqual(placed(items, A.align(items, 'middle')).map((b) => b.y + b.h / 2), [65, 65, 65]);
  const d = placed(items, A.distribute(items, 'x')); near(d[1].x - 100, 400 - d[1].x - 50, 1e-9, '兩邊間隔一樣'); assert.deepEqual([d[0].x, d[2].x], [0, 400]);
  assert.equal(A.distribute(items.slice(0, 2), 'x').size, 0, '兩個沒有「平均」可言'); assert.deepEqual(placed(items, A.distribute(items, 'x', { gap: 10 })).map((b) => b.x), [0, 110, 170]);
  const k = A.matchSize(items, 'width'); assert.deepEqual(items.map((i) => i.box.w * k.get(i.id)), [100, 100, 100]);
  assert.deepEqual(['right', 'left', 'up'].map((dir) => A.neighbor(items.slice(1), items[0].box, dir)), ['b', null, null]);
});

// ——— 走線 ———
const free = (n) => { const out = []; for (let i = 0; i < n; i++) for (let t = 0; t < 60; t++) { const b = box(between(0, 900), between(0, 700), between(60, 180), between(40, 120)); if (out.every((o) => b.x > o.x + o.w + 34 || o.x > b.x + b.w + 34 || b.y > o.y + o.h + 34 || o.y > b.y + b.h + 34)) { out.push(b); break; } } return out; };
test('轉折線：只走水平垂直、不穿過任何節點、不回頭（800 組隨機擺法）', () => {
  seed = 7;
  let bends = 0;
  for (let k = 0; k < 800; k++) {
    const boxes = free(8), e = { id: 'e', from: { node: '0' }, to: { node: '1' }, kind: 'elbow', arrow: 'end' };
    if (rnd() < 0.5) e.from.side = pick(SIDES); if (rnd() < 0.5) e.to.side = pick(SIDES);
    const r = routeEdge(e, { info: (id) => ({ box: boxes[+id] }), others: () => boxes.slice(2) }), p = r.pts; bends += p.length - 2;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i]; assert.ok(Math.abs(a.x - b.x) < 0.02 || Math.abs(a.y - b.y) < 0.02, '有斜線');
      if (i > 1) assert.ok((a.x - p[i - 2].x) * (b.x - a.x) + (a.y - p[i - 2].y) * (b.y - a.y) > -0.02, '往回走');
      for (const o of boxes) assert.ok(!(Math.min(a.x, b.x) < o.x + o.w - 0.01 && Math.max(a.x, b.x) > o.x + 0.01 && Math.min(a.y, b.y) < o.y + o.h - 0.01 && Math.max(a.y, b.y) > o.y + 0.01), '穿過節點');
    }
  }
  assert.ok(bends / 800 < 3.2, '平均轉 ' + (bends / 800).toFixed(2) + ' 次');
});

test('連線的接點：在外形上、朝外；差一點點的拉直；拉線放手時接到最近的邊', () => {
  seed = 41;
  for (const { name } of SHAPES) for (const side of SIDES) {
    if (name === 'actor') continue;
    const w = 160, h = 110, p = sidePoint(name, w, h, side), poly = shapePolygon(name, w, h); assert.ok(G.polylineDist(p, [...poly, poly[0]]) < 2.5, name + ' ' + side);
  }
  const a = anchorAt({ box: box(0, 0, 100, 60, 90), shape: 'rect' }, 'right', 0.5, 4); nearPt(a, { x: 50, y: 84 }, 1e-9, '轉 90 度後右邊朝下'); near(a.ny, 1, 1e-9);
  const info = { a: { box: box(0, 0, 120, 80) }, b: { box: box(300, 6, 120, 80) }, c: { box: box(300, 200, 120, 80) } }, ctx = { info: (id) => info[id] || null };
  for (const kind of ['curve', 'elbow']) { const r = routeEdge({ from: { node: 'a' }, to: { node: 'b' }, kind, arrow: 'end' }, ctx); near(r.a.y, r.b.y, 1e-9, '高低差 6 直接拉直'); }
  assert.ok(Math.abs(routeEdge({ from: { node: 'a', side: 'right', t: 0.5 }, to: { node: 'b', side: 'left', t: 0.5 }, kind: 'curve', arrow: 'end' }, ctx).a.y - 40) < 1e-9, '指定了位置就不動它');
  assert.equal(routeEdge({ from: { node: 'a' }, to: { node: '不見了' }, kind: 'curve' }, ctx), null);
  assert.deepEqual(dropEnd('a', info.a, { x: 5, y: 41 }), { node: 'a', side: 'left' }); assert.deepEqual(dropEnd('a', info.a, { x: 60, y: 40 }), { node: 'a' }, '正中間放手：之後自動選邊');
  assert.deepEqual(dropEnd('a', { ...info.a, ports: [{ id: 'yes', side: 'right', at: 0.3 }, { id: 'no', side: 'right', at: 0.8 }] }, { x: 110, y: 70 }), { node: 'a', port: 'no' });
  // 標籤：線夠長放中間，太短就放旁邊，不把線蓋掉
  const long = routeEdge({ from: { node: 'a' }, to: { node: 'c' }, kind: 'straight', arrow: 'end', label: '是' }, ctx); nearPt(labelPoint(long, { label: '是' }), G.polylineAt(long.poly, 0.5), 1e-6);
  const short = { kind: 'straight', pts: [{ x: 0, y: 0 }, { x: 30, y: 0 }], poly: [{ x: 0, y: 0 }, { x: 30, y: 0 }] }, lb = labelBox(short, { label: '很長的標籤文字' }); assert.ok(lb.y + lb.h <= 0, '放在線的上面');
});

test('每種形狀：外形不超出框、文字範圍在外形裡、點選判定分得出邊線和裡面', () => {
  for (const { name } of SHAPES) for (const [w, h] of [[160, 100], [60, 60], [40, 200], [400, 50]]) {
    const poly = shapePolygon(name, w, h); for (const p of poly) assert.ok(p.x >= -0.6 && p.y >= -0.6 && p.x <= w + 0.6 && p.y <= h + 0.6, `${name} ${w}×${h} 超出 ${p.x},${p.y}`);
    if (!['lane', 'actor', 'class'].includes(name)) { const t = textBox(name, w, h), c = { x: t.x + t.w / 2, y: t.y + t.h / 2 }; assert.ok(G.inPolygon(c, poly), name + ' 的文字中心在外形裡'); }
  }
  assert.deepEqual([shapeHit('diamond', 100, 100, { x: 50, y: 50 }, 4), shapeHit('diamond', 100, 100, { x: 10, y: 10 }, 4), shapeHit('diamond', 100, 100, { x: 25, y: 26 }, 4)], ['fill', null, 'edge']);
});

// ——— 排版 ———
const wide = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.5), 0);
test('斷行：不超寬、標點不排行首、開括號不排行尾、英文不切字、長網址才硬切、一個字都不少', () => {
  seed = 13;
  const bits = ['今天', '下午', '，', '。', '「', '」', '（', '）', ' ', 'iPad', 'Notion', '1,200', '元', '！', '記得', '、', 'https://example.com/a/very/long/path?with=query&x=1', '\n', '貓'];
  for (let i = 0; i < 400; i++) {
    const text = Array.from({ length: 30 }, () => pick(bits)).join(''), max = 4 + Math.floor(rnd() * 14), lines = wrapText(text, max, wide);
    assert.equal(lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
    lines.forEach((l, k) => { if (wide(l) <= max) return; assert.ok(pieces(l).length <= 2, `第 ${k} 行超寬：${l}`); });
  }
  assert.deepEqual(wrapText('他說「今天下雨」，所以不去。', 5, wide), ['他說「今天', '下雨」，所', '以不去。']);
  assert.deepEqual(wrapText('buy milk and cheese', 5, wide), ['buy milk', 'and cheese']); assert.deepEqual(wrapText('', 5, wide), ['']);
  assert.deepEqual(wrapText('ab\r\ncd', 9, wide), ['ab', 'cd']);
});
test('便利貼字級：塞得下的最大字；放不下時最後一行補刪節號', () => {
  const text = '把星期三的課搬到下午，記得帶 iPad', size = fitFontSize(text, 150, 150, wide, { min: 9, max: 28 }), fits = (s) => wrapText(text, 150 / s, wide).length * s * 1.4 <= 150.5;
  assert.ok(size > 9 && size <= 28 && fits(size) && (size === 28 || !fits(size + 1)), '字級 ' + size); assert.equal(fitFontSize('短', 150, 150, wide), 28);
  assert.deepEqual(clampLines(['一二三四', '五六七八', '九'], 2, 4, wide), ['一二三四', '五六七…']);
});

test('空間索引：查詢結果和一個一個比完全一樣（大小混在一起、移動、刪除之後也是）', () => {
  seed = 99;
  const idx = new SpatialIndex(), all = new Map(), make = () => { const big = rnd() < 0.05 ? 20000 : rnd() < 0.3 ? 900 : 90; return box(between(-9000, 9000), between(-9000, 9000), between(0, big), between(0, big)); };
  for (let i = 0; i < 1500; i++) { const b = make(); all.set('i' + i, b); idx.set('i' + i, b); }
  const check = () => { for (let k = 0; k < 60; k++) { const q = rnd() < 0.2 ? box(-1e5, -1e5, 2e5, 2e5) : make(), want = [...all].filter(([, b]) => G.overlaps(b, q)).map(([id]) => id).sort(); assert.deepEqual(idx.query(q).sort(), want); } };
  check();
  for (let i = 0; i < 1500; i += 3) { const b = make(); all.set('i' + i, b); idx.set('i' + i, b); } for (let i = 1; i < 1500; i += 5) { all.delete('i' + i); idx.delete('i' + i); }
  check(); const u = G.unionBoxes(all.values()), b = idx.bounds(); for (const k of ['x', 'y', 'w', 'h']) near(b[k], u[k], 1e-6);
  for (const id of [...all.keys()]) idx.delete(id); assert.equal(idx.size, 0); assert.equal(idx.levels.size, 0, '刪光之後不留空格子');
});
