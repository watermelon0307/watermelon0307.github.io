// 靜態相依檔中斷時，換 view 的查詢參數也可能無效。只有使用者確認才允許重建整頁。
import assert from 'node:assert/strict';
import {withBrowser,SIZES,overflow} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const phone={...SIZES.phone};
  if(browser.browserType().name()==='firefox')delete phone.isMobile;
  for(const file of ['home','data','bank']){
    const ctx=await browser.newContext({...phone,locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block'});
    const p=await ctx.newPage(),errors=[];
    p.setDefaultTimeout(60000);
    p.on('pageerror',e=>errors.push(e.message));
    const button=name=>p.getByRole('button',{name,exact:true});
    const target=url+'/chizu/money.html#/ledger'+(file==='bank'?'/bank':'');
    let broken=true,hits=0,documents=0,checks=0;
    p.on('request',r=>{if(r.isNavigationRequest()&&r.frame()===p.mainFrame())documents++;});
    await p.route(u=>u.pathname==='/chizu/modules/ledger/'+file+'.mjs',r=>{
      hits++;
      if(r.request().resourceType()==='fetch')checks++;
      return broken?r.fulfill({status:503,contentType:'text/plain',body:'Unavailable'}):r.continue();
    });
    try{
      await p.goto(target,{waitUntil:'domcontentloaded'});
      const reload=button(file==='bank'?'重新整理':'重新載入整頁');
      if(file!=='bank')await button('再試一次').click();
      await reload.waitFor();
      assert.ok(hits>=1);
      assert.equal(documents,1);
      assert.deepEqual(await overflow(p),[]);
      await reload.click();
      await p.getByText('重新載入整頁？',{exact:true}).waitFor();
      await button('取消').click();
      await p.getByText('重新載入整頁？',{exact:true}).waitFor({state:'detached'});
      assert.equal(documents,1);
      assert.equal(p.url(),target);
      assert.equal(checks,0);
      // 瀏覽器有送出預載錯誤事件時，恢復前仍是 503 就不能把原頁換掉。
      const marked=await p.locator('head link[data-cz-retry][href$="/ledger/'+file+'.mjs"]').count();
      if(file==='home'&&marked){
        await reload.click();
        await button('重新載入').click();
        await p.getByText('檔案仍未載入，請確認連線後再試一次。',{exact:true}).waitFor();
        assert.equal(documents,1);
        assert.equal(checks,1);
      }
      const attempts=hits;
      broken=false;
      await reload.click();
      await button('重新載入').click();
      if(file==='bank')await p.getByText('收好你的第一張卡',{exact:true}).waitFor();
      else await p.getByLabel('記一筆，用一句話',{exact:true}).fill('車票 65');
      assert.equal(p.url(),target);
      assert.equal(documents,2);
      assert.ok(hits>attempts);
      if(marked)assert.equal(checks,file==='home'?2:1);
      assert.deepEqual(errors,[]);
      console.log('✓',file,'中斷後取消、確認、原頁恢復');
    }finally{await ctx.close();}
  }
});
