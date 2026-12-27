// 匯入中心不等銀行對帳。檔案只在目前頁面暫留，選取、預覽和入帳分開。
import assert from 'node:assert/strict';
import {withBrowser,SIZES,overflow} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const options={...SIZES.small,locale:'zh-TW',timezoneId:'Asia/Taipei',serviceWorkers:'block'};
  if(browser.browserType().name()==='firefox')delete options.isMobile;
  const ctx=await browser.newContext(options);
  const p=await ctx.newPage(),errors=[],requests=[],writes=[];
  p.setDefaultTimeout(35000);
  const step=hash=>p.evaluate(h=>{location.hash=h;},'#/ledger'+hash);
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  const zone=p.locator('.le-file-target'),pick=p.locator('.le-wallet-pickup');
  const setting=(name,v)=>p.evaluate(async([key,value])=>{
    (await import('/chizu/core/settings.mjs')).settings.set(key,value);
  },[name,v]);
  const empty=async()=>{
    const counts=await p.evaluate(async()=>{
      const {store}=await import('/chizu/core/store.mjs');
      const {blobs}=await import('/chizu/core/blobs.mjs');
      return [store.all('expense').length,store.all('moneydraft').length,(await blobs.all()).length];
    });
    assert.deepEqual(counts,[0,0,0]);
  };
  const transfer=async(type,n=1,atPage=false)=>{
    await zone.evaluate((el,[type,n,atPage])=>{
      const bag=new DataTransfer();
      for(let i=0;i<n;i++)bag.items.add(new File(['test'],'截圖'+i+'.png',{type:'image/png'}));
      const event=new Event(type,{cancelable:true,bubbles:true});
      Object.defineProperty(event,type==='paste'?'clipboardData':'dataTransfer',{value:bag});
      (atPage?document.body:el).dispatchEvent(event);
    },[type,n,atPage]);
  };
  const choose=async(files,entry=zone)=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),entry.click()]);
    assert.ok(chooser.isMultiple());
    await chooser.setFiles(files);
  };
  p.on('pageerror',e=>errors.push(e.message));
  ctx.on('request',r=>{
    const u=new URL(r.url());
    if(!/^https?:$/.test(u.protocol))return;
    if(r.method()!=='GET'||u.origin!==new URL(url).origin)writes.push(u.pathname);
    requests.push(u.pathname);
  });
  // 強制核對失敗及大圖庫失敗，仍能從匯入中心預覽收據。
  const broken=/\/(?:icons\/sprite\.svg|modules\/ledger\/(?:accounts|period-check|bank-match|card-editor)\.mjs)(?:\?.*)?$/;
  await p.route(broken,r=>r.fulfill({status:503,body:''}));
  await p.goto(url+'/chizu/money.html#/ledger/import');
  await zone.waitFor();
  assert.ok(!requests.some(s=>broken.test(s)||/\/ledger\/(?:io|incoming|scan-photo)\.mjs$/.test(s)));
  const icons=await p.locator('.le-import use').evaluateAll(els=>els.map(x=>x.getBBox().width));
  assert.ok(icons.length>=16&&icons.every(n=>n>0));
  assert.deepEqual(await overflow(p),[]);
  await setting('ai.localOnly',true);
  await p.getByText('雲端帳單',{exact:true}).waitFor({state:'detached'});
  await p.getByText('選取郵件檔',{exact:true}).waitFor();

  const csv={name:'日常-1111222233334444.csv',mimeType:'text/csv',buffer:Buffer.from('名稱,日期,金額\n計程車,2026-12-25,-140')};
  const mail={name:'收據.eml',mimeType:'message/rfc822',buffer:Buffer.from('Subject: receipt')};
  await choose([csv,mail]);
  await pick.waitFor();
  assert.equal(await pick.locator('.le-pick-row').count(),2);
  assert.doesNotMatch(await pick.innerText(),/1111222233334444/);
  assert.deepEqual(await overflow(p),[]);
  assert.equal(await p.evaluate(()=>location.hash),'#/ledger/import');
  await empty();
  await button('移除第 2 個檔案').click();
  await p.getByText(/收據\.eml/).waitFor({state:'detached'});
  await p.getByRole('button',{name:/預覽交易明細/}).click();
  const sheet=p.getByRole('dialog').first();
  await sheet.waitFor();
  assert.match(await sheet.innerText(),/計程車/);
  assert.doesNotMatch(await sheet.innerText(),/1111222233334444/);
  await transfer('paste',1,true);
  assert.equal(await pick.count(),0);
  await empty();
  await p.keyboard.press('Escape');
  await sheet.waitFor({state:'detached'});
  await pick.waitFor({state:'detached'});

  await choose([{name:'空白.csv',mimeType:'text/csv',buffer:Buffer.from('名稱,日期,金額')}]);
  await p.getByRole('button',{name:/預覽交易明細/}).click();
  await p.getByText('沒有可讀的交易列。',{exact:true}).first().waitFor();
  assert.equal(await pick.count(),1);
  await button('清空選取').click();
  await pick.waitFor({state:'detached'});
  const limit=p.getByText('最多 6 個檔案，合計 25 MB。請分批匯入。',{exact:true}).first();
  await zone.evaluate(el=>{
    const bag=new DataTransfer();
    const chunk=new Uint8Array(1024*1024);
    bag.items.add(new File(Array(24).fill(chunk),'明細.csv'));
    bag.items.add(new File([chunk,'1'],'補充.csv'));
    const event=new Event('drop',{cancelable:true,bubbles:true});
    Object.defineProperty(event,'dataTransfer',{value:bag});
    el.dispatchEvent(event);
  });
  await limit.waitFor();
  assert.equal(await pick.count(),0);
  await limit.waitFor({state:'detached'});
  await transfer('drop',7);
  await limit.waitFor();
  assert.equal(await pick.count(),0);
  await transfer('drop',2);
  await button('一起預覽全部照片').waitFor();
  await transfer('paste',1);
  assert.equal(await pick.locator('.le-pick-row').count(),2);
  await button('清空選取').click();
  await pick.waitFor({state:'detached'});
  await transfer('paste',1,true);
  await pick.waitFor();
  assert.match(await pick.innerText(),/截圖0\.png/);
  await setting('ledger.veil',true);
  await pick.waitFor({state:'detached'});
  await transfer('drop');
  await setting('ledger.veil',false);
  assert.equal(await pick.count(),0);
  await transfer('drop');
  await pick.waitFor();
  await step('');
  await p.locator('.le-wallet').waitFor();
  assert.equal(await pick.count(),0);
  const home=button('匯入帳單');
  await choose([csv],home);
  await sheet.waitFor();
  assert.match(await sheet.innerText(),/計程車/);
  assert.equal(await pick.count(),0);
  await p.keyboard.press('Escape');
  await sheet.waitFor({state:'detached'});
  await choose([{name:'共同.json',mimeType:'application/json',buffer:Buffer.from('{"app":"chizu-ledger"}')}],home);
  await p.getByRole('button',{name:/預覽共同帳本/}).waitFor();
  await button('清空選取').click();
  await pick.waitFor({state:'detached'});
  await choose([csv,mail],home);
  await pick.waitFor();
  assert.equal(await pick.locator('.le-pick-row').count(),2);
  assert.equal(await p.evaluate(()=>location.hash),'#/ledger');
  await empty();
  await step('/import');
  await zone.waitFor();
  assert.equal(await pick.count(),0);
  await transfer('drop');
  await pick.waitFor();
  await p.evaluate(async()=>{
    const K=await import('/chizu/modules/ledger/lock.mjs');
    await K.setPin('713649');K.close();
  });
  await pick.waitFor({state:'detached'});
  await p.evaluate(async()=>{
    const K=await import('/chizu/modules/ledger/lock.mjs');
    if(!await K.tryPin('713649'))throw Error('無法再次開啟錢包');
  });
  await zone.waitFor();
  assert.equal(await pick.count(),0);
  // 等待檔案內容時使用者清空選取，讀完也不得彈出舊預覽。
  assert.equal(await p.evaluate(async()=>{
    const {importCSV}=await import('/chizu/modules/ledger/io.mjs');
    let active=true;
    const file=new File(['名稱,日期,金額\n計程車,2026-12-25,-140'],'另一份.csv',{type:'text/csv'});
    const read=file.arrayBuffer.bind(file);
    file.arrayBuffer=async()=>{const data=await read();active=false;return data;};
    return importCSV(file,{beforePreview:()=>active});
  }),false);
  assert.equal(await sheet.count(),0);
  await p.clock.install();
  await transfer('drop',2);
  await pick.waitFor();
  await p.clock.fastForward(121000);
  await pick.waitFor({state:'detached'});
  await empty();
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
  await ctx.close();
});
