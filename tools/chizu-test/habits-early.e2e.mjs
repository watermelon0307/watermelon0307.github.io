// 先完成待辦，再載入習慣島。錢包仍在下載時，清單和歷史補登都應該更新。
import assert from 'node:assert/strict';
import { withBrowser, SIZES, waitForModuleState } from './browser.mjs';

await withBrowser(async ({browser, url}) => {
  const opts = {...SIZES.phone, locale:'zh-TW', timezoneId:'Asia/Taipei', reducedMotion:'reduce', serviceWorkers:'block'};
  if (browser.browserType().name() === 'firefox') delete opts.isMobile;
  const ctx = await browser.newContext(opts), p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(50000);
  p.on('pageerror', e => errors.push(e.message));
  const hold = async path => {
    let release;
    const gate = new Promise(done => { release = done; });
    await p.route(path, async r => { await gate; await r.continue(); });
    return { release, started:p.waitForRequest(path, {timeout:90000}) };
  };
  const ledger = await hold('**/modules/ledger/module.mjs');
  const habits = await hold('**/modules/habits/source-days.mjs');
  let offline = true;
  await p.route(u => u.pathname.endsWith('/habits/links.mjs'), r => offline ? r.abort() : r.continue());
  try {
    await p.clock.setFixedTime(new Date('2026-12-27T11:00:00+08:00'));
    await Promise.all([ledger.started, habits.started, p.goto(url+'/chizu/#/today', {waitUntil:'domcontentloaded'})]);
    await waitForModuleState(p, './core/registry.mjs', ({mod}) => mod.tools.has('list_tasks'));
    const ids = await p.evaluate(async () => {
      const {store:S, ready} = await import('./core/store.mjs');
      await ready;
      const make = (link, title, target, unit) => S.create('habit', {
        title, target, unit, link, createdAt:'2026-12-01', logs:{}, how:'value'
      }).id;
      const tasks = make('tasks', '完成練習', 1, '件'), focus = make('focus', '專心閱讀', 20, '分鐘');
      const task = S.create('task', {title:'上週作業', doneLog:['2026-12-20', {at:'2026-12-20'}]}).id;
      return {tasks, focus, task};
    });
    habits.release();
    await waitForModuleState(p, './core/registry.mjs', ({mod}) => mod.tools.has('list_habits'));
    await p.evaluate(async () => {
      const {store:S} = await import('./core/store.mjs');
      S.create('session', {type:'focus', startAt:'2026-12-20', minutes:20});
      S.create('task', {title:'今日練習', status:'done', doneAt:'2026-12-27'});
    });
    // 第一次下載中斷。舊進度不能當成「沒有已完成的習慣」。
    const error = await p.evaluate(async () => {
      const {runTool} = await import('./core/registry.mjs');
      try { await runTool('list_habits', {date:'2026-12-20',completed:true}, {source:'user'}); }
      catch (e) { return e.message; }
    });
    assert.match(error, /習慣進度暫時無法更新/);
    offline = false;
    // 不靠固定延遲。查詢必須等對應的進度核對完成，不需要等整個應用。
    const result = await p.evaluate(async ({tasks, focus, task}) => {
      const {runTool} = await import('./core/registry.mjs'), {store:S} = await import('./core/store.mjs');
      const list = async date => (await runTool('list_habits', {date, completed:true}, {source:'user'})).ids;
      const old = await list('2026-12-20'), before = S.peek(tasks).logs['2026-12-20'];
      S.update(task, {doneLog:[{date:'2026-12-19'}]});
      const moved = await list('2026-12-19');
      return {old:old.sort(), before, moved, after:await list('2026-12-20'),
        minutes:S.peek(focus).logs['2026-12-20'], ready:document.documentElement.hasAttribute('data-ready')};
    }, ids);
    assert.deepEqual(result, {old:[ids.focus, ids.tasks].sort(), before:1, moved:[ids.tasks],
      after:[ids.focus], minutes:20, ready:false});
    const input = p.locator('.sh-ask:visible input').first();
    await input.fill('今天已完成的習慣有哪些？');
    await input.press('Enter');
    await p.locator('.ch-a.is-done').filter({hasText:'完成練習'}).waitFor();
    assert.equal(await p.locator('html[data-ready]').count(), 0);
    ledger.release();
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    const logs = await p.evaluate(async id => (await import('./core/store.mjs')).store.peek(id).logs, ids.tasks);
    assert.deepEqual(logs, {'2026-12-19':1, '2026-12-27':1});
    // 恢復後不能沿用初次下載失敗的模組，拖累整個島嶼畫面。
    await p.evaluate(() => { location.hash = '#/habits'; });
    await p.locator('.hi-sea canvas').waitFor();
    assert.deepEqual(errors, []);
    console.log('✓ 啟動中補登習慣、重複日期、專注時間、立即查詢、改期、今日對話與斷線恢復');
  } finally {
    ledger.release(); habits.release();
    await ctx.close();
  }
});
