// 引擎：權限、先問我、只預覽、費用上限、撤銷。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

test('權限：沒允許過就停下來問，不會自己加；答應只算這一次', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, id = save([{ id: 's', type: 't.send', params: { value: 1 } }, { id: 'e', type: 't.echo', dependsOn: ['s'] }], { granted: [] }); let h = F.runFlow(id); await until(() => h.run.peek().status === 'approval');
    const ask = h.run.peek().nodes.s.ask; out.ask = [ask.kind, ask.perms, /寄/.test(ask.title + ask.show), sent()]; F.approve(h.id, 's', { ok: true }); const x = await h.done; out.yes = [x.status, sent(), store.peek(id).granted];
    h = F.runFlow(id); await until(() => h.run.peek().status === 'approval'); F.approve(h.id, 's', { ok: false }); const y = await h.done; out.no = [y.status, y.error.code, y.nodes.e.status, sent(), F.diagnose(y).steps.some((s) => s.action?.label === '允許')];
    F.diagnose(y).steps.find((s) => s.action?.label === '允許').action.run(); out.granted = store.peek(id).granted; const z = await F.runFlow(id).done; out.after = [z.status, sent()];
    const s = save([{ id: 'n', type: 't.send', params: { value: 1 }, onError: { mode: 'stop', retries: 0, fallback: { type: 't.note', params: { title: 'x' } } } }], { granted: ['mail.send'] }); out.need = F.neededPermissions(F.normalize(store.peek(s))); await F.setEnabled(s, true).catch((e) => { out.enable = [e.code, e.perms]; }); return out;
  });
  assert.deepEqual(r.ask.slice(0, 2), ['permission', ['mail.send']]); assert.equal(r.ask[3], 0); assert.deepEqual(r.yes, ['completed', 1, []], '答應一次不會變成以後都可以'); assert.deepEqual(r.no, ['failed', 'permission', 'idle', 1, true]);
  assert.deepEqual(r.granted, ['mail.send']); assert.deepEqual(r.after, ['completed', 2]); assert.deepEqual(r.need, ['mail.send', 'notes.write']); assert.deepEqual(r.enable, ['permission', ['notes.write']]);
}));

test('權限：後面步驟也缺的一起問，只問一次；說不要就不會再問第二次', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, nodes = [{ id: 'a', type: 't.send', params: { value: 1 } }, { id: 'b', type: 't.send', params: { value: 2 }, onError: { mode: 'continue', retries: 0 } }, { id: 'c', type: 't.note', params: { title: '丙' }, dependsOn: ['a', 'b'] }], id = save(nodes, { granted: [] }), asks = (h) => Object.values(h.run.peek().nodes).filter((n) => n.status === 'approval');
    let h = F.runFlow(id); await until(() => asks(h).length); await wait(120); const one = asks(h); out.one = [one.length, one[0].ask.perms]; F.approve(h.id, one[0].key || Object.keys(h.run.peek().nodes).find((k) => h.run.peek().nodes[k].status === 'approval'), { ok: true }); out.yes = [(await h.done).status, sent()];
    h = F.runFlow(id); await until(() => asks(h).length); await wait(80); F.approve(h.id, Object.keys(h.run.peek().nodes).find((k) => h.run.peek().nodes[k].status === 'approval'), { ok: false }); const x = await h.done; out.no = [x.status !== 'completed', sent()]; return out;
  });
  assert.deepEqual(r.one, [1, ['mail.send', 'notes.write']]); assert.deepEqual(r.yes, ['completed', 2]); assert.deepEqual(r.no, [true, 2]);
}));

