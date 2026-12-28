// 慢速下載時，缺一個入口也不改變其他工具次序，擴充目錄不必等全部模組載好。
import assert from 'node:assert/strict';
import {withBrowser, SIZES, overflow} from './browser.mjs';

await withBrowser(async ({browser,url})=>{
  const ctx=await browser.newContext({...SIZES.small,locale:'zh-TW',reducedMotion:'reduce',serviceWorkers:'block'});
  let release;
  const later=new Promise(r=>{release=r;});
  try {
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(35000);
    await p.route('**/modules/ledger/module.mjs',async r=>{await later;await r.continue();});
    await p.goto(url+'/chizu/#/apps',{waitUntil:'domcontentloaded'});
    const life=p.locator('.ap-ss [data-sec=life]'),memo=life.locator('[data-app=memo]');
    const order=()=>life.evaluate(el=>[...el.children].slice(0,6).map(tile=>tile.dataset.app||tile.classList.contains('ap-wait')&&'waiting'));
    await memo.waitFor();
    await life.locator('[data-app=health]').waitFor();
    await life.locator('[data-app=focus]').waitFor();
    const before=await order();
    assert.equal(before[4],'waiting');
    assert.equal(before[5],'memo');
    const slot=()=>memo.evaluate(el=>[el.offsetLeft-el.parentElement.offsetLeft,el.offsetTop-el.parentElement.offsetTop]);
    const offset=await slot();
    assert.deepEqual(await overflow(p),[]);
    await p.evaluate(()=>{ location.hash='#/store'; });
    await p.getByRole('button',{name:'看「天氣」',exact:true}).waitFor();
    assert.equal(await p.locator('html[data-ready]').count(),0);
    await p.evaluate(()=>{ location.hash='#/apps'; });
    await memo.waitFor();
    assert.deepEqual(await slot(),offset);
    release();
    await p.locator('.ap-ss[aria-busy="false"]').waitFor();
    assert.deepEqual(await order(),['health','journal','habits','focus','ledger','memo']);
    assert.deepEqual(await slot(),offset);
    assert.equal(await life.locator('.ap-wait').count(),0);
    assert.deepEqual(await overflow(p),[]);
    assert.deepEqual(errors,[]);
    console.log('✓ 錢包延遲時保留原位，備忘錄不移動，擴充商店可先開');
  } finally {
    release();
    await ctx.close();
  }
});
