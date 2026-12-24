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

test('真的跑：會花虹幣的步驟，花之前就先給人看（寫得出最多花多少）；按了才花；自己挑完全自動的不問', { timeout: 120000 }, () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const out = {}, asks = (h) => Object.entries(h.run.peek().nodes).filter(([, n]) => n.status === 'approval').map(([k]) => k);
    const steps = [{ id: 'read', type: 't.echo', params: { value: 1 } }, { id: 'pay', type: 't.cost', name: '整理', params: { coins: 30 }, dependsOn: ['read'] }, { id: 'keep', type: 't.note', params: { title: '花完才寫' }, dependsOn: ['pay'] }];
    // 讀 → 花虹幣 → 新增筆記：停在花虹幣那一步之前，一次列出後面要做的事
    let h = F.runFlow(flow(steps, { modeSet: false, executionMode: 'auto' })); await Promise.race([h.done, until(() => asks(h).length)]); let ask = h.run.peek().nodes.pay?.ask;
    out.stop = [h.run.peek().flow.executionMode, asks(h), T.calls.includes('pay'), h.run.peek().cost, ask?.kind, (ask?.items || []).map((x) => [x.id, x.coins || 0]), /最多花 30 虹幣/.test(ask?.show || '')];
    if (asks(h).length) F.approve(h.id, 'pay', { ok: true }); let x = await h.done; out.yes = [x.status, x.cost, T.calls.filter((k) => k === 'pay').length, x.nodes.keep.status];
    // 不同意：一毛都不花
    T.calls.length = 0; h = F.runFlow(flow(steps.slice(0, 2), { modeSet: false, executionMode: 'auto' })); await Promise.race([h.done, until(() => asks(h).length)]); if (asks(h).length) F.approve(h.id, 'pay', { ok: false }); x = await h.done; out.no = [x.status, x.cost, T.calls.includes('pay')];
    // 使用者自己挑了完全自動：照他的，不問
    T.calls.length = 0; h = F.runFlow(flow(steps.slice(0, 2), { modeSet: true, executionMode: 'auto' })); await Promise.race([h.done, until(() => asks(h).length)]); out.mine = [asks(h), (await h.done).status, T.calls.includes('pay')];
    // 不花虹幣（用自己的模型）的同一種步驟：不問
    T.calls.length = 0; h = F.runFlow(flow([steps[0], { ...steps[1], params: { coins: 0 } }], { modeSet: false, executionMode: 'approval' })); await Promise.race([h.done, until(() => asks(h).length)]); out.free = [h.run.peek().flow.executionMode, asks(h), (await h.done).status];
    // 自己不花、出錯時換的備援會花：流程設定說「會花虹幣，所以先給你看過」，真的換備援時也要先問（以前拿原本那一步的型別去算，一次都沒問就花了）
    const spare = [{ id: 'a', type: 't.fail', name: '先試這個', params: { times: 99 }, onError: { mode: 'stop', retries: 0, fallback: { type: 't.cost', params: { coins: 25 } } } }];
    // T.calls 裡的 'a'：原本那一步試了算一次，備援真的跑了再算一次
    T.calls.length = 0; h = F.runFlow(flow(spare, { modeSet: false, executionMode: 'auto' })); await Promise.race([h.done, until(() => asks(h).length)]); ask = h.run.peek().nodes.a?.ask;
    out.spare = [h.run.peek().flow.executionMode, asks(h), T.calls.filter((k) => k === 'a').length, h.run.peek().cost, ask?.kind, (ask?.items || []).map((i) => [i.id, i.coins || 0, i.spare || '']), /改用備援的「花虹幣」/.test(ask?.show || ''), /最多花 25 虹幣/.test(ask?.show || '')];
    if (asks(h).length) F.approve(h.id, 'a', { ok: true }); x = await h.done; out.spareYes = [x.status, x.cost, T.calls.filter((k) => k === 'a').length, x.nodes.a.spare];
    T.calls.length = 0; h = F.runFlow(flow(spare, { modeSet: false, executionMode: 'auto' })); await Promise.race([h.done, until(() => asks(h).length)]); if (asks(h).length) F.approve(h.id, 'a', { ok: false }); x = await h.done; out.spareNo = [x.status, x.cost, T.calls.filter((k) => k === 'a').length];
    // 前面有別的步驟先問：清單上把「出錯時會改用…最多花多少」一起寫出來，同意一次就好，換備援時不再問
    const both = [{ id: 'pay', type: 't.cost', name: '整理', params: { coins: 30 } }, { ...spare[0], dependsOn: ['pay'] }], seen = [];
    T.calls.length = 0; h = F.runFlow(flow(both, { modeSet: false, executionMode: 'auto' })); const off = h.run.subscribe((v) => { for (const [k, n] of Object.entries(v.nodes)) if (n.status === 'approval' && !seen.some((q) => q[0] === k)) { seen.push([k, n.ask?.kind, (n.ask?.items || []).map((i) => [i.id, i.coins || 0, i.spareCoins || 0]), /這一步出錯時會改用「花虹幣」，最多花 25 虹幣/.test(n.ask?.show || '')]); F.approve(h.id, k, { ok: true }); } });
    x = await h.done; off(); out.both = [x.status, x.cost, seen];
    // 備援是收不回來的（送出去）：清單上先提到會改用它；真的要換上去時，內容再給看一次才送
    const mail = [both[0], { ...spare[0], id: 'b', dependsOn: ['pay'], onError: { mode: 'stop', retries: 0, fallback: { type: 't.send', params: { value: '備援的信' } } } }], asked = [], before = sent();
    T.calls.length = 0; h = F.runFlow(flow(mail, { modeSet: false, executionMode: 'auto' })); const off2 = h.run.subscribe((v) => { for (const [k, n] of Object.entries(v.nodes)) if (n.status === 'approval' && !asked.some((q) => q[0] === k && q[1] === n.ask?.kind)) { asked.push([k, n.ask?.kind, /這一步出錯時會改用「送出去」|會送出：備援的信/.test(n.ask?.show || ''), sent() - before]); F.approve(h.id, k, { ok: true }); } });
    x = await h.done; off2(); out.mail = [x.status, asked, sent() - before];
    return out;
  });
  assert.deepEqual(r.stop, ['approval', ['pay'], false, 0, 'batch', [['pay', 30], ['keep', 0]], true], '花之前要先停下來問'); assert.deepEqual(r.yes, ['completed', 30, 1, 'done']);
  assert.deepEqual(r.no, ['cancelled', 0, false]); assert.deepEqual(r.mine, [[], 'completed', true]); assert.deepEqual(r.free, ['auto', [], 'completed']);
  assert.deepEqual(r.spare, ['approval', ['a'], 1, 0, 'batch', [['a', 25, 't.cost']], true, true], '備援要花虹幣：花之前先問，寫明是備援、最多花多少'); assert.deepEqual(r.spareYes, ['completed', 25, 2, '花虹幣']); assert.deepEqual(r.spareNo, ['cancelled', 0, 1]);
  assert.deepEqual(r.both, ['completed', 55, [['pay', 'batch', [['pay', 30, 0], ['a', 0, 25]], true]]], '清單上先寫出備援最多花多少，只問一次');
  assert.deepEqual(r.mail, ['completed', [['pay', 'batch', true, 0], ['b', 'preview', true, 0]], 1], '會送出去的備援：換上去之前內容再給看一次，按了才送');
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
// 以前這兩處沒有寫 startMode()：只有通知一步，卻是「確認後執行」，每次有變動都要先按確認才會提醒
test('剪藏、研究的「有變動時提醒」：只有通知自己一步，做出來是完全自動，真的跑不會停下來等確認；設定挑了預設就照預設', { timeout: 120000 }, () => withEngine(async ({ page }) => {
  const r = await page.evaluate(async () => {
    const [C, R] = await Promise.all([import('/chizu/modules/clipper/follow.mjs'), import('/chizu/modules/research/follow.mjs')]), out = {}, row = (f) => [f.executionMode, f.modeSet, F.stepsToAsk(F.normalize(f)).length];
    const made = [await C.followFlow({ title: '部落格', url: 'https://blog.test/post' }), await C.followFlow({ title: '部落格', url: 'https://blog.test/feed.xml' }), await R.rssFlow({ title: '水的筆記', url: 'https://blog.test/feed.xml' }), await R.noteFlow(store.create('note', { title: '共用的規則' }))];
    out.made = made.map(row); out.types = made.map((f) => f.nodes.map((n) => n.type).join());
    // 真的跑一次（先把它要的權限給它）：不會出現「等你確認」
    const f = made[0]; store.update(f.id, { granted: F.neededPermissions(F.normalize(f)).map((p) => p.id || p) }); const h = F.runFlow(f.id, { data: { summary: '多了一段' } }), asked = []; const off = h.run.subscribe((v) => { for (const [k, n] of Object.entries(v.nodes)) if (n.status === 'approval' && !asked.includes(k)) { asked.push(k); F.approve(h.id, k, { ok: true }); } });
    const x = await h.done; off(); out.run = [x.status, asked, x.flow.executionMode];
    settings.set('flow.defaults', { executionMode: 'approval', limits: {} }); out.mine = row(await C.followFlow({ title: '另一個', url: 'https://blog.test/b' })); settings.set('flow.defaults', undefined); return out;
  });
  assert.deepEqual(r.types, Array(4).fill('notification.send')); assert.deepEqual(r.made, Array(4).fill(['auto', false, 0])); assert.deepEqual(r.run, ['completed', [], 'auto']); assert.deepEqual(r.mine, ['approval', 'default', 0]);
}));

