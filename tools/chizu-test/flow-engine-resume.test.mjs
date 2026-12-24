// 引擎：暫停與續跑、重新整理後接著跑、不確定有沒有送出、等待與等確認還在、從失敗的地方重來、好幾個分頁。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

test('暫停後繼續；排隊；緊急停止', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, e = (id, dependsOn = [], ms = 60) => ({ id, type: 't.echo', params: { value: id, ms }, dependsOn });
    const h = F.runFlow(flow([e('a', [], 120), e('b', ['a'])])); await until(() => h.run.peek().nodes.a.status === 'running'); const p = await F.pauseRun(h.id); await wait(300); out.paused = [p, h.run.peek().status, stat(h.run.peek())];
    await F.resumeRun(h.id); const x = await h.done; out.resumed = [x.status, stat(x)];
    const id = save([e('a', [], 200)]), one = F.runFlow(id), two = F.runFlow(id), three = F.runFlow(id); await until(() => one.run.peek().status === 'running'); out.queue = [two.run.peek().status, three.run.peek().status]; two.cancel(); out.queued = [(await two.done).status, (await three.done).status, one.run.peek().status];
    const slow = F.runFlow(save([e('a', [], 5000)])); await until(() => slow.run.peek().status === 'running'); const n = await F.stopAll(); out.all = [n >= 1, (await slow.done).status];
    return out;
  });
  assert.deepEqual(r.paused, [true, 'paused', { a: 'done', b: 'idle' }]); assert.deepEqual(r.resumed, ['completed', { a: 'done', b: 'done' }]);
  assert.deepEqual(r.queue, ['queued', 'queued']); assert.deepEqual(r.queued, ['cancelled', 'completed', 'completed']); assert.deepEqual(r.all, [true, 'cancelled']);
}));

test('重新整理：做完的不重做，沒做完的接著跑，做到一半的對外步驟先問', () => withEngine(async ({ page, again }) => {
  const ids = await page.evaluate(async () => {
    localStorage.setItem('t.hang', '1');
    const a = save([{ id: 'one', type: 't.note', params: { title: '第一則' } }, { id: 'big', type: 't.echo', params: { value: '長'.repeat(9000) }, dependsOn: ['one'] }, { id: 'slow', type: 't.echo', params: { value: '{{one.noteId}}', ms: 3000 }, dependsOn: ['big'] }, { id: 'end', type: 't.echo', params: { value: '{{big.value}}' }, dependsOn: ['slow'] }], { title: '接著跑' });
    const b = save([{ id: 'send', type: 't.send', params: { value: '哈囉', hang: '1' } }, { id: 'after', type: 't.echo', params: { value: '{{send.text}}' }, dependsOn: ['send'] }], { title: '送出' });
    const y = F.runFlow(b), z = F.runFlow(b); await until(() => y.run.peek().nodes.send.status === 'running' && sent() === 1);
    const x = F.runFlow(a); await until(() => x.run.peek().nodes.slow.status === 'running');   // 慢的那條最後才開始：電腦很忙時，才不會別條還沒開始它就跑完了
    await wait(150); return { a, b, x: x.id, y: y.id, z: z.id };
  });
  await again();
  const r = await page.evaluate(async (ids) => {
    localStorage.removeItem('t.hang'); await F.startFlows(); const out = {}, live = (id) => F.live.peek().get(id)?.peek();
    await until(() => live(ids.y)?.status === 'approval'); out.doubt = [live(ids.y).nodes.send.status, sent()]; const x = await until(async () => { const v = await F.getRun(ids.x); return v.endedAt && v; }, 12000); out.x = [x.status, x.nodes.end.output.value.length > 100, store.all('note').filter((n) => n.title === '第一則').length, x.nodes.slow.output.value === x.nodes.one.output.noteId, x.log.some((l) => /接著/.test(l.text))]; out.full = (await F.getRun(ids.x)).nodes.big.output.value.length;
    out.wrong = await F.approve(ids.y, 'nope', { ok: true }); out.not = F.approve(ids.y, 'send', { ok: true }); await F.resumeRun(ids.y, { confirmUnknown: true }); const y = await until(async () => { const v = await F.getRun(ids.y); return v.endedAt && v; }); out.y = [y.status, y.nodes.send.status, y.nodes.send.assumed, y.nodes.after.status];
    const z = await until(async () => { const v = await F.getRun(ids.z); return v.endedAt && v; }); out.z = [z.status, sent()]; return out;
  }, ids);
  assert.deepEqual(r.doubt, ['unknown', 1], '沒有自動重送'); assert.deepEqual(r.x, ['completed', true, 1, true, true], '筆記沒有寫兩次'); assert.equal(r.wrong, false); assert.equal(r.not, false, '不確定的步驟不能用「確認」帶過'); assert.deepEqual(r.y, ['completed', 'done', true, 'done']); assert.deepEqual(r.z, ['completed', 2], '排隊的那一份還是會跑');
}));

