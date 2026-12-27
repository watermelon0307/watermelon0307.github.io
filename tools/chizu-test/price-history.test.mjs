import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDelimited} from '../../chizu/calc/csv.mjs';
import {checkedQuote,priceHistory,quantity,comparablePrice,quotePreview,validHistory} from '../../chizu/modules/ledger/price-history.mjs';

const date='2026-12-27',item={state:'wish',title:'補充墨水',currency:'CNY',qty:500,unit:'mL',price:35};
const q=(patch={})=>({date,price:76,currency:'CNY',merchant:'文具店',qty:1,unit:'公升',...patch});
test('同規格換算到最小幣值，不用另一個重量、幣別或包裝比較',()=>{
  assert.equal(comparablePrice(item,q()),38);
  assert.equal(comparablePrice(item,q({qty:750,unit:'cc',price:10})),6.67);
  assert.equal(comparablePrice({...item,currency:'JPY'},q({currency:'JPY',price:101})),51);
  assert.equal(comparablePrice({...item,currency:'KWD',qty:1,unit:'千克'},q({currency:'KWD',qty:300,unit:'g',price:3.111})),10.37);
  assert.equal(comparablePrice({...item,qty:1.5,unit:'公尺'},q({qty:50,unit:'cm',price:7})),21);
  assert.equal(comparablePrice({...item,qty:1,unit:'捲'},q({qty:2,unit:'捲',price:31})),15.5);
  for(const patch of [{currency:'JPY'},{qty:0},{qty:null},{unit:'盒'},{unit:'kg'},{price:-1},{qty:1e-8}])
    assert.equal(comparablePrice(item,q(patch)),null);
  assert.equal(quantity('１．５'),1.5);
  for(const value of ['',null,'0x10','Infinity','-10','1e5','0.0000005'])assert.ok(Number.isNaN(quantity(value)));
});
test('比較最新兩筆，補登舊價、異幣記錄和改規格不會誤報',()=>{
  const quotes=[q({price:50,unit:'ml',qty:500}),q({price:80}),q({price:30,date:'2026-09-30'}),q({price:1,currency:'USD'})];
  const h=priceHistory({...item,quotes});
  assert.equal(h.last.amount,40);assert.equal(h.previous.amount,50);
  assert.equal(h.low,15);assert.equal(h.high,50);assert.equal(h.same.length,3);
  assert.equal(h.alert,'較上次低');
  assert.equal(priceHistory({...item,quotes,price:40}).alert,'已到期望價');
  assert.equal(priceHistory({...item,quotes,unit:'公斤'}).alert,'');
  assert.equal(priceHistory({...item,quotes:[q({price:80}),q({price:85})]}).alert,'');
  assert.equal(priceHistory({...item,state:'owned',quotes:[q({price:70})]}).alert,'');
});
test('報價保留核對過的欄位，拒絕未來日期、錯誤精度和損壞的備份',()=>{
  const value=checkedQuote(item,q({date:'2026/2/8',price:'¥35.25+1',unused:'不存'}),date);
  assert.deepEqual(value,q({date:'2026-02-08',price:36.25}));
  assert.equal(validHistory([value]),true);
  for(const patch of [{date:'2026-02-29'},{price:'4.005'},{price:0},{price:-5},{currency:'EUR'},{merchant:'密碼 不可存'},{qty:'1,0'}]){
    assert.throws(()=>checkedQuote(item,q(patch),date));
    // 物品改幣別以前的報價仍是有效的歷史資料。
    assert.equal(validHistory([q(patch)]),patch.currency==='EUR');
  }
  assert.throws(()=>checkedQuote(item,q({date:'2026-12-28'}),date));
  // 舊的收納盒允許一天多次記相同數字，還原時保留，重新匯入才去重。
  assert.equal(validHistory([value,value]),true);
  const same=quotePreview({...item,quotes:[q()]},[['日期','價格','數量','單位','商家'],[date,76,1000,'ml','文具店']],date);
  assert.equal(same[0].error,'相同報價已存在');
  assert.equal(validHistory([q({raw:'未核對資料'})]),false);
  assert.equal(validHistory([null]),false);
});
test('只在所選物品裡取得價格，跳過重複、算式、異幣與錯誤列',()=>{
  const csv='商品,日期,價格,幣別,容量,單位,商家\n補充墨水,2026-12-27,76,CNY,1,公升,文具店\n補充墨水,2026-12-25,30,CNY,0.5,L,"A,B"\n補充墨水,2026-12-25,30,CNY,0.5,L,"A,B"\n另一件,2026-12-26,18,CNY,1,L,C\n補充墨水,2026-12-24,=1+2,CNY,1,L,D\n補充墨水,2026-12-20,28,USD,1,L,E\n補充墨水,2026-12-20,28,CNY,1,L';
  const preview=quotePreview({...item,quotes:[q()]},parseDelimited(csv).rows,date);
  assert.deepEqual(preview.map(r=>r.error||r.amount),['相同報價已存在',30,'相同報價已存在','物品名稱不同','請核對報價金額','報價幣別與物品不同','欄位數量不符']);
  assert.equal(preview[1].q.merchant,'A,B');
  assert.equal(quotePreview(item,parseDelimited('date\tprice\n2026-01-27\t¥39').rows,date)[0].amount,39);
  assert.throws(()=>quotePreview(item,[['日期','價格','店家','商家'],[]],date));
  assert.throws(()=>quotePreview(item,[['日期','金額','數量'],[]],date));
});
