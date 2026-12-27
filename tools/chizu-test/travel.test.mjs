import test from 'node:test';
import assert from 'node:assert/strict';
import { tripInfo,stopInfo,revise,lists,gaps,calendarPreview,forCalendar,duration,urlFor } from '../../chizu/modules/travel/model.mjs';
import { toICS,parseICS } from '../../chizu/cal/ics.mjs';

const t={id:'a',...tripInfo({title:'旅行',timezone:'Asia/Tokyo',destination:'東京',from:'2026-12-30',to:'2027-01-02'})};
const stop=(start,end,id,extra={})=>stopInfo(t,{title:'行程 '+id,date:t.from,start,end,...extra},id);
test('旅程校驗與跨年平移保留當地時間，拒絕範圍外資料',()=>{
  const stops=[stop('23:00','01:00','night',{endDate:'2026-12-31'})];
  assert.equal(duration(stops[0]),120);
  assert.throws(()=>revise({...t,stops},{from:'2026-12-31'}));
  const trip=revise({...t,stops},{from:'2027-01-01',to:'2027-01-04'},true);
  assert.equal(trip.stops[0].startAt,'2027-01-01T23:00:00+09:00');
  assert.equal(trip.stops[0].endDate,'2027-01-02');
  for(const bad of ['2026-12-32','2028-02-01','2026-01-01'])assert.throws(()=>tripInfo({...t,to:bad}));
  assert.throws(()=>stop('16:30','17:00','x',{timezone:'Moon/Landing'}));
  assert.throws(()=>stop('15:00','15:00','x'));
});
test('同日跨時區、春季跳時、邊界相接與包含的重疊判斷',()=>{
  const flight=stop('15:00','09:00','plane',{endZone:'America/Los_Angeles'});
  assert.equal(duration(flight),660);
  const spots=[flight,stop('14:00','15:00','train'),stop('17:30','17:40','a'),stop('20:00','21:00','b')];
  assert.deepEqual(gaps(spots),new Set(['plane','a','b']));
  assert.throws(()=>stopInfo({...t,from:'2026-03-08',to:'2026-03-09'},{date:'2026-03-08',title:'夏令時間',start:'02:15',end:'04:30',timezone:'America/New_York'},'skip'));
});
test('日程預覽只包含時間、地點和標題，標示衝突和既有版本',()=>{
  const s=stop('08:00','09:00','a',{note:'私人內容'}),tt={...t,stops:[s]};
  const copy=forCalendar(tt,s);
  assert(!JSON.stringify(copy).includes('私人內容'));
  const preview=(cal,events=[])=>calendarPreview(tt,cal,events,'Asia/Taipei')[0];
  assert(preview([{event:{},allDay:true,startAt:t.from,endAt:t.from}]).collision);
  assert(!preview([{event:{busy:'free'},allDay:true,startAt:t.from,endAt:t.from}]).collision);
  assert.equal(preview([], [copy]).state,'copied');
  assert.equal(preview([], [{...copy,title:'改過的名稱'}]).state,'changed');
  assert.equal(preview([{event:copy,...copy}]).available,false);
  const ics=toICS([{...copy,id:'a',kind:'event'}],{now:s.startAt,tz:'Asia/Tokyo',share:true});
  assert(ics.includes('BEGIN:VEVENT'));assert(!ics.includes('私人內容'));
  assert.equal(Date.parse(parseICS(ics).events[0].startAt),Date.parse(s.startAt));
});
test('行李數量和外部搜尋關鍵字編碼',()=>{
  assert.deepEqual(lists('雨傘、毛巾 × 2\n襪子x4','行李').map(x=>x.qty),[1,2,4]);
  assert.throws(()=>lists('衣服 × 0'));
  const url=new URL(urlFor('map','板橋 #34 & 家'));
  assert.equal(url.hostname,'www.google.com');
  assert.equal(url.searchParams.get('query'),'板橋 #34 & 家');
});
