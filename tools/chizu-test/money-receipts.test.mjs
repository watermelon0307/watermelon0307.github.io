import assert from 'node:assert/strict';
import {test} from 'node:test';
import {receiptGroups,exactItems} from '../../chizu/modules/ledger/receipt-model.mjs';
const opt={today:'2026-12-27',base:'TWD',guess:(s,type)=>type};
test('收據依圖號歸位，無法核對的項目不放到其他收據',()=>{
  const {groups,skipped}=receiptGroups({rows:[
    {page:2,title:'第二張',amount:'19.86',currency:'rmb',date:'2025-02-29',time:'25:40',items:[null]},
    null,{amount:12},{page:3,amount:10},{page:2,amount:-20},{page:2,amount:1e13},{page:1,amount:true},
    {page:1,title:'卡片 1234 0000 5555 5555',amount:'40',currency:'TWD',date:'2025-09-10',time:'23:58',
      shop:'店名',items:[{name:'卡片 1234000055555555',amount:20},{name:'便利貼',amount:'20'}]}
  ]},2,opt);
  assert.equal(skipped,6);
  assert.equal(groups[1][0].date,opt.today);
  assert.equal(groups[1][0].currency,'CNY');
  assert.equal(groups[1][0].time,null);
  assert.doesNotMatch(JSON.stringify(groups),/5555/);
  assert.equal(groups[0][0].date,'2025-09-10');
  assert.equal(groups[0][0].time,'23:58');
  assert.ok(exactItems(groups[0][0],'TWD'));
  assert.equal(receiptGroups({rows:[{amount:30}]},1,opt).groups[0][0].amount,30);
});
test('拆記免費贈品不產生零元支出，缺少品項、折扣與實付差額時按原總額保存',()=>{
  const r={type:'out',amount:105,items:[{amount:55},{amount:50},{amount:0}]};
  assert.ok(exactItems(r,'TWD'));
  assert.ok(!exactItems({...r,amount:100},'TWD'));
  assert.ok(!exactItems({...r,more:2},'TWD'));
  assert.ok(!exactItems({...r,type:'in'},'TWD'));
});
