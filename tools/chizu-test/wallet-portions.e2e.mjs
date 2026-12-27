import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/money.html#/ledger'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async()=>{
    const [{store},{settings},L,F,J]=await Promise.all(['core/store','core/settings','modules/ledger/data','modules/ledger/form','modules/ledger/savings']
      .map(x=>import('/chizu/'+x+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{title:'現金',type:'cash',currency:'CNY',now:2500});
    const b=store.create('lbook',{title:'共同交通',currency:'CNY',members:[{id:'a',name:'小米'},{id:'b',name:'小魚'}],me:'a'});
    const add=(title='車票')=>F.openEntry({bookId:b.id,account:a.id,amount:100,title,currency:'CNY'});
    Object.assign(window,{L,J,store,a,add});
    add();
  });
  const field=name=>p.getByRole('textbox',{name,exact:true});
  const tab=name=>p.getByRole('tab',{name,exact:true});
  const entry=p.locator('.le-add'),save=entry.locator('.le-ok');
  const records=()=>p.evaluate(()=>store.all('expense'));
  await tab('各自金額').click();
  for(const raw of ['−50','5 0','50/0','50.0.0','NT$50']){
    await field('我多少').fill(raw);
    await entry.getByText('請核對分帳金額。').waitFor();
    await save.click();
    assert.ok(await entry.isVisible());
    assert.equal((await records()).length,0,raw);
  }
  await field('我多少').fill('20+30');
  await field('小魚多少').fill('７５－２５');
  await p.getByRole('switch',{name:'多人代墊'}).click();
  await field('我代墊').fill('-60');
  await field('小魚代墊').fill('2×20');
  await entry.getByText('請核對代墊金額。').waitFor();
  await save.click();
  assert.equal((await records()).length,0);
  await field('我代墊').fill('20×3');
  await entry.getByText('付款金額和總額相符').waitFor();
  await save.click();
  await entry.waitFor({state:'hidden'});
  const [e]=await records();
  assert.deepEqual(e.split.parts,{a:50,b:50});
  assert.deepEqual(e.split.payments,{a:60,b:40});
  assert.equal(await p.evaluate(()=>L.balance(a)),2440);

  await p.evaluate(()=>{add('停車費');});
  await tab('按品項').click();
  await field('品項 1 金額').fill('-100');
  await entry.getByText('請核對品項金額。').waitFor();
  await save.click();
  assert.equal((await records()).length,1);
  await field('品項 1 金額').fill('200÷2');
  await entry.getByText('和總額相符',{exact:true}).waitFor();
  await save.click();
  await entry.waitFor({state:'hidden'});
  assert.equal((await records()).find(e=>e.split.mode==='items').split.lines[0].amount,100);
  await p.evaluate(()=>{
    for(const title of ['旅行','學習'])store.create('fund',{title,goal:5000,logs:[]});
    J.openDistribution();
  });
  const apply=p.getByRole('button',{name:'確認分配',exact:true});
  await field('分配總額').fill('¥1,200 + 30');
  await p.getByRole('button',{name:'平均分配',exact:true}).click();
  assert.equal(await field('旅行分配金額').inputValue(),'615');
  await field('旅行分配金額').fill('-615');
  assert.ok(await apply.isDisabled());
  await field('旅行分配金額').fill('¥600+15');
  await field('分配總額').fill('1,2,30');
  assert.ok(await apply.isDisabled());
  await field('分配總額').fill('１，２３０');
  await apply.click();
  await apply.waitFor({state:'hidden'});
  assert.deepEqual(await p.evaluate(()=>L.funds().map(f=>L.savedOf(f))),[615,615]);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('各自金額、按品項、多人代墊與存錢分配會核對完整算式，無效原文不會入帳');
});
