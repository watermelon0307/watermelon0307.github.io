import test from 'node:test';
import assert from 'node:assert/strict';
import {estimate,usageData} from '../../chizu/modules/ledger/profit.mjs';
import {question,examples,unusual,duplicates} from '../../chizu/modules/ledger/questions.mjs';
import {mapFields,numIn,dateIn,jsonRows} from '../../chizu/modules/ledger/columns.mjs';
import {statement,separate,pdfTable,table} from '../../chizu/modules/ledger/statements.mjs';
import {currencies,digits,resolveCurrency,rounded} from '../../chizu/modules/ledger/currencies.mjs';

test('平台抽成、單位成本和零營收',()=>{
  const r=estimate({sales:'30000',fee:'15',api:5000,server:3000,other:1500,users:100});
  assert.deepEqual([r.net,r.total,r.commission,r.margin.toFixed(1),r.perUser],[16000,14000,4500,'53.3',140]);
  assert.equal(estimate({sales:0,server:125}).margin,null);
  assert.equal(estimate({sales:0,server:125}).net,-125);
  for (const x of [{fee:110},{other:-2},{api:'ABC'},{users:0.5}]) assert.equal(estimate(x),null);
  assert.throws(()=>usageData({input:-1}));
  assert.equal(usageData({costKind:'api',model:'Test',input:'154'}).input,154);
});
test('十二個問題各自找到對的資料',()=>{
  const list=examples.map(question);
  assert.deepEqual(list.map(r=>r.intent),['spend','spend','spend','price','subscription','fund','refund','duplicate','receipt','year','edit','project']);
  assert.deepEqual(list.map(r=>r.period),['month','last','rolling','all','next','month','month','all','month','year','yesterday','all']);
  assert.equal(list[1].keyword,'衣服');assert.equal(list[3].keyword,'精華');
  assert.deepEqual([question('2025年2月按商家統計').year,question('2025年2月按商家統計').month],[2025,2]);
});
test('重複交易不跨帳本、幣別或退款，異常需足夠樣本',()=>{
  const a={title:'午餐',amount:120,type:'out',currency:'TWD',date:'2026-12-01'};
  const rows=[a,{...a},{...a,bookId:'b'},{...a,currency:'USD'},{...a,refundOf:'e'},{...a,amount:420}];
  assert.deepEqual(duplicates(rows),[[a,a]]);
  assert.deepEqual(unusual(rows.slice(2),e=>e.amount),[]);
  assert.deepEqual(unusual(rows,e=>e.amount),[rows.at(-1)]);
});
test('幣別代碼、舊帳和小數位',()=>{
  assert.equal(currencies.length,new Set(currencies.map(c=>c.id)).size);
  assert.ok(currencies.length>=180);
  assert.deepEqual(['NT$','新臺幣','JPY','rmb','xyz'].map(resolveCurrency),['TWD','TWD','JPY','CNY',null]);
  assert.deepEqual(['JPY','pt:點','TWD','EUR','BHD'].map(digits),[0,0,0,2,3]);
  assert.equal(rounded(1.005,'USD'),1.01);
  assert.equal(rounded(10.1124,'KWD'),10.112);
});
test('民國與不同日期順序、Excel 日期、正負金額和歐式小數',()=>{
  assert.equal(dateIn('115/12/01'),'2026-12-01');
  assert.equal(dateIn('31.01.2025','dmy'),'2025-01-31');
  assert.equal(dateIn('02/28/2026','mdy'),'2026-02-28');
  assert.equal(dateIn('2026-02-29'),null);
  assert.equal(dateIn('2024年2月29日'),'2024-02-29');
  assert.equal(dateIn(45658),'2025-01-01');
  assert.deepEqual(['NT$4,500','−80','(120.30)','-¥120.00','1,20','NaN','1e6',''].map(n=>numIn(n)),[4500,-80,-120.3,-120,null,null,null,null]);
  assert.equal(numIn('€1.200,50',true),1200.5);
});
test('微信支付匯出檔、支付寶交易分類和收支方向分開配對',async()=>{
  const body='微信支付账单明细\n--------\n交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号\n2026-12-01 09:30:00,消费,书局,书,支出,¥30,零钱,支付成功,123\n2026-12-02 14:10,消费,店铺,笔,支出,¥4,零钱,交易关闭,124\n2026-12-02,转入,自己,/,不计收支,¥60,零钱,成功,125';
  const rows=await statement(new File([body],'微信支付.csv'));
  assert.equal(rows.length,2);assert.equal(rows.skipped,2);assert.equal(rows[1].at(-1),'CNY');
  const m=mapFields(rows[0]); assert.deepEqual([m.type,m.shop,m.amount,m.account,m.reference],[4,2,5,6,8]);
  const a=mapFields('交易时间,交易分类,交易对方,对方账号,商品说明,收/支,金额,收/付款方式,交易状态,交易订单号,商家订单号,备注'.split(','));
  assert.deepEqual([a.cat,a.shop,a.title,a.type,a.amount,a.account],[1,2,4,5,6,7]);
});
test('JSON 自訂欄位，PDF 可判讀列及批次內外查重',async()=>{
  assert.deepEqual(jsonRows('{"transactions":[{"date":"2026-04-30","tags":["A","B"]}]}'),[['date','tags'],['2026-04-30','A、B']]);
  assert.throws(()=>jsonRows('{}'));
  const rows=await statement(new File(['[{"customDate":"2026-12-24","price":120,"type":"out","title":"午餐"}]'],'a.json'));
  assert.deepEqual(rows[1],['2026-12-24','120','out','午餐']);
  assert.deepEqual(pdfTable('2026/12/06 商家 240 DR\n 略過\n2026.12.20 工資 2,150 CR').slice(1),[['2026/12/06','商家','240','DR'],['2026.12.20','工資','2,150','CR']]);
  const a={type:'out',amount:120,date:'2026-12-24',title:'=1+1',currency:'TWD'};
  const b={...a,title:'計程車',reference:'ORDER-123'};
  const result=separate([{...a,title:"'=1+1"},b,b,{...b,title:'更名'}],[a]);
  assert.equal(result.repeats.length,3);assert.deepEqual(result.fresh,[b]);
});