test('重新整理：等待、等確認、迴圈做到一半', () => withEngine(async ({ page, again }) => {
  const ids = await page.evaluate(async () => {
    const w = save([{ id: 'w', type: 'logic.wait', params: { mode: 'for', minutes: 0.1 } }, { id: 'e', type: 't.echo', params: { value: 1 }, dependsOn: ['w'] }], { title: '等一下' });
    const a = save([{ id: 'ask', type: 'user.approval', params: { title: '要送嗎', show: '內容' } }, { id: 'e', type: 't.echo', params: { value: '{{ask.note}}' }, dependsOn: ['ask:approved'] }], { title: '問一下' });
    const l = save([{ id: 'each', type: 'logic.foreach', params: { list: ['一', '二', '三', '四'] } }, { id: 'n', type: 't.note', parent: 'each', params: { title: '迴圈{{item}}' } }, { id: 's', type: 't.echo', parent: 'each', params: { value: '{{item}}', ms: 350 }, dependsOn: ['n'] }], { title: '迴圈' });
    const x = F.runFlow(w), y = F.runFlow(a), z = F.runFlow(l); await until(() => x.run.peek().status === 'waiting' && y.run.peek().status === 'approval' && z.run.peek().nodes['each[2].s']?.status === 'running'); await wait(80); return { x: x.id, y: y.id, z: z.id, until: x.run.peek().nodes.w.until };
  });
  await again();
  const r = await page.evaluate(async (ids) => {
    await F.startFlows(); const out = {}, ended = (id) => until(async () => { const v = await F.getRun(id); return v.endedAt && v; }, 12000); const y0 = await until(() => { const v = F.live.peek().get(ids.y)?.peek(); return v?.status === 'approval' && v; }); out.ask = y0.nodes.ask.ask.title;
    const w0 = await until(() => F.live.peek().get(ids.x)?.peek()); out.same = w0.nodes.w.until === ids.until || !!w0.endedAt; await F.approve(ids.y, 'ask', { ok: true, note: '好的' });
    const [x, y, z] = await Promise.all([ended(ids.x), ended(ids.y), ended(ids.z)]); out.done = [x.status, y.status, y.nodes.e.output.value, z.status, z.nodes.each.output.count, store.all('note').map((n) => n.title).sort().join()]; return out;
  }, ids);
  assert.equal(r.ask, '要送嗎'); assert.equal(r.same, true, '等到的時間不會重算'); assert.deepEqual(r.done, ['completed', 'completed', '好的', 'completed', 4, ['一', '二', '三', '四'].map((x) => '迴圈' + x).sort().join()]);
}));

