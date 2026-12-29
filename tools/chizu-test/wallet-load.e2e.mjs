// 獨立首頁先於其他工具可用。故意扣住請求，避免把計時器或電腦速度當成測試條件。
import assert from 'node:assert/strict';
import {withBrowser,SIZES,waitForModuleState} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const phone={...SIZES.phone};
  if(browser.browserType().name()==='firefox')delete phone.isMobile;
  const ctx=await browser.newContext({...phone,timezoneId:'Asia/Taipei',locale:'zh-TW',serviceWorkers:'block'});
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
  const gallery='**/modules/gallery/module.mjs',bank='**/modules/ledger/bank.mjs',read='**/modules/ledger/read.mjs';
  const resume=await hold(gallery),resumeBank=await hold(bank),resumeReader=await hold(read);
  const unavailable=r=>r.fulfill({status:503,contentType:'text/plain',body:'Service Unavailable'});
  const sprite='**/icons/sprite.svg*';
  await p.route(sprite,unavailable);
  const checkIcons=async(scope='.le',min=20)=>{
    const result=await p.locator(scope+' svg use').evaluateAll(els=>{
      const shown=els.filter(el=>el.closest('svg').getBoundingClientRect().width);
      return {count:shown.length,blank:shown.filter(el=>!el.getBBox().width).map(el=>el.getAttribute('href'))};
    });
    assert.ok(result.count>=min);
    assert.deepEqual(result.blank,[]);
  };
  await p.route('**/calc/styles.mjs',unavailable);
  await p.route('**/charts/line.mjs',unavailable);
  try{
    const home=url+'/chizu/money.html#/ledger';
    const script='**/shell/main.mjs';
    await p.route(script,r=>r.request().resourceType()==='fetch'?unavailable(r):r.abort('failed'));
    await p.goto(home,{waitUntil:'domcontentloaded'});
    const retry=p.locator('.le-start').getByRole('button',{name:'重新載入'});
    await retry.waitFor();
    assert.equal(await p.locator('.le-balance').count(),0);
    // 第一次重試遇到 503。不能依賴整頁重新整理，WebKit 可能會記住失敗的預載。
    const failed=p.waitForResponse(r=>r.url().endsWith('/shell/main.mjs')&&r.status()===503);
    await retry.click();
    await failed;
    await retry.waitFor();
    assert.equal(await retry.isEnabled(),true);
    assert.equal(p.url(),home);
    await p.unroute(script);
    const later=p.waitForRequest(gallery);
    await retry.click();
    await later;
    await p.locator('.le-wallet .le-balance').waitFor();
    assert.equal(p.url(),home);
    assert.equal(await p.locator('.le-start').count(),0);
    assert.equal(await p.locator('html[data-ready]').count(),0);
    // 首頁的快捷、金額開關、記帳按鈕與底部導覽都不必等待完整圖庫。
    await checkIcons();
    await p.getByRole('button',{name:'遮住金額',exact:true}).first().click();
    await p.getByRole('button',{name:'顯示金額',exact:true}).first().waitFor();
    await checkIcons();
    await p.getByRole('button',{name:'顯示金額',exact:true}).first().click();
    assert.ok(!paths.has('/chizu/icons/sprite.svg'));
    // 系統圖庫無法連線時，三個分頁的預設分類、編輯和數字鍵仍要能辨認。
    await p.getByRole('button',{name:'快速記帳',exact:true}).click();
    const form=p.locator('.le-add');
    await form.locator('.le-pad').waitFor();
    for(const [label,icons] of [['支出',21],['收入',7],['轉帳',1]]){
      await form.locator('header').getByText(label,{exact:true}).click();
      await checkIcons('.le-add',icons);
    }
    assert.ok(!paths.has('/chizu/icons/sprite.svg'));
    await form.getByRole('button',{name:'關閉',exact:true}).click();
    await form.waitFor({state:'detached'});
    await p.unroute(sprite);
    for(const name of ['read','batch','safe','costs','project-book','order-data','possessions','item-life','price-history','card-photo','card-image','paper-design'])assert.ok(!paths.has('/chizu/modules/ledger/'+name+'.mjs'),name);
    // 辨識檔案下載時修改草稿，舊文字不可以寫進帳本，也不應覆蓋新的輸入。
    const typing=p.waitForRequest(read),box=p.getByLabel('記一筆，用一句話',{exact:true});
    await box.fill('午餐 120');
    await typing;await box.press('Enter');
    await p.getByRole('button',{name:'辨識中'}).waitFor();
    await box.fill('晚餐 240');
    resumeReader();
    const expenses=()=>p.evaluate(async()=>{
      await import('/chizu/modules/ledger/read.mjs');
      return (await import('/chizu/modules/ledger/data.mjs')).pick({}).map(x=>[x.title,x.amount]);
    });
    assert.deepEqual(await expenses(),[]);
    assert.equal(await box.inputValue(),'晚餐 240');
    await box.press('Enter');
    await waitForModuleState(p,'/chizu/modules/ledger/data.mjs',({mod})=>mod.pick().some(e=>e.title==='晚餐' && e.amount===240));
    assert.deepEqual(await expenses(),[['晚餐',240]]);
    await p.waitForFunction(()=>document.querySelector('.le-recent .le-ci use')?.getBBox().width>0);
    // 自訂圖示仍使用完整圖庫。
    await p.evaluate(async()=>{
      const L=await import('/chizu/modules/ledger/data.mjs');
      L.setCats('out',L.cats('out').map(c=>c.id==='food'?{...c,icon:'apple'}:c));
    });
    await p.waitForFunction(()=>document.querySelector('.le-recent .le-ci use[href$="#apple"]')?.getBBox().width>0);
    assert.ok(paths.has('/chizu/icons/sprite.svg'));
    // 不等圖鑑模組，第一筆也要寫入操作紀錄。
    const created=await p.evaluate(async()=>{
      const [L,A,S]=await Promise.all(['modules/ledger/data','modules/ledger/audit-data','core/store'].map(s=>import('/chizu/'+s+'.mjs')));
      const acc=L.saveAcc(null,{title:'第一筆',type:'cash',now:125});
      await S.flush();await A.pendingHistory();
      return A.history.peek().filter(x=>x.target===acc.id&&x.action==='create').length;
    });
    assert.equal(created,1);
    // 逐個註冊無關工具。只計算首頁本身的更新，不限制各工具的下載時間或局部更新。
    const redraws=await p.evaluate(async()=>{
      const {options}=await import('/chizu/vendor/preact.mjs');
      const {defineModule}=await import('/chizu/core/registry.mjs');
      const {Wallet}=await import('/chizu/modules/ledger/home.mjs');
      const frame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      await frame();
      const prev=options.diffed;
      let n=0;
      options.diffed=v=>{if(v.type===Wallet)n++;prev?.(v);};
      try{
        for(let i=0;i<6;i++){
          defineModule({id:'test-late-'+i,name:'測試工具 '+i,hidden:true});
          await frame();
        }
        return n;
      }finally{options.diffed=prev;}
    });
    assert.ok(redraws<3,`逐個註冊 6 個無關工具時，小金庫首頁重畫了 ${redraws} 次`);
    resume();
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    for(const file of ['ledger/bank','ledger/bank-room','ledger/report-gallery','ledger/widget-gallery','genesis/ideas']){
      assert.ok(!paths.has('/chizu/modules/'+file+'.mjs'),file);
    }
    const toPage=t=>p.evaluate(t=>{location.hash='#/ledger'+t;},t);
    // 資產清單與卡包不該依賴試算表或圖表，包含從日程或報表間接引入的情況。
    await toPage('/accounts');
    await p.locator('.le-stack').getByText('第一筆',{exact:true}).first().waitFor();
    for(const file of ['calc/styles','calc/delimited','charts/index','charts/line']){
      assert.ok(!paths.has('/chizu/'+file+'.mjs'),file);
    }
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
    // 從餘溫捷徑進來也先用得到錢包，首頁不必等其他模組。
    const second=await hold(gallery),resumeSync=await hold('**/modules/sync/module.mjs');
    try{
      const other=p.waitForRequest(gallery);
      await p.goto(url+'/chizu/#/ledger',{waitUntil:'commit'});
      await other;
      await p.locator('.le-wallet .le-balance').waitFor();
      assert.equal(await p.locator('html[data-ready]').count(),0);
      assert.deepEqual(await expenses(),[['晚餐',240]]);
      // 整頁不再隨每次註冊重畫，晚到的同步入口仍要能單獨出現。
      await toPage('/security');
      const sync=p.locator('.le-security').getByText('同步與完整備份',{exact:true});
      await p.locator('.le-security').waitFor();
      assert.equal(await sync.count(),0);
      resumeSync();
      await sync.waitFor();
      assert.equal(await p.locator('html[data-ready]').count(),0);
    }finally{resumeSync();second();}
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    const id=await p.evaluate(async()=>{
      const L=await import('/chizu/modules/ledger/data.mjs');
      const {today,addDays}=await import('/chizu/core/time.mjs');
      const a=L.accounts().find(a=>a.title==='第一筆');
      L.save({title:'歷史支出',amount:25,account:a.id,date:addDays(today(),-10)});
      return a.id;
    });
    await toPage('/acc/'+id);
    await p.getByText('圖表載入失敗，請連線後重新整理。',{exact:true}).waitFor();
    assert.ok(paths.has('/chizu/charts/line.mjs'));
    assert.equal(await p.locator('.le-acc-h').count(),1);
    await toPage('/accounts');
    assert.match(await p.locator('.le-stack').innerText(),/100/);
    assert.ok(!paths.has('/chizu/calc/styles.mjs'));
    assert.deepEqual(errors,[]);
  }finally{
    resume();resumeBank();resumeReader();await ctx.close();
  }
});
console.log('✓ 小金庫和餘溫捷徑優先載入，延遲的辨識和卡包表單不會覆蓋新操作，圖表中斷不影響帳戶');
