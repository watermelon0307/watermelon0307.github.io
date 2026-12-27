// 手機開啟表單後，第一格的延後聚焦不能搶走使用者已選好的第二格。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small'});
  p.setDefaultTimeout(45000);
  await p.waitForSelector('.le-wallet');
  const bar=p.locator('.le-bottom');
  const active=await p.evaluate(async()=>{
    const [items,P,T,U]=await Promise.all(['modules/ledger/items','modules/ledger/possessions','core/time','core/ui'].map(path=>import('/chizu/'+path+'.mjs')));
    const obj=P.putItem({title:'測試物品',price:1100,qty:1,assessed:600,unit:'件',state:'owned',date:T.today()});
    return await new Promise(resolve=>{
      const observer=new MutationObserver(()=>{
        const el=document.querySelector('.le-item-form [aria-label="目前估值"]');
        if(!el)return;
        observer.disconnect();
        el.focus();
        setTimeout(()=>resolve(document.activeElement?.getAttribute('aria-label')),300);
      });
      observer.observe(document.body,{childList:true,subtree:true});
      items.editItem({item:obj});
    });
  });
  assert.equal(active,'目前估值');
  const field=p.getByRole('textbox',{name:'目前估值'});
  await field.fill('560');await field.press('Enter');
  await p.locator('.le-item-form').waitFor({state:'detached'});
  assert.equal(await p.evaluate(async()=>(await import('/chizu/modules/ledger/possessions.mjs')).items()[0].assessed),560);
  for(const size of [{width:360,height:640},{width:740,height:390}]){
    await p.setViewportSize(size);
    await p.evaluate(async()=>{
      const {toast}=await import('/chizu/core/ui.mjs');
      toast('已儲存範本',{undo:true});toast('已儲存交易',{undo:true});
    });
    await p.locator('.cz-toasts .cz-toast').first().waitFor();
    await p.waitForTimeout(360);
    const bounds=await bar.evaluate(el=>({
      top:Math.min(...[el,el.querySelector('.le-fab')].map(x=>x.getBoundingClientRect().top)),
      bottom:document.querySelector('.cz-toasts').getBoundingClientRect().bottom
    }));
    assert.ok(bounds.top>bounds.bottom,JSON.stringify(bounds));
    assert.deepEqual(await overflow(p),[]);
  }
  assert.deepEqual(p.errors,[]);
});
