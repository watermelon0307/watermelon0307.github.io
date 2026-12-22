import { test } from 'node:test'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { fixture } from './todo-fixture.mjs'
import { parse, MAX_BYTES } from '../../os/agenda-ics.mjs'
import { open } from '../../os/agenda-import.mjs'

const file = (...parts) => ['BEGIN:VCALENDAR','VERSION:2.0', ...parts, 'END:VCALENDAR', ''].join('\r\n')
const event = (id = 0, title = '看海', start = ':20280229T101112Z', extra = '') =>
  ['BEGIN:VEVENT', 'UID:DO-NOT-PERSIST-'+id, 'SUMMARY:'+title, 'DTSTART'+start, extra, 'END:VEVENT'].join('\r\n')
const eventAt = (...starts) => file(...starts.map((s, i) => event(i,'活動 '+i,s)))
const errors = (...codes) => e => codes.includes(e.message)
const conflict = e => e.status === 409
const at = Date.UTC(2028,1,29,10,11,12)

test('Read just a folded title and the start, ignoring URL alternatives and nested alarms', () => {
  const text = '\uFEFF'+file('method:request',event(1,'旅行\\,手帳\\;攝\r\n 影\\n練習\\\\終了',undefined,
    'LOCATION:PRIVATE\r\nDESCRIPTION:PRIVATE\r\nURL:https://invalid.example\r\n'+
    'BEGIN:VALARM\r\nSUMMARY:SECRET\r\nACTION:DISPLAY\r\nEND:VALARM')
    .replace('SUMMARY:', 'summary;LANGUAGE=zh-TW;ALTREP="https://invalid.example/file;a=2":'))
  assert.deepEqual(parse(text,'Pacific/Apia'), [{
    slot:0, uid:'DO-NOT-PERSIST-1',title:'旅行,手帳;攝影 練習\\終了',dueAt:at,allDay:false,source:'UTC'
  }])
  assert.equal(parse(file(event(1,'<em>不渲染</em>')),'UTC')[0].title, '<em>不渲染</em>')
})

test('Floating time, explicit IANA zones, UTC and all-day times use unique real instants', () => {
  const src = eventAt(':20280229T101112', ';TZID="Asia/Tokyo":20280229T191112',
    ':20280229T101112Z',';VALUE=DATE:20280229',';TZID=Asia/Kathmandu:20280229T155612')
  const rows = parse(src,'Asia/Taipei')
  assert.deepEqual(rows.map(r=>r.dueAt),[at-8*3600000,at,at,undefined,at])
  assert.deepEqual(rows[3], {slot:3,uid:'DO-NOT-PERSIST-3',title:'活動 3',allDay:true,reason:'time',day:'2028-02-29'})
  const local = parse(src,'Asia/Taipei','08:01')[3]
  assert.equal(local.dueAt,Date.UTC(2028,1,29,0,1))
  assert.equal(local.allDay,true)
  for(const time of ['25:00','0:03','13:60','12:00:00',null])assert.throws(()=>parse(src,'UTC',time),errors('time'))
})

test('Skip DST gaps, repeated hours, non-hour transitions, unknown zones and invalid dates', () => {
  const dates = [';TZID=America/New_York:20260308T023000',';TZID=America/New_York:20261101T013000',
    ';TZID=Australia/Lord_Howe:20260405T014500',';TZID=Pacific/Apia:20111230T000000',
    ';TZID=Mars/Delta:20260701T130000', ';TZID=Asia/Tokyo:20260228T070000Z',
    ':20260229T010000', ':20281010T240000',':20290931T010000Z',';VALUE=DATE:20280229T080000',
    ':20280302',':19700101T000000Z',':30000101T000000Z',';VALUE=DATE;TZID=UTC:20260502']
  assert.deepEqual(parse(eventAt(...dates),'UTC').map(r=>r.reason),[
    'gap','ambiguous','ambiguous','gap','zone', ...dates.slice(5).map(()=>'invalid')])
  assert.equal(parse(eventAt(';TZID=CST:20260701T130000'),'UTC')[0].reason,'zone')
  assert.equal(parse(eventAt(';VALUE=DATE:20261101'),'America/New_York','01:30')[0].reason,'ambiguous')
})

