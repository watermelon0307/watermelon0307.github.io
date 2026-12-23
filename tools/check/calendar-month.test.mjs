import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parse} from '../../os/agenda-ics.mjs'

const cal=(...events)=>['BEGIN:VCALENDAR','VERSION:2.0',...events,'END:VCALENDAR',''].join('\r\n')
const event=(start,rule,extra='',id='series')=>['BEGIN:VEVENT','UID:'+id,'SUMMARY:觀測日 '+id,
  'DTSTART'+start,'RRULE:FREQ='+rule,extra,'END:VEVENT'].filter(Boolean).join('\r\n')
const read=(start,rule,from,through,extra='',time='',zone='UTC')=>
  parse(cal(event(start,rule,extra)),zone,time,from?{from,through}:undefined)
const dates=rows=>rows.map(r=>r.occurrence||r.reason)
const iso=r=>new Date(r.dueAt).toISOString()

test('No dates are imported by default. Skip a missing day instead of moving it to the next month',()=>{
  const args=[':20270131T171500Z','MONTHLY;COUNT=2']
  assert.deepEqual(read(...args),[{slot:0,reason:'series',title:'觀測日 series',expandable:true}])
  const rows=read(...args,'2027-01-31','2027-03-31')
  assert.deepEqual(dates(rows),['2027-01-31','2027-03-31'])
  assert.deepEqual(rows.map(iso),['2027-01-31T17:15:00.000Z','2027-03-31T17:15:00.000Z'])
  assert.deepEqual(dates(read(...args,'2027-04-01','2027-05-31')),['outside'])
  assert.deepEqual(dates(read(':20270131T171500Z','MONTHLY;INTERVAL=2','2027-02-01','2027-03-31')),['2027-03-31'])
})

test('Negative month days, overlapping selectors and exceptions count each actual date once',()=>{
  const rows=read(':20270131T100000Z','MONTHLY;BYMONTHDAY=31,-1,1;COUNT=5',
    '2027-01-31','2027-03-31','EXDATE:20270201T100000Z,20270301T100000Z')
  assert.deepEqual(dates(rows),['2027-01-31','2027-02-28','2027-03-31'])
  assert.deepEqual(dates(read(':20260131T100000Z','MONTHLY;BYMONTHDAY=-1;COUNT=2',
    '2026-03-01','2026-03-31','EXDATE:20260131T100000Z')),['outside'])
  assert.deepEqual(dates(read(':20270101T100000Z','MONTHLY;BYMONTHDAY=1,+15,-1;BYDAY=FR',
    '2027-01-01','2027-02-28')),['2027-01-01','2027-01-15'])
})

test('First and last weekdays, fifth Mondays and the last business day in each month',()=>{
  assert.deepEqual(dates(read(':20270129T121000Z','MONTHLY;BYDAY=-1FR',
    '2027-01-29','2027-03-31')),['2027-01-29','2027-02-26','2027-03-26'])
  assert.deepEqual(dates(read(':20270329T121000Z','MONTHLY;COUNT=2;BYDAY=5MO',
    '2027-04-01','2027-05-31')),['2027-05-31'])
  const last='MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1'
  assert.deepEqual(dates(read(':20270129T121000Z',last,'2027-01-29','2027-03-31')),
    ['2027-01-29','2027-02-26','2027-03-31'])
  assert.deepEqual(dates(read(':20270201T121000Z','MONTHLY;BYDAY=1MO,-1MO;WKST=SU',
    '2027-02-01','2027-03-31')),['2027-02-01','2027-02-22','2027-03-01','2027-03-29'])
  assert.deepEqual(dates(read(':20270201T121000Z','MONTHLY;BYDAY=MO;BYSETPOS=1,-1',
    '2027-02-01','2027-03-31')),['2027-02-01','2027-02-22','2027-03-01','2027-03-29'])
})

test('Anniversaries use the actual source dates, leap years and year intervals',()=>{
  const start=';VALUE=DATE:20240229'
  const rows=read(start,'YEARLY;COUNT=2','2028-02-01','2028-03-01')
  assert.deepEqual(dates(rows),['2028-02-29'])
  assert.equal(rows[0].reason,'time')
  assert.equal(iso(read(start,'YEARLY;COUNT=2','2028-02-01','2028-03-01','','09:45','Asia/Taipei')[0]),
    '2028-02-29T01:45:00.000Z')
  assert.deepEqual(dates(read(start,'YEARLY;COUNT=2','2032-02-01','2032-03-01')),['outside'])
  assert.deepEqual(dates(read(start,'YEARLY;BYMONTH=2;BYMONTHDAY=29','2100-02-01','2100-03-02')),['outside'])
  assert.deepEqual(dates(read(start,'YEARLY;BYMONTH=02;BYMONTHDAY=29;UNTIL=20280229',
    '2028-02-01','2028-03-02','EXDATE;VALUE=DATE:20280229')),['outside'])
  assert.deepEqual(dates(read(':20270301T030000Z','YEARLY;BYMONTH=3;BYDAY=1MO;INTERVAL=2',
    '2029-03-01','2029-03-31')),['2029-03-05'])
  assert.deepEqual(dates(read(':20270301T030000Z','YEARLY;INTERVAL=2',
    '2028-03-01','2028-03-31')),['outside'])
})

