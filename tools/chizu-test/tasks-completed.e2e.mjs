// 待辦的舊備份可能混用純日期和帶時差的時間。今日、區間查詢和完成清單應能一起讀。
import assert from 'node:assert/strict';
import { withBrowser, SIZES } from './browser.mjs';

await withBrowser(async ({browser, url}) => {
  const opts = {...SIZES.phone, locale:'zh-TW', timezoneId:'Asia/Taipei', reducedMotion:'reduce', serviceWorkers:'block'};
  if (browser.browserType().name() === 'firefox') delete opts.isMobile;
  const ctx = await browser.newContext(opts), p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  try {
    await p.clock.setFixedTime(new Date('2026-12-27T11:00:00+08:00'));
    await p.goto(url + '/chizu/#/tasks', {waitUntil:'domcontentloaded'});
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    const result = await p.evaluate(async () => {
      const {store:S} = await import('./core/store.mjs'), {runTool} = await import('./core/registry.mjs');
      const {tasksOn} = await import('./core/agenda.mjs');
      const doneAt = '2026-12-27T11:00:00+08:00';
      const logs = ['2026-12-20', {date:'2026-12-19'}, {at:'2026-12-19T16:30:00Z'},
        {at:'2026-12-20T00:30:00+08:00'}, {at:doneAt, due:'2026-12-27'}, null, {at:'2026-02-30'}];
      const task = S.create('task', {title:'閱讀練習', repeat:{freq:'daily',until:'2026-12-27'}, due:'2026-12-27',
        status:'done', doneAt, doneLog:logs}).id;
      const other = S.create('task', {title:'還書', status:'done', doneAt:'2026-12-18'}).id;
      const list = async (when, until) => (await runTool('list_tasks', {when, until, completed:true}, {source:'user'})).ids;
      const report = await runTool('list_tasks', {when:'2026-12-20', completed:true}, {source:'user'});
      if (!report.message.includes('00:30') || report.message.includes('今天')) throw Error(report.message);
      return {task, other, old:await list('2026-12-19'), midnight:await list('2026-12-20'),
        span:(await list('2026-12-18', '2026-12-20')).sort(), today:tasksOn().done.map(t => t.id),
        invalid:await list('2026-03-02'), untouched:JSON.stringify(logs) === JSON.stringify(S.peek(task).doneLog)};
    });
    const {task, other} = result;
    assert.deepEqual(result, {task, other, old:[task], midnight:[task], span:[task, other].sort(),
      today:[task], invalid:[], untouched:true});
    await p.evaluate(() => { location.hash = '#/tasks?view=done'; });
    await p.locator('.ts-days').waitFor();
    const days = await p.locator('.ts-g[data-day]').evaluateAll(els => els.map(el => [el.dataset.day, el.querySelectorAll('.ts-i').length]));
    assert.deepEqual(days, [['2026-12-27',1], ['2026-12-20',2], ['2026-12-19',1], ['2026-12-18',1]]);
    const active = await p.locator('.ts-pills [aria-current=page]').evaluate(el => {
      const box = el.parentElement.getBoundingClientRect(), r = el.getBoundingClientRect();
      return r.right <= box.right + 1 && r.left >= box.left - 1;
    });
    assert.ok(active, '目前的分頁必須在可視範圍內');
    assert.deepEqual(await p.locator('.ts-g[data-day="2026-12-20"] .is-log time').allTextContents(), ['00:30']);
    const past = p.locator('.ts-g[data-day="2026-12-19"] .is-log');
    await past.press('Enter');
    await p.locator('.ts-one .ts-foot').filter({hasText:'做過 4 次'}).waitFor();
    // 最後一次會同時出現在 doneAt 與 doneLog，重按不新增，取消後保留前幾次。
    const reopened = await p.evaluate(async id => {
      const {store:S} = await import('./core/store.mjs');
      const {setTaskDone, tasksOn} = await import('./core/agenda.mjs');
      const size = S.peek(id).doneLog.length;
      setTaskDone(id, true);
      const same = S.peek(id).doneLog.length === size;
      setTaskDone(id, false);
      const old = tasksOn('2026-12-19').done.map(t => t.id);
      const now = tasksOn().done.map(t => t.id);
      setTaskDone(id, true);
      return {same, old, now, restored:tasksOn().done.map(t => t.id)};
    }, task);
    assert.deepEqual(reopened, {same:true, old:[task], now:[], restored:[task]});
    assert.deepEqual(errors, []);
    console.log('✓ 舊版待辦的今日、區間、重複日期、時間換算、完成清單和細節');
  } finally { await ctx.close(); }
});
