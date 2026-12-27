import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger'});
  p.setDefaultTimeout(26000);
  await p.waitForSelector('.le-wallet');
  const results=await p.evaluate(async()=>{
    const [L,{duplicate},R,{today,addDays}]=await Promise.all(['modules/ledger/data','modules/ledger/duplicate',
      'modules/ledger/review-data','core/time'].map(n=>import('/chizu/'+n+'.mjs')));
    const a=L.saveAcc(null,{title:'日常現金',type:'cash',now:1000});
    const b=L.saveAcc(null,{title:'錢包',type:'epay',now:200});
    const e=L.save({amount:60,title:'Ａ商店 文具',category:'study',account:a.id,shop:'車站',invoice:'AB12345678'});
    const d={title:'A商店文具',amount:60,date:today(),type:'out',account:a.id,category:'study'};
    const match=patch=>duplicate({...d,...patch})?.id===e.id;
    const checks=[match({}),match({title:'其他',invoice:'AB12345678'}),match({date:addDays(today(),-1)}),
      match({account:b.id}),match({currency:'JPY'}),match({type:'in'}),match({shop:'小店'}),match({id:e.id}),match({invoice:'CD12345678'})];
    const [draft]=R.enqueue([{title:'咖啡',amount:88,type:'out',category:'food',account:a.id}],'voice');
    const waiting={title:'咖啡',amount:88,type:'out',category:'food',account:a.id,date:today()};
    return {d,checks,matched:duplicate(waiting)===draft};
  });
  assert.deepEqual(results.checks,[true,true,false,false,false,false,false,false,false]);
  assert.ok(results.matched);
  const show=data=>p.evaluate(async d=>{(await import('/chizu/modules/ledger/form.mjs')).openEntry(d);},data);
  const count=()=>p.evaluate(async()=>(await import('/chizu/modules/ledger/data.mjs')).pick({}).length);
  const add=p.locator('.le-add'),submit=add.locator('.le-ok'),ask=p.locator('.cz-ask');
  await show(results.d);await submit.click();
  await ask.waitFor();assert.match(await ask.innerText(),/帳本裡有相符的交易/);
  await ask.getByRole('button',{name:'回去核對'}).click();
  await ask.waitFor({state:'detached'});
  assert.equal(await count(),1);
  assert.equal(await add.locator('.le-name input').inputValue(),results.d.title);
  await submit.click();await ask.getByRole('button',{name:'仍要記帳'}).click();
  await add.waitFor({state:'detached'});
  assert.equal(await count(),2);
  await show({...results.d,title:'咖啡',amount:88,category:'food'});
  await submit.click();
  await ask.waitFor();assert.match(await ask.innerText(),/待確認裡有相符的草稿/);
  await ask.getByRole('button',{name:'回去核對'}).click();
  await ask.waitFor({state:'detached'});await p.keyboard.press('Escape');await add.waitFor({state:'detached'});
  const batch=p.locator('.le-bat');
  await p.evaluate(async()=>{(await import('/chizu/modules/ledger/capture.mjs')).openBatch([{title:'咖啡',amount:88,type:'out',category:'food'}]);});
  await batch.waitFor();
  assert.equal(await batch.getByRole('checkbox').first().getAttribute('aria-checked'),'false');
  assert.match(await batch.innerText(),/已經有一筆一樣的/);
  assert.equal(await count(),2);
  await p.keyboard.press('Escape');await batch.waitFor({state:'detached'});
  await p.evaluate(async()=>{
    const [L,T]=await Promise.all(['modules/ledger/data','core/time'].map(n=>import('/chizu/'+n+'.mjs')));
    for(const account of L.accounts()){
      for(const ago of [1,2,3])L.save({type:'out',date:T.addDays(T.today(),-ago),amount:25,title:'鉛筆',account:account.id});
    }
  });
  const chips=p.locator('.le-often button');
  const cash=chips.filter({hasText:'日常現金'});
  await cash.waitFor();assert.equal(await chips.count(),2);
  await cash.click();
  assert.equal(await count(),9);
  await cash.click();
  await batch.waitFor();
  assert.equal(await batch.getByRole('checkbox').first().getAttribute('aria-checked'),'false');
  assert.match(await batch.innerText(),/已經有一筆一樣的/);
  assert.equal(await count(),9);
  await p.keyboard.press('Escape');await batch.waitFor({state:'detached'});
  await chips.filter({hasText:'錢包'}).click();
  assert.equal(await count(),10);
  await p.locator('.le-balance').getByRole('button',{name:'遮住金額'}).click();
  await chips.first().waitFor({state:'detached'});
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('手動重複確認、取消保留輸入、待確認查重及幣別、帳戶、退款、發票區分通過');
});
