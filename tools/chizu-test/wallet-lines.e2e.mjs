// 手機的快速記帳可用多行貼上。測試使用合成事件，不讀取裝置的剪貼簿。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

const paste=(field,text,start,end)=>field.evaluate((el,{text,start,end})=>{
  if(start!=null)el.setSelectionRange(start,end);
  const e=new Event('paste',{bubbles:true,cancelable:true});
  Object.defineProperty(e,'clipboardData',{value:{getData:k=>k==='text/plain'?text:''}});
  return !el.dispatchEvent(e);
},{text,start,end});

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T12:00:00+08:00',reduced:true});
  p.setDefaultTimeout(30000);
  const home=p.locator('.le-wallet'), field=home.locator('.le-cap'), box=field.locator('input'), lines=field.locator('textarea');
  const batch=p.locator('.le-bat'), submit=batch.locator('button[type=submit]');
  const tap=(pane,name)=>pane.getByRole('button',{name,exact:true}).click();
  const tab=name=>tap(p.locator('.le-bottom'),name);
  const note=message=>p.locator('.cz-toasts').getByText(message,{exact:true}).last().waitFor();
  const issue=async message=>{
    await field.getByRole('alert').filter({hasText:message}).waitFor();
    assert.equal(await lines.getAttribute('aria-invalid'),'true');
    assert.equal(await lines.getAttribute('aria-describedby'),await field.getByRole('alert').getAttribute('id'));
  };
  const enter=()=>tap(field,'核對清單');
  const leave=async()=>{await p.keyboard.press('Escape');await batch.waitFor({state:'detached'});};
  const stored=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return store.all('expense').map(r=>[r.amount,r.date,r.account]).sort((a,b)=>a[0]-b[0]);
  });
  const preview=async amounts=>{
    await batch.waitFor();
    const fields=batch.locator('li input[aria-label$=金額]');
    assert.deepEqual(await fields.evaluateAll(es=>es.map(el=>Number(el.value))),amounts);
    assert.deepEqual(await overflow(p),[]);
  };
  await home.waitFor();
  const cash=await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const id=L.saveAcc(null,{title:'現金',type:'cash',currency:'TWD',now:900}).id;
    (await import('/chizu/core/settings.mjs')).settings.set('ledger.account',id);
    return id;
  });

  // 太長時整次拒絕，不能留下前半段或破壞原來的字。
  await box.fill('昨天午餐舊內容元');
  assert.ok(await paste(box,'早餐 100\n'.repeat(400),4,7));
  await note('一次最多 2000 字，請分段貼上。');
  assert.equal(await box.inputValue(),'昨天午餐舊內容元');
  const inserted='120元\r\n\r\n搭車\t45元\u2028奶茶 65元\u2029合計 230';
  const expected='昨天午餐120元\n\n搭車\t45元\n奶茶 65元\n合計 230元';
  assert.ok(await paste(box,inserted,4,7));
  await lines.waitFor();
  assert.equal(await lines.inputValue(),expected);
  assert.equal(await lines.evaluate(el=>el.selectionStart),expected.length-1);
  assert.ok(await lines.evaluate(el=>document.activeElement===el));
  assert.ok(await paste(lines,'9'.repeat(2001),0,expected.length));
  assert.equal(await lines.inputValue(),expected);
  await tab('帳單');await home.waitFor({state:'detached'});await tab('首頁');
  assert.equal(await lines.inputValue(),expected);
  await enter();await preview([120,45,65]);
  assert.match(await batch.locator('footer').innerText(),/230/);
  assert.equal(await submit.isDisabled(),false);
  await leave();
  assert.equal(await lines.inputValue(),expected);
  assert.deepEqual(await stored(),[]);

  // 原文空行也計入行號。識別失敗時選取該行，前面及後面都不能被存入。
  const problem=expected.replace('搭車\t45元','搭車');
  await lines.fill(problem);await enter();
  await issue('請核對第 3 行的用途與金額。');
  assert.equal(await lines.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),'搭車');
  assert.equal(await batch.count(),0);
  assert.deepEqual(await stored(),[]);
  await lines.fill('午餐 120元\n明天提醒我買牙刷 30元');
  await lines.press('Control+Enter');await issue('請核對第 2 行的用途與金額。');
  assert.equal(await batch.count(),0);
  assert.deepEqual(await stored(),[]);
  await lines.fill('总计 230元\n');await enter();
  await issue('合計只供核對，請補上交易明細。');
  assert.deepEqual(await stored(),[]);
  await lines.fill('午餐 120元\n');
  assert.equal(await field.getByRole('alert').count(),0);
  assert.equal(await lines.getAttribute('aria-invalid'),null);
  await enter();await preview([120]);await leave();
  assert.deepEqual(await stored(),[]);
  await lines.fill('午餐 120元\n车票 45元\n总计 160元');
  await enter();await preview([120,45]);
  assert.equal(await submit.isDisabled(),true);
  await leave();

  // 隱藏模式來回時，就算手機改用多行欄位，也只能在編輯當下看見這份草稿。
  await lines.fill(expected);
  await tap(home,'遮住金額');
  await tab('我的');await home.waitFor({state:'detached'});await tab('首頁');
  assert.equal(await lines.inputValue(),'');
  await tap(home,'繼續記帳');
  assert.equal(await lines.inputValue(),expected);
  await lines.blur();
  assert.equal(await lines.inputValue(),'');
  await tap(home,'顯示金額');
  assert.equal(await lines.inputValue(),expected);
  assert.deepEqual(await overflow(p),[]);
  await lines.press('Control+Enter');await preview([120,45,65]);
  await submit.click();await batch.waitFor({state:'detached'});
  const saved=[45,65,120].map(n=>[n,'2026-12-26',cash]);
  assert.deepEqual(await stored(),saved);
  assert.equal(await box.inputValue(),'');
  await box.focus();
  assert.ok(await paste(box,expected));
  await enter();await preview([120,45,65]);
  assert.equal(await batch.locator('li.is-off').count(),3);
  await leave();await lines.fill('');
  await box.waitFor();
  assert.ok(await box.evaluate(el=>document.activeElement===el));
  assert.deepEqual(await stored(),saved);
  console.log('✓ 多行記帳保留換行、選取和跨頁草稿，逐行修正再核對，遮蔽與重貼都不多記');
});
