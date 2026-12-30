// 直達備忘時不讀被蓋住的入口資料。讓上一輪服務商回覆晚到，
// 檢查真實視窗的返回、草稿和新一輪狀態不受影響。
import assert from 'node:assert/strict';
import { withAngel } from '../check/angel-fixture.mjs';

async function prepare(page) {
  await page.addInitScript(() => {
    if (window===top) return;
    window.addEventListener('readystatechange', () => {
      if (location.pathname!=='/os/Chizu.html' || document.readyState!=='interactive') return;
      if (window.calls!==undefined) return;
      const api=WOS.api;
      window.calls=0;
      WOS.api=async function(path,...args) {
        if (path!=='/api/providers') return api.call(this,path,...args);
        const n=++window.calls;
        const response=await api.call(this,path,...args);
        if (n===1) {
          await new Promise(resolve=>{window.resumeProvider=resolve;});
          return [{name:'先前的模型'}];
        }
        if (n===2) return [{name:'目前的模型'}];
        return n===3?[]:response;
      };
    },true);
  });
}
await withAngel(async page=>{
  await page.evaluate(()=>WarmthOS.nav('Chizu.html#/notes?view=memo'));
  const host=page.frameLocator('.wos-win.top iframe');
  const input=host.frameLocator('#ch-app iframe').locator('.nt-memo input[aria-label]').first();
  await input.fill('還沒按下新增');
  const hub=page.frames().find(f=>f.url().includes('/os/Chizu.html'));
  assert.deepEqual(await hub.evaluate(()=>[calls,document.getElementById('ch-main').childElementCount]),[0,0]);
  await hub.evaluate(()=>WOS.chizu.close());
  await hub.waitForFunction(()=>window.calls===1 && !!window.resumeProvider);
  const service=hub.locator('[data-live="ai"]');
  const initial=await service.textContent();
  await hub.evaluate(()=>WOS.chizu.open('#/notes?view=memo'));
  await input.waitFor({state:'visible'});
  assert.equal(await input.inputValue(),'還沒按下新增');
  await hub.evaluate(()=>WOS.chizu.close());
  await hub.waitForFunction(()=>document.querySelector('[data-live="ai"]').textContent.includes('目前的模型'));
  await hub.evaluate(()=>{resumeProvider();document.dispatchEvent(new Event('wos:shown'));});
  assert.equal(await hub.evaluate(()=>calls),2);
  assert.match(await service.textContent(),/目前的模型/);
  await hub.evaluate(()=>{WOS.chizu.open('#/notes?view=memo'); WOS.chizu.close();});
  await hub.waitForFunction(()=>window.calls===3);
  assert.equal(await service.textContent(),initial);
  assert.equal(await hub.locator('#ch-main form').count(),1);
  assert.equal(await hub.locator('#ch-app iframe').count(),1);
  console.log('✓ 芝芝直達備忘、單次查詢、晚到的回覆與空清單');
}, { width:390, height:844 }, prepare, {mobileTouch:true});
