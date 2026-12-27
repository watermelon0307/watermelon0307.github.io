// 在兩個真實分頁間切換同一作用域的 worker。只允許按下確認的分頁自動重開。
import assert from 'node:assert/strict';
import {withBrowser,SIZES,overflow} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const ctx=await browser.newContext({...SIZES.phone,locale:'zh-TW',timezoneId:'Asia/Taipei'});
  const errors=[];
  ctx.setDefaultTimeout(150000);
  const open=async path=>{
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url+'/chizu/money.html?sw#/ledger'+path);
    await p.waitForFunction(async()=>navigator.serviceWorker.controller&&
      (await import('/chizu/shell/state.mjs')).offline.value?.state==='ready');
    return p;
  };
  try{
    const draft=await open('');
    const line=draft.getByLabel('記一筆，用一句話',{exact:true});
    await line.fill('午餐 49');
    const origin=p=>p.evaluate(()=>performance.timeOrigin);
    const kept=await origin(draft);
    const p=await open('/me'),before=await origin(p);
    await p.getByRole('button',{name:/獨立錢包.*可離線使用/}).click();
    await p.locator('.le-offline').waitFor();
    assert.ok(await p.locator('.le-standalone .le-draft-title').evaluate(row=>
      row.querySelector('small').offsetTop>=row.querySelector('strong').offsetTop+row.querySelector('strong').offsetHeight
    ),'獨立錢包的英文副標另起一行');
    // 以另一個指向同一支程式的網址要求升版，無須修改網站或載入外部程式。
    await p.evaluate(async()=>{await navigator.serviceWorker.register('/chizu/sw.js?test-upgrade=1',{scope:'/chizu/'});});
    const install=p.locator('.le-offline').getByRole('button',{name:'套用更新'});
    await install.waitFor();
    assert.deepEqual(await overflow(p),[]);
    await install.click();
    await p.locator('.cz-ask').getByRole('button',{name:'取消'}).click();
    await install.waitFor();
    assert.equal(await origin(p),before);
    assert.equal(await p.evaluate(()=>navigator.serviceWorker.controller.scriptURL.includes('test-upgrade')),false);
    await install.click();
    await p.locator('.cz-ask').getByRole('button',{name:'套用更新'}).click();
    await p.waitForFunction(prev=>performance.timeOrigin!==prev&&navigator.serviceWorker.controller?.scriptURL.includes('test-upgrade'),before);
    await p.locator('.le-profile').waitFor();
    await draft.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.includes('test-upgrade'));
    assert.equal(await origin(draft),kept);
    assert.equal(await line.inputValue(),'午餐 49');
    await line.press('Enter');
    await draft.waitForFunction(async()=>(await import('/chizu/modules/ledger/data.mjs')).pick({}).length===1);
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
});
console.log('✓ 新版本可暫緩或確認，另一分頁保留草稿並且仍可記帳');
