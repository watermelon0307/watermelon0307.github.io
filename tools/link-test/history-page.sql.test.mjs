// Disposable PostgreSQL, private socket and local test identities only.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {withRoomDatabase} from './rooms-postgres.mjs'

await withRoomDatabase('20270301_warmth_link_history_page.sql',async({db,person,load,one})=>{
  const owner=await person('林森'),a=await person('小文'),b=await person('小文'),other=await person('路人')
  for(const p of [a,b]){
    await owner.call('request',p.code)
    await p.call('respond',(await p.call('requests')).incoming[0].id,true)
  }
  const {room}=await owner.call('group_create','晴天社',[a.id,b.id])
  const page=(p,...args)=>p.call('history_page',room,...args)
  const send=(p,body)=>p.call('send',room,'text',body,{},randomUUID())
  const marker=await send(a,'今天帶了三個麵包。')
  const original=await owner.call('history',room)
  await load()
  await load()
  assert.deepEqual(await owner.call('history',room),original)
  for(const role of ['anon','authenticated','service_role']){
    const privilege=await one(db,`select has_function_privilege($1::name,
      'public.warmth_link_history_page(uuid,bigint,text,timestamptz,timestamptz)','execute') as v`,role)
    assert.equal(privilege,role==='authenticated',role)
  }
  await assert.rejects(page(other),/LINK_FORBIDDEN/)
  await assert.rejects(page(a,null,'unauthorized'),/LINK_BAD/)
  await assert.rejects(page(a,-1),/LINK_BAD/)
  await assert.rejects(page(b,null,'all','2026-12-22','2026-12-21'),/LINK_BAD/)
  const baseline=await page(owner),previousSeat=(await page(b)).joined
  assert.deepEqual(baseline.rows.map(m=>m.id),original.map(m=>m.id))
  assert.equal(baseline.rows[0].sender,a.id)
  assert.equal(baseline.rows[0].body,marker.body)
  assert.equal(Object.hasOwn(baseline.rows[0],'meta'),false)
  // Seed historic messages directly in this isolated database. Only fields
  // displayed in a normal chat may cross the projection.
  const add=async(p,kind,body,meta)=>one(db,`insert into public.warmth_link_messages
    (room_id,sender_id,kind,body,meta) values($1,$2,$3,$4,$5) returning id::integer as v`,room,p.id,kind,body,meta)
  const guest={name:'青禾',key:'PRIVATE-KEY',persona:'PRIVATE-ROLE',history:'PRIVATE-TEXT'}
  const first=await add(a,'bot','海風很大。',guest),second=await add(b,'bot','帶條圍巾。',guest)
  const file=await add(b,'asset','',{name:'社團筆記.pdf',mime:'application/pdf',url:'PRIVATE-URL'})
  const picture=await add(a,'image','',{image:'PRIVATE-BLOB'})
  const updated=await page(owner)
  assert.deepEqual(updated.rows.filter(m=>m.kind==='bot').map(m=>[m.id,m.sender,m.author]),
    [[second,b.id,'AI · 青禾'],[first,a.id,'AI · 青禾']])
  assert.ok(!JSON.stringify(updated).includes('PRIVATE-'))
  assert.deepEqual((await page(a,null,'files')).rows.map(m=>[m.id,m.filename]),[[file,'社團筆記.pdf']])
  assert.deepEqual((await page(b,null,'images')).rows.map(m=>m.id),[picture])
  assert.ok(!(await page(owner,null,'all','2001-03-17','2001-03-18')).rows.length)
  const limit=await one(db,`select count(*)::integer as v from public.warmth_link_messages where room_id=$1`,room)
  await db.query(`insert into public.warmth_link_messages(room_id,sender_id,kind,body,created_at)
    select $1,$2,'text','晚間觀測 '||i,now()-interval '1 day'+i*interval '1 second' from generate_series(1,231)i`,[room,owner.id])
  const ids=[]
  for(let i=0;i<4;i++){
    const {rows}=await page(owner,ids.at(-1)||null)
    assert.ok(rows.length<=100)
    ids.push(...rows.map(r=>r.id))
    if(rows.length<100)break
  }
  assert.equal(ids.length,limit+231)
  assert.equal(new Set(ids).size,ids.length)
  assert.deepEqual([...ids].sort((a,b)=>b-a),ids)
  const post=await send(b,'散步到南邊的碼頭。')
  assert.equal((await page(owner)).rows[0].body,post.body)
  await b.call('manage',post.id,'edit','改去北邊。')
  assert.equal((await page(owner)).rows[0].body,'改去北邊。')
  await b.call('recall',post.id)
  assert.ok(!(await page(owner)).rows.some(r=>r.id===post.id))
  await a.call('clear',room)
  const cleared=await page(a)
  assert.equal(cleared.rows.length,0)
  assert.ok(cleared.cleared>marker.id)
  assert.equal((await page(owner)).rows.length,100)
  await b.call('leave',room)
  await assert.rejects(page(b),/LINK_FORBIDDEN/)
  const outside=await send(owner,'離開後才寫的句子。')
  await owner.call('invite',room,[b.id])
  const returned=await page(b)
  assert.notEqual(returned.joined,previousSeat)
  assert.ok(!returned.rows.some(m=>m.id===outside.id))
  const late=await send(b,'剛進群的留言。')
  assert.equal((await page(a)).rows[0].id,late.id)
  await a.call('block',b.id)
  assert.ok(!(await page(a)).rows.some(m=>m.sender===b.id))
  assert.equal((await page(owner)).rows[0].id,late.id)
  console.log('History projection verified: legacy reader, role grants, duplicate owners, privacy, filters, paging, edits, recalls, clear, rejoin and blocks')
})
