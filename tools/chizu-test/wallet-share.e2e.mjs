import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async ({open})=>{
  const size='phone',p=await open({size,path:'/chizu/#/ledger'});
  const shot=async()=>assert.deepEqual(await overflow(p),[]);
  p.setDefaultTimeout(90000);
  const button=(name,root=p)=>root.getByRole('button',{name,exact:true});
  const amount=(name,x)=>p.getByRole('textbox',{name,exact:true}).fill(x);
  const db=fn=>p.evaluate(`Promise.all(['core/store','modules/ledger/data','modules/ledger/split','modules/ledger/books','modules/ledger/form'].map(f=>import('/chizu/'+f+'.mjs'))).then(([{store:S},L,P,B,F])=>(${fn})({S,L,P,B,F}))`);
  await p.waitForSelector('.le-wallet');
  await db(({S,L,F})=>{
    const a=L.saveAcc(null,{title:'現金',type:'cash',now:3000});
    const b=S.create('lbook',{title:'旅行飲食',currency:'TWD',members:[{id:'a',name:'小米'},{id:'b',name:'小魚'},{id:'c',name:'怡怡'}],me:'a'});
    location.hash='#/ledger/book/'+b.id;
  });
  await p.waitForSelector('.le-bookmark');await button('記一筆').first().click();
  if(size==='phone'){
    for(const n of '300')await button(n,p.getByRole('group',{name:'數字鍵'})).click();
  }else await amount('金額','300');
  await p.getByRole('tab',{name:'按品項'}).click();
  await amount('品項 1 名稱','草莓蛋糕');await amount('品項 1 金額','120');
  await button('怡怡',p.locator('.le-parties').first()).click();
  await button('加品項').click();await amount('品項 2 名稱','奶油燉飯');
  await button('小魚',p.locator('.le-parties').last()).click();
  await p.locator('.le-parties').last().scrollIntoViewIfNeeded();await shot('parts');
  await p.getByRole('switch',{name:'多人代墊'}).click();await amount('我代墊','180');await amount('怡怡代墊','120');
  await p.locator('.le-distribute').last().scrollIntoViewIfNeeded();await shot('paid');
  await button('記下來').last().click();await p.waitForSelector('.le-pay-h',{state:'hidden'});
  await p.waitForSelector('.le-row');await shot();
  const result=await db(({S,L,B,P})=>{
    const b=S.all('lbook')[0], a=S.all('account')[0], e=S.all('expense')[0];
    const ex=B.cleanBook(B.packBook(b.id,'edit')), bal=L.balance(a), out=L.total(L.pick()).out;
    const {net}=P.balances(ex.list);
    const refund=L.refund(e,{amount:100});
    const all=B.cleanBook(B.packBook(b.id,'edit')).list;
    return {bal,out,net:[...net].sort(),mine:P.mine(e),account:e.account,pay:P.paidAmount(e),row:ex.list[0],refund:[L.total(L.pick()).out,L.balance(a)],n:all.length};
  });
  assert.equal(result.bal,2820,JSON.stringify(result));assert.equal(result.pay,180);
  assert.deepEqual(result.net,[['a',30],['b',-60],['c',30]]);
  assert.equal(result.out,150);assert.equal(result.row.split.lines[1].name,'奶油燉飯');
  assert.deepEqual(result.refund,[100,2880]);assert.equal(result.n,2);
  assert.deepEqual(p.errors,[]);
});
