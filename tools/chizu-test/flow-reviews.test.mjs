import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TEMPLATES} from '../../chizu/flow/templates/index.mjs';
import {reviews,reviewOf,countMatches} from '../../chizu/flow/reviews.mjs';
import {readFile} from 'node:fs/promises';
const date='2026-12-27';
const count=(id,lines)=>countMatches(reviewOf(id),lines,date);
const row=(...values)=>({values});
test('未啟用的範本，檢查條件需獨立授權，沒有明細通知或日誌',async()=>{
  const icons=Object.values(JSON.parse(await readFile(new URL('../../chizu/icons/names.json',import.meta.url)))).flat();
  assert.ok(TEMPLATES.length>=100);
  for(const k of ['id','title'])assert.equal(new Set(TEMPLATES.map(i=>i[k])).size,TEMPLATES.length,k);
  for(const r of reviews){
    assert.ok(icons.includes(r.icon),r.id+' '+r.icon);
    assert.match(r.at,/^(d|w[1-7] |m[1-9] )\d\d:\d\d$/);
    const f=TEMPLATES.find(t=>t.id===r.id).make({time:'09:14'});
    assert.deepEqual(f.granted,[]);
    assert.equal(f.enabled,false);assert.equal(f.executionMode,'approval');
    assert.equal(f.logging.enabled,false);
    const [check,test,alert]=f.nodes;
    assert.equal(f.trigger.time,'09:14');
    assert.equal(check.params.rule,r.id);
    assert.equal(test.params.conditions.rules[0].left,'{{check.count}}');
    assert.deepEqual(alert.dependsOn,['any:true']);
    assert.equal(alert.params.open,r.open);
    assert.doesNotMatch(alert.params.title+alert.params.body,/[{$]/);
    assert.equal(count(r.id,[]),0);
  }
});
test('只在達到提醒條件時匹配，跨年、負值、未填和零值',()=>{
  assert.equal(count('money-trials',[row('2026-12-30'),row('2026-12-31'),row('2026-12-23')]),1);
  assert.equal(count('money-debts',[row('應付','2027-01-03',40),row('應收',null,90),row('應付','2026-12-26',0)]),1);
  assert.equal(count('money-forecast',[row(0,50,0,null),row(0,50,0,-1),row(0,50,30,0)]),1);
  assert.equal(count('money-points',[row('2027-01-07',3),row('2027-01-06',0),row('2027-01-13',120)]),1);
  assert.equal(count('money-claims',[row('',0,0,12),row('',0,0,0)]),1);
  assert.equal(count('money-target_dates',[row('2027-01-20',30),row('2027-01-21',0)]),1);
  assert.equal(count('money-sub_prices',[row('2026-12-21'),row('2026-12-20'),row('2026-12-29')]),1);
});
test('花園、行李、包裹與待辦條件分別檢查日期、狀態和進度',()=>{
  assert.equal(count('travel-packing',[{from:'2026-12-28',pack:[{done:true}]},{from:'2026-12-28',pack:[{done:false}]}]),1);
  assert.equal(count('garden-soil-note',[{logs:[{soil:'微濕',date},{soil:'積水',date}]},{logs:[{soil:'積水',date}]}]),1);
  assert.equal(count('things-delay',[{shipment:{state:'配送中',eta:'2026-12-26'}},{shipment:{state:'配送中'}},{shipment:{state:'已收件',eta:'2026-12-26'}}]),1);
  assert.equal(count('tasks-steps',[{due:'2026-12-28',checklist:[{completed:false}]},{due:date,checklist:[{}]}]),1);
  assert.equal(count('tasks-spent',[{estimate:20,spentMinutes:30},{estimate:0,spentMinutes:60}]),1);
});
