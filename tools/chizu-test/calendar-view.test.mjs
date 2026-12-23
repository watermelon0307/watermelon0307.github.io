// 日曆的排版計算：長條排幾條、放不下時藏哪些、撞在一起的並排、拖曳的磁吸、跨午夜、每天多忙。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekLayout, packDay, pieceOn, snapTo, spanOf, fromAbs, absOf, busyByDay, busyLevel, orderItems } from '../../chizu/modules/calendar/views/lay.mjs';

const W = Array.from({ length: 7 }, (_, i) => `2026-12-${21 + i}`), day = (key, from, to = from) => ({ key, title: key, from, to, wide: true, s: null, e: null }), timed = (key, date, s, e, to = date) => ({ key, title: key, from: date, to, s, e, wide: false });

test('一週的長條：同一條上不重疊，跨週的標出左右還有', () => {
  const { bars } = weekLayout(W, [day('長', '2026-12-18', '2026-12-23'), day('短', '2026-12-23'), timed('早', '2026-12-24', 540, 600)]), at = (k) => bars.find((b) => b.item.key === k);
  assert.deepEqual([at('長').col, at('長').span, at('長').lane, at('長').left, at('長').right], [0, 3, 0, true, false]); assert.equal(at('短').lane, 1); assert.equal(at('早').lane, 0);
});
test('放不下時最後一條留給「還有幾件」，跨天的被藏掉時每一天都算到', () => {
  const list = [timed('a', W[2], 1, 2), timed('b', W[2], 3, 4), day('跨', W[2], W[4]), timed('c', W[2], 5, 6)].sort(orderItems), { bars, more } = weekLayout(W, list, 3);
  assert.equal(list[0].key, '跨'); assert.equal(more[2], 2); assert.equal(more[3], 0); assert.equal(bars.filter((b) => b.col === 2).length, 2);
  const tight = weekLayout(W, [day('x', W[0], W[1]), day('y', W[0], W[1]), day('z', W[1], W[2])], 2); for (const c of [0, 1, 2]) assert.ok(tight.bars.filter((b) => b.col <= c && c < b.col + b.span).length + (tight.more[c] ? 1 : 0) <= 2, `第 ${c} 欄不會超過兩條`);
  assert.equal(tight.more[1], 2);
});
test('同一天撞在一起的並排，右邊沒有人就佔滿；很短的也看得到', () => {
  const p = packDay([timed('a', W[0], 600, 720), timed('b', W[0], 660, 750), timed('c', W[0], 690, 720), timed('d', W[0], 800, 805)].map((i) => pieceOn(i, W[0]))), at = (k) => p.find((x) => x.item.key === k);
  assert.deepEqual([at('a').col, at('b').col, at('c').col, at('a').cols], [0, 1, 2, 3]); assert.deepEqual([at('d').cols, at('d').span], [1, 1]); assert.equal(at('d').end - at('d').s, 20);
});
test('欄位太窄改成交疊時：晚開始的往右縮一層，前面那件露出來的時間算得對；太近的不能疊', () => {
  const p = packDay([timed('a', W[0], 600, 720), timed('b', W[0], 630, 690), timed('c', W[0], 690, 720)].map((i) => pieceOn(i, W[0]))), at = (k) => p.find((x) => x.item.key === k);
  assert.deepEqual([at('a').level, at('b').level, at('c').level, at('a').deep, at('a').gap, at('a').free, at('c').free], [0, 1, 1, 1, 30, 30, Infinity]); assert.equal(packDay([timed('x', W[0], 600, 700), timed('y', W[0], 605, 700)].map((i) => pieceOn(i, W[0])))[0].gap, 5);
});
test('跨午夜的分成兩段；換算回來是同一段時間', () => {
  const i = timed('夜車', W[0], 1350, 75, W[1]); assert.deepEqual([pieceOn(i, W[0]).s, pieceOn(i, W[0]).e, pieceOn(i, W[0]).tail], [1350, 1440, false]); assert.deepEqual([pieceOn(i, W[1]).s, pieceOn(i, W[1]).e, pieceOn(i, W[1]).head], [0, 75, false]); assert.equal(pieceOn(i, W[2]), null);
  const a = absOf('2020-01-01', W[0], 1350); assert.deepEqual(fromAbs('2020-01-01', a), { date: W[0], min: 1350 }); assert.deepEqual(spanOf('2020-01-01', a, a + 90), { from: W[0], s: 1350, to: W[0], e: 1440 });
});
test('拖曳貼著格子走，靠近別的日程的頭尾就貼上去', () => { assert.equal(snapTo(607, 15), 600); assert.equal(snapTo(608, 15), 615); assert.equal(snapTo(607, 15, [610]), 610); assert.equal(snapTo(607, 15, [630]), 600); });
test('每天忙多久：重疊的只算一次，跨午夜的分給兩天', () => {
  const m = busyByDay([timed('a', W[0], 600, 720), timed('b', W[0], 660, 780), timed('c', W[1], 1380, 60, W[2]), day('整天', W[0], W[6])], W); assert.deepEqual(W.slice(0, 4).map((d) => m.get(d)), [180, 60, 60, 0]); assert.deepEqual([0, 30, 200, 400, 600].map(busyLevel), [0, 1, 2, 3, 4]);
});
