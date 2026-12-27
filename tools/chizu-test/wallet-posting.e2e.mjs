import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(30000);
  const clock=day=>p.clock.setFixedTime(new Date('2026-12-'+day+'T12:00:00+08:00'));
  await p.waitForSelector('.le-wallet');
  const [from,to]=await p.evaluate(async()=>{
    const [L,{settings}]=await Promise.all(['modules/ledger/data','core/settings'].map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');
    return ['CNY','USD'].map((currency,i)=>L.saveAcc(null,{type:'bank',currency,title:i?'美元':'生活',now:i?50:1000}).id);
  });
  const state=()=>p.evaluate(async([from,to])=>{
    const [L,R]=await Promise.all(['data','review-data'].map(k=>import('/chizu/modules/ledger/'+k+'.mjs')));
    const records=L.pick({});
    return [L.balance(L.accOf(from)),L.balance(L.accOf(to)),L.total(records).out,records.length,
      R.pending().map(x=>[x.origin,x.amount,x.moveFee||0,x.targetAmount||0,x.categoryPath,x.need])];
  },[from,to]);
  const form=p.locator('.le-add');
  const manual=async data=>{
    await p.evaluate(async d=>{(await import('/chizu/modules/ledger/form.mjs')).openEntry(d);},data);
    await form.waitFor();
    assert.match(await form.innerText(),/未到期/);
    const button=form.getByRole('button',{name:'存到待確認',exact:true});
    assert.ok(await button.isEnabled());
    assert.deepEqual(await overflow(p),[]);
    await button.click();
    await form.waitFor({state:'detached'});
  };
  await manual({type:'move',account:from,to,amount:700,currency:'CNY',targetAmount:100,fee:3.5,date:'2026-12-28',title:'旅行外幣'});
  await manual({type:'out',account:from,amount:20,currency:'CNY',date:'2026-12-29',title:'筆記本',category:'study',
    categoryPath:['文具','筆記本'],need:true});
  assert.deepEqual(await state(),[1000,50,0,0,[
    ['manual',20,0,0,['文具','筆記本'],true],
    ['manual',700,3.5,100,undefined,undefined]
  ]]);
  await p.evaluate(()=>location.hash='#/ledger/review');
  const review=p.locator('.le-review'),toolbar=review.getByRole('tab',{name:'未到期'});
  const confirm=review.getByRole('button',{name:'確認入帳',exact:true});
  await toolbar.click();
  assert.equal(await confirm.count(),2);
  assert.ok(await confirm.first().isDisabled());
  assert.ok(await confirm.last().isDisabled());
  assert.match(await review.innerText(),/手續費 .*3\.5/);
  assert.deepEqual(await overflow(p),[]);
  await review.getByRole('tab',{name:'可確認',exact:true}).click();
  assert.equal(await confirm.count(),0);
  await clock(28);await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await confirm.waitFor();
  assert.ok(await confirm.isEnabled());
  await review.getByRole('button',{name:'編輯',exact:true}).click();
  await p.getByLabel('轉帳手續費',{exact:true}).last().fill('4');
  await p.getByRole('button',{name:'儲存草稿',exact:true}).click();
  await review.getByText(/手續費 .*4/).first().waitFor();
  await confirm.click();
  await confirm.waitFor({state:'detached'});
  assert.deepEqual(await state(),[296,150,4,2,[['manual',20,0,0,['文具','筆記本'],true]]]);
  await clock(29);await p.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  await confirm.click();
  await confirm.waitFor({state:'detached'});
  assert.deepEqual(await state(),[276,150,24,3,[]]);
  const tags=await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs'),item=L.pick({}).find(x=>x.title==='筆記本');
    return [item.categoryPath,item.need];
  });
  assert.deepEqual(tags,[['文具','筆記本'],true]);

  await p.evaluate(async()=>{
    const B=await import('/chizu/modules/ledger/capture.mjs');
    B.openBatch([{title:'書籍',amount:10,date:'2026-12-30',type:'out',category:'study'}],{origin:'voice'});
  });
  const batch=p.locator('.le-bat');
  await batch.waitFor();
  assert.match(await batch.innerText(),/未到期/);
  assert.equal(await batch.locator('button[type=submit]').count(),0);
  await batch.getByRole('button',{name:'存到待確認'}).click();
  await batch.waitFor({state:'detached'});
  assert.deepEqual((await state()).slice(0,4),[276,150,24,3]);
  assert.deepEqual(p.errors,[]);
  console.log('未到期手動轉帳、跨幣別到帳、調整費用、分類、換日、語音批次與餘額一致');
});
