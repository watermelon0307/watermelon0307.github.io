// 各部分接起來才看得到的行為：連線的檢查、「權限」頁管得到流程、重新整理後的迴圈、等你確認的提示、沒有模型時的排序、步驟的搜尋。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';

// 共用一個瀏覽器：所有測試一起跑時，每開一個都要排隊
test('芝芝 Flow 接起來', (t) => withEngine(async ({ page, again }) => {
  await t.test('用到連線的步驟：連線不在、沒有允許要做的事，存檔時就說出來', async () => {
    const r = await page.evaluate(() => {
      const link = (allow) => settings.set('connect.list', allow ? [{ id: 'conn_a', service: 'webdav', name: 'NAS', allow }] : []);
      const issues = () => F.validate(F.normalize({ title: '備份', trigger: { type: 'manual' }, nodes: [{ id: 'b', type: 'backup.run', name: '備份', params: { source: 'notes', target: 'conn_a' }, dependsOn: ['trigger'] }] })).filter((x) => x.level === 'error' && x.field === 'target');
      link(null); const gone = issues(); link(['read']); const lack = issues(); link(['read', 'update']); const fine = issues(); link(null); return { gone: gone[0]?.text, lack: lack[0]?.text, open: lack[0]?.open?.path, fine: fine.length };
    });
    assert.match(r.gone, /已經中斷/); assert.match(r.lack, /「NAS」還沒允許「修改」/); assert.equal(r.open, '#/flow/connect/conn_a'); assert.equal(r.fine, 0);
  });

  await t.test('「權限」頁設成不允許，以前允許過的流程也不能做；改回來可以接著跑', async () => {
    const r = await page.evaluate(async () => {
      settings.set('perm.class', { create: 'deny' }); const id = save([{ id: 'a', type: 't.echo', params: { value: '好' } }, { id: 'b', type: 't.note', params: { title: '補貨' }, dependsOn: ['a'] }]), notes = () => store.all('note').filter((n) => n.title === '補貨').length;
      const one = await F.runFlow(id).done, out = { one: [one.status, one.error.code, notes()], text: one.error.message, fix: (await F.diagnose(one)).steps[0].action.label };
      settings.set('perm.class', { create: 'allow' }); await F.resumeRun(one.id); await until(() => notes()); const last = (await F.listRuns({ limit: 1 }))[0]; await until(async () => (await F.getRun(last.id)).status === 'completed'); out.two = [notes(), T.calls.filter((x) => x === 'a').length]; settings.set('perm.class', {}); return out;
    });
    assert.deepEqual(r.one, ['failed', 'ruled', 0]); assert.match(r.text, /「權限」頁把「建立」設成不允許/); assert.equal(r.fix, '打開權限'); assert.deepEqual(r.two, [1, 1], '做好的第一步不重做');
  });

  await t.test('迴圈做到一半重新整理：做完的那一輪還是「完成」，也不會重做', async () => {
    const id = await page.evaluate(async () => {
      const f = save([{ id: 'each', type: 'logic.foreach', params: { list: ['甲', '乙', '丙'] } }, { id: 'write', type: 't.note', parent: 'each', params: { title: '{{item}}' } }, { id: 'slow', type: 't.echo', parent: 'each', params: { value: '{{item}}', ms: 1200 }, dependsOn: ['write'] }]);
      const r = F.runFlow(f); await until(() => r.run.peek().nodes['each[1].slow']?.status === 'running'); await wait(150); return r.id;
    });
    await again();
    const r = await page.evaluate(async (id) => {
      await F.startFlows(); await until(() => F.live.peek().get(id)); const now = F.live.peek().get(id).peek().nodes, first = [now['each[0].write']?.status, now['each[0].slow']?.status];
      const end = await until(async () => { const v = await F.getRun(id); return v.endedAt && v; }); return { first, status: end.status, notes: store.all('note').map((n) => n.title).filter((x) => '甲乙丙'.includes(x)).sort().join('') };
    }, id);
    assert.deepEqual(r.first, ['done', 'done']); assert.equal(r.status, 'completed'); assert.equal(r.notes, ['甲', '乙', '丙'].sort().join(''));
  });

  await t.test('等你確認的提示：在哪裡回答都會收掉', async () => {
    await page.waitForSelector('.sh', { timeout: 30000 });
    const r = await page.evaluate(async () => {
      settings.set('flow.notify', { ok: 'none', bad: 'app', ask: 'app' }); const toasts = () => [...document.querySelectorAll('.cz-toast:not(.is-out)')].filter((t) => /等你確認/.test(t.textContent)).length;
      const r = F.runFlow(save([{ id: 'q', type: 'user.approval', params: { title: '可以嗎' } }], { title: '問一下' })); await until(() => toasts() === 1); F.approve(r.id, 'q', { ok: true }); await until(() => toasts() === 0, 5000); const { status } = await r.done; settings.set('flow.notify', { ok: 'none', bad: 'none', ask: 'none' }); return status;
    });
    assert.equal(r, 'completed');
  });

  await t.test('沒有模型時：說了快到期的放最上面，就真的放最上面；好幾步合起來的通知用流程的名稱當標題', async () => {
    const r = await page.evaluate(async () => {
      const day = time.today(); store.create('task', { title: '整理相簿' }); store.create('task', { title: '交企劃書', due: day });
      const x = await F.runFlow(flow([{ id: 'w', type: 't.echo', params: { value: '晴天，25 度' } }, { id: 't', type: 'tasks.get_pending', params: { scope: 'all' } }, { id: 'ai', type: 'ai.generate', params: { prompt: '整理成一份簡報。如果有快到期的任務，就放在最上面。', format: 'markdown' }, dependsOn: ['w', 't'] }, { id: 'tell', type: 'notification.send', params: {}, dependsOn: ['w', 't'] }], { title: '早上整理', granted: ['tasks.read', 'ai.generate', 'notification.send'] })).done;
      const { alerts } = await import('/chizu/core/remind.mjs'); return { status: x.status, text: x.nodes.ai.output.text, card: alerts.peek().at(-1) };
    });
    assert.equal(r.status, 'completed'); assert.ok(r.text.indexOf('交企劃書') >= 0 && r.text.indexOf('交企劃書') < r.text.indexOf('25 度'), r.text); assert.match(r.text.split('\n')[0], /先做/); assert.equal(r.card.title, '早上整理'); assert.doesNotMatch(r.card.body, /【/);
  });

  await t.test('找步驟：說法前後對調也找得到，觸發方式和步驟分得開', async () => {
    const r = await page.evaluate(async () => { const { findSteps } = await import('/chizu/modules/flow/editor/library.mjs'), names = (q) => findSteps([...F.triggerList(), ...F.nodeList()], q).map((d) => d.type); return { note: names('新增筆記'), none: names('外星人登陸計畫') }; });
    assert.ok(r.note.includes('note.create') && r.note.includes('note.created'), r.note.join(' ')); assert.deepEqual(r.none, []);
  });
}, { path: '/chizu/#/notes' }));
