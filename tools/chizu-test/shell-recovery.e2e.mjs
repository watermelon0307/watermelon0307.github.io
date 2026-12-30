// 啟動和延遲載入中斷時，不應讓使用者重新選取已勾選的原圖。所有輸入均為程式合成。
import assert from 'node:assert/strict';
import {withBrowser,SIZES,overflow} from './browser.mjs';
import {makeScenes} from './stitch-scenes.mjs';

await withBrowser(async({browser,url})=>{
  const size={...SIZES.small};
  if(browser.browserType().name()==='firefox')delete size.isMobile;
  const ctx=await browser.newContext({...size,locale:'zh-TW',reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await ctx.newPage(),errors=[],writes=[];
  p.setDefaultTimeout(60000);
  p.on('pageerror',e=>errors.push(e.message));
  let opens=0;
  p.on('request',r=>{
    if(r.resourceType()==='document'&&r.frame()===p.mainFrame())opens++;
    if(r.method()!=='GET'||/^https?:/.test(r.url())&&!r.url().startsWith(url+'/'))writes.push(r.method());
  });
  const fail=r=>r.fulfill({status:503,contentType:'text/plain',body:'Unavailable'});
  let release;
  const hold=new Promise(ok=>{release=ok;});
  try{
    // 暫停重新驗證的請求，讓測試能直接看見錯誤狀態，不依賴伺服器速度。
    await p.route('**/chizu/shell/main.mjs',async r=>{
      if(r.request().resourceType()==='fetch')await hold;
      await r.continue();
    });
    await p.route('**/chizu/vendor/signals.mjs',fail,{times:1});
    const home=url+'/chizu/#/scan';
    await p.goto(home,{waitUntil:'domcontentloaded'});
    const message=p.locator('#app > .le-start[data-failed]');
    await message.waitFor();
    assert.match(await message.innerText(),/芝芝尚未載入/);
    assert.deepEqual(await overflow(p),[]);
    // 只有可辨別暫時性 HTTP 錯誤的瀏覽器才會自動重試。
    const automatic=await p.evaluate(()=>performance.getEntriesByType('resource')
      .some(r=>r.name.endsWith('/vendor/signals.mjs')&&r.responseStatus===503));
    release();
    if(!automatic)await message.getByRole('button',{name:'重新載入'}).click();
    const source=p.locator('.im-wrap');
    await source.locator('.im-landing').waitFor();
    assert.equal(p.url(),home);
    assert.equal(opens,2);
    console.log('✓ 啟動相依檔 503 時保留原網址，'+(automatic?'自動':'手動')+'重新連線');
    await p.evaluate(makeScenes);
    await p.evaluate(()=>{
      const event=new Event('paste',{bubbles:true,cancelable:true});
      Object.defineProperty(event,'clipboardData',{value:{files:stitchScene.files}});
      document.querySelector('.im-wrap').dispatchEvent(event);
    });
    await source.locator('.im-thumb').nth(2).waitFor();
    await source.getByRole('checkbox',{name:'勾選第 3 張'}).click();
    const field=source.getByRole('textbox',{name:'逐頁文字',exact:true});
    await field.fill('不要遺失的校對結果');

    const entry='**/chizu/modules/scan/stitch/view.mjs*',css='**/chizu/modules/scan/stitch/style.css*';
    await p.route(entry,fail,{times:1});
    await p.route(css,fail,{times:2});
    const failed=p.waitForResponse(r=>r.url().endsWith('/stitch/style.css')&&r.status()===503);
    await source.locator('.im-stitch').click();
    const retry=p.getByRole('button',{name:'再試一次',exact:true});
    await failed;
    await retry.waitFor();
    await p.waitForFunction(()=>!document.head.querySelector('link[href*="/stitch/style.css"]'));
    const target=p.url();
    assert.doesNotMatch(decodeURIComponent(target),/png|校對|週末/);
    const again=p.waitForResponse(r=>r.url().includes('/stitch/style.css')&&r.status()===503);
    await retry.click();
    await again;
    const reload=p.getByRole('button',{name:'重新載入整頁',exact:true});
    await reload.waitFor();
    assert.deepEqual(await overflow(p),[]);
    await reload.click();
    const ask=p.locator('.cz-ask');
    await ask.getByRole('button',{name:'取消'}).click();
    await ask.waitFor({state:'detached'});
    await retry.click();
    const desk=p.locator('.ls-page');
    await desk.locator('.ls-art canvas:not([hidden])').first().waitFor();
    await desk.locator('.ls-message').waitFor({state:'detached'});
    assert.match(await desk.innerText(),/2 張/);
    assert.equal(p.url(),target);
    assert.equal(opens,2);
    await p.evaluate(async()=>{(await import('/chizu/core/router.mjs')).go('#/scan');});
    await field.waitFor();
    assert.equal(await field.inputValue(),'不要遺失的校對結果');
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    console.log('✓ 拼接程式與樣式中斷，原頁重試保留兩張選取和校對文字，沒有重複匯入或上傳');
  }finally{release();await ctx.close();}
});
