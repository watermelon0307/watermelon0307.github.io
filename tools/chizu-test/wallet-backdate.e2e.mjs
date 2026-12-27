// 日曆上的加號要延續補登日期。「昨天」一律以實際今天為準。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/journal?day=2026-11-05',size:'small',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-journal');
  const seed=await p.evaluate(async()=>{
    const [L,{store:S},{settings}]=await Promise.all(['modules/ledger/data','core/store','core/settings'].map(n=>import('/chizu/'+n+'.mjs')));
    const cash=L.saveAcc(null,{type:'cash',title:'手邊現金',now:1000});
    const bank=L.saveAcc(null,{type:'bank',title:'旅費',currency:'JPY',now:3000});
    settings.set('ledger.account',cash.id);
    for(const a of [cash,bank])S.create('moneytemplate',{type:'out',title:'車票',category:'move',amount:50,currency:a.currency,account:a.id});
    return {cash:cash.id,bank:bank.id};
  });
  const state=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return {rows:store.all('expense'),later:store.all('moneydraft')};
  });
  const btn=(name,where=p)=>where.getByRole('button',{name,exact:true}).first();
  const choose=async name=>{
    await p.locator('.le-fab:not(:disabled)').press('ArrowDown');
    await p.locator('.cz-sheet-w:not(.is-out) .cz-menu, .cz-pop:not(.is-out) .cz-menu').getByText(name,{exact:true}).click();
  };
  const text=async words=>{
    await choose('AI 記帳');
    const input=p.locator('.le-smart input').first();
    await input.fill(words);await input.press('Enter');
    await p.waitForSelector('.le-bat');
  };
  const close=async()=>{
    await p.locator('.le-bat').waitFor({state:'detached'});
    await p.locator('.cz-sheet-w').first().waitFor({state:'detached'});
  };
  const go=path=>p.evaluate(path=>{location.hash='#/ledger/'+path;},path);
  await text('午餐 30 元，昨天午餐 30 元，12月3日車票 40 元');
  await btn('確認記帳').click();await close();
  const first=await state();
  assert.deepEqual(first.rows.map(x=>x.date).sort(),['2026-11-05','2026-12-03','2026-12-26']);
  assert.equal(first.rows.filter(e=>e.amount===30&&e.account===seed.cash).length,2);
  await go('journal?day=2026-12-31');
  await p.locator('.le-month-grid [aria-pressed="true"]').filter({hasText:'31'}).waitFor();
  await text('車票 300 元');
  assert.equal(await btn('確認記帳').count(),0);
  await btn('存到待確認').click();await close();
  const later=await state();
  assert.equal(later.rows.length,3);assert.equal(later.later[0].date,'2026-12-31');
  await go('journal?day=2026-10-05');
  await p.locator('.le-month-grid [aria-pressed="true"] span').filter({hasText:/^5$/}).first().waitFor();
  await choose('交易範本');
  await p.locator('.le-presets').getByText('套用日期 2026-10-05').waitFor();
  await btn('套用範本 · 車票').click();
  await p.locator('.le-add footer .le-ok').click();
  await p.locator('.le-add').waitFor({state:'detached'});
  assert.equal((await state()).rows.filter(o=>o.date==='2026-10-05').length,1);
  await go('acc/'+seed.bank);
  await p.locator('.le h1').filter({hasText:'旅費'}).first().waitFor();
  await choose('交易範本');
  const panel=p.locator('.le-presets');
  await panel.getByText('這個帳戶的範本').waitFor();
  assert.equal(await panel.locator('.le-row-b').count(),1);
  assert.match(await panel.innerText(),/旅費 · JPY/);
  await btn('套用範本 · 車票').click();
  await p.locator('.le-add footer .le-ok').click();
  await p.locator('.le-add').waitFor({state:'detached'});
  const done=(await state()).rows.find(e=>e.date==='2026-12-27');
  assert.equal(done.account,seed.bank);assert.equal(done.currency,'JPY');
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
});