test('Named zones resolve every occurrence. A spring gap is visible but not counted',()=>{
  const prefix=';TZID=America/New_York:'
  const summer=read(prefix+'20270226T090000','MONTHLY;BYDAY=-1FR;UNTIL=20270326T130000Z',
    '2027-02-25','2027-04-25')
  assert.deepEqual(summer.map(iso),['2027-02-26T14:00:00.000Z','2027-03-26T13:00:00.000Z'])
  const spring=read(prefix+'20270214T023000','MONTHLY;BYDAY=2SU;COUNT=2','2027-02-14','2027-04-12')
  assert.deepEqual(dates(spring),['2027-02-14','2027-03-14','2027-04-11'])
  assert.equal(spring[1].reason,'gap')
  assert.equal(iso(spring[2]),'2027-04-11T06:30:00.000Z')
  const autumn=read(prefix+'20271003T013000','MONTHLY;BYDAY=1SU;COUNT=2','2027-10-01','2027-11-30')
  assert.equal(autumn[1].reason,'ambiguous')
  assert.equal(autumn[1].dueAt,undefined)
})

test('Inconsistent DTSTART and invalid or unsupported filters never degrade to a broader recurrence',()=>{
  for(const wrong of ['MONTHLY;BYDAY=-1MO','MONTHLY;BYMONTHDAY=31','MONTHLY;BYDAY=MO;BYSETPOS=0',
    'MONTHLY;BYDAY=0MO','MONTHLY;BYDAY=MO,MO','MONTHLY;BYDAY=+1MO,1MO','MONTHLY;BYDAY=6MO',
    'MONTHLY;BYMONTHDAY=1,-32','MONTHLY;BYMONTHDAY=-0','MONTHLY;BYMONTHDAY=01,1','MONTHLY;BYMONTHDAY=1,,3',
    'MONTHLY;BYMONTH=3','MONTHLY;BYSETPOS=1','MONTHLY;INTERVAL=-1','MONTHLY;WKST=ZA',
    'YEARLY;BYMONTHDAY=1','YEARLY;BYDAY=1MO','YEARLY;BYMONTH=3,5','YEARLY;BYMONTH=2;BYMONTHDAY=1',
    'YEARLY;BYWEEKNO=8','WEEKLY;BYMONTHDAY=1','DAILY;BYSETPOS=1']){
    assert.deepEqual(read(':20270301T080000Z',wrong,'2027-03-01','2027-03-31'),[{slot:0,reason:'series'}],wrong)
  }
})

test('Stop after the final COUNT even when the next qualifying month is decades away',()=>{
  // The fifth Thursday of February only occurs on leap day. The next one
  // after 2024 is in 2052. Reading a finished series must not look it up.
  const file=cal(...Array.from({length:160},(_,i)=>event(
    i%2?':20240229T090000Z':';TZID=Asia/Taipei:20240229T090000',
    'YEARLY;BYMONTH=2;BYDAY=5TH;COUNT=1','',String(i))))
  const rows=parse(file,'UTC','',{from:'2101-01-01',through:'2101-01-31'})
  assert.equal(rows.length,160)
  assert.ok(rows.every(r=>r.reason==='outside'))
})

test('Jump to distant months for open-ended schedules. Limit sparse scans and the total result set',()=>{
  assert.deepEqual(dates(read(':19700131T090000Z','MONTHLY;BYMONTHDAY=-1',
    '2999-10-15','2999-12-15')),['2999-10-31','2999-11-30'])
  const dense=cal(...Array.from({length:5},(_,i)=>event(':20270301T080000Z',
    'MONTHLY;BYDAY=SU,MO,TU,WE,TH,FR,SA','',String(i))))
  assert.throws(()=>parse(dense,'UTC','',{from:'2027-03-01',through:'2027-04-30'}),/expansion/)
  const sparse=cal(...Array.from({length:40},(_,i)=>event(':19700129T090000Z',
    'MONTHLY;BYDAY=5TH;COUNT=366','',String(i))))
  assert.throws(()=>parse(sparse,'UTC','',{from:'2999-03-01',through:'2999-03-30'}),/expansion/)
})
