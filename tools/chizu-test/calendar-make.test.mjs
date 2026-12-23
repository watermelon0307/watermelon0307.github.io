// 日程的新增與修改：一句話、模糊的時間、完整表單、詳細小卡、重複的只改一次、撞到、復原、歷史、版面不超出。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/today' }); page.setDefaultTimeout(7000); await page.waitForTimeout(500);
  await page.evaluate(async () => { const [s, t, a, c, u, r] = await Promise.all(['core/store', 'core/time', 'core/agenda', 'modules/calendar/open', 'core/ui', 'core/registry'].map((p) => import(`/chizu/${p}.mjs`))); Object.assign(window, { S: s.store, T: t, A: a, C: c, U: u, R: r }); });
  const events = () => page.evaluate(() => S.all('event')), wipe = () => page.evaluate(async () => { U.closeAll(); S.tx('清', () => ['event', 'task', 'calpoll'].forEach((k) => S.remove(S.all(k).map((o) => o.id)))); await new Promise((r) => setTimeout(r, 300)); });
  const add = (title, plus, a, b, x = {}) => page.evaluate(([t2, n, s, e, more]) => { const d = T.addDays(T.today(), n); return S.create('event', { title: t2, startAt: T.atISO(d, s), endAt: T.atISO(d, e), ...more }).id; }, [title, plus, a, b, x]);
  const button = (name) => page.getByRole('button', { name }).first(), undo = () => page.getByRole('button', { name: '復原' }).last().click(),   // 前一個測試的提示可能還在，按最新的那個
    text = () => page.locator('.cz-sheet').last().innerText();

  await test('一句話新增：重複、提醒、準備事項都讀出來，建立後可以復原', async () => {
    await wipe(); await page.evaluate(() => { C.openCreate({ mode: 'quick' }); }); const box = page.locator('.cm-say textarea'); await box.waitFor(); await box.fill('每週三下午四點幫我安排一小時日文複習，提前半小時提醒我，記得帶文法書和筆記本。如果撞到其他行程就幫我找空閒時間。'); await button(/^建立/).click(); await page.waitForFunction(() => S.all('event').length === 1);
    const [e] = await events(); assert.equal(e.title, '日文複習'); assert.deepEqual(e.recurrence.byWeekday, [3]); assert.equal(e.startAt.slice(11, 16), '16:00'); assert.equal(e.endAt.slice(11, 16), '17:00'); assert.deepEqual(e.reminders.map((r) => r.offsetMinutes), [30]); assert.deepEqual(e.checklist.map((c) => c.title), ['文法書', '筆記本']);
    await undo(); await page.waitForFunction(() => S.all('event').length === 0);
  });

  await test('「明天下午」不替使用者決定幾點，選了才建立', async () => {
    await wipe(); await page.evaluate(() => { C.openCreate({ mode: 'quick', text: '明天下午讀書' }); }); await page.locator('.cm-times button').first().waitFor(); assert.match(await text(), /明天下午.*要幾點/); const foot = page.locator('.cm-foot .is-block'); await foot.click(); assert.equal((await events()).length, 0);
    await page.locator('.cm-times button').first().click(); await foot.click(); await page.waitForFunction(() => S.all('event').length === 1); assert.match((await events())[0].startAt, /T1[2-7]:/);
  });

  await test('在某一天的頁面打一句話，就排在那一天；說了別天照說的；半小時後從現在算', async () => {
    const r = await page.evaluate(async () => { const { readText } = await import('/chizu/modules/calendar/create/draft.mjs'), t = T.today(), d = T.addDays(t, 3), f = (x) => readText(x, { date: d }).forms[0]; return [f('下午三點跟小安討論企劃').date === d, f('明天下午三點開會').date === T.addDays(t, 1), f('看牙醫').date === d, f('晚上十一點到隔天一點趕工').endDate === T.addDays(d, 1), f('半小時後打給媽媽').date !== d]; }); assert.deepEqual(r, [true, true, true, true, true]);
  });

  await test('撞到時列出撞到誰和三個替代時間，選一個就排到那裡', async () => {
    await wipe(); await add('牙醫', 1, '15:00', '16:00'); await page.evaluate(() => { C.openCreate({ mode: 'quick', text: '明天下午三點開會一小時' }); }); await page.locator('.cm-clash').waitFor(); assert.match(await page.locator('.cm-clash').innerText(), /牙醫/); assert.equal(await page.locator('.cm-clash .cm-times button').count(), 3);
    await page.locator('.cm-clash .cm-times button').first().click(); await page.locator('.cm-foot .is-block').click(); await page.waitForFunction(() => S.all('event').length === 2); const l = await events(), a = l.find((e) => e.title === '牙醫'), b = l.find((e) => e.title !== '牙醫'); assert.ok(b.endAt <= a.startAt || b.startAt >= a.endAt);
  });

  await test('完整表單接著一句話填好的內容，切換不會不見；沒有名稱時說清楚', async () => {
    await wipe(); await page.evaluate(() => { C.openCreate({ mode: 'quick', text: '後天早上十點看牙醫' }); }); await page.locator('.cm-res').waitFor(); await page.getByRole('tab', { name: '完整' }).click(); await page.locator('.cm-full').waitFor(); const title = page.locator('.cm-full input').first(); assert.equal(await title.inputValue(), '看牙醫');
    await title.fill(''); await page.locator('.cm-foot .is-block').click(); assert.match(await text(), /取個名稱/); await title.fill('看牙醫，記得帶健保卡'); await page.locator('.cm-foot .is-block').click(); await page.waitForFunction(() => S.all('event').length === 1); assert.equal((await events())[0].title, '看牙醫，記得帶健保卡');
  });

  await test('重複的日程：拖到別的時間會問哪幾次，只改一次不動到別次', async () => {
    await wipe(); const id = await add('讀書會', 0, '19:00', '20:00', { recurrence: { freq: 'daily', interval: 1 } }); const moved = page.evaluate((i) => { const o = A.occurrences(T.addDays(T.today(), 2)).find((x) => x.event.id === i); return C.moveEvent(o, { startAt: T.atISO(T.addDays(T.today(), 2), '20:30') }).then((r) => !!r); }, id);
    await button(/只有這一次/).click(); assert.equal(await moved, true); const at = await page.evaluate((i) => [1, 2, 3].map((n) => A.occurrences(T.addDays(T.today(), n)).find((o) => o.event.id === i).startAt.slice(11, 16)), id); assert.deepEqual(at, ['19:00', '20:30', '19:00']);
    await undo(); await page.waitForFunction((i) => A.occurrences(T.addDays(T.today(), 2)).find((o) => o.event.id === i).startAt.slice(11, 16) === '19:00', id);
  });

  await test('詳細小卡：準備事項各次各勾、標記完成、刪除只刪一次', async () => {
    await wipe(); const id = await add('日文課', 0, '00:05', '23:50', { recurrence: { freq: 'daily', interval: 1 }, checklist: [{ title: '課本' }, { title: '筆記本' }] }); await page.evaluate((i) => { C.openEvent(A.occurrences(T.today()).find((o) => o.event.id === i)); }, id); await page.locator('.cm-card').waitFor();
    await page.locator('.cm-prep [role=checkbox], .cm-prep input[type=checkbox]').first().click(); const done = (n) => page.evaluate(([i, k]) => A.occurrences(T.addDays(T.today(), k)).find((o) => o.event.id === i).event, [id, n]); await page.waitForTimeout(200); assert.equal((await done(0)).checklist[0].completed, true); assert.ok(!(await done(1)).checklist[0].completed);
    await button(/已經完成/).click(); await page.waitForTimeout(250); assert.equal((await done(0)).status, 'done'); assert.notEqual((await done(1)).status, 'done'); await page.evaluate(() => U.closeAll()); await page.waitForTimeout(300);
    const gone = page.evaluate((i) => C.removeEvent(A.occurrences(T.addDays(T.today(), 1)).find((o) => o.event.id === i)), id); await button(/只有這一次/).click(); assert.equal(await gone, true); assert.equal(await page.evaluate((i) => [1, 2].map((n) => A.occurrences(T.addDays(T.today(), n)).some((o) => o.event.id === i)).join(), id), 'false,true');
  });

  await test('改過的都留在歷史，可以回到之前的樣子', async () => {
    await wipe(); const id = await add('和阿哲吃飯', 1, '18:30', '20:00'); await page.evaluate(async (i) => { const v = await import('/chizu/core/versions.mjs'); await v.snapshot(i, '修改之前', { force: true }); S.update(i, { title: '和阿哲吃火鍋', location: '師大夜市' }); C.openExtra('history', { event: C.occOf(i) }); }, id);
    await page.locator('.cm-hist').waitFor(); assert.match(await text(), /和現在差 2 處/); await button('回到這個樣子').click(); await page.waitForFunction((i) => S.peek(i).title === '和阿哲吃飯', id);
  });

  await test('很長的標題、一百多筆，手機上每個面板都不會超出畫面', async () => {
    await wipe(); const long = '這是一個非常非常長的標題用來確認不會把版面撐開也不會被切掉而且還有EnglishWordsWithoutAnySpacesAtAll'; await page.evaluate((t) => S.tx('多', () => { for (let i = 0; i < 130; i++) S.create('event', { title: i % 9 ? '事情 ' + i : t, startAt: T.atISO(T.addDays(T.today(), i % 26), `${String(8 + (i % 12)).padStart(2, '0')}:00`), endAt: T.atISO(T.addDays(T.today(), i % 26), `${String(9 + (i % 12)).padStart(2, '0')}:00`), location: t }); }), long);
    const bad = []; for (const [kind, name] of [['openEvent'], ['openPlan', 'free'], ['openPlan', 'batch'], ['openPlan', 'rearrange'], ['openPlan', 'capacity'], ['openExtra', 'copy'], ['openExtra', 'stack'], ['openExtra', 'vote'], ['openExtra', 'review'], ['openExtra', 'card'], ['openExtra', 'qr'], ['openExtra', 'pack'], ['openExtra', 'travel']]) {
      const t0 = Date.now(); await page.evaluate(([k, n]) => { const o = C.occOf(S.all('event').find((e) => e.title.length > 40)); if (k === 'openEvent') C.openEvent(o); else C[k](n, { event: ['stack', 'vote', 'card', 'qr', 'pack', 'copy'].includes(n) ? o : undefined }); }, [kind, name]); await page.locator('.cz-sheet').last().waitFor(); await page.waitForTimeout(300); const over = await overflow(page); if (over.length) bad.push([name || kind, over]); if (Date.now() - t0 > 4000) bad.push([name || kind, '太慢']); await page.evaluate(() => U.closeAll()); await page.waitForTimeout(260);
    } assert.deepEqual(bad, []);
  });

  assert.deepEqual(page.errors.filter((e) => !/mascot|404 \(Not Found\)|ocr\/codes/.test(e)), []);
});
