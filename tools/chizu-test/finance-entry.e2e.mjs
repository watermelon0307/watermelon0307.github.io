import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(35000);
  await p.locator('.le-wallet').waitFor();
  const actual=await p.evaluate(async()=>{
    const [L,R,U,{settings}]=await Promise.all(['modules/ledger/data','modules/ledger/read','modules/ledger/tools',
      'core/settings'].map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');
    const cash=L.saveAcc(null,{title:'現金',currency:'CNY',type:'cash',now:100});
    const rows=R.readMany('Yesterday I paid US$12.50 for lunch at Garden and coffee USD 4, 오늘 지하철 1,500원, コンビニでコーヒー 260円, 今天饮料12元, 昨天搭车45元');
    const no=['내일 점심 3000원','I am waiting for a refund of USD 50','明天預計買書 150 元','I spent 5 minutes',
      'I have not paid USD 100','返金待ち 500円','下周午餐 66元','支払い予定 500円','미결제 2000원','申请退款200元'];
    const matched=await U.ledgerTools.find(x=>x.name==='create_expense').match('yesterday I paid 5 for lunch');
    return {rows:rows.map(x=>[x.date,x.title,x.amount,x.currency||L.base(),x.category,x.shop||'']),
      plans:no.flatMap(t=>R.readMany(t)),matched,cash:cash.id};
  });
  assert.deepEqual(actual.rows,[
    ['2026-12-26','lunch',12.5,'USD','food','Garden'],['2026-12-26','coffee',4,'USD','drink',''],
    ['2026-12-27','지하철',1500,'KRW','move',''],['2026-12-27','コーヒー',260,'JPY','drink','コンビニ'],
    ['2026-12-27','饮料',12,'CNY','drink',''],['2026-12-26','搭车',45,'CNY','move','']
  ]);
  assert.deepEqual(actual.plans,[]);
  assert.equal(actual.matched,null);
  const form=p.locator('.le-bat'),box=p.getByLabel('記一筆，用一句話',{exact:true});
  const records=()=>p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    return {cash:L.balance(L.accounts()[0]),rows:L.pick().map(e=>[e.title,e.amount,e.date,e.account])};
  });
  await box.fill('Yesterday I spent ¥15 on coffee in cash');
  await box.press('Enter');
  await form.waitFor();
  assert.deepEqual(await records(),{cash:100,rows:[]});
  assert.deepEqual(await overflow(p),[]);
  await form.locator('button[type=submit]').click();
  await form.waitFor({state:'detached'});
  assert.deepEqual(await records(),{cash:85,rows:[['coffee',15,'2026-12-26',actual.cash]]});
  await box.fill('Yesterday refund ¥15');
  await box.press('Enter');
  await form.waitFor();
  assert.equal(await form.locator('button[type=submit]').count(),0);
  assert.equal((await records()).cash,85);
  assert.deepEqual(p.errors,[]);
});
console.log('✓ 多語金額與日期、商家與分類、待付款不入帳、單筆草稿和退款先核對');
