// Run against the Link migration chain in a private PostgreSQL cluster.
// Hold the winner's transaction open until PostgreSQL observes the contender.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {withRoomDatabase} from './rooms-postgres.mjs'

await withRoomDatabase('20270312_warmth_link_delivery.sql',async({db,connect,one,load,person,session})=>{
  const host=await person('禾'),a=await person('夏'),b=await person('夏')
  for(const u of [a,b]){
    await host.call('request',u.code)
    await u.call('respond',(await u.call('requests')).incoming[0].id,true)
  }
  const {room}=await host.call('group_create','讀書分享',[a.id,b.id])
  const key='paper'
  for(const u of [a,b])await u.call('guest_set',room,'阿青',null,key)
  const {epoch}=await host.call('ai',room)
  for(const u of [host,a,b])await u.call('ai',room,true,null,false,epoch)
  const card=(op='read',ver=null,persona=null)=>a.call('guest_review',room,key,a.id,op,ver,persona,op==='share'?false:null)
  await card('share',(await card()).version,'熱愛閱讀，經營書店。')
  const writer=await connect(),judge=await connect()
  for(const c of [writer,judge])await c.query('set role service_role')
  const ask=()=>host.call('direct_guest',room,a.id,key,epoch,'你讀到哪裡？',randomUUID())
  const claim=m=>one(writer,'select public.warmth_link__away_claim($1,$2,$3,$4,true) v',room,a.id,m.id,host.uid)
  const newTurn=async()=>{
    const c=await claim(await ask())
    assert.ok(c.token,c.skip)
    return c
  }
  const post=c=>one(writer,'select public.warmth_link__away_post($1,$2,$3,$4,$5,$6,$7) v',
    room,a.id,c.token,'第三章。',c.trigger,c.seen,c.epoch)
  const resolve=(c,u=a.id,r=room)=>one(judge,'select public.warmth_link__away_receipt($1,$2,$3,$4,$5) v',
    r,u,c.token,c.trigger,c.seen)
  const count=()=>one(db,'select count(*)::integer v from warmth_link_private.away_receipts')
  const messages=()=>one(db,"select count(*)::integer v from public.warmth_link_messages where room_id=$1 and kind='bot'",room)
  const openWindow=()=>db.query("update public.warmth_link_guests set last_at=now()-interval '1 minute' where room_id=$1",[room])
  const blocked=async(waiter,holder)=>{
    const start=performance.now()
    while(!await one(db,'select $1=any(pg_blocking_pids($2)) v',holder.processID,waiter.processID)){
      assert(performance.now()-start<4500,'contender did not block on the transaction')
    }
  }
  const yes={delivered:true},no={delivered:false}
  const first=await newTurn() // claimed on the previous release
  await load()
  const receipt='public.warmth_link__away_receipt(uuid,uuid,uuid,bigint,bigint)'
  const write='public.warmth_link__away_post(uuid,uuid,uuid,text,bigint,bigint,uuid)'
  for(const role of ['anon','authenticated','service_role']){
    for(const fn of [receipt,write,write.replace('public.','warmth_link_private.')]){
      assert.equal(await one(db,"select has_function_privilege($1,$2,'execute') v",role,fn),
        role==='service_role'&&fn.startsWith('public.'))
    }
    assert.equal(await one(db,"select has_table_privilege($1,'warmth_link_private.away_receipts','select,insert,update,delete') v",role),false)
  }
  const owner=await session(a)
  await assert.rejects(()=>owner.call('_away_receipt',room,a.id,first.token,first.trigger,first.seen),{code:'42501'})
  await assert.rejects(()=>writer.query('select * from warmth_link_private.away_receipts'),{code:'42501'})

  await writer.query('begin')
  const {msg}=await post(first)
  assert.equal(msg.body,'第三章。')
  assert(!JSON.stringify(msg).includes(first.token))
  assert.equal(await count(),0)
  const pending=resolve(first)
  await blocked(judge,writer)
  await writer.query('commit')
  assert.deepEqual(await pending,yes)
  assert.equal(await count(),1)
  assert.equal(await messages(),1)
  await load() // safe to reapply without losing proof or rewrapping the writer
  assert.deepEqual(await resolve(first),yes)
  assert.deepEqual(await post(first),{skip:'lost'})
  assert.equal((await claim({id:first.trigger})).skip,'done')
  assert.deepEqual(await resolve(first,b.id),no)
  assert.deepEqual(await resolve(first,a.id,randomUUID()),no)
  for(const patch of [{token:randomUUID()},{seen:first.seen+1},{trigger:first.trigger+1}])
    assert.deepEqual(await resolve({...first,...patch}),no)
  assert.deepEqual(await resolve(first),yes)

  // If verification arrives first, a late POST cannot post after a refund.
  const second=await newTurn()
  await judge.query('begin')
  assert.deepEqual(await resolve(second),no)
  const late=post(second)
  await blocked(writer,judge)
  await judge.query('commit')
  assert.deepEqual(await late,{skip:'lost'})
  assert.equal(await messages(),1)
  assert.equal(await count(),1)
  const retry=await claim({id:second.trigger})
  assert.ok(retry.token&&retry.token!==second.token)
  assert.deepEqual(await resolve(second),no,'old request must leave the next claim intact')
  await openWindow()
  await writer.query('begin')
  assert.equal((await post(retry)).msg.kind,'bot')
  const uncertain=resolve(retry)
  await blocked(judge,writer)
  await writer.query('rollback')
  assert.deepEqual(await uncertain,no)
  assert.equal(await messages(),1)
  assert.equal(await count(),1)
  assert.deepEqual(await post(retry),{skip:'lost'})

  // Refuse a client-supplied lookalike, even when kind, sender and CID match.
  const mimic=await one(db,`insert into public.warmth_link_messages(room_id,sender_id,kind,body,meta,client_id)
    values($1,$2,'bot','第三章。','{}',$3) returning id v`,room,a.id,'away:'+retry.trigger+':'+retry.seen)
  assert.deepEqual(await resolve(retry),no)
  await db.query('delete from public.warmth_link_messages where id=$1',[mimic])
  await db.query("update warmth_link_private.away_receipts set expires_at=now()-interval '1 second'")
  assert.deepEqual(await resolve(first),no)
  const third=await newTurn()
  await db.query("update public.warmth_link_guests set last_at=now() where room_id=$1",[room])
  assert.ok((await post(third)).wait>0)
  assert.equal(await messages(),1)
  await openWindow()
  const last=(await post(third)).msg
  assert.equal(await count(),1,'expired proof removed on next write')
  assert.equal(await messages(),2)
  assert.deepEqual(await resolve(third),yes)
  const stale=await newTurn()
  await host.call('ai',room,false,null,false,epoch)
  assert.ok((await post(stale)).skip)
  assert.deepEqual(await resolve(stale),no)
  assert.deepEqual(await resolve(third),yes,'consent change cannot expose the earlier content')
  await db.query('delete from public.warmth_link_messages where id=$1',[last.id])
  assert.deepEqual(await resolve(third),no)
  assert.equal(await count(),0)
  console.log('代答送達核對通過，含舊票升級、權限、提交先後、回滾、等待、過期、撤銷與清理')
})
