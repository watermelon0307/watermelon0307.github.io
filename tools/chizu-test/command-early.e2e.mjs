// 刻意攔住快捷指令，檢查冷啟動、未完成輸入與收支核對。只使用測試資料。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({open}) => {
  const p=await open({path:'/chizu/#/tasks',size:'phone',reduced:true});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const start=()=>p.evaluate(async()=>(await import('./shell/state.mjs')).callAI('cmd'));
  const form=p.locator('.sh-cmd'), input=form.locator('input'), batch=p.locator('.le-bat');
  const review=form.getByRole('option',{name:/核對收支/});
  const records=()=>p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    const {settings}=await import('./core/settings.mjs');
    return [store.all('expense').map(e=>e.amount).sort((a,b)=>a-b),store.count('task'),store.count('chat'),settings.peek('cmd.recent',[])];
  });
  const empty=[[],0,0,[]];
  let release;
  const gate=new Promise(done=>{release=done;});
  try {
    await p.route('**/shell/cmd.mjs',async r=>{await gate;await r.continue();});
    await Promise.all([p.waitForRequest('**/shell/cmd.mjs'),start()]);
    await input.waitFor();
    const cash='午餐 120 元、飲料 50 元';
    await input.fill(cash);
    const selection=()=>input.evaluate(el=>[document.activeElement===el,el.selectionStart,el.selectionEnd]);
    await input.evaluate(el=>{window.firstCmdInput=el;el.setSelectionRange(3,6);});
    assert.deepEqual(await selection(),[true,3,6]);
    await input.press('Enter');
    assert.deepEqual(await records(),empty);
    await input.evaluate(el=>el.setSelectionRange(3,6));
    release();
    await review.waitFor();
    assert.equal(await input.evaluate(el=>window.firstCmdInput===el),true);
    assert.equal(await input.inputValue(),cash);
    assert.deepEqual(await selection(),[true,3,6]);
    assert.equal(await form.locator('.sh-cmd-p').count(),0);
    await review.click();
    await batch.waitFor();
    assert.equal(await batch.locator('li').count(),2);
    assert.deepEqual(await records(),empty);
    await p.keyboard.press('Escape');
    await batch.waitFor({state:'detached'});
    assert.equal(await input.inputValue(),cash);
    assert.deepEqual(await records(),empty);

    await input.fill('Lunch 88 TWD');
    await review.waitFor();
    await input.press('Enter');
    await batch.waitFor();
    assert.equal(await batch.locator('li').count(),1);
    assert.equal(await batch.getByPlaceholder('買了什麼').inputValue(),'Lunch');
    assert.deepEqual(await records(),empty);
    assert.deepEqual(await overflow(p),[]);
    await batch.locator('button[type=submit]').click();
    await batch.waitFor({state:'detached'});
    await form.waitFor({state:'detached'});
    assert.deepEqual(await records(),[[88],0,0,[]]);

    await start();
    await input.fill('收到退款 110 元');
    await review.click();
    await batch.waitFor();
    await p.evaluate(async()=>(await import('./core/settings.mjs')).settings.set('ledger.veil',true));
    await batch.waitFor({state:'detached'});
    await form.waitFor({state:'detached'});
    assert.deepEqual(await records(),[[88],0,0,[]]);
    await p.evaluate(async()=>(await import('./core/settings.mjs')).settings.set('ledger.veil',false));
    await start();
    await input.fill('買書 320 元');
    await review.click();
    await batch.waitFor();
    await p.evaluate(async()=>{
      const {me}=await import('./core/account.mjs');
      me.value={...me.peek(),id:'other-test-account'};
    });
    await form.waitFor({state:'detached'});
    await batch.waitFor({state:'detached'});
    assert.deepEqual(await records(),[[88],0,0,[]]);
    assert.deepEqual(p.errors,[]);
    console.log('✓ 快捷指令先打字，載入後保留選取範圍。收支需核對，取消、遮蔽、換帳號都不會入帳');
  } finally {release();}
});
