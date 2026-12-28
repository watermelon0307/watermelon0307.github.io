// 即使日程、待辦已經就緒，仍等錢包註冊再處理首頁的消費句子。
import assert from 'node:assert/strict';
import { withBrowser, SIZES, overflow } from './browser.mjs';

await withBrowser(async ({browser,url})=>{
  const ctx=await browser.newContext({ ...SIZES.phone, locale:'zh-TW', serviceWorkers:'block' });
  const p=await ctx.newPage(), errors=[];
  p.setDefaultTimeout(35000);
  p.on('pageerror',e=>errors.push(e.message));
  let allow;
  const pending=new Promise(resolve=>{allow=resolve;});
  const counts=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return ['expense','task','event','inbox','sub'].map(k=>store.count(k));
  });
  const zero=[0,0,0,0,0];
  try {
    await p.route('**/modules/ledger/module.mjs',async r=>{await pending;await r.continue();});
    await Promise.all([
      p.waitForRequest('**/modules/ledger/module.mjs'),
      p.goto(url+'/chizu/#/today',{waitUntil:'domcontentloaded'})
    ]);
    const form=p.locator('.sh-ask:visible').first(),input=form.locator('input'),batch=p.locator('.le-bat');
    await input.waitFor();
    assert.equal(await p.locator('html[data-ready]').count(),0);
    const stop=form.getByRole('button',{name:'取消等待'});
    const first='今天午餐120元';
    await input.fill(first);
    await input.press('Enter');
    await stop.click();
    await form.locator('input:not([readonly])').waitFor();
    assert.equal(await input.inputValue(),first);
    assert.deepEqual(await counts(),zero);

    const next='今天晚餐205元';
    await input.fill(next);
    await input.press('Enter');
    await stop.waitFor();
    await input.press('Enter');
    assert.deepEqual(await counts(),zero);
    assert.deepEqual(await overflow(p),[]);
    allow();
    await batch.waitFor();
    assert.equal(await batch.count(),1);
    assert.equal(await batch.locator('li').count(),1);
    assert.match(await batch.locator('footer').innerText(), /205/);
    assert.deepEqual(await counts(),zero);
    await batch.locator('button[type=submit]').click();
    await batch.waitFor({state:'detached'});
    await form.locator('input:not([readonly])').waitFor();
    assert.deepEqual(await counts(),[1,0,0,0,0]);
    assert.equal(await input.inputValue(),'');
    assert.deepEqual(errors,[]);
    console.log('✓ 首頁等到錢包就緒，取消等待能修改，連按送出仍只打開一次核對');
  } finally {
    allow();
    await ctx.close();
  }
});
