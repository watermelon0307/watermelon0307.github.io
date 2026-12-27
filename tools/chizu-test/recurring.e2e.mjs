import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/fixed?t=sub',size:'small',fixedTime:'2026-12-27T13:20:00+08:00'});
  p.setDefaultTimeout(30000);
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).last();
  const sum=p.locator('.le-sum').first(),one=p.locator('.le-one');
  await p.getByText('還沒有訂閱',{exact:true}).first().waitFor();
  const values=await p.evaluate(async()=>{
    const [{settings},{store},L,R,A]=await Promise.all(['/core/settings','/core/store','/modules/ledger/data',
      '/modules/ledger/tools','/modules/ledger/analytics'].map(n=>import('/chizu'+n+'.mjs')));
    settings.set('ledger.currency','CNY');
    const mk=(title,amount,more={})=>L.saveSub(null,{as:'sub',type:'out',title,amount,currency:'CNY',
      every:{unit:'month',n:1},grp:'media',start:'2026-12-27',...more});
    mk('音樂',10.99,{alt:{unit:'year',amount:131.87}});
    mk('雲端',129.99,{grp:'cloud',start:'2026-12-31',every:{unit:'year',n:1}});
    const family=mk('三人會員',10.01,{share:['左','右']});
    mk('試用',50,{grp:'game',trial:true,start:'2026-12-28'});
    mk('海外會員',20,{currency:'USD',grp:'soft'});
    const tool=R.ledgerTools.find(x=>x.name==='list_recurring');
    const message=(await tool.run({kind:'sub'})).message;
    const forecast=A.analyze('sub_year');
    const entry=L.settle(family.id);
    return {id:family.id,message,forecast:forecast.lines[0].values.map(n=>typeof n==='number'?L.round(n):n),
      charged:L.mine(entry),cost:L.myPart(store.peek(family.id)),total:L.total([entry]).out};
  });
  assert.match(values.message,/25\.16/);
  assert.match(values.message,/1 筆缺匯率/);
  assert.deepEqual(values.forecast,['已換算',75.16,901.95]);
  assert.deepEqual([values.charged,values.cost,values.total],[3.34,3.34,3.34]);
  assert.match(await sum.innerText(),/25\.16/);
  assert.match(await sum.innerText(),/301\.95/);
  assert.match(await sum.innerText(),/1 個外幣/);
  assert.equal(await p.locator('.le-day').filter({hasText:'試用'}).count(),1);
  assert.match(await p.locator('.le-day').filter({hasText:'海外會員'}).innerText(),/待核對匯率/);
  assert.doesNotMatch(await p.locator('.le-gbar').innerText(),/遊戲|軟體/);
  assert.match(await p.locator('.le-main').first().innerText(),/一年省 ¥0\.01/);
  assert.deepEqual(await overflow(p),[]);
  const amount=p.locator('.le-renewal .le-grid-amount').filter({hasText:/129\.99/}).first();
  await p.evaluate(()=>{document.documentElement.style.fontSize='130%';});
  await p.locator('.le-grid-amount[data-fit=count], .le-grid-amount[data-fit=dot]').first().waitFor();
  assert.match(await amount.getAttribute('title'),/129\.99/);
  assert.equal(await sum.locator('b').first().evaluate(el=>el.offsetHeight<parseFloat(getComputedStyle(el).lineHeight)*1.5),true);
  assert.deepEqual(await overflow(p),[]);
  const selected=amount.locator('..');
  await selected.click();
  await p.locator('.le-pay-h').getByText('看整月',{exact:true}).first().waitFor();
  assert.equal(await p.locator('.le-renewal button.le-row').count(),1);
  assert.match(await p.locator('.le-renewal button.le-row').innerText(),/129\.99/);
  await btn('看整月').click();
  await p.evaluate(()=>{document.documentElement.style.fontSize='';});
  await p.locator('.le-renewal button.le-row').filter({hasText:'三人會員'}).first().click();
  assert.match(await one.innerText(),/我出 ¥3\.34/);
  assert.match(await one.innerText(),/10\.01/);
  await btn('取消訂閱',one).click();
  await btn('我已經取消了').waitFor();
  await p.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.update(id,{title:'改名後的會員'}),values.id);
  await btn('我已經取消了').click();
  await p.getByText('這期帳單已變動，請重新確認。').first().waitFor();
  assert.equal(await p.evaluate(async id=>!!(await import('/chizu/core/store.mjs')).store.peek(id).ended,values.id),false);
  assert.deepEqual(p.errors,[]);
  console.log('訂閱月年均價、試用、缺匯率、價格比較、分攤尾數及變動後重新核對通過');
});
