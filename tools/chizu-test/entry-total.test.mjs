// 只比對原句的合計及筆數，永遠不產生「合計」交易。
import test from 'node:test';
import assert from 'node:assert/strict';
import { splitTotal, checkTotal } from '../../chizu/modules/ledger/entry-total.mjs';
import { entryIntent, notAnEntry, spokenPrice } from '../../chizu/modules/ledger/entry-language.mjs';

test('清單核對保留原行號，獨立合計不佔一筆',()=>{
  const source='午餐120元\n\n搭車45元，飲料65元\n合計230元\n共3筆';
  assert.deepEqual(splitTotal(source,'TWD',true),{
    text:'午餐120元\n\n搭車45元，飲料65元\n\n',totals:[{amount:230,currency:'TWD',count:3}]
  });
  assert.deepEqual(splitTotal('交通 45元\n財務\n\n車票 120元 合計165元','TWD',true),{
    text:'交通 45元\n財務\n\n車票 120元',totals:[{amount:165,currency:'TWD'}]
  });
});

test('獨立合計可帶筆數、幣別、分隔符或緊接上一筆',()=>{
  for(const [input,expected,detail] of [
    ['午餐120元，搭車45元，奶茶65元，總共230元',{amount:230,currency:'TWD'},'午餐120元，搭車45元，奶茶65元'],
    ['早餐80 午餐120 晚餐150合計350',{amount:350},'早餐80 午餐120 晚餐150'],
    ['午餐一百二十元搭車四十五元買了一杯六十五元的奶茶總共兩百三十元',{amount:230,currency:'TWD'},'午餐一百二十元搭車四十五元買了一杯六十五元的奶茶'],
    ['早餐80元\n午餐120元\n以上兩筆共200元',{count:2,amount:200,currency:'TWD'},'早餐80元，午餐120元'],
    ['火車票900元、住宿1,200元，總計 NT$ 2,100',{amount:2100,currency:'TWD'},'火車票900元，住宿1200元'],
    ['lunch US$12.50, taxi US$4, total US$16.50',{amount:16.5,currency:'USD'},'lunch US$12.50，taxi US$4'],
    ['午餐120元，咖啡50元，总计 ２ 笔 １７０ 元',{count:2,amount:170,currency:'TWD'},'午餐120元，咖啡50元'],
    ['午餐120元，早餐80元，總共200元整',{amount:200,currency:'TWD'},'午餐120元，早餐80元'],
    ['早餐$50 + 飲料$25 = $75',{amount:75,currency:'TWD'},'早餐$50，飲料$25'],
    ['早餐80＋午餐120＝200',{amount:200},'早餐80，午餐120'],
    ['午餐120元早餐80元總共200元幫我記帳',{amount:200,currency:'TWD'},'午餐120元早餐80元'],
    ['午餐120元，早餐80元，總支出200元（現金）',{amount:200,currency:'TWD'},'午餐120元，早餐80元'],
    ['總計：200元 共兩筆，午餐120元，早餐80元',{count:2,amount:200,currency:'TWD'},'午餐120元，早餐80元'],
    ['午餐120元，早餐80元，共2筆，合計200元',{count:2,amount:200,currency:'TWD'},'午餐120元，早餐80元'],
    ['印刷 ① 30，掃描 15，總共４５',{amount:45},'印刷 ① 30，掃描 15'],
    ['咖啡30，茶40，總共2筆',{count:2},'咖啡30，茶40'],
    ['タクシー1200円、昼食900円、合計2100円',{amount:2100,currency:'JPY'},'タクシー1200円，昼食900円'],
    ['早餐30，咖啡50，總共0元',{amount:0,currency:'TWD'},'早餐30，咖啡50'],
  ])assert.deepEqual(splitTotal(input),{text:detail,totals:[expected]},input);
  assert.deepEqual(splitTotal('買書70，運費30，合計¥100','CNY').totals,[{amount:100,currency:'CNY'}]);
  assert.deepEqual(splitTotal('買書70，運費30，合計$100','USD').totals,[{amount:100,currency:'USD'}]);
});
test('單筆的「一共」、數量、查帳和商品名稱不變成合計',()=>{
  for(const s of ['1 + 2 = 3','A1 + B2 = 3','+薪水15 + 獎金30 = 45','500元=手機費','2杯咖啡=120元','兩杯咖啡一共 80 元','午餐120元，兩杯咖啡一共80元','3 杯咖啡共 120 元','早餐共 90 元','早餐，總共80元','3 杯咖啡，共120元','十份便當，總共500元','合計 120 元','總共 2 筆','早餐80元，總共多少？','公車30元，共享單車20元','午餐80元，總共30分鐘','買三個一共150元','100元的公共汽車票','早餐 30 元，總計畫書 20 元'])
    assert.equal(splitTotal(s),null,s);
});
test('以原幣整數最小單位核對，保留差額與混合方向警告',()=>{
  const rows=(...values)=>values.map(amount=>({type:'out',amount}));
  const compare=(amount,items,base='TWD',extra={})=>checkTotal([{amount,...extra}],items,base);
  assert.equal(checkTotal(undefined,rows(9),'TWD'),null);
  assert.equal(compare(230,rows(120,45,65)).match,true);
  assert.equal(compare(235,rows(120,45,65)).delta,-5);
  assert.equal(compare(230,rows(120,45,75)).delta,10);
  assert.equal(compare(.3,rows(.1,.2),'USD').match,true);
  assert.equal(compare(.125,rows(.101,.024),'KWD').match,true);
  assert.equal(compare(230,rows(120,45,65),'TWD',{count:2}).match,false);
  assert.equal(checkTotal([{count:2}],rows(80,100),'TWD').match,true);
  assert.equal(checkTotal([{count:2}],rows(100),'TWD').match,false);
  assert.match(compare(1.5,rows(2),'JPY').problem,/小數/);
  assert.match(compare(80,[]).problem,/選取/);
  assert.match(checkTotal([{amount:30},{amount:50}],rows(30,50),'TWD').problem,/多個/);
  assert.match(compare(20,[{amount:10,currency:'USD'},{amount:10}]).problem,/幣別/);
  assert.match(compare(20,rows(10,10),'TWD',{currency:'CNY'}).problem,/幣別/);
  for(const item of [{refundOf:'e_5'},{transferHint:true},{type:'move'},{type:'in'}])
    assert.match(compare(20,[...rows(10),{amount:10,...item}]).problem,/類型/);
});
test('口述金額與計畫、數量分開',()=>{
  for(const [s,n] of [['午餐一百二',120],['飲料六十',60],['薪水三萬二',32000],['車費一百零二',102]])
    assert.equal(spokenPrice(s).value,n,s);
  for(const s of ['午餐一百二十份','三百二十本','第三十章','五天','今天三十','還有兩天','早餐8:30','兩百萬年'])
    assert.equal(spokenPrice(s),null,s);
  for(const s of ['想喝65元的奶茶','幫我買一本三百元的書','打算吃120元的午餐','明天搭車 45 元','我要吃 120 元的午餐','我想买 300 元的书']){
    assert.ok(notAnEntry(s),s);assert.equal(entryIntent(s),'',s);
  }
  assert.equal(entryIntent('我買了一本三百元的書'),'entry');
  assert.equal(entryIntent('媽媽幫我買了三百元的書'),'entry');
  assert.equal(entryIntent('午餐一百二'),'entry');
  assert.equal(entryIntent('早餐80＋午餐120＝200'),'entry');
  assert.equal(entryIntent('午餐八十，飲料二十，總共一百'),'entry');
});

