import assert from 'node:assert/strict';
import {withBrowser,SIZES} from './browser.mjs';
import {billPDF} from './pdf-fixture.mjs';

// 額外建一個可註冊離線快取的臨時環境，避免共用測試放寬 serviceWorkers 設定。
await withBrowser(async({browser,url,goOffline})=>{
  const ctx=await browser.newContext({...SIZES.phone,locale:'zh-TW',timezoneId:'Asia/Taipei'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(120000);
  const path=url+'/chizu/?sw#/ledger';
  await p.goto(path);
  await p.waitForSelector('.le-wallet');
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await p.evaluate(async()=>{
    const {blobs}=await import('/chizu/core/blobs.mjs'),{flush}=await import('/chizu/core/store.mjs');
    const L=await import('/chizu/modules/ledger/data.mjs');
    const image=document.createElement('canvas');image.width=48;image.height=32;
    const g=image.getContext('2d');g.fillStyle='#006649';g.fillRect(0,0,48,32);
    const img=await blobs.put(await new Promise(ok=>image.toBlob(ok)),{private:true});
    L.saveAcc(null,{title:'小卡',type:'bank',now:320,look:{img,ratio:1.5,zoom:1.8,x:29,y:70}});
    L.saveAcc(null,{title:'隨身',type:'cash',now:360});
    await flush();
  });
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await goOffline(ctx);
  await p.goto('about:blank');
  await p.goto(path+'/accounts');
  await p.waitForSelector('.le-cheese .le-stack .is-kitten');
  await p.locator('.le-stack .is-img img').evaluate(img=>img.decode());
  assert.ok(await p.evaluate(()=>!!window.YWIdn));
  // PDF.js 在背景程式載入失敗時會悄悄改用主執行緒，僅比對內容無法發現退化。
  const workers=[];
  const trackWorker=w=>workers.push(new URL(w.url()).pathname);
  p.on('worker',trackWorker);
  const first=await p.evaluate(async raw=>{
    const {readBillPDF}=await import('/chizu/modules/ledger/pdf-lines.mjs');
    const f=new File([Uint8Array.from(atob(raw),x=>x.charCodeAt(0))],'離線測試.pdf',{type:'application/pdf'});
    const pages=await readBillPDF(f);
    return {row:pages[0].rows[0],fallback:!!globalThis.pdfjsWorker};
  },billPDF().toString('base64'));
  p.off('worker',trackWorker);
  assert.equal(first.row[1],'車票');
  assert.ok(workers.includes('/chizu/connect/pdf-worker.mjs'),'離線帳單使用芝芝快取的背景程式');
  assert.equal(first.fallback,false,'離線解析未退回主執行緒');
  const ok=await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const a=L.accounts().find(a=>a.title==='小卡');
    L.save({title:'書',category:'study',amount:68,account:a.id});
    const files=await Promise.all(['modules/ledger/chizu-cards.webp','modules/ledger/covers.webp','../vendor/three/three.min.js',
      'modules/ledger/card-model.mjs','modules/ledger/card-glb.mjs','../vendor/pdfjs/cmaps/Adobe-CNS1-UCS2.bcmap',
      '../vendor/pdfjs/pdf.min.mjs','../vendor/pdfjs/pdf.worker.min.mjs','../vendor/fflate/fflate.umd.js'].map(async f=>{
        const r=await fetch(f);return r.ok&&r.headers.has('x-chizu-hash');
      }));
    await (await import('/chizu/core/store.mjs')).flush();
    return files.every(Boolean)&&L.balance(a)===252;
  });
  assert.equal(ok,true);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await p.reload();await p.waitForSelector('.le-stack .is-img img');
  assert.match(await p.locator('.le-stack .is-img .le-cov-n').innerText(),/252/);
  await p.goto(path+'/map');
  await p.locator('.le-local-map .vw-atlas-s').waitFor();
  assert.ok(await p.evaluate(async()=>!!(await(await import('/chizu/views/atlas.mjs')).regionAt(25.05,121.55))));
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  await button('標記書地點').click();
  await button('常用城市').click();
  await p.getByRole('menuitemradio',{name:'台北',exact:true}).click();
  await button('套用位置').click();
  await button('儲存心得').click();
  await p.locator('.le-pin-label').waitFor();
  await p.evaluate(async()=>{await(await import('/chizu/core/store.mjs')).flush();});
  await p.reload();
  await p.locator('.le-pin-label').waitFor();
  assert.match(await p.locator('.le-pin-label').innerText(),/台北/);
  const opened=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const {packBook,cleanBook}=await import('/chizu/modules/ledger/book-exchange.mjs');
    const {makeBookFile,loadBookFile}=await import('/chizu/modules/ledger/book-package.mjs');
    const b=store.create('lbook',{title:'出遊',currency:'TWD',me:'a',members:[{id:'a',name:'林'},{id:'b',name:'張'}]});
    const pass='僅供離線測試用的密碼';
    const f=await makeBookFile(packBook(b.id,'view','b'),'2026-12-27',{format:'sealed',pass,repeat:pass});
    const x=cleanBook(await(await loadBookFile(f)).open(pass));
    return [x.title,x.list.length,x.recipient,x.role];
  });
  assert.deepEqual(opened,['出遊',0,'b','view']);

  // 單一分頁的離線重開已驗證。保留舊分頁，另外開啟一個分頁測試修復。
  // 模擬等待更新期間，瀏覽器回收現行版本的入口及卡片模組。
  // 暫存版只有這兩個檔案相同，不能直接拿整份暫存版來啟動。
  const repair=await p.evaluate(async()=>{
    const key=(await caches.keys()).find(k=>/^chizu-[a-f0-9]{12}$/.test(k));
    const pending='chizu-01234567';
    const current=await caches.open(key),next=await caches.open(pending);
    const rows=[];
    for(const path of ['/chizu/index.html','/chizu/modules/ledger/card-face.mjs']){
      const entry=await current.match(path);
      rows.push([path,entry.headers.get('x-chizu-hash')]);
      await next.put(path,entry);
      if(!await current.delete(path))throw Error('測試未移除入口或卡片程式');
    }
    return {key,pending,rows};
  });
  const fresh=await ctx.newPage();
  fresh.on('pageerror',e=>errors.push(e.message));
  fresh.setDefaultTimeout(45000);
  await fresh.goto(path+'/accounts');
  await fresh.waitForSelector('.le-cheese .le-stack .is-kitten');
  assert.ok(await p.evaluate(async({key,pending,rows})=>{
    await caches.delete(pending);
    const current=await caches.open(key);
    for(const [path,hash] of rows){
      const entry=await current.match(path);
      if(!hash||entry?.headers.get('x-chizu-hash')!==hash)return false;
    }
    return true;
  },repair),'缺檔應修復到現行快取，下一次重開不再依賴暫存版');
  await p.close();
  await fresh.reload();
  await fresh.locator('.le-stack .is-img img').evaluate(img=>img.decode());
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('✓ 離線重開帳戶、取景卡面、身份分區、本機記帳、手帳地圖、共同帳本加密、中文帳單和 3D 依賴可用');
});
