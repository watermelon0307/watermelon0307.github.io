// No remote service, accounts or payments. A fresh process owns a private
// PostgreSQL cluster. Conflicting transactions use distinct backend sessions.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {withPostgres} from './postgres-fixture.mjs'

import {makeHandler,PLANS,RATE} from '../../supabase/functions/llm/index.ts'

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

// Exercise the deployed handler contract. Only authentication and the
// PostgREST transport are local fixtures. RPC arguments run against the
// real migration above with service_role privileges.
  const gatewayUser=await user(900000), calls=[], unexpected=[]
  const env={SUPABASE_URL:'https://wallet.invalid', SUPABASE_ANON_KEY:'local',
    SUPABASE_SERVICE_ROLE_KEY:'local',WARMTH_LLM_KEY:'local'}
  const fields=['user','request','kind','sku','title','cny','amount','code','cap','since','days','mb']
  let lost=false,limit=0,unavailable=false,allow=true
  const handlers=clients.map(c=>makeHandler({get:k=>env[k]},async(url,init={})=>{
    const route=new URL(url).pathname.split('/').at(-1)
    if(route==='user')return allow?Response.json({id:gatewayUser}):Response.json({}, {status:401})
    if(route==='warmth_caps')return unavailable?Response.json({}, {status:503}):Response.json([{caps:{day_rc:limit}}])
    if(route!=='warmth_wallet_confirm'){
      unexpected.push(route)
      return Response.json({}, {status:500})
    }
    const body=JSON.parse(init.body)
    calls.push(body)
    const args=fields.map(k=>body['p_'+k])
    const sql=fields.map((_,i)=>'$'+(i+1)).join(',')
    const result=(await c.query('select public.warmth_wallet_confirm('+sql+') as r',args)).rows[0].r
    if(lost)throw new Error('transport failed after commit')
    return Response.json(result)
  }))
  async function invoke(data,i=0){
    const response=await handlers[i](new Request('https://wallet.invalid/functions/v1/llm/spend',{
      method:'POST',headers:{authorization:'Bearer local','content-type':'application/json'},body:JSON.stringify(data)
    }))
    const body=await response.json()
    return {status:response.status,body}
  }
  const expected=PLANS.find(p=>p.id==='lite').month*RATE
  const input={kind:'member',sku:'lite:month',ref:randomUUID(),expected}
  allow=false
  assert.equal((await invoke(input)).status,401)
  allow=true
  assert.equal((await invoke({...input,expected:expected-1})).status,409)
  assert.equal((await invoke({...input,ref:'invalid'})).status,400)
  assert.equal((await invoke({...input,kind:'coins'})).status,400)
  assert.equal((await invoke({...input,kind:'item',sku:'script-whiterabbit'})).status,410)
  unavailable=true
  assert.equal((await invoke(input)).status,503)
  unavailable=false
  assert.equal(calls.length,0)
  limit=1
  assert.equal((await invoke(input)).status,402)
  assert.equal((await observe(gatewayUser)).orders,0)
  limit=0
  const responses=await Promise.all(handlers.map((_,i)=>invoke(input,i)))
  assert.ok(responses.every(r=>r.status===200 && r.body.ok && r.body.coins===900000-expected))
  assert.equal(responses.filter(r=>r.body.dup).length,11)
  assert.ok(calls.every(r=>r.p_user===gatewayUser && r.p_amount===expected && r.p_days===30))
  assert.equal((await invoke({...input,kind:'pass',sku:'lite',expected:undefined})).status,409)
  const alt={kind:'space',sku:'space-20',ref:randomUUID()}
  lost=true
  assert.equal((await invoke(alt)).status,503)
  const afterLoss=await observe(gatewayUser)
  assert.equal(afterLoss.orders,2)
  lost=false
  const redo=await invoke(alt)
  assert.equal(redo.status,200)
  assert.equal(redo.body.dup,true)
  assert.deepEqual(await observe(gatewayUser),afterLoss)
  const cover={kind:'item',sku:'academy-full',ref:randomUUID()}
  assert.equal((await invoke(cover)).status,200)
  assert.equal((await invoke(cover)).body.dup,true)
  assert.equal((await invoke({...cover,ref:randomUUID()})).status,409)
  assert.equal((await invoke({kind:'pass',sku:'lite'})).status,200)
  assert.equal((await observe(gatewayUser)).orders,4)
  if(process.env.WALLET_BROWSER==='1') {
    await testAlbumReceipt(handlers[0],gatewayUser,async()=>({
      ...await observe(gatewayUser),
      ...await one('select extra_mb,until from warmth_album_space where user_id=$1',[gatewayUser])
    }))
  }
  assert.deepEqual(unexpected,[])
  console.log('PASS handler auth, caps, catalogue, conflict, parallel calls, lost response and legacy request')
})

