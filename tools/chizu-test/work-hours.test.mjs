import {test} from 'node:test';
import assert from 'node:assert/strict';
import {workRows,workTotal} from '../../chizu/modules/ledger/work-hours.mjs';
import {incomeOf,discountOf,fxOf} from '../../chizu/modules/ledger/utility-math.mjs';

const end=Date.parse('2026-12-27T05:00:00+08:00');
const sample={kind:'session',id:'s',act:'work',minutes:70,type:'manual',
  startAt:'2026-12-26T23:10:00+08:00',endAt:'2026-12-27T00:40:00+08:00',note:'私人內容'};
const next={...sample,id:'n',type:'focus',act:'code',minutes:30,startAt:sample.endAt,endAt:'2026-12-27T01:10:00+08:00'};
const rows=(sessions,refs={})=>workRows(sessions,id=>refs[id],end);
const pick=list=>new Map(list.map(r=>[r.id,r]));

test('工作計時按有效分鐘加總，跨日相鄰可帶入，排除暫停時間和私人筆記',()=>{
  const list=rows([sample,next]);
  assert.deepEqual(workTotal(list,pick(list)),{count:2,hours:'1',minutes:'40',sum:100});
  assert.equal(JSON.stringify(list).includes(sample.note),false);
  assert.equal(workTotal(list,new Map()).sum,0);
  const linked={...sample,taskId:'t',act:'other'},ref={t:{kind:'task',title:'待辦',category:'work',projectId:'p'},p:{kind:'project',title:'專案'}};
  assert.equal(rows([linked],ref)[0].project,'專案');
  assert.equal(rows([linked],ref)[0].title,'待辦');
  assert.equal(rows([linked],{...ref,t:{...ref.t,private:true}}).length,0);
  assert.equal(rows([linked],{...ref,p:{...ref.p,secret:true}}).length,0);
  assert.equal(rows([linked],{...ref,t:{...ref.t,projectId:'deleted'}}).length,0);
  assert.equal(rows([{...linked,projectId:'p'}],{...ref,t:{...ref.t,projectId:'deleted'}}).length,0);
});
test('缺漏、未完成、隱藏與休息等非工作計時一律排除',()=>{
  const changes=[{kind:'note'},{type:'break'},{secret:true},{archived:true},{private:true},{locked:true},{encrypted:true},
    {act:'read'},{room:'r'},{habitId:'h'},{taskId:'t'},{projectId:'p'},{minutes:0},{minutes:1.5},{minutes:91},
    {endAt:null},{endAt:'無效日期'},{endAt:'2026-12-27T05:00:01+08:00'},{endAt:sample.startAt}];
  assert.deepEqual(rows(changes.map(item=>({...sample,...item}))),[]);
});
test('已選項有變更、重疊或超過上限時都不帶入',()=>{
  const list=rows([sample,next]),selected=pick(list);
  for(const change of [{minutes:60},{title:'修改'},{locked:true},{endAt:next.endAt}]){
    assert.match(workTotal(rows([{...sample,...change},next]),selected).issue,/變更/);
  }
  const overlap=rows([sample,{...next,startAt:'2026-12-27T00:38:00+08:00'}]);
  assert.match(workTotal(overlap,pick(overlap)).issue,/重疊/);
  const max=[{...list[0],minutes:744*60},list[1]];
  assert.match(workTotal(max,pick(max)).issue,/744/);
});
test('時薪、折扣、匯率依原始十進位算式進位，實收扣除一次費用',()=>{
  assert.equal(incomeOf({hours:'744',minutes:1,wage:1},'USD'),null);
  assert.deepEqual(incomeOf({minutes:15,wage:'40.30',fee:'1.005'},'CNY'),
    {gross:10.08,fee:1.01,net:9.07,hours:.25,wage:40.3,bonus:0});
  assert.equal(incomeOf({hours:0,minutes:1,wage:'30'},'JPY').net,1);
  assert.equal(incomeOf({hours:1,wage:'12.3455',fee:'0.005'},'KWD').net,12.341);
  assert.equal(discountOf({price:'20.15',off:'50'},'USD').due,10.08);
  assert.equal(fxOf({amount:1,rate:'10.075'},'USD'),10.08);
  assert.equal(fxOf({amount:1,rate:'1e3'},'USD'),null);
});
