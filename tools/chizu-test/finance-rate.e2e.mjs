import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(35000);
  await p.locator('.le-wallet').waitFor();
  await p.evaluate(async()=>{
    const [L,{settings}]=await Promise.all(['modules/ledger/data','core/settings'].map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');
    L.setRate('USD',7);
    L.saveAcc(null,{title:'現金',currency:'CNY',type:'cash',now:300});
    window.fixtureMoney=L;
  });
  const form=p.locator('.le-bat'),box=p.getByLabel('記一筆，用一句話',{exact:true});
  const rate=i=>form.getByLabel(`第 ${i} 筆匯率`);
  const records=()=>p.evaluate(()=>{
    const L=window.fixtureMoney;
    return {usd:L.rateFor('USD'),cash:L.balance(L.accounts()[0]),
      rows:L.pick().map(e=>[e.amount,e.currency,e.rate,e.rateTo,L.inBase(e),'draftRate' in e]).sort((a,b)=>a[0]-b[0])};
  });
  await box.fill('today lunch USD 10 cash, coffee USD 2 cash, bus USD 3 cash, yesterday books USD 8 cash, tea GBP 5 cash');
  await box.press('Enter');
  await form.waitFor();
  assert.equal(await form.locator('.le-bat-rate').count(),5);
  assert.equal(await rate(1).getAttribute('placeholder'),'7');
  await rate(3).fill('7.1');
  await rate(1).fill('７．２');
  await form.getByRole('button',{name:'套用到同日另 1 筆'}).first().click();
  assert.deepEqual(await form.locator('.le-bat-rate input').evaluateAll(el=>el.map(e=>e.value)),['7.2','7.2','7.1','','']);
  assert.deepEqual(await overflow(p),[]);
  const done=form.locator('button[type=submit]');
  for(const bad of ['-1','0','0.0','22..4','1e8','.,1','1000000001']){
    await rate(5).fill(bad);
    assert.equal(await done.isDisabled(),true,bad);
    assert.equal(await form.locator('[role=alert]').count(),1);
  }
  await rate(5).fill('8.9');
  assert.deepEqual(await records(),{cash:300,usd:7,rows:[]});
  assert.doesNotMatch(await form.innerText(),/缺少匯率/);
  await done.click();
  await form.waitFor({state:'detached'});
  await p.evaluate(()=>window.fixtureMoney.setRate('GBP',9.1));
  const a=await records();
  assert.deepEqual(a.rows.map(([n,c,r,to,total,own])=>[n,c,r,to,+total.toFixed(2),own]),[
    [2,'USD',7.2,'CNY',14.4,false],[3,'USD',7.1,'CNY',21.3,false],[5,'GBP',8.9,'CNY',44.5,false],
    [8,'USD',7,'CNY',56,false],[10,'USD',7.2,'CNY',72,false]
  ]);
  assert.equal(a.usd,7);
  assert.equal(a.cash,91.8);
  await p.evaluate(async()=>{
    const {openEntry}=await import('/chizu/modules/ledger/form.mjs');
    openEntry({id:fixtureMoney.pick().find(e=>e.amount===10).id});
  });
  const manual=p.locator('.le-add'),entryRate=manual.locator('.le-rate input').first();
  assert.equal(await entryRate.inputValue(),'7.2');
  await entryRate.fill('7..35');
  await manual.locator('footer .le-ok').click();
  assert.equal(await entryRate.getAttribute('aria-invalid'),'true');
  assert.deepEqual(await records(),a);
  await entryRate.fill('7.35');
  await manual.locator('footer .le-ok').click();
  await manual.waitFor({state:'detached'});
  assert.equal((await records()).cash,90.3);
  assert.equal((await records()).usd,7);
  await p.evaluate(async()=>{
    const {openPrefs}=await import('/chizu/modules/ledger/manage.mjs');
    openPrefs();
  });
  const settingsRate=p.locator('.le-pr .le-rate input').filter({visible:true});
  await settingsRate.first().waitFor();
  const index=await settingsRate.evaluateAll(xs=>xs.findIndex(x=>x.value==='7'));
  assert.notEqual(index,-1);
  const reference=settingsRate.nth(index);
  await reference.fill('-8');
  await reference.blur();
  assert.equal((await records()).usd,7);
  assert.equal(await reference.inputValue(),'7');
  await reference.fill('７．５');
  await reference.blur();
  assert.equal((await records()).usd,7.5);
  assert.equal((await records()).cash,90.3);
  console.log('✓ 逐筆匯率、同日同幣別補空值、無效值、核准前不寫入、歷史匯率及帳戶餘額');
});
