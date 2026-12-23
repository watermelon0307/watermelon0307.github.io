// 工作室頁面：真的在瀏覽器裡操作一遍。只保護重要的行為（執行、確認、撤掉金鑰、匯入、版本、停止）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

// 測試自己的節點：不依賴節點庫，跑得快、結果固定
const nodes = (page) => page.evaluate(async () => {
  const R = await import('/chizu/flow/registry.mjs'), { store } = await import('/chizu/core/store.mjs'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const N = (d) => R.defineNode({ icon: 'cube', group: 'action', level: 'read', fields: [], outputs: [{ id: 'text', name: '文字', type: 'text' }], ...d });
  N({ type: 'test.say', name: '說一句', fields: [{ id: 'text', label: '內容', type: 'text' }], run: async (c) => { await wait(120); return { text: c.params.text || '好' }; } });
  N({ type: 'test.slow', name: '慢慢做', run: async (c) => { for (let i = 0; i < 80; i++) { if (c.signal.aborted) throw new Error('停了'); await wait(100); } return { text: '' }; } });
  N({ type: 'test.bad', name: '會失敗的', run: async () => { throw Object.assign(new Error('對方拒絕了目前的登入憑證。'), { status: 401, code: '401' }); } });
  N({ type: 'test.http', name: '送出去', level: 'external', fields: [{ id: 'token', label: '金鑰', type: 'secret' }, { id: 'conn', label: '帳號', type: 'connection' }, { id: 'project', label: '專案', type: 'project' }, { id: 'body', label: '內容', type: 'longtext' }], run: async () => ({ text: '' }) });
  if (!R.nodeType('user.approval')) N({ type: 'user.approval', name: '等我確認', group: 'approval', fields: [{ id: 'title', label: '標題', type: 'text' }], ports: [{ id: 'approved', label: '同意' }, { id: 'rejected', label: '不同意' }], run: async (c) => { const a = await c.approve({ title: c.params.title, show: '內容' }); return { $port: a.ok ? 'approved' : 'rejected' }; } });
  if (!R.triggerType('manual')) R.defineTrigger({ type: 'manual', name: '手動', icon: 'pointer', fields: [], outputs: [], describe: () => '按下按鈕' });
  const make = (title, list, more = {}) => store.create('flow', { title, trigger: { type: 'manual' }, executionMode: 'auto', nodes: list.map(([id, type, params = {}], i) => ({ id, type, name: R.nodeType(type)?.name || id, params, dependsOn: i ? [list[i - 1][1] === 'user.approval' ? `${list[i - 1][0]}:approved` : list[i - 1][0]] : [] })), ...more }).id;
  return { ok: make('做得完的', [['a', 'test.say', { text: '第一句' }], ['b', 'test.say']]), ask: make('要確認的', [['a', 'test.say'], ['ok', 'user.approval', { title: '可以嗎' }], ['b', 'test.say']]), bad: make('會失敗的流程', [['a', 'test.say'], ['b', 'test.bad'], ['c', 'test.say']]), slow: make('很慢的', [['a', 'test.slow']]), out: make('要分享的', [['a', 'test.http', { token: '{{secret:mine}}', conn: 'conn_123', project: 'project_9', body: '寄到 someone@example.com，用 sk-abcdefghijklmnopqrstuvwx' }]], { desc: '分享用' }) };
});
const to = async (page, hash, wait) => { await page.evaluate((h) => { location.hash = h; }, hash); if (wait) await page.waitForSelector(wait); };
const real = (page) => page.errors.filter((e) => !/404|Failed to load resource|沒有載入/.test(e));

test('工作室', { timeout: 110000 }, async (t) => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/flow', reduced: true }); await page.waitForSelector('.fs-home'); const id = await nodes(page); await page.waitForTimeout(300);
  const key = (x) => page.locator(`.fs-key[data-id="${x}"]`), stat = (x) => page.evaluate(async (x) => (await import('/chizu/core/store.mjs')).store.peek(x).lastRun?.status, x);

  await t.test('按一下就跑，做完留下結果', async () => {
    await to(page, '#/flow/quick', '.fs-key'); await key(id.ok).locator('.fs-key-main').click(); await page.waitForSelector(`.fs-key[data-id="${id.ok}"].is-run`); await page.waitForSelector(`.fs-key[data-id="${id.ok}"]:not(.is-run)`);
    assert.equal(await stat(id.ok), 'completed');
  });
  await t.test('停下來等確認，同意之後才繼續', async () => {
    await key(id.ask).locator('.fs-key-main').click(); await page.waitForSelector(`.fs-key[data-id="${id.ask}"].is-ask`); await key(id.ask).locator('.fs-key-main').click();
    await page.locator('.fs-asks .fs-ok .cz-btn').first().click(); await page.waitForFunction(async (x) => (await import('/chizu/core/store.mjs')).store.peek(x).lastRun?.status === 'completed', id.ask);
  });
  await t.test('失敗的看得到原因，紀錄裡數得到，批次刪除真的刪掉', async () => {
    await key(id.bad).locator('.fs-key-main').click(); await page.waitForFunction(async (x) => (await import('/chizu/core/store.mjs')).store.peek(x).lastRun?.status === 'failed', id.bad);
    await key(id.bad).locator('.fs-key-why').click(); await page.waitForSelector('.fs-dh'); assert.match(await page.locator('.fs-doc').innerText(), /會失敗的.*沒有成功[\s\S]*停在第 2 步，共 3 步/);
    await to(page, '#/flow/runs', '.fs-run1'); await page.waitForFunction(() => document.querySelectorAll('.fs-kinds b')[1]?.textContent === '1'); assert.equal(await page.locator('.fs-run1').count(), 3);
    await page.locator('.fs-kinds button').nth(1).click(); await page.waitForFunction(() => document.querySelectorAll('.fs-run1').length === 1);
    await page.locator('.fs-run1 a').click({ button: 'right' }); await page.getByText('刪除這筆').click(); await page.getByRole('button', { name: '刪除', exact: true }).click(); await page.waitForFunction(() => document.querySelectorAll('.fs-kinds b')[1]?.textContent === '0'); assert.equal(await page.locator('.fs-run1').count(), 0);
  });
  await t.test('緊急停止：正在跑的停下來，總開關也關掉', async () => {
    await to(page, '#/flow/quick', '.fs-key'); await key(id.slow).locator('.fs-key-main').click(); await page.waitForSelector(`.fs-key[data-id="${id.slow}"].is-run`);
    await to(page, '#/today', '.fs-float'); await to(page, '#/flow/settings', '.fs-master'); await page.getByRole('button', { name: '緊急停止' }).click(); await page.getByRole('button', { name: '全部停下' }).click();
    await page.waitForSelector('.fs-master.is-off'); await page.waitForFunction(async (x) => (await import('/chizu/core/store.mjs')).store.peek(x).lastRun?.status === 'cancelled', id.slow);
    await page.locator('.fs-master .cz-tg').click(); await page.waitForSelector('.fs-master:not(.is-off)');
  });
  await t.test('分享：金鑰、連線、自己的資料都拿掉，私人資訊可以換掉', async () => {
    const r = await page.evaluate(async (x) => { const { cleanFlow } = await import('/chizu/modules/flow/clean.mjs'), { store } = await import('/chizu/core/store.mjs'), a = cleanFlow(store.peek(x)), b = cleanFlow(store.peek(x), { hide: ['someone@example.com'] }); return { a: JSON.stringify(a.json), why: a.removed.map((q) => q.why).sort(), found: a.found.map((q) => q.kind), b: JSON.stringify(b.json) }; }, id.out);
    for (const s of ['sk-abcdef', 'secret:mine', 'conn_123', 'project_9']) assert.ok(!r.a.includes(s), '不該留下 ' + s);
    assert.deepEqual([...new Set(r.why)], ['conn', 'key', 'own']); assert.deepEqual(r.found, ['mail']); assert.ok(!r.b.includes('someone@example.com'));
    await to(page, '#/flow/share/' + id.out, '.fs-ways footer'); await page.getByRole('button', { name: '存成模板' }).evaluate((b) => b.click()); assert.ok(await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), t = store.all('flowtpl'); return t.length === 1 && !JSON.stringify(t[0]).includes('conn_123'); }));
  });
  await t.test('連結打包再打開內容一樣；少一段會說清楚；匯入的先停用、沒有權限', async () => {
    const r = await page.evaluate(async (x) => { const L = await import('/chizu/modules/flow/link.mjs'), I = await import('/chizu/modules/flow/incoming.mjs'), F = await import('/chizu/flow/index.mjs'), { store } = await import('/chizu/core/store.mjs'); const j = F.toJSON(F.normalize(store.peek(x))), code = await L.pack(j), back = await L.unpack(code), bad = await L.unpack(code.slice(0, -9)).catch((e) => e.message), list = I.parseFlows(JSON.stringify(back)), made = I.addFlows(list); return { same: F.diffFlows(F.normalize(store.peek(x)), F.fromJSON(back).flow).length, len: L.linkOf(code).length, bad, n: list.length, made: (Array.isArray(made) ? made : [made]).map((o) => store.peek(o.id || o)).map((o) => [o.enabled, (o.granted || []).length]) }; }, id.ask);
    assert.equal(r.same, 0); assert.ok(r.len < 1200, '小流程的連結要短'); assert.match(r.bad, /不完整/); assert.equal(r.n, 1); assert.deepEqual(r.made, [[false, 0]]);
  });
  await t.test('版本：號碼會往上加、可以回到之前，改內容不會弄壞號碼', async () => {
    const r = await page.evaluate(async (x) => { const F = await import('/chizu/flow/index.mjs'), { store } = await import('/chizu/core/store.mjs'); await F.saveVersion(x, ''); const f = store.peek(x); store.update(x, { nodes: f.nodes.map((n) => (n.id === 'a' ? { ...n, params: { text: '改過' } } : n)) }); store.update(x, { desc: '說明' }); const mid = store.peek(x).version; await F.saveVersion(x, '改第一句'); const list = await F.versionsOfFlow(x); return { mid, now: store.peek(x).version, list: list.map((v) => v.version) }; }, id.ok);
    assert.equal(r.mid, '1.0.0'); assert.equal(r.now, '1.0.1');
    await to(page, '#/flow/versions/' + id.ok, '.fs-vline button'); await page.locator('.fs-vline button').last().click(); await page.waitForSelector('.fs-chg button'); await page.locator('.fs-chg button:not([disabled])').first().click(); assert.match(await page.locator('.fs-chg dl').innerText(), /第一句[\s\S]*改過/);
    await page.locator('.fs-ver > header .cz-btn.is-primary').click(); await page.getByRole('button', { name: '還原', exact: true }).last().click(); await page.waitForFunction(async (x) => (await import('/chizu/core/store.mjs')).store.peek(x).nodes[0].params.text === '第一句', id.ok);
  });
  await t.test('再執行一次用的是完整內容，不是紀錄裡截短的', async () => {
    const r = await page.evaluate(async () => {
      const F = await import('/chizu/flow/index.mjs'), P = await import('/chizu/modules/flow/parts.mjs'), { store } = await import('/chizu/core/store.mjs');
      F.defineTrigger({ type: 'test.event', name: '測試事件', icon: 'bell', fields: [], outputs: [{ id: 'text', name: '內容', type: 'text' }], describe: () => '測試' });
      F.defineNode({ type: 'test.len', name: '數字數', icon: 'cube', group: 'action', level: 'read', fields: [{ id: 'text', label: '內容', type: 'longtext' }], outputs: [{ id: 'n', name: '字數', type: 'number' }], run: async (c) => ({ n: c.params.text.length }) });
      const f = store.create('flow', { title: '長內容', trigger: { type: 'test.event' }, executionMode: 'auto', nodes: [{ id: 'a', type: 'test.len', name: '數', params: { text: '{{trigger.text}}' }, dependsOn: [] }] });
      const one = await F.runFlow(f.id, { source: 'event', data: { text: '字'.repeat(9000) } }).done, two = await (await P.launch(f, { go() {} }, { open: false, like: one })).done;
      return [one.trigger.data.text.length < 9000, one.nodes.a.output.n, two.nodes.a.output.n];
    });
    assert.deepEqual(r, [true, 9000, 9000]);
  });
  await t.test('每天長條：天數多會併成每週、每月，合計不會少', async () => {
    const r = await page.evaluate(async () => { const D = await import('/chizu/modules/flow/daybars.mjs'), T = await import('/chizu/core/time.mjs'), byDay = {}; for (let i = 0; i < 200; i++) byDay[T.addDays(T.today(), -i)] = { total: 2, ok: 1, failed: 1, cancelled: 0 }; const S = { byDay }, n = (d) => D.bucketsOf(S, d); return [7, 30, 90, 3650].map((d) => [n(d).length, n(d).reduce((s, b) => s + b.failed, 0), D.totalsOf(S, d).failed]); });
    assert.deepEqual(r.slice(0, 2), [[7, 7, 7], [30, 30, 30]]); assert.ok(r[2][0] <= 14 && r[2][1] === 90 && r[2][2] === 90); assert.ok(r[3][0] <= 8 && r[3][1] === 200);
  });
  await t.test('每一頁在手機和桌面都打得開，沒有錯誤也沒有左右捲動', async () => {
    const small = await open({ size: 'phone', path: '/chizu/#/flow', reduced: true }); await small.waitForSelector('.fs-home'); const x = await nodes(small), bad = [];
    for (const [p, h, sel] of [[page, '', '.fs-home'], [small, '', '.fs-home'], ...['list', 'runs', 'doctor', 'budget', 'quick', 'settings', 'versions/' + x.ok, 'share/' + x.out].flatMap((h) => [[small, '/' + h, '.cz-ph']]), ...['list', 'budget', 'doctor', 'share/' + id.out].map((h) => [page, '/' + h, '.cz-ph'])]) { await to(p, '#/flow' + h, sel); await p.waitForTimeout(180); const over = await overflow(p); if (over.length || (await p.getByText('暫時打不開').count())) bad.push([h, over[0]]); }
    assert.deepEqual(bad, []); assert.deepEqual([...real(page), ...real(small)], []);
  });
}));
