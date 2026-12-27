import test from 'node:test';
import assert from 'node:assert/strict';
import {captured,crossAccount,freezePosting,validPosting,postingIndex} from '../../chizu/modules/ledger/posting.mjs';
import {compareDrafts} from '../../chizu/modules/ledger/review-model.mjs';
import {parseRate} from '../../chizu/modules/ledger/calc.mjs';

const entry={id:'a1',type:'out',currency:'CNY',amount:70,date:'2026-12-26',shop:'文具店',account:'usd'};
const bank={id:'usd',currency:'USD'};
const charge={from:'CNY',currency:'USD',paid:70,amount:10};
const previous={...entry,posting:charge};
const line={...entry,id:'b1',currency:'USD',amount:10};
test('外幣入帳使用已付款的金額，改標籤不重算，轉帳及點數不套用',()=>{
  assert.deepEqual(freezePosting(entry,bank,70,null,(_,n)=>n/7),charge);
  assert.equal(freezePosting({...entry,note:'附註'},bank,70,previous,(_,n)=>n/8),charge);
  assert.deepEqual(freezePosting({...entry,split:{}},bank,35,previous,(_,n)=>n/8),{...charge,paid:35,amount:4.38});
  assert.equal(captured(previous,bank,35),null);
  assert.equal(captured(previous,bank,70),10);
  assert.equal(freezePosting(entry,bank,70,null,()=>null),null);
  assert.equal(crossAccount({...entry,type:'move'},bank),false);
  assert.equal(crossAccount(entry,{...bank,currency:'pt:點'}),false);
  assert.equal(crossAccount(entry,{...bank,currency:'CNY'}),false);
  assert.equal(crossAccount(entry,bank,0),false);
  for(const patch of [{paid:12},{amount:-2},{amount:1.212},{currency:'XXX'},{from:'USD'},{exact:'bad'},{exact:true,amount:0}]){
    assert.equal(validPosting(entry,{...charge,...patch}),false);
  }
});
test('匯入流水需符合帳戶、幣別、收支方向及商家，識別資訊相異不可合併',()=>{
  const index=postingIndex([previous]);
  assert.deepEqual(index(line),[previous]);
  for(const patch of [{bookId:'trip'},{account:'else'},{type:'in'},{currency:'TWD'},{date:'2026-12-27'},
    {shop:'書店'},{refundOf:'external'},{amount:11}])assert.deepEqual(index({...line,...patch}),[]);
  const named=postingIndex([{...previous,reference:'AB'}]);
  assert.deepEqual(named({...line,reference:'BC'}),[]);
  assert.equal(named({...line,reference:'AB',shop:'其他'}).length,1);
  const result=compareDrafts([line],[previous,{...previous,id:'a2'}]).get(line.id);
  assert.equal(result.options.length,2);
  assert.equal(result.match,undefined);
  assert.equal(compareDrafts([line],Array.from({length:81},(_,id)=>({...previous,id}))).get(line.id).state,'check');
});
test('外幣匯率正規化保留正數、拒絕輸入錯誤，空白為參考匯率',()=>{
  for(const value of ['-1','0','1.2.3','1e5','1,2','-0.5','Infinity','1. 5','３４美金','1000000001']){
    assert.ok(Number.isNaN(parseRate(value)),value);
  }
  assert.equal(parseRate('７．２'),7.2);
  assert.equal(parseRate(' .000002 '),.000002);
  assert.equal(parseRate(' '),null);
});
