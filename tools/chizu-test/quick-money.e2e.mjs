// 從芝芝的「＋」輸入多行或多筆收支。核對前不入帳，未辨識的行不能被捨棄。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async ({open:start})=>{
  const p=await start({path:'/chizu/#/today',size:'small',reduced:true,fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(30000);
  const cap=p.locator('.sh-cap'),box=cap.locator('textarea'),batch=p.locator('.le-bat');
  const rows=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return ['task','event','expense','inbox'].map(k=>store.all(k).map(r=>r.amount??r.title).sort((a,b)=>a-b));
  });
  const empty=[[],[],[],[]];
  const open=async()=>{
    await p.locator('.sh-plus').first().click();
    await cap.locator('.sh-q-g[aria-busy="false"]').waitFor();
  };
  const day='今天午餐120元，搭車45元，買了一杯65元的奶茶。';
  await open();
  const mixed='買牛奶\n忽然想到可以把陽台改成小花園\n後天早上九點看牙醫';
  await box.fill(mixed);
  const rejected=cap.locator('[role=status]',{hasText:'未辨識'});
  await rejected.waitFor();
  assert.match(await rejected.innerText(),/忽然想到可以把陽台改成小花園/);
  assert.ok(await cap.locator('footer button').last().isDisabled());
  await box.press('Control+Enter');
  assert.deepEqual(await rows(),empty);
  assert.equal(await box.inputValue(),mixed);
  await box.fill(day);
  const check=cap.getByRole('button',{name:'核對收支',exact:true});
  await check.waitFor();
  assert.match(await cap.locator('.sh-plan b').innerText(), /3 筆支出 · .*230/);
  assert.doesNotMatch(await cap.locator('.sh-plan').innerText(), /買了一杯/);
  await check.click();
  await batch.waitFor();
  assert.equal(await batch.locator('li').count(),3);
  assert.match(await batch.locator('footer').innerText(),/230/);
  assert.deepEqual(await rows(),empty);
  assert.deepEqual(await overflow(p),[]);
  await p.keyboard.press('Escape');
  await batch.waitFor({state:'detached'});
  assert.equal(await box.inputValue(),day);
  assert.deepEqual(await rows(),empty);

  // 使用者改成明確選擇收支，不可將一句話的多筆金額截成第一筆。
  await cap.locator('.sh-to button',{hasText:'收支紀錄'}).click();
  await check.click();
  await batch.waitFor();
  assert.equal(await batch.locator('li').count(),3);
  await batch.locator('button[type=submit]').click();
  await batch.waitFor({state:'detached'});
  await cap.waitFor({state:'detached'});
  assert.deepEqual(await rows(),[[],[],[45,65,120],[]]);
  await open();
  assert.equal(await box.inputValue(),'');
  await box.fill('早餐 60\n咖啡 70');
  await check.click();
  await batch.waitFor();
  assert.equal(await batch.locator('li').count(),2);
  assert.match(await batch.locator('footer').innerText(),/130/);
  await batch.locator('button[type=submit]').click();
  await cap.waitFor({state:'detached'});
  assert.deepEqual(await rows(),[[],[],[45,60,65,70,120],[]]);
  await open();
  const mixedExpense='買牛奶\n今天午餐 101 元';
  await box.fill(mixedExpense);
  await cap.getByText('先核對收支，其他內容會留在這裡。',{exact:true}).waitFor();
  await check.click();
  await batch.waitFor();
  assert.equal(await batch.locator('li').count(),1);
  await batch.locator('button[type=submit]').click();
  await batch.waitFor({state:'detached'});
  await cap.locator('.sh-to .is-on',{hasText:'待辦'}).waitFor();
  assert.equal(await box.inputValue(),'買牛奶');
  assert.deepEqual(await rows(),[[],[],[45,60,65,70,101,120],[]]);
  await box.press('Control+Enter');
  await cap.waitFor({state:'detached'});
  assert.deepEqual(await rows(),[['買牛奶'],[],[45,60,65,70,101,120],[]]);
  const [same,different,both,masked]=await p.evaluate(async()=>{
    const {captureSummary}=await import('/chizu/modules/ledger/short-price.mjs');
    const {settings}=await import('/chizu/core/settings.mjs');
    const demo=(currency,type='out')=>captureSummary([{args:{items:[
      {amount:4.12,title:'早餐',currency:'USD',type:'out'},
      {amount:10,title:'書籍',currency,type}
    ]}}]);
    const all=[demo('USD'),demo('JPY'),demo('USD','in')];
    settings.set('ledger.veil',true);
    return [...all,demo('USD')];
  });
  assert.match(same.title,/2 筆支出 · .*14\.12/);
  assert.equal(different.title,'2 筆收支');
  assert.match(different.detail,/4\.12/);
  assert.match(different.detail,/10/);
  assert.equal(both.title,'2 筆收支');
  assert.match(both.detail,/支出.*收入/);
  assert.deepEqual(masked,{title:'收支紀錄',detail:'••••'});
  assert.deepEqual(p.errors,[]);
  console.log('✓ 先保留未辨識行，一句三筆、兩行兩筆都在核對後才收進錢包');
});
