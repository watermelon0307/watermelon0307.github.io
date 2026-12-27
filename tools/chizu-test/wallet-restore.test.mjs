import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedBackup} from '../../chizu/modules/ledger/restore-model.mjs';

const account={kind:'account',id:'account_123',type:'bank',start:54,title:'日常',bank:{last4:'0001',password:'discard'}};
const expense={kind:'expense',id:'expense_20261227_2',type:'out',date:'2026-12-27',amount:1,currency:'CNY',title:'車票'};
test('備份先核對全批金額、日期、類別與主幣，杜絕半筆還原',()=>{
  const original=JSON.stringify([account,expense]);
  for(const patch of [{date:'2026-02-29'},{currency:'偽幣'},{amount:'10'},{amount:-10},{amount:Infinity},{rate:-1},{type:'other'},
    {id:'account_999'},{tags:[{}]},{title:{}},{updatedAt:'x'}]){
    assert.throws(()=>checkedBackup({items:[account,{...expense,...patch}]}),/尚未寫入/);
  }
  for(const patch of [{start:'1'},{start:NaN},{due:32},{type:'unknown'}])
    assert.throws(()=>checkedBackup({items:[{...account,...patch}]}),/尚未寫入/);
  for(const conf of [{'ledger.first':29},{'ledger.rates':{CNY:{r:'5'}}},{'ledger.cats':{in:{}}},{'ledger.currency':'pt:虹幣'}])
    assert.throws(()=>checkedBackup({items:[account,expense],conf}),/設定有誤/);
  assert.throws(()=>checkedBackup({items:[expense,expense]}),/重複/);
  assert.equal(JSON.stringify([account,expense]),original);
});
test('舊備份保留可用的帳戶和交易參照，略過敏感欄位與權限設定',()=>{
  const refund={...expense,id:'expense_02',type:'in',refundOf:expense.id,reference:'A12345678901234',payment:{otp:'discard'},currency:'pt:桌遊'};
  const result=checkedBackup({v:1,items:[account,expense,refund],conf:{'ledger.rates':{CNY:{r:4.5}},'ledger.currency':'TWD','ledger.aiBooks':['*']}});
  assert.equal(result.items[2].reference,refund.reference);
  assert.equal(result.items[0].bank.last4,'0001');
  assert.doesNotMatch(JSON.stringify(result),/discard|aiBooks/);
  assert.equal(result.conf['ledger.rates'].CNY.r,4.5);
});

test('每一種錢包帳戶和固定收支的識別碼都可以備份',async()=>{
  const {ACC}=await import('../../chizu/modules/ledger/account-fields.mjs');
  const items=ACC.map(({id})=>({...account,id:'account_'+id,type:id,bank:null}));
  const scheduled={...expense,id:'expense_AWX94XXBXF_20261227'};
  const sub={...expense,kind:'sub',id:'sub_01',every:{unit:'month',n:1},start:expense.date};
  const data=checkedBackup({items:[...items,scheduled,sub]});
  assert.deepEqual(data.items.map(o=>o.type),[...ACC.map(a=>a.id),'out','out']);
});
