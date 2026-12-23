// Disposable loopback Auth, Realtime, PostgREST and Edge only. No model is
// needed. Both owners have a real heartbeat and the server must defer.
import assert from 'node:assert/strict'
import { account, openPeer, running, sleep } from './isolated.mjs'
import { until } from '../casebook-test/web.mjs'

const base=process.env.LOCAL_SUPABASE_URL
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/)
const mode=process.env.PRACTICE_MODE||'directCheck'
const width=Number(process.env.DIRECT_WIDTH||390)
const key='same-public-key',name='阿澄'
async function run(){
  const host=await account('小禾'),a=await account('小文'),b=await account('小文')
  for (const peer of [a,b]){
    await host.rpc('request',{p_code:peer.me.code})
    const {incoming}=await peer.rpc('requests')
    await peer.rpc('respond',{p_id:incoming[0].id,p_accept:true})
  }
  const {room}=await host.rpc('group_create',{p_name:'放學創作社',p_ids:[a.me.id,b.me.id]})
  for(const peer of [a,b])await peer.rpc('guest_set',{p_room:room,p_name:name,p_key:key})
  const {epoch}=await host.rpc('ai',{p_room:room})
  for(const u of [host,a,b])await u.rpc('ai',{p_room:room,p_consent:true,p_expected:epoch})
  const p=await openPeer(host,width,{exactViewport:true})
  const frame=p.frameLocator('iframe[src*="Link.html"]').last(),q=s=>frame.locator(s)
  const sheet=q('#lksheet.on'),pair=s=>sheet.locator('[data-pair="'+s+'"]')
  const read=async()=>(await b.rpc('messages',{p_room:room})).messages.filter(m=>m.kind==='text'||m.kind==='bot')
  const queries=[],cards=[],dispatched=[],results=[],responses=[]
  let posted=0, release, returned=0, pairAck=0, roster=0
  const waitForRelease=new Promise(resolve=>{release=resolve})
  p.on('request',r=>{
    if(r.method()!=='POST')return
    if(r.url().endsWith('/rpc/warmth_link_direct_checks'))queries.push(r.postDataJSON())
    if(r.url().endsWith('/rpc/warmth_link_guest_cards'))cards.push(r.postDataJSON())
    if(r.url().endsWith('/rpc/warmth_link_room')&&posted)roster++
    if(r.url().endsWith('/link/away'))dispatched.push({...r.postDataJSON(),after:Date.now()-posted})
  })
  p.on('response',r=>{
    if(r.request().method()!=='POST')return
    if(r.url().endsWith('/rpc/warmth_link_direct_pair'))pairAck=Date.now()
    if(r.url().endsWith('/link/away'))results.push(r)
  })
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}))
  await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap()
  await q('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor()
  // Optional cold-start comparison with the previous web bundle on
  // exactly the same isolated stack. Delay only the shell's lookup RPCs.
  const cold=mode==='directBase'||mode==='directCold'
  const timings=[]
  if(cold){
    await p.route(/\/rpc\/warmth_link_(guest_cards|room|direct_checks)$/,async r=>{
      const request=r.request()
      if(!posted||request.method()!=='POST'||request.frame()!==p.mainFrame())return r.continue()
      const response=await r.fetch()
      const item={name:new URL(request.url()).pathname.split('warmth_link_').pop(),
        bytes:(await response.body()).length,status:response.status()}
      timings.push(item)
      await sleep(200)
      await r.fulfill({response})
    })
  }else{
    await q('#lk-in').fill('今天一起做書籤。')
    await q('#lkroot [data-a=send]').tap()
    await until(async()=>cards.length===1&&(await read()).length===1)
    await sleep(100)
  }
  const warm=Date.now()
  for(const [u,persona] of [[a,'喜歡畫畫。'],[b,'喜歡摺紙。']]){
    const args={p_room:room,p_key:key,p_owner:u.me.id}
    const {version}=await u.rpc('guest_review',{...args,p_op:'read'})
    await u.rpc('guest_review',{...args,p_op:'share',p_persona:persona,p_expected:version,p_every:false})
    const status=await u.rpc('guest_alive',{p_rooms:[room]})
    assert.equal(status.n,1)
  }
  await q('.lk-guest[data-owner="'+a.me.id+'"]').tap()
  await sheet.locator('[data-f=askTwo]').tap()
  await pair('question1').fill('要用什麼顏色？')
  await pair('question2').fill('需要幾張紙？')
  await pair('preview').tap()
  if(['directRecall','directStop'].includes(mode))await p.route('**/rpc/warmth_link_direct_checks',async r=>{
    if(r.request().method()!=='POST')return r.continue()
    const response=await r.fetch()
    responses.push(await response.json())
    await waitForRelease
    await r.fulfill({response})
  })
  // The role sheet reads the public card flag for its fee disclosure.
  await until(()=>cards.length===(cold?1:2))
  const before=cards.length
  posted=Date.now()
  await pair('send').evaluate(el=>{el.click();el.click()})
  await sheet.waitFor({state:'hidden'})
  const previous=mode==='directBase'
  await until(async()=>(previous||queries.length>0)&&(await read()).length===(cold?2:3))
  const [left,right]=(await read()).slice(-2)
  assert.deepEqual(queries,previous?[]:[{p_room:room,p_ids:[left.id,right.id]}])
  assert.ok(posted-warm<20000,'both posts must precede expiry of the previously empty cache')
  if(['directRecall','directStop'].includes(mode)){
    await until(()=>responses.length>0)
    assert.equal(responses[0].length,2)
    assert.equal(dispatched.length,0)
    if(mode==='directRecall'){
      await host.rpc('recall',{p_id:left.id})
      await until(async()=>await q('.lk-msg.me .lk-directed').count()===1)
    }else{
      await a.rpc('guest_review',{p_room:room,p_key:key,p_owner:a.me.id,p_op:'stop'})
    }
    returned=Date.now()
    release()
  }
  const total=mode==='directRecall'?1:2
  await until(()=>results.length>=total)
  const waiting=[]
  for(const result of results){
    assert.equal(result.status(),200)
    const data=await result.json()
    assert.equal(data.skip,true)
    if(data.again>0)waiting.push(result.request().postDataJSON().owner)
  }
  await sleep(250)
  assert.equal(queries.length,previous?0:1)
  assert.equal(cards.length-before,previous||mode==='directOld'?1:0)
  assert.equal(results.length,total)
  assert.equal(dispatched.length,total)
  for(const [u,m] of [[a,left],[b,right]]){
    assert.equal(dispatched.filter(r=>r.owner===u.me.id&&r.trigger===m.id).length,
      Number(!(mode==='directRecall'&&u===a)))
  }
  assert.deepEqual(waiting.sort(),(cold||mode==='directCheck'||mode==='directOld'?[a.me.id,b.me.id]:[b.me.id]).sort())
  assert.equal((await read()).filter(m=>m.kind==='bot').length,0)
  assert.equal(host.errors,0)
  assert.ok(host.joins>0)
  assert.ok(pairAck>0)
  if(cold){
    assert.deepEqual(timings.map(t=>t.name),previous?['guest_cards','room']:['direct_checks'])
    assert.ok(timings.every(t=>t.status===200))
    console.log('Scoped requests with 200 ms per read',JSON.stringify(timings))
  }
  console.log('✓',width,mode,JSON.stringify({lookups:queries.length,cardReads:cards.length-before,roster,
    msAfterAck:dispatched.map(r=>posted+r.after-pairAck),delayed:returned>0,waiting:waiting.length,replies:0}))
}
try{await run()}finally{await Promise.all(running.map(b=>b.close()))}
