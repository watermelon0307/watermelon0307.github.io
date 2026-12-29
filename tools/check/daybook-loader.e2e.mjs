// Hold and fail only the optional calendar asset, leaving the local API intact.
import assert from 'node:assert/strict';
import { withAngel } from './angel-fixture.mjs';

let attempts=0, resume;
const held=new Promise(resolve=>{resume=resolve;});
await withAngel(async page=>{
  await page.waitForFunction(()=>window.WarmthOS?.visible && WarmthOS.homeReady);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  const frame=await (await page.waitForSelector('.wos-win.top.ready[data-page="Settings"] iframe')).contentFrame();
  await frame.waitForFunction(()=>window.WOS?.instance()?.push);
  assert.equal(attempts,0);
  const list=frame.locator('[data-daybook="list"]');
  const retry=list.locator('[data-daybook-state="error"] button');
  const enter=()=>frame.evaluate(()=>WOS.instance().push('todo'));
  const leave=async()=>{
    await frame.evaluate(()=>WOS.handleBack());
    await frame.waitForFunction(()=>!WOS.instance().daybook && !document.querySelector('[data-daybook="list"]'));
  };
  try {
    await enter();
    await retry.waitFor();
    await frame.waitForFunction(()=>WOS.instance().state.todoSt==='ok');
    assert.equal(attempts,1);
    await frame.evaluate(()=>WOS.instance().setState({todoDraft:'讀完第三章'}));
    await frame.waitForFunction(()=>document.querySelector('#stpage input') && WOS.instance().state.todoDraft==='讀完第三章');
    await retry.click();
    await retry.waitFor();
    assert.equal(attempts,2);
    await retry.evaluate(button=>{button.click();button.click();});
    await list.locator('[data-daybook-state="loading"]').waitFor();
    await frame.waitForFunction(()=>document.querySelectorAll('script[src*="daybook.js"]').length===1);
    await leave();
    resume();
    await frame.waitForFunction(()=>window.WarmthDaybook?.mount && !WOS.instance().dbStop);
    assert.equal(attempts,3);
    assert.equal(await frame.evaluate(()=>!!WOS.instance().daybook),false);
    await enter();
    await frame.waitForFunction(()=>WOS.instance().daybook?.el?.isConnected);
    assert.equal(await list.locator('[data-daybook-state]').count(),0);
    assert.equal(await frame.evaluate(()=>WOS.instance().state.todoDraft),'讀完第三章');
    await leave();
    assert.equal(attempts,3);
    console.log('✓ Daybook load error, empty module, single retry, close while loading, draft preserved');
  } finally { resume(); }
},{width:390,height:844},async page=>{
  await page.route('**/daybook.js*',async route=>{
    ++attempts;
    if(attempts===1) return route.abort();
    if(attempts===2) return route.fulfill({status:200,contentType:'text/javascript',body:'/* missing module */'});
    await held;
    return route.continue();
  });
});
