// Real SQLite, no profile data or model calls.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {openFinder} from '../../os/finder/catalog.mjs'

function fixture(t){
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  sql.exec(`CREATE TABLE todos(id TEXT PRIMARY KEY,title TEXT NOT NULL,note TEXT,due_at INTEGER,
    done_at INTEGER,created_by TEXT NOT NULL,created_at INTEGER NOT NULL)`)
  const raw={taskFindRevision:0,findRevision:0},plans=[]
  const read=(method,query,...args)=>{
    assert.doesNotMatch(query,/\b(?:note|offset|messages)\b|SELECT\s+\*/i)
    const stmt=sql.prepare(query)
    if(method==='all')plans.push(...sql.prepare('EXPLAIN QUERY PLAN '+query).all(...args).map(r=>r.detail))
    return stmt[method](...args)
  }
  const db={raw,all:(...args)=>read('all',...args),get:(...args)=>read('get',...args)}
  const host={
    db,current:()=>true,fold:s=>s.normalize('NFKC').toLowerCase(),
    hash:s=>createHash('sha256').update(s).digest('hex'),token:()=>String(++serial).padStart(40,'0'),
    clock:()=>time,yield:async()=>{beats++}
  }
  let serial=0,time=0,beats=0
  const find=openFinder(host)
  const add=sql.prepare(`INSERT INTO todos VALUES(?,?,'未顯示的內文',?,?,?,?)`)
  const insert=(id,title,done=null,createdBy='user',due=null,created=1704500000000)=>{
    add.run(id,title,due,done,createdBy,created)
    raw.taskFindRevision++
  }
  const page=(q='潮水',options={})=>find({op:'search',group:'tasks',q,...options})
  const open=row=>find({op:'open',ticket:row.ticket})
  const take=visit=>find({op:'take',...visit})
  const check=token=>find({op:'check',tokens:[token]}).then(r=>r.current)
  return {find,raw,insert,page,open,take,check,advance:ms=>{time+=ms},sql,host,plans,beats:()=>beats}
}
const stale={status:409}

test('displayed script is searchable but the original title and receipt stay intact',async t=>{
  const f=fixture(t)
  let calls=0
  f.host.displayHans=s=>{
    calls++
    return s.replaceAll('海風','海风').replaceAll('公車站','公交站')
  }
  f.insert('private','公車站和海風')
  f.insert('actor','公車站的海風',null,'role')
  f.insert('other','海风')
  f.insert('spare','公車站')
  f.insert('result','ＷＩＤＥ４０３')
  assert.equal((await f.page('wide403')).items.length,1)
  assert.equal(calls,0)
  const simplified=await f.page('公交站')
  assert.deepEqual(simplified.items.map(r=>r.title),['公車站','公車站和海風'])
  for(const q of ['海风','海風']){
    assert.deepEqual((await f.page(q)).items.map(r=>r.title),['海风','公車站和海風'])
  }
  assert.equal((await f.take(await f.open(simplified.items[0]))).id,'spare')
  f.sql.exec("UPDATE todos SET title='公交站和海风' WHERE id='private'")
  await assert.rejects(f.open(simplified.items[1]),stale)
})
test('personal titles only, normalized width, state, calendar dates, no note or raw identifier in results',async t=>{
  const f=fixture(t)
  const when=1704600000000
  f.insert('td_note_restore_'+'a'.repeat(40),'潮水 ＡＢＣ',null,'user',when)
  f.insert('td_note_earlier','潮水 ABC',when)
  f.insert('different','潮水 abc',null,'role')
  f.insert('private','其他')
  f.insert('broken','潮水',null,'user',-2)
  f.insert('invalid\nid','潮水')
  const rows=await f.page('潮水 abc')
  assert.deepEqual(rows.items.map(r=>[r.kind,r.title,r.due,r.done,r.at]),[
    ['task','潮水 ＡＢＣ',when,false,1704500000000],['task','潮水 ABC',null,true,when]])
  assert.doesNotMatch(JSON.stringify(rows),/未顯示|td_|different|createdBy|note/i)
  assert.equal((await f.page('內文')).items.length,0)
  assert.equal((await f.page('潮水',{status:'done'})).items.length,1)
  assert.equal((await f.page('潮水',{status:'open'})).items.length,1)
  const visit=await f.open(rows.items[0])
  assert.equal(visit.page,'Workspace')
  assert.deepEqual(Object.keys(visit).sort(),['page','token'])
  await assert.rejects(f.take({...visit,page:'Files'}),stale)
  const target=await f.take(visit)
  assert.equal(target.id,'td_note_restore_'+'a'.repeat(40))
  assert.deepEqual(Object.keys(target).sort(),['id','ready'])
  await assert.rejects(f.take(visit),stale)
  assert.equal(await f.check(target.ready),true)
  f.raw.findRevision++
  assert.equal(await f.check(target.ready),true)
  f.raw.taskFindRevision++
  assert.equal(await f.check(target.ready),false)
  await assert.rejects(f.open(rows.items[1]),stale)
})