import { divide, byItem, exact, validSplit, transfers } from '../../chizu/modules/ledger/apportion.mjs';
import { press,solve } from '../../chizu/modules/ledger/calc.mjs';
import { paths as catalogue, categoryRules, suggestPath } from '../../chizu/modules/ledger/catalog.mjs';

test('多人代墊、指定品項、三位小數與尾差',()=>{
  const lines=[{name:'蘋果',amount:111,members:['A','B']},{name:'紙袋',amount:30,members:['B']}];
  const parts=byItem(lines,'TWD');
  assert.deepEqual(parts,{A:56,B:85});
  const split={mode:'items',lines,parts,payments:{A:50,B:91}};
  assert.ok(validSplit({split,currency:'TWD'},141));
  assert.equal(validSplit({split:{...split,payments:{A:60,B:91}},currency:'TWD'},141),false);
  assert.deepEqual([...divide(1,'BHD',{A:1,B:1,C:1})],[['A',0.334],['B',0.333],['C',0.333]]);
  assert.equal(exact({A:0.111,B:0.889},1,'USD'),false);
  assert.equal(solve('0.111+1.123',3),1.234);
  assert.equal(press('0.12','3',3),'0.123');
  assert.equal(press('0.12','3',2),'0.12');
});
test('轉帳分群與尾差，結清後每個人成為零',()=>{
  const net=new Map([['A',10],['B',7],['C',-7],['D',-6],['E',-4]]);
  const list=transfers(net,'TWD');assert.equal(list.length,3);
  for(const {from,to,amount} of list){
    net.set(from,net.get(from)+amount);net.set(to,net.get(to)-amount);
  }
  assert.ok([...net.values()].every(x=>x===0));
  const a=transfers(new Map([['甲',1.001],['乙',-0.999],['丙',-0.002]]),'KWD');
  assert.equal(a[1].amount,0.002);
  assert.equal(transfers(new Map([['A',1],['B',-0.5],['C',-0.5]]),'TWD').length,1);
});
test('常用分類、交易欄位',()=>{
  assert.equal(new Set(catalogue.map(x=>[x.id,x.sub,x.item].join('/'))).size>=500,true);
  const m=mapFields(['交易日期','收入金額','支出金額','換算幣別','類別']);
  assert.deepEqual([m.credit,m.debit,m.amount,m.currency],[1,2,-1,-1]);
});


test('銀行 Excel 電子帳單可辨識日期及借貸兩欄',async()=>{
  const {Book,fromCSV,toXLSX}=await import('../../chizu/calc/sheet.mjs');
  const src=fromCSV('交易日期,商家,支出金額,收入金額,交易編號\n2026-12-03,書店,180,,A1\n2026-12-04,收入,,500,B1',{text:true});
  const bytes=toXLSX(new Book(src,{now:'2026-12-26T08:00:00+08:00'}));
  const [header,...rows]=await statement(new File([bytes],'銀行交易.xlsx'));
  const m=mapFields(header);
  assert.deepEqual([m.shop,m.debit,m.credit,m.reference],[1,2,3,4]);
  assert.equal(rows.length,2);
  assert.equal(rows[0][m.date],'2026-12-03');
  assert.equal(rows[1][m.credit],'500');
});