test('品名、型號與數量不充當原句明細，無價格時不攔截成記帳',()=>{
  for(const label of ['A4 紙','2B鉛筆','3D 模型 2 個','3D生成費 2 次','1 支牙刷','1L 牛奶','B12','2 雙襪子','USB3.0 集線器','花盆 12 cm','iPhone 16 Pro']){
    assert.equal(splitTotal(label+'，合計 180 元'),null,label);
    assert.equal(entryIntent('買了'+label),'',label);
  }
  for(const label of ['便利貼 35 元','筆記本 JP￥600','筆記本 CN¥120','筆記工具 US$ 15','便利貼 ４０元'])assert.equal(notAnEntry(label),false,label);
  assert.equal(notAnEntry('筆記本一百二十元'),false);
  for(const cmd of ['新增筆記本 35 元','新增便利貼 80 元','便利貼：明天帶 60 元','筆記本 120 元要買嗎？','明天記得買 A4 紙 90 元'])
    assert.equal(notAnEntry(cmd),true,cmd);
});

test('合計使用 CN¥ 或 JP¥ 時與原句交易分開，覆蓋帳本的預設幣別',()=>{
  for(const [sign,currency,book] of [['CN¥','CNY','TWD'],['cn￥','CNY','JPY'],['JP¥','JPY','CNY'],['jp￥','JPY','USD']]){
    const text='A4紙 60元，牙刷 40元';
    assert.deepEqual(splitTotal(text+'，總共 '+sign+'100',book),{text,totals:[{amount:100,currency}]});
  }
});