test('open tasks precede completed ones across a page boundary, forward/back are reversible for equal timestamps',async t=>{
  const f=fixture(t)
  const ids=[]
  for(let i=0;i<35;i++){
    const title='潮水 '+String(i)
    f.insert('task_'+i,title,i%2?null:1704600000000)
    ids.push({title,done:i%2===0})
  }
  const expected=ids.reverse().sort((a,b)=>Number(a.done)-Number(b.done))
  const pages=[]
  let after
  do{
    const result=await f.page('潮水',{after})
    pages.push(result)
    after=result.more
  }while(after)
  const titles=row=>row.items.map(r=>r.title)
  assert.deepEqual(pages.flatMap(titles),expected.map(x=>x.title))
  assert.deepEqual(pages.map(r=>r.items.length),[12,12,11])
  const second=await f.page('潮水',{after:pages[2].back})
  assert.deepEqual(titles(second),titles(pages[1]))
  assert.deepEqual(titles(await f.page('潮水',{after:second.back})),titles(pages[0]))
  const ref=pages[0].more
  await assert.rejects(f.page('潮水',{status:'open',after:ref}),stale)
  await assert.rejects(f.page('潮',{after:ref}),stale)
  assert.deepEqual(titles(await f.page('潮水',{status:'open'})),expected.filter(x=>!x.done).slice(0,12).map(x=>x.title))
  f.insert('later','潮水 36')
  await assert.rejects(f.page('潮水',{after:ref}),stale)
})

test('a late editor cannot re-open a deleted, renamed, reassigned, stale or released task',async t=>{
  const f=fixture(t)
  f.insert('task_private','潮水')
  const findRow=async()=> (await f.page()).items[0]
  const old=await f.open(await findRow())
  f.sql.exec("UPDATE todos SET title='潮水修改'")
  await assert.rejects(f.take(old),stale)
  const renamed=await f.open(await findRow())
  f.sql.exec("UPDATE todos SET created_by='other'")
  await assert.rejects(f.take(renamed),stale)
  f.sql.exec("UPDATE todos SET created_by='user'")
  const page=await f.page()
  await f.find({op:'release',batch:page.batch})
  await assert.rejects(f.open(page.items[0]),stale)
  const visit=await f.open(await findRow())
  f.advance(30000)
  await assert.rejects(f.take(visit),stale)
  const last=await f.open(await findRow())
  f.sql.exec("DELETE FROM todos")
  await assert.rejects(f.take(last),stale)
  for(const opts of [{status:'all'},{status:null},{status:true},{room:'dm'},{day:'2027-01-02'},{group:'roles',status:'open'}])
    await assert.rejects(f.page('潮水',opts),{status:400})
})

test('large task scans yield between bounded reads and stop after a write, a cancellation or owner change',async t=>{
  const f=fixture(t)
  f.insert('intended','潮水')
  f.sql.exec(`WITH RECURSIVE series(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM series WHERE i<12500)
    INSERT INTO todos SELECT 'other_'||i,'札記 '||i,'潮水',null,null,'user',1704500000000 FROM series`)
  const page=await f.page()
  assert.equal(page.items.length,1)
  assert.ok(f.beats()>=8)
  assert.ok(f.plans.some(s=>/INTEGER PRIMARY KEY/.test(s)))
  assert.ok(f.plans.every(s=>!/TEMP B-TREE/.test(s)))
  const ctrl=new AbortController()
  f.host.yield=async()=>ctrl.abort()
  await assert.rejects(f.find({op:'search',group:'tasks',q:'潮水'},ctrl.signal),stale)
  f.host.yield=async()=>{f.raw.taskFindRevision++}
  await assert.rejects(f.page(),stale)
  f.host.yield=async()=>{f.host.current=()=>false}
  await assert.rejects(f.page(),stale)
})
