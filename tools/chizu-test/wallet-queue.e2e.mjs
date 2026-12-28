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
  let release, first, resume;
  const background = new Promise(resolve => { resume = resolve; });
  const rest = new Promise(resolve => { release = resolve; });
  const firstSlot = new Promise(resolve => { first = resolve; });
  const entry = /\/chizu\/modules\/([\w-]+)\/module\.mjs$/;
  p.on('request', req => {
    const hit = new URL(req.url()).pathname.match(entry);
    if (hit) ids.push(hit[1]);
  });
  await p.route(u => entry.test(u.pathname), async r => {
    const u = new URL(r.request().url()), id = u.pathname.match(entry)[1];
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
    const deps = await p.locator('head link[rel="modulepreload"][href*="/ledger/"]').evaluateAll(
      links => links.map(link => new URL(link.href).pathname.split('/').at(-1))
    );
    assert.deepEqual(deps.sort(), ['capture.mjs','data.mjs','form.mjs','home.mjs','view.mjs']);
    const next = p.waitForRequest('**/modules/ledger/module.mjs');
    // 已放行的只有「我的」與「起司錢包」。其餘入口繼續擋住，直接驗證並行數量。
    let later = 0;
    const filled = p.waitForRequest(req => entry.test(new URL(req.url()).pathname) && ++later === 18);
    first();
    await next;
    const draft = p.getByLabel('記一筆，用一句話', {exact:true});
    await draft.fill('晚餐 240');
    await filled;
    assert.equal(ids.indexOf('ledger'), 8);
    assert.equal(ids.length - 2, 24);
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
    const common = ['data','form','home','capture','view'].map(f => '/chizu/modules/ledger/' + f + '.mjs');
    const requestedCommon = [];
    fresh.on('request', req => {
      const path = new URL(req.url()).pathname;
      if (common.includes(path)) requestedCommon.push(path);
    });
    fresh.setDefaultTimeout(60000);
    fresh.on('pageerror', e => errors.push(e.message));
    await fresh.route(u => entry.test(u.pathname) && !u.pathname.endsWith('/ledger/module.mjs'), async r => {
      await background;
      return r.continue();
    });
    await fresh.route(u => u.pathname.endsWith('/ledger/module.mjs'), r => {
      attempts2.push(new URL(r.request().url()).search);
      return attempts2.length <= 2
        ? r.fulfill({status:503, contentType:'text/plain', body:'Service Unavailable'})
        : r.continue();
    });
    await fresh.goto(url + '/chizu/money.html#/ledger', {waitUntil:'domcontentloaded'});
    const again = fresh.getByRole('button', {name:'再試一次',exact:true});
    await again.waitFor();
    assert.equal(await fresh.locator('html[data-ready]').count(), 0);
    assert.deepEqual(attempts2, ['', '?retry=1']);
    const before = await fresh.evaluate(() => performance.timeOrigin);
    // 在註冊完成、實際啟動前計數。保留原本的啟動行為。
    const probe = await fresh.evaluateHandle(async () => {
      const {modules, regSig} = await import('/chizu/core/registry.mjs');
      const result = {boots:0};
      const off = regSig.subscribe(() => {
        const wallet = modules.get('ledger');
        if (!wallet) return;
        off();
        const run = wallet.onBoot;
        wallet.onBoot = function (...args) { result.boots++; return run.apply(this, args); };
      });
      return result;
    });
    await again.click();
    await fresh.locator('.le-wallet').waitFor();
    const entryBox = fresh.getByLabel('記一筆，用一句話', {exact:true});
    await entryBox.fill('車票 65');
    assert.equal((await probe.jsonValue()).boots, 1);
    resume();
    await fresh.locator('html[data-ready]').waitFor({state:'attached'});
    assert.equal((await probe.jsonValue()).boots, 1);
    await probe.dispose();
    assert.equal(await entryBox.inputValue(), '車票 65');
    assert.equal(await fresh.evaluate(() => performance.timeOrigin), before);
    assert.deepEqual(attempts2, ['', '?retry=1', '?retry=2']);
    assert.deepEqual(requestedCommon.sort(), common.sort());
    assert.deepEqual(await fresh.evaluate(async () => [...(await import('/chizu/core/registry.mjs')).modules.keys()]), list);
    assert.deepEqual(errors, []);
    console.log('✓ 入口持續失敗時停止自動重試，手動重試同一分頁可用');
  } finally {
    first(); release(); resume();
    await ctx.close();
  }
});
