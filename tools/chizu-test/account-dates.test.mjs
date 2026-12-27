import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accountDay,atAccount,byAccountDay} from '../../chizu/modules/ledger/account-dates.mjs';

const cross={type:'move',date:'2026-12-31',targetDate:'2027-01-02',account:'a',to:'b'};
const cash={type:'in',date:'2027-01-01',account:'b'};
test('同一筆轉帳的查詢日期依帳戶而定，總帳保留原日期及物件',()=>{
  assert.equal(accountDay(cross),cross.date);
  assert.equal(accountDay(cross,'a'),cross.date);
  assert.equal(accountDay(cross,'b'),cross.targetDate);
  assert.equal(accountDay({...cross,type:'out'},'b'),cross.date);
  assert.equal(accountDay({...cross,targetDate:null},'b'),cross.date);
  assert.deepEqual([cross,cash].sort(byAccountDay('b')),[cross,cash]);
  assert.deepEqual([cross,cash].sort(byAccountDay(null)),[cash,cross]);
});
test('帳戶索引每份快照只掃一次，調整、移除和自行轉入不同帳戶的歷史交易不會沿用舊結果',()=>{
  const source=[cross,cash];
  assert.deepEqual(atAccount(source,'a'),[cross]);
  assert.deepEqual(atAccount(source,'b'),source);
  assert.equal(atAccount(source,'b'),atAccount(source,'b'));
  assert.equal(atAccount(source,'b')[0],cross);
  const changed=[{...cross,to:'c'}];
  assert.deepEqual(atAccount(changed,'b'),[]);
  assert.deepEqual(atAccount(changed,'c'),changed);
  const old=[{...cross,to:'a'}];
  assert.equal(atAccount(old,'a').length,1);
});
