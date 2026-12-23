import {test} from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {fixture} from './todo-fixture.mjs'
import {parse,windowOf} from '../../os/agenda-ics.mjs'
import {open} from '../../os/agenda-import.mjs'

const calendar=(...events)=>['BEGIN:VCALENDAR','VERSION:2.0',...events,'END:VCALENDAR',''].join('\r\n')
const event=(rule='FREQ=WEEKLY;COUNT=5',start=':20270301T083000Z',extra='',id='private-uid',title='社團排練')=>
  ['BEGIN:VEVENT','UID:'+id,'SUMMARY:'+title,'DTSTART'+start,rule?'RRULE:'+rule:'',extra,'END:VEVENT'].join('\r\n')
const dates=(from='2027-03-01',through='2027-03-31')=>({from,through})
const read=(e,range=dates(),time='',zone='UTC')=>parse(calendar(e),zone,time,range)
const days=rows=>rows.map(r=>r.occurrence||r.reason)
const code=key=>e=>e.message===key
const iso=r=>new Date(r.dueAt).toISOString()

test('No expansion by default. Use source days, keep independent events and never invent future tasks',()=>{
  const body=calendar(event(),event('',':20280606T020000Z','','another','單次'))
  const initial=parse(body,'UTC')
  assert.deepEqual(initial[0],{slot:0,reason:'series',title:'社團排練',expandable:true})
  const rows=parse(body,'America/Los_Angeles','',dates('2027-03-08','2027-03-22'))
  assert.deepEqual(days(rows),['2027-03-08','2027-03-15','2027-03-22',undefined])
  assert.deepEqual(rows.map(r=>r.slot),[0,1,2,3])
  assert.equal(rows.at(-1).dueAt,initial[1].dueAt)
  const late=read(event(),dates('2027-04-01','2027-04-10'))
  assert.deepEqual(days(late),['outside'])
  assert.equal(late[0].dueAt,undefined)
})
test('Weekly groups use a configurable week start, an interval, ordered weekdays and COUNT before exclusions',()=>{
  const series=event('FREQ=WEEKLY;BYDAY=SU,MO,WE;INTERVAL=2;WKST=SU;COUNT=7',undefined,
    'EXDATE:20270303T083000Z,20270314T083000Z\r\nEXDATE:20270328T083000Z')
  assert.deepEqual(days(read(series)),['2027-03-01','2027-03-15','2027-03-17','2027-03-29'])
  assert.deepEqual(days(read(series,dates('2027-03-16','2027-03-30'))),['2027-03-17','2027-03-29'])
  assert.deepEqual(days(read(event('freq=weekly;byday=su,mo;interval=2;count=4'))),
    ['2027-03-01','2027-03-07','2027-03-15','2027-03-21'])
  const gap=read(event('FREQ=DAILY;INTERVAL=3;COUNT=2',undefined,'EXDATE:20270301T083000Z'))
  assert.deepEqual(days(gap),['2027-03-04'])
})
test('All-day series respect the leap day, inclusive UNTIL and explicit choice of time',()=>{
  const body=event('FREQ=DAILY;UNTIL=20280301',';VALUE=DATE:20280228','EXDATE;VALUE=DATE:20280228')
  const range=dates('2028-02-28','2028-03-03')
  const first=read(body,range)
  assert.deepEqual(days(first),['2028-02-29','2028-03-01'])
  assert(first.every(r=>r.day===r.occurrence&&r.reason==='time'&&!r.dueAt))
  const timed=read(body,range,'07:30','Asia/Taipei')
  assert.deepEqual(timed.map(iso),['2028-02-28T23:30:00.000Z','2028-02-29T23:30:00.000Z'])
})
test('Source wall time remains stable through DST, floating times follow the viewer, UTC UNTIL is inclusive',()=>{
  const rule='FREQ=WEEKLY;UNTIL=20270315T130000Z'
  const start=';TZID=America/New_York:20270301T090000'
  const rows=read(event(rule,start),dates(),'','Asia/Tokyo')
  assert.deepEqual(rows.map(iso),['2027-03-01T14:00:00.000Z','2027-03-08T14:00:00.000Z','2027-03-15T13:00:00.000Z'])
  const before=read(event(rule.replace('130000','125959'),start))
  assert.equal(before.length,2)
  const local=read(event('FREQ=WEEKLY;UNTIL=20270315T090000',':20270301T090000'),dates(),'','America/New_York')
  assert.deepEqual(local.map(iso),rows.map(iso))
  const ex=read(event(rule,start,'EXDATE;TZID=America/New_York:20270315T090000'))
  assert.deepEqual(ex.map(iso),before.map(iso))
})
test('Missing and repeated wall times cannot become tasks. A missing local meeting does not consume COUNT',()=>{
  const e=event('FREQ=DAILY;COUNT=3',';TZID=America/New_York:20270313T023000')
  const rows=read(e)
  assert.deepEqual(days(rows),['2027-03-13','2027-03-14','2027-03-15','2027-03-16'])
  assert.equal(rows[1].reason,'gap')
  assert(!rows[1].dueAt)
  assert.deepEqual(days(read(e,dates('2027-03-16','2027-03-17'))),['2027-03-16'])
  const autumn=read(event('FREQ=DAILY;COUNT=3',';TZID=America/New_York:20271106T013000'),dates('2027-11-01','2027-11-10'))
  assert.equal(autumn[1].reason,'ambiguous')
  assert(!autumn[1].dueAt)
  const all=read(event('FREQ=DAILY;COUNT=3',';VALUE=DATE:20270313'),dates(),'02:30','America/New_York')
  assert.deepEqual(days(all),['2027-03-13','2027-03-14','2027-03-15'])
  assert.equal(all[1].reason,'gap')
})
test('Unsupported constraints, duplicate UIDs, cancellations and unreadable exceptions fail closed',()=>{
  for(const rule of ['FREQ=MONTHLY;BYSETPOS=1','FREQ=YEARLY;BYYEARDAY=1','FREQ=DAILY;COUNT=0','FREQ=DAILY;COUNT=367','FREQ=WEEKLY;BYDAY=-1MO',
    'FREQ=DAILY;BYDAY=MO','FREQ=WEEKLY;BYDAY=TU','FREQ=WEEKLY;BYDAY=MO,MO','FREQ=WEEKLY;WKST=ZZ',
    'FREQ=WEEKLY;INTERVAL=0','FREQ=WEEKLY;COUNT=1;COUNT=2','FREQ=DAILY;UNTIL=20270303',
    'FREQ=DAILY;UNTIL=20270302T083000','FREQ=WEEKLY;UNTIL=20270315T083000Z;COUNT=1','FREQ=DAILY;BYHOUR=7']){
    assert.deepEqual(days(read(event(rule))),['series'],rule)
  }
  for(const extra of ['EXDATE:broken','EXDATE:20270308T083000','EXDATE;VALUE=DATE:20270308',
    'EXDATE:20270308T083000Z,','RDATE:20270308T083000Z','EXRULE:FREQ=WEEKLY','RRULE:FREQ=WEEKLY',
    'RECURRENCE-ID:20270308T083000Z']){
    assert.deepEqual(days(read(event(undefined,undefined,extra))),['series'],extra)
  }
  const override=calendar(event(),event('',undefined,'RECURRENCE-ID:20270308T083000Z\r\nSTATUS:CANCELLED'))
  assert.deepEqual(days(parse(override,'UTC','',dates())),['series','cancelled'])
  assert.deepEqual(days(read(event(undefined,undefined,'STATUS:CANCELLED'))),['cancelled'])
})
test('Bounded source dates and materialization. No silent truncation or scanning centuries of old daily meetings',()=>{
  for(const v of [null,[],{},dates('2027-02-29'),dates('2027-03-31','2027-03-01'),dates('2027-01-01','2027-03-04'),
    dates('2027-03-01','3000-01-01'),dates('1969-12-30','1970-01-01'),{...dates(),other:1}]){
    assert.throws(()=>windowOf(v),code('range'))
  }
  const range=dates('2999-10-31','2999-12-31')
  assert.equal(read(event('FREQ=DAILY',':19700102T080000Z'),range).length,62)
  const dense=calendar(...Array.from({length:4},(_,i)=>event('FREQ=DAILY',undefined,'','uid'+i,'社團'+i)))
  assert.throws(()=>parse(dense,'UTC','',dates('2027-03-01','2027-04-30')),code('expansion'))
  assert.equal(parse(dense,'UTC','',dates()).length,124)
  const same=calendar(event('FREQ=DAILY;COUNT=1'),event('',undefined,'','other'))
  assert.deepEqual(days(parse(same,'UTC','',dates())),['2027-03-01','repeat'])
})

