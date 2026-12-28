// No remote service, accounts or payments. A fresh process owns a private
// PostgreSQL cluster. Conflicting transactions use distinct backend sessions.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {withPostgres} from './postgres-fixture.mjs'

const migration='20270313_warmth_wallet_confirm'
const migrations=['20261202_warmth_billing','20261207_warmth_tasks','20261213_warmth_chat_quota',
  '20261228_warmth_daily_coins','20261233_warmth_charge_reuse','20270103_warmth_album_space',
  '20270107_warmth_voice_reservations','20270110_warmth_quota_receipts',migration]

await withPostgres(migrations,async(db,connect)=>{
  const one=async(sql,args=[])=> (await db.query(sql,args)).rows[0]
  await db.query(await readFile(new URL('../../supabase/migrations/'+migration+'.sql',import.meta.url),'utf8'))
  for(const role of ['anon','authenticated','service_role']){
    const access=await one(`select has_function_privilege($1,
      'public.warmth_wallet_confirm(uuid,uuid,text,text,text,numeric,bigint,text,bigint,timestamptz,integer,integer)',
      'execute') run,has_table_privilege($1,'public.warmth_wallet_confirmations','select,insert,update,delete') direct`,[role])
    assert.deepEqual(access,{run:role==='service_role',direct:false})
  }
  const clients=await Promise.all(Array.from({length:12},async()=>{
    const c=await connect()
    await c.query('set role service_role')
    return c
  }))
  const user=async(coins=8000)=>{
    const id=randomUUID()
    await db.query('insert into auth.users(id) values ($1)',[id])
    await db.query(`insert into warmth_wallets(user_id,coins,bonus,daily,daily_day)
      values ($1,$2,least($2::bigint,1200),least($2::bigint,700),(now() at time zone 'Asia/Taipei')::date)`,[id,coins])
    return id
  }
  const observe=id=>one(`select coins::int,bonus::int,daily::int,
    (select count(*)::int from warmth_coin_tx where user_id=$1) ledger,
    (select count(*)::int from warmth_orders where user_id=$1) orders,
    (select count(*)::int from warmth_wallet_confirmations where user_id=$1) receipts
    from warmth_wallets where user_id=$1`,[id])
  let seq=0
  function code(){
    const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ'
    const n=seq++
    return 'WAAAAA'+alphabet[Math.floor(n/alphabet.length)]+alphabet[n%alphabet.length]
  }
  const confirm=async(c,uid,request,{kind='member',sku='lite:month',days=30,mb=null,
    cap=null,amount=500,ref=code(),title='測試'}={})=>{
    const {rows}=await c.query(`select public.warmth_wallet_confirm($1,$2,$3,$4,$5,$6,$7,$8,$9,
      now()-interval '1 day',$10,$11) as result`,
      [uid,request,kind,sku,title,amount/500,amount,ref,cap,days,mb])
    return rows[0].result
  }
  const uid=await user(), request=randomUUID(), client=clients[0]
  const monitor=await connect()
  const ids=clients.map(c=>c.processID)
  assert.equal(new Set(ids).size,12)
  await db.query('begin')
  await db.query('select 1 from warmth_wallets where user_id=$1 for update',[uid])
  const concurrent=Promise.all(clients.map(c=>confirm(c,uid,request)))
  try {
    const end=Date.now()+8000
    let count=0
    do {
      const {rows}=await monitor.query(`select count(*)::int as waiting from pg_stat_activity
        where pid=any($1) and wait_event_type='Lock'`,[ids])
      count=rows[0].waiting
    }while(count<12 && Date.now()<end)
    assert.equal(count,12,'all clients should wait at the same wallet')
  }finally{await db.query('commit')}
  const results=await concurrent
  assert.equal(results.filter(x=>x.ok).length,12)
  assert.equal(results.filter(x=>x.dup).length,11)
  assert.equal(new Set(results.map(x=>x.code)).size,1)
  assert.deepEqual(await observe(uid),{coins:7500,bonus:700,daily:200,ledger:1,orders:1,receipts:1})
  const days=async()=>Number((await one(`select extract(epoch from
    (tier_until-(select min(paid_at) from warmth_orders where user_id=$1))) pending
    from warmth_members where user_id=$1`,[uid])).pending)/86400
  assert.equal(await days(),30)
  const other=await user()
  assert.equal((await confirm(client,other,request)).dup,false,'request identity is scoped to the account')
  assert.equal((await confirm(client,uid,request,{sku:'lite:year',days:365})).conflict,true)
  await Promise.all(clients.slice(0,2).map(c=>confirm(c,uid,randomUUID())))
  assert.equal(await days(),90)
  const replay=await confirm(client,uid,request)
  assert.equal(replay.dup,true)
  assert.equal(replay.coins,6500)
  assert.equal(replay.code,results[0].code)
  assert.equal(await days(),90)
  assert.deepEqual(await observe(uid),{coins:6500,bonus:0,daily:0,ledger:3,orders:3,receipts:3})
  const held=await observe(uid)
  assert.equal((await confirm(client,uid,randomUUID(),{cap:100})).cap,true)
  assert.equal((await confirm(client,uid,randomUUID(),{amount:10000})).ok,false)
  assert.deepEqual(await observe(uid),held)
  console.log('PASS access, 12 clients, 1 charge, 1 term, refreshed replay, account boundary and caps')

  // Concurrent independent claims for a unique item must not double debit.
  const art=await user()
  const item={kind:'item',sku:'local-cover',days:null}
  const unique=await Promise.all(clients.map(c=>confirm(c,art,randomUUID(),item)))
  assert.equal(unique.filter(r=>r.ok).length,1)
  assert.equal(unique.filter(r=>r.owned).length,11)
  assert.deepEqual(await observe(art),{coins:7500,bonus:700,daily:200,ledger:1,orders:1,receipts:1})
  const qty=await one("select count(*)::int n from warmth_entitlements where user_id=$1",[art])
  assert.equal(qty.n,1)
  const last=await user(500)
  const competing=await Promise.all(clients.map(c=>confirm(c,last,randomUUID())))
  assert.equal(competing.filter(r=>r.ok).length,1)
  assert.equal(competing.filter(r=>!r.ok && r.coins===0).length,11)
  assert.deepEqual(await observe(last),{coins:0,bonus:0,daily:0,ledger:1,orders:1,receipts:1})
  const pass={kind:'pass',sku:'lite',days:null}
  const passId=randomUUID()
  assert.equal((await confirm(client,uid,passId,pass)).dup,false)
  const view=async()=>one(`select tier,tier_until,pass_tier,pass_from,pass_until
    from warmth_members where user_id=$1`,[uid])
  const firstPass=await view()
  assert.equal(firstPass.pass_until-firstPass.pass_from,86400000)
  assert.equal((await confirm(client,uid,passId,pass)).dup,true)
  assert.deepEqual(await view(),firstPass)
  await confirm(client,uid,randomUUID(),pass)
  assert.equal((await view()).pass_until-firstPass.pass_until,86400000)
  assert.equal(await days(),90)
  const album={kind:'space',sku:'space-20',mb:20480,days:null}
  const albumId=randomUUID()
  await confirm(client,uid,albumId,album)
  const expiry=async()=>one("select extra_mb,until from warmth_album_space where user_id=$1",[uid])
  const firstAlbum=await expiry()
  assert.equal(firstAlbum.extra_mb,20480)
  assert.equal((await confirm(client,uid,albumId,album)).dup,true)
  assert.deepEqual(await expiry(),firstAlbum)
  await confirm(client,uid,randomUUID(),album)
  assert.equal((await expiry()).until-firstAlbum.until,30*86400000)
  console.log('PASS simultaneous unique items, insufficient funds, pass and album expiry')

  // Inject a failure after the debit and one after the entitlement. An
  // atomic rollback must leave no order, grant, compensating debit or refund.
  const intact=await observe(uid), before=await view()
  const failId=randomUUID()
  await assert.rejects(confirm(client,uid,failId,{...album,mb:null}),/invalid album size/)
  assert.deepEqual(await observe(uid),intact)
  await db.query(`
    create function stop_test_order() returns trigger language plpgsql as $$
    begin
      if new.title='test-stop' then raise exception 'test order refused'; end if;
      return new;
    end $$;
    create trigger test_stop before insert on warmth_orders for each row execute function stop_test_order();
  `)
  await assert.rejects(confirm(client,uid,failId,{title:'test-stop'}),/test order refused/)
  assert.deepEqual(await observe(uid),intact)
  assert.deepEqual(await view(),before)
  const full=await expiry()
  await assert.rejects(confirm(client,uid,failId,{...album,title:'test-stop'}),/test order refused/)
  assert.deepEqual(await expiry(),full)
  assert.deepEqual(await observe(uid),intact)
  await assert.rejects(confirm(client,uid,failId,{...item,title:'test-stop'}),/test order refused/)
  assert.equal((await one("select count(*)::int n from warmth_entitlements where user_id=$1",[uid])).n,0)
  assert.deepEqual(await observe(uid),intact)
  // A public short receipt code colliding with another reference must not
  // be treated as a valid idempotency key for a different confirmation.
  await assert.rejects(confirm(client,uid,failId,{ref:results[0].code}),/already in use/)
  assert.deepEqual(await observe(uid),intact)
  const recovered=await confirm(client,uid,failId)
  assert.equal(recovered.dup,false)
  assert.equal(recovered.coins,intact.coins-500)
  assert.equal((await confirm(client,uid,failId)).dup,true)
  assert.equal((await observe(uid)).receipts,intact.receipts+1)
  assert.equal(await days(),120)
  console.log('PASS rollback before and after grant, reused reference rejection, safe replay after recovery')
})
