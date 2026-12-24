// 觸發器：什麼時候會執行、時間到了開始、錯過補做、次數與間隔、不重複、等停筆、安靜時段、總開關、啟用前的檢查。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

const helpers = () => { window.of = (trigger, more = {}) => save([{ id: 'n', type: 't.note', params: { title: '做了' } }], { trigger, granted: ['notes.write', 'notes.read', 'tasks.read'], ...more }); window.count = async (id) => (await F.listRuns({ flowId: id })).filter((r) => r.endedAt).length; window.body = (t) => ({ title: t, blocks: [{ id: 'b', type: 'p', content: t }] }); };

test('接下來什麼時候執行：每天、每週、每月最後一天、隔週、時區、例外日期、日程前', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const n = (trigger, o = {}, more = {}) => F.nextRuns({ timezone: 'Asia/Taipei', trigger, createdAt: '2026-12-01T00:00:00+08:00', ...more }, { from: '2026-12-23T18:00:00+08:00', count: 3, ...o }).map((x) => new Date(x).toISOString()), out = {};
    out.day = n({ type: 'repeat', every: 'day', time: '07:00' }); out.week = n({ type: 'repeat', every: 'week', days: [1, 5], time: '09:30' }); out.month = n({ type: 'repeat', every: 'month', monthDay: -1, time: '22:00' }); out.two = n({ type: 'repeat', every: 'week', days: [2], interval: 2, time: '07:00' });
    out.ny = n({ type: 'repeat', every: 'day', time: '07:00' }, { count: 1 }, { timezone: 'America/New_York' }); out.skip = n({ type: 'repeat', every: 'day', time: '07:00', guard: { exceptDates: ['2026-12-24', '2026-12-26'], until: '2026-12-27' } }, { count: 9 }); out.cron = n({ type: 'schedule', cron: '0 9 1 * *' }); out.until = n({ type: 'repeat', every: 'day', time: '07:00' }, { count: 99, until: 3 }).length; out.manual = n({ type: 'manual' });
    store.create('event', { title: '專案週會', startAt: '2026-12-24T10:30:00+08:00', endAt: '2026-12-24T11:30:00+08:00' }); out.event = n({ type: 'event.start', beforeMinutes: 30 }, { count: 1 }); out.say = [F.describeTrigger({ type: 'repeat', every: 'day', time: '07:00' }), F.describeTrigger({ type: 'manual' }), F.describeTrigger({}), F.describeTrigger(null)]; return out;
  });
  assert.deepEqual(r.day, ['2026-12-23T23:00:00.000Z', '2026-12-24T23:00:00.000Z', '2026-12-25T23:00:00.000Z']); assert.deepEqual(r.week, ['2026-12-25T01:30:00.000Z', '2026-12-28T01:30:00.000Z', '2027-01-01T01:30:00.000Z']); assert.deepEqual(r.month, ['2026-12-31T14:00:00.000Z', '2027-01-31T14:00:00.000Z', '2027-02-28T14:00:00.000Z']);
  assert.deepEqual(r.two.map((x) => x.slice(0, 10)), ['2026-12-28', '2027-01-11', '2027-01-25'], '從建立後的第一次開始隔'); assert.deepEqual(r.ny, ['2026-12-23T12:00:00.000Z']); assert.deepEqual(r.skip.map((x) => x.slice(0, 10)), ['2026-12-24', '2026-12-26']); assert.equal(r.cron[0], '2027-01-01T01:00:00.000Z'); assert.equal(r.until, 3); assert.deepEqual(r.manual, []);
  assert.deepEqual(r.event, ['2026-12-24T02:00:00.000Z']); assert.match(r.say[0], /07:00/); assert.ok(r.say.every((s) => typeof s === 'string' && s));
}));

