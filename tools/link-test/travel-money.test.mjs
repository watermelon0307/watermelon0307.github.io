// 旅行手帳的花費：分帳、匯率、誰該給誰。金額錯一元就是錯，所以拿隨機資料一直算。
import { strict as assert } from 'node:assert';
import { toMinor, toText, plain, money, rateOf, convert, split, shares, sums, settle } from '../../os/mini/travel/money.mjs';
let seed = 20261223; const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; }, total = (l) => l.reduce((a, b) => a + b, 0);

// 打進去的字
for (const [t, cur, v] of [['1240', 'TWD', 1240], ['1,240', 'TWD', 1240], ['１２．５', 'USD', 1250], ['0.1', 'USD', 10], ['.5', 'EUR', 50], ['12.345', 'USD', 1235], ['12.5', 'JPY', 13], ['19.99', 'USD', 1999], ['1.005', 'USD', 101], ['', 'TWD', null], ['.', 'TWD', null], ['-5', 'TWD', null], ['12a', 'TWD', null], ['1e5', 'TWD', null], ['99999999999999', 'TWD', null]]) assert.equal(toMinor(t, cur), v, t + ' ' + cur);
for (const [v, cur, t] of [[1250, 'USD', '12.50'], [1200, 'USD', '12'], [5, 'USD', '0.05'], [0, 'TWD', '0'], [1240, 'TWD', '1240']]) assert.equal(toMinor(toText(v, cur), cur), v, t);
assert.equal(toText(1200, 'USD'), '12'); assert.equal(plain(1234567, 'TWD'), '1,234,567'); assert.equal(plain(-1250, 'USD'), '−12.50'); assert.equal(plain(5, 'USD'), '0.05'); assert.equal(money(1240, 'TWD'), 'NT$ 1,240'); assert.equal(money(-300, 'JPY'), '−¥ 300');
// 匯率：十進位照算，不經過浮點數
assert.equal(convert(3200, 'JPY', 'TWD', '0.2135'), 683); assert.equal(convert(1999, 'USD', 'TWD', '32.5'), 650); assert.equal(convert(100, 'TWD', 'USD', '0.0308'), 308); assert.equal(convert(7, 'TWD', 'TWD', null), 7); assert.equal(convert(5, 'JPY', 'TWD', '0.1'), 1);
for (const x of ['', '0', '0.0', 'abc', '-1', '1.2.3', null]) assert.equal(rateOf(x), null, String(x)); assert.equal(convert(100, 'JPY', 'TWD', '0'), null);
assert.equal(convert(9007199254, 'JPY', 'TWD', '0.213'), 1918533441);
// 分開：加起來永遠等於總額，沒有人多過一個最小單位；同一筆每次分的都一樣
for (let i = 0; i < 4000; i++) { const n = 1 + rnd(9), t = rnd(1e6), w = Array.from({ length: n }, () => rnd(5)), out = split(t, w, 'x' + i), sum = total(w); assert.equal(total(out), sum ? t : 0); out.forEach((v, k) => { if (sum) assert.ok(Math.abs(v - t * w[k] / sum) < 1); if (!w[k]) assert.equal(v, 0); }); assert.deepEqual(out, split(t, w, 'x' + i)); }
{ const who = [0, 0, 0]; for (let i = 0; i < 900; i++) split(100, [1, 1, 1], 'c' + i).forEach((v, k) => { if (v === 34) who[k]++; }); assert.ok(who.every((x) => x > 220), '零頭要輪流：' + who); }
// 一趟旅行：三種分法、外幣、還錢、還沒設匯率
const cost = (id, data) => ({ id, data }), rates = { JPY: '0.2135', USD: '32.5' }, list = [
  cost('1', { amt: 3200, cur: 'JPY', by: 'a', who: ['a', 'b'], cat: 'eat' }), cost('2', { amt: 1001, cur: 'TWD', by: 'b', who: ['a', 'b', 'c'], cat: 'go' }),
  cost('3', { amt: 9000, cur: 'JPY', by: 'c', who: ['a', 'b', 'c'], how: 'share', sh: { a: 2, b: 1, c: 1 }, cat: 'stay' }), cost('4', { amt: 1500, cur: 'TWD', by: 'a', who: ['b', 'c'], how: 'exact', ex: { b: 900, c: 600 }, cat: 'shop' }), cost('5', { amt: 500, cur: 'TWD', pay: { from: 'b', to: 'a' } })];
let s = sums(list, 'TWD', rates); assert.equal(total(Object.values(s.net)), 0); assert.equal(s.total, 683 + 1001 + 1922 + 1500); assert.equal(total(Object.values(s.by)), s.total); assert.equal(total(Object.values(s.own)), s.total); assert.equal(total(Object.values(s.cats)), s.total); assert.deepEqual(s.skip, []);
assert.deepEqual(shares(list[3], 'TWD', rates).list, [['b', 900], ['c', 600]]);
s = sums([...list, cost('6', { amt: 50000, cur: 'KRW', by: 'a', who: ['a', 'b'] })], 'TWD', rates); assert.deepEqual(s.skip, ['KRW']); assert.equal(total(Object.values(s.net)), 0);
s = sums([cost('7', { amt: 80, by: 'a', who: [] })], 'TWD', {}); assert.deepEqual([s.net.a, s.own.a], [0, 80]);
// 誰該給誰：轉完每個人都是 0，次數跟窮舉出來的最少次數一樣
const check = (net) => { const out = settle(net), left = { ...net }; for (const x of out) { assert.ok(x.v > 0 && x.from !== x.to); left[x.from] += x.v; left[x.to] -= x.v; } assert.ok(Object.values(left).every((v) => v === 0), JSON.stringify([net, out])); return out; };
const fewest = (v) => { v = v.filter(Boolean); if (!v.length) return 0; let best = 99; const a = v[0]; for (let i = 1; i < v.length; i++) if (a * v[i] < 0) { const r = v.slice(1); r[i - 1] += a; best = Math.min(best, 1 + fewest(r)); } return best; };
for (let i = 0; i < 500; i++) { const n = 2 + rnd(5), v = Array.from({ length: n - 1 }, () => rnd(13) - 6); v.push(-total(v)); const out = check(Object.fromEntries(v.map((x, k) => ['p' + k, x]))); assert.equal(out.length, fewest(v), JSON.stringify(v)); }
assert.deepEqual(settle({ a: 0, b: 0 }), []); assert.equal(check({ a: 500, b: -500, c: 300, d: -300 }).length, 2); assert.equal(check({ a: 700, b: -400, c: -300 }).length, 2);
for (const n of [14, 15, 40]) { const v = Array.from({ length: n - 1 }, () => rnd(4000) - 2000); v.push(-total(v)); const t = Date.now(), out = check(Object.fromEntries(v.map((x, k) => ['p' + k, x]))); assert.ok(out.length <= n - 1); assert.ok(Date.now() - t < 1500); }
console.log('✓ 旅行花費：分帳、匯率、最少次數的結清，錢一元都不會少');
