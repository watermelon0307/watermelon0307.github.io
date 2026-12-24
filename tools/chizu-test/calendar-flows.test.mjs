// 日程和自動化：標記完成會觸發；日程上自己選的流程，在開始、結束、完成那一刻各跑一次，暫停的不跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

const helpers = () => {
  window.of = (trigger, more = {}) => save([{ id: 'n', type: 't.note', params: { title: '做了 {{trigger.title}}' } }], { trigger, granted: ['notes.write', 'notes.read', 'tasks.read'], ...more });
  window.count = async (id) => (await F.listRuns({ flowId: id })).filter((r) => r.endedAt).length; window.at = (minutes) => new Date(Date.now() + minutes * 60000).toISOString(); window.say = (e) => e.map((r) => r.trigger?.data?.title);
};

test('日程標記完成：一次的、重複的其中一次都算，再改別的不會又跑；分類不合的不算', () => withEngine(async ({ page }) => {
  await page.evaluate(helpers); const r = await page.evaluate(async () => {
    const A = await import('/chizu/core/agenda.mjs'), T = time, out = {}; await F.startFlows(); const all = of({ type: 'event.done' }), study = of({ type: 'event.done', category: 'study' }); for (const x of [all, study]) await F.setEnabled(x, true); await wait(300);
    const e = store.create('event', { title: '專案週會', category: 'work', startAt: at(-60), endAt: at(-10) }), key = `${e.id}@${T.dateOf(e.startAt)}`; await wait(300); out.before = await count(all);
    A.setEventStatus(A.occurrenceByKey(key), 'done'); await until(async () => (await count(all)) === 1); await wait(600); store.update(e.id, { title: '專案週會（改名）' }); await wait(700); out.once = [await count(all), await count(study), store.all('note').map((n) => n.title)];
    const s = store.create('event', { title: '日文課', category: 'study', startAt: T.atISO(T.addDays(T.today(), -1), '10:00'), endAt: T.atISO(T.addDays(T.today(), -1), '11:00'), recurrence: { freq: 'daily', interval: 1 } });
    A.setEventStatus(A.occurrenceByKey(`${s.id}@${T.addDays(T.today(), -1)}`), 'done'); await until(async () => (await count(study)) === 1); await wait(500); out.series = [await count(all), await count(study), store.peek(s.id).status !== 'done'];
    A.setEventStatus(A.occurrenceByKey(`${s.id}@${T.addDays(T.today(), -1)}`), 'scheduled'); await wait(700); out.undone = await count(all); return out;
  });
  assert.equal(r.before, 0, '新增日程不算完成'); assert.deepEqual(r.once, [1, 0, ['做了 專案週會']]); assert.deepEqual(r.series, [2, 1, true], '重複的只算那一天'); assert.equal(r.undone, 2, '改回還沒做，不會跑');
}));

test('日程自己選的流程：開始、結束、完成各跑對的那一條；暫停的、沒選到的不跑', () => withEngine(async ({ page }) => {
  await page.evaluate(helpers); const r = await page.evaluate(async () => {
    const A = await import('/chizu/core/agenda.mjs'), out = {}; const mk = (n) => of({ type: 'schedule', cron: '0 5 1 1 *' }, { title: n }), [open, end, done, off, other] = ['開場', '收尾', '完成後', '暫停的', '沒選的'].map(mk); for (const x of [open, end, done, other]) await F.setEnabled(x, true);
    const e = store.create('event', { title: '開會', startAt: new Date(Date.now() + 2500).toISOString(), endAt: new Date(Date.now() + 5500).toISOString(), flows: [{ when: 'start', id: open }, { when: 'end', id: end }, { when: 'done', id: done }, { when: 'start', id: off }] }), key = `${e.id}@${time.dateOf(e.startAt)}`; await F.startFlows();
    await until(async () => (await count(open)) === 1, 9000); out.start = [await count(open), await count(end), await count(done)]; await until(async () => (await count(end)) === 1, 9000); out.end = [await count(open), await count(end), await count(done)];
    A.setEventStatus(A.occurrenceByKey(key), 'done'); await until(async () => (await count(done)) === 1, 6000); await wait(600); out.done = [await count(open), await count(end), await count(done), await count(off), await count(other)]; out.data = store.all('note').map((n) => n.title); return out;
  });
  assert.deepEqual(r.start, [1, 0, 0]); assert.deepEqual(r.end, [1, 1, 0]); assert.deepEqual(r.done, [1, 1, 1, 0, 0]); assert.deepEqual([...new Set(r.data)], ['做了 開會'], '流程拿得到是哪一件日程');
}));