test('Duplicate identifiers, identical title and time, multiple fields, cancellations and series', () => {
  const rows = parse(file(event(1),event(1,'其他時間'),event(3),event(4),event(5,'',undefined,'STATUS:cancelled  '),
    event(6,'',undefined,'RRULE:FREQ=WEEKLY'),event(7,'',undefined,'RECURRENCE-ID:20260101T010000Z'),
    event(8,'',undefined,'STATUS:UNKNOWN'),event(9,'',undefined,'SUMMARY:again'),
    event(10).replace(/UID:.*\r\n/,''),event(11,'\u202eX'),event(12,'X'.repeat(121)),event(13,'test\\q'),
    event(14,'test',undefined,'RDATE:20270101T010000Z')),'UTC')
  assert.deepEqual(rows.map(r=>r.reason),['repeat','repeat',undefined,'repeat','cancelled','series','series',
    'invalid','invalid','uid','title','title','title','series'])
})

test('Reject malformed or unsupported sources and enforce the byte, component and zone limits', () => {
  for(const src of [null,'',file(event())+file(event()),file(event()).replace('2.0','1.0'),file(event()).replace('END:VEVENT',''),
    file(event()).replace('BEGIN:VEVENT','BEGIN:OTHER'),file('BEGIN:VTODO','BEGIN:VEVENT','END:VEVENT','END:VTODO'),
    ' '+file(event()),file('malformed',event())])assert.throws(()=>parse(src,'UTC'),errors('format'))
  assert.throws(()=>parse(file('BEGIN:VTODO','END:VTODO'),'UTC'),errors('empty'))
  assert.throws(()=>parse(file('METHOD:CANCEL',event()),'UTC'),errors('method'))
  for(const v of ['\0','\uFFFD','\ud800'])assert.throws(()=>parse(file(event(1,v)),'UTC'),errors('encoding'))
  assert.equal(parse(file(event(1,'X'.repeat(120000))),'UTC')[0].reason,'title')
  assert.throws(()=>parse(file(event(1,'讀'.repeat(MAX_BYTES/3))),'UTC'),errors('limit'))
  assert.throws(()=>parse(file(...Array.from({length:201},(_,i)=>event(i))),'UTC'),errors('limit'))
  assert.throws(()=>parse(eventAt(...Array.from({length:33},(_,i)=>';TZID=Mars/'+i+':20260606T000000')),'UTC'),errors('limit'))
})

const sample = file(event('a','看海',undefined,'LOCATION:PRIVATE'),event('b','調琴'),event('c','看書',';VALUE=DATE:20260206'),
  event('d','不顯示',undefined,'STATUS:CANCELLED'))
