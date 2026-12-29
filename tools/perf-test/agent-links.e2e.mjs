// Direct panel links on the active stack, a just closed window and a parked
// window must resolve the requested role again. Use a disposable local store.
import assert from 'node:assert/strict';
import { withAngel } from '../check/angel-fixture.mjs';

await withAngel(async page => {
  page.setDefaultTimeout(14000);
  const first='雲朵', second='小雨';
  const center=page.frameLocator('.wos-win.top[data-page="Agent"] iframe');
  const settled=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  const link=(name,panel)=>page.evaluate(({name,panel})=>
    WarmthOS.nav('Agent.html#actor='+encodeURIComponent(name)+'&panel='+panel),{name,panel});
  const check=async (name,title)=>{
    await center.locator('main').getByText(title,{exact:true}).first().waitFor();
    await settled();
    assert.equal(await center.locator('#actor').inputValue(),name);
    assert.equal(await center.locator('main').evaluate(m=>m.ownerDocument.defaultView.location.hash),'');
    assert.equal(await page.locator('.wos-win[data-page="Agent"]').count(),1);
  };
  await page.evaluate(([a,b])=>{angelAdd(a);angelAdd(b)},[first,second]);
  await link(first,'log');
  await check(first,'Link 操作紀錄');
  const frame=await page.locator('.wos-win.top[data-page="Agent"] iframe').elementHandle();
  const same=()=>page.evaluate(f=>f===document.querySelector('.wos-win.top iframe'),frame);
  await link(second,'bell');
  await check(second,'主動通知');
  assert(await same(),'another settings link reused the active agent page');

  // A stale read can finish after a fresh link. Simulate a transport which
  // delivers its old body even if the previous navigation was cancelled.
  await page.evaluate(()=>{
    const prior=window.fetch;
    window.delays=[];
    window.fetch=async(input,init)=>{
      if(String(input)!=='/api/characters?view=agent'||delays.length) return prior(input,init);
      const entry={signal:init?.signal};
      const gate=new Promise(resolve=>entry.finish=resolve);
      delays.push(entry);
      const response=await prior(input,{...init,signal:undefined});
      await gate;
      entry.delivered=true;
      return response;
    };
  });
  await link(first,'log');
  await page.waitForFunction(()=>delays.length===1);
  assert.equal(await center.locator('#actor').inputValue(),'');
  await link(second,'clock');
  await center.locator('#countdown').waitFor();
  assert.equal(await page.evaluate(()=>{delays[0].finish();return delays[0].signal?.aborted}),true);
  await page.waitForFunction(()=>delays[0].delivered);
  await center.locator('#countdown').waitFor();
  assert.equal(await center.locator('#actor').inputValue(),second);
  // A repeated link after the reader picked another panel must also work.
  await center.locator('nav [data-tab=home]').click();
  await center.locator('#command').waitFor();
  await link(second,'clock');
  await center.locator('#countdown').waitFor();
  await center.locator('#back').click();
  await page.waitForFunction(()=>WarmthOS.current==='Home');
  await link(first,'bell');
  await check(first,'主動通知');
  assert(await same(),'rapid reopen reused its window');
  await center.locator('#back').click();
  await page.locator('.wos-win.warm[data-page=Agent]').waitFor({state:'attached'});
  await link(second,'log');
  await check(second,'Link 操作紀錄');
  assert(await same(),'parked panel restored in place');
  // A temporary read failure on a cached panel can be retried without
  // falling back to the first role or the overview.
  await page.evaluate(()=>{
    const prior=window.fetch;
    window.fetch=(input,init)=>{
      if(String(input)!=='/api/characters?view=agent') return prior(input,init);
      window.fetch=prior;
      return Promise.resolve(new Response('',{status:503}));
    };
  });
  await link(first,'screen');
  const retry=center.locator('main [data-act=reload]');
  await retry.waitFor();
  assert.equal(await center.locator('#actor').inputValue(),'');
  await retry.click();
  await check(first,'螢幕助手');
  await link('不存在','bell');
  await center.locator('main').getByText('目前角色無法使用，請返回聊天確認。').waitFor();
  assert.equal(await center.locator('#actor').inputValue(),'');
  assert.equal(await center.locator('main').getByText('Link 操作紀錄',{exact:true}).count(),0);
  await link(first,'tasks');
  await check(first,'本次任務');
  assert.equal(await page.evaluate(()=>sim.calls),0);
  assert.equal(await page.evaluate(()=>window.YWScreen?.status.mode || 'idle'),'idle');
  assert.equal(await page.locator('.yw-scr-sheet:visible').count(),0);
  console.log('Agent links: active, reversed, parked, repeated, out-of-order, unavailable role and recovery');
},{width:390,height:844});