test('先問我：第一個會改東西的步驟前整批列出來；不要就全部不做；只預覽什麼都不動', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, nodes = [{ id: 'read', type: 't.echo', params: { value: '標題' } }, { id: 'one', type: 't.note', params: { title: '{{read.value}}' }, dependsOn: ['read'] }, { id: 'two', type: 't.send', params: { value: '{{one.noteId}}' }, dependsOn: ['one'] }], notes = () => store.all('note').length;
    let h = F.runFlow(flow(nodes, { executionMode: 'approval' })); await until(() => h.run.peek().status === 'approval'); let ask = h.run.peek().nodes.one.ask; out.ask = [ask.kind, ask.items.map((x) => [x.id, x.known]), /會新增「標題」/.test(ask.show), h.run.peek().nodes.read.status, notes()];
    F.approve(h.id, 'one', { ok: true }); await until(() => h.run.peek().nodes.two?.status === 'approval'); ask = h.run.peek().nodes.two.ask; out.again = [ask.kind, /會送出：note_/.test(ask.show), sent()]; F.approve(h.id, 'two', { ok: true }); out.done = [(await h.done).status, notes(), sent()];
    h = F.runFlow(flow(nodes, { executionMode: 'approval' })); await until(() => h.run.peek().status === 'approval'); F.approve(h.id, 'one', { ok: false }); const x = await h.done; out.no = [x.status, notes(), sent(), x.nodes.two.status];
    const y = await F.runFlow(flow(nodes, { executionMode: 'draft' })).done; out.draft = [y.status, notes(), sent(), y.nodes.one.output.preview, y.nodes.two.output.$draft]; const z = await F.runFlow(flow(nodes), { mode: 'draft' }).done; out.mode = [z.status, notes(), sent()];
    const t = await F.testNode(flow(nodes), 'one'); out.test = [t.status, t.nodes.one.output.$draft, notes(), (await F.listRuns({})).some((q) => q.id === t.id)]; return out;
  });
  assert.deepEqual(r.ask, ['batch', [['one', true], ['two', false]], true, 'done', 0]); assert.deepEqual(r.again, ['preview', true, 0]); assert.deepEqual(r.done, ['completed', 1, 1]); assert.deepEqual(r.no, ['cancelled', 1, 1, 'idle']);
  assert.deepEqual(r.draft, ['completed', 1, 1, '會新增「標題」', true]); assert.deepEqual(r.mode, ['completed', 1, 1]); assert.deepEqual(r.test, ['completed', true, 1, false], '試跑不留紀錄');
}));

test('費用：估算、單次、每天、全部加起來的上限', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, c = (id, coins, dependsOn = [], low = coins) => ({ id, type: 't.cost', params: { coins, low }, dependsOn });
    let x = await run([c('a', 40), c('b', 40, ['a']), c('c', 40, ['b'])], { limits: { maxCostRainbowCoins: 100 } }); out.run = [x.status, x.error.code, x.cost, [...T.calls], /單次.*100.*80/.test(x.error.message), x.nodes.c.status];
    const id = save([c('a', 60)], { limits: { maxCostPerDay: 100 } }); await F.runFlow(id).done; x = await F.runFlow(id).done; out.day = [x.status, /每天/.test(x.error?.message), F.spentIn({ flowId: id })]; await F.dropRuns([x.id]); out.keep = F.spentIn({ flowId: id });
    settings.set('flow.caps', { run: null, day: 70, month: null }); x = await F.runFlow(save([c('a', 30)])).done; out.all = [x.status, x.error.message, F.limitsLeft(flow([])).day]; settings.set('flow.caps', { run: null, day: null, month: null });
    const e = F.estimate(F.normalize(flow([c('a', 50, [], 10), { id: 'each', type: 'logic.foreach', params: { list: [1], max: 4 } }, { ...c('in', 10), parent: 'each' }]))); out.guess = [e.perRun, e.nodes.map((n) => [n.id, n.low, n.high]), F.toYuan(500)];
    const child = save([c('k', 25)]); x = await F.runFlow(flow([{ id: 's', type: 'logic.subflow', params: { flowId: child } }])).done; out.sub = [x.cost, x.status]; const m = (trigger) => F.monthlyRuns({ timezone: 'Asia/Taipei', trigger }); out.month = [m({ type: 'repeat', every: 'day', time: '07:00' }), m({ type: 'schedule', cron: '* * * * *' }), m({ type: 'schedule', cron: '* * * * *', guard: { perDay: 3 } }), m({ type: 'note.created' })]; return out;
  });
  assert.deepEqual(r.run, ['failed', 'budget', 80, ['a', 'b'], true, 'failed']); assert.deepEqual(r.day, ['failed', true, 60]); assert.equal(r.keep, 60, '刪掉紀錄不會讓上限重算'); assert.equal(r.all[0], 'failed'); assert.match(r.all[1], /每天的費用上限：最多 70/); assert.equal(r.all[2], 10);
  assert.deepEqual(r.guess[0], [20, 90]); assert.deepEqual(r.guess[1], [['a', 10, 50], ['each', 0, 0], ['in', 10, 40]]); assert.equal(r.guess[2], 1); assert.deepEqual(r.sub, [25, 'completed']); assert.deepEqual(r.month, [30, 43200, 90, 30]);
}));

