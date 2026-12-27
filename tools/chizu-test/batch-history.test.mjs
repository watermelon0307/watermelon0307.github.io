import test from 'node:test';
import assert from 'node:assert/strict';
import {batchProtection,undoable} from '../../chizu/modules/ledger/link-refunds.mjs';

const record=(id,data={})=>({id,batchId:'b1',version:1,...data});

test('整組保留不能單獨移除的轉帳手續費，先後順序不影響連帶保護',()=>{
  const move=record('move'),fee=record('fee',{feeFor:'move'}),refund=record('refund',{refundOf:'fee'});
  const list=[move,fee,refund];
  assert.ok(list.every(undoable(list)));
  const pin=rows=>batchProtection(rows,{days:[{stories:[{id:refund.id}]}]});
  assert.ok(list.every(pin(list)));
  assert.ok(list.every(pin([...list].reverse())));
  const order=batchProtection(list,{items:[{expenseId:move.id}]});
  assert.equal(order(move),'已連結物品');
  assert.equal(order(fee),'保留原交易的手續費');
  assert.equal(order(refund),'');
});

test('另外新增的銀行費用、退款、待確認項目和訂單都會保留原交易',()=>{
  for(const key of ['feeFor','incomeFeeFor','bankFeeFor','refundOf']){
    const item=record('e'),fee=record('g',{[key]:'e',batchId:null});
    assert.equal(undoable([item,fee])(item),false);
    assert.ok(batchProtection([item],{drafts:[fee]})(item));
    assert.ok(batchProtection([item,record('g',{[key]:'e',version:2})])(item));
  }
  const item=record('e');
  assert.equal(batchProtection([item],{orders:[{expenseId:'e'}]})(item),'已連結訂單');
  assert.equal(batchProtection([item],{canEdit:()=>false})(item),'帳本無法修改');
  const claim=record('x',{claim:{amount:20}});
  assert.equal(batchProtection([claim])(claim),'已連結報銷');
});

test('保護傳遞到同一批的所有相依項目，異常的循環不會卡住',()=>{
  const list=[record('a',{bankFeeFor:'b'}),record('b',{feeFor:'a',version:2}),record('c')];
  const protectedBy=batchProtection(list);
  assert.deepEqual(list.map(e=>!!protectedBy(e)),[true,true,false]);
});
