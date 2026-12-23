// 活動簿的算法：分帳、候選時間、讀懂群組回覆。跑法：node --test tools/chizu-test/events.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { balances, settle } from '../../chizu/modules/events/split.mjs';
import { candidates, rank, voters, parseReplies, makeSlot, clashOf } from '../../chizu/modules/events/poll.mjs';
const sum = (l) => l.reduce((a, b) => a + b, 0);

test('分帳：除不盡時一塊錢都不會多也不會少；帶朋友的算兩份；沒來的不分', () => {
  const p = [{ id: 'a' }, { id: 'b' }, { id: 'c', weight: 2 }, { id: 'd', out: true }], net = balances(p, [{ amount: 1000, paidBy: 'a' }, { amount: 101, paidBy: 'b' }]); assert.equal(sum([...net.values()]), 0); assert.equal(net.get('d'), 0); assert.ok(Math.abs(net.get('c') + 550) <= 1);
  const only = balances(p, [{ amount: 300, paidBy: 'a', among: ['b', 'd'] }]); assert.deepEqual([only.get('a'), only.get('b'), only.get('d')], [300, -150, -150], '指定分給誰就算沒來也分');
});
test('轉帳次數最少，而且轉完大家都打平；付清之後不再要一次', () => {
  const net = new Map([['a', 300], ['b', -300], ['c', 500], ['d', -200], ['e', -300]]), moves = settle(net); assert.equal(moves.length, 3); for (const m of moves) { net.set(m.from, net.get(m.from) + m.amount); net.set(m.to, net.get(m.to) - m.amount); assert.ok(m.amount > 0); } assert.ok([...net.values()].every((n) => n === 0));
  const p = [{ id: 'a' }, { id: 'b' }], costs = [{ amount: 500, paidBy: 'a' }]; assert.deepEqual(settle(balances(p, costs, [{ from: 'b', to: 'a', amount: 250 }])), []); const many = new Map(Array.from({ length: 30 }, (_, i) => ['p' + i, i % 2 ? 100 + i : -(100 + i + 1)])); many.set('z', -sum([...many.values()])); assert.ok(settle(many).length <= 30, '人很多也算得完');
});
test('候選時間：只挑要的日子和時段，撞到自己的行程會標出來', () => {
  const s = candidates({ from: '2026-12-26', days: 9, which: 'rest', spans: ['noon'], now: 0, busy: [{ title: '牙醫', startAt: '2026-12-26T11:30:00+08:00', endAt: '2026-12-26T12:30:00+08:00' }].map((b) => ({ ...b, startAt: new Date('2026-12-26T11:30').toISOString(), endAt: new Date('2026-12-26T12:30').toISOString() })) }); assert.equal(s.length, 4); assert.deepEqual(s[0].clash, ['牙醫']); assert.equal(s[1].clash, undefined);
  const day = makeSlot('2026-12-26', null); assert.equal(day.allDay, true); assert.deepEqual(clashOf(day, [{ title: '整天出差', allDay: true, startAt: '2026-12-26', endAt: '2026-12-26' }]), [], '整天的標記（例如生日）不算有事');
});
test('群組回覆：號碼、範圍、都可以、不行和勉強、聊天紀錄的時間都看得懂；閒聊不會被當成回覆', () => {
  const slots = ['1', '2', '3', '4'].map((id) => ({ id: 's' + id, startAt: '2026-12-2' + id })), out = parseReplies('下午 3:20 小安：1、3 可以\n阿哲 都可以\nMina：2 不行，其他可以\nRyan 1-2 可以，3 勉強\n大頭 都不行\n阿嬤：收到，辛苦了\n今天天氣真好', slots), s = (n) => { const p = out.find((x) => x.name === n); return p && slots.map((k) => p.when[k.id] || '-').join(''); };
  assert.deepEqual([s('小安'), s('阿哲'), s('Mina'), s('Ryan'), s('大頭')], ['ynyn', 'yyyy', 'ynyy', 'yym-', 'nnnn']); assert.equal(out.length, 5);
});
test('同一個人回兩次以比較晚的為準；排名先看可以的人數', () => {
  const people = voters([{ name: '小安', when: { s1: 'n' }, at: '2026-12-02' }], [{ title: '小 安', at: '2026-12-01', answers: { name: '小 安', when: { s1: 'y' } } }, { title: '阿哲', at: '2026-12-03', answers: { name: '阿哲', when: { s1: 'm', s2: 'y' } } }]); assert.equal(people.length, 2); assert.equal(people.find((p) => p.name === '小安').when.s1, 'n'); assert.equal(rank([{ id: 's1', startAt: '1' }, { id: 's2', startAt: '2' }], people)[0].slot.id, 's2');
});
