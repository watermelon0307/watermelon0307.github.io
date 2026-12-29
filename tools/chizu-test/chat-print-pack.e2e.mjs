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
    await p.goto(url+'/chizu/?sw#/chat');
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    await p.locator('.ch-in textarea').waitFor();
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  };
  const dialog=p.locator('.is-photo-text');
  const action=name=>dialog.getByRole('button',{name,exact:true}).first();
  const field=dialog.locator('textarea');
  const picture=async()=>{
    await p.evaluate(async()=>{
      const {session}=await import('/chizu/modules/chat/session.mjs');
      const {changeDraft}=await import('/chizu/modules/chat/drafts.mjs');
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
      changeDraft(session(),{imgs:[{id:'blob_test',blob:image}]});
    });
    await p.locator('.ch-att').getByRole('button',{name:'圖片取字'}).click();
    await field.waitFor();
  };
  await open();
  await picture();
  const install=dialog.getByRole('button',{name:/^下載裝置讀字/});
  await install.waitFor();
  assert.deepEqual(packs,[]);
  await install.click();
  await action('辨識這張').waitFor();
  if(chromium)assert.equal(packs.length,1);
  assert.equal(await p.evaluate(()=>typeof globalThis.Tesseract),'undefined');
  console.log('✓ 手動選擇後才下載讀字檔案，未傳送圖片');
  await goOffline(ctx);
  await p.goto('about:blank');
  await open();
  await picture();
  await action('辨識這張').click();
  await p.waitForFunction(()=>document.querySelector('.is-photo-text textarea')?.value.includes('150'));
  const result=await field.inputValue();
  assert.match(result,/筆\s*記\s*本/);
  assert.match(result,/120/);
  assert.match(result,/150/);
  await action('核對這張收據').click();
  const form=p.locator('.le-bat');
  await form.waitFor();
  assert.equal(await form.locator('.le-bat-n input').first().inputValue(),'150');
  if(result.includes('NTS'))assert.match(await form.innerText(),/裝置讀到 NTS，已暫填新臺幣/);
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.count('expense')),0);
  await p.keyboard.press('Escape');
  await form.waitFor({state:'detached'});
  assert.equal(await field.inputValue(),result);
  console.log('✓ 斷網下能逐張預覽收據，誤讀的幣別會標明，關閉預覽保留原文');
  await action('用文字取代圖片').click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await p.locator('.ch-in textarea').inputValue(),result.trim());
  const count=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const {blobs}=await import('/chizu/core/blobs.mjs');
    return [store.count('chat'),store.count('expense'),(await blobs.keys()).length];
  });
  assert.deepEqual(count,[0,0,0]);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(unexpected,[]);
  assert.deepEqual(errors,[]);
  console.log('✓ 斷網重開，以裝置讀字取出繁中與金額，確認後只把文字加入草稿');
  await ctx.close();
});
