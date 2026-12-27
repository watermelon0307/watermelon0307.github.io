// A real ordinary reply in a disposable room. The browser uses loopback
// Auth, Realtime, PostgreSQL, PostgREST and the deployed Edge source.
// Heartbeats keep the model out of timing tests. The optional answer case
// runs a local language model, with no public hosts or real accounts.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {account,openPeer,running,sleep} from './isolated.mjs'
import {until} from './until.mjs'
import {withLocalEdge} from './loopback.mjs'

const base=process.env.LOCAL_SUPABASE_URL
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/)
const mode=process.env.PRACTICE_MODE||'quoteWarm'
const width=Number(process.env.DIRECT_WIDTH||390)
const shots=process.env.PRACTICE_SHOTS
const mention=mode==='mentionLocal'||mode==='mentionAway'
const local=mode==='quoteLocal'||mode==='mentionLocal'
// For quoteCommit / quoteDrop the loopback proxy cuts the database's
// away_post connection after COMMIT / before forwarding it, respectively.
const commit=mode==='quoteCommit',cancel=mode==='quoteDrop'
const live=local||mention||mode==='quoteAnswer'||commit||cancel,named=mode==='quoteNamed',old=mode==='quoteOld'
const cold=mode==='quoteCold'||mode==='quoteBase',before=mode==='quoteEmpty'||mode==='quoteBase'
async function run(lab){
  const generation=[]
  lab?.observe(metrics=>generation.push(metrics))
  const writer=await account('小文'),a=await account(shots?'小禾':'小文'),b=await account(shots?'小夏':'小文')
  for(const peer of [a,b]){
    await writer.rpc('request',{p_code:peer.me.code})
    const {incoming}=await peer.rpc('requests')
    await peer.rpc('respond',{p_id:incoming[0].id,p_accept:true})
  }
  const {room}=await writer.rpc('group_create',{p_name:'閱讀分享',p_ids:[a.me.id,b.me.id]})
  const args={p_room:room},key='same-book',name='阿青'
  for(const peer of [a,b])await peer.rpc('guest_set',{...args,p_key:key,p_name:mention&&peer===b?'時雨':name})
  const {epoch}=await writer.rpc('ai',args)
  for(const u of [writer,a,b])await u.rpc('ai',{...args,p_consent:true,p_expected:epoch})
  const msg=await b.rpc('direct_guest',{...args,p_owner:a.me.id,p_key:key,p_epoch:epoch,
    p_body:'阿青，今天看哪本書？',p_client_id:randomUUID()})
  const turn={...args,p_key:key,p_epoch:epoch,p_origin:msg.id,p_trigger:msg.id}
  const claim=await a.rpc('begin_turn',turn)
  assert.equal(claim.claimed,true)
  const first=await a.rpc('send_checked',{...turn,p_stamp:claim.stamp,p_seen:msg.id,
    p_body:'我剛剛開始看一本有插畫的書。',p_client_id:randomUUID()})
  assert.equal(first.meta.name,name)
  const read=async()=>(await writer.rpc('messages',args)).messages.filter(m=>m.kind==='text'||m.kind==='bot')
  const p=await openPeer(writer,width,{exactViewport:true})
  const frame=p.frameLocator('iframe[src*="Link.html"]').last(),q=s=>frame.locator(s)
  const row=m=>q('.lk-msg[data-id="'+m.id+'"] [data-menu]').first()
  const input=q('#lk-in'),send=q('#lkroot [data-a=send]')
  const capture=async (label,element)=>{
    if(!shots)return
    assert.equal(width,390)
    await element.waitFor()
    await element.evaluate(async el=>{
      const root=el.closest('#lksheet')||el
      await el.ownerDocument.fonts.ready
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))
      await Promise.all(root.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming().iterations))
        .map(a=>a.finished.catch(()=>{})))
    })
    const b=await element.boundingBox()
    assert.ok(b&&b.x>=-1&&b.y>=-1&&b.x+b.width<=391&&b.y+b.height<=845,label)
    await mkdir(shots,{recursive:true})
    await p.screenshot({path:join(shots,label+'.png'),scale:'css',animations:'disabled'})
  }
  const checks=[],cards=[],times=[],sent=[],replies=[],nudge=[]
  let posted=false,release,lookup,unblock
  const withdrawn=mode==='quoteRecall'||mode==='quoteEdit'
  const blocked=withdrawn||mode==='quoteStop'||mode==='quoteRace'
  const hold=new Promise(resolve=>{release=resolve})
  p.on('request',r=>{
    if(r.method()!=='POST')return
    if(r.url().endsWith('/rpc/warmth_link_call_checks'))checks.push(r.postDataJSON())
    if(r.url().endsWith('/rpc/warmth_link_guest_cards')&&r.frame()===p.mainFrame())cards.push(r.postDataJSON())
    if(r.url().endsWith('/link/away'))sent.push(r.postDataJSON())
  })
  p.on('response',r=>{
    if(r.request().method()==='POST'&&r.url().endsWith('/link/away'))replies.push(r)
  })
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}))
  await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap()
  await q('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor()
  await row(first).waitFor()
  await p.evaluate(()=>{
    const g=window.WarmthGuests,notify=g.nudge,send=window.fetch
    window.callTimes=[]
    g.nudge=function(room,m,hint){
      if(m.kind==='text')window.callTimes.push({id:m.id,at:performance.now(),targets:hint?.calls?.length})
      return notify.apply(this,arguments)
    }
    window.fetch=function(url,opts){
      if(String(url).endsWith('/link/away')){
        const item=window.callTimes.find(x=>x.id===JSON.parse(opts.body).trigger)
        if(item)item.ms=Math.round(performance.now()-item.at)
      }
      return send.apply(this,arguments)
    }
  })
  if(cold||blocked)await p.route(/\/rpc\/warmth_link_(guest_cards|room|call_checks)$/,async r=>{
    const req=r.request()
    if(!posted||req.method()!=='POST'||req.frame()!==p.mainFrame())return r.continue()
    const response=await r.fetch()
    const type=new URL(req.url()).pathname.split('warmth_link_').pop()
    times.push({type,status:response.status(),bytes:(await response.body()).length})
    if(cold)await sleep(200)
    if(blocked&&type==='call_checks'){lookup=await response.json();await hold}
    await r.fulfill({response})
  })
  let ownerPage
  const localPosts=[]
  if(local){
    ownerPage=await openPeer(a,width,{exactViewport:true})
    ownerPage.on('request',r=>{
      if(r.method()==='POST'&&r.url().endsWith('/rpc/warmth_link_send_checked'))localPosts.push(r.postDataJSON())
    })
    const cfg={charId:'test_book',key,name,every:false,away:true}
    await ownerPage.evaluate(async({room,cfg,id,reader})=>{
      const {db}=YWVecMemApp,now=Date.now()
      db.setSetting('yw:initMode','none')
      db.setSetting('angel:sim',false)
      const data={persona:'喜歡看書，說話乾脆。',relation:'PRIVATE_RELATION',proactiveOff:true}
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        cfg.charId,cfg.name,JSON.stringify(data),now,now)
      const cast=WarmthGuests.roomPeers(await WarmthLink.room(room))
      const ties=Object.fromEntries(cast.filter(x=>!x.bot).map(x=>[x.key,
        x.me?'搭檔，叫「禾老師」':x.id===reader?'新同學，叫「阿文」':'同桌，叫「夏社長」']))
      if(!WarmthGuests.localProfile(id,room,cfg,{wpm:0,style:'用繁體中文。',ties}))throw Error('failed to save test profile')
      localStorage.setItem('warmth.link.guest.'+id,JSON.stringify({[room]:cfg}))
      await WarmthGuests.sync()
    },{room,cfg,id:a.me.id,reader:writer.me.id})
    await ownerPage.waitForFunction(([r,c,e])=>WarmthGuests.roomContext(r,c.charId,e,[])?.key===c.key,
      [room,cfg,epoch],{timeout:18000})
    await until(()=>a.joins>0)
  }
  // Setup and sign-in time are unrelated to the age of the empty cache.
  let start=Date.now()
  if(!cold){
    await input.fill('今天一起看書。')
    start=Date.now()
    await send.tap()
    await until(async()=>cards.length===1&&(await read()).length===3)
    await sleep(80)
  }
  for(const u of [a,b]){
    const data={...args,p_key:key,p_owner:u.me.id}
    const {version}=await u.rpc('guest_review',{...data,p_op:'read'})
    await u.rpc('guest_review',{...data,p_op:'share',p_persona:u===a?'喜歡看書，說話乾脆。':'擅長畫畫。',
      p_expected:version,p_every:false})
    if(live&&!local&&u===a){
      const {members}=await a.rpc('room',args)
      const ties=members.map(x=>({member:x.id,joined:x.joined_at,
        tie:x.id===writer.me.id?'新同學，叫「阿文」':x.id===b.me.id?'同桌，叫「夏社長」':'搭檔，叫「禾老師」'}))
      await a.rpc('guest_profile',{...args,p_key:key,p_epoch:epoch,p_profile:{style:'用繁體中文。',ties}})
      await a.rpc('guest_alive',{p_rooms:[room],p_off:true})
    }else assert.equal((await u.rpc('guest_alive',{p_rooms:[room]})).n,1)
  }
  if(!named&&!mention){
    if(live)await capture('original',row(first))
    await row(first).press('Enter')
    if(live)await capture('menu',frame.getByRole('menuitem',{name:'引用',exact:true}))
    await frame.getByRole('menuitem',{name:'引用',exact:true}).tap()
    await q('[data-a=cancel-reply]').filter({hasText:first.body}).waitFor()
  }
  const direct=q('[data-a=cancel-direct]')
  assert.equal(await direct.count(),1)
  assert.equal(await direct.isVisible(),false)
  assert.equal(await direct.evaluate(el=>el.hidden),true)
  const text=mention?'阿青，你平常怎麼叫我？':live?'你平常怎麼叫我？':named?'阿青，下一章呢？':'下一章呢？'
  await input.fill(text)
  let dropped=0
  if(live||named)await capture(live?'draft':'named',input)
  const lose=mode==='quoteLost'||mode==='quoteLostBase'
  if(lose)await p.route('**/rpc/warmth_link_send',async r=>{
    if(r.request().method()!=='POST'||dropped)return r.continue()
    const response=await r.fetch()
    assert.equal(response.status(),200)
    // Keep HTTP pending until Realtime (or the room scan) renders the row.
    const id=(await response.json()).id
    await row({id}).waitFor()
    dropped++
    await r.abort()
  })
  const count=cards.length
  posted=true
  await send.tap()
  await until(async()=>(await read()).length>=(cold?3:4))
  const m=(await read()).filter(x=>x.kind==='text').at(-1)
  assert.equal(m.body,text)
  assert.equal(m.reply??null,named||mention?null:first.id)
  assert.equal(m.meta?.to_guest,undefined)
  if(lose){
    await until(()=>dropped===1)
    await sleep(1500)
    assert.equal((await read()).filter(x=>x.cid===m.cid).length,1)
    if(mode==='quoteLostBase'){
      assert.equal((await p.evaluate(id=>callTimes.filter(x=>x.id===id),m.id)).length,0)
      assert.equal(sent.length+checks.length,0)
      return console.log('✓ Before repair the echo displayed the message but never checked the role')
    }
  }
  await until(()=>p.evaluate(id=>callTimes.some(x=>x.id===id),m.id))
  const elapsed=Date.now()-start
  if(!cold)assert(elapsed<20000,'the empty cache must still be fresh')
  if(mode==='quoteEmpty'){
    await sleep(800)
    assert.equal(sent.length+checks.length+cards.length-count,0)
    return console.log('✓ Original build missed a new card after an empty roster',elapsed)
  }
  if(blocked){
    await until(()=>lookup!=null)
    assert.equal(lookup.length,1)
    assert.equal(lookup[0].source,first.id)
    assert.equal(sent.length,0)
    if(mode==='quoteRecall'){
      await a.rpc('recall',{p_id:first.id})
      await row(first).waitFor({state:'hidden'})
      await capture('recalled',row(m))
    }else if(mode==='quoteEdit'||mode==='quoteRace'){
      if(mode==='quoteRace'){
        // Simulate a slow revision notice, without blocking the real
        // server-side edit. The Edge must recheck even on a stale phone.
        const wake=new Promise(resolve=>{unblock=resolve})
        await p.route('**/rpc/warmth_link_changes',async r=>{
          if(r.request().method()==='POST')await wake
          await r.continue()
        })
      }
      await writer.rpc('manage',{p_id:m.id,p_action:'edit',p_body:'改看第三章，阿青。'})
      if(mode==='quoteEdit')await row(m).filter({hasText:'改看第三章'}).waitFor()
    }else await a.rpc('guest_review',{...args,p_owner:a.me.id,p_key:key,p_op:'stop'})
    release()
  }
  const expected=named?2:withdrawn?0:1
  if(expected)await until(()=>replies.length>=expected,live?120000:25000)
  unblock?.()
  await sleep(blocked?480:200)
  nudge.push(...await p.evaluate(()=>callTimes))
  assert.equal(nudge.filter(x=>x.id===m.id).length,1)
  const info=nudge.find(x=>x.id===m.id)
  if(!before)assert.equal(info.targets,named?2:1)
  assert.deepEqual(checks,before?[]:[{...args,p_id:m.id}])
  assert.equal(cards.length-count,Number(old||before))
  assert.equal(sent.length,expected)
  assert.equal(replies.length,expected)
  for(const u of [a,b]){
    assert.equal(sent.filter(x=>x.owner===u.me.id&&x.trigger===m.id&&x.room===room).length,
      Number(expected>0&&(u===a||named)))
  }
  let waiting=0
  for(const res of replies){
    assert.equal(res.status(),200)
    const result=await res.json()
    if(commit)assert.deepEqual(result,{delivered:true})
    else if(cancel)assert.deepEqual(result,{skip:true})
    else if(live&&!local)assert.ok(result.msg?.id)
    else assert.equal(result.skip,true)
    if(result.again>0)waiting++
  }
  assert.equal(waiting,(live&&!local)||blocked?0:expected)
  if(local){
    await until(async()=>(await read()).some(x=>x.kind==='bot'&&x.id>m.id),120000)
    assert.equal(localPosts.length,1)
    assert.equal(localPosts[0].p_origin,m.id)
    assert.equal(localPosts[0].p_trigger,m.id)
    assert.equal(a.errors,0)
  }
  if(cold){
    assert.deepEqual(times.map(t=>t.type),before?['guest_cards','room']:['call_checks'])
    assert.ok(times.every(t=>t.status===200))
    assert.ok(info.ms>0)
  }
  const bots=(await read()).filter(x=>x.kind==='bot'&&x.id>m.id)
  assert.equal(bots.length,Number(live&&!cancel))
  if(commit||cancel){
    // Node-side checks in the disposable stack only. Do not grant the app
    // access to receipts or trust the network status as evidence of delivery.
    assert.equal(lab.requests.length,1)
    assert.equal(generation.length,1)
    const credential=process.env.LOCAL_SERVICE
    assert.ok(credential)
    const response=await fetch(base+'/rest/v1/warmth_charges?select=id,cost,user_id',{
      headers:{apikey:credential,Authorization:'Bearer '+credential},redirect:'error'
    })
    assert.equal(response.status,200)
    const charges=await response.json()
    assert.equal(charges.length,Number(commit))
    if(commit){
      const uid=writer.session.user.id
      const charge=uid.slice(0,8)+':lk:'+room.slice(0,8)+':'+a.me.id.slice(0,8)+':'+m.id
      assert.equal(charges[0].user_id,uid)
      assert.equal(charges[0].id,charge)
      assert(charges[0].cost>0)
    }
    console.log('Verified database rows',JSON.stringify({bots:bots.length,charges:charges.length}))
  }
  if(live&&!cancel){
    assert.equal(bots[0].sender,a.me.id)
    assert.equal(bots[0].meta.answered,undefined,'ordinary replies do not become explicit invitations')
    if(local)assert.equal(bots[0].cid,localPosts[0].p_client_id)
    else assert.equal(bots[0].cid,'away:'+m.id+':'+m.id)
    assert.equal(bots[0].meta.key,key)
    assert.equal(bots[0].meta.name,name)
    assert.match(bots[0].body,/阿文/)
    assert.equal(lab.requests.length,1)
    const prompt=JSON.stringify(lab.requests[0].messages)
    if(mention)console.log('Plain address',JSON.stringify({...generation[0],previous:prompt.includes(first.body),
      peers:prompt.includes('夏社長'),focused:prompt.includes('只答這個稱呼一次')}))
    assert.match(prompt,/只答這個稱呼一次/)
    for(const token of ['阿文','新同學','乾脆','用繁體中文','一律全年齡'])assert(prompt.includes(token),token)
    for(const token of ['夏社長','禾老師','PRIVATE_',first.body,key,room,epoch,a.me.id,b.me.id,writer.me.id])
      assert(!prompt.includes(token),'unrelated topic, name or private field')
    assert.equal(generation.length,1)
    console.log('Local inference',JSON.stringify(generation[0]))
    await row(bots[0]).waitFor()
    if(commit){
      assert.equal(await q('.lk-msg[data-id="'+bots[0].id+'"]').count(),1)
      // The authenticated trigger cannot be replayed to generate a second answer.
      const response=await fetch(base+'/functions/v1/llm/link/away',{
        method:'POST',headers:{'Content-Type':'application/json',apikey:process.env.LOCAL_ANON_KEY,
          Authorization:'Bearer '+writer.session.access_token},body:JSON.stringify(sent[0]),redirect:'error'
      })
      assert.equal(response.status,200)
      assert.deepEqual(await response.json(),{skip:true})
      assert.equal(lab.requests.length,1)
      assert.equal((await read()).filter(x=>x.kind==='bot'&&x.id>m.id).length,1)
    }
    await capture('answer',row(bots[0]))
  }
  assert.equal(writer.errors,0)
  assert(writer.joins>0)
  console.log('✓',width,mode,JSON.stringify({checks:checks.length,recipients:sent.length,waiting,
    replies:bots.length,within:elapsed,dispatchMs:info.ms,reads:times}))
}
try{
  if(live)await withLocalEdge(run)
  else await run()
}finally{await Promise.all(running.map(b=>b.close()))}
