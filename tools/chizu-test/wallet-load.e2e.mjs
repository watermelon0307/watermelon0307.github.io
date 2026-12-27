// 獨立首頁先於其他工具可用。故意扣住請求，避免把計時器或電腦速度當成測試條件。
import assert from 'node:assert/strict';
import {withBrowser,SIZES} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const ctx=await browser.newContext({...SIZES.phone,timezoneId:'Asia/Taipei',locale:'zh-TW',serviceWorkers:'block'});
  const p=await ctx.newPage(),errors=[],paths=new Set();
  p.setDefaultTimeout(60000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>paths.add(new URL(r.url()).pathname));
  const hold=async pattern=>{
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    await p.route(pattern,async r=>{await gate;await r.continue();});
    return release;
  };
  const gallery='**/modules/gallery/module.mjs',bank='**/modules/ledger/bank.mjs';
  const resume=await hold(gallery),resumeBank=await hold(bank);
  try{
    const later=p.waitForRequest(gallery);
    const home=url+'/chizu/money.html#/ledger';
    await p.goto(home,{waitUntil:'commit'});
    await later;
    await p.locator('.le-wallet .le-balance').waitFor();
    assert.equal(await p.locator('html[data-ready]').count(),0);
    // 不等圖鑑模組，第一筆也要寫入操作紀錄。
    const created=await p.evaluate(async()=>{
      const [L,A,S]=await Promise.all(['modules/ledger/data','modules/ledger/audit-data','core/store'].map(s=>import('/chizu/'+s+'.mjs')));
      const acc=L.saveAcc(null,{title:'第一筆',type:'cash',now:125});
      await S.flush();await A.pendingHistory();
      return A.history.peek().filter(x=>x.target===acc.id&&x.action==='create').length;
    });
    assert.equal(created,1);
    resume();
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    for(const file of ['ledger/bank','ledger/bank-room','ledger/report-gallery','ledger/widget-gallery','genesis/ideas']){
      assert.ok(!paths.has('/chizu/modules/'+file+'.mjs'),file);
    }
    const toPage=t=>p.evaluate(t=>{location.hash='#/ledger'+t;},t);
    const loading=p.waitForRequest(bank);
    await toPage('/bank');await loading;
    await p.locator('.le-loading').waitFor();
    const add=p.getByRole('button',{name:'新增銀行卡',exact:true}).first();
    await add.click();
    await toPage('');
    await p.locator('.le-wallet').waitFor();
    // 舊操作回來時，網址可能已經相同，仍不能在新一輪導覽開表單。
    await toPage('/bank');
    await p.locator('.le-loading').waitFor();
    resumeBank();
    await p.locator('.le-loading').waitFor({state:'detached'});
    const name=p.getByLabel('銀行名稱',{exact:true}).last();
    assert.equal(await name.count(),0);
    await add.click();await name.waitFor();
    assert.deepEqual(errors,[]);
  }finally{
    resume();resumeBank();await ctx.close();
  }
});
console.log('✓ 其他模組載入中仍可使用小金庫，延遲的卡包表單不會跟到新頁面');
