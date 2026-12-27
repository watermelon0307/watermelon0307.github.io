import assert from 'node:assert/strict';
import test from 'node:test';
import {chargeDue,cardPayments,timeline} from '../../chizu/modules/ledger/forecast-model.mjs';
test('信用卡依結帳與還款日排入現金流，月底遇短月後仍用原日',()=>{
  const a={close:20,due:10};
  assert.equal(chargeDue(a,'2026-12-20'),'2027-01-10');
  assert.equal(chargeDue(a,'2026-12-21'),'2027-02-10');
  assert.equal(chargeDue({close:20,due:31},'2027-02-01'),'2027-02-28');
  assert.equal(chargeDue({close:31,due:31},'2028-02-29'),'2028-03-31');
  assert.equal(chargeDue({close:20},'2027-01-01'),null);
});
test('卡費預估部分還款、同日退款合併，兩張卡不能交叉抵消',()=>{
  const due=(cardId,v,date='2027-01-10')=>({date,cardId,v});
  const r=cardPayments([due('a',-650),due('b',-180),due('a',-130,'2027-02-10'),due('a',50)],[{repay:'a',v:-120}],'CNY');
  assert.deepEqual(r.map(e=>e.v),[-480,-180,-130]);
  assert.deepEqual(cardPayments([due('a',-600),due('a',-300,'2027-02-10')],[{repay:'a',v:-750}],'CNY').map(e=>e.v),[-150]);
});
test('跨年 30 天推算按不同帳單日期加總，保留逾期與到期日，略過區間外款項',()=>{
  const events=[['2027-01-15',7000],['2026-12-30',-800],['2027-01-10',-1500],['2027-01-05',-1000],['2027-01-27',-3200]].map(([date,v])=>({date,v}));
  const f=timeline({events,start:26150,at:'2026-12-26',days:30,currency:'CNY'});
  assert.equal(f.end,29850);
  assert.equal(f.low.v,22850);
  assert.equal(f.low.date,'2027-01-10');
  assert.equal(f.to,'2027-01-25');assert.equal(f.line.length,31);
  assert.equal(f.in,7000);assert.equal(f.out,3300);
  const g=timeline({events:[...events,{date:'2026-12-23',v:-51.50}],start:26150,at:'2026-12-26',days:30,per:11.5,currency:'CNY'});
  assert.equal(g.end,29453.5);assert.equal(g.line[0].value,26098.5);
});
