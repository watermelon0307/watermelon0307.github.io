import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/scan',size:'desktop',reduced:true});
  p.setDefaultTimeout(30000);
  const app=p.locator('.im-wrap').first(),right=p.locator('.sh-second .im-wrap');
  const input=app.getByRole('textbox',{name:'逐頁文字',exact:true});
  const count=n=>p.waitForFunction(n=>document.querySelector('.im-wrap')?.querySelectorAll('.im-thumb').length===n,n);
  await app.waitFor();
  await p.evaluate(async()=>{
    const router=await import('/chizu/core/router.mjs');
    const {me}=await import('/chizu/core/account.mjs');
    const {sessionFor}=await import('/chizu/modules/scan/draft.mjs');
    const c=document.createElement('canvas'); c.width=300;c.height=540;
    const photo=new File([await new Promise(ok=>c.toBlob(ok))],'private.png',{type:'image/png'});
    window.srcTest={router,me,first:router.activeTab.peek(),room:()=>sessionFor('tab/'+router.activeTab.peek(),me.peek().id),
      paste:(target,drop=false)=>{
        const ev=new Event(drop?'drop':'paste',{bubbles:true,cancelable:true});
        Object.defineProperty(ev,drop?'dataTransfer':'clipboardData',{value:{files:[photo]}});
        return !target.dispatchEvent(ev);
      }};
  });
  assert.equal(await p.evaluate(()=>srcTest.paste(document.body)),true);
  await count(1);
  await input.fill('只在第一頁');
  assert.equal(await input.evaluate(el=>srcTest.paste(el)),false);
  await app.getByRole('button',{name:'裁切',exact:true}).click();
  await p.locator('.im-bounds').waitFor();
  assert.equal(await p.evaluate(()=>srcTest.paste(document.body)),false);
  await p.getByRole('button',{name:'取消',exact:true}).last().click();
  await p.locator('.im-bounds').waitFor({state:'detached'});
  await p.evaluate(()=>srcTest.router.openSplit('#/scan'));
  await right.waitFor();
  assert.equal(await right.evaluate(el=>srcTest.paste(el,true)),true);
  await right.locator('.im-thumb').waitFor();
  assert.equal(await p.evaluate(()=>srcTest.paste(document.body)),true);
  await count(2);
  assert.equal(await right.locator('.im-thumb').count(),1);
  await p.evaluate(()=>{
    srcTest.router.closeSplit();
    srcTest.router.go('#/scan',{tab:true});
  });
  await right.waitFor({state:'detached'});
  await app.locator('.im-landing').waitFor();
  await app.evaluate(el=>srcTest.paste(el));
  await count(1);
  await input.fill('只在第二頁');
  await p.evaluate(()=>{
    srcTest.second=srcTest.room();
    srcTest.router.switchTab(srcTest.first);
  });
  await count(2);
  await app.locator('.im-thumb button').first().click();
  await p.waitForFunction(()=>document.querySelector('.im-wrap textarea')?.value==='只在第一頁');
  assert.equal(await p.evaluate(()=>{
    srcTest.router.closeTab(srcTest.router.tabs.peek().find(t=>t.id!==srcTest.first).id);
    return !srcTest.second.live()&&!srcTest.second.data.peek().pages.length;
  }),true);
  await p.evaluate(()=>{srcTest.one=srcTest.room();srcTest.router.go('#/settings');});
  await app.waitFor({state:'detached'});
  await p.evaluate(()=>srcTest.router.go('#/scan'));
  await input.waitFor();
  assert.equal(await input.inputValue(),'只在第一頁');
  await p.evaluate(()=>srcTest.router.go('#/settings'));
  await app.waitFor({state:'detached'});
  const remaining=await p.evaluate(()=>srcTest.one.until-Date.now());
  assert.ok(remaining>14*60*1000&&remaining<=15*60*1000);
  await p.evaluate(()=>{srcTest.one.until=Date.now()-1;srcTest.router.go('#/scan');});
  await app.locator('.im-landing').waitFor();
  assert.equal(await p.evaluate(()=>srcTest.one.live()),false);
  await app.evaluate(el=>srcTest.paste(el));
  await input.fill('切換身份應清除');
  await p.evaluate(()=>{
    const {me}=srcTest;
    srcTest.previous=srcTest.room();
    me.value={...me.peek(),id:'test-owner'};
  });
  await app.locator('.im-landing').waitFor();
  assert.equal(await p.evaluate(()=>srcTest.previous.data.peek().pages.length),0);
  await app.evaluate(el=>srcTest.paste(el));
  await count(1);
  await p.evaluate(async()=>{
    srcTest.current=srcTest.room();
    (await import('/chizu/core/registry.mjs')).setOn('scan',false);
  });
  await app.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>srcTest.current.data.peek().pages.length),0);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 影像貼上與拖放尊重欄位和並排，隔離工作分頁，關閉、逾時、停用或切換帳號清除');
});