function session(t,text=sample) {
  const {data,list,raw,db} = fixture(t)
  const hash = s=>createHash('sha256').update(s).digest('hex')
  let x=0
  const host = {
    current:()=>data.ok, writable:()=>true, clock:()=>data.now, zone:()=>'Asia/Taipei',
    uuid:()=>hash('task '+(++x)).slice(0,40),hash,tasks:list
  }
  const {request} = open(host)
  const read = (time='',more={})=>request({op:'read',text,time,...more})
  const review = (chosen=[0,1],previous=read(),more={})=>request({op:'review',ticket:previous.ticket,text,time:'',chosen,...more})
  const add = ({ticket,proof},more={},signal)=>request({op:'add',ticket,proof,text,time:'',confirm:true,...more},signal)
  return {data,list,host,db,raw,request,read,review,add}
}
test('Preview writes nothing. Only checked, confirmed titles enter the private task list',t=>{
  const f=session(t)
  const r=f.read()
  assert.deepEqual(r.items.map(i=>i.state||i.reason),['ready','ready','time','cancelled'])
  const a=f.review([1,0],r)
  assert.deepEqual(a.items,r.items.slice(0,2))
  assert.equal(f.data.changes.length,0)
  assert.equal(f.list.list().length,0)
  assert.doesNotMatch(JSON.stringify([r,a]),/DO-NOT-PERSIST|PRIVATE|不顯示|td_note/)
  assert.deepEqual(f.add(a),{created:2,scheduled:2})
  assert.equal(f.data.changes.length,1)
  const tasks=f.list.list()
  assert.equal(tasks.length,2)
  assert.doesNotMatch(JSON.stringify(tasks),/DO-NOT-PERSIST|PRIVATE|不顯示|看書/)
  for(const row of tasks){
    assert.match(row.id,/^td_note_ics_[0-9a-f]{48}$/)
    assert.equal(row.dueAt,at)
    assert.equal(row.createdBy,'user')
    assert.equal(row.note,'')
  }
  assert.throws(()=>f.add(a),conflict)
  assert.deepEqual(f.read().items.slice(0,2).map(i=>i.state),['linked','linked'])
  const time='12:03'
  const approved=f.review([2],f.read(time),{time})
  assert.equal(f.add(approved,{time}).created,1)
  assert.equal(f.list.list().find(r=>r.title==='看書').dueAt,Date.UTC(2026,1,6,4,3))
})
test('No implicit selections, out-of-range rows, mixed inputs or inputs after approval',t=>{
  const f=session(t)
  for(const pick of [[3],[2],[],[0,0],['0'],[-1],[0,1,7],null])assert.throws(()=>f.review(pick),errors('selection'))
  for(const args of [{proof:'bad'},{confirm:'true'},{time:'17:11'},{text:sample.replace('PRIVATE','other')}]){
    const a=f.review()
    assert.throws(()=>f.add(a,args),conflict)
    assert.throws(()=>f.add(a),conflict)
  }
  for(const req of [null,[],{op:'__proto__'},{op:'read',url:'a',text:sample,time:''},{op:'add',proof:'bad'}])
    assert.throws(()=>f.request(req),errors('input'))
  assert.throws(()=>f.review([1],f.read(),{text:sample.replace('看海','取代')}),conflict)
  assert.equal(f.list.list().length,0)
})

test('No duplicate if exported with another UID, marked done or retitled. A deletion needs a new review',t=>{
  const f=session(t)
  f.add(f.review())
  const [a,b]=f.list.list()
  f.list.update(b.id,{done:true})
  f.list.update(a.id,{title:'新標題'})
  assert.equal(f.read().items.find(i=>i.title===b.title).state,'done')
  assert.equal(f.read().items.find(i=>i.title===a.title).state,'edited')
  assert.equal(f.read('',{text:file(event('new','新標題'))}).items[0].state,'exists')
  f.list.remove(a.id)
  const slot=f.read().items.find(i=>i.title===a.title).slot
  assert.equal(f.read().items[slot].state,'removed')
  const stale=f.review([slot])
  f.add(f.review([slot]))
  f.list.remove(a.id)
  assert.throws(()=>f.add(stale),conflict)
  f.add(f.review([slot]))
  assert.equal(f.list.read(a.id).title,a.title)
})

