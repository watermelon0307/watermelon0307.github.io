import {test} from 'node:test';
import assert from 'node:assert/strict';
import {balanceInput,moneyValue,solve} from '../../chizu/modules/ledger/calc.mjs';

test('餘額的負號與減法、千位分隔、全形數字及不同幣別的精度',()=>{
  for(const [text,precision,n] of [
    ['100-20',0,80],[' −1500 + 500 ',0,-1000],['1,250 − 100 × 5',2,750],['-25*4+6÷2',2,-97],
    ['NT$3,000',0,3000],['US$1,001.50',2,1001.5],['￥３００－５０',2,250],['0',0,0],['.8',2,.8],
    ['6/7',3,.857],['1.007',3,1.007],['125.00',0,125],[' ',2,null]
  ])assert.equal(balanceInput(text,precision),n,text);
});
test('格式不明、不完整或超限的數字不能當作餘額校正',()=>{
  for(const text of ['1,25','20+','100--20','+-1','1e5','-','-  ','1.5.0','3/0','120元-5枚','1.001',
    '0.01.','200 300','NaN','3***2','1000000000001','999999999999+2','1 2 3','1,000,20','0'.repeat(121)]){
    assert.ok(Number.isNaN(balanceInput(text)),text);
  }
  assert.ok(Number.isNaN(balanceInput('0.5',0)));
});

test('按金額欄選定的幣別核對前綴，負號只認一次',()=>{
  for(const [label,code,value] of [
    ['¥-5','CNY',-5],['−¥ 1,234.50','CNY',-1234.5],['-$50','TWD',-50],['-NT$500','TWD',-500],
    ['GBP 1,000.5','GBP',1000.5],['€ 10','EUR',10],['+US$123.00','USD',123],['¥2','JPY',2],
    ['1,200 - 490','CNY',710],['KWD 0.001','KWD',.001],['１２３','pt:虹幣',123]
  ])assert.equal(moneyValue(label,code),value,label);
  for(const [label,code] of [
    ['¥12','USD'],['US$1','TWD'],['CN¥2','JPY'],['GBP5','USD'],['$100','pt:點'],
    ['−$-5','TWD'],['USD +-5','USD'],['+¥-5','CNY'],['+ -5','TWD'],['100¥5','JPY'],
    ['EUR1.001','EUR'],['0.1','pt:點'],['1e3','CNY'],['1+','CNY'],['11÷0','CNY']
  ])assert.ok(Number.isNaN(moneyValue(label,code)),label);
});
test('十進位小數只在精度邊界捨入，正負對稱，乘除優先且不累積誤差',()=>{
  for(const [expr,precision,answer] of [
    ['1.005×1',2,1.01],['−1.005×1',2,-1.01],['5÷2',0,3],['−5÷2',0,-3],
    ['1÷3×3−1',2,0],['3.14159×200÷2−1÷8',3,314.034],['.005−.004',2,0],
    ['1.02÷0.1+0.05',2,10.25],['1÷7×7+20−30÷15',3,19],['999999999999.999+0.001',3,1e12],
    ['9'.repeat(150),2,null],['123÷0',2,null],['1+2×',2,3]
  ])assert.equal(solve(expr,precision),answer,expr);
});
