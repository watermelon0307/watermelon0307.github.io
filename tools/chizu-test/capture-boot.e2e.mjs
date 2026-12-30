import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

// 儲存模組還在路上時，一般的啟動完成通知可以繼續；修改權限則必須擋下先前的儲存。
await withBrowser(async({open})=>{
  for(const revoke of [false,true]){
    const p=await open({size:'phone',path:'/chizu/#/chat',reduced:true});
    p.setDefaultTimeout(32000);
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    await p.locator('.ch-start').waitFor();
    const source='晚點再整理的研究筆記';
    await p.evaluate(async()=>{
      window.boot=(await import('/chizu/shell/state.mjs')).booting;
      window.notesStore=(await import('/chizu/core/store.mjs')).store;
      window.enableModule=(await import('/chizu/core/registry.mjs')).setOn;
      boot.value=true;
    });
    const titles=()=>p.evaluate(()=>notesStore.all('note').map(n=>n.title));
    assert.deepEqual(await titles(),[]);
    const draft=p.locator('.ch-in textarea'),cap=p.locator('.sh-cap');
    await draft.fill(source);
    await p.locator('.ch-start').getByRole('button',{name:'寫筆記',exact:true}).click();
    await cap.waitFor();
    assert.equal(await cap.locator('textarea').inputValue(),source);
    let count=0, release;
    const module='**/chizu/shell/capture-save.mjs',hold=new Promise(ok=>release=ok);
    await p.route(module,async route=>{
      count++;
      await hold;
      await route.continue();
    });
    try{
      await Promise.all([
        p.waitForRequest(module),
        cap.getByRole('button',{name:'存成筆記',exact:true}).click()
      ]);
      assert.deepEqual(await titles(),[]);
      await p.evaluate(async revoke=>{
        if(revoke)enableModule('notes',false);
        boot.value=false;
        await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
      },revoke);
    }finally{release();}
    if(revoke){
      await cap.locator('textarea:not([readonly])').waitFor();
      assert.equal(await cap.locator('textarea').inputValue(),source);
      assert.deepEqual(await titles(),[]);
      console.log('✓ 載入期間關閉筆記功能，取消寫入並保留原文');
    }else{
      await cap.waitFor({state:'detached'});
      assert.deepEqual(await titles(),[source]);
      assert.equal(await draft.inputValue(),'');
      console.log('✓ 啟動中按一下就能存筆記，其他工具就緒後不漏存也不重複');
    }
    assert.equal(count,1);
    assert.deepEqual(await overflow(p),[]);
    assert.deepEqual(p.errors,[]);
    await p.context().close();
  }
});