test('撤銷：重新整理後也能做，你後來改過的不動，送出去的說明白', () => withEngine(async ({ page, again }) => {
  const id = await page.evaluate(async () => {
    const old = store.create('note', { title: '原本', tags: ['a'] }), old2 = store.create('note', { title: '原本二' }), step = (id, type, params, dependsOn = []) => ({ id, type, params, dependsOn });
    const child = save([step('k', 't.note', { title: '子流程寫的' })]), x = await F.runFlow(save([step('n', 't.note', { title: '新的' }), step('keep', 't.note', { title: '留著' }, ['n']), step('r', 't.rename', { noteId: old.id, title: '改過' }, ['keep']), step('r2', 't.rename', { noteId: old2.id, title: '改過二' }, ['r']), step('s', 't.send', { value: 1 }, ['r2']), step('sub', 'logic.subflow', { flowId: child }, ['s'])])).done;
    store.update(x.nodes.keep.output.noteId, { title: '留著，我加了字' }); store.update(old2.id, { title: '我自己改的' }); await store.flush(); window.ids = [old.id, old2.id]; localStorage.setItem('t.ids', JSON.stringify([old.id, old2.id])); return x.id;
  });
  await again();
  const r = await page.evaluate(async (id) => { const [a, b] = JSON.parse(localStorage.getItem('t.ids')), can = await F.canRollback(id), res = await F.rollback(id), run = await F.getRun(id), left = store.all('note').filter((n) => !n.deletedAt).map((n) => n.title).sort(); return { can, res, status: run.status, a: store.peek(a).title, b: store.peek(b).title, left, twice: await F.rollback(id) }; }, id);
  assert.equal(r.can, true); assert.equal(r.res.undone, 3); assert.equal(r.status, 'rolled_back'); assert.equal(r.a, '原本'); assert.equal(r.b, '我自己改的'); assert.deepEqual(r.left, ['原本', '我自己改的', '留著，我加了字'].sort());
  assert.ok(r.res.kept.some((t) => /留著.*後來改過/.test(t))); assert.ok(r.res.kept.some((t) => /標題你後來改過/.test(t))); assert.ok(r.res.kept.some((t) => /送出去了，收不回來/.test(t))); assert.equal(r.twice.undone, 0);
}));

test('出錯就全部還原；修好後從頭重做還原掉的', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, titles = () => store.all('note').filter((n) => !n.deletedAt).map((n) => n.title), id = save([{ id: 'n', type: 't.note', params: { title: '會被還原' } }, { id: 'f', type: 't.fail', params: { times: 1 }, dependsOn: ['n'] }], { errorPolicy: 'rollback' });
    const x = await F.runFlow(id).done; out.first = [x.status, x.error.node, titles(), x.nodes.n.undone]; const y = await (await F.resumeRun(x.id, { from: 'failed' })).done; out.second = [y.status, titles()]; return out;
  });
  assert.deepEqual(r.first, ['rolled_back', 'f', [], true]); assert.deepEqual(r.second, ['completed', ['會被還原']]);
}));

// 以前「等你確認」亮出來之後還要等一次存檔才收得到答案：那一小段時間裡按下去會落空，整條就一直等（忙的時候測試也因此偶爾卡住）
test('一看到「等你確認」就回答：答案不會落空，馬上接著做', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = [];
    for (const ok of [true, false, true]) {
      const h = F.runFlow(flow([{ id: 'one', type: 't.note', params: { title: '馬上回答' } }], { executionMode: 'approval' })); let got = null;
      const off = h.run.subscribe((v) => { if (got === null && v.nodes.one?.status === 'approval') got = F.approve(h.id, 'one', { ok }); });
      const x = await Promise.race([h.done, wait(5000).then(() => ({ status: '還在等' }))]); off(); if (x.status === '還在等') h.cancel(); out.push([got, x.status]);
    }
    return out;
  });
  assert.deepEqual(r, [[true, 'completed'], [true, 'cancelled'], [true, 'completed']]);
}));