function session(t){
  const {list,data}=fixture(t)
  const hash=s=>createHash('sha256').update(s).digest('hex')
  let id=0
  const host={tasks:list,hash,zone:()=>'Asia/Taipei',uuid:()=>hash(String(++id)),clock:()=>data.now,current:()=>data.ok,writable:()=>true}
  const {request}=open(host)
  const body={text:calendar(event(undefined,undefined,'DESCRIPTION:PRIVATE')),time:'',range:dates()}
  const read=(extra={})=>request({op:'read',...body,...extra})
  const review=(chosen,origin=read(),extra={})=>request({op:'review',...body,chosen,ticket:origin.ticket,...extra})
  const add=({ticket,proof},extra={})=>request({op:'add',ticket,proof,confirm:true,...body,...extra})
  return {list,data,host,read,review,add,request}
}
test('One review per chosen range. Changing it invalidates a ticket even if the visible result is identical',t=>{
  const f=session(t)
  const range=dates('2027-03-01','2027-03-30')
  assert.deepEqual(f.read().items,f.read({range}).items)
  assert.throws(()=>f.review([0],f.read(),{range}),code('changed'))
  const proof=f.review([1,0])
  assert.throws(()=>f.add(proof,{range}),code('changed'))
  assert.throws(()=>f.add(proof),code('changed'))
  assert.throws(()=>f.request({op:'discard',ticket:'x',range}),code('input'))
  assert.throws(()=>f.read({range:undefined}),code('input'))
  assert.throws(()=>f.review([0,0]),code('selection'))
  assert.throws(()=>f.review([1],f.read(),{range:{...range,more:true}}),code('range'))
  assert.equal(f.list.list().length,0)
  const next=f.review([0])
  f.host.zone=()=>'Asia/Tokyo'
  assert.throws(()=>f.add(next),code('changed'))
  assert.equal(f.list.list().length,0)
})
test('Import a subset, change range and edit or delete a task. Keep occurrence identity without retaining the file',t=>{
  const f=session(t)
  const first=f.read()
  assert.ok(first.items.every(r=>r.occurrence&&r.state==='ready'))
  const ok=f.review([0,2],first)
  assert.doesNotMatch(JSON.stringify([first,ok]),/private-uid|PRIVATE|td_note|RRULE/)
  assert.deepEqual(f.add(ok),{created:2,scheduled:2})
  const items=f.list.list()
  assert.equal(new Set(items.map(r=>r.id)).size,2)
  assert.doesNotMatch(JSON.stringify(items),/private-uid|PRIVATE|RRULE/)
  const range=dates('2027-03-08','2027-04-04')
  const next=f.read({range})
  assert.deepEqual(next.items.map(r=>r.state),['ready','linked','ready','ready'])
  assert.throws(()=>f.review([1],next,{range}),code('selection'))
  const changed=f.read({range,text:calendar(event().replace('社團排練','更名後'))})
  assert.equal(changed.items[1].state,'edited')
  const row=items.find(r=>new Date(r.dueAt).getUTCDate()===15)
  f.list.remove(row.id)
  const again=f.read({range})
  assert.equal(again.items[1].state,'removed')
  const restore=f.review([1],again,{range})
  assert.equal(restore.items[0].state,'removed')
  assert.equal(f.add(restore,{range}).created,1)
  assert.equal(f.list.list().length,2)
})
