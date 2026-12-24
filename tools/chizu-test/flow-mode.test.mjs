// 沒有人挑過執行方式的流程：看每一步會做什麼，自己在「完全自動」和「確認後執行」之間選（flow/mode.mjs）。
// 只是讀、算、通知、在芝芝裡新增內容 → 直接做；會花虹幣、改到既有的東西、刪除、分享、送到外面 → 先給人看。挑過的、以前的流程都不動。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withEngine } from './flow-engine-kit.mjs';
import { withBrowser } from './browser.mjs';

const { TEMPLATES } = await import('../../chizu/flow/templates/index.mjs'), { defineNode } = await import('../../chizu/flow/registry.mjs');
await import('../../chizu/flow/nodes/index.mjs');
// AI 步驟只有用餘溫的模型才花虹幣（這裡沒有接模型），所以另外放一個一定要花的
defineNode({ type: 't.paid', name: '要花虹幣的一步', group: 'ai', level: 'read', cost: (p) => [0, Number(p.coins) || 0], run: async () => ({}) });
const { normalize, blankFlow, addNode, removeNodes, toJSON, fromJSON } = await import('../../chizu/flow/model.mjs'), { stepsToAsk, followSteps, startMode, modeWhy, linkFlows } = await import('../../chizu/flow/mode.mjs'), { settings } = await import('../../chizu/core/settings.mjs');
const step = (id, type, params = {}, more = {}) => ({ id, type, name: id, params, ...more }), free = (nodes, more = {}) => normalize({ title: '測試', modeSet: false, nodes, ...more });

test('跟著步驟走：讀、算、通知、新增內容直接做；改、刪、花虹幣、送出去先問', () => {
  const mode = (...nodes) => free(nodes).executionMode, why = (...nodes) => stepsToAsk(free(nodes)).map((x) => `${x.id}:${x.why}`);
  assert.equal(mode(), 'auto', '還沒有步驟'); assert.match(modeWhy(free([])), /還沒有步驟/);
  assert.equal(mode(step('a', 'calendar.get_events'), step('b', 'data.set', { vars: { n: 1 } }), step('c', 'notification.send', { title: '嗨' })), 'auto');
  assert.equal(mode(step('a', 'note.create', { title: '甲' }), step('b', 'task.create', { title: '乙' }), step('c', 'event.create', { title: '丙', start: '明天' }), step('d', 'inbox.add', { text: '丁' })), 'auto', '在芝芝裡新增內容不用每次問');
  assert.deepEqual(why(step('a', 'task.update', { status: 'done' })), ['a:會改到既有的東西']); assert.deepEqual(why(step('a', 'note.append', { content: 'x' })), ['a:會改到既有的東西']);
  assert.deepEqual(why(step('a', 'mail.send', { to: 'a@example.com' })), ['a:會送到外面']); assert.deepEqual(why(step('a', 'mail.draft', { to: 'a@example.com' })), [], '草稿不會寄出去');
  assert.deepEqual(why(step('a', 't.paid', { coins: 30 })), ['a:會花虹幣']); assert.deepEqual(why(step('a', 't.paid', { coins: 0 })), [], '用自己的模型、不花虹幣的不算'); assert.deepEqual(why(step('a', 'weather.forecast', { place: '台北' }), step('b', 'rss.read', { url: 'https://example.com/feed' })), [], '只是連出去讀資料不算');
  assert.deepEqual(why(step('a', 'task.update', { status: 'done' }, { off: true })), [], '停用的步驟不算');
  assert.deepEqual(why(step('a', 'notification.send', { title: '嗨' }, { onError: { mode: 'stop', fallback: { type: 'mail.send', params: {} } } })), ['a:會送到外面'], '出錯時換的備援也要看');
  assert.match(modeWhy(free([step('a', 'task.update', { status: 'done' }, { name: '改待辦' })])), /「改待辦」會改到既有的東西，所以先給你看過/);
});

