// 小金庫的樣式先在背景下載。就算首頁已經在等樣式，也只應有一份有效的樣式表。
import assert from 'node:assert/strict';
import {withBrowser, SIZES, overflow} from './browser.mjs';

await withBrowser(async ({browser, url}) => {
  const opts = {...SIZES.phone, locale:'zh-TW', reducedMotion:'reduce', serviceWorkers:'block'};
  if (browser.browserType().name() === 'firefox') delete opts.isMobile;
  for (const mode of ['slow', 'failed', 'ready']) {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage(), errors = [], warnings = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => {
      if (m.type() === 'warning' && /preload.*ledger\/style\.css/i.test(m.text())) warnings.push(m.text());
    });
    p.setDefaultTimeout(60000);
    let resume, calls = 0;
    const delay = new Promise(resolve => { resume = resolve; });
    const style = '**/modules/ledger/style.css';
    await p.route(style, async r => {
      calls++;
      if (mode === 'failed' && calls === 1) {
        await r.fulfill({status:503, headers:{'cache-control':'no-store'}, body:'Unavailable'});
      } else {
        if (mode === 'slow') await delay;
        await r.continue();
      }
    });
    if (mode === 'ready') await p.route('**/shell/main.mjs', async r => { await delay; await r.continue(); });
    try {
      await p.goto(url+'/chizu/money.html#/ledger', {waitUntil:'commit'});
      if (mode === 'slow') {
        // 樣式未到時，主程式可先執行。首頁會等到樣式可用才替換載入畫面。
        await p.locator('html.is-up').waitFor({state:'attached'});
        await p.locator('link[data-cz-style="pending"]').waitFor({state:'attached'});
        assert.equal(await p.locator('.le-wallet').count(), 0);
      } else if (mode === 'ready') {
        await p.locator('link[data-cz-style="ready"]').waitFor({state:'attached'});
      }
      resume();
      await p.locator('.le-wallet').waitFor();
      const count = () => p.evaluate(() => Array.from(document.styleSheets).filter(sheet =>
        sheet.href?.endsWith('/modules/ledger/style.css') && !sheet.disabled && matchMedia(sheet.media.mediaText || 'all').matches
      ).length);
      assert.equal(await count(), 1, mode);
      await p.getByLabel('記一筆，用一句話', {exact:true}).fill('午餐 120 元');
      await p.locator('.le-bottom').getByRole('button',{name:'帳單',exact:true}).click();
      await p.waitForURL('**#/ledger/list');
      assert.equal(await count(), 1);
      assert.equal(calls, mode === 'failed' ? 2 : 1, mode);
      assert.deepEqual(errors, []);
      assert.deepEqual(warnings, []);
      assert.deepEqual(await overflow(p), []);
      console.log('✓ 小金庫',mode,'樣式請求',calls,'使用一份樣式表');
    } finally {
      resume();
      await ctx.close();
    }
  }
});
