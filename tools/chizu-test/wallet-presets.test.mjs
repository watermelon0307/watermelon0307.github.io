import test from 'node:test';
import assert from 'node:assert/strict';
import {presetFields} from '../../chizu/modules/ledger/preset-model.mjs';
import {checkedBackup} from '../../chizu/modules/ledger/restore-model.mjs';
const row={title:'下午茶',category:'food',categoryPath:['飲品','鮮奶茶'],amount:52.95,type:'out',currency:'CNY',
  shop:'日光小店',account:'account_test',reference:'ABC124',invoice:'XX00000001',receipt:'blob_'+'V'.repeat(26),split:{mode:'cash'},note:'個人備註',
  rate:4.52,fee:35,date:'2026-12-08',fixId:'sub_1',to:'account_2'};
test('保留商家、細分類、金額和帳戶，不複製舊對帳資料',()=>{
  const v=presetFields(row);
  assert.equal(v.shop,row.shop);assert.equal(v.currency,'CNY');assert.equal(v.amount,52.95);
  assert.deepEqual(v.categoryPath,row.categoryPath);assert.equal(v.account,row.account);assert.equal(v.to,null);
  for(const key of ['date','fee','rate','invoice','receipt','reference','note','fixId','split'])assert.equal(v[key],undefined,key);
  const x=checkedBackup({items:[{...row,kind:'moneytemplate',id:'moneytemplate_a'}]});
  assert.deepEqual(x.items[0],{...v,kind:'moneytemplate',id:'moneytemplate_a',archived:false});
});
test('範本支援每次自填，轉帳略過分類，拒絕負金額和不合法的帳本',()=>{
  const transfer=presetFields({...row,type:'move',amount:null});
  assert.equal(transfer.amount,null);assert.equal(transfer.to,'account_2');
  assert.equal(transfer.categoryPath,null);assert.equal(transfer.category,null);
  for(const patch of [{amount:0},{amount:-1},{currency:'---'},{bookId:'note_1'},{title:''}]){
    assert.throws(()=>presetFields({...row,...patch}));
  }
});
