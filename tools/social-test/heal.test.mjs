// 小程式裡有一筆內容怪到畫不出來：只收起那一筆，其他照常；跟內容無關的錯不亂收。不開瀏覽器。
globalThis.window = globalThis;
import { strict as assert } from 'node:assert';
import { MiniStore } from '../../os/mini/store.mjs';

const make = (list) => { const s = new MiniStore('room', 'album'); s.sync = async () => {}; s.absorb(list.map((x, i) => ({ rev: i + 1, ver: 1, kind: 'photo', author: 'b', pos: i, made: '2026-12-23T00:00:0' + (i % 10) + 'Z', changed: '2026-12-23T00:00:0' + (i % 10) + 'Z', data: {}, ...x }))); return s; };
const names = (s) => s.list('photo').map((x) => { if (x.data.bad) x.data.none.big(); return x.id; });
const some = (n, bad) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, data: bad.includes(i) ? { bad: 1 } : {} }));

{ // 一筆
  const s = make(some(5, [3])); assert.throws(() => names(s));
  const r = s.heal(() => names(s)); assert.deepEqual(r, { out: ['p0', 'p1', 'p2', 'p4'], n: 1 });
  assert.deepEqual(names(s), ['p0', 'p1', 'p2', 'p4'], '收起之後，下一次重畫不用再找一遍'); assert.deepEqual(s.broken().map((x) => x.id), ['p3']);
  assert.equal(s.get('p3'), null);
  s.absorb([{ id: 'p3', rev: 99, ver: 2, kind: 'photo', author: 'b', pos: 3, made: '2026-12-23T00:00:03Z', changed: '2026-12-23T00:01:00Z', data: {} }]);
  assert.deepEqual(names(s), ['p0', 'p1', 'p2', 'p3', 'p4'], '那一筆被改好就回來'); assert.equal(s.broken().length, 0);
}
{ // 很多筆，畫的次數不能跟著變成幾百次
  const s = make(some(200, [0, 77, 78, 199])); let n = 0; const r = s.heal(() => { n++; return names(s); });
  assert.equal(r.n, 4); assert.equal(r.out.length, 196); assert.ok(n < 80, '畫了 ' + n + ' 次');
}
{ // 上層壞掉：只算上層那一筆，不連累其他本
  const s = make([{ id: 'c1', parent: 'a' }, { id: 'c2', parent: 'a' }, { id: 'c3', parent: 'b' }, { id: 'a', kind: 'album', data: { bad: 1 } }, { id: 'b', kind: 'album' }]);
  const draw = () => s.list('album').map((x) => { if (x.data.bad) throw new Error('畫不出來'); return x.id + ':' + s.list('photo', { parent: x.id }).map((p) => p.id); });
  assert.deepEqual(s.heal(draw), { out: ['b:c3'], n: 1 });
}
{ // 單獨都好好的，放在一起才壞：從最近改的開始收
  const s = make(some(6, []).map((x, i) => ({ ...x, data: { slot: i === 1 || i === 4 ? 'same' : i } })));
  const draw = () => { const seen = new Set(); return s.list('photo').map((x) => { if (seen.has(x.data.slot)) throw new Error('撞在一起'); seen.add(x.data.slot); return x.id; }); };
  const r = s.heal(draw); assert.ok(r.out.includes('p0') && r.out.includes('p1')); assert.ok(!r.out.includes('p4'));
}
{ // 跟內容無關的錯：一筆都不收，照原樣丟出去
  const s = make(some(5, [])); assert.equal(s.heal(() => { throw new Error('程式寫錯'); }), null); assert.equal(s.broken().length, 0); assert.equal(names(s).length, 5);
}
console.log('✓ 有一筆怪資料時只收起那一筆，改好就回來；程式自己的錯不亂收');