test('只管沒有人挑過的：挑過的、照預設的、以前的流程都不動；步驟換了就重新看', () => {
  const risky = [step('a', 'task.update', { status: 'done' })];
  assert.equal(normalize({ title: 'x', executionMode: 'auto', nodes: risky }).executionMode, 'auto', '以前的流程（沒有 modeSet）照它寫的');
  assert.equal(normalize({ title: 'x', executionMode: 'auto', modeSet: true, nodes: risky }).executionMode, 'auto', '使用者自己挑的');
  assert.equal(normalize({ title: 'x', executionMode: 'draft', modeSet: 'default', nodes: [] }).executionMode, 'draft', '照設定裡的預設');
  assert.equal(blankFlow({ title: 'x' }).executionMode, 'approval', '沒說要跟著步驟走的空白流程，和以前一樣');
  let f = blankFlow({ title: 'x', modeSet: false }); assert.equal(f.executionMode, 'auto'); const a = addNode(f, 'note.create', { params: { title: '甲' } }); assert.equal(a.flow.executionMode, 'auto');
  const b = addNode(a.flow, 'task.update', { params: { status: 'done' } }); assert.equal(normalize(b.flow).executionMode, 'approval', '加了會改東西的一步'); assert.equal(normalize(removeNodes(b.flow, [b.id])).executionMode, 'auto', '拿掉又回來');
  assert.equal(normalize({ title: 'x', modeSet: false, executionMode: 'auto', nodes: [step('a', 'not.installed')] }).executionMode, 'auto', '有認不得的步驟時先不動');
  const back = fromJSON(toJSON(normalize(b.flow))).flow; assert.equal(back.modeSet, undefined, '匯出檔是規格的格式，不帶這個記號'); assert.equal(back.executionMode, 'approval', '匯入的照匯出當時的執行方式');
});

test('執行另一條流程：那一條會先問的不必再問；那一條會直接改東西的，這一條要先問', () => {
  const kids = { safe: { id: 'safe', title: '只通知', executionMode: 'auto', nodes: [step('n', 'notification.send')] }, asks: { id: 'asks', title: '自己會問', executionMode: 'approval', nodes: [step('n', 'task.update')] }, bold: { id: 'bold', title: '直接改', executionMode: 'auto', nodes: [step('n', 'task.update', {}, { name: '改待辦' })] }, loop: { id: 'loop', title: '繞回來', executionMode: 'auto', nodes: [step('n', 'logic.subflow', { flowId: 'loop' })] } };
  linkFlows((id) => kids[id] || null); const why = (flowId) => stepsToAsk(free([step('s', 'logic.subflow', { flowId })])).map((x) => x.why);
  try {
    assert.deepEqual(why('safe'), []); assert.deepEqual(why('asks'), []); assert.deepEqual(why('bold'), ['會執行「直接改」，裡面的「改待辦」會改到既有的東西']); assert.deepEqual(why('gone'), ['會執行另一條流程'], '找不到那一條就當作要問');
    assert.ok(Array.isArray(why('loop')), '自己叫自己不會繞不出來');
  } finally { linkFlows(() => null); }
});

test('新流程一開始：設定裡挑過預設就照它，作者寫了就照作者，都沒有才看步驟', () => {
  settings.set('flow.defaults', undefined); assert.deepEqual(startMode(), { modeSet: false }); assert.deepEqual(startMode('draft'), { executionMode: 'draft' });
  settings.set('flow.defaults', { executionMode: 'approval', limits: {} }); assert.deepEqual(startMode(), { executionMode: 'approval', modeSet: 'default' }); assert.deepEqual(startMode('auto'), { executionMode: 'approval', modeSet: 'default' });
  settings.set('flow.defaults', { executionMode: '', limits: {} }); assert.deepEqual(startMode(), { modeSet: false }, '選回「看步驟決定」');
  settings.set('flow.defaults', undefined);
});

test('和內建模板作者挑的對得上：作者說完全自動的，沒有一個其實該先問', () => {
  const rows = TEMPLATES.map((t) => { const f = t.make(Object.fromEntries(t.vars.map((v) => [v.id, v.default]))); return [t.title, f.executionMode, followSteps({ ...f, modeSet: false }).executionMode, stepsToAsk(f).map((x) => x.why)]; });
  assert.ok(rows.length >= 60); assert.deepEqual(rows.filter(([, said, got]) => said === 'auto' && got !== 'auto').map(([t, , , why]) => `${t}：${why.join('、')}`), []);
  assert.deepEqual(rows.filter(([, said, got]) => said === 'approval' && got === 'auto').map(([t]) => t), ['課表同步'], '作者比較小心的只有這一個（讀線上日曆、在芝芝裡新增日程）');
});

