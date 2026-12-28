// 清單不依賴完整編輯器。第一次載入編輯器中斷時，仍能看清單、換篇和在原處重試。
import assert from 'node:assert/strict';
import {withBrowser, SIZES, overflow} from './browser.mjs';

await withBrowser(async ({browser,url}) => {
  const ctx = await browser.newContext({...SIZES.desktop,locale:'zh-TW',serviceWorkers:'block'});
  const p = await ctx.newPage(), requests = [], errors = [];
  p.setDefaultTimeout(35000);
  p.on('pageerror', e => errors.push(e.message));
  let resume;
  const paused = new Promise(resolve => { resume = resolve; });
  try {
    await p.route('**/modules/notes/page.mjs*', async r => {
      const query = new URL(r.request().url()).search;
      requests.push(query);
      if (query) return r.continue();
      await paused;
      return r.abort('failed');
    });
    await p.goto(url+'/chizu/#/notes', {waitUntil:'domcontentloaded'});
    await p.locator('.nt').first().waitFor();
    await p.evaluate(async () => {
      const {makeNote} = await import('/chizu/modules/notes/data.mjs');
      makeNote({title:'天氣觀測'});
      makeNote({title:'河畔寫生'});
    });
    const row = title => p.locator('.nt-row',{hasText:title}).first();
    await row('天氣觀測').waitFor();
    await row('河畔寫生').waitFor();
    assert.deepEqual(requests,[]);
    const opening = p.waitForRequest('**/modules/notes/page.mjs');
    await row('天氣觀測').click();
    await opening;
    await row('河畔寫生').click();
    await p.locator('.nt-row.is-on',{hasText:'河畔寫生'}).waitFor();
    resume();
    await p.getByRole('button',{name:'再試一次',exact:true}).first().click();
    const title = p.locator('.nt-title');
    assert.equal(await title.inputValue(),'河畔寫生');
    assert.ok(requests.includes('?retry=1'));
    const count = requests.length;
    await row('天氣觀測').click();
    await p.waitForFunction(() => document.querySelector('.nt-title')?.value === '天氣觀測');
    assert.equal(requests.length,count,'重用已載好的編輯器');
    // 在清單與內文並排、只看內文之間切換，長標題需要跟著寬度調高。
    const longTitle = '雨後的街道與河畔速寫'.repeat(7);
    await title.fill(longTitle);
    for (const width of [820, 1280, 390]) {
      await p.setViewportSize({width,height:844});
      await p.waitForFunction(expected => {
        const field = document.querySelector('.nt-title');
        return field?.value === expected && field.clientHeight > 0 && field.scrollHeight <= field.clientHeight + 1;
      }, longTitle);
      await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.ok(await title.evaluate(f => f.scrollHeight <= f.clientHeight + 1));
      assert.deepEqual(await overflow(p),[]);
    }
    assert.deepEqual(errors,[]);
    console.log('✓ 只看筆記清單不載入編輯頁。中斷後原頁重試，顯示最後選擇的筆記。');
  } finally {
    resume();
    await ctx.close();
  }
});
