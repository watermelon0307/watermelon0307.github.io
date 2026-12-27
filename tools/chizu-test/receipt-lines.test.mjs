import {test} from 'node:test';
import assert from 'node:assert/strict';
import {receiptFromText} from '../../chizu/modules/ledger/receipt-text.mjs';
import {adjustedLines} from '../../chizu/modules/ledger/receipt-lines.mjs';
import {exactItems} from '../../chizu/modules/ledger/receipt-model.mjs';
const read=(text,base='TWD')=>receiptFromText(text,{today:'2026-12-27',base}).row;
const expected=[{name:'素描本',n:2,amount:90},{name:'橡皮擦',n:1,amount:15}];
test('一張紙本收據的數量、單價和小計都要對上，不把找零算成商品',()=>{
  for(const text of [
    '品名 數量 單價 小計\n素描本 2 45 90\n橡皮擦 1 15 15',
    '商品名稱|單價|數量|金額\n素描本|45|2|90\n橡皮擦|15|1|15',
    '品名 數量 金額\n素描本 2 90\n橡皮擦 1 15',
    '素描本 ２ × ４５ ９０\n橡皮擦 $15',
    '素描本 ×2 90元\n橡皮擦 15元',
    '素描本 2@45 = 90\n橡皮擦 15'
  ]){
    const r=read('星河文具店\n電子發票 AB-12345678\n2026.12.26 16:23\n'+text+'\n總計 NT$105\n現金 200\n找零 95');
    assert.equal(r.amount,105);assert.deepEqual(r.items,expected,text);
    assert.equal(exactItems(r,'TWD'),true);
    assert.equal(r.invoice,'AB12345678');assert.equal(r.time,'16:23');
  }
});
test('含多幣別價格、未核對的折扣或欄位錯位時只保留總額',()=>{
  for(const text of [
    '素描本 USD 90\n橡皮擦 15',
    '素描本 90\n橡皮擦 20',
    '素描本 90\n橡皮擦 25\n折扣 -8',
    '素描本 2 x 15 90\n橡皮擦 15',
    '品名 數量 單價 小計\n素描本 3 20 90\n橡皮擦 1 15 15',
    '品名 數量 單價 小計\n素描本 2 45 90\n橡皮擦 1 15 15\n墨水 1 10',
    '現金 90\n餘額 15','找零 90\n小計 15','折扣 90\n運費 15',
    '會員折抵 90\n手機 15','電話 90\n取件碼 15','Name user@example.test 90\nTotal Tax 15',
    '素描本 90\n橡皮擦 15\n驗證碼 123456','轉帳\n素描本 90\n橡皮擦 15'
  ]){
    const row=read(text+'\n總計 NT$105');
    assert.equal(row.amount,105);assert.equal(row.items,undefined,text);
  }
  assert.equal(read('杯子 120\n書 80\n退款成功\n退款金額 NT$200').items,undefined);
});
test('整單折扣以幣別最小單位分攤，保留原價，不套用已改過總額和幣別的預覽',()=>{
  const r=read('星河文具店\n素描本 2 x 45 90\n橡皮擦 15\n小計 105\n折扣 -10\n實付 NT$95');
  assert.equal(exactItems(r,'TWD'),false);
  assert.deepEqual(adjustedLines(r).map(x=>x.amount),[82,13]);
  assert.deepEqual(r.items,expected);
  for(const change of [{amount:80},{currency:'CNY'},{type:'in'},{transferHint:true},{items:[expected[0]]},{more:true}]){
    assert.equal(adjustedLines({...r,...change}),undefined);
  }
  assert.equal(exactItems({...r,items:adjustedLines(r)},'TWD'),true);
});
test('英文與日文的稅費、正確小數位及外幣符號',()=>{
  const r=read('Star Market\nItem Amount\nTea $2.49\nStationery $5.00\nSubtotal $7.49\nTax $0.31\nTotal USD 7.80');
  assert.equal(r.currency,'USD');
  assert.deepEqual(adjustedLines(r),[{name:'Tea',n:1,amount:2.6},{name:'Stationery',n:1,amount:5.2}]);
  const j=read('さくら書店\n本 ¥600\n鉛筆 ¥120\n小計 ¥720\n消費税 ¥72\n合計 ¥792');
  assert.equal(j.currency,'JPY');assert.deepEqual(adjustedLines(j).map(i=>i.amount),[660,132]);
});

test('頁面被截斷、末行超長或不同的印刷小計，不沿用可疑金額與相片',()=>{
  const part='素描本 90\n橡皮擦 15\n';
  for(const text of [null,'交易成功 NT$105\n'+'備'.repeat(361)+'\n付款失敗',part+'實付 NT$105\n'+'\n'.repeat(300)]){
    const r=receiptFromText(text,{today:'2026-12-27',base:'TWD'});
    assert.equal(r.row,null);assert.equal(r.sensitive,true);
  }
  for(const text of ['小計 180','小計 105\n小計 100','小計 USD 105','小計 105.1','筆 2 x 9 12']){
    const row=read(part+text+'\n實付 NT$105');
    assert.equal(row.amount,105);assert.equal(row.items,undefined);
  }
  const small=read('鉛筆 1\n筆盒 199\n折扣 -199\n實付 NT$1');
  assert.equal(adjustedLines(small),undefined);
  const bad=read('電子發票 AB-12345678\n2026.12.26 16:23\n'+part+'OTP 314159\n實付 NT$105');
  assert.equal(bad.items,undefined);
});
