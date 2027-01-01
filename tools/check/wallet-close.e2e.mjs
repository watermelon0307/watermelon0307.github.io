// Reproduce a slow local flush without touching external accounts.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  await page.evaluate(()=>{
    angelAdd('ticket');
    YWVecMemApp.db.setSetting('pay:forTa:ticket',{on:true,period:'day',limit:300});
    const local=window.fetch;
    window.updates=0;
    window.fetch=async function(input,init){
      if(new URL(input.url||input,location.href).pathname==='/api/pay/ask/card/ticket'&&init?.method==='PUT'){
        ++updates;
        if(window.failWrite){
          await new Promise(done=>window.endSave=()=>{window.endSave=null;done()});
          throw Error('test error');
        }
        const res=await local.call(this,input,init);
        await new Promise(done=>window.endSave=()=>{window.endSave=null;done()});
        return res;
      }
      return local.call(this,input,init);
    };
    WarmthOS.nav('Pay.html');
  });
  page.setDefaultTimeout(12500);
  const f=page.frameLocator('.wos-win.top.ready iframe[src*="Pay.html"]').last();
  const sheet=f.locator('.pa-sheet'), button=f.locator('.pa-gift[data-id="ticket"]');
  const toggle=sheet.locator('[data-k=on]');
  await f.locator('.py-tabs [data-t=cards]').click();
  await button.click();
  async function attempt(failure) {
    await page.evaluate(arg=>window.failWrite=arg,failure);
    await toggle.click();
    await page.waitForFunction(()=>!!window.endSave);
    await sheet.focus();
    await page.keyboard.press('Escape');
    assert.equal(await sheet.count(),1);
    await page.evaluate(()=>window.endSave());
  }
  await attempt(true);
  await sheet.locator('.pa-err').waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('pay:forTa:ticket').on),true);
  console.log('寫入失敗時保留面板與錯誤');
  await attempt(false);
  await sheet.waitFor({state:'detached'});
  await f.locator('.pa-gift[aria-label*="已收回"]').waitFor();
  assert.deepEqual(await page.evaluate(()=>[updates,YWVecMemApp.db.getSetting('pay:forTa:ticket').on,sim.calls]),[2,false,0]);
  console.log('✓ 單次按 Escape 等候角色副卡設定存好，無重送或誤關閉');
},{width:390,height:800});
