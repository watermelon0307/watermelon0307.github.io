import assert from 'node:assert/strict';
import {withBrowser,overflow,waitForModuleState} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2027-01-01T10:00:00+08:00'});
  p.setDefaultTimeout(25000);
  await p.waitForSelector('.le-wallet');
  const batch=p.locator('.le-bat'),quick=p.getByRole('textbox',{name:'記一筆，用一句話'}).first();
  const sample=await p.evaluate(async()=>{
    const R=await import('/chizu/modules/ledger/read.mjs');
    const cases=[
      '2026/12/31 午餐 150，捷運 30，2027-01-03 書籍 400',
      '昨天 7-11 75 元，今天咖啡 55 元','上個月二十日 交通 80 元',
      '昨晚買了筆記本 200元','12月25日，餐飲 10.50 美元，12.50 美元 早餐',
      '2026-02-29午餐 10 元','明天要買文具 120元','2027-10-05',
      '前天咖啡 70 昨天午餐 120','2026年十二月二十五日 買了書 400 元'
    ];
    return cases.map(text=>R.readMany(text).map(r=>[r.date,r.amount]));
  });
  assert.deepEqual(sample,[
    [['2026-12-31',150],['2026-12-31',30],['2027-01-03',400]],
    [['2026-12-31',75],['2027-01-01',55]],[['2026-12-20',80]],
    [['2026-12-31',200]],[['2026-12-25',10.5],['2026-12-25',12.5]],[],[],[],
    [['2026-12-30',70],['2026-12-31',120]],[['2026-12-25',400]]
  ]);
  const state=()=>p.evaluate(async()=>{
    const [L,R]=await Promise.all(['data','review-data'].map(k=>import('/chizu/modules/ledger/'+k+'.mjs')));
    const row=e=>[e.date,e.title,e.amount];
    return [L.pick({}).map(row),R.pending().map(row)];
  });
  await quick.fill('2026/2/29 交通 125');
  await quick.press('Enter');
  await p.getByText(/不是有效日期，請核對後再記帳/).first().waitFor();
  assert.equal(await quick.inputValue(),'2026/2/29 交通 125');
  assert.deepEqual(await state(),[[],[]]);
  await quick.fill('2027-01-03 午餐 120');
  await quick.press('Enter');
  await batch.waitFor();
  assert.match(await batch.innerText(),/1 筆未到期/);
  assert.equal(await batch.locator('button[type=submit]').count(),0);
  assert.deepEqual(await overflow(p),[]);
  await batch.getByRole('button',{name:'存到待確認'}).click();
  await batch.waitFor({state:'detached'});
  assert.deepEqual(await state(),[[],[['2027-01-03','午餐',120]]]);
  await quick.fill('12/31 交通 45');
  await quick.press('Enter');
  await waitForModuleState(p,'/chizu/modules/ledger/data.mjs',({mod})=>mod.pick().length===1);
  assert.deepEqual(await state(),[[['2026-12-31','交通',45]],[['2027-01-03','午餐',120]]]);
});
