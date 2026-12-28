// 離線重開帳戶時，如果其他模組的背景匯入中斷，仍能記帳，並能查到是哪個模組沒有啟動。
import assert from 'node:assert/strict';
import {withBrowser,SIZES} from './browser.mjs';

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
  }finally{
    release();
    await ctx.close();
  }
});
