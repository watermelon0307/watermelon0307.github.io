// Public Link migrations in an isolated PostgreSQL cluster. No model calls.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

await withRoomDatabase('20270307_warmth_link_direct_checks.sql', async ({ db, person, one, session, load, connect }) => {
  const host=await person('小文'),a=await person('小文'),b=await person('小文'),stranger=await person('小文')
  for(const u of [a,b]){
    await host.call('request',u.code)
    await u.call('respond',(await u.call('requests')).incoming[0].id,true)
  }
  const {room}=await host.call('group_create','手作社',[a.id,b.id])
  const key='same-key',name='阿澄'
  for(const u of [a,b])await u.call('guest_set',room,name,null,key)
  const {epoch}=await host.call('ai',room)
  for(const u of [host,a,b])await u.call('ai',room,true,null,false,epoch)
  const card=(u,op='read',version=null,body=null,every=null)=>
    u.call('guest_review',room,key,u.id,op,version,body,every)
  const share=async u=>card(u,'share',(await card(u)).version,'社團同學，喜歡摺紙和編織。',false)
  const ask=()=>host.call('direct_pair',room,epoch,randomUUID(),a.id,key,'帶色紙嗎？',b.id,key,'需要棉線嗎？')
  const [first,second]=await ask()
  const ids=[first.id,second.id]
  const result=(u,m)=>({id:m.id,sender:host.id,owner:u.id,key,name})
  const check=(list=ids,u=host,r=room)=>u.call('direct_checks',r,list)
  await load()
  await load()
  const proc='public.warmth_link_direct_checks(uuid,bigint[])'
  for(const role of ['anon','service_role','authenticated'])
    assert.equal(await one(db,"select has_function_privilege($1,$2,'execute') v",role,proc),role==='authenticated')
  await assert.rejects(check(ids,stranger),/LINK_FORBIDDEN/)
  await assert.rejects(check(ids,host,randomUUID()),/LINK_/)
  for(const list of [[],null,[0],[-1],[null],[first.id,null],[first.id,first.id],
    [...ids,second.id+1],[[first.id,second.id]],['9007199254740992']])
    await assert.rejects(check(list),/LINK_BAD/)
  assert.deepEqual(await check(),[])
  await share(a)
  assert.deepEqual(await check(),[result(a,first)])
  await share(b)
  const expected=[result(a,first),result(b,second)]
  const snapshot=()=>one(db,`select jsonb_agg(to_jsonb(c) order by owner_id) v
    from public.warmth_friend_cards c where room_id=$1`,room)
  const before=await snapshot(),other=await session(host)
  await Promise.all([check(),check([...ids].reverse(),other)].map(async p=>assert.deepEqual(await p,expected)))
  assert.deepEqual(await snapshot(),before,'lookup must not update the card, heartbeat, claim or progress')
  assert.deepEqual(await check([first.id]),expected.slice(0,1))
  assert.deepEqual(await check([second.id,999999]),expected.slice(1))
  for(const u of [a,b])assert.deepEqual(await check(ids,u),[],'other members cannot inspect my invitations')
  const plain=await host.call('send',room,'text','阿澄，準備好了嗎？',{},randomUUID())
  assert.deepEqual(await check([plain.id]),[])
  await card(b,'stop')
  assert.deepEqual(await check(),expected.slice(0,1))
  await share(b)
  await host.call('recall',first.id)
  assert.deepEqual(await check(),expected.slice(1))
  await b.call('clear',room)
  assert.deepEqual(await check(),[])
  console.log('✓ 只核對自己的兩則提問，同名同代號各自授權，停用、撤回和清除即略過，重讀不會預約或改動角色卡')
  const [left,right]=await ask()
  const next=[left.id,right.id]
  assert.deepEqual(await check(next),[result(a,left),result(b,right)])
  await host.call('clear',room)
  assert.deepEqual(await check(next),[])
  const [x,y]=await ask()
  const service=await connect()
  await service.query('set role service_role')
  const claim=()=>one(service,'select public.warmth_link__away_claim($1,$2,$3,$4,true) v',room,b.id,y.id,host.uid)
  await card(b,'stop')
  assert.equal((await claim()).skip,'card','withdrawal between read and claim must win')
  await share(b)
  await db.query('update public.warmth_friend_cards set done_id=$1 where room_id=$2 and owner_id=$3',[x.id,room,a.id])
  assert.deepEqual(await check([x.id,y.id]),[result(b,y)])
  const held=await claim()
  assert.ok(held.token)
  await b.call('block',host.id)
  assert.deepEqual(await check([x.id,y.id]),[])
  const post=await one(service,'select public.warmth_link__away_post($1,$2,$3,$4,$5,$6,$7) v',
    room,b.id,held.token,'舊的回覆',y.id,held.seen,held.epoch)
  assert.ok(!post.msg&&post.skip,'a block after generation starts must stop publication')
  assert.ok(!(await claim()).token,'a blocked trigger cannot acquire a fresh turn')
  await b.call('unblock',host.id)
  assert.deepEqual(await check([x.id,y.id]),[result(b,y)])
  await host.call('ai',room,false,null,false,epoch)
  assert.deepEqual(await check([x.id,y.id]),[])
  console.log('✓ 雙向清除、代答前撤回人設、已處理紀錄、封鎖及關閉群聊授權')
})
