import {test} from 'node:test';
import assert from 'node:assert/strict';
import {receiptFromText} from '../../chizu/modules/ledger/receipt-text.mjs';

const read=text=>receiptFromText(text,{today:'2026-12-27',base:'TWD',guess:t=>t==='月亮書店'?'read':null});
test('只有裝置讀字的明確總額可把 NTS 暫填為新臺幣，不猜數字或略過衝突',()=>{
  const local=text=>receiptFromText(text,{today:'2026-12-27',base:'CNY',localOCR:true});
  const sample='星河 文 具 店\n2026-12-26 14:20\n筆記 本 120\n明信 片 30\n總 計 NTS150';
  const {row,inferredTWD}=local(sample);
  assert.deepEqual([row.amount,row.currency,row.items.length,inferredTWD],[150,'TWD',2,true]);
  assert.doesNotMatch(JSON.stringify(row),/NTS|inferredTWD/);
  assert.equal(read(sample).row,null);
  assert.equal(local('實付 NTS 150').row.amount,150);
  assert.equal(local('實付 CNY 90\n總計 NTS150').inferredTWD,undefined);
  for(const s of ['NTS150','總計 NT5150','總計 NTS15O','總計 NTS150 USD','驗證碼 NTS150','尚未付款\n總計 NTS150']){
    assert.equal(local(s).row,null,s);
  }
  const conflict=local('總計 NTS150\n合計 TWD 160');
  assert.equal(conflict.row,null);assert.equal(conflict.editable,true);
  for(const s of [null,'','驗 證 碼 000000\n合計 1SO','待付款\n合計 1SO','x'.repeat(12000)]){
    assert.equal(local(s).editable,undefined);
  }
});
test('裝置將新臺幣符號讀成 S$ 時保留原始金額和提示，不能推測缺漏的數字或混用幣別',()=>{
  const local=text=>receiptFromText(text,{today:'2026-12-27',base:'CNY',localOCR:true});
  const source='星河 文 具 店\n2026-12-26 14:20\n筆記 本 120\n明信 片 30\n總 計 NTS$150';
  const {row,inferredTWD}=local(source);
  assert.deepEqual([row.shop,row.amount,row.currency,row.date,row.time,inferredTWD],
    ['星河文具店',150,'TWD','2026-12-26','14:20',true]);
  assert.deepEqual(row.items.map(i=>i.amount),[120,30]);
  assert.equal(local('總計 NTS$ 1,200').row.amount,1200);
  assert.doesNotMatch(JSON.stringify(row),/NTS|inferredTWD/);
  assert.equal(read(source).row,null);
  for(const s of ['NTS$150','總計 NT S$150','總計 NTS$1S0','總計 NTS$$150','總計 NTS$150 USD',
    '待付款\n總計 NTS$150','總計 NTS$150\n合計 TWD 160','總計 NTS$150\n合計 CNY 150']){
    assert.equal(local(s).row,null,s);
  }
});
test('收據取實際付款，略過小計、找零和卡片餘額。可解析民國年、日期、時間和發票號碼',()=>{
  const {row,sensitive,assumedDate}=read('月亮書店\n電子發票 AB-12345678\n民國115/12/26 14:03\n小計 170\n總計 NT$180\n實付 NT$150\n現金 200\n找零 50\n有效期限 2027/01/31');
  assert.deepEqual(row,{type:'out',date:'2026-12-26',time:'14:03',title:'月亮書店',shop:'月亮書店',currency:'TWD',amount:150,invoice:'AB12345678',category:'read'});
  assert.equal(sensitive,false);
  assert.equal(assumedDate,false);
  const hand=read('商家名稱：雪花書局\n２ ０ ２ ６\n實 付 款 ： ７４０ 元');
  assert.equal(hand.row.amount,740);
  assert.equal(hand.assumedDate,true);
});
test('付款截圖、退回及收款分開，未完成交易、不明確總額不產生草稿',()=>{
  const {row}=read('支付成功\n-¥45.30\n商家名称：小書屋\n支付时间：2026.12.25 19:14:15\n可用余额 3200');
  assert.deepEqual([row.amount,row.currency,row.shop,row.time],[45.3,'CNY','小書屋','19:14']);
  assert.equal(read('退款成功\n退款金额 ¥55.2').row.refundOf,'external');
  assert.equal(read('收款成功\n收款金額 200').row.type,'in');
  assert.equal(read('轉帳\n交易金額 250').row.transferHint,true);
  for(const bad of ['退款金額:¥88','付款失敗\n總計 80','支付中\n实付 70','收款金額 80','未付款\n應付金額 500',
    '合計 45\n合計 25','合計 0','合計 .99','消費金額 ¥15.999','消費金額 US$25 JPY',
    'subtotal $10\nchange $5\nsubtotal $7','pending\namount paid $700','小計 300\n找零 50\n卡片餘額 600','總計 10.00  20.00']){
    assert.equal(read(bad).row,null,bad);
  }
});
test('英日韓與小數逗號，不把卡號或驗證碼存進商家名稱',()=>{
  for(const [text,n,c] of [['本屋\n領収書\n合計 ¥1,800',1800,'JPY'],['결제 완료\n결제 금액 12,500원',12500,'KRW'],
    ['Merchant: Moon Cafe\nTotal $950\nAmount paid US$12.50',12.5,'USD'],['GRAND TOTAL\n€1.236,90',1236.9,'EUR'],
    ['实付金额：¥11.20',11.2,'CNY'],['TOTAL: HK$150.50',150.5,'HKD']]){
    const {row}=read(text);assert.deepEqual([row?.amount,row?.currency],[n,c],text);
  }
  const privateText='商家：驗證碼 333333\n'+['0000','0000','0000','0000'].join(' ')+'\n合計 100';
  const {sensitive,row}=read(privateText);
  assert.equal(sensitive,true);
  assert.doesNotMatch(JSON.stringify(row),/驗證碼|333333|0000|••••/);
});


test('同一行的付款結果、部分退款和收款。申請、待核對和交易完成前均不入帳',()=>{
  for(const [text,amount,type] of [
    ['支 付 成 功 ： -￥４５',45,'out'],['payment successful NT$280',280,'out'],
    ['收款成功 ¥28',28,'in'],['Total $450\nAmount paid $450\nRefunded $50',50,'in'],
    ['已退款\n實付 450\n退款金額 50',50,'in'],['月亮書店\n退款成功 ¥80',80,'in'],
    ['決済完了 ¥580',580,'out'],['환불 완료\n환불 금액 12,500원',12500,'in']
  ]){
    const {row}=read(text);assert.deepEqual([row?.amount,row?.type],[amount,type],text);
  }
  for(const status of ['待 付 款','退款申請中','確認付款','已取消','未入帳','等待收款','退款待處理','退款審核中',
    'refund request submitted','refund initiated','refund processing','refund approved','not yet received','payment processing',
    'refunded','返金申請','환불 처리 중']){
    assert.equal(read(status+'\n合計 450').row,null,status);
  }
  assert.equal(read('合計 +30').row,null);
});

test('裝置在中文字之間斷詞，保留店名，遮掉被斷開的驗證碼',()=>{
  const s='星河 文 具 店\n2026-12-26 14:20\n筆記 本 120\n明信 片 30\n總 計 NT$150';
  const {row}=read(s);
  assert.deepEqual([row.title,row.amount,row.shop,row.time],['星河文具店',150,'星河文具店','14:20']);
  const secret=read('商 家：驗 證 碼 1234\n'+s);
  assert.equal(secret.sensitive,true);
  assert.doesNotMatch(JSON.stringify(secret.row),/1234|驗|證/);
});
