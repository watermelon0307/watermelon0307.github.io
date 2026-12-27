import test from 'node:test';
import assert from 'node:assert/strict';
import {providers,period,calendars,entries,normalize,preview} from '../../chizu/modules/calendar/remote-model.mjs';

const g=providers[0],ms=providers[1],range=period('2026-12-01','2026-12-31','Asia/Taipei');
test('日光節約時間和帶入上限',()=>{
  const x=period('2026-03-08','2026-03-08','America/New_York');
  assert.equal(Date.parse(x.end)-Date.parse(x.start),23*3600000);
  for(const [a,b] of [['2026-02-29','2026-03-01'],['2026-12-01','2027-01-01'],['2026-12-23','2026-12-01']])
    assert.throws(()=>period(a,b,'Asia/Taipei'));
});
test('僅讀取指定清單和範圍，限量與例外',async()=>{
  const [choice]=await calendars(g,async(route,q)=>{
    assert.equal(route,'users/me/calendarList');assert.equal(q.minAccessRole,'reader');
    return {items:[{id:'c#test/a',summary:'試驗'}]};
  });
  const events=await entries(g,async(route,q)=>{
    assert.equal(route,'calendars/c%23test%2Fa/events');
    assert.equal(q.timeMin,range.start);assert.equal(q.singleEvents,true);assert.doesNotMatch(q.fields,/attendees|description/);
    return {items:[
      {summary:'分組會議',start:{dateTime:'2026-12-17T11:00:00Z'},end:{dateTime:'2026-12-17T12:00:00Z'},attendees:['無關']},
      {summary:'不參加',status:'cancelled'},{summary:'兩天',start:{date:'2026-12-26'},end:{date:'2026-12-28'}}]};
  },choice,range);
  const {rows}=normalize(events,range);
  assert.equal(rows.length,2);assert.match(rows[0].startAt,/19:00/);assert.equal(rows[1].endAt,'2026-12-27');
  assert.doesNotMatch(JSON.stringify(rows),/無關|不參加|c#test/);
  await assert.rejects(()=>entries(ms,async()=>({'@odata.nextLink':'https://example.org/other'}),choice,range));
});
test('Microsoft UTC 時間與提醒事項的日期、不得匯入超出範圍或未設時間的活動',async()=>{
  const rows=await entries(ms,async (path,q,opts)=>{
    assert.ok(opts.prefer.includes('UTC'));
    return {value:[{subject:'連線',start:{dateTime:'2026-12-01T10:30:00.0000000',timeZone:'UTC'},
      end:{dateTime:'2026-12-01T11:00:00.0000000',timeZone:'UTC'}}]};
  },{id:'test'},range);
  const v=normalize([...rows,{title:'預習',task:true,due:range.to,time:'16:05'},
    {title:'已逾期',task:true,due:'2026-11-21'},{title:'格式錯誤',from:'11:55',to:'13:15'}],range);
  assert.equal(v.invalid,2);assert.equal(v.rows[1].dueTime,'16:05');assert.match(v.rows[0].startAt,/18:30/);
});
test('已存在與選取間衝突分開顯示，空閒行程與銜接時段均不算衝突',()=>{
  const slot=(title,a,b,free)=>({title,from:'2026-12-15T'+a+':00Z',to:'2026-12-15T'+b+':00Z',free});
  const rows=normalize([slot('會議','09:30','10:30'),slot('讀書','09:40','10:00'),slot('放空','09:50','10:00',true),slot('接續','10:30','11:00')],range).rows;
  const all=new Set([0,1,2,3,4]);
  assert.deepEqual(preview([...rows,rows[0]],[],all,range.tz).map(x=>[x.duplicate,x.overlap]),
    [[false,false],[false,true],[false,false],[false,false],[true,false]]);
  assert.equal(preview(rows,[rows[0]],all,range.tz)[0].on,false);
  assert.equal(preview(rows,[],new Set([1]),range.tz)[1].overlap,false);
});
