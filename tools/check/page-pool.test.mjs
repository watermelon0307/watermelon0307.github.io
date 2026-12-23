import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { contextLimit, rotateCases, drain } from './page-pool.mjs';

test('context counts respect memory, core and explicit limits', () => {
  const limit = (cpus, gib, requested, ci = true) =>
    contextLimit({cpus, memory: gib * 1024 ** 3, requested, ci});
  assert.equal(limit(4, 16), 6);
  assert.equal(limit(2, 7), 5);
  assert.equal(limit(1, 8), 1);
  assert.equal(limit(4, 4), 3);
  assert.equal(limit(4, 16, undefined, false), 3);
  assert.equal(limit(8, 16, '2'), 2);
  assert.equal(limit(8, 16, '19'), 8);
  assert.equal(limit(2, 7, 'invalid'), 5);
  assert.equal(limit(0, 0), 1);
});

test('filtered pages keep their site index, all jobs run once, and simultaneous work is bounded', async () => {
  for (const tones of [6, 36]) {
    const pages = [3, 8, 19, 29, 41, 97, 131].map(index => ({index, pg: 'page' + index}));
    const cases = index => Array.from({length:tones}, (_, i) => [index, (index + i) % 3, i]);
    const ids = (pg, c) => [pg, ...c].join('-');
    const old = pages.flatMap(p => cases(p.index).map(c => ids(p.pg, c)));
    const queue = rotateCases(pages, cases, (p, c) => ids(p.pg, c));
    assert.deepEqual(queue.slice().sort(), old.slice().sort());
    assert.deepEqual(queue.slice(0, pages.length), pages.map(p => ids(p.pg, cases(p.index)[0])));
    let running = 0, high = 0;
    const done = [];
    await drain(queue, 6, async job => {
      high = Math.max(high, ++running);
      await setImmediate();
      done.push(job);
      running--;
    });
    assert.equal(high, 6);
    assert.equal(running, 0);
    assert.deepEqual(done.sort(), old.sort());
  }
});

test('empty and uneven selections have no phantom or dropped cases', async () => {
  await drain([], 3, () => assert.fail('empty batch'));
  const tasks = rotateCases([{index:2}, {index:0}, {index:6}], i => i === 2 ? ['a','b'] : i ? ['c'] : [], (p, c) => [p.index, c]);
  assert.deepEqual(tasks, [[2,'a'],[6,'c'],[2,'b']]);
  const results = [];
  await drain(tasks, 1, async x => { results.push(x); });
  assert.deepEqual(results, tasks);
});
