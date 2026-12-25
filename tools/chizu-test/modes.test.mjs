// 七種介面模式：只換首頁、側邊欄、底欄和快捷鍵，資料一筆不動，每個模式記得自己被改過的樣子。學生的課表、作業、考試從日程和待辦來。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const wait = (p, ms = 350) => p.waitForTimeout(ms), start = async (size = 'desktop') => { const p = await open({ size, path: '/chizu/#/today' }); await p.waitForSelector('.td-board, .td-in', { timeout: 30000 }); return p; };
  const run = (p, fn, arg) => p.evaluate(`(async () => { const [M, { settings }, { store }, T, R] = await Promise.all(['modules/today/modes', 'core/settings', 'core/store', 'core/time', 'core/registry'].map((f) => import('/chizu/' + f + '.mjs'))); return (${fn})({ M, settings, store, T, R }, ${JSON.stringify(arg ?? null)}); })()`);
  const nav = (p) => p.locator('.sh-nav a').evaluateAll((l) => l.map((a) => a.getAttribute('href')).filter(Boolean));

  await test('七種都換得過去：首頁、側邊欄、快捷鍵一起換，資料的筆數不變', async () => {
    const p = await start(); await run(p, ({ store }) => { store.create('task', { title: '讀書' }); store.create('note', { title: '一篇' }); }); const n0 = await run(p, ({ store }) => store.all('task').length + store.all('note').length), seen = new Set();
    for (const [id, name] of [['study', '學生'], ['work', '工作'], ['health', '健康'], ['life', '生活'], ['make', '創作'], ['min', '極簡']]) {
      await p.evaluate(() => { location.hash = '#/settings/ui'; }); await p.getByRole('radio', { name: new RegExp('^' + name) }).click(); await wait(p, 200); assert.equal(await run(p, ({ M }) => M.modeNow()), id); await p.evaluate(() => { location.hash = '#/today'; }); await wait(p, 500);
      seen.add([await p.locator('.td-w, .td-line, .td-ls a').count(), ...(await p.locator('.sh-side a, nav a').allInnerTexts())].join('|')); assert.equal(await run(p, ({ store }) => store.all('task').length + store.all('note').length), n0); assert.ok(await p.locator('.td-h').getByRole('button', { name }).count(), name);
    }
    assert.equal(seen.size, 6, '每一種看起來都要不一樣'); await p.close();
  });

  await test('改過的樣子跟著模式走；換回自由還是自己排的；恢復預設與復原', async () => {
    const p = await start(), get = () => run(p, ({ settings }) => ({ l: settings.get('today.layout'), k: settings.get('today.keys'), b: settings.get('nav.bar') }));
    await run(p, ({ settings }) => { settings.set('today.layout', 'night'); settings.set('today.keys', ['ledger']); }); const mine = await get();
    await run(p, ({ M }) => M.pickMode('work')); await run(p, ({ settings }) => settings.set('today.keys', ['note'])); await run(p, ({ M }) => M.pickMode('free')); assert.deepEqual(await get(), mine);
    await run(p, ({ M }) => M.pickMode('work')); assert.deepEqual((await get()).k, ['note'], '上次在工作模式改的還在'); await run(p, ({ M }) => { window.__u = M.resetMode(); }); assert.deepEqual((await get()).k, ['task', 'event', 'project', 'note']); await p.evaluate(() => window.__u()); assert.deepEqual((await get()).k, ['note']);
    await run(p, ({ M }) => { window.__u = M.pickMode('min'); }); assert.equal((await get()).l, 'min'); await p.evaluate(() => window.__u()); assert.equal(await run(p, ({ M }) => M.modeNow()), 'work'); assert.equal((await get()).l, 'work'); await p.close();
  });

  await test('佈局被刪掉過，換到那個模式會放回來；依時段切換不會蓋掉模式', async () => {
    const p = await start(); await run(p, async ({ settings }) => { const L = await import('/chizu/modules/today/layout.mjs'); L.dropLayout('study'); settings.set('today.auto', true); }); await run(p, ({ M }) => M.pickMode('study'));
    assert.equal(await run(p, async () => (await import('/chizu/modules/today/layout.mjs')).currentLayout().id), 'study'); await run(p, ({ M }) => M.pickMode('free')); assert.equal(await run(p, ({ settings }) => settings.get('today.auto')), true, '自由模式原本的時段切換還在'); await p.close();
  });

  await test('用說的也能換：「幫我切換成健康模式」，再說一次復原', async () => {
    const p = await start(); assert.deepEqual(await run(p, ({ M }) => ['幫我切換成健康模式', '換到工作模式', '學生模式怎麼用', '把待辦改成極簡'].map((s) => M.matchMode(s)?.args.mode || null)), ['health', 'work', null, null]);
    const r = await run(p, ({ R }) => R.runTool('change_mode', { mode: 'health' }, { source: 'user' }).then((x) => { window.__id = x.undoId; return { m: x.message, u: !!x.undoId }; })); assert.deepEqual(r, { m: '已換成健康模式', u: true }); await run(p, ({ store }) => store.undoStep(window.__id)); assert.equal(await run(p, ({ M }) => M.modeNow()), 'free'); await p.close();
  });

  await test('課表：加一堂每週的課，格子、下一堂、日程都有；作業照期限；考試倒數', async () => {
    const p = await start(); await run(p, ({ M }) => M.pickMode('study')); await wait(p, 600);
    const blank = p.locator('.td-c, .td-board').getByText('課表').first(); await blank.waitFor(); const add = p.getByRole('button', { name: /加課程|加一堂課/ }).first(); await add.click(); const f = p.locator('.sc-f'); await f.getByRole('textbox', { name: '課程名稱' }).fill('微積分');
    for (const b of await f.locator('.cz-wd button.is-on').all()) await b.click(); await f.getByRole('button', { name: '星期一' }).click(); await f.getByRole('button', { name: '星期三' }).click(); await f.getByRole('textbox', { name: '教室' }).fill('理 203'); await f.getByRole('button', { name: '加進課表' }).click(); await wait(p, 700);
    assert.equal(await p.locator('.sc-c').count(), 2); assert.match(await p.locator('.sc-c').first().innerText(), /微積分[\s\S]*理 203/); const ev = await run(p, ({ store }) => store.all('event').map((e) => [e.category, e.recurrence.freq, e.recurrence.byWeekday])); assert.deepEqual(ev, [['study', 'weekly', [1, 3]]]);
    await run(p, ({ store, T }) => { const d = (n) => T.addDays(T.today(), n); store.create('task', { title: '國文心得', due: d(3) }); store.create('task', { title: '數學習題', due: d(1) }); store.create('task', { title: '買牛奶', due: d(1) }); store.create('event', { title: '英文期末考', allDay: true, startAt: d(9), endAt: d(9) }); }); await wait(p, 600);
    assert.deepEqual(await p.locator('.sc-h .tk > a').allInnerTexts(), ['數學習題', '國文心得']); assert.match(await p.locator('.sc-x').innerText(), /9\s*天後\s*英文期末考/); assert.ok(await overflow(p) <= 0); await p.close();
  });

  await test('加考試的表單；空白的收成一行，不留大片空白', async () => {
    const p = await start('phone'); await run(p, ({ M }) => M.pickMode('study')); await wait(p, 700); assert.equal(await p.locator('.sc-tb').count(), 0); assert.ok(await overflow(p) <= 0);
    await p.evaluate(async () => { (await import('/chizu/modules/today/school.mjs')).openExam(); }); const f = p.locator('.sc-f'); await f.getByRole('textbox', { name: '考什麼' }).fill('日文 N3'); await f.getByRole('textbox', { name: '範圍' }).fill('文法 1–20'); await f.getByRole('button', { name: '加進來' }).click(); await wait(p, 700);
    assert.match(await p.locator('.sc-x').innerText(), /7\s*天後\s*日文 N3/); assert.deepEqual(await run(p, ({ store }) => { const e = store.all('event')[0]; return [e.allDay, e.tags, e.description]; }), [true, ['考試'], '文法 1–20']); await p.close();
  });

  await test('健康模式：用藥打勾、經期開始，都寫進健康管理', async () => {
    const p = await start(); await run(p, async ({ M, settings }) => { settings.set('health.items', ['water', 'sleep', 'mood', 'med', 'cycle']); M.pickMode('health'); const H = await import('/chizu/modules/health/data.mjs'); H.saveMed(null, { title: '維他命 D', dose: '1 顆', times: ['08:00'] }); H.startCycle((await import('/chizu/core/time.mjs')).today()); }); await wait(p, 800);
    await p.locator('.he-dose .cz-ck, .he-dose [role=checkbox], .he-dose input').first().click(); await wait(p, 300); assert.equal(await run(p, async () => (await import('/chizu/modules/health/data.mjs')).waitingDoses().length), 0); assert.match(await p.locator('.he-w-cyc').innerText(), /第\s*1\s*天/); await p.close();
  });
});
