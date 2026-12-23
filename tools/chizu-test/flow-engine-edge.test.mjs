// 引擎的邊角：沒有 navigator.locks、離線、緊急停止、輪詢類觸發器、大量資料、錯誤處理流程、等某件事發生。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

test('沒有 navigator.locks 的瀏覽器：一樣只有一頁值班，關掉後由另一頁接手', () => withEngine(async ({ page, more }) => {
  assert.equal(await page.evaluate(() => !!navigator.locks), false); const two = await more(), lead = () => import('/chizu/flow/engine/tabs.mjs').then((m) => m.leading.peek());
  const id = await page.evaluate(async () => { await F.startFlows(); const id = save([{ id: 'n', type: 't.note', params: { title: '做了' } }], { trigger: { type: 'task.created' }, granted: ['notes.write', 'tasks.read'] }); await F.setEnabled(id, true); return id; }); await two.evaluate(() => F.startFlows());
  await page.waitForFunction(() => import('/chizu/flow/engine/tabs.mjs').then((m) => m.leading.peek())); await two.waitForTimeout(1200); assert.deepEqual([await page.evaluate(lead), await two.evaluate(lead)], [true, false]);
  await two.evaluate(() => { store.create('task', { title: '另一頁新增的' }); }); assert.equal(await page.evaluate(async (id) => { await until(async () => (await F.listRuns({ flowId: id })).some((r) => r.endedAt)); await wait(800); return (await F.listRuns({ flowId: id })).length; }, id), 1);
  await page.close(); await two.waitForFunction(() => import('/chizu/flow/engine/tabs.mjs').then((m) => m.leading.peek()), null, { timeout: 15000 });
}, { init: () => { Object.defineProperty(Navigator.prototype, 'locks', { get: () => undefined, configurable: true }); } }));

test('離線：還沒送出的先等，連上後接著做；緊急停止擋住對外的動作', () => withEngine(async ({ page }) => {
  const ctx = page.context(); await page.evaluate(() => run([{ id: 's', type: 't.echo', params: { value: 1 } }]));   // 正式環境離線時模組由快取給；這裡先載入一次
  await ctx.setOffline(true); await page.evaluate(() => { window.h = F.runFlow(flow([{ id: 's', type: 't.send', params: { value: 1 } }, { id: 'e', type: 't.echo', params: { value: 'ok' }, dependsOn: ['s'] }])); });
  assert.deepEqual(await page.evaluate(async () => { await until(() => h.run.peek().status === 'waiting'); return [h.run.peek().nodes.s.why, sent()]; }), ['offline', 0]); await ctx.setOffline(false); assert.deepEqual(await page.evaluate(async () => [(await h.done).status, sent()]), ['completed', 1]);
  await page.evaluate(async () => { const R = await import('/chizu/flow/registry.mjs'); window.W = { on: 0, off: 0 }; R.defineTrigger({ type: 'rss', name: '訂閱', outputs: [], fields: [], watch: () => { W.on++; return () => { W.off++; }; } }); await F.startFlows(); await F.setEnabled(save([{ id: 'e', type: 't.echo' }], { trigger: { type: 'rss' }, granted: [] }), true).catch((e) => { throw new Error(e.message); }); await until(() => W.on === 1); });
  await ctx.setOffline(true); await page.evaluate(() => until(() => W.off === 1)); await ctx.setOffline(false); await page.evaluate(() => until(() => W.on === 2));   // 離線時不去問，連上再開始
  const r = await page.evaluate(async () => { window.WMCP = { stopped: () => true }; const x = await run([{ id: 'a', type: 't.echo', params: { value: 1 } }, { id: 's', type: 't.send', params: { value: 1 }, dependsOn: ['a'] }]); window.WMCP = { stopped: () => false }; const y = await (await F.resumeRun(x.id)).done; return [x.status, x.error.code, x.nodes.a.status, F.diagnose(x).why, y.status, sent()]; });
  assert.deepEqual([r[0], r[1], r[2], r[4], r[5]], ['failed', 'emergency', 'done', 'completed', 2]); assert.match(r[3], /緊急停止/);
}));

