import test from 'node:test';
import assert from 'node:assert/strict';
import {draftPlans,occurrenceIndex,shareCost,perYear,recurringCost,monthlyTarget,manageURL,pricedSum} from '../../chizu/modules/ledger/recurring.mjs';
import {rounded} from '../../chizu/modules/ledger/currencies.mjs';

test('訂閱按原幣分配尾數，首期與未來每期均依相同規則',()=>{
  const s={share:['小心','小茵'],type:'out'};
  assert.equal(shareCost(s,500,'TWD'),167);
  assert.equal(shareCost(s,10.01,'CNY'),3.34);
  assert.equal(shareCost(s,1.003,'KWD'),0.335);
  assert.equal(shareCost({...s,type:'in'},500,'TWD'),500);
  assert.equal(monthlyTarget(20,3,'CNY'),6.67);
  assert.equal(monthlyTarget(20,3,'JPY'),7);
  assert.equal(monthlyTarget(1.02,3,'CNY'),0.34);
});
test('訂閱月均保留原幣精度，分開試用和缺匯率的服務，不先四捨五入',()=>{
  const rows=[{amount:10.99},{amount:129.99,unit:'year'},{amount:10.01,share:['左','右']},
    {trial:true,start:'2026-12-28',amount:50},{currency:'USD',amount:20}];
  const annual=s=>s.currency==='USD'?null:perYear({unit:s.unit||'month'},shareCost(s,s.amount,'CNY'));
  const estimate=(l,T='2026-12-27')=>recurringCost(l,annual,T);
  const r=estimate(rows);
  assert.equal(rounded(r.year,'CNY'),301.95);
  assert.equal(rounded(r.month,'CNY'),25.16);
  assert.equal(r.missing,1);
  assert.equal(r.trials,1);
  assert.equal(rounded(estimate(rows,'2026-12-28').year,'CNY'),901.95);
  assert.deepEqual(estimate(rows.slice(3)),{year:null,month:null,missing:1,trials:1});
  assert.equal(estimate([]).month,0);
  assert.equal(perYear({unit:'week',n:2},5),130);
  assert.deepEqual(pricedSum([1,2,NaN,null],x=>x),{total:3,missing:2});
});
test('管理網址只接受網頁，不儲存含帳密的網址',()=>{
  assert.equal(manageURL('example.org/sub?id=1'),'https://example.org/sub?id=1');
  for(const value of ['mailto:a@b.tw','javascript:void(0)','https://demo:demo@example.org','file:///tmp','invalid url','https:\\example.org',''])assert.equal(manageURL(value),'');
});

test('到期比對不跨帳戶或帳本，不誤將同價項目、退款、分攤和手續費當成本期扣款',()=>{
  const row={date:'2026-12-27',title:'雲端空間',currency:'CNY',type:'out',amount:35.05,account:'aa'};
  const plan={...row,next:row.date,title:'云端 空间'};
  const shop={...row,title:'年費',shop:'雲端空間'};
  const other=[{bookId:'bb'},{account:'cc'},{currency:'USD'},{date:'2026-12-26'},{type:'in'},{title:'音樂'},
    {amount:35},{feeFor:'ee'},{fixId:'ss'},{refundOf:'zz'},{incomeFeeFor:'qq'},{processed:true},
    {archived:true},{locked:true},{deletedAt:'2026-12-27'},{claim:'xx'},{split:{}}].map(x=>({...row,...x}));
  const find=occurrenceIndex([...other,row,shop],'CNY');
  assert.deepEqual(find(plan,35.05),[row,shop]);
  assert.deepEqual(find({...plan,share:['a']},35.05),[]);
  assert.deepEqual(find({...plan,title:''},35.05),[]);
  assert.deepEqual(find({...plan,type:'move'},35.05),[]);
  assert.deepEqual(find(plan,100),[]);
  assert.equal(perYear({unit:'day',n:5},20),1460);
  const costs=recurringCost([{start:'2026-12-27',end:'2026-12-27'}],()=>500,'2026-12-27');
  assert.deepEqual(costs,{year:0,month:0,missing:0,trials:0});
});

test('同名同價的多筆草稿或多筆安排要擋住批次，不任選第一筆配對',()=>{
  const entry={id:'r',type:'out',date:'2026-12-27',title:'公車票',amount:100};
  const sub={...entry,id:'s',next:entry.date};
  const pair=(rows,plans)=>draftPlans(rows,plans,'CNY',s=>s.amount);
  assert.equal(pair([entry],[sub]).get('r'),sub);
  assert.equal(pair([entry],[sub,{...sub,id:'t'}]).get('r'),null);
  assert.deepEqual([...pair([entry,{...entry,id:'x'}],[sub])],[['r',null],['x',null]]);
  assert.equal(pair([entry],[{...sub,amount:90}]).size,0);
});