// 生成頁以前預設「確認後執行」，設定頁沒挑過時卻顯示「看步驟決定」：同一個設定兩種說法
test('生成頁：沒挑過預設就是「看步驟決定」，存起來跟著步驟走；用一句話說「先給我看」、自己挑了就照挑的；設定挑了預設就照預設', { timeout: 150000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/flow/new' }); await page.waitForSelector('.fm-ask', { timeout: 60000 });
  const stored = () => page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), f = store.all('flow').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]; return f && [f.executionMode, f.modeSet]; }), count = () => page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('flow').length);
  const pick = page.getByRole('radiogroup', { name: '執行方式' }), make = async (text) => { await page.getByLabel('想讓什麼自動完成').first().fill(text); await page.getByRole('button', { name: '生成工作流' }).click(); await page.waitForSelector('.fm-mode', { timeout: 60000 }); }, now = () => page.locator('.fm-mode').innerText();
  const draft = async () => { const n = await count(); await page.getByRole('button', { name: '存成草稿' }).click(); await page.waitForFunction(async (k) => (await import('/chizu/core/store.mjs')).store.all('flow').length === k + 1, n); return stored(); }, back = async () => { await page.evaluate(() => { location.hash = '#/flow/new'; }); await page.waitForSelector('.fm-ask', { timeout: 30000 }); };
  assert.match(await pick.locator('[aria-checked=true]').innerText(), /^看步驟決定/); assert.equal(await pick.getByRole('radio').count(), 5);
  // 只是提醒：看步驟決定 → 完全自動，說得出為什麼；存起來是「沒有人挑過」
  await make('每天早上八點提醒我喝水'); assert.match(await now(), /看步驟決定[\s\S]*現在是「完全自動」。每一步都只是/); assert.deepEqual(await draft(), ['auto', false]);
  // 用一句話說「先給我看再存」：這是使用者挑的，不會被步驟改回去
  await back(); await make('每天早上八點提醒我喝水'); const say = page.getByLabel('用一句話改這條流程'); await say.fill('先給我看再存'); await say.press('Enter'); await page.waitForFunction(() => /^確認後執行/.test(document.querySelector('.fm-mode')?.innerText || ''), null, { timeout: 15000 }); assert.deepEqual(await draft(), ['approval', true]);
  // 在結果頁自己挑；再挑回看步驟
  await back(); await make('每天早上八點提醒我喝水'); const choose = async (name) => { await page.locator('.fm-mode').getByRole('button', { name: '執行方式' }).click(); await page.locator('.cz-menu button', { hasText: name }).click(); };
  await choose('只產生草稿'); await page.waitForFunction(() => /^只產生草稿/.test(document.querySelector('.fm-mode')?.innerText || '')); await choose('看步驟決定'); await page.waitForFunction(() => /現在是「完全自動」/.test(document.querySelector('.fm-mode')?.innerText || '')); await choose('確認後執行'); await page.waitForFunction(() => /^確認後執行/.test(document.querySelector('.fm-mode')?.innerText || '')); assert.deepEqual(await draft(), ['approval', true]);
  // 句子裡自己說了「不用問我」：照句子，不是照步驟
  await back(); await pick.getByRole('radio', { name: /^看步驟決定/ }).click(); await make('每天早上八點整理行程存成筆記，不用問我'); assert.match(await now(), /^完全自動/); assert.equal((await draft())[1], undefined);
  // 句子裡說「要先問過我」、流程只有通知（不會另外多一步確認）：整條是確認後執行，不會被「看步驟決定」改回完全自動、還寫著「不用每次問你」
  await back(); await pick.getByRole('radio', { name: /^看步驟決定/ }).click(); await make('每天晚上九點提醒我明天的行程，要先問過我'); assert.match(await now(), /^確認後執行/); assert.doesNotMatch(await now(), /不用每次|現在是「完全自動」|改成完全自動/);
  { const kept = await draft(); assert.equal(kept[0], 'approval'); assert.notEqual(kept[1], false, '不是「沒有人挑過」：存起來之後不會被步驟改回完全自動'); }
  // 設定頁挑了預設：生成頁一開始就是那一個
  await page.evaluate(async () => (await import('/chizu/core/settings.mjs')).settings.set('flow.defaults', { executionMode: 'draft', limits: {} })); await back(); await page.waitForFunction(() => /^只產生草稿/.test(document.querySelector('[role=radiogroup][aria-label=執行方式] [aria-checked=true]')?.innerText || ''));
  assert.deepEqual(page.errors, []);
}));
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
