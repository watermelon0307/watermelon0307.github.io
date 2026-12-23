// 專案的計算：欄、進度、輪到誰、里程碑那條線、時間軸。node --test tools/social-test/project-model.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as M from '../../os/mini/project-model.mjs';
const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime(), now = at(2026, 12, 23), C = (o) => ({ id: o.id || 'x', title: '', pos: 0, made: at(2026, 12, 1), due: null, duty: null, state: '', ...o, data: o.data || {} });
const novel = { made: at(2026, 12, 1), due: null, data: M.KINDS.novel.data };

test('欄：照順序、刪掉的欄裡的卡片回到第一欄、一欄都沒有時給預設', () => {
  const l = M.lanes(novel); assert.deepEqual(l.map((x) => x.n), ['大綱', '草稿', '修稿', '完稿']);
  assert.equal(M.laneOf(C({ state: 'gone' }), l).id, 'a'); assert.equal(M.lanes({ data: {} }).length, 3); assert.equal(M.nextLane(C({ state: 'c' }), l).id, 'z'); assert.equal(M.nextLane(C({ state: 'z' }), l), null);
});
test('進度：字數、檢查清單、在第幾欄；完成一律算滿', () => {
  const l = M.lanes(novel); assert.equal(M.portion(C({ data: { have: 500, want: 2000 } }), l), 0.25); assert.equal(M.portion(C({ data: { k_a: { t: '1', d: true }, k_b: { t: '2' } } }), l), 0.5); assert.equal(M.portion(C({ state: 'z', data: { have: 1, want: 9 } }), l), 1);
  const w = M.whole(novel, [C({ data: { have: 4000 } }), C({ state: 'z', data: { have: 6000 } })]); assert.deepEqual([w.have, w.goal, w.part, w.done, w.all], [10000, 100000, 0.1, 1, 2]);
});
test('輪到你：過期的先，沒期限的看誰離完成最近；完成的、別人的不算', () => {
  const cards = [C({ id: 'a', duty: 'me', state: 'b' }), C({ id: 'b', duty: 'me', state: 'c' }), C({ id: 'c', duty: 'me', due: at(2026, 12, 20) }), C({ id: 'd', duty: 'me', state: 'z', due: 1 }), C({ id: 'e', duty: 'you', due: 1 })];
  assert.deepEqual(M.turn(novel, cards, 'me').map((x) => x.id), ['c', 'b', 'a']);
});
test('期限怎麼說', () => {
  assert.equal(M.until(at(2026, 12, 23), now).text, '今天'); assert.equal(M.until(at(2026, 12, 21), now).text, '晚了 2 天'); assert.equal(M.until(at(2027, 1, 20), now).text, '2027/1/20'); assert.equal(M.until(at(2026, 12, 28), now).text, '剩 5 天'); assert.equal(M.goalText(100000), '10 萬'); assert.equal(M.goalText(42300), '42,300');
});
test('里程碑的線：點不會疊、第一個不會掉出去', () => {
  const s = (id, d, done) => ({ id, due: d, state: done ? 'done' : '' }), r = M.ribbon(novel, [s('a', at(2026, 12, 2), 1), s('b', at(2026, 12, 3)), s('c', at(2027, 3, 1))], now);
  assert.equal(r.next.id, 'b'); assert.ok(r.dots[1].x - r.dots[0].x > 0.13); assert.ok(r.dots[0].x >= 0); assert.equal(r.dots[2].x, 1); assert.equal(M.ribbon(novel, [], now), null);
  const many = M.ribbon(novel, Array.from({ length: 9 }, (_, i) => s('m' + i, at(2026, 12, 24) + i)), now); assert.ok(many.dots.every((d) => d.x >= -1e-9 && d.x <= 1));
});
test('里程碑的名字：再長、再近都不會疊，也不會掉出去；短的就放在自己的點正下方', () => {
  const look = (xs, name) => M.tips(xs.map((x) => ({ x, name, note: '剩 3 天' }))), long = '印刷廠交件之前最後一次校對';
  for (const xs of [[0, 0.2, 1], [0.8, 1], [0, 0.14, 0.28], [0.72, 0.86, 1], [1], [0]]) look(xs, long).forEach((d, i, t) => { assert.ok(d.left >= 0 && d.left + d.w <= 1 + 1e-9); if (i) assert.ok(d.left >= t[i - 1].left + t[i - 1].w); });
  const s = look([0.1, 0.5, 0.9], '大綱'); assert.ok(Math.abs(s[1].left + s[1].w / 2 - 0.5) < 1e-9); assert.deepEqual(M.tips([]), []);
});
test('時間軸：從星期一開始、條的長度是天數、沒期限的另外放、跨月', () => {
  const t = M.timeline(novel, [C({ id: 'a', due: at(2026, 12, 26), data: { from: '2026-12-24' } }), C({ id: 'b' }), C({ id: 'c', state: 'z' })], [{ id: 's', due: at(2027, 1, 10) }], now);
  assert.equal(new Date(t.from).getDay(), 1); assert.equal(t.rows[0].n, 3); assert.deepEqual(t.loose.map((c) => c.id), ['b']); assert.ok(t.months.some((m) => /2027 年 1 月/.test(m.label))); assert.equal(t.months.reduce((n, m) => n + m.n, 0), t.days);
});
test('成員：加進來的人照順序，手上有卡片的也算，各有幾張', () => {
  const p = { ...novel, data: { ...novel.data, m_u2: { r: '校稿', o: 2 }, m_u1: { r: '作者', o: 1 }, m_u9: null } }, r = M.crew(p, [C({ id: 'a', duty: 'u1' }), C({ id: 'b', duty: 'u1', state: 'z' }), C({ id: 'c', duty: 'u3' }), C({ id: 'd' })]);
  assert.deepEqual(r.map((x) => [x.id, x.role, x.in, x.now, x.end]), [['u1', '作者', true, 1, 1], ['u2', '校稿', true, 0, 0], ['u3', '', false, 1, 0]]);
});
test('章節名稱', () => { assert.deepEqual([0, 9, 10, 19, 20, 34].map(M.chapter), ['第一章', '第十章', '第十一章', '第二十章', '第二十一章', '第三十五章']); });