test('Changes before or during commit abort the entire set, including a late lock or a SQLite error',t=>{
  const f=session(t)
  const orig=f.review()
  f.list.add({title:'調琴',dueAt:at+999})
  assert.throws(()=>f.add(orig),conflict)
  assert.equal(f.list.list().length,1)
  f.list.remove(f.list.list()[0].id)
  const before=f.data.changes.length
  f.raw.exec("CREATE TRIGGER fail_add BEFORE INSERT ON todos WHEN NEW.title='調琴' BEGIN SELECT RAISE(ABORT,'second'); END")
  assert.throws(()=>f.add(f.review()),/second/)
  f.raw.exec('DROP TRIGGER fail_add')
  const run=f.db.run
  f.db.run=(...args)=>{const value=run(...args); f.host.writable=()=>false;return value}
  assert.throws(()=>f.add(f.review()),conflict)
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM todos').get().n,0)
  assert.equal(f.data.changes.length,before)
})
test('Bind bounded one-use tickets to the database, active identity, clock, zone and signal',t=>{
  const f=session(t)
  const expiry=f.read()
  f.data.now+=300000
  assert.throws(()=>f.review([1],expiry),conflict)
  const expired=f.review()
  f.data.now+=120000
  assert.throws(()=>f.add(expired),conflict)
  const stale=f.review()
  f.data.now--
  assert.throws(()=>f.add(stale),conflict)
  const orphan=f.review()
  for(let i=0;i<8;i++)f.read()
  assert.throws(()=>f.add(orphan),conflict)
  const discarded=f.review()
  f.request({op:'discard',ticket:discarded.ticket})
  assert.throws(()=>f.add(discarded),conflict)
  assert.throws(()=>f.add(f.review(),{},AbortSignal.abort()),conflict)
  const a=f.review()
  const c=f.review()
  f.host.zone=()=>'Asia/Tokyo'
  assert.throws(()=>f.add(a),conflict)
  f.data.ok=false
  assert.throws(()=>f.add(c),conflict)
  assert.equal(f.data.changes.length,0)
})
test('Preview 200 events in SQLite and enforce the 20-task cap before entering a transaction',t=>{
  const f=session(t,file(...Array.from({length:200},(_,i)=>event(i,'工作 '+i))))
  assert.equal(f.read().items.length,200)
  const slots=Array.from({length:21},(_,i)=>i)
  assert.throws(()=>f.review(slots),errors('selection'))
  assert.equal(f.add(f.review(slots.slice(1))).created,20)
  assert.equal(f.read().items.filter(r=>r.state==='linked').length,20)
})