test('有對應單號才保留狀態為已退款的原支出，失敗交易不抵銷',()=>{
  const head=['日期','名稱','收支','金額','交易編號','原交易編號','交易狀態'];
  const rows=[head,['2026-10-01','書店','支出','100','T1','','已退款'],
    ['2026-10-02','退款','退款','100','T2','T1','退款成功'],
    ['2026-10-02','原單','支出','150','T3','','已退款'],
    ['2026-10-05','退款','退款','150','T4','T3','退款失敗']];
  assert.deepEqual(table(rows),rows.slice(0,3));
  assert.equal(table(rows).skipped,2);
});
test('同日、同額、同店的不同交易編號可匯入，區分退款與收入',()=>{
  const e={date:'2026-10-01',title:'書店',amount:125,type:'in',currency:'TWD',reference:'A01'};
  const x={...e,reference:'A02'},y={...e,refundOf:'external'},z={...e,currency:'JPY'};
  assert.deepEqual(separate([e,x,y,z],[e]),{fresh:[x,y,z],repeats:[e]});
});

test('舊帳省略同名分類時仍查重，保留不同交易編號和獨立帳本',()=>{
  const item={type:'in',title:'零用錢',category:'allowance',amount:800,date:'2026-12-04',currency:'TWD'};
  const saved={...item,title:'',batchId:'last',reference:'R001'};
  const labels=new Map([['in|allowance','零用錢']]);
  assert.deepEqual(separate([item],[saved],labels).repeats,[item]);
  assert.deepEqual(separate([item],[{...saved,batchId:null}],labels).fresh,[item]);
  assert.deepEqual(separate([item],[{...saved,category:'salary'}],labels).fresh,[item]);
  assert.deepEqual(separate([item],[{...saved,bookId:'旅行'}],labels).fresh,[item]);
  const other={...item,reference:'R002'};
  assert.deepEqual(separate([other],[saved],labels).fresh,[other]);
  assert.deepEqual(separate([other],[{...saved,reference:''}],labels).repeats,[other]);
});

test('分類簡稱必須是整個品名，保留自訂分類、長詞與同長時的原順序',()=>{
  const entries=[
    {id:'drink',name:'飲料點心'}, {id:'move',name:'交通'},
    {id:'food',name:'餐飲'}, {id:'daily',name:'日用'}, {id:'pet',name:'寵物'}
  ];
  const guess=categoryRules(entries);
  assert.deepEqual(['車費','车费','地铁','交通費','的士','公交車'].map(guess),Array(6).fill('move'));
  assert.deepEqual(['茶','茶 3 袋','一杯茶','兩杯茶','買3包茶','綠茶','飲品'].map(guess),Array(7).fill('drink'));
  assert.deepEqual(['茶几','茶壺','茶水間','茶葉罐','園藝用品',''].map(guess),Array(6).fill(null));
  assert.deepEqual(['茶葉蛋','生活用品','寵物用品','貓砂','寵物飲食'].map(guess),['food','daily','pet','pet','pet']);
  assert.equal(categoryRules(entries.slice(1))('茶'),null);
  assert.equal(categoryRules([...entries,{id:'custom',name:'茶'}])('茶'),'custom');
  const extra={id:'pass',name:'通勤',words:'車費 交通卡加值'};
  assert.equal(categoryRules([extra,...entries])('上班車費'),'pass');
  assert.equal(categoryRules([...entries,extra])('上班車費'),'move');
  assert.equal(categoryRules([...entries,extra])('搭車 交通卡加值'),'pass');
});
test('AI、API 有英文詞界限制，英文地名與其他單字不會被當作軟體費用',()=>{
  const guess=categoryRules([{id:'digital',name:'數位服務'}, {id:'dev',name:'專案開發'}, {id:'move',name:'交通'}]);
  assert.deepEqual(['train','TRAIN','ＴＲＡＩＮ'].map(guess),['move','move','move']);
  assert.deepEqual(['Taipei','airtime','email','capital','campaign'].map(guess),Array(5).fill(null));
  assert.deepEqual(['AI','AI服務','Taipei AI','OpenAI','OpenAI API','模型API費用'].map(guess),
    ['digital','digital','digital','digital','dev','dev']);
  assert.equal(suggestPath('digital','Taipei train'),null);
  assert.equal(suggestPath('dev','capital'),null);
  assert.deepEqual(suggestPath('dev','capital API'),['模型服務','API']);
  assert.deepEqual(suggestPath('drink','红茶'),['茶飲','紅茶']);
});
