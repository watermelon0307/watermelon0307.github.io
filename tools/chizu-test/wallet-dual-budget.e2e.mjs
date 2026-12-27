import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(35000);
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async()=>{
    const [L,{store},{settings}]=await Promise.all(['modules/ledger/data','core/store','core/settings']
      .map(path=>import('/chizu/'+path+'.mjs')));
    L.changeBase('CNY');
    const card=L.saveAcc(null,{type:'cash',title:'日常開支',now:10000});
    const tx=L.save({account:card.id,title:'買書',type:'out',amount:5260,category:'learn'});
    const a=L.setBudget('all',7000);
    L.setBudget('food',1300);
    L.setRate('TWD',.25);
    const b=store.create('budget',{cat:'all',amount:36000,currency:'TWD',reserve:2400,
      extra:{'2026-12':{amount:100,note:'買原文書'}}});
    window.duo={L,store,settings,a,b,tx};
  });
  const review=p.locator('.le-budget-link').filter({hasText:'核對重複預算'});
  const see=p.locator('.le-repeat-budget').getByRole('button',{name:/整個月的預算/});
  const panel=p.locator('.le-pick-budget');
  const keep=panel.getByRole('button',{name:'保留這份預算'});
  const choose=()=>panel.locator('label').filter({hasText:'¥7,000'}).click();
  await review.waitFor();
  assert.doesNotMatch(await review.innerText(),/日均|剩餘/);
  assert.deepEqual(await p.evaluate(()=>{
    const {L}=duo;
    let blocked=false;
    try{L.setBudget('all',8500);}catch(e){blocked=/核對/.test(e.message);}
    return [blocked,L.budgetOf('all'),L.budgetOf('food').amount];
  }),[true,null,1300]);
  await review.click();
  await see.click();
  await panel.waitFor();
  assert.ok(await keep.isDisabled());
  for(const text of ['¥7,000','36,000','¥9,000','2,400','買原文書'])assert.ok((await panel.innerText()).includes(text));
  assert.deepEqual(await overflow(p),[]);
  const cancel=async()=>{
    await panel.getByRole('button',{name:'取消'}).click();
    await panel.waitFor({state:'detached'});
  };
  await choose();await cancel();
  await see.click();await choose();
  await p.evaluate(()=>duo.store.update(duo.b.id,{amount:35000}));
  await keep.click();
  await p.getByText('這筆規劃已在別處更新，請重新開啟。',{exact:true}).waitFor();
  await cancel();await see.click();await choose();await keep.click();
  await panel.waitFor({state:'detached'});
  const totals=()=>p.evaluate(()=>{
    const {L,store,a,b,tx}=duo,plan=L.budgetOf('all');
    return [plan?.amount,plan?.left,plan?.daily,!!store.peek(a.id).deletedAt,!!store.peek(b.id).deletedAt,
      store.peek(tx.id)===tx,L.budgetOf('food').amount];
  });
  assert.deepEqual(await totals(),[7000,1740,348,false,true,true,1300]);
  assert.equal(await p.evaluate(()=>duo.store.undo()),'核對重複預算');
  assert.deepEqual(await totals(),[undefined,undefined,undefined,false,false,true,1300]);
  await see.click();await choose();await keep.click();await panel.waitFor({state:'detached'});
  await p.evaluate(()=>{duo.L.setBudget('all',8000);location.hash='#/ledger/recycle';});
  assert.deepEqual(await totals(),[8000,2740,548,false,true,true,1300]);
  await p.locator('.le-recycle .le-row').filter({hasText:'35,000'}).getByRole('button',{name:'放回錢包'}).click();
  await p.evaluate(()=>location.hash='#/ledger');
  await review.waitFor();
  assert.deepEqual(p.errors,[]);
  console.log('個別建立的同類預算可核對、過期選擇失效、餘額與編輯一致、復原及回收站通過');
});
