import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(35000);
  await p.locator('.le-wallet').waitFor();
  const before=await p.evaluate(async()=>{
    const [L,{settings},{netPosition},{predict},A]=await Promise.all(['modules/ledger/data','core/settings',
      'modules/ledger/position','modules/ledger/forecast','modules/ledger/accounts'].map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');
    const cash=L.saveAcc(null,{type:'cash',currency:'CNY',title:'旅行現金',now:300});
    const card=L.saveAcc(null,{type:'card',currency:'CNY',title:'銀行卡',close:20,due:10,now:-80});
    L.save({type:'out',currency:'USD',amount:10,account:cash.id,title:'筆記本',date:'2026-09-24'});
    L.save({type:'out',currency:'USD',amount:5,account:card.id,title:'畫紙',date:'2026-09-25'});
    let reason;
    try{L.saveAcc(cash.id,{now:270});}catch(e){reason=e.message;}
    const state=()=>({
      info:L.balanceInfo(cash),past:L.balanceInfo(cash,'2026-09-20'),worth:L.worth(),total:netPosition().worth,
      bill:L.billOf(card).miss,cashflow:predict(30).miss,all:L.pick().length
    });
    window.testRates={cash,card,L,A,state};
    return {reason,...state()};
  });
  const known={plus:300,minus:80,n:220,miss:2},past={amount:300,miss:0};
  assert.deepEqual(before,{reason:'有交易尚未換算，請先補上匯率再調整餘額。',info:{amount:300,miss:1},
    past,worth:known,total:known,bill:1,cashflow:2,all:2});
  await p.locator('.le-balance').getByText(/缺少匯率/).waitFor();
  await p.evaluate(()=>{const {cash,A}=testRates;A.openCheck(cash.id);});
  await p.locator('.cz-sheet').getByText(before.reason,{exact:true}).waitFor();
  assert.deepEqual(await overflow(p),[]);
  await p.keyboard.press('Escape');
  await p.locator('.cz-sheet').waitFor({state:'detached'});
  const after=await p.evaluate(()=>{testRates.L.setRate('USD',7);return testRates.state();});
  const full={plus:230,minus:115,n:115,miss:0};
  assert.deepEqual(after,{info:{amount:230,miss:0},past,worth:full,total:full,bill:0,cashflow:0,all:2});
  assert.doesNotMatch(await p.locator('.le-balance').innerText(),/缺少匯率/);
  await p.evaluate(()=>{const {cash,A}=testRates;A.openCheck(cash.id);});
  await p.locator('.cz-sheet input').first().waitFor();
  console.log('✓ 跨月未換算的現金及卡費會提示，快照估值、現金流及校正依據均能恢復');
});
