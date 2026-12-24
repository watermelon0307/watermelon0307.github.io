// 分割畫面的排列（純計算）：貼邊、少一格、放不下就收、拖格線、讀壞掉的設定
import test from 'node:test';
import assert from 'node:assert/strict';
import { leaves, clean, without, swapped, dock, beside, need, fits, folded, thirds, place, drag, evened, gridOf, shapeOf, SHAPES, toward, MIN_W, MIN_H, BAR } from '../../chizu/core/tiles.mjs';

const K = ['a', 'b', 'c'], shape = (id) => SHAPES.find((s) => s.id === id).make(K), desk = { w: 1208, h: 854 }, near = (x, y, say) => assert.ok(Math.abs(x - y) <= 1, `${say || ''}${x} 應該差不多是 ${y}`);

test('貼到畫面的某一邊：同方向就多一欄，不同方向就多一層', () => {
  assert.deepEqual(dock('a', 'b', 'right'), { dir: 'row', kids: ['a', 'b'], r: [1, 1] }); assert.deepEqual(leaves(dock('a', 'b', 'left')), ['b', 'a']);
  assert.equal(shapeOf(dock(shape('row'), 'c', 'right')), 'cols'); assert.equal(shapeOf(dock(shape('col'), 'c', 'bottom')), 'rows');
  assert.equal(shapeOf(dock({ dir: 'col', kids: ['b', 'c'], r: [1, 1] }, 'a', 'left')), 'left'); assert.equal(shapeOf(dock({ dir: 'row', kids: ['b', 'c'], r: [1, 1] }, 'a', 'top')), 'top');
  const moved = dock(shape('cols'), 'c', 'left'); assert.deepEqual(leaves(moved), ['c', 'a', 'b'], '本來就在裡面的是移過去，不是多一格');
});
test('關掉一格：剩一格就不分割，剩兩格會攤平', () => {
  assert.equal(without(shape('row'), 'a'), 'b'); assert.equal(shapeOf(without(shape('left'), 'a')), 'col'); assert.equal(shapeOf(without(shape('left'), 'c')), 'row');
  assert.deepEqual(without({ dir: 'row', kids: ['a', { dir: 'col', kids: ['b', 'c'], r: [1, 1] }], r: [3, 1] }, 'b').r, [3, 1]); assert.equal(without('a', 'a'), null);
});
test('交換、放在某一格旁邊', () => {
  assert.deepEqual(leaves(swapped(shape('left'), 'a', 'c')), ['c', 'b', 'a']); assert.equal(shapeOf(beside(shape('row'), 'c', 'b', 'bottom')), 'left'); assert.equal(shapeOf(beside(shape('row'), 'c', 'b', 'right')), 'cols');
});
test('放不下就少一格，留最近用過的；高度也要夠', () => {
  assert.deepEqual(need(shape('cols')), { w: MIN_W * 3 + BAR * 2, h: MIN_H }); assert.deepEqual(need(shape('left')), { w: MIN_W * 2 + BAR, h: MIN_H * 2 + BAR });
  assert.ok(fits(shape('cols'), desk)); assert.ok(!fits(shape('cols'), { w: 1000, h: 854 })); assert.ok(fits(shape('cols'), { w: 1000, h: 854, spare: 156 }), '側欄收窄就放得下');
  assert.deepEqual(leaves(folded(shape('cols'), { w: 1000, h: 854 }, ['c', 'a', 'b'])), ['a', 'c']); assert.equal(folded(shape('row'), { w: 700, h: 854 }, ['b', 'a']), 'b'); assert.equal(folded(shape('left'), { w: 1208, h: 854, one: true }, K), 'a', '手機不分割');
  assert.equal(shapeOf(folded(shape('left'), { w: 1208, h: 500 }, K)), 'row', '太矮就不能上下分');
});
test('第三格往長的那一邊切；平板直向的上下分再加一格是切成左右', () => {
  const ok = (t, box) => shapeOf(thirds(t, 'c', box).find((x) => fits(x, box)) || 'a'); assert.equal(ok(shape('row'), desk), 'left'); assert.equal(ok(shape('col'), desk), 'top'); assert.equal(ok(shape('row'), { w: 1200, h: 500 }), 'cols'); assert.equal(ok(shape('col'), { w: 700, h: 1100 }), 'rows');
});
test('位置：加起來剛好填滿，每一格都不會小於最小', () => {
  for (const s of SHAPES.filter((x) => x.id !== 'rows')) { const { cells, bars } = place(s.make(K), desk); for (const c of Object.values(cells)) { assert.ok(c.w >= MIN_W - 0.5 && c.h >= MIN_H - 0.5, s.id); assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= desk.w + 0.5 && c.y + c.h <= desk.h + 0.5, s.id); } const area = [...Object.values(cells), ...bars].reduce((n, c) => n + c.w * c.h, 0); near(area / (desk.w * desk.h) * 1000, 1000, s.id); assert.equal(bars.length, s.n - 1); }
  const thin = place({ dir: 'row', kids: ['a', 'b'], r: [1, 99] }, desk).cells; near(thin.a.w, MIN_W);
});
test('拖格線：只動兩邊那兩格，碰到最小就停；雙擊回到平均', () => {
  const t = drag(shape('cols'), [], 0, 30, desk), c = place(t, desk).cells, was = place(shape('cols'), desk).cells; near(c.a.w, was.a.w + 30); near(c.c.w, was.c.w, '第三欄不動：'); near(place(drag(shape('row'), [], 0, 9999, desk), desk).cells.b.w, MIN_W);
  const l = drag(shape('left'), [1], 0, -50, desk), y = place(l, desk).cells, y0 = place(shape('left'), desk).cells; near(y.b.h, y0.b.h - 50); near(y.a.w, y0.a.w); const e = place(evened(l, [1]), desk).cells; near(e.b.h, e.c.h);
});
test('CSS 的格子：每一格一塊，碰到邊的才算碰到', () => {
  const g = gridOf(shape('left')); assert.equal(g.area.a, '1 / 1 / -1 / 2'); assert.equal(g.area.b, '1 / 3 / 2 / 4'); assert.equal(g.area.c, '3 / 3 / 4 / 4'); assert.equal(g.bars.length, 2); assert.deepEqual([g.edge.b.bottom, g.edge.c.bottom, g.edge.c.top, g.edge.a.bottom], [false, true, false, true]);
  const h = gridOf(shape('top')); assert.equal(h.area.a, '1 / 1 / 2 / -1'); assert.equal(h.area.c, '3 / 3 / 4 / 4'); assert.deepEqual([h.edge.a.bottom, h.edge.b.top, h.edge.b.left, h.edge.b.right], [false, false, true, false]); assert.match(h.cols, /^minmax\(360px, 500fr\) 9px minmax\(360px, 500fr\)$/);
});
test('存起來的排列壞掉時不會讓畫面打不開', () => {
  assert.equal(clean(null, K), null); assert.equal(clean({ dir: 'x', kids: ['a', 'b'] }, K), null); assert.equal(clean({ dir: 'row', kids: ['a', 'a', 'z'] }, K), 'a'); assert.deepEqual(clean({ dir: 'row', kids: ['a', 'b'], r: [NaN, -3] }, K).r, [1, 1]);
  assert.equal(shapeOf(clean({ dir: 'row', kids: ['a', { dir: 'row', kids: ['b', 'c'], r: [1, 1] }], r: [1, 2] }, K)), 'cols');
});
test('用方向鍵找旁邊那一格', () => {
  const go = (t, k, w) => toward(t, k, w, desk); assert.equal(go(shape('left'), 'a', 'right'), 'b'); assert.equal(go(shape('left'), 'b', 'down'), 'c'); assert.equal(go(shape('left'), 'c', 'left'), 'a'); assert.equal(go(shape('left'), 'a', 'left'), null); assert.equal(go(shape('top'), 'c', 'up'), 'a');
});