test('輪詢類觸發器：開始聽、送資料、停用就收掉、同一則不重複；錯誤處理流程；等某件事發生', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const R = await import('/chizu/flow/registry.mjs'), out = {}, W = { on: 0, off: 0 }; R.defineTrigger({ type: 't.feed', name: '測試來源', icon: 'rss', perm: 'net.read', outputs: [{ id: 'title', name: '標題', type: 'text', sample: '範例' }], fields: [], watch: ({ emit, trigger }) => { W.on++; W.emit = emit; W.q = trigger.q; return () => { W.off++; }; } }); await F.startFlows();
    const id = save([{ id: 'e', type: 't.echo', params: { value: '{{trigger.title}}' } }], { trigger: { type: 't.feed', q: 1 }, granted: [] }); out.lack = await F.setEnabled(id, true).then(() => 'ok', (e) => e.perms); store.update(id, { granted: ['net.read'] }); await F.setEnabled(id, true); await until(() => W.on === 1); W.emit({ title: '甲' }, { key: 'k1' }); await wait(200); W.emit({ title: '甲' }, { key: 'k1' }); W.emit({ title: '乙' }); await until(async () => (await F.listRuns({ flowId: id })).filter((x) => x.endedAt).length >= 2); await wait(300); out.got = (await F.listRuns({ flowId: id })).map((x) => x.nodes.e.output?.value).sort();
    store.update(id, { trigger: { ...store.peek(id).trigger, q: 2 } }); await until(() => W.on === 2); out.changed = [W.off, W.q]; await F.setEnabled(id, false); await until(() => W.off === 2); out.stopped = W.off; out.sample = F.sampleData({ type: 't.feed' }).title;
    const fix = save([{ id: 'n', type: 't.note', params: { title: '{{trigger.name}}：{{trigger.message}}' } }], { title: '處理' }), bad = save([{ id: 'f', type: 't.fail', params: { message: '壞掉了' } }], { title: '會壞的', errorFlowId: fix }); store.update(fix, { errorFlowId: fix }); await F.runFlow(bad).done; await until(() => store.all('note').some((n) => n.title === '會壞的：壞掉了')); await F.runFlow(save([{ id: 'f', type: 't.fail' }], { title: '自己處理自己' })).done; out.error = (await F.listRuns({ flowId: fix })).length;
    const h = F.runFlow(flow([{ id: 'w', type: 'logic.wait', params: { mode: 'event', trigger: { type: 'task.done' }, maxMinutes: 5 } }, { id: 'e', type: 't.echo', params: { value: '{{w.data.title}}' }, dependsOn: ['w'] }])); await until(() => h.run.peek().status === 'waiting' || h.run.peek().endedAt); const t = store.create('task', { title: '買牛奶' }); await wait(600); store.update(t.id, { status: 'done' }); const x = await h.done; out.event = [x.status, x.nodes.e.output?.value, x.error?.message]; return out;
  });
  assert.deepEqual(r.lack, ['net.read']); assert.deepEqual(r.got, ['乙', '甲'].sort()); assert.deepEqual(r.changed, [1, 2], '改了設定就重新聽'); assert.equal(r.stopped, 2); assert.equal(r.sample, '範例'); assert.equal(r.error, 1); assert.deepEqual(r.event.slice(0, 2), ['completed', '買牛奶']);
}));

test('大量：五百筆的迴圈跑得完、紀錄不會太大；二十次排隊滿了會說', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, t0 = performance.now(), list = Array.from({ length: 500 }, (_, i) => ({ title: '第' + i, body: '長'.repeat(400) })), id = save([{ id: 'each', type: 'logic.foreach', params: { list, max: 500, parallel: 5 } }, { id: 'a', type: 't.echo', parent: 'each', params: { value: '{{item.title}}{{item.body}}' } }, { id: 'end', type: 't.echo', params: { value: '{{each.count}}' }, dependsOn: ['each'] }]), x = await F.runFlow(id).done;
    out.big = [x.status, x.nodes.end.output.value, x.nodes.each.output.results.length <= 500, JSON.stringify(await F.getRun(x.id)).length < 1500000, (await db.keys('kv')).filter((k) => String(k).startsWith(`flow.out:${x.id}:`)).length <= 510]; out.ms = Math.round(performance.now() - t0);
    const slow = save([{ id: 'a', type: 't.echo', params: { ms: 3000 } }]), first = F.runFlow(slow), more = []; let err = null; for (let i = 0; i < 25 && !err; i++) try { more.push(F.runFlow(slow)); } catch (e) { err = [e.code, e.message]; } out.queue = [more.length, err]; first.cancel(); for (const h of more) h.cancel(); await Promise.all(more.map((h) => h.done)); return out;
  });
  assert.deepEqual(r.big, ['completed', 500, true, true, true]); assert.ok(r.ms < 40000, `跑了 ${r.ms} 毫秒`); assert.equal(r.queue[1]?.[0], 'limit'); assert.ok(r.queue[0] >= 19 && r.queue[0] <= 21, String(r.queue[0])); assert.match(r.queue[1][1], /排隊/); console.log(`# 五百筆 ${r.ms} 毫秒`);
}));

test('煞車：十分鐘內被觸發太多次就先暫停；安靜時段的通知收著，結束後一次說', () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const R = await import('/chizu/flow/registry.mjs'), out = {}; let emit; R.defineTrigger({ type: 't.feed', name: '測試來源', outputs: [], fields: [], watch: (o) => { emit = o.emit; return () => {}; } }); await F.startFlows();
    const id = save([{ id: 'e', type: 't.echo' }], { trigger: { type: 't.feed' }, title: '一直跑' }); await F.setEnabled(id, true); await until(() => emit); for (let i = 0; i < 60; i++) emit({ i }); await wait(1500); out.sixty = store.peek(id).enabled; for (let i = 0; i < 60; i++) emit({ i }); await until(() => !store.peek(id).enabled); await wait(300); const n = (await F.listRuns({ flowId: id, limit: 500 })).length; out.stopped = [store.peek(id).enabled, n > 0 && n <= 100];
    settings.set('remind.quiet', { on: true, from: '00:00', to: '23:59' }); settings.set('flow.quiet', { on: true, mode: 'mute' }); Object.defineProperty(document, 'hidden', { value: true, configurable: true }); await F.runFlow(save([{ id: 'f', type: 't.fail' }], { title: '半夜壞掉' })).done; await until(async () => (await db.kvGet('flow.hush'))?.some((x) => /半夜壞掉/.test(x.title))); out.held = true;
    settings.set('remind.quiet', { on: false, from: '22:00', to: '07:00' }); const { flushHeld } = await import('/chizu/flow/engine/notice.mjs'); await flushHeld(); out.after = (await db.kvGet('flow.hush')) ?? null; return out;
  });
  assert.equal(r.sixty, true, '六十次還不算太多'); assert.deepEqual(r.stopped, [false, true]); assert.equal(r.held, true); assert.equal(r.after, null);
}));
