// 兩台裝置在同一秒改動。交換前保留本機金額、帳戶和憑證，核對時分別選擇。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

const options={path:'/chizu/money.html#/ledger/books',size:'small',fixedTime:'2026-12-27T10:00:00+08:00'};
await withBrowser(async({open})=>{
  const a=await open(options),b=await open({...options,dark:true});
  for(const p of [a,b]){
    p.setDefaultTimeout(30000);
    await p.getByRole('button',{name:'匯入別人給的',exact:true}).waitFor();
    assert.equal(await p.getByRole('button',{name:'開一本',exact:true}).count(),1);
  }
  const seed=await a.evaluate(async()=>{
    const [{store:s},F,L]=await Promise.all(['core/store','modules/ledger/book-exchange','modules/ledger/data'].map(n=>import('/chizu/'+n+'.mjs')));
    const b=s.create('lbook',{title:'海邊散步',currency:'CNY',me:'a',members:[{id:'a',name:'沐'},{id:'b',name:'晴'}],access:{b:'edit'}});
    const cash=L.saveAcc(null,{title:'私人帳戶',type:'cash',currency:'CNY',now:500});
    const row=(title,amount)=>s.create('expense',{type:'out',title,amount,currency:'CNY',category:'move',bookId:b.id,date:'2026-12-26',
      split:{mode:'even',parts:{a:1,b:1}},payer:'a',account:cash.id,receipt:'blob_mine',checked:{[cash.id]:true}});
    const ticket=row('海岸線車票',70),bike=row('單車租金',80),post=row('風景明信片',26);
    const pack=F.packBook(b.id,'edit','b');
    s.update(ticket.id,{amount:90});s.update(bike.id,{amount:100});s.update(post.id,{amount:30});
    location.hash='#/ledger/book/'+b.id;
    return {pack,cash:cash.id,ticket:ticket.id,bike:bike.id,post:post.id};
  });
  assert.doesNotMatch(JSON.stringify(seed.pack),/私人帳戶|blob_mine|account_/);
  const changed=await b.evaluate(async seed=>{
    const [{store:s},F]=await Promise.all(['core/store','modules/ledger/book-exchange'].map(n=>import('/chizu/'+n+'.mjs')));
    const x=F.cleanBook(seed.pack);
    F.mergeBook(x,'b');
    s.update(seed.ticket,{amount:120,note:'含回程車票'});
    s.remove([seed.bike,seed.post]);
    return F.packBook(x.id,'edit','a');
  },seed);
  const [chooser]=await Promise.all([a.waitForEvent('filechooser'),a.getByRole('button',{name:'匯入更新',exact:true}).first().click()]);
  await chooser.setFiles({name:'海邊散步.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(changed))});
  const preview=a.locator('.le-exchange'),diff=preview.locator('.le-book-diffs');
  await diff.waitFor();
  const state=()=>a.evaluate(async()=> (await import('/chizu/core/store.mjs')).store.all('expense'));
  assert.equal(await diff.locator('article').count(),3);
  assert.equal(await diff.locator('button[aria-pressed=true]').filter({hasText:'保留本機'}).count(),3);
  assert.doesNotMatch(await preview.innerText(),/私人帳戶|blob_mine|account_/);
  assert.match(await preview.innerText(),/修改 0 筆、移到回收站 0 筆/);
  await diff.getByRole('button',{name:'使用對方版本'}).click();
  await diff.locator('article').filter({hasText:'單車租金'}).getByText('同意移除').click();
  assert.match(await preview.innerText(),/修改 1 筆、移到回收站 1 筆/);
  assert.deepEqual((await state()).map(e=>e.amount).sort((x,y)=>x-y),[30,90,100]);
  assert.deepEqual(await overflow(a),[]);
  await preview.getByRole('button',{name:'確認匯入'}).click();
  await preview.waitFor({state:'detached'});
  const end=await state(),ticket=end.find(e=>e.id===seed.ticket);
  assert.equal(end.length,2);assert.equal(ticket.amount,120);assert.equal(ticket.note,'含回程車票');
  assert.equal(ticket.account,seed.cash);assert.equal(ticket.receipt,'blob_mine');assert.ok(!ticket.checked);
  assert.equal(end.find(e=>e.id===seed.post).amount,30);
  assert.ok(!end.some(e=>e.id===seed.bike));
  const repeated=await a.evaluate(async file=>{
    const F=await import('/chizu/modules/ledger/book-exchange.mjs');
    const plan=F.exchangePlan(F.cleanBook(file),'a');
    return [plan.change.length,plan.conflicts.length,plan.remove.length];
  },changed);
  assert.deepEqual(repeated,[0,1,0]);
  for(const p of [a,b])assert.deepEqual(p.errors,[]);
});
