// 其他檢視與工具：四象限拖曳、週計畫拖曳、1-3-5、逐條整理、看板、估時、工具的判斷與執行。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/tasks' }); await page.waitForSelector('.tk-new textarea', { timeout: 30000 }); page.setDefaultTimeout(6000);
  await page.evaluate(async () => { const [{ store }, T, L, { go }, R, P, E] = await Promise.all(['core/store.mjs', 'core/time.mjs', 'modules/tasks/logic.mjs', 'core/router.mjs', 'core/registry.mjs', 'modules/tasks/plan.mjs', 'modules/tasks/estimate.mjs'].map((p) => import('/chizu/' + p))); Object.assign(window, { S: store, T, L, go, R, P, E }); });
  const reset = (list = [], hash = '#/tasks') => page.evaluate(async ([l, h]) => { const { closeAll } = await import('/chizu/core/ui.mjs'); closeAll?.(); S.tx('清', () => { for (const k of ['task', 'project', 'session', 'event']) S.remove(S.all(k).map((o) => o.id)); }); const ids = l.map((d) => S.create('task', { ...d, in: undefined, ...(d.in != null && { due: T.addDays(T.today(), d.in) }) }).id); go(h); await new Promise((ok) => setTimeout(ok, 450)); return ids; }, [list, hash]);
  const drag = async (from, to) => { const a = await from.boundingBox(), b = await to.boundingBox(); await page.mouse.move(a.x + 60, a.y + 14); await page.mouse.down(); await page.mouse.move(a.x + 70, a.y + 24, { steps: 3 }); await page.mouse.move(b.x + b.width / 2, b.y + 40, { steps: 12 }); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(350); }, mini = (t) => page.locator('.tk-mini', { hasText: t }).first(), get = (id, k) => page.evaluate(([i, f]) => S.peek(i)[f], [id, k]);

  await test('四象限：照期限和重要性先分好；拖到別格會記住，也能從選單移', async () => {
    const [a, b] = await reset([{ title: '交報稅', in: 0, priority: 'high' }, { title: '整理相簿' }], '#/tasks?as=matrix&list=all'); const where = (t) => page.evaluate((x) => [...document.querySelectorAll('.tk-mini')].find((m) => m.textContent.includes(x))?.closest('[data-list]').dataset.list, t); assert.deepEqual([await where('交報稅'), await where('整理相簿')], ['11', '00']);
    await drag(mini('整理相簿'), page.locator('.tk-drop[data-list="10"]')); assert.equal(await where('整理相簿'), '10'); assert.deepEqual(await get(b, 'matrix'), { important: true, urgent: false }); await page.evaluate(() => S.undo()); await page.waitForTimeout(100); assert.equal(await where('整理相簿'), '00');
    await mini('交報稅').hover(); await mini('交報稅').locator('.tk-row-more').click(); await page.locator('[role=menuitem]', { hasText: '移到' }).click(); await page.locator('[role=menuitem]', { hasText: '之後再說' }).click(); await page.waitForTimeout(250); assert.equal(await where('交報稅'), '00'); assert.equal(await get(a, 'priority'), 'normal');
  });

  await test('這一週：還沒排日子的拖到某一天就排好；拖回去就拿掉', async () => {
    const [a] = await reset([{ title: '寫文案', estimate: 60 }], '#/tasks?as=week'), day = await page.evaluate(() => [...document.querySelectorAll('.tk-wk [data-list]')].at(-1).dataset.list); await drag(mini('寫文案'), page.locator(`.tk-wk [data-list="${day}"]`)); assert.equal(await get(a, 'start') || await get(a, 'due'), day);
    await drag(mini('寫文案'), page.locator('.tk-wk [data-list="pool"]')); assert.equal(await get(a, 'start'), null);
  });

  await test('1-3-5：幫我排不會超過 1、3、5；可以換下來；做完的留在紙條上', async () => {
    await reset([{ title: '完成企劃', in: 0, estimate: 90, priority: 'high' }, ...Array.from({ length: 12 }, (_, i) => ({ title: `事情 ${i}`, in: i % 3, estimate: i % 2 ? 30 : 10 }))], '#/tasks?as=five'); await page.locator('.tk-paper button', { hasText: '幫我排' }).click(); await page.waitForTimeout(200);
    const n = () => page.evaluate(() => { const s = P.slotsOf(); return [s.big.length, s.mid.length, s.small.length, s.big[0]?.title]; }); assert.deepEqual(await n(), [1, 3, 5, '完成企劃']);
    await page.locator('.tk-paper .tk-mini .tk-ck').first().click(); await page.waitForSelector('.tk-paper .tk-mini.is-done'); assert.deepEqual((await n()).slice(0, 3), [1, 3, 5]); await page.evaluate(() => { const s = P.slotsOf().small[0]; P.dropSlot(s.id); }); assert.equal((await n())[2], 4);
    // 行動模式先建議紙條上還沒做的大事／中事，而不是另外挑
    assert.equal(await page.evaluate(() => P.upNext()[0].id === (P.slotsOf().big.concat(P.slotsOf().mid).find((t) => t.status !== 'done')).id), true);
  });

  await test('逐條整理：要做 → 第一步 → 自己做 → 明天；交給別人會放到「等別人」；最後說整理好幾件', async () => {
    const [a, b, c] = await reset([{ title: '修水龍頭' }, { title: '問報價' }, { title: '學滑雪' }], '#/tasks?as=gtd'); await page.locator('button', { hasText: '開始整理' }).click(); const opt = (t) => page.locator('.tk-wz .cz-opts button', { hasText: t }).first().click(), next = () => page.locator('.tk-wz .cz-btn.is-primary').click();
    await opt('要'); await page.locator('.tk-wz input').fill('拍照傳給水電行'); await next(); await opt('要更久'); await opt('我自己'); await opt('明天'); await page.waitForSelector('.tk-wz-t:has-text("問報價")'); assert.deepEqual([await get(a, 'firstStep'), await get(a, 'start')], ['拍照傳給水電行', await page.evaluate(() => T.addDays(T.today(), 1))]);
    await opt('要'); await next(); await opt('要更久'); await opt('交給別人'); await page.locator('.tk-wz input').last().fill('阿哲'); await next(); await page.waitForSelector('.tk-wz-t:has-text("學滑雪")'); assert.deepEqual([await get(b, 'status'), await get(b, 'assignee')], ['waiting', '阿哲']); await opt('將來也許'); await page.waitForSelector('text=整理好 3 件'); assert.equal(await get(c, 'someday'), true); assert.equal(await page.evaluate(() => L.countOf('loose')), 0);
  });

  await test('看板：照狀態分欄，打得開', async () => { await reset([{ title: '還沒做的', in: 0 }, { title: '正在做的', status: 'doing' }], '#/tasks?as=board&list=all'); await page.waitForSelector('text=還沒做的'); await page.waitForSelector('text=正在做的'); assert.deepEqual(await overflow(page), []); });

  await test('估時：做過同類的就看實際花的時間，沒有就說是一般情況', async () => {
    const r = await page.evaluate(() => { S.tx('清', () => S.remove(S.all('task').map((t) => t.id))); const a = E.estimateFor({ title: '寫週報' }); for (const [t, m] of [['寫週報', 50], ['寫週報', 40], ['寫月報', 60]]) S.create('task', { title: t, status: 'done', doneAt: T.nowISO(), spentMinutes: m, estimate: 30 }); const b = E.estimateFor({ title: '寫週報' }); return [a.from, a.samples.length, b.from, b.minutes, b.samples.length, /3/.test(b.text)]; });
    assert.equal(r[0], 'type'); assert.equal(r[1], 0); assert.equal(r[2], 'history'); assert.ok(r[3] >= 40 && r[3] <= 60, String(r[3])); assert.ok(r[4] >= 2);
  });

  await test('工具：提醒我、要記得會變待辦；有明確時刻的活動不搶；改、完成、拆步驟、重排都能用', async () => {
    const r = await page.evaluate(async () => { const m = (t) => R.tools.get('create_task').match?.(t, { now: T.nowISO() }), x = (await Promise.all([m('提醒我明天繳電話費'), m('要記得買牛奶'), m('明天下午三點和小安開會')])).map((v) => (v ? Math.round(v.score * 100) : 0)); const run = (n, a) => R.runTool(n, a, { source: 'user', confirm: async () => true }), a = await run('create_task', { title: '明天前交企劃 #工作' }), id = a.ids[0], t = S.peek(id); await run('update_task', { id, priority: 'high' }); await run('split_task', { id }); const steps = S.peek(id).steps?.length, step = await run('next_step', { id }), due = T.diffDays(T.today(), t.due); await run('complete_task', { id }); const late = await run('create_task', { title: '繳費', due: T.addDays(T.today(), -3) }); await run('reschedule_overdue', { to: 'today' }); const l = S.peek(late.ids[0]), list = await run('list_tasks', { list: 'today' });
      return { x, title: t.title, tags: t.tags, due, pri: S.peek(id).priority, steps, step: !!step.message, done: S.peek(id).status, moved: (l.due === T.today() || l.start === T.today()) && !L.isLate(l), list: typeof list.message }; });
    assert.ok(r.x[0] >= 60 && r.x[1] >= 60, r.x.join()); assert.ok(r.x[2] < 45, String(r.x[2])); assert.deepEqual({ ...r, x: 0, steps: r.steps >= 3 }, { x: 0, title: '交企劃', tags: ['工作'], due: 1, pri: 'high', steps: true, step: true, done: 'done', moved: true, list: 'string' }); assert.deepEqual(page.errors, []);
  });
});
