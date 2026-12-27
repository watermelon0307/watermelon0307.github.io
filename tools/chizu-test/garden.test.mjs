import test from 'node:test';
import assert from 'node:assert/strict';
import {plantFields,logFields,guide,care,suggest,week} from '../../chizu/modules/garden/model.mjs';
import {readSensor} from '../../chizu/modules/garden/sensor.mjs';

const T='2026-12-26';
const leaf={id:'leaf',...plantFields({title:'小青',species:'龜背芋',location:'書桌',interval:3,since:'2026-12-12',moistureLimit:30},T)};
const event=(date,action,raw={})=>logFields({date,action,...raw},leaf,T);
test('植物不猜品種，檢查與澆水分開計算，倒序補記仍使用最近一次',()=>{
  assert.equal(suggest('未知'), 'other');assert.equal(leaf.type,'leaf');
  const logs=[event('2026-12-24','check',{soil:'濕潤'}),event('2026-12-20','water'),event('2026-12-21','feed')];
  const r=care(leaf,logs,T);
  assert.equal(r.water.date,'2026-12-20');assert.equal(r.due,'2026-12-27');assert.equal(r.days,1);assert.equal(r.ready,false);
  assert.match(guide(leaf,r).join(''),/濕/);
  assert.equal(week(logs,T).list.length,2);
});
test('土壤偏乾只有新讀值才提前提醒，檢查後解除',()=>{
  const s=event('2026-12-25','sensor',{moisture:'20'});
  const r=care(leaf,[s,event('2026-12-24','water')],T);
  assert.equal(r.low,true);assert.equal(r.ready,true);assert.equal(r.due,'2026-12-25');
  assert.equal(care(leaf,[s,event(T,'check')],T).low,false);
  assert.equal(care(leaf,[s],'2026-12-27').low,false);
  assert.equal(care(leaf,[event(T,'sensor',{moisture:'0'})],T).low,true);
});
test('同株或後代不可當母株，禁止錯誤日期、範圍與空白紀錄',()=>{
  const child={id:'kid',parentId:'leaf'},next={id:'tiny',parentId:'kid'};
  for(const parentId of ['leaf','kid','tiny','lost'])
    assert.throws(()=>plantFields({...leaf,parentId},T,[leaf,child,next],'leaf'));
  for(const arg of [{since:'2027-01-01'},{since:'2026-02-29'},{interval:'3.4'},{interval:0},{interval:null,remind:true},{moistureLimit:101},{time:'30:00'}])
    assert.throws(()=>plantFields({...leaf,...arg},T));
  assert.throws(()=>event(T,'observe'));assert.throws(()=>event('2026-11-10','repot'));
  assert.throws(()=>event(T,'sensor',{humidity:-5}));
  assert.equal(event(T,'repot',{pot:' ６吋 ',medium:' 樹皮 '}).medium,'樹皮');
});
test('支援匯出感測紀錄與中英欄位，排除重複、未來日期與無效百分比',()=>{
  const csv='日期,溫度,空氣濕度,土壤濕度\n2026-12-26,19,47%,0%\n2026-12-26,19,47,0\n2026-12-27,18,49,20\n2026-12-24,20,101,45';
  const r=readSensor(csv,leaf,[],T);
  assert.deepEqual([r.ready.length,r.repeat,r.bad,r.ready[0].moisture],[1,1,2,0]);
  assert.equal(readSensor('Date,temperature (C),humidity,soil_moisture\n2026-12-26,19,47,0',leaf,r.ready,T).repeat,1);
  assert.throws(()=>readSensor('id,raw\n1,546',leaf,[],T));
});