test('Calendar comparison is opt-in and private. Changing count requires another approval', t => {
  const f = session(t)
  let reads = 0
  const rows = [
    {id:'hidden-trip',src:'event',at:at-500000,end:at+1,event:{origin:'group'},title:'secret-id'},
    {id:'hidden-day',src:'plan',at:at-900000,end:at+900000,allDay:true,note:'private-note'},
    {id:'hidden-next',src:'todo',at:at+60_000,title:'private-next'},
    {id:'hidden-done',src:'todo',at,done:true}
  ]
  f.host.calendar = q => {
    reads++
    assert.deepEqual(Object.keys(q).sort(),['all','from','src','to'])
    assert.equal(q.src,'todo,plan,date,reminder,event')
    return {items:rows,total:rows.length}
  }
  const preview = f.review()
  assert.equal(reads,0)
  const check = ({ticket,proof},minutes) => f.request({op:'compare',text:sample,time:'',ticket,proof,minutes})
  const first = check(preview,1)
  assert.equal(first.changed,false)
  assert.equal(first.until,preview.until)
  assert.equal(reads,1,'two simultaneous entries use one local lookup')
  assert.ok(first.items.every(r=>r.busy.overlap===1 && r.busy.day===1 && r.busy.peers===1))
  assert.throws(()=>f.add(preview),conflict)
  f.data.now+=45_000
  const second = check(first,30)
  assert.equal(second.until,preview.until,'changing the window cannot refresh the lease')
  assert.ok(second.items.every(r=>r.busy.overlap===2))
  rows.push({id:'hidden-new',src:'reminder',at})
  const changed = f.add(second)
  assert.equal(changed.changed,true)
  assert.equal(changed.minutes,30)
  assert.equal(changed.until,preview.until)
  assert.ok(changed.items.every(r=>r.busy.overlap===3))
  assert.equal(f.list.list().length,0)
  assert.throws(()=>f.add(second),conflict)
  assert.doesNotMatch(JSON.stringify([first,second,changed]),/hidden-|private-|secret-id|DO-NOT-PERSIST|PRIVATE/)
  assert.deepEqual(f.add(changed),{created:2,scheduled:2})
  assert.equal(reads,4)
  assert.equal(f.data.changes.length,1)
  assert.throws(()=>f.add(changed),conflict)
})
test('Comparisons bind to the reviewed file, times, active profile and choices', t => {
  const f=session(t)
  let reads=0
  f.host.calendar=()=>{reads++;return {items:[],total:0}}
  function request({ticket,proof},changes={},signal) {
    return f.request({op:'compare',text:sample,time:'',ticket,proof,minutes:1,...changes},signal)
  }
  for(const patch of [{proof:'wrong'},{time:'08:30'},{text:sample.replace('看海','活動')},
    {chosen:[2]},{minutes:'30'},{minutes:0},{minutes:600},{minutes:null}])
    assert.throws(()=>request(f.review(),patch))
  assert.throws(()=>request(f.read()),conflict)
  assert.throws(()=>request(f.review(),{},AbortSignal.abort()),conflict)
  assert.equal(reads,0)
  const v=request(f.review(),{minutes:60})
  assert.throws(()=>f.add(v,{minutes:1}),errors('input'))
  f.data.now=v.until
  assert.throws(()=>f.add(v),conflict)
  assert.equal(reads,1)
  f.host.calendar=()=>{f.data.ok=false;return {items:[],total:0}}
  assert.throws(()=>request(f.review()),errors('profile_changed'))
  assert.equal(f.raw.prepare('SELECT COUNT(*) AS n FROM todos').get().n,0)
})
test('Skip only a reviewed occurrence, keep expiry, recalculate peers, require approval again', t => {
  const f = session(t)
  let reads = 0
  f.host.calendar = () => { reads++; return {items:[], total:0} }
  const compare = ({ticket, proof}) => f.request({op:'compare', text:sample, time:'', ticket, proof, minutes:60})
  const omit = ({ticket, proof}, slot, extra={}) =>
    f.request({op:'omit', text:sample, time:'', ticket, proof, slot, ...extra})
  assert.throws(() => omit(f.review(), 0), errors('selection'))
  assert.equal(reads, 0)
  for (const slot of [null, '0', -1, 0.5, 2, 3, [0]]) {
    const p = compare(f.review())
    const before = reads
    assert.throws(() => omit(p, slot), errors('selection'))
    assert.equal(reads, before)
    assert.throws(() => f.add(p), conflict)
  }
  assert.throws(() => omit(compare(f.review()), 1, {proof:'stale'}), conflict)
  assert.throws(() => omit(compare(f.review()), 1, {minutes:30}), errors('input'))
  const p = compare(f.review())
  assert.equal(p.items[1].busy.peers, 1)
  f.data.now += 38000
  const narrow = omit(p, 0)
  assert.equal(narrow.until, p.until)
  assert.equal(narrow.minutes, 60)
  assert.deepEqual(narrow.items.map(i => [i.slot,i.title,i.busy.peers]), [[1,'調琴',0]])
  assert.throws(() => f.add(p), conflict)
  assert.throws(() => omit(narrow, 1), errors('selection'))
  assert.equal(f.list.list().length, 0)
  const one = omit(compare(f.review()), 1)
  assert.deepEqual(f.add(one), {created:1,scheduled:1})
  assert.deepEqual(f.list.list().map(i => i.title), ['看海'])
})
test('An incomplete or unreadable calendar cannot silently become an unchecked import', t => {
  const f=session(t)
  const compare=({ticket,proof})=>f.request({op:'compare',ticket,proof,text:sample,time:'',minutes:120})
  for(const bad of [undefined,()=>{throw Error('PRIVATE')},()=>({items:[],total:1}),()=>({items:[],total:0,next:'page'}),
    ()=>({items:[{src:'todo',id:'secret'}],total:1})]) {
    f.host.calendar=()=>({items:[],total:0})
    const ready=compare(f.review())
    f.host.calendar=bad
    assert.throws(()=>f.add(ready),errors('calendar_unavailable'))
    assert.throws(()=>f.add(ready),conflict)
    assert.throws(()=>compare(f.review()),errors('calendar_unavailable'))
  }
  assert.deepEqual(f.data.changes,[])
  const unchecked=f.review()
  assert.ok(unchecked.items.every(row=>!('busy' in row)))
  assert.deepEqual(f.add(unchecked),{created:2,scheduled:2})
})
