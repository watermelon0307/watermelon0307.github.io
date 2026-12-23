// 決策盤的算法：抽得公平、讀得懂選項、敏感度算得對。跑法：node --test tools/chizu-test/decide.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { randInt, pickWeighted, shuffle, sample, readOptions } from '../../chizu/modules/decide/random.mjs';
import { totals, sensitivity, gap } from '../../chizu/modules/decide/score.mjs';

test('抽得公平：每一面的次數差不多，會偏的零頭會被丟掉重抽', () => {
  const n = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 60000; i++) n[randInt(6)]++; const chi = n.reduce((s, x) => s + (x - 10000) ** 2 / 10000, 0); assert.ok(chi < 30, `卡方 ${chi.toFixed(1)}`);
  const real = crypto.getRandomValues, seq = [4294967295, 7]; crypto.getRandomValues = (b) => { b[0] = seq.shift(); return b; }; try { assert.equal(randInt(6), 1); assert.equal(seq.length, 0, '4294967295 超過 6 的整數倍，要重抽'); } finally { crypto.getRandomValues = real; }
});
test('放三份的機會就是三倍；洗牌不會少也不會多', () => {
  let a = 0; for (let i = 0; i < 40000; i++) if (pickWeighted([3, 1]) === 0) a++; assert.ok(Math.abs(a / 40000 - 0.75) < 0.015); assert.equal(pickWeighted([0, 0]), -1); const l = Array.from({ length: 50 }, (_, i) => i); assert.deepEqual(shuffle(l).sort((x, y) => x - y), l); assert.equal(new Set(sample(l, 10)).size, 10); assert.equal(sample(l, 99).length, 50);
});
test('選項：換行、頓號、還是，都讀得懂；重複的只留一個', () => {
  assert.deepEqual(readOptions('1. 拉麵\n2. 便當\n\n- 水餃'), ['拉麵', '便當', '水餃']); assert.deepEqual(readOptions('火鍋、燒肉還是義式？'), ['火鍋', '燒肉', '義式']); assert.deepEqual(readOptions('要，不要，要'), ['要', '不要']);
});
const os = [{ id: 'a', name: '實習' }, { id: 'b', name: '暑修' }], cs = [{ id: 'x', name: '發展', weight: 4 }, { id: 'y', name: '壓力', weight: 2 }], sc = { a: { x: 5, y: 1 }, b: { x: 2, y: 5 } };
test('總分照比重算，沒打分的格子不會被當成 0 分', () => {
  const t = totals(os, cs, sc); assert.equal(Math.round(t[0].total), Math.round((4 * 5 + 2 * 1) / 30 * 100)); assert.equal(Math.round(gap(t)), Math.round((22 - 18) / 30 * 100)); const half = totals(os, cs, { a: { x: 5 } }); assert.equal(half[0].total, 100); assert.equal(half[0].full, false); assert.equal(half[1].total, null);
});
test('敏感度：說得出哪一項、變到多少，結果會換人；怎麼變都一樣時不亂說', () => {
  const s = sensitivity(os, cs, sc), x = s.find((k) => k.id === 'x'); assert.equal(x.flip.name, '暑修'); assert.equal(x.flip.up, false); assert.ok(Math.abs(x.flip.weight - 8 / 3) < 0.06, '4x+2 與 …：發展降到 2.67 以下換人'); const [p, q] = x.segments; assert.equal(p.id, 'b'); assert.equal(q.id, 'a'); assert.equal(q.to, 5);
  assert.ok(sensitivity(os, cs, { a: { x: 5, y: 5 }, b: { x: 1, y: 1 } }).every((k) => !k.flip && k.segments.length === 1)); assert.deepEqual(sensitivity(os, cs, {}), []);
});