test('真的跑：跟著步驟走的流程，只新增內容不會停下來問；會改既有的東西就先停；以前的確認後執行照舊', { timeout: 120000 }, () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, note = store.create('note', { title: '舊的' }), asks = (h) => Object.entries(h.run.peek().nodes).filter(([, n]) => n.status === 'approval').map(([k]) => k), go = async (nodes, more) => { const h = F.runFlow(flow(nodes, more)); await Promise.race([h.done, until(() => asks(h).length)]); const stopped = asks(h); for (const k of stopped) F.approve(h.id, k, { ok: true }); const x = await h.done; return [x.flow.executionMode, stopped, x.status]; };
    out.make = await go([{ id: 'read', type: 't.echo', params: { value: 1 } }, { id: 'one', type: 't.note', params: { title: '新的' }, dependsOn: ['read'] }], { modeSet: false, executionMode: 'approval' });
    out.change = await go([{ id: 'one', type: 't.rename', params: { noteId: note.id, title: '改過' } }], { modeSet: false, executionMode: 'auto' });
    out.send = await go([{ id: 'one', type: 't.send', params: { value: 1 } }], { modeSet: false, executionMode: 'auto' });
    out.old = await go([{ id: 'one', type: 't.note', params: { title: '照舊' } }], { executionMode: 'approval' });
    out.mine = await go([{ id: 'one', type: 't.rename', params: { noteId: note.id, title: '我說直接改' } }], { modeSet: true, executionMode: 'auto' }); return out;
  });
  assert.deepEqual(r.make, ['auto', [], 'completed']); assert.deepEqual(r.change, ['approval', ['one'], 'completed']); assert.deepEqual(r.send, ['approval', ['one'], 'completed']); assert.deepEqual(r.old, ['approval', ['one'], 'completed']); assert.deepEqual(r.mine, ['auto', [], 'completed']);
}));

test('畫面：空白流程是「看步驟決定」，流程設定寫得出為什麼；自己挑了就照挑的；設定頁挑了預設，新的空白流程照預設', { timeout: 150000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/flow/new' }); await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
  const stored = () => page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), f = store.all('flow').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]; return f && [f.executionMode, f.modeSet]; }), box = page.getByRole('radiogroup', { name: '怎麼執行' }), on = () => box.locator('[aria-checked=true]').innerText();
  await page.getByRole('button', { name: '從空白開始' }).click(); await page.waitForFunction(() => location.hash.startsWith('#/flow/edit/')); await box.waitFor();
  assert.deepEqual(await stored(), ['auto', false]); assert.match(await on(), /看步驟決定[\s\S]*現在是「完全自動」。還沒有步驟/);
  // 加一步會改既有東西的：存起來的執行方式跟著變，畫面說得出是哪一步
  await page.evaluate(async () => { const [{ store }, F] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/flow/index.mjs')]); await import('/chizu/flow/nodes/index.mjs'); const f = store.all('flow')[0], r = F.addNode(F.normalize(f), 'task.update', { name: '標成做完', params: { status: 'done' } }); store.update(f.id, { nodes: r.flow.nodes }); });
  await page.waitForFunction(() => /現在是「確認後執行」。「標成做完」會改到既有的東西/.test(document.querySelector('[role=radiogroup][aria-label=怎麼執行] [aria-checked=true]')?.innerText || ''));
  await box.getByRole('radio', { name: /^完全自動/ }).click(); await page.waitForFunction(() => /^完全自動/.test(document.querySelector('[role=radiogroup][aria-label=怎麼執行] [aria-checked=true]')?.innerText || '')); assert.deepEqual(await stored(), ['auto', true], '自己挑的就照挑的');
  await box.getByRole('radio', { name: /^看步驟決定/ }).click(); await page.waitForFunction(() => /現在是「確認後執行」/.test(document.querySelector('[role=radiogroup][aria-label=怎麼執行] [aria-checked=true]')?.innerText || '')); assert.deepEqual(await stored(), ['approval', false], '改回看步驟，存起來的也對');
  // 設定頁
  await page.evaluate(() => { location.hash = '#/flow/settings'; }); const pick = page.getByRole('radiogroup', { name: '新流程預設的執行方式' }); await pick.waitFor(); assert.match(await pick.locator('[aria-checked=true]').innerText(), /^看步驟決定/);
  await pick.getByRole('radio', { name: /^只產生草稿/ }).click(); await page.waitForFunction(async () => (await import('/chizu/core/settings.mjs')).settings.peek('flow.defaults', {}).executionMode === 'draft');
  await page.evaluate(() => { location.hash = '#/flow/new'; }); await page.getByRole('button', { name: '從空白開始' }).click(); await page.waitForFunction(async () => (await import('/chizu/core/store.mjs')).store.all('flow').length === 2); assert.deepEqual(await stored(), ['draft', 'default']);
  assert.deepEqual(page.errors, []);
}));
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
