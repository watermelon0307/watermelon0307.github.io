// 從另一個小金庫分頁遮住金額，已展開的文字和批次核對應一起收起。
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async({open,url})=>{
  const p=await open({path:'/chizu/#/chat',size:'phone',reduced:true});
  const wallet=await p.context().newPage();
  p.setDefaultTimeout(45000);
  wallet.setDefaultTimeout(45000);
  wallet.on('pageerror',e=>p.errors.push(e.message));
  await wallet.goto(url+'/chizu/money.html#/ledger',{waitUntil:'domcontentloaded'});
  await wallet.locator('.le-wallet').waitFor();
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await p.locator('.ch-in').first().waitFor();
  const frame=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const prefs=await p.evaluateHandle(async()=>(await import('/chizu/core/settings.mjs')).settings);
  const mask=async on=>{
    await wallet.getByRole('button',{name:on?'遮住金額':'顯示金額',exact:true}).first().click();
    // 等另一個分頁收到儲存事件，再檢查兩個表單。這裡的判斷必須是同步布林值。
    await p.waitForFunction(([settings,hidden])=>!!settings.get('ledger.veil')===hidden,[prefs,on]);
    await frame();
  };
  const phrase='收到退款 187 元';
  const action=p.locator('.ch-u').filter({hasText:phrase}).getByRole('button',{name:'從這則訊息記帳'});
  const entry=p.locator('.le-incoming'),batch=p.locator('.le-bat');
  await p.evaluate(async t=>(await import('/chizu/modules/chat/session.mjs')).session().send(t),phrase);
  await action.click();
  await entry.waitFor();
  await entry.getByRole('button',{name:'預覽帳單'}).click();
  await batch.waitFor();
  assert.equal(await batch.getByLabel('第 1 筆金額').inputValue(),'187');
  await mask(true);
  const openFields=await p.locator('.le-incoming textarea, .le-bat input[aria-label$=金額]').evaluateAll(els=>els.map(e=>e.value));
  assert.deepEqual(openFields,[],'開啟遮蔽後，不應保留交易文字和可編輯的金額');
  await entry.waitFor({state:'detached'});
  await batch.waitFor({state:'detached'});
  await mask(false);
  await action.waitFor();
  assert.equal(await entry.count(),0);
  assert.equal(await batch.count(),0);
  const openText=([source,body])=>p.evaluate(async ([kind,t])=>{
    const {incoming}=await import('/chizu/modules/ledger/incoming.mjs');
    await incoming(t,kind);
  },[source,body]);
  const expectEmpty=async()=>{
    assert.equal(await p.locator('.le-incoming textarea, .le-bat input').count(),0);
    await entry.waitFor({state:'detached'});
    await batch.waitFor({state:'detached'});
  };
  // 文字沒有發票或商家欄位時，也必須在遮住金額後立刻收起。
  for(const [kind,t,value] of [['mail','實付金額 NT$ 243','243'],['notice','支付成功 NT$ 139','139']]){
    await openText([kind,t]);
    await entry.waitFor();
    await entry.getByRole('button',{name:'預覽帳單'}).click();
    await batch.waitFor();
    assert.equal(await batch.getByLabel('第 1 筆金額').inputValue(),value);
    await mask(true);
    await expectEmpty();
    await openText([kind,t]);
    await frame();
    await expectEmpty();
    await mask(false);
    await expectEmpty();
  }
  // 停用應用會撤回未送出的文字，原對話仍由使用者保管。
  await action.click();
  await entry.waitFor();
  await p.evaluate(async()=>{(await import('/chizu/core/registry.mjs')).setOn('ledger',false);});
  await frame();
  await expectEmpty();
  await p.evaluate(async()=>{(await import('/chizu/core/registry.mjs')).setOn('ledger',true);});
  await action.waitFor();
  await expectEmpty();
  assert.equal(new URL(p.url()).hash,'#/chat');
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.count('expense')),0);
  // 真實的兩個瀏覽器分頁交錯寫入。切換遮蔽不用等輸入緩衝時間，也不能丟失另一頁正在打的文字。
  const other=await wallet.evaluateHandle(async()=>(await import('/chizu/core/settings.mjs')).settings);
  const ready=([s,on,t])=>!!s.peek('ledger.veil')===on&&s.peek('cap.draft')===t;
  for(const [i,on] of [true,false,true,false].entries()){
    const t='臨時草稿 '+i;
    const [,disk]=await Promise.all([
      prefs.evaluate((s,t)=>s.set('cap.draft',t),t),
      other.evaluate((s,on)=>{
        s.set('ledger.veil',on||undefined);
        return !!JSON.parse(localStorage.getItem('chizu.settings'))['ledger.veil'];
      },on)
    ]);
    assert.equal(disk,on);
    await Promise.all([p.waitForFunction(ready,[prefs,on,t]),wallet.waitForFunction(ready,[other,on,t])]);
    for (const page of [p,wallet]) {
      const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('chizu.settings')));
      assert.equal(data['cap.draft'],t);
      assert.equal(!!data['ledger.veil'],on);
    }
  }
  await other.dispose();
  console.log('✓ 兩頁交錯寫入草稿與金額遮蔽，四次切換都立即寫入並同步');
  await prefs.dispose();
  assert.deepEqual(p.errors,[]);
  console.log('✓ 跨分頁遮蔽同步收起聊天、電子收據、付款通知與交易預覽，重新顯示或啟用後不會恢復或入帳');
});
