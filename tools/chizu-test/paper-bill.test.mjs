import assert from 'node:assert/strict';
import test from 'node:test';
import {paperFields,paperPayments} from '../../chizu/modules/ledger/paper-bill.mjs';
import {compareDrafts} from '../../chizu/modules/ledger/review-model.mjs';
import {duplicates} from '../../chizu/modules/ledger/questions.mjs';

const t={type:'out',date:'2026-12-26',account:'cash',shop:'文具店',currency:'USD',amount:1.1};
const part={...t,paperKey:'paper_'+'A'.repeat(26),paperCount:2,invoice:'QA12345678',category:'study'};
const items=[{...part,id:'e1',title:'鉛筆',amount:.8},{...part,id:'e2',title:'筆芯',amount:.3}];
const state=(e,list)=>compareDrafts([{...t,id:'d',...e}],list).get('d');
test('一張收據由不同批次確認的品項仍為同一筆付款，重複匯入另一張同號收據仍提醒',()=>{
  assert.deepEqual(duplicates(items),[]);
  assert.equal(duplicates([...items,{...t,invoice:part.invoice}]).length,1);
  assert.equal(duplicates([{...items[0],paperKey:'invalid'},items[1]]).length,1);
  assert.deepEqual(paperFields({paperKey:part.paperKey,paperCount:201,type:'out'}),{});
  assert.equal(state({...items[1],id:'d'},[items[0]]).state,'ready');
  assert.deepEqual([...compareDrafts(items,[]).values()].map(x=>x.state),['ready','ready']);
  const repeat=state({invoice:part.invoice,shop:'其他寫法'},items);
  assert.equal(repeat.state,'repeat');
  assert.deepEqual(repeat.papers.get(repeat.match),{records:items,amount:1.1});
  const same=state({shop:'',title:'文具店'},items);
  assert.equal(same.state,'repeat');
  assert.equal(same.papers.get(same.match).records.length,2);
});
test('缺漏、不同帳本、不同日期、不同帳戶與其他幣別不合併，候選超過一筆要選擇',()=>{
  for(const change of [{id:'e1'},{date:'2026-12-25'},{account:null},{bookId:'other'},{currency:'JPY'},
      {split:{}},{amount:-1},{invoice:'BB12345678'},{paperCount:1},{shop:'別家'}]){
    assert.equal(paperPayments([items[0],{...items[1],...change}]).size,0);
  }
  assert.equal(paperPayments([items[0]]).size,0);
  for(const change of [{shop:'隔壁店'},{invoice:'BB12345678'},{date:'2026-12-27'},{account:'other'},{currency:'CNY'},
      {type:'in'},{amount:1.11},{bookId:'other'},{transferHint:true}]){
    assert.equal(state(change,items).papers,undefined);
  }
  const options=state({},[...items,{...t,id:'e3'}]);
  assert.equal(options.match,undefined);
  assert.equal(options.options.length,2);
  assert.equal(options.papers.size,1);
});
