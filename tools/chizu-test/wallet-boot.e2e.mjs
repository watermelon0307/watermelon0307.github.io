// 離線重開帳戶時，如果其他模組的背景匯入中斷，仍能記帳，並能查到是哪個模組沒有啟動。
import assert from 'node:assert/strict';
import {withBrowser,SIZES,waitForModuleState} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const phone={...SIZES.phone};
  if(browser.browserType().name()==='firefox')delete phone.isMobile;
  const ctx=await browser.newContext({...phone,locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block'});
  const p=await ctx.newPage(),errors=[],requested=new Set();
  p.setDefaultTimeout(60000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    window.bootFailures=[];
    window.addEventListener('unhandledrejection',e=>{window.unhandled=String(e.reason);});
    const error=console.error;
    console.error=function(message,id,...rest){
      if(message==='模組開機出錯')window.bootFailures.push(id);
      error.call(this,message,id,...rest);
    };
  });
  const parts=['inbox/data','spaces/data','habits/links','pets/cal','dev/api','dev/hooks'];
  const ids=[...new Set(parts.map(s=>s.split('/')[0]))].sort();
  const pattern=new RegExp('/chizu/modules/('+parts.join('|')+')\\.mjs$');
  let release;
  const waiting=new Promise(resolve=>{release=resolve;});
  await p.route(pattern,async r=>{
    requested.add(new URL(r.request().url()).pathname);
    await waiting;
    await r.fulfill({status:503,contentType:'text/plain',body:'Service unavailable'});
  });
  try{
    await p.goto(url+'/chizu/money.html#/ledger',{waitUntil:'domcontentloaded'});
    await p.locator('.le-wallet').waitFor();
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    const draft=p.getByLabel('記一筆，用一句話',{exact:true});
    await draft.fill('午餐 120 元');
    release();
    await p.waitForFunction(n=>window.unhandled||window.bootFailures.length>=n,ids.length);
    assert.equal(await p.evaluate(()=>window.unhandled),undefined);
    assert.deepEqual([...requested].sort(),parts.map(s=>'/chizu/modules/'+s+'.mjs').sort());
    assert.deepEqual((await p.evaluate(()=>window.bootFailures)).sort(),ids);
    assert.equal(await draft.inputValue(),'午餐 120 元');
    await p.locator('.le-bottom').getByRole('button',{name:'帳單',exact:true}).click();
    await p.waitForURL('**#/ledger/list');
    assert.deepEqual(errors,[]);
    await p.unroute(pattern);
    await p.reload();
    await p.waitForFunction(()=>document.documentElement.hasAttribute('data-ready')&&!!window.chizu);
    assert.deepEqual(await p.evaluate(()=>window.bootFailures),[]);
    assert.deepEqual(errors,[]);
    console.log('✓ 其他模組延遲或失敗時小金庫仍能使用，重新載入後恢復啟動');
    // 從其他入口提早切進錢包。先拿到需要的檔案，帳本內容仍等模組完成註冊。
    const ledgerModule='**/modules/ledger/module.mjs';
    let allow,finish;
    const gate=new Promise(resolve=>{allow=resolve;});
    const gallery=new Promise(resolve=>{finish=resolve;});
    await p.route('**/modules/gallery/module.mjs',async r=>{await gallery;await r.continue();});
    await p.route(ledgerModule,async r=>{await gate;await r.continue();});
    try{
      const first=p.waitForRequest(ledgerModule);
      await p.goto(url+'/chizu/#/today',{waitUntil:'domcontentloaded'});
      await first;
      const hints=p.locator('head link[href$="/ledger/style.css"],head link[href$="/ledger/view.mjs"]');
      assert.equal(await hints.count(),0);
      const preparing=Promise.all(['style.css','view.mjs'].map(file=>p.waitForRequest('**/modules/ledger/'+file)));
      await p.evaluate(()=>{location.hash='#/ledger/books';});
      await preparing;
      assert.equal(await hints.count(),2);
      assert.equal(await p.locator('.le').count(),0);
      allow();
      const title=p.locator('.le .cz-ph-t h1');
      await title.waitFor();
      assert.equal(await title.innerText(),'我的帳本');
      // 圖鑑還在載入，現在新增的第一筆也應該出現在操作紀錄。
      assert.equal(await p.locator('html[data-ready]').count(),0);
      await p.evaluate(()=>{location.hash='#/ledger';});
      const line=p.getByLabel('記一筆，用一句話',{exact:true});
      await line.fill('晚餐 240');
      await line.press('Enter');
      await waitForModuleState(p,'/chizu/modules/ledger/data.mjs',({mod})=>mod.pick().some(e=>e.title==='晚餐' && e.amount===240));
      const id=await p.evaluate(async()=>{
        const {store,flush}=await import('/chizu/core/store.mjs');
        await flush();
        return store.all('expense')[0].id;
      });
      const actions=()=>p.evaluate(async id=>{
        const A=await import('/chizu/modules/ledger/audit-data.mjs');
        await A.refreshHistory();
        return A.history.peek().filter(e=>e.target===id);
      },id);
      assert.deepEqual((await actions()).map(e=>e.action),['create']);
      assert.equal(await p.locator('html[data-ready]').count(),0);
      finish();
      await p.locator('html[data-ready]').waitFor({state:'attached'});
      await p.evaluate(async id=>{
        const {store,flush}=await import('/chizu/core/store.mjs');
        store.update(id,{category:'study',note:'這是私人文字'});
        await flush();
      },id);
      const history=await actions();
      assert.deepEqual(history.map(e=>e.action),['edit','create']);
      assert.doesNotMatch(JSON.stringify(history),/晚餐|這是私人文字/);
      await p.reload({waitUntil:'domcontentloaded'});
      await p.locator('html[data-ready]').waitFor({state:'attached'});
      assert.deepEqual(await actions(),history);
    }finally{allow();finish();}
    assert.deepEqual(errors,[]);
    console.log('✓ 從芝芝切進錢包時提早載入，第一筆操作也會留下紀錄');
  }finally{
    release();
    await ctx.close();
  }
});