test('時間到了：只做一次，記下這次是哪個時刻；重新整理不會再做一次', () => withEngine(async ({ page, again }) => {
  await page.evaluate(helpers); const id = await page.evaluate(async () => { await F.startFlows(); await wait(300); store.update(of({ type: 'schedule', cron: '不是排程' }), { enabled: true }); const id = of({ type: 'once', at: new Date(Date.now() + 1800).toISOString() }); await F.setEnabled(id, true); await until(() => count(id)); await wait(500); return id; });
  await again(); await page.evaluate(helpers); const r = await page.evaluate(async (id) => { await F.startFlows(); await wait(900); const [x] = await F.listRuns({ flowId: id }); return [await count(id), x.source, x.status, Date.parse(x.due) === Date.parse(store.peek(id).trigger.at), store.peek(id).lastRun.status, F.missed.peek().length]; }, id);
  assert.deepEqual(r, [1, 'schedule', 'completed', true, 'completed', 0], '旁邊有一條排程寫壞了，也不受影響');
}));

test('錯過的：每條只列一筆、補做只做一次、略過；設定成自動補或不管', () => withEngine(async ({ page, again }) => {
  await page.evaluate(helpers); const ids = await page.evaluate(async () => { const ago = (n) => { const d = new Date(Date.now() - n * 60000); return [d.getHours(), d.getMinutes()]; }, [h, m] = ago(120), id = of({ type: 'repeat', every: 'day', time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}` }), b = of({ type: 'schedule', cron: `${ago(30)[1]} * * * *` }), off = of({ type: 'repeat', every: 'day', time: '00:01' }); for (const x of [id, b]) await F.setEnabled(x, true); for (const x of [id, b]) store.update(x, { enabledAt: '2026-01-01T00:00:00+08:00' }); await store.flush(); await db.kvSet('flow.clock', new Date(Date.now() - 5 * 86400000 - 3600000).toISOString()); return { id, b, off }; });
  await again(); await page.evaluate(helpers); const r = await page.evaluate(async ({ id, b }) => {
    const out = {}; await F.startFlows(); await until(() => F.missed.value.length === 2); const m = F.missed.peek().find((x) => x.flowId === id); out.list = [m.count, F.missed.peek().find((x) => x.flowId === b).count > 100, await count(id)]; const h = await F.runMissed([m]); await h[0].done; await wait(300); out.run = [h.length, await count(id), F.missed.peek().length, (await F.listRuns({ flowId: id }))[0].trigger.data.late];
    await F.skipMissed(); out.skip = [F.missed.peek().length, await count(b), (await db.kvGet('flow.late')).length]; return out;
  }, ids);
  assert.equal(r.list[0], 5); assert.equal(r.list[1], true); assert.equal(r.list[2], 0, '先問，不會自己跑'); assert.deepEqual(r.run, [1, 1, 1, true], '錯過五次也只補一次'); assert.deepEqual(r.skip, [0, 0, 0]);
  // 當作這一次從來沒做過（做過的不會再補一遍），看三種設定各會怎樣
  const go = async (how) => { await page.evaluate(async (how) => { settings.set('flow.missed', how); await db.kvSet('flow.clock', new Date(Date.now() - 3 * 86400000).toISOString()); for (const f of store.all('flow')) { store.update(f.id, { lastRun: null }); await db.kvDel('flow.fired:' + f.id); } await store.flush(); await wait(300); }, how); await again(); await page.evaluate(helpers); return page.evaluate(async ({ id }) => { const before = await count(id); await F.startFlows(); await wait(1500); return [(await count(id)) - before, F.missed.peek().length]; }, ids); };
  assert.deepEqual(await go('run'), [1, 0], '自動補一次'); assert.deepEqual(await go('skip'), [0, 0]);
}));

test('限制：每天幾次、最短間隔、同一件事不重複、總開關、不會觸發自己或繞一圈', () => withEngine(async ({ page }) => {
  await page.evaluate(helpers); const r = await page.evaluate(async () => {
    const out = {}; await F.startFlows(); const day = of({ type: 'task.created', guard: { perDay: 2 } }), gap = of({ type: 'task.created', guard: { minGapMinutes: 10 } }), done = of({ type: 'task.done' }); for (const x of [day, gap, done]) await F.setEnabled(x, true); await wait(200);
    const t = store.create('task', { title: '一' }); await wait(900); store.create('task', { title: '二' }); await wait(900); store.create('task', { title: '三' }); await until(async () => (await count(day)) === 2); await wait(900); out.limits = [await count(day), await count(gap)];
    store.update(t.id, { status: 'done', doneAt: time.nowISO() }); await until(() => count(done)); out.data = (await F.listRuns({ flowId: done }))[0].trigger.data.title; for (const x of [day, gap, done]) await F.setEnabled(x, false);
    const loop = save([{ id: 'm', type: 't.make' }], { trigger: { type: 'task.created' }, granted: ['notes.write', 'tasks.read'] }), a = save([{ id: 'e', type: 't.echo' }], { title: '甲' }), b = save([{ id: 'e', type: 't.echo' }], { title: '乙', trigger: { type: 'flow.done', flowId: a }, granted: [] }); store.update(a, { trigger: { ...store.peek(a).trigger, type: 'flow.done', flowId: b } });
    const { defineNode } = await import('/chizu/flow/registry.mjs'); defineNode({ type: 't.make', name: '新增待辦', group: 'action', icon: 'x', level: 'create', perm: 'notes.write', fields: [], outputs: [], run: async () => { const { value, undoId } = await (await import('/chizu/flow/nodes/util.mjs')).write('新增待辦', () => store.create('task', { title: '流程做的' })); return { taskId: value.id, undoId }; } });
    for (const x of [loop, a, b]) await F.setEnabled(x, true); await wait(200); store.create('task', { title: '四' }); await until(() => count(loop)); await wait(1500); out.self = await count(loop); await F.runFlow(a).done; await until(() => count(b)); await wait(700); out.ring = [await count(a), await count(b)];
    settings.set('flow.on', false); await wait(100); store.create('task', { title: '五' }); await wait(1200); out.master = [await count(loop), (await F.runFlow(a).done).status]; return out;
  });
  assert.deepEqual(r.limits, [2, 1]); assert.equal(r.data, '一'); assert.equal(r.self, 1, '自己新增的待辦不會再觸發自己'); assert.deepEqual(r.ring, [1, 1], '甲乙互相觸發，繞一圈就停'); assert.deepEqual(r.master, [1, 'completed'], '總開關關掉只停自動的，手動還能按');
}));

test('停筆才算、安靜時段先放著、檔案、啟用前的檢查', () => withEngine(async ({ page }) => {
  await page.evaluate(helpers); const r = await page.evaluate(async () => {
    const out = {}; await F.startFlows(); const note = store.create('note', body('草稿')), id = of({ type: 'note.updated', quietMinutes: 0.03 }); await F.setEnabled(id, true); await wait(200); for (let i = 0; i < 4; i++) { store.update(note.id, body('第' + i)); await wait(500); } out.typing = await count(id); await until(() => count(id), 12000); await wait(600); out.settled = [await count(id), (await F.listRuns({ flowId: id }))[0].trigger.data.title]; await F.setEnabled(id, false);
    settings.set('remind.quiet', { on: true, from: '00:00', to: '23:59' }); settings.set('flow.quiet', { on: true, mode: 'hold' }); const h = of({ type: 'task.created' }); await F.setEnabled(h, true); await wait(150); store.create('task', { title: '晚上' }); await wait(1200); out.hold = [await count(h), Object.values(await db.kvGet('flow.later')).length]; settings.set('flow.quiet', { on: false, mode: 'mute' }); await F.setEnabled(h, false);
    const bad = async (x) => F.setEnabled(x, true).then(() => 'ok', (e) => e.code); out.bad = [await bad(of({ type: 'once', at: '2020-01-01T00:00:00Z' })), await bad(of({ type: 'repeat', every: 'day', time: '07:00' }, { granted: [] })), await bad('flow_nope'), await bad(save([], { trigger: { type: 'repeat', every: 'day', time: '07:00' } }))]; return out;
  });
  assert.equal(r.typing, 0); assert.deepEqual(r.settled, [1, '第3']); assert.deepEqual(r.hold, [0, 1]); assert.deepEqual(r.bad.slice(0, 3), ['invalid', 'permission', 'notfound']); assert.equal(r.bad[3], 'invalid');
}));
