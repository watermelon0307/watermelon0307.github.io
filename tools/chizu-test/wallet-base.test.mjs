import test from 'node:test';
import assert from 'node:assert/strict';
import {exchange,validFX,priceContext,pricePlan,rawPlan,savedValue,movement,validDraw} from '../../chizu/modules/ledger/plan-currency.mjs';
import {checkedBackup} from '../../chizu/modules/ledger/restore-model.mjs';

const at='2026-12-27';
const origin=priceContext('TWD'), first=exchange('TWD','CNY',4,{USD:{r:32,at},CNY:{r:4,at},JPY:{r:.2,at}},null,at);
const cny=priceContext('CNY',first.plans,first.rates);
const second=exchange('CNY','JPY',.05,first.rates,first.plans,at);
const jpy=priceContext('JPY',second.plans,second.rates);
const third=exchange('JPY','TWD',5,second.rates,second.plans,at);
const twd=priceContext('TWD',third.plans,third.rates);

test('主要幣別交叉匯率、銀行與規劃匯率分開',()=>{
  assert.equal(first.rates.TWD.r,.25);
  assert.equal(first.rates.CNY,undefined);
  assert.equal(first.rates.USD.r,8);
  assert.equal(second.rates.USD.r,160);
  assert.equal(third.rates.USD.r,32);
  assert.equal(validFX(second.plans),true);
  assert.equal(validFX({...second.plans,rates:{TWD:-3}}),false);
  assert.equal(validFX({...second.plans,rates:{bogus:2}}),false);
  for(const n of [null,'',0,'2.8',NaN,Infinity,-3,Number.MIN_VALUE])assert.throws(()=>exchange('TWD','JPY',n));
  assert.throws(()=>exchange('TWD','QQQ',4));
});

test('原本的月額、必要預留和臨時追加顯示換算，不更改原物件',()=>{
  const p=Object.freeze({kind:'budget',amount:28000,reserve:4000,extra:{'2026-12':{amount:500,note:'交通'}}});
  assert.equal(pricePlan(p,origin),p);
  const view=pricePlan(p,cny);
  assert.equal(rawPlan(view),p);
  assert.deepEqual([view.amount,view.reserve,view.extra['2026-12'].amount],[7000,1000,125]);
  assert.equal(view.extra['2026-12'].note,'交通');
  assert.equal(pricePlan(view,jpy).amount,140000);
  assert.equal(pricePlan(view,twd).amount,28000);
  const changed={...p,amount:7500,amountUnit:'CNY',reserve:10000,reserveUnit:'JPY'};
  assert.equal(pricePlan(changed,twd).amount,30000);
  assert.equal(pricePlan(changed,twd).reserve,2000);
  assert.equal(pricePlan(changed,cny).extra['2026-12'].amount,125);
  assert.equal(pricePlan({kind:'envelope',amount:4000,currency:'TWD'},{...cny,rates:{TWD:{r:1.2}}}).amount,1000);
  assert.equal(pricePlan({kind:'envelope',amount:4000,currency:'KRW'},cny),null);
  assert.equal(pricePlan({kind:'envelope',amount:.01,currency:'CNY'},jpy),null);
});

test('多幣存入取出先加總再取整，原幣零頭可還原',()=>{
  const f={kind:'fund',currency:'CNY',goal:2500.23,logs:[{n:124.01},{n:.01},{n:.01}]};
  assert.equal(savedValue(f,jpy),2481);
  assert.equal(pricePlan(f,jpy).goal,50005);
  assert.equal(savedValue(pricePlan(f,jpy),cny),124.03);
  const mixed={...f,logs:[...f.logs,{n:-3,currency:'JPY'},{n:18,currency:'TWD'}]};
  assert.equal(savedValue(mixed,cny),128.38);
  assert.equal(savedValue(mixed,jpy),2568);
  assert.equal(savedValue({...mixed,logs:[{n:20,currency:'EUR'}]},cny),null);
  assert.equal(pricePlan({...f,goal:200,goalUnit:'TWD'},cny).goal,50);
  assert.deepEqual(f.logs,[{n:124.01},{n:.01},{n:.01}]);
});

test('日圓取清後原幣歸零，原始存入和取出數字完整保留',()=>{
  const f={kind:'fund',currency:'CNY',goal:300,logs:[{n:124.03},{n:20,currency:'TWD'}]};
  const all=savedValue(f,jpy);
  assert.equal(all,2581);
  const take=movement(f,-all,jpy);
  assert.equal(take.n,-2581);
  assert.equal(take.currency,'JPY');
  assert.ok(validDraw(take));
  const cleared={...f,logs:[...f.logs,take]};
  for(const ctx of [jpy,cny,twd])assert.equal(savedValue(cleared,ctx),0);
  const again=movement(cleared,40,cny);
  assert.equal(savedValue({...f,logs:[...cleared.logs,again]},cny),40);
  assert.throws(()=>movement(cleared,-1,cny));
  assert.throws(()=>movement(f,-all-1,jpy));
  assert.throws(()=>movement(f,-1.5,jpy));
  assert.equal(validDraw({...take,drawUnits:[...take.drawUnits,...take.drawUnits]}),false);
  assert.equal(validDraw({...take,n:1}),false);
});

test('還原舊版沿用原幣，拒絕錯誤的規劃匯率、預留金、存錢紀錄與幣別',()=>{
  const b={id:'budget_old',kind:'budget',amount:28000,cat:'all'};
  const old={conf:{'ledger.currency':'CNY'},items:[b]};
  assert.equal(checkedBackup(old).items[0].currency,'CNY');
  const tagged={...old,conf:{...old.conf,'ledger.planFX':first.plans}};
  assert.equal(checkedBackup(tagged).items[0].currency,'TWD');
  assert.equal(checkedBackup({items:[b]}).items[0].currency,'TWD');
  assert.equal(b.currency,undefined);
  for(const patch of [{reserve:-5},{amountUnit:'ZZZ'},{extra:{a:{amount:2,currency:'bad'}}},{amount:0}])
    assert.throws(()=>checkedBackup({items:[{...b,...patch}]}));
  assert.throws(()=>checkedBackup({...old,conf:{'ledger.planFX':first.plans}}));
  assert.throws(()=>checkedBackup({items:[{id:'fund_no',kind:'fund',goal:5,logs:[{n:'20'}]}]}));
});
