// 模擬慢速網路。手動放行請求，直接檢查優先順序，不以秒數推斷。
import assert from 'node:assert/strict';
import {withBrowser, SIZES} from './browser.mjs';

await withBrowser(async ({browser, url}) => {
  const phone = {...SIZES.phone};
  if (browser.browserType().name() === 'firefox') delete phone.isMobile;
  const ctx = await browser.newContext({...phone, locale:'zh-TW', serviceWorkers:'block'});
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  const errors = [], ids = [], attempts = new Map();
  p.on('pageerror', e => errors.push(e.message));
  let release, first;
  const rest = new Promise(resolve => { release = resolve; });
  const firstSlot = new Promise(resolve => { first = resolve; });
  const entry = /\/chizu\/modules\/([\w-]+)\/module\.mjs$/;
  await p.route(u => entry.test(u.pathname), async r => {
    const u = new URL(r.request().url()), id = u.pathname.match(entry)[1];
    ids.push(id);
    attempts.set(id, (attempts.get(id) || 0) + 1);
    if (id === 'me') await firstSlot;
    else if (id !== 'ledger') await rest;
    if (id === 'memo' && attempts.get(id) === 1)
      return r.fulfill({status:502, contentType:'text/plain', body:'Bad Gateway'});
    return r.continue();
  });
  try {
    // 外殼出現時，IndexedDB 可能還沒開好。等第一批入口真的發出，再觸發換頁。
    let started = 0;
    const firstBatch = p.waitForRequest(req => entry.test(new URL(req.url()).pathname) && ++started === 8);
    await p.goto(url + '/chizu/#/me', {waitUntil:'domcontentloaded'});
    await firstBatch;
    // 所有入口都先卡住。等頁面處理完路由後只放行一個，下一個要載入新分頁。
    await p.waitForFunction(() => document.documentElement.classList.contains('is-up'));
    const list = await p.evaluate(async () => (await import('/chizu/modules/index.mjs')).LIST);
    const requested = p.waitForRequest('**/modules/ledger/view.mjs');
    await p.evaluate(() => window.WOS.open('#/ledger'));
    await requested;
    await p.locator('head link[href$="/ledger/style.css"]').waitFor({state:'attached'});
    console.log('暫停第一批工具時已發出', ids.length, '個入口請求');
    assert.ok(ids.length === 8 && ids.includes('me'), ids.join(','));
    assert.ok(!ids.includes('ledger'));
    const next = p.waitForRequest('**/modules/ledger/module.mjs');
    first();
    await next;
    const draft = p.getByLabel('記一筆，用一句話', {exact:true});
    await draft.fill('晚餐 240');
    assert.equal(ids.indexOf('ledger'), 8);
    assert.equal(await p.locator('html[data-ready]').count(), 0);
    release();
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    assert.equal(await draft.inputValue(), '晚餐 240');
    const order = await p.evaluate(async () => [...(await import('/chizu/core/registry.mjs')).modules.keys()]);
    assert.deepEqual(order, list);
    assert.equal(attempts.get('memo'), 2);
    for (const id of list) if (id !== 'memo') assert.equal(attempts.get(id), 1, id);
    assert.deepEqual(errors, []);
    console.log('✓ 優先開啟小金庫、單一入口重試、保留草稿與原有工具順序');

    // 只有已知的下載失敗可以重試。網址打錯不應嘗試匯入同名程式。
    await p.evaluate(() => { location.hash = '#/unknown-tool'; });
    await p.getByText('沒有這一頁', {exact:true}).waitFor();
    assert.equal(await p.getByRole('button', {name:'再試一次',exact:true}).count(), 0);
    assert.ok(!attempts.has('unknown-tool'));
    const memo = [];
    await p.route(u => u.pathname.endsWith('/memo/view.mjs'), r => {
      memo.push(new URL(r.request().url()).search);
      return memo.length === 1
        ? r.fulfill({status:502, contentType:'text/plain', body:'Bad Gateway'})
        : r.continue();
    });
    await p.evaluate(() => { location.hash = '#/memo'; });
    await p.getByRole('button', {name:'再試一次',exact:true}).click();
    await p.getByRole('textbox', {name:'記一則備忘',exact:true}).waitFor();
    assert.equal(new URL(p.url()).hash, '#/notes?view=memo');
    assert.deepEqual(memo, ['', '?retry=1']);
    assert.equal(attempts.get('memo'), 2);
    console.log('✓ 無效網址與下載中斷分開處理，重試畫面不重複註冊工具');

    // 連續中斷時停下來，使用者重試才重新請求。保留原分頁，不重新載入整個應用。
    const fresh = await ctx.newPage(), attempts2 = [];
    fresh.setDefaultTimeout(60000);
    fresh.on('pageerror', e => errors.push(e.message));
    await fresh.route(u => u.pathname.endsWith('/ledger/module.mjs'), r => {
      attempts2.push(new URL(r.request().url()).search);
      return attempts2.length <= 2
        ? r.fulfill({status:503, contentType:'text/plain', body:'Service Unavailable'})
        : r.continue();
    });
    await fresh.goto(url + '/chizu/money.html#/ledger', {waitUntil:'domcontentloaded'});
    await fresh.locator('html[data-ready]').waitFor({state:'attached'});
    const again = fresh.getByRole('button', {name:'再試一次',exact:true});
    await again.waitFor();
    assert.deepEqual(attempts2, ['', '?retry=1']);
    const before = await fresh.evaluate(() => performance.timeOrigin);
    await again.click();
    await fresh.locator('.le-wallet').waitFor();
    assert.equal(await fresh.evaluate(() => performance.timeOrigin), before);
    assert.deepEqual(attempts2, ['', '?retry=1', '?retry=2']);
    assert.deepEqual(await fresh.evaluate(async () => [...(await import('/chizu/core/registry.mjs')).modules.keys()]), list);
    assert.deepEqual(errors, []);
    console.log('✓ 入口持續失敗時停止自動重試，手動重試同一分頁可用');
  } finally {
    first(); release();
    await ctx.close();
  }
});
