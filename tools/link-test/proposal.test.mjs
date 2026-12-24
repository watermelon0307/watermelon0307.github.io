import {createHash,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import test from 'node:test'
import {open, guestWindows} from '../../os/link-agenda.mjs'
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

function together(t) {
  const c=fixture(t)
  const guest={owner:randomUUID(),key:'g_readonly',character:'c_hello',name:'同名',epoch:randomUUID()}
  const invited={owner:guest.owner,key:guest.key,mine:true,name:guest.name}
  const proof={
    info:{me:{id:guest.owner},id:c.b.room,kind:'group',guests:[invited]},
    scope:{enabled:true,consent:true,epoch:guest.epoch,guests:[{...invited}],lines:[{text:'PRIVATE'}]},
  }
  c.b={...c.b,action:'suggestGuest',guest}
  const reads=[], days=new Map()
  c.env.uuid=randomUUID
  c.env.hash=text=>createHash('sha256').update(text).digest('hex')
  c.env.seat=()=>begin-1
  c.env.participants=async(...args)=>{reads.push(args);return proof}
  c.env.schedule=()=>({wall:at=>at+8*3600000,grid:d=>days.get(d)??new Uint8Array(1440).fill(1)})
  return {...c,reads,days,proof}
}


// Both people can have a guest in the same room. A response must use
// the recipient's verified seat and the authoritative published slots.
function voting(t){
  const c=together(t)
  const {minutes,starts,guest,room,audienceVersion}=c.b
  const plan={id:randomUUID(),mine:false,organizer:'遠星',title:'手作日',minutes,starts,
    counts:[0,1],responses:1,audience:3,choices:null,vote:0,chosen:null,
    canCancel:false,version:'d'.repeat(32),ends:starts[1]+minutes*min}
  c.current.items.push(plan)
  c.b={action:'checkGuest',guest,room,id:plan.id,audienceVersion,vote:0}
  return {...c,plan}
}
test('a poll recipient can compare their own guest without voting or disclosing the schedule',async t=>{
  const {client,b,plan,days,a,current,calls,reads,data,query,env}=voting(t)
  const sig=new AbortController().signal
  const first=new Uint8Array(1440).fill(2)
  first[20*60+59]=0
  days.set('2027-07-01',first)
  data.push({src:'todo',at:a+day+min,id:'hidden',title:'PRIVATE'})
  const before=structuredClone(current)
  const result=await client.request(b,sig)
  assert.deepEqual(current,before)
  assert.deepEqual(calls,[[b.room,sig]])
  assert.deepEqual(reads,[[b.room,sig]])
  assert.equal(query.length,1)
  assert.equal(result.id,plan.id)
  assert.deepEqual(result.starts,plan.starts)
  assert.deepEqual(result.counts,[{overlap:0,day:0,guest:'busy'},{overlap:1,day:0,guest:'routine'}])
  assert.equal(result.zone,'Asia/Taipei')
  assert.match(result.revision,/^[0-9a-f]{64}$/)
  for(const value of [...Object.values(b.guest),'PRIVATE','hidden',b.room,'遠星',String(begin-1)])
    assert(!JSON.stringify(result).includes(value),value)
  // Another member's vote does not change my form.
  plan.version='a'.repeat(32)
  plan.responses++
  plan.counts[0]++
  assert.deepEqual(await client.request(b,sig),result)
  first.fill(2)
  assert.equal((await client.request(b,sig)).counts[0].guest,'saved')
  env.seat=()=>begin-2
  assert.notEqual((await client.request(b,sig)).revision,result.revision)
  assert.equal(plan.choices,null)
})
test('a poll comparison refuses extra times, another seat, loss of consent and a stale vote',async t=>{
  for(const why of ['extra','id','guest','vote','unknown','confirmed','changed','closed','audience','roster',
      'mine','epoch','consent','abort','replaced','invalid','schedule','zone','late','missing','calendar']){
    const {b,client,env,query,plan,current,proof,calls,reads}=voting(t)
    const ctrl=new AbortController()
    if(why==='extra')b.starts=plan.starts
    if(why==='id')b.id=''
    if(why==='guest')b.guest={...b.guest,private:true}
    if(why==='vote')b.vote='0'
    if(why==='unknown')b.id=randomUUID()
    if(why==='confirmed'){plan.chosen=2}
    if(why==='changed')plan.vote++
    if(why==='closed')current.now=plan.starts[0]
    if(why==='audience')current.audienceVersion='9'.repeat(32)
    if(why==='roster')proof.info.me.id=randomUUID()
    if(why==='mine')proof.info.guests[0].mine=false
    if(why==='epoch')proof.scope.epoch=randomUUID()
    if(why==='consent')proof.scope.consent=false
    if(why==='abort')env.participants=async()=>{ctrl.abort();return proof}
    if(why==='replaced')env.read=async()=>{env.seat=()=>begin;return current}
    if(why==='invalid')env.read=async()=>{env.valid=false;return current}
    if(why==='schedule')env.schedule=()=>null
    if(why==='zone')env.read=async()=>{process.env.TZ='UTC';return current}
    if(why==='late')env.participants=async()=>{current.now=plan.starts[0];return proof}
    if(why==='missing')env.read=async()=>{throw Object.assign(Error('PRIVATE'),{code:'LINK_FORBIDDEN'})}
    if(why==='calendar')env.calendar=()=>{env.seat=()=>null;return {items:[],total:0}}
    await assert.rejects(client.request(b,ctrl.signal),e=>[400,409].includes(e.status)&&!e.message.includes('PRIVATE'),why)
    assert.equal(query.length,0,why)
    if(['extra','id','guest','vote'].includes(why))assert.equal(calls.length+reads.length,0)
    assert.equal(plan.choices,null)
  }
})

test('a fresh local role or profile invalidates the first read even when times and names match',async t=>{
  const {env,client,b}=together(t)
  const signal=new AbortController().signal
  const x=await client.request(b,signal)
  assert.match(x.revision,/^[0-9a-f]{64}$/)
  assert.equal(x.revision,(await client.request(b,signal)).revision)
  assert.notEqual(x.revision,(await open(env).request(b,signal)).revision)
  env.seat=()=>begin
  const y=await client.request(b,signal)
  assert.deepEqual(y.rows,x.rows)
  assert.notEqual(y.revision,x.revision)
  assert(!JSON.stringify(x).includes(String(begin-1)))
})
test('compare against a guest on request, respecting half-open intervals and both calendars',async t=>{
  const {b,client,query,calls,a,reads,days,data}=together(t)
  const grid=new Uint8Array(1440).fill(2)
  grid.fill(0,20*60,21*60)
  days.set('2027-07-01',grid)
  data.push({at:a-30*min,src:'todo',id:'hidden-a',title:'PRIVATE'})
  data.push({at:a+day+30*min,src:'todo',id:'hidden-b',title:'PRIVATE'})
  const signal=new AbortController().signal
  const {guest,...regular}=b
  const own=await client.request({...regular,action:'suggest'},signal)
  assert.equal(reads.length,0)
  assert.equal(own.rows[0].overlap,false)
  assert.equal('guest' in own.rows[0],false)
  const result=await client.request(b,signal)
  assert.deepEqual(reads,[[b.room,signal]])
  assert.deepEqual(calls,[[b.room,signal],[b.room,signal]])
  assert.equal(query.length,2)
  assert.equal(result.rows[0].overlap,true)
  assert.equal(result.rows[0].mine,false)
  assert.equal(result.rows[0].guest,'busy')
  // −60 overlaps the private deadline at −30. At equal distance later comes first.
  assert.deepEqual(result.rows[0].alternatives.map(x=>x.start),[a+60*min,a+90*min])
  assert(result.rows[0].alternatives.every(x=>x.guest==='saved'))
  assert.equal(result.rows[1].mine,true)
  assert.equal(result.rows[1].guest,'routine')
  assert(!JSON.stringify(result).includes(b.room))
  for(const value of [...Object.values(guest),'PRIVATE','hidden-a','hidden-b'])assert(!JSON.stringify(result).includes(value))
})

test('malformed references, changed identities, lost consent and damaged days fail closed',async t=>{
  for(const flag of ['extra','spoof','unknown','no-seat','changed','login','offline','scope','epoch','room','owner','key','name','mine','missing','schedule','grid','abort']){
    const {b,client,proof,env,query,reads}=together(t)
    const ctrl=new AbortController()
    if(flag==='extra')b.title='private'
    if(flag==='spoof')b.guest.style='private'
    if(flag==='unknown')b.guest.epoch=123
    if(flag==='no-seat')env.seat=()=>null
    if(flag==='changed'){
      let born=1
      env.seat=()=>born++
    }
    if(flag==='scope')proof.scope.consent=false
    if(flag==='epoch')proof.scope.epoch=randomUUID()
    if(flag==='room')proof.info.id=randomUUID()
    if(flag==='owner')proof.info.me.id=randomUUID()
    if(flag==='key')proof.scope.guests[0].key='new'
    if(flag==='name')proof.info.guests[0].name='changed'
    if(flag==='mine')proof.info.guests[0].mine=false
    if(flag==='missing')proof.scope.guests=[]
    if(flag==='schedule')env.schedule=()=>null
    if(flag==='grid')env.schedule=()=>({wall:t=>t,grid:()=>new Uint8Array(900)})
    if(flag==='login')env.participants=async()=>{env.valid=false;return proof}
    if(flag==='offline')env.participants=async()=>{throw Error('PRIVATE')}
    if(flag==='abort')env.participants=async()=>{ctrl.abort();return proof}
    await assert.rejects(client.request(b,ctrl.signal),e=>!e.message.includes('PRIVATE'),flag)
    assert.equal(query.length,0,flag)
    if(['unknown','spoof','extra','no-seat'].includes(flag))assert.equal(reads.length,0)
  }
})

test('guest windows span dates and use actual minutes across both DST transitions',()=>{
  const midnight=Date.parse('2027-07-01T23:45Z')
  const values=new Map()
  const dayGrid=date=>{
    if(!values.has(date))values.set(date,new Uint8Array(1440).fill(2))
    return values.get(date)
  }
  dayGrid('2027-07-02')[0]=0
  assert.deepEqual(guestWindows([midnight],15,x=>x,dayGrid),['saved'])
  assert.deepEqual(guestWindows([midnight],30,x=>x,dayGrid),['busy'])
  const clock=Date.parse('2027-07-01T01:45Z')
  dayGrid('2027-07-01').fill(0,120,180)
  const spring=at=>at<clock+15*min?at:at+60*min
  assert.deepEqual(guestWindows([clock],30,spring,dayGrid),['saved'])
  const fall=at=>at<clock+15*min?at:at-60*min
  dayGrid('2027-07-01')[60]=0
  assert.deepEqual(guestWindows([clock],30,fall,dayGrid),['busy'])
  assert.throws(()=>guestWindows([clock],181,x=>x,dayGrid),/guest_unavailable/)
  assert.throws(()=>guestWindows([clock],15,x=>x,()=>null),/guest_unavailable/)
  assert.throws(()=>guestWindows(Array(49).fill(clock),15,x=>x,dayGrid),/guest_unavailable/)
})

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
