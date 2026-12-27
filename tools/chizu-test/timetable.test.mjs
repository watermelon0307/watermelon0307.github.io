import assert from 'node:assert/strict';
import {test} from 'node:test';
import {lessons,timetableFiles,formatRows} from '../../chizu/modules/calendar/timetable-rows.mjs';
import {makePlan} from '../../chizu/modules/calendar/timetable-plan.mjs';
import {expand} from '../../chizu/cal/recur.mjs';
import {zonedToISO} from '../../chizu/cal/tz.mjs';
import {Book,toXLSX} from '../../chizu/calc/sheet.mjs';

const ts='時間\t星期一\t週二\t週三\t星期五\n8:00–08:50\t數學 @ 201\t\t歷史\t\n09:00至9:50\t\t英文\t午休\t自然';
const tz='Asia/Taipei',from='2026-12-28',to='2027-01-24';
const eventData=({start,end,date,timezone,...rest})=>({...rest,timezone,startAt:zonedToISO(date,start,timezone),endAt:zonedToISO(date,end,timezone)});
const plan=(text=ts,options={})=>makePlan(text,{existing:[],from,to,tz,eventData,...options});
test('保留橫排課表空白格、全形標點、教室、時間和跨年日期',()=>{
  const p=plan();
  assert.ok(p.grid);
  assert.deepEqual(p.errors,[]);
  assert.deepEqual(p.review.map(r=>[r.day,r.start,r.title,r.location]),[[1,'08:00','數學','201'],[3,'08:00','歷史',''],[2,'09:00','英文',''],[5,'09:00','自然','']]);
  assert.equal(p.count,16);
  const q=plan(formatRows(p.review));
  assert.deepEqual(q.events,p.events);
  assert.equal(plan('第一節,週一,週二\n第一節,國文,歷史').events.length,0);
  assert.deepEqual(plan('星期天，０８：３５，１０：００，演講，報告廳').review[0].dates,['2027-01-03','2027-01-10','2027-01-17','2027-01-24']);
});
test('逐行格式、帶欄名的 CSV、多語時間文字與引號內容',()=>{
  const list=lessons('Subject,Weekday,Start time,End time,Location\n"Language, lab",Tue,08:30,9:30,A');
  assert.deepEqual(list.rows[0],{day:2,start:'08:30',end:'09:30',title:'Language, lab',location:'A',source:2});
  assert.deepEqual(lessons('Mon 8:30–09:20 Algebra @ 201\n週三 10:00 10:50 演講').rows.map(r=>[r.day,r.title,r.location]),[[1,'Algebra','201'],[3,'演講','']]);
  assert.deepEqual(lessons('節次,開始,結束,月曜日,金曜日\n1,09:00,09:50,數學,').rows.map(r=>r.title),['數學']);
  assert.equal(lessons('週五,08:00-08:50,寫作').rows[0].day,5);
  const arrow=lessons('週三,08:00->08:50,漫畫，從零開始');
  assert.equal(arrow.rows[0].title,'漫畫，從零開始');
  assert.deepEqual(lessons(formatRows(arrow.rows)).rows,arrow.rows);
});
test('錯誤的日期、漏列、未知欄、異常節次與超過上限不會偷偷存入',()=>{
  assert.throws(()=>plan(ts,{from:'2026-02-30'}),/日期/);
  assert.throws(()=>plan(ts,{to:'2028-01-01'}),/日期/);
  assert.throws(()=>lessons('時間,週一,Mon\n09:00-10:00,國文,繪畫'),/多次/);
  for(const text of ['時間,週一,週二\n第一節,歷史,','時間,週一,不明\n09:00-10:00,國文,作文','時間,週一,週二\n9:00-9:50,,,-,錯格']){
    assert.deepEqual(plan(text).errors,[2]);
  }
  assert.deepEqual(lessons('8,08:00,09:00,數學\n週一,08:30,09:80,英文\n星期三,10:00,09:00,自然').errors,[1,2,3]);
  assert.throws(()=>lessons('週二,10:00,11:00,自然\n'.repeat(101)),/100/);
  assert.throws(()=>lessons('A'.repeat(160001)),/分批/);
});
test('逐堂排除、完整重複與只重複半期的課，能重新展開相同日期',()=>{
  const text='一,09:00,10:00,國文,105';
  const one=plan(text),before=expand({...one.events[0],id:'old'},{from,to,tz});
  assert.deepEqual(plan(ts,{to:from,omitted:new Set([1,2,3])}).errors,[]);
  for(const o of before)o.event.visibility='private';
  const duplicate=plan(text,{existing:before});
  assert.deepEqual([duplicate.events.length,duplicate.skipped,duplicate.count],[0,4,0]);
  const partial=plan(text,{existing:before.slice(0,2)});
  assert.equal(partial.skipped,2);
  assert.deepEqual(partial.events[0].exceptionDates,['2026-12-28','2027-01-04']);
  assert.deepEqual(expand({...partial.events[0],id:'new'},{from,to,tz}).map(s=>s.date),['2027-01-11','2027-01-18']);
  const twice=plan([text,text].join('\n'));
  assert.deepEqual([twice.events.length,twice.skipped,twice.count],[1,4,4]);
  assert.equal(plan(ts,{omitted:new Set([1,3])}).count,8);
  assert.equal(plan(ts,{interval:2}).count,8);
});
test('日程重疊含跨日和全天，保護私密標題，不攔相鄰時段',()=>{
  const text='一,09:00,10:00,國文,105',old={event:{title:'私密名稱',secret:true},startAt:'2026-12-27T22:00:00+08:00',endAt:'2026-12-28T09:05:00+08:00'};
  const p=plan(text,{existing:[old]});
  assert.equal(p.collisions.length,1);
  const other=plan(text,{existing:[{...old,event:{...old.event,id:'changed'}}]});
  assert.notEqual(p.signature,other.signature);
  assert.match(p.collisions[0],/已有安排/);
  assert.doesNotMatch(JSON.stringify(p),/私密名稱/);
  assert.equal(plan(text,{existing:[{...old,endAt:'2026-12-28T09:00:00+08:00'}]}).collisions.length,0);
  assert.equal(plan(text,{existing:[{...old,allDay:true,startAt:from,endAt:from}]}).collisions.length,1);
  assert.equal(plan([text,'一,09:30,10:30,數學'].join('\n')).collisions.length,4);
  assert.equal(plan([text,'一,09:00,10:00,國文,201'].join('\n')).collisions.length,4);
  const ny=plan('日,02:30,03:30,時區測試',{from:'2027-03-14',to:'2027-03-14',tz:'America/New_York'});
  assert.deepEqual(ny.errors,[1]);
});
test('可見工作表和 CSV 檔案可預覽，隱藏工作表不會進入草稿',async()=>{
  const sheet={name:'一班',cells:{A1:'時間',B1:'週一',C1:'週二',A2:'08:00-08:50',C2:'書法'}};
  const file=new File([toXLSX(new Book({sheets:[sheet,{name:'內部',hidden:true,cells:{A1:'內部資料'}}]}))],'課表.xlsx');
  const pages=await timetableFiles(file);
  assert.deepEqual(pages.map(p=>p.name),['一班']);
  assert.equal(plan(pages[0].text).review[0].day,2);
  assert.equal(plan((await timetableFiles(new File([ts],'課程.tsv')))[0].text).count,16);
  await assert.rejects(timetableFiles(new File([ts],'課程.pdf')),/CSV/);
  const far=new File([toXLSX(new Book({sheets:[{name:'跨度過大',cells:{A501:'歷史'}}]}))],'資料.xlsx');
  await assert.rejects(timetableFiles(far),/分批/);
});
