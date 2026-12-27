import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(35000);
  await p.waitForSelector('.le-wallet');
  const direct=async code=>{
    const tag=p.locator('button.le-base-code');
    await tag.press('Enter');
    const picker=p.locator('.le-currency');
    await picker.getByRole('button').filter({hasText:code}).first().click();
    await picker.waitFor({state:'detached'});
  };
  for(const code of ['CNY','TWD']){
    await direct(code);
    await p.getByRole('button',{name:'切換主要幣別 '+code}).waitFor();
    assert.equal(await p.locator('.le-base-change').count(),0);
  }
  await p.evaluate(async()=>{
    const [L,A,{store}]=await Promise.all(['modules/ledger/data','modules/ledger/allocation','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    const a=L.saveAcc(null,{title:'現金',now:40000,type:'cash'});
    const e=L.save({title:'交通',amount:21040,type:'out',account:a.id,category:'move'});
    const b=L.setBudget('all',28000);
    store.update(b.id,{reserve:800});
    const f=store.create('fund',{title:'旅行起司罐',goal:80000,logs:[{n:34000,at:'2026-12-20'}]});
    const env=store.create('envelope',{title:'日常交通',amount:4800,cat:'move',period:'month'});
    A.setExtra(b.id,'2026-11',400,'文具');
    window.cashFixture={L,A,store,a:a.id,e:e.id,b:b.id,f:f.id,env:env.id,initial:[a,e,store.peek(b.id),f,env]};
  });
  const prefs=p.locator('.le-pr'),preview=p.locator('.le-base-change');
  const button=(root,name)=>root.getByRole('button',{name,exact:true}).last();
  const choose=async code=>{
    await button(prefs,'主要幣別').click();
    const picker=p.locator('.le-currency');
    await picker.getByRole('button').filter({hasText:code}).first().click();
    await preview.waitFor();
  };
  const edit=preview.getByLabel('換算匯率',{exact:true});
  const check=()=>button(preview,'預覽換算').click();
  const confirm=()=>button(preview,'確認切換').click();
  const current=()=>p.evaluate(()=>cashFixture.L.base());
  const prefsOpen=()=>p.evaluate(async()=>{(await import('/chizu/modules/ledger/manage.mjs')).openPrefs();});
  await direct('CNY');await preview.waitFor();
  assert.ok(await button(preview,'預覽換算').isDisabled());
  await edit.fill('0');await check();await preview.getByRole('alert').waitFor();
  assert.equal(await current(),'TWD');
  await edit.fill('4');await check();
  assert.match(await preview.innerText(),/¥7,000/);
  assert.match(await preview.innerText(),/¥1,200/);
  assert.match(await preview.innerText(),/¥8,500 \/ ¥20,000/);
  assert.deepEqual(await overflow(p),[]);
  assert.equal(await current(),'TWD');
  await button(preview,'取消').click();
  await preview.waitFor({state:'detached'});
  assert.equal(await current(),'TWD');
  await prefsOpen();await choose('CNY');await edit.fill('4');await check();
  await p.evaluate(()=>cashFixture.L.setRate('JPY',.2));
  await confirm();await preview.getByRole('alert').waitFor();
  assert.equal(await current(),'TWD');
  await check();await confirm();
  await preview.waitFor({state:'detached'});
  await p.keyboard.press('Escape');await prefs.waitFor({state:'detached'});
  await p.locator('.le-balance').getByText('日均可用 ¥348').waitFor();
  const checkValues=()=>p.evaluate(()=>{
    const {L,A,store,a,b,f}=cashFixture,monthly=L.budgetOf('all');
    return [L.base(),monthly.amount,monthly.used,monthly.left,monthly.daily,L.budgets().get('all').reserve,
      L.budgets().get('all').extra['2026-11'].amount,L.funds()[0].goal,L.savedOf(store.get(f)),A.envelopes()[0].amount,
      L.balance(store.get(a)),store.get(b).amount];
  });
  assert.deepEqual(await checkValues(),['CNY',7000,5260,1740,348,200,100,20000,8500,1200,18960,28000]);
  assert.ok(await p.evaluate(()=>cashFixture.initial.every(x=>cashFixture.store.peek(x.id)===x)));
  await p.evaluate(async()=>{
    const {L,A,store,f,b}=cashFixture;
    L.setRate('TWD',.20);
    if(L.budgetOf('all').amount!==7000)throw Error('交易匯率不應影響已確認的預算');
    L.setRate('TWD',.25);
    L.setBudget('all',8000);
    A.setExtra(b,'2026-12',500,'臨時追加');
    const {distribute}=await import('/chizu/modules/ledger/savings.mjs');
    distribute(30.25,{[f]:30.25},1);
    window.bk=await (await import('/chizu/modules/ledger/safe.mjs')).sealAll('only test passphrase');
  });
  assert.deepEqual(await checkValues(),['CNY',8500,5260,3240,648,200,100,20000,8530.25,1200,18960,8000]);
  await prefsOpen();await choose('TWD');
  assert.equal(await edit.inputValue(),'0.25');
  await check();await confirm();
  await preview.waitFor({state:'detached'});
  assert.deepEqual(await checkValues(),['TWD',34000,21040,12960,2592,800,400,80000,34121,4800,18960,8000]);
  const info=await p.evaluate(async()=>{
    const Z=await import('/chizu/modules/ledger/safe.mjs');
    const j=await Z.openAll(bk,'only test passphrase');
    const {L}=cashFixture;
    Z.putAll(j);
    return [L.base(),j.conf['ledger.planFX'].origin,j.items.find(o=>o.kind==='fund').logs.at(-1).currency];
  });
  assert.deepEqual(info,['TWD','TWD','CNY']);
  await p.reload();
  await p.waitForSelector('.le-balance');
  assert.deepEqual(await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    return [L.base(),L.budgetOf('all').amount,L.savedOf(L.funds()[0])];
  }),['TWD',34000,34121]);
  assert.deepEqual(p.errors,[]);
  console.log('主幣別預覽、拒絕失效結果、預算和存錢原幣保留、切回原幣、加密備份及重開通過');
});
