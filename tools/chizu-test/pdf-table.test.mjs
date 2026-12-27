import test from 'node:test';
import assert from 'node:assert/strict';
import {billTable,pdfTable,readRows} from '../../chizu/modules/ledger/pdf-table.mjs';
import {pdfLines} from '../../chizu/modules/ledger/pdf-lines.mjs';

const date='2026/12/12',view={convertToViewportPoint:(x,y)=>[x,800-y]};
const col=(texts,y=0)=>texts.flatMap((text,i)=>text?[{x:10+i*105,end:10+i*105+text.length*7,text,y}]:[]);
const head=col(['交易日期','商戶名稱','支出','收入','餘額']);
test('支出和存入欄留白也能定位，餘額永不計入交易',()=>{
  const a=readRows([head,
    col([date,'茶店','60.00',null,'1,200.00']),
    col([date,'報銷',null,'125.00','1,325.00']),
    col([date,'雙欄','120','20','1,225.00']),
    col([date,'沒有金額','','','1,225.00']),
    col([date,'期初餘額','400','','1,225.00'])]);
  assert.deepEqual(billTable([a]).slice(1),[[date,'茶店','60.00','支出'],[date,'報銷','125.00','收入']]);
  assert.deepEqual(a.problems.map(x=>x.reason),['many','columns','balance']);
  const b=readRows([col([date,'書店','52.12',null,'1,172.88'])],2,a.schema);
  assert.equal(b.rows[0][2],'52.12');
  assert.equal(billTable([a,b]).skipped,3);
});

test('只採可信的交易金額，正負、貨幣、退款和民國年不會混淆',()=>{
  const a=pdfTable('民國115年12月2日 早市 NT$120\n2026.12.11 店面退款 (34.25)\n20261213 09:34 餐廳 12 USD DR\n2026-12-21 零用錢 +500\n2026/12/31 車票 500 12345.67\n12/31 不猜年份 77\n2026/02/29 無效日期 35\n2026/09/19 期末餘額 2,875.12');
  assert.deepEqual(a.slice(1),[['民國115年12月2日','早市','120','支出','TWD'],['2026.12.11','店面退款','-34.25','退款',''],
    ['2026-12-13 09:34','餐廳','12','DR','USD'],['2026-12-21','零用錢','+500','收入','']]);
  assert.equal(a.skipped,4);
  for (const text of ['2026/12/31 車票 500 12345.67','日期 名稱 支出 收入 餘額\n2026/12/31 測試 22','2026/12/21 測試 123,45.00','2026.12.01 手續費 2.00 3,210.10']){
    assert.equal(pdfTable(text).length,1);
  }
});

test('多幣別、交易日優先、日期與時間分開，金額衝突、卡號與驗證欄不可帶入',()=>{
  const a=readRows([
    col(['入帳日','交易日期','名稱','幣別','交易金額','餘額']),
    col(['2026/12/13',date,'手帳','USD','+57.42','978.56']),
    col(['2026/12/13',date,'書店','TWD','US$155','978.56']),
    col(['2026/12/13',date,'卡號 1234567890123456','CNY','-4','978.56'])
  ]);
  assert.deepEqual(a.rows[0],[date,'手帳','+57.42','收入','USD']);
  assert.doesNotMatch(JSON.stringify(a.rows),/1234567890123456/);
  assert.equal(a.rows.length,2);assert.equal(a.problems[0].reason,'currency');
  const b=readRows([col(['日期','商家','原幣金額','入帳金額','餘額']),col([date,'費用','4.00','32.00','5642.00'])]);
  assert.equal(b.rows.length,0);
});

test('PDF 以字塊座標對齊，跨欄書寫順序、重畫字與中間的空白不會把兩筆金額拆錯',()=>{
  const part=(str,x,y,width=str.length*6)=>({str,transform:[11,0,0,11,x,y],height:11,width});
  const lines=pdfLines([
    part('Date',20,780),part('Description',165,780),part('Amount',350,780),part('Balance',475,780),
    part('24.00',352,700),part('2,975.00',473,700),part('3,000.00',473,750),
    part('Tea',165,750),part('Tea',165.1,750.3),part('Book',165,701),part('Shop',192,701),
    part('29.00',350,750),part(date,20,750),part(date,20,700),part('   ',477,700)
  ],view);
  assert.equal(lines.length,3);
  assert.deepEqual(billTable([readRows(lines)]).slice(1),[[date,'Tea','29.00','支出'],[date,'Book Shop','24.00','支出']]);
});

test('欄名標出的幣別會保留，和交易不一致、金額損壞、卡號長度都退回核對',()=>{
  const a=readRows([
    col(['明細序號','交易日','名稱','幣別','金額（USD）','餘額（USD）']),
    col(['1',date,'測試','','+5','205']),
    col(['2',date,'測試','HKD','12.00','203']),
    col(['3',date,'測試','','NT$ 20.00','202']),
    col(['4',date,'測試','','123456789012','201']),
    col(['日期','名稱','支出 [TWD]','存入 [台幣]','餘額']),
    col([date,'飲品','60','—','100']),
    col([date,'損壞','1,2','32','100']),
    col(['日期','名稱','支出 (CNY)','存入 (TWD)','餘額']),
    col([date,'混合','12',null,'200']),
    col(['日期','名稱','交易金額(XYZ)']),
    col([date,'未知幣別','200'])
  ]);
  assert.deepEqual(a.rows,[[date,'測試','+5','收入','USD'],[date,'飲品','60','支出','TWD']]);
  assert.deepEqual(a.problems.map(x=>x.reason),['currency','currency','columns','amount','currency','currency']);
  assert.deepEqual(pdfTable('2026/12/24 書局 CN¥ 100.50\n2026/12/25 本人轉帳 1,000 CR')[1],['2026/12/24','書局','100.50','支出','CNY']);
  assert.equal(pdfTable('2026/12/25 本人轉帳 1,000 CR')[1][3],'轉帳轉入');
});
