import test from 'node:test';
import assert from 'node:assert/strict';
import {readUsageTable,readUsageText,usageGroups,quoteGroup,usageHeaders} from '../../chizu/modules/ledger/usage-model.mjs';

const read=source=>readUsageText(source).rows;
const group=(rows,opts={})=>usageGroups(rows,{currency:'USD',...opts});
const cost=(rows,rates={},opts={})=>group(rows,opts).groups.map(g=>quoteGroup(g,rates));

test('API 用量小數先按組加總，換幣別不相加；確認費用不會再套單價',()=>{
  const report=readUsageTable([usageHeaders,
    ['2026/12/05','A','1,005','60','155','0.005','USD','生圖','學生','25'],
    ['2026/12/05','A','996','10','10','0.005','USD','生圖','學生','5'],
    ['2026/12/05','A','123','10','10','0.005','EUR','生圖','學生'],
    ['2026/12/05','A','122','10','10','53.5','JPY','生圖','學生']]);
  assert.deepEqual(report.errors,[]);
  const {groups,tariffs}=group(report.rows);
  assert.equal(groups.length,3);assert.equal(tariffs.length,0);
  assert.deepEqual(['input','output','cache','coins'].map(k=>groups[0][k]),[2001,70,165,30]);
  assert.deepEqual(cost(report.rows,{input:2045}),[{amount:.01},{amount:.01},{amount:54}]);
  assert.equal(quoteGroup(groups[1]).amount,.01);
});

test('輸入含快取和另計的報表可得到相同金額；沒有使用的單價不必填',()=>{
  const data=read('date,model,input_tokens,output_tokens,input_cached_tokens\n2026-12-04,mini,1000000,200000,250000');
  const prices={input:'2',cache:'.4',output:10};
  assert.deepEqual(cost(data,prices),[{amount:3.6}]);
  data[0].input=750000;
  assert.deepEqual(cost(data,prices,{included:false}),[{amount:3.6}]);
  assert.deepEqual(cost(data,{input:2,output:10}),[{problem:'rate'}]);
  data[0].input=1;
  assert.deepEqual(cost(data,prices),[{problem:'hit'}]);
  data[0].input=data[0].cache;
  assert.deepEqual(cost(data,{cache:0,output:10}),[{amount:2}]);
});

test('JSON 分日用量只取指定欄；時間戳記採 UTC，文字日期跟帳單，金額接受科學記號',()=>{
  const result=readUsageText(JSON.stringify({data:[
    {start_time:Date.UTC(2026,11,27)/1000,results:[
      {model:'a',input_tokens:1234,output_tokens:50,input_tokens_details:{cached_tokens:300},api_key:'不公開',user_id:'個人識別'},
      {model:'b',amount:{currency:'usd',value:5e-7}}
    ]},
    {date:'2026-12-31T23:11:38-08:00',model:'三',cost:2.35}
  ]}));
  assert.deepEqual(result.errors,[]);
  const [a,b,c]=result.rows;
  assert.equal(a.date,'2026-12-27');assert.equal(a.cache,300);
  assert.equal(b.currency,'USD');assert.equal(b.amount,500000n);
  assert.equal(c.date,'2026-12-31');
  assert.ok(!('api_key' in a)&&!('user_id' in a));
});

test('相同列預設排除，按月合併才四捨五入；不同模型、方案、費用來源不混合',()=>{
  const x=readUsageText('日期\t模型\t輸入\t費用\t會員方案\n2026-12-31\tA\t1\t.004\t家庭\n2026-12-31\tA\t1\t.004\t家庭\n2026-12-30\tA\t2\t.004\t家庭\n2026-12-30\tA\t2\t.004\t學生\n2026-12-30\tB\t2\t.008\t學生\n2026-12-30\tB\t2\t\t學生\n2027-01-01\tA\t3\t.004\t家庭');
  assert.equal(x.repeats,1);assert.equal(group(x.rows).ignored,1);
  assert.equal(group(x.rows,{repeat:true}).groups[0].count,2);
  const {groups}=group(x.rows,{period:'month'});
  assert.equal(groups.length,5);assert.equal(groups[0].date,'2026-12-31');
  assert.equal(groups[0].from,'2026-12-30');
  assert.deepEqual(quoteGroup(groups[0]),{amount:.01});
  assert.deepEqual(quoteGroup(groups[1]),{problem:'tiny'});
});

test('未填、敏感內容、無效日期、負費用與超量不寫入。明載零元不靠單價猜測',()=>{
  const x=readUsageText('date,model,input_tokens,cost,currency\n2026/2/29,abc,10,50,USD\n2026/1/1,sk-abcd12345678,25,88,TWD\n2026/1/1,abc,3,0,USD\n2026/1/1,abc,-1,2,USD\n2026/1/1,abc,1,-50,TWD\n2026/1/1,abc,1,17,XYZ\n2026/1/1,abc,1,9999999999999,TWD\n2026/1/1,abc,0,,JPY');
  assert.equal(x.rows.length,0);
  assert.deepEqual(x.errors.map(e=>e.reason),['date','private','zero','count','cost','currency','limit','empty']);
  assert.throws(()=>readUsageText('date,model,input,input_tokens\n2026-01-01,x,1,2'),/保留/);
  assert.throws(()=>readUsageText('not a statement'),/保留/);
  assert.throws(()=>readUsageText('[bad JSON'),/JSON/);
  const m=readUsageText('date,model,input_tokens\n2026-01-01,z,9007199254740991\n2026-01-01,z,1');
  assert.deepEqual(cost(m.rows,{input:2}),[{problem:'limit'}]);
});
