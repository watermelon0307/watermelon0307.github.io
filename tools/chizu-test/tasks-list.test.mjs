// 待辦清單：一句話新增、貼上多行、勾選與復原、過期的說法、改詳細、批次、鍵盤、很多筆、便利貼同步。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/tasks' }); await page.waitForSelector('.tk-new textarea', { timeout: 30000 }); page.setDefaultTimeout(6000);
  // 頁面裡的小幫手：S 是 store，T 是時間
  await page.evaluate(async () => { const [{ store }, T, L] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/time.mjs'), import('/chizu/modules/tasks/logic.mjs')]); Object.assign(window, { S: store, T, L }); });
  const reset = (list = []) => page.evaluate(async (l) => { const { closeAll } = await import('/chizu/core/ui.mjs'), { go } = await import('/chizu/core/router.mjs'); closeAll?.(); S.tx('清', () => { for (const k of ['task', 'sticky', 'project', 'session']) S.remove(S.all(k).map((o) => o.id)); }); const ids = l.map((d) => S.create('task', { ...d, ...(d.in != null && { due: T.addDays(T.today(), d.in), in: undefined }) }).id); go('#/tasks'); return ids; }, list);
  const tasks = () => page.evaluate(() => S.all('task').map((t) => ({ title: t.title, status: t.status, due: t.due && T.diffDays(T.today(), t.due), dueTime: t.dueTime, start: t.start && T.diffDays(T.today(), t.start), estimate: t.estimate, priority: t.priority, tags: t.tags || [], order: t.order })).sort((a, b) => a.order - b.order)), row = (t) => page.locator('.tk-row', { hasText: t }), ta = page.locator('.tk-new textarea'), n = (sel, x) => page.waitForFunction(([s, k]) => document.querySelectorAll(s).length === k, [sel, x]);

  await test('一句話新增：日期、時刻、時長、標籤、重要性都認得；拿掉膠囊就變回標題', async () => {
    await reset(); await ta.fill('明天下午三點前交報告 #工作 !高 30分鐘'); await page.waitForSelector('.tk-new-hl mark'); assert.ok(await page.locator('.tk-new-hl mark').count() >= 4);
    // 夜晚的全域 mark 有字色和內距：這層只能有底色，不然會疊出兩層字
    assert.deepEqual(await page.evaluate(() => { const d = document.documentElement.dataset, was = d.mode; return ['dark', 'light'].map((m) => { d.mode = m; const c = getComputedStyle(document.querySelector('.tk-new-hl mark')), r = [c.color, c.padding]; d.mode = was; return r.join(' '); }); }), ['rgba(0, 0, 0, 0) 0px', 'rgba(0, 0, 0, 0) 0px']);
    await ta.press('Enter'); assert.equal(await ta.inputValue(), ''); let [t] = await tasks(); assert.deepEqual([t.title, t.due, t.dueTime, t.estimate, t.priority, t.tags], ['交報告', 1, '15:00', 30, 'high', ['工作']]);
    await page.waitForSelector('.tk-new-n:has-text("加好了")');                                                       // 不在今天的清單裡，要說放到哪去了
    await ta.fill('明天 觀後感'); await page.locator('.tk-pill', { hasText: '明天' }).locator('.cz-chip-x').click(); await ta.press('Enter'); t = (await tasks()).at(-1); assert.equal(t.title, '明天 觀後感'); assert.equal(t.due, null);
    assert.deepEqual(await page.evaluate(async () => { const { parseLine } = await import('/chizu/modules/tasks/quick.mjs'); return ['先看冰箱剩多少', '要買的東西', '明天再打一次電話', '明天要交報告', '記得買牛奶'].map((s) => parseLine(s).title); }), ['先看冰箱剩多少', '要買的東西', '再打一次電話', '交報告', '買牛奶']);
  });

  await test('貼上多行：一行一件，打勾的算完成，一次復原', async () => {
    await reset(); await ta.fill('- [ ] 買牛奶\n- [x] 倒垃圾\n3. 明天繳電話費'); await page.locator('.tk-new-go', { hasText: '加 3 件' }).click();
    assert.deepEqual((await tasks()).map((t) => [t.title, t.status, t.due]), [['買牛奶', 'todo', null], ['倒垃圾', 'done', null], ['繳電話費', 'todo', 1]]);
    await page.locator('.cz-toast button', { hasText: '復原' }).last().click(); assert.equal((await tasks()).length, 0);
  });

  await test('過期的寫白話；勾選後先留一下再收下去，按復原會回來', async () => {
    await reset([{ title: '寄出合約', in: -1 }, { title: '回信', in: 0 }, { title: '報稅', in: -9 }]); await n('.tk-row', 3); assert.match(await row('寄出合約').innerText(), /昨天到期/); assert.match(await row('報稅').innerText(), /過了 9 天|9 天前/);
    await row('回信').locator('.tk-ck').click(); await page.waitForSelector('.tk-row.is-done:has-text("回信")'); await page.waitForFunction(() => ![...document.querySelectorAll('.tk-g .tk-row:not(.is-done)')].some((r) => r.textContent.includes('回信')));
    assert.equal((await tasks()).find((t) => t.title === '回信').status, 'done'); await page.locator('.cz-toast button', { hasText: '復原' }).last().click(); await page.waitForSelector('.tk-row:not(.is-done):has-text("回信")'); assert.equal((await tasks()).find((t) => t.title === '回信').status, 'todo');
  });

  await test('重複的事勾掉後跳到下一次，不會留在今天', async () => {
    const [id] = await reset([{ title: '澆花', in: 0, repeat: { freq: 'daily', interval: 2 }, steps: [{ id: 'a', title: '裝水', minutes: 2, state: 'done' }] }]); await row('澆花').locator('.tk-ck').click(); await page.waitForTimeout(1500);
    const t = await page.evaluate((i) => { const x = S.peek(i); return [x.status, T.diffDays(T.today(), x.due), x.doneLog.length, x.steps[0].state]; }, id); assert.deepEqual(t, ['todo', 2, 1, 'todo']);
  });

  await test('詳細：改標題、期限、加檢查項目與子任務；全部勾完會算進度', async () => {
    const [id] = await reset([{ title: '準備簡報', in: 0 }]); await row('準備簡報').locator('a').click(); await page.waitForSelector('.tk-side .tk-dt-title'); const title = page.locator('.tk-side .tk-dt-title textarea, textarea.tk-dt-title').first(); await title.fill('準備週五的簡報'); await title.blur();
    await page.locator('.tk-side .tk-pr', { hasText: '期限' }).locator('.tk-pr-b').click(); await page.waitForSelector('.cz-pop, .cz-sheet'); await page.locator('.cz-pop button, .cz-sheet button').filter({ hasText: /^明天/ }).first().click();
    await page.locator('.tk-side .tk-add-on button', { hasText: '子任務' }).click(); const kid = page.locator('.tk-side input[aria-label^="加子任務"]'); await kid.fill('找圖'); await kid.press('Enter'); await kid.fill('寫大綱'); await kid.press('Enter'); await page.waitForFunction((i) => S.all('task').filter((t) => t.parentId === i).length === 2, id);
    const t = await page.evaluate((i) => { const x = S.peek(i); return [x.title, T.diffDays(T.today(), x.due), L.progressOf(x)]; }, id); assert.deepEqual([t[0], t[1], t[2].total], ['準備週五的簡報', 1, 2]);
  });

  await test('批次：選三件一起改日期，刪除，再復原', async () => {
    const ids = await reset(['甲', '乙', '丙', '丁'].map((title) => ({ title, in: 0 }))); await n('.tk-row', 4); await page.locator('.cz-ph .cz-ib').first().click(); await page.locator('.cz-menu button, [role=menuitem]', { hasText: '選取好幾件' }).click();
    for (const x of ['甲', '乙', '丙']) await row(x).locator('a, .tk-pk').first().click(); await page.waitForSelector('.tk-batch:has-text("3")'); await page.locator('.tk-batch button[aria-label*="日期"], .tk-batch button[aria-label*="改期"]').first().click(); await page.locator('[role=menuitem]', { hasText: '明天' }).first().click(); await page.waitForFunction((i) => { const t = S.peek(i); return (t.due || t.start) !== T.today(); }, ids[0]);
    assert.deepEqual(await page.evaluate((l) => l.map((i) => { const t = S.peek(i); return T.diffDays(T.today(), t.due || t.start); }), ids), [1, 1, 1, 0]); await page.waitForSelector('.tk-batch:has-text("點一下選取")');   // 離開畫面的不能還算選著，接著按刪除會刪到看不見的
    await page.evaluate((l) => L.dropTasks(l.slice(0, 3)), ids); assert.equal((await tasks()).length, 1); await page.evaluate(() => S.undo()); assert.equal((await tasks()).length, 4);
  });

  await test('批次：一起放進專案、加標籤；標籤打完直接按「好了」也算', async () => {
    const ids = await reset(['甲', '乙', '丙'].map((title) => ({ title, in: 0 }))), pid = await page.evaluate(() => S.create('project', { title: '搬家' }).id); await n('.tk-row', 3);
    for (const x of ['甲', '乙']) await row(x).locator('a').first().click({ modifiers: ['Control'] }); await page.waitForSelector('.tk-batch:has-text("2 件")'); await page.locator('.tk-batch button[aria-label="放進專案"]').click(); await page.locator('.cz-menu button', { hasText: '搬家' }).click(); await page.waitForFunction(([i, p]) => S.peek(i).projectId === p, [ids[1], pid]);
    await page.locator('.tk-batch button[aria-label="加標籤"]').click(); await page.waitForFunction(() => document.activeElement?.closest('.tk-tagp') && document.activeElement.tagName === 'INPUT'); await page.keyboard.type('一起加'); await page.locator('.tk-tagp .is-primary').click();
    await page.waitForFunction((i) => S.peek(i).tags?.length, ids[1]); assert.deepEqual(await page.evaluate((l) => l.map((i) => (S.peek(i).tags || []).join()), ids), ['一起加', '一起加', '']);
  });

  await test('排進日曆：只給空著的時段、照時間先後，選了就排好', async () => {
    const [id] = await reset([{ title: '寫企劃', in: 3, estimate: 60 }]); const l = await page.evaluate(async (i) => { S.create('event', { title: '整天開會', startAt: T.atISO(T.addDays(T.today(), 1), '08:00'), endAt: T.atISO(T.addDays(T.today(), 1), '21:00') }); return (await (await import('/chizu/modules/tasks/detail.mjs')).openSlots(S.peek(i))).map((s) => [s.date, +new Date(s.startAt)]); }, id);
    assert.ok(l.length > 0); assert.deepEqual(l.map((x) => x[1]), l.map((x) => x[1]).slice().sort((a, b) => a - b)); assert.ok(await page.evaluate((ds) => !ds.includes(T.addDays(T.today(), 1)), l.map((x) => x[0])));
    await page.evaluate((i) => import('/chizu/core/router.mjs').then((m) => m.go('#/tasks/' + i + '?list=all')), id); await page.locator('.tk-side .tk-add-on button', { hasText: '排進日曆' }).click(); await page.locator('[role=menuitem]').first().click(); await page.waitForFunction((i) => S.peek(i).plannedAt, id); assert.equal(await page.evaluate((i) => +new Date(S.peek(i).plannedAt), id), l[0][1]); await page.evaluate(() => S.remove(S.all('event').map((e) => e.id)));
  });

  await test('鍵盤：n 新增、j k 移動、x 勾選、t 今天、e 改', async () => {
    const ids = await reset([{ title: '第一', in: 0, order: 1 }, { title: '第二', in: 0, order: 2 }, { title: '第三', in: -2, order: 3 }]); await n('.tk-row', 3); await page.locator('.cz-ph h1').click();
    const cur = () => page.locator('.tk-row.is-cur').innerText(); await page.keyboard.press('j'); assert.match(await cur(), /第三/); await page.keyboard.press('t'); assert.equal(await page.evaluate((i) => { const t = S.peek(i); return t.due === T.today() || t.start === T.today(); }, ids[2]), true);
    await page.keyboard.press('j'); await page.keyboard.press('k'); await page.keyboard.press('x'); assert.equal((await tasks()).filter((t) => t.status === 'done').length, 1); await page.keyboard.press('n'); assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'TEXTAREA');
    await page.keyboard.press('Escape'); await page.keyboard.press('e'); await page.waitForFunction(() => document.activeElement?.closest?.('.tk-dt-t, .tk-dt-title'));
  });

  await test('300 筆與很長的標題：畫得出來、左右不超出、一次只畫一部分', async () => {
    await reset(); await page.evaluate(() => S.tx('塞', () => { for (let i = 0; i < 300; i++) S.create('task', { title: i === 3 ? '這是一個很長很長的標題'.repeat(12) + 'https://example.com/' + 'a'.repeat(120) : `第 ${i} 件`, order: i }); })); const t0 = Date.now(); await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/tasks?list=all'))); await page.waitForSelector('.tk-row'); assert.ok(Date.now() - t0 < 4000);
    assert.deepEqual(await overflow(page), []); assert.ok(await page.locator('.tk-row').count() < 200);
  });

  await test('自訂篩選：存起來就跳過去，只留符合的；刪掉篩選不會刪待辦', async () => {
    await reset([{ title: '重要的', in: 0, priority: 'high' }, { title: '普通的', in: 0 }]); await page.locator('.tk-nav button[aria-label="新的篩選"]').click(); await page.waitForSelector('.cz-sheet .cz-form'); await page.locator('.cz-sheet .cz-chip', { hasText: /^高$/ }).click(); await page.locator('.cz-sheet .is-primary').click(); await page.waitForFunction(() => location.hash.includes('list=f')); await n('.tk-row', 1); assert.match(await page.locator('.tk-row').innerText(), /重要的/);
    await page.locator('.cz-ph .cz-ib').first().click(); await page.locator('[role=menuitem]', { hasText: '刪除這個篩選' }).click(); await page.locator('.cz-sheet button, .cz-dialog button, [role=dialog] button, [role=alertdialog] button').filter({ hasText: /^刪除$/ }).last().click(); await page.waitForFunction(() => location.hash === '#/tasks'); assert.equal((await tasks()).length, 2);
  });

  await test('從別的頁面打開待辦：openTask 不用先進過待辦頁', async () => {
    const p2 = await open({ size: 'phone', path: '/chizu/#/today' }); await p2.waitForSelector('html[data-ready]', { timeout: 30000 }); await p2.waitForTimeout(500); const css = await p2.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { openTask } = await import('/chizu/modules/tasks/detail.mjs'), t = store.create('task', { title: '別頁打開的' }); openTask(t.id); await new Promise((ok) => setTimeout(ok, 900)); return [getComputedStyle(document.querySelector('.tk-dt-b')).display, document.querySelector('.tk-dt-title')?.value || document.querySelector('.tk-dt-title textarea')?.value]; }); assert.deepEqual(css, ['grid', '別頁打開的']); await p2.close();
  });

  await test('從便利貼建立的待辦：兩邊的期限一起改', async () => {
    await reset(); const r = await page.evaluate(async () => { const s = S.create('sticky', { text: '交房租', title: '交房租' }), t = L.taskFrom(s.id), id = t.id || t; S.update(id, { due: T.addDays(T.today(), 5) }); await new Promise((ok) => setTimeout(ok, 400)); const a = S.peek(s.id).due === S.peek(id).due; S.update(s.id, { due: T.addDays(T.today(), 2) }); await new Promise((ok) => setTimeout(ok, 400)); return [S.peek(id).title, a, S.peek(id).due === T.addDays(T.today(), 2), S.peek(s.id).taskId === id]; }); assert.deepEqual(r, ['交房租', true, true, true]);
  });

  await test('從今日點「今天完成的」會看到已完成', async () => { await reset([{ title: '做完的', status: 'done' }]); await page.evaluate(() => { const t = S.all('task')[0]; S.update(t.id, { doneAt: T.nowISO() }); return import('/chizu/core/router.mjs').then((m) => m.go('#/tasks?view=done')); }); await page.waitForSelector('.tk-row.is-done:has-text("做完的")'); assert.deepEqual(page.errors, []); });
});
