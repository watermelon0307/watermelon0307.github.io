import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/me',size:'small'});
  p.setDefaultTimeout(18000);
  await p.waitForSelector('.le-bottom');
  await p.evaluate(async()=>{
    const ui=await import('/chizu/core/ui/overlay.mjs');
    const {go}=await import('/chizu/core/router.mjs');
    const show=title=>ui.sheet(()=>title,{title});
    window.dialogs={ui,go,show};
  });
  // 確認匯入會同時關閉預覽和來源選單。兩個歷史標記要逐次退出，不能吃掉下一次換頁。
  await p.evaluate(()=>{
    const {show,go}=dialogs;
    const one=show('來源'),two=show('核對');
    two.close(2);one.close(1);go('#/ledger/stats');
  });
  await p.waitForFunction(()=>location.hash==='#/ledger/stats'&&!history.state?.ov,null,{timeout:4000});
  assert.ok(await p.evaluate(()=>!dialogs.ui.hasLayer()));
  await p.evaluate(()=>{
    const {show}=dialogs;
    show('第一張');show('第二張');
    dialogs.ui.closeAll();
    show('第三張');
  });
  await p.getByRole('dialog',{name:'第三張'}).waitFor();
  assert.equal(await p.locator('.cz-sheet-w').count(),1,'重開面板時卸下已關閉的面板');
  await p.waitForFunction(()=>history.state?.ov&&dialogs.ui.hasLayer());
  await p.waitForFunction(()=>document.querySelectorAll('.cz-sheet-w.is-out').length===0);
  await p.evaluate(()=>history.back());
  await p.waitForFunction(()=>!dialogs.ui.hasLayer()&&!history.state?.ov,null,{timeout:4000});
  assert.equal(await p.evaluate(()=>location.hash),'#/ledger/stats');
  await p.locator('.le-bottom').getByRole('button',{name:'首頁',exact:true}).click();
  await p.waitForSelector('.le-wallet');
  assert.deepEqual(p.errors,[]);
});
