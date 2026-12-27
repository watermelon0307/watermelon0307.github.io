import assert from 'node:assert/strict';
import {withBrowser,SIZES,overflow} from './browser.mjs';

// 全新瀏覽器，停用內建 TextDetector，確實執行隨附的繁中與英文引擎。
await withBrowser(async({browser,url,goOffline})=>{
  const options={...SIZES.small,locale:'zh-TW',timezoneId:'Asia/Taipei'};
  const chromium=browser.browserType().name()==='chromium';
  if(browser.browserType().name()==='firefox')delete options.isMobile;
  const ctx=await browser.newContext(options);
  await ctx.addInitScript(()=>Object.defineProperty(window,'TextDetector',{configurable:true,value:undefined}));
  const p=await ctx.newPage(),errors=[],unexpected=[],packs=[];
  p.setDefaultTimeout(120000);
  p.on('pageerror',e=>errors.push(e.message));
  ctx.on('request',r=>{
    const u=new URL(r.url());
    if(!/^https?:$/.test(u.protocol))return;
    if(u.origin!==new URL(url).origin||r.method()!=='GET')unexpected.push(u.pathname);
    if(u.pathname==='/deploy/chizu/print/reader.bin')packs.push(u.pathname);
  });
  const open=async()=>{
    await p.goto(url+'/chizu/money.html?sw#/ledger/import');
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    await p.locator('.le-bottom').waitFor();
    await p.locator('.le-file-target').waitFor();
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  };
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  const download=p.getByRole('button',{name:/^下載裝置讀字/}).first();
  const launch=()=>p.evaluate(async()=>{(await import('/chizu/modules/ledger/launch.mjs')).walletEntry();});
  const stored=()=>p.evaluate(async()=>{
    const names=(await caches.keys()).filter(n=>n.startsWith('chizu-print-'));
    return (await Promise.all(names.map(async key=>
      (await (await caches.open(key)).keys()).map(r=>new URL(r.url).pathname)))).flat().sort();
  });
  const count=()=>p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('expense').length);

  await open();
  await launch();
  await download.waitFor();
  assert.deepEqual(packs,[]);
  assert.deepEqual(await stored(),[]);
  assert.deepEqual(await overflow(p),[]);
  await download.click();
  await button('移除讀字檔案').waitFor();
  const paths=await stored();
  assert.equal(paths.length,6);
  assert.ok(paths.every(path=>path.startsWith('/chizu/vendor/tesseract/')));
  assert.equal(await p.evaluate(()=>typeof globalThis.Tesseract),'undefined');
  if(chromium)assert.equal(packs.length,1);

  await goOffline(ctx);
  await p.goto('about:blank');
  await open();
  await p.evaluate(async()=>{
    const {openScan}=await import('/chizu/modules/ledger/capture.mjs');
    const c=document.createElement('canvas');c.width=970;c.height=700;
    const g=c.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,970,700);
    // 測試機可能沒有中文字型。固定收據字型，也驗證離線可取到本站字檔。
    const link=document.createElement('link');
    link.rel='stylesheet';link.href='/chizu/fonts/noto.css';
    await new Promise((ok,fail)=>{link.onload=ok;link.onerror=fail;document.head.append(link);});
    await document.fonts.load('bold 51px "Noto Sans TC"','星河文具店筆記本明信片總計');
    g.fillStyle='#000';g.font='bold 51px "Noto Sans TC", sans-serif';
    ['星河文具店','2026-12-26 14:20','筆記本             120','明信片              30','總計 NT$150']
      .forEach((s,i)=>g.fillText(s,95,110+i*109));
    const image=await new Promise(ok=>c.toBlob(ok,'image/png'));
    openScan('photo',[new File([image],'測試收據.png',{type:'image/png'})]);
  });
  await button('裝置讀字').waitFor();
  assert.equal(await count(),0);
  await button('裝置讀字').click();
  const form=p.locator('.le-bat');
  await form.waitFor();
  assert.equal(await form.locator('.le-bat-n input').first().inputValue(),'150');
  assert.equal(await count(),0);
  await p.keyboard.press('Escape');
  await form.waitFor({state:'detached'});
  await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    L.save({title:'鉛筆',category:'study',amount:45});
    await(await import('/chizu/core/store.mjs')).flush();
  });
  await launch();
  await button('移除讀字檔案').click();
  await download.waitFor();
  assert.deepEqual(await stored(),[]);
  await p.goto('about:blank');
  await open();
  await launch();
  await download.waitFor();
  assert.equal(await count(),1);
  assert.deepEqual(await stored(),[]);
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
  await ctx.close();
});