// Optional loopback browser check. Start with the real album dialog and
// finish with the real PG wallet and license. Drop the response body AFTER
// the commit. Reloading must do nothing until the same person confirms.
async function testAlbumReceipt(handler, owner, snapshot) {
  const {localBrowser}=await import('../check/browser-fixture.mjs')
  const posts=[],receipts=[],errors=[]
  const json={'content-type':'application/json','cache-control':'no-store'}
  async function serve(req,res,file) {
    if(file==='wallet-test.html'){
      res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'}).end(
        '<!doctype html><meta charset="utf-8"><script>window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin}</script>'+
        '<script src="/yw-official.js"></script><iframe width="385" height="708" src="/os/Album.html"></iframe>')
      return true
    }
    if(!file.startsWith('functions/'))return false
    if(file!=='functions/v1/llm/spend'||req.method!=='POST'){
      if(req.method!=='GET')errors.push('unexpected '+req.method)
      res.writeHead(200,json).end('{"ready":false}')
      return true
    }
    if(req.headers.authorization!=='Bearer local'){
      errors.push('auth')
      res.writeHead(401,json).end('{}')
      return true
    }
    let body=''
    for await(const chunk of req)body+=chunk
    posts.push(JSON.parse(body))
    const response=await handler(new Request('https://wallet.invalid/'+file,{
      method:'POST',headers:{authorization:req.headers.authorization,'content-type':'application/json'},body
    }))
    const receipt=await response.json()
    receipts.push(receipt)
    res.writeHead(response.status,json).end(posts.length===1?'{"ok":':JSON.stringify(receipt))
    return true
  }
  const {browser,context,page,srv,base}=await localBrowser(undefined,[],{serve})
  page.on('pageerror',e=>errors.push(e.message))
  const pending=()=>page.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('yw.wallet.pending.')).length)
  async function album(){
    const frame=page.frames().find(f=>f.url().includes('/os/Album.html'))
    await frame.waitForFunction(()=>window.AL?.S.ready)
    await frame.locator('[data-a="tab"][data-t="manage"]').click()
    return frame
  }
  async function confirm(frame) {
    await frame.locator('[data-a="buySpace"][data-sku="space-20"]').evaluate(b=>{b.click();b.click()})
    const yes=frame.locator('.sheet.on [data-x="1"]')
    await yes.waitFor()
    assert.equal(await yes.count(),1)
    await yes.evaluate(b=>{b.click();b.click()})
  }
  try {
    await context.addInitScript(id=>{
      localStorage.setItem('yowen_session',JSON.stringify({id}))
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id},access_token:'local'}))
    },owner)
    const before=await snapshot()
    await page.goto(base+'/wallet-test.html')
    const first=await album()
    await confirm(first)
    await first.waitForFunction(()=>/核對明細/.test(document.querySelector('#al-toast').textContent))
    assert.equal(posts.length,1)
    assert.equal(receipts[0]?.dup,false)
    assert.equal(await pending(),1)
    const after=await snapshot()
    assert.equal(after.coins,before.coins-posts[0].expected)
    for(const key of ['orders','ledger','receipts'])assert.equal(after[key],before[key]+1,key)
    await page.reload()
    const second=await album()
    await page.evaluate(()=>dispatchEvent(new Event('online')))
    await page.waitForTimeout(250)
    assert.equal(posts.length,1)
    assert.deepEqual(await snapshot(),after)
    await confirm(second)
    await second.waitForFunction(()=>/沒有重複扣款/.test(document.querySelector('#al-toast').textContent))
    assert.equal(posts.length,2)
    assert.deepEqual(posts[0],posts[1])
    assert.equal(receipts[1].dup,true)
    assert.equal(receipts[0].code,receipts[1].code)
    assert.equal(await pending(),0)
    assert.deepEqual(await snapshot(),after)
    assert.deepEqual(errors,[])
    console.log('PASS album → wallet → handler → PostgreSQL, lost receipt, reload and explicit retry')
  } finally {
    await context.close()
    await browser.close()
    srv.close()
  }
}