test('從失敗的地方接著跑：做完的不重做、改過的設定算數', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, id = save([{ id: 'n', type: 't.note', params: { title: '只有一則' } }, { id: 'f', type: 't.fail', params: { times: 99, status: 401, message: '帳號不對' }, dependsOn: ['n'] }, { id: 'e', type: 't.echo', params: { value: '{{n.noteId}}' }, dependsOn: ['f'] }]);
    const x = await F.runFlow(id).done; out.first = [x.status, x.error.node]; store.update(id, (f) => ({ ...f, nodes: f.nodes.map((n) => (n.id === 'f' ? { ...n, params: { times: 0 } } : n)) }));
    const h = await F.resumeRun(x.id, { from: 'failed' }), y = await h.done; out.second = [y.status, y.id !== x.id, y.resumeOf === x.id, store.all('note').filter((n) => n.title === '只有一則').length, y.nodes.e.output.value === x.nodes.n.output.noteId];
    const u = save([{ id: 's', type: 't.send', params: { value: 1, code: 'timeout' } }]), z = await F.runFlow(u).done; out.unsure = [z.status, z.nodes.s.error.unsure, sent()]; const k = await F.resumeRun(z.id, { from: 'failed' }); await until(() => k.run.peek().nodes.s.status === 'unknown'); out.ask = sent(); k.cancel(); await k.done; const no = await (await F.resumeRun(z.id, { confirmUnknown: false })).done; out.resend = [no.status, sent()]; const yes = await (await F.resumeRun(z.id, { confirmUnknown: true })).done; out.sure = [yes.status, sent()]; return out;
  });
  assert.deepEqual(r.first, ['failed', 'f']); assert.deepEqual(r.second, ['completed', true, true, 1, true]); assert.deepEqual(r.unsure, ['failed', true, 1], '對外的動作不確定結果時不自動重試'); assert.equal(r.ask, 1); assert.deepEqual(r.resend, ['failed', 2], '說沒有送出才重送'); assert.deepEqual(r.sure, ['completed', 2]);
}));

test('子流程做到一半重新整理；從指定的步驟開始；重做某一步之後的', () => withEngine(async ({ page, again }) => {
  const ids = await page.evaluate(async () => {
    const child = save([{ id: 'k', type: 't.note', params: { title: '子的' } }, { id: 'z', type: 't.echo', params: { value: '{{k.noteId}}', ms: 1500 }, dependsOn: ['k'] }], { title: '子' }), id = save([{ id: 's', type: 'logic.subflow', params: { flowId: child } }, { id: 'e', type: 't.echo', params: { value: '{{s.output.value}}' }, dependsOn: ['s'] }], { title: '母' });
    const h = F.runFlow(id); await until(async () => (await F.listRuns({ flowId: child }))[0]?.nodes.z.status === 'running'); await wait(150); return { child, id, run: h.id };
  });
  await again(); const r = await page.evaluate(async ({ child, run }) => {
    const out = {}; await F.startFlows(); const x = await until(async () => { const v = await F.getRun(run); return v.endedAt && v; }); const kids = await F.listRuns({ flowId: child }), note = store.all('note').filter((n) => n.title === '子的'); out.sub = [x.status, kids.length, note.length, x.nodes.e.output?.value === note[0]?.id];
    const id = save([{ id: 'a', type: 't.fail', params: { times: 0 } }, { id: 'b', type: 't.fail', params: { times: 0 }, dependsOn: ['a'] }, { id: 'c', type: 't.echo', params: { value: '{{a.value}}-{{b.value}}' }, dependsOn: ['b'] }]); T.tries = {}; const p = await F.runFlow(id).done; out.first = p.nodes.c.output.value; const q = await F.runFlow(id, { from: 'b' }).done; out.from = [q.status, q.nodes.c.output.value, T.tries.a]; const s = await (await F.resumeRun(p.id, { from: 'c' })).done; out.last = [s.status, s.nodes.c.output.value, T.tries.a, T.tries.b]; out.none = await F.resumeRun('run_nope'); return out;
  }, ids);
  assert.deepEqual(r.sub, ['completed', 1, 1, true], '子流程接著跑，不會重開一份'); assert.equal(r.first, '1-1'); assert.deepEqual(r.from, ['completed', '1-2', 1]); assert.deepEqual(r.last, ['completed', '1-1', 1, 2]); assert.equal(r.none, null);
}));

