import assert from 'node:assert/strict';
import test from 'node:test';
import {localDraft,entryDates,notPosted,entryIntent} from '../../chizu/modules/ledger/entry-language.mjs';
import {dateSpans} from '../../chizu/modules/ledger/date-words.mjs';

const codes=new Set('TWD CNY USD JPY KRW GBP EUR CHF SGD HKD AUD CAD ALL PEN TRY'.split(' '));
const draft=s=>localDraft(s,'CNY',codes);
test('本機多語草稿保留商家和品名，明示幣別優先',()=>{
  for(const [input,title,shop,type,amount,category,currency] of [
    ['I paid US$12.50 for lunch at Garden','lunch','Garden','out',12.5,'food','USD'],
    ['컴포트에서 점심 8,000원','점심','컴포트','out',8000,'food','KRW'],
    ['商店街でランチ 1,050円','ランチ','商店街','out',1050,'food','JPY'],
    ['I received my salary CHF 2200','salary',undefined,'in',2200,'pay','CHF'],
    ['I paid ¥25 for coffee','coffee',undefined,'out',25,'drink',undefined],
    ['給料 50000円','給料',undefined,'in',50000,'pay','JPY'],
    ['taxi 500 in cash','taxi',undefined,'out',500,'move',undefined],
    ['I spent 6 on a pen','a pen',undefined,'out',6,null,undefined],
    ['I spent HK$15 on 2 cups of tea','2 cups of tea',undefined,'out',15,'drink','HKD']
  ]){
    const {reviewLanguage,...x}=draft(input);
    assert.equal(reviewLanguage,true);
    assert.deepEqual([x.title,x.shop,x.type,x.amount,x.category,x.currency],[title,shop,type,amount,category,currency],input);
  }
  assert.equal(draft('refund 400 JPY').refundOf,'external');
  assert.equal(draft('transferred $400 to bank').transferHint,true);
});
test('待付款、退貨申請、計畫和非金錢數量都不能成為已入帳紀錄',()=>{
  for(const input of ['I am waiting for a refund of $30','I plan to buy a $20 ticket','my payment failed USD 3',
    'I did not pay 100 for lunch','I have not received $150','I applied for a refund of $35','I paid 100?',
    '支払い予定 800円','明日支払う予定 600円','まだ返金待ち 200円','결제 실패 400원','내일 지출 3000원','환불 대기 2000원',
    'I spent 45 minutes reading','12 people','lunch 12:30','USD 200 JPY','lunch $0','coffee €15 €25'])
    assert.equal(draft(input),null,input);
  for(const s of ['预计打车80元','明天午餐120','准备下周买书300元','还没收到工资3500'])assert.ok(notPosted(s));
});
test('辨識相對日期、全形數字及韓文時間，不混用每台手機的時區',()=>{
  for(const [s,expected] of [
    ['Yesterday, coffee US$4','2026-12-26'],['오늘 버스 3000원','2026-12-27'],
    ['一昨日ランチ６００円','2026-12-25'],['先週の月曜日 タクシー 900円','2026-12-14'],
    ['last Friday salary USD 200','2026-12-18'],['2026년 12월 5일 급여','2026-12-05']
  ])assert.equal(dateSpans(entryDates(s),'2026-12-27')[0]?.date,expected,s);
});

test('入口只辨識明確的收支，不開帳本也能區分退款、提醒、數量和書寫內容',()=>{
  for (const s of ['今天午餐120元，搭車45元，買了一杯65元的奶茶。','午餐 １２０','薪水 45000','買牛奶 65 元','早餐 65、車資 70','收到零用錢 500 元'])
    assert.equal(entryIntent(s),'entry',s);
  for (const s of ['收到退款 110 元','刷退 300','轉帳 200','退費 US$55.60','I received a refund of US$25'])
    assert.equal(entryIntent(s),'review',s);
  for (const s of ['買牛奶','明天買牛奶 45 元','明天中午吃午餐','提醒我付款 88 元','退款 30 秒','交通 5 分鐘','午餐 12:00','買三塊餅乾','轉帳失敗 200 元','我還沒收到退款 200 元','今天的筆記：退費 90 元','退款申請 120 元','餐飲預算 1200 元','我這個月花了多少錢？'])
    assert.equal(entryIntent(s),'',s);
});
