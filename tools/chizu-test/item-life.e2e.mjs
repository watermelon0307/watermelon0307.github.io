import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger/items',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(30000);
  const btn=name=>p.getByRole('button',{name,exact:true}).last();
  const field=name=>p.getByRole('textbox',{name,exact:true}).last();
  await btn('加入物品').waitFor();
  await p.evaluate(async()=>{
    const [P,L,{settings},{store},{netPosition}]=await Promise.all(['modules/ledger/possessions','modules/ledger/data',
      'core/settings','core/store','modules/ledger/position'].map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{type:'cash',currency:'CNY',title:'現金',now:2000});
    const first=L.save({title:'第一次買墨水',date:'2026-12-01',account:a.id,amount:100,category:'study'});
    const e=L.save({title:'文具補貨',account:a.id,amount:180,shop:'星河文具',category:'study'});
    const x=P.putItem({title:'深藍墨水',price:100,assessed:45,qty:500,unit:'ml',date:first.date,expenseId:first.id,
      openedOn:'2026-12-03',rack:{group:'文具',stock:100,spot:'櫃子'},warranty:'2026-12-31'});
    P.logUse(x.id,'2026-12-09','寫字');
    Object.assign(window,{P,L,store,e,x,netPosition,a});
    location.hash='#/ledger/items?id='+x.id;
  });
  const life=p.locator('.le-item-life');
  await life.getByText('25 天',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>netPosition().worth.n),1765);
  await btn('記錄用完').click();
  await p.getByText(/用完後會將這件物品的庫存歸零/).waitFor();
  await btn('確認用完').click();
  await btn('修改使用期間').waitFor();
  assert.deepEqual(await p.evaluate(()=>{
    const o=store.get(x.id);
    return [netPosition().worth.n,L.balance(a),o.rack.stock,o.finishedOn,o.assessed,o.uses.length,P.reminders(o).length];
  }),[1720,1720,0,'2026-12-27',null,1,0]);
  await btn('登記回購').click();
  const picker=p.locator('.le-repeat-picker');
  await picker.waitFor();
  assert.equal(await picker.getByText('第一次買墨水').count(),0);
  await picker.getByRole('button',{name:/文具補貨/}).click();
  assert.equal(await field('物品名稱').inputValue(),'深藍墨水');
  assert.equal(await field('購買金額').inputValue(),'180');
  await field('數量或容量').fill('1');
  await field('單位').fill('L');
  await btn('儲存物品').click();
  await life.getByText('¥280',{exact:true}).waitFor();
  await life.getByText('−¥20',{exact:true}).waitFor();
  assert.deepEqual(await p.evaluate(()=>{
    const y=P.items().find(i=>i.id!==x.id);
    return [y.state,y.expenseId===e.id,y.warranty,y.uses?.length||0,y.rack.stock,y.openedOn,L.pick().length,L.balance(a)];
  }),['owned',true,null,0,null,null,2,1720]);
  await btn('記錄開封').click();
  await btn('儲存日期').click();
  await life.getByText('1 天',{exact:true}).waitFor();
  await btn('登記回購').click();await btn('只登記物品').click();
  await field('購買金額').fill('100+50');await btn('儲存物品').click();
  await life.getByText('¥430',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>L.pick().length),2);
  const results=await p.evaluate(async()=>{
    const [{report,reportText},access]=await Promise.all(['reports','ai-access'].map(k=>import('/chizu/modules/ledger/'+k+'.mjs')));
    const asked='回購「深藍墨水」花了多少錢？';
    const output={head:report(asked).heading,finished:report('這個月有哪些物品用完了？').links,
      last:report('上月有哪些空瓶？').links.length,daily:report('「深藍墨水」日均成本').links,
      assistant:reportText(report(asked,{ai:true}))};
    access.shareWithTools(null,false);
    output.after=reportText(report(asked,{ai:true}));
    return output;
  });
  assert.equal(results.head,'回購 2 次 · ¥330');
  assert.equal(results.finished.length,1);
  assert.equal(results.last,0);
  assert.ok(results.daily.some(r=>r.value==='¥4 / 天'));
  assert.match(results.assistant,/深藍墨水/);
  assert.doesNotMatch(results.assistant,/星河文具/);
  assert.doesNotMatch(results.after,/墨水|330/);
  assert.deepEqual(await overflow(p),[]);
  await btn('登記回購').click();
  await p.evaluate(()=>store.update(P.items().find(y=>y.price===150).id,{title:'新名稱'}));
  await p.getByText('物品或隱私設定已變動，請重新開啟。',{exact:true}).waitFor();
  assert.equal(await btn('記一筆支出').count(),0);
  assert.deepEqual(p.errors,[]);
  console.log('開封到用完、估值與庫存、已登記的支出、同規格價格與回購分離、舊分頁保護');
});