test('好幾個分頁：只有一頁值班；別頁關掉由這頁接手；跨頁按確認', () => withEngine(async ({ page, more }) => {
  await page.evaluate(async () => { localStorage.setItem('t.n', '0'); await F.startFlows(); });
  const two = await more(); await two.evaluate(() => F.startFlows());
  const fired = await page.evaluate(async () => { const id = save([{ id: 'e', type: 't.note', params: { title: '收到：{{trigger.title}}' } }], { trigger: { type: 'note.created' }, granted: ['notes.write', 'notes.read'] }); await F.setEnabled(id, true); return id; });
  await two.evaluate(async () => { await until(() => store.all('flow').some((f) => f.enabled)); await wait(400); store.create('task', { title: '不相干' }); store.create('note', { title: '新的一則', blocks: [{ id: 'b1', type: 'p', content: '內容' }] }); });
  const n = await page.evaluate(async (id) => { await until(async () => (await F.listRuns({ flowId: id })).some((r) => r.endedAt), 9000).catch(() => {}); await wait(1200); return [(await F.listRuns({ flowId: id })).length, store.all('note').filter((x) => x.title === '收到：新的一則').length]; }, fired);
  assert.deepEqual(n, [1, 1], '兩頁都開著也只做一次，而且不會被自己新增的筆記再觸發');
  const run = await two.evaluate(async () => { const id = save([{ id: 'ask', type: 'user.approval', params: { title: '跨頁' } }, { id: 'e', type: 't.echo', params: { value: 1 }, dependsOn: ['ask:approved'] }]), h = F.runFlow(id); await until(() => h.run.peek().status === 'approval'); return h.id; });
  assert.equal(await page.evaluate(async (id) => { await until(() => F.live.peek().get(id)?.peek().status === 'approval'); await F.approve(id, 'ask', { ok: true }); return (await until(async () => { const v = await F.getRun(id); return v.endedAt && v; })).status; }, run), 'completed');
  const left = await two.evaluate(async () => { const id = save([{ id: 'a', type: 't.echo', params: { value: 1 } }, { id: 'b', type: 't.echo', params: { value: 2, ms: 2500 }, dependsOn: ['a'] }]), h = F.runFlow(id); await until(() => h.run.peek().nodes.b.status === 'running'); await wait(100); return h.id; });
  await two.close(); const taken = await page.evaluate(async (id) => { document.dispatchEvent(new Event('visibilitychange')); const r = await until(async () => { const v = await F.getRun(id); return v.endedAt && v; }, 90000); return [r.status, r.nodes.a.status, r.nodes.b.status]; }, left); assert.deepEqual(taken, ['completed', 'done', 'done']);
}));

// 開始之前要先存紀錄、找觸發的內容，每一次花的時間不一樣；以前後按的會搶在前面（剛打開、第一次執行時最容易），等的人就等不到自己那一份開始
test('同一條流程連按三次：照按的順序一份一份跑，剛打開就按也一樣', () => withEngine(async ({ page, again }) => {
  const once = () => page.evaluate(async () => {
    const id = save([{ id: 'a', type: 't.echo', params: { value: 1, ms: 5 } }]), hs = [1, 2, 3].map(() => F.runFlow(id)), began = [];
    hs.forEach((h, i) => { const off = h.run.subscribe((v) => { if (v.status === 'running') { began.push(i + 1); queueMicrotask(() => off()); } }); });
    const done = []; await Promise.all(hs.map((h, i) => h.done.then((x) => done.push([i + 1, x.status])))); return { began: [...new Set(began)].join(''), done: done.map(([n, s]) => n + s).join(' ') };
  });
  const cold = [await once()]; await again(); cold.push(await once()); const warm = await once();
  for (const x of [...cold, warm]) assert.deepEqual(x, { began: '123', done: '1completed 2completed 3completed' });
  // 排在中間的那一份被停掉：後面的照樣輪得到，也不會搶在還在跑的前面
  const r = await page.evaluate(async () => {
    const id = save([{ id: 'a', type: 't.echo', params: { value: 1, ms: 150 } }]), [one, two, three] = [1, 2, 3].map(() => F.runFlow(id)); await until(() => one.run.peek().status === 'running'); two.cancel();
    const mid = [(await two.done).status, one.run.peek().status, three.run.peek().status]; return [mid, (await one.done).status, (await three.done).status];
  });
  assert.deepEqual(r, [['cancelled', 'running', 'queued'], 'completed', 'completed']);
}));
