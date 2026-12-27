// 舊視窗尚未送出的數字不能在換幣後原樣寫入；另一頁的新預算也不能被覆蓋。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({url,open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'phone'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-wallet');
  await p.evaluate(async()=>{
    const [L,{store,flush},F,B]=await Promise.all(['modules/ledger/data','core/store','modules/ledger/funds','modules/ledger/budget'].map(x=>import('/chizu/'+x+'.mjs')));
    const f=store.create('fund',{title:'旅行',goal:80000,look:'jar',logs:[{n:34000,at:'2026-12-20'}]});
    const b=L.setBudget('all',28000);
    await flush();
    window.w={L,store,F,B,b:b.id,id:f.id};
    F.openFund(f.id);
  });
  const put=p.locator('.le-put');
  const add=n=>put.getByLabel('多少',{exact:true}).fill(String(n));
  const save=()=>put.getByRole('button',{name:'存',exact:true}).click();
  await add(500);
  const q=await p.context().newPage(),errors=[];
  q.on('pageerror',e=>errors.push(e.message));
  q.setDefaultTimeout(30000);
  await q.goto(url+'/chizu/#/ledger');await q.waitForSelector('.le-wallet');
  await q.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    L.changeBase('CNY',4);
  });
  await p.waitForFunction(()=>w.L.base()==='CNY');
  await save();
  await p.getByText('主要幣別已變更，請重新開啟再輸入金額。',{exact:true}).first().waitFor();
  const saved=()=>p.evaluate(()=>[w.L.savedOf(w.store.peek(w.id)),w.store.peek(w.id).logs.length]);
  assert.deepEqual(await saved(),[8500,1]);
  await p.keyboard.press('Escape');await put.waitFor({state:'detached'});
  await p.evaluate(()=>{w.F.openFund(w.id);});
  await add(2.5);await save();
  await p.waitForFunction(()=>w.store.peek(w.id).logs.length===2);
  assert.deepEqual(await saved(),[8502.5,2]);
  assert.match(await p.locator('.le-ls.is-del').innerText(),/TWD 34,000/);
  assert.deepEqual(await overflow(p),[]);
  await p.keyboard.press('Escape');await put.waitFor({state:'detached'});
  await p.evaluate(()=>{w.B.openBudget('all');});
  const budget=p.locator('.le-bud-f');
  await budget.waitFor();
  await q.evaluate(async()=>{
    const [L,{flush}]=await Promise.all(['modules/ledger/data','core/store'].map(x=>import('/chizu/'+x+'.mjs')));
    L.setBudget('all',7900);
    await flush();
  });
  await p.waitForFunction(()=>w.L.budgets().get('all')?.amount===7900);
  await budget.getByRole('button',{name:'拿掉',exact:true}).click();
  await p.getByText('這筆規劃已在別處更新，請重新開啟。',{exact:true}).first().waitFor();
  assert.equal(await p.evaluate(()=>w.L.budgets().get('all').amount),7900);
  await q.close();
  assert.deepEqual(errors,[]);
  assert.deepEqual(p.errors,[]);
  console.log('換幣後阻止舊金額入帳，重開後存入新幣別，另一分頁的預算修改得到保留');
});
