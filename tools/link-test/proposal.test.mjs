import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {open} from '../../os/link-agenda.mjs'
import {draft, localMinute, minute, optionsFor, proposedTimes} from '../../os/link-plans.mjs'

const min=60000, day=24*60*min, begin=Date.parse('2027-07-01T00:00Z')
function fixture(t) {
  const initial=process.env.TZ
  process.env.TZ='Asia/Taipei'
  t.after(()=>{if(initial==null) delete process.env.TZ;else process.env.TZ=initial})
  const room=randomUUID(),version='c'.repeat(32),a=begin+12*60*min
  const current={room,now:begin,changed:false,audienceVersion:version,audience:3,items:[]}
  const b={action:'suggest',room,audienceVersion:version,starts:[a,a+day],minutes:60}
  const query=[],calls=[],data=[]
  const env={
    valid:true,
    clock:()=>begin,current:()=>env.valid,
    read:async(...args)=>{calls.push(args);return current},
    calendar:q=>{query.push(q);return {items:data,total:data.length}},
    get tasks(){throw Error('No personal task writes or lookup by room')}
  }
  return {env,calls,query,b,current,data,a,client:open(env)}
}
const reject=(p,message,status=409)=>assert.rejects(p,{message,status})

test('a draft does not require a name for a local comparison',t=>{
  const {b}=fixture(t)
  const form={starts:b.starts.map(localMinute).reverse(),minutes:60}
  assert.deepEqual(proposedTimes(form,begin),{starts:b.starts,minutes:60})
  assert.throws(()=>draft({...form,title:''},begin),/活動名稱/)
  assert.deepEqual(draft({...form,title:'看展'},begin),{title:'看展',starts:b.starts,minutes:60})
  assert.deepEqual(form.starts,b.starts.map(localMinute).reverse())
})

test('one group read without details, one private query and no title or record key in result',async t=>{
  const {b,client,calls,query,data,a}=fixture(t)
  const signal=new AbortController().signal
  data.push({src:'todo',id:'do-not-return',at:a,title:'private',note:'hidden'},
    {src:'plan',id:'flat',at:a+day-12*60*min,end:a+day+4*60*min,allDay:true},
    {src:'todo',id:'tomorrow',at:a+day+60*min})
  const result=await client.request(b,signal)
  assert.deepEqual(calls,[[b.room,signal]])
  assert.equal(query.length,1)
  assert.deepEqual(query[0],{from:'2027-06-30',to:'2027-07-03',src:'todo,plan,date,reminder,event',all:true})
  assert.deepEqual(result,{minutes:60,now:begin,zone:'Asia/Taipei',rows:[
    {at:a,overlap:true,day:false,alternatives:[{start:a+30*min,day:false},{start:a+60*min,day:false}]},
    {at:a+day,overlap:false,day:true,alternatives:[]}
  ]})
})

test('invalid requests never read a room or a calendar',async t=>{
  const {b,client,calls,query,a}=fixture(t)
  for(const change of [{minutes:57},{minutes:'60'},{extra:true},{title:'x'},{room:'xx'},
    {starts:[a]},{starts:[a,a]},{starts:[a+day,a]},{starts:[a+1,a+day]},
    {starts:[{},a+day]}, {starts:Array.from({length:7},(_,i)=>a+i*day)},
    {audienceVersion:'abc'}, {confirm:true}, {busyOnly:false}])
    await reject(client.request({...b,...change}),'invalid',400)
  assert.equal(calls.length+query.length,0)
})

test('inaccessible, stale, expired and revoked requests stop before the local calendar',async t=>{
  for(const flag of ['room','member','end','clock','small','login','stop','auth','rpc']){
    const {client,b,current,query,env}=fixture(t)
    const c=new AbortController()
    env.read=async()=>{
      if(flag==='room')current.room=randomUUID()
      if(flag==='member')current.audienceVersion='b'.repeat(32)
      if(flag==='end')current.now=b.starts[0]-4*min
      if(flag==='clock')current.now=b.starts[1]-91*day
      if(flag==='small')current.audience=1
      if(flag==='login')env.valid=false
      if(flag==='stop')c.abort()
      if(flag==='auth')throw Object.assign(Error('gone'),{code:'LINK_FORBIDDEN'})
      if(flag==='rpc')throw Error('unavailable')
      return current
    }
    await assert.rejects(client.request(b,c.signal))
    assert.equal(query.length,0,flag)
  }
})

test('six overlapping options have bounded replacements which never repeat originals',async t=>{
  const {client,b,a,data,query}=fixture(t)
  b.starts=Array.from({length:6},(_,i)=>a+5*i*min)
  b.minutes=180
  data.push({src:'todo',id:'A',at:a+30*min})
  const result=await client.request(b)
  assert.equal(query.length,1)
  assert.equal(result.rows.length,6)
  for(const row of result.rows){
    assert.equal(row.overlap,true)
    assert.equal(row.alternatives.length,2)
    for(const {start} of row.alternatives)assert.ok(start>a+30*min&&!b.starts.includes(start))
  }
})

test('a partial or oversized calendar is not reported as available',async t=>{
  const {client,b,env}=fixture(t)
  env.calendar=()=>({items:[],total:3001,next:'remaining'})
  await reject(client.request(b),'calendar_unavailable')
  env.calendar=()=>{env.valid=false;return {items:[],total:0}}
  await reject(client.request(b),'profile_changed')
})

test('alternatives respect a five-minute lead and ninety-day horizon',t=>{
  fixture(t)
  const first=begin+5*min,last=begin+90*day
  const opts=optionsFor([first,last],30,begin)
  assert.ok(opts[0].every(x=>x>first))
  assert.ok(opts[1].every(x=>x<last))
  assert.equal(optionsFor([begin,last],30,begin),null)
  assert.equal(optionsFor([first,last+5*min],30,begin),null)
})

test('no invisible DST adjustments or ambiguous second hour in an editable date',t=>{
  fixture(t)
  process.env.TZ='America/New_York'
  const start=Date.parse('2027-03-13T02:30:00-05:00')
  const after=Date.parse('2027-03-14T03:30:00-04:00')
  assert.ok(!optionsFor([start,start+3*day],60,start-day)[0].includes(after))
  const fall=Date.parse('2027-11-07T01:30:00-04:00')
  assert.equal(optionsFor([fall,fall+60*min],60,fall-day),null)
  assert.ok(optionsFor([fall,fall+day],60,fall-day).flat().every(x=>minute(localMinute(x))===x))
})
