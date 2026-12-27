import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rangeError,periodDiff,summarizePeriod,recordCompare,periodRecord,historicalGap,samePeriod,totalsChanged,periodCsv}
  from '../../chizu/modules/ledger/period-model.mjs';
import {accountRecord} from '../../chizu/modules/ledger/account-fields.mjs';
import {toDelimited} from '../../chizu/calc/csv.mjs';

const day='2026-12-27',lines=[
  {date:'2026-12-03',value:42,checked:true,title:'活動收入'},
  {date:'2026-12-05',value:-83.2,checked:true,flagged:true,title:'文具'},
  {date:'2026-12-07',value:-1.04,title:'=資料'}
];
const snap=summarizePeriod({from:'2026-12-01',to:day,credit:false,currency:'CNY',start:500,end:457.76,rows:lines});
test('期間餘額與交易核對狀態分列，差異可從期初延續',()=>{
  assert.deepEqual([snap.incoming,snap.outgoing,snap.count,snap.checked,snap.flagged],[42,84.24,3,1,1]);
  const diff=periodDiff(snap,{opening:'¥510',ending:'¥467.76'});
  assert.deepEqual(diff,{initial:510,closing:467.76,drift:10,gap:10,movement:0});
  const record=recordCompare(snap,diff,day);
  assert.equal(historicalGap(record),10);
  assert.equal(totalsChanged(record,{...snap,count:7}),true);
  assert.equal(samePeriod(record,{...snap,currency:'JPY'}),false);
  assert.equal(totalsChanged(record,snap),false);
  const csv=toDelimited(periodCsv('日常',snap,diff,lines),',',{guard:true});
  assert.match(csv,/510,467.76,10,10,0/);assert.match(csv,/'=資料/);
});
test('既有信用帳單填正數，溢繳為負數，帳戶餘額保持正常方向',()=>{
  const plan={...snap,credit:true,start:-500,end:-530.21};
  const diff=periodDiff(plan,{opening:'500',ending:'500+30.21'});
  assert.equal(diff.gap,0);assert.equal(historicalGap(recordCompare(plan,diff,day)),0);
  assert.equal(periodDiff(plan,{ending:'529.21'}).gap,-1);
  const surplus=periodDiff({...plan,end:531.4},{opening:'500',ending:'-531.40'});
  assert.equal(surplus.movement,0);
  assert.equal(periodDiff(snap,{opening:'',ending:'0'}).movement,null);
  assert.equal(periodDiff(snap,{opening:'',ending:'0'}).gap,-457.76);
});
test('不能以不完整數字、錯誤日期或未知幣別儲存對帳結果',()=>{
  for(const range of [['2026-04-31',day],[day,'2026-12-26'],[day,'2026-12-28']])assert.ok(rangeError(...range,day));
  for(const ending of ['',' ','0x30','1.001','USD 123','abc','12 34','1/0'])
    assert.throws(()=>recordCompare(snap,periodDiff(snap,{ending}),day));
  assert.throws(()=>summarizePeriod({...snap,rows:[{value:null}]}));
  const valid=recordCompare(snap,periodDiff(snap,{ending:450}),day);
  for(const patch of [{currency:'AAA'},{to:'2026-12-30'},{credit:'no'},{incoming:-5},{checked:5},{closing:NaN}])
    assert.equal(periodRecord({...valid,...patch}),null);
  const a=accountRecord({type:'bank',title:'帳戶',periods:[{...valid,accountNo:'不保存',merchant:'不保存'}]});
  assert.deepEqual(a.periods,[valid]);
});
