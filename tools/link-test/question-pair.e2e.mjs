// Real disposable Auth + Realtime + PostgREST. Optional local CPU inference.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { openPeer, account, sleep, running } from './isolated.mjs'
import { until } from '../casebook-test/web.mjs'
import { withLocalEdge } from '../casebook-test/loopback.mjs'

const base=process.env.LOCAL_SUPABASE_URL
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/)
const width=Number(process.env.DIRECT_WIDTH||390), dir=process.env.PRACTICE_SHOTS
const mode=process.env.PRACTICE_MODE||'pair', webkit=!!process.env.TABLE_WEBKIT
const key='twins-88',name='阿澄'
async function run(lab) {
  const writer=await account('小禾'),a=await account('小文'),b=await account(width===390?'青葉':'小文')
  const members=[a,b]
  if(mode==='three')members.push(await account('墨墨'))
  for(const u of members) {
    await writer.rpc('request',{p_code:u.me.code})
    const list=await u.rpc('requests')
    await u.rpc('respond',{p_id:list.incoming[0].id,p_accept:true})
  }
  const {room}=await writer.rpc('group_create',{p_name:'放學手作社',p_ids:members.map(u=>u.me.id)})
  const invite=u=>u.rpc('guest_set',{p_room:room,p_name:name,p_key:key})
  for(const u of members)await invite(u)
  const {epoch}=await writer.rpc('ai',{p_room:room})
  for(const u of [writer,...members])await u.rpc('ai',{p_room:room,p_consent:true,p_expected:epoch})
  if(lab)for(const [u,persona] of [[a,'園藝社社員，最喜歡仙人掌，說話平實。'],[b,'手作社社員，最喜歡摺紙船，說話輕快。']]) {
    const args={p_room:room,p_key:key,p_owner:u.me.id}
    const {version}=await u.rpc('guest_review',{...args,p_op:'read'})
    await u.rpc('guest_review',{...args,p_op:'share',p_persona:persona,p_expected:version,p_every:true})
  }
  const p=await openPeer(writer,width,{exactViewport:true})
  const frame=p.frameLocator('iframe[src*="Link.html"]').last(),q=s=>frame.locator(s)
  const sheet=q('#lksheet.on'),pair=s=>sheet.locator('[data-pair="'+s+'"]')
  const api='**/rpc/warmth_link_direct_pair'
  const calls=[],wire=[],other=[],results=[],measures=[]
  let posted=0
  if(lab){
    lab.observe(item=>{measures.push(item);console.log('Local inference',JSON.stringify(item))})
    p.on('response',r=>{
      if(r.request().method()==='POST'&&r.url().endsWith('/link/away')){
        results.push({ms:Date.now()-posted,status:r.status()})
        console.log('Local answer',JSON.stringify(results.at(-1)))
      }
    })
  }
  p.on('request',r=>{
    if (r.method()!=='POST')return
    if(r.url().endsWith('/link/away'))calls.push({...r.postDataJSON(),after:Date.now()-posted})
    if(r.url().endsWith('/rpc/warmth_link_direct_pair'))wire.push(r.postDataJSON())
    if(/\/rpc\/warmth_link_(?:direct_guest|send)$/.test(r.url()))other.push(r.url())
  })
  const shot=async label=>{
    await sleep(310)
    for (const item of [q('#lkroot'),sheet]) {
      if(!await item.count())continue
      assert.ok(await item.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'overflow '+label)
    }
    if(dir){
      await mkdir(dir,{recursive:true})
      await p.screenshot({animations:'disabled',path:join(dir,'ask-'+(webkit?'w':'c')+width+'-'+mode+'-'+label+'.png')})
    }
  }
  const read=async()=>(await a.rpc('messages',{p_room:room})).messages.filter(m=>m.kind==='text'||m.kind==='bot')
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}))
  await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap()
  await q('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor()
  const seat=u=>q('.lk-guest[data-owner="'+u.me.id+'"]')
  const text=q('#lk-in')
  await seat(b).tap()
  await sheet.locator('[data-f=directGuest]').tap()
  await text.fill('這是另外一則草稿，不要送出')
  const open=async photo=>{
    await seat(a).tap()
    await sheet.locator('[data-f=askTwo]').waitFor()
    if(photo)await shot('entry')
    await sheet.locator('[data-f=askTwo]').tap()
  }
  await open(true)
  await pair('question1').waitFor()
  const first=pair('question1'), second=pair('question2')
  assert.notEqual(await first.getAttribute('aria-label'),await second.getAttribute('aria-label'))
  const left='園藝社裡，你最喜歡哪種植物？',right='手作社裡，你最喜歡摺什麼？'
  await first.fill(left)
  assert.ok(await pair('preview').isDisabled())
  await second.fill('紙'.repeat(301))
  assert.ok(await pair('preview').isDisabled())
  await second.fill(right)
  if(mode==='three'){
    await sheet.locator('select').selectOption('1')
    assert.equal(await second.inputValue(),'')
    await second.fill('只問第三位')
    await sheet.locator('select').selectOption('0')
    assert.equal(await second.inputValue(),right)
    assert.equal(await first.inputValue(),left)
  }
  await shot('edit')
  await pair('preview').tap()
  await pair('send').waitFor()
  assert.ok((await sheet.innerText()).includes('全群可見'))
  assert.ok((await sheet.innerText()).includes('額度'))
  await pair('back').tap()
  assert.equal(await first.inputValue(),left)
  assert.equal(await second.inputValue(),right)
  await pair('preview').tap()
  await shot('review')
  assert.deepEqual(await read(),[])
  assert.equal(calls.length+wire.length,0)
  if(mode==='cancel'){
    await pair('back').tap()
    await pair('close').tap()
    await sheet.waitFor({state:'hidden'})
    await open(false)
    await first.waitFor()
    assert.equal(await first.inputValue(),'')
    assert.equal(await second.inputValue(),'')
    assert.equal(await text.inputValue(),'這是另外一則草稿，不要送出')
    assert.deepEqual(await read(),[])
    assert.equal(calls.length+wire.length+other.length+writer.errors,0)
    console.log('✓ Cancel discards both separate drafts, original composer intact')
    return
  }
  let drops=0
  const retry=mode==='retry'||mode==='incomplete'
  if(mode==='loss'||retry||lab)await p.route(api,async r=>{
    if(drops||r.request().method()!=='POST')return r.continue()
    drops++
    if(mode==='incomplete'){
      // Simulate a truncated response before any delivery. No guest is
      // notified. Only a retry may reach the real transaction.
      return r.fulfill({status:200,json:[null]})
    }
    if(!retry)assert.equal((await r.fetch()).status(),200)
    await r.abort('failed')
  })
  if(mode==='revoke')await b.rpc('ai',{p_room:room,p_consent:false,p_expected:epoch})
  posted=Date.now()
  const confirm=pair('send')
  if(mode==='revoke'){
    if(await confirm.isVisible())await confirm.click({timeout:1800}).catch(()=>{})
    await sheet.locator('[data-step=stale]').waitFor()
    await shot('stale')
  }else{
    await confirm.evaluate(b=>{b.click();b.click()})
    if(mode==='pairOld'){
      await sheet.getByText(/開發中/).waitFor()
      assert.equal(await first.inputValue(),left)
      assert.equal(await second.inputValue(),right)
    }
  }
  if(mode==='pairOld'||mode==='revoke'){
    assert.deepEqual(await read(),[])
    assert.equal(other.length+calls.length,0)
    assert(wire.length<=1)
    assert.equal(writer.errors,0)
    console.log('✓',mode,'two unsent, no downgrade')
    return
  }
  if(retry){
    await sheet.locator('[data-step=unknown]').waitFor()
    await shot('retry')
    assert.deepEqual(await read(),[])
    assert.equal(calls.length+other.length,0)
    await pair('close').tap()
    await open(false)
    await sheet.locator('[data-step=unknown]').waitFor()
    await pair('send').tap()
  }
  await sheet.waitFor({state:'hidden',timeout:26000})
  await until(async()=>(await read()).length>=2)
  await q('.lk-msg.me .lk-directed').nth(1).waitFor()
  assert.equal(await text.inputValue(),'這是另外一則草稿，不要送出')
  assert.equal(await q('.lk-msg.me').count(),2)
  assert.equal(wire.length,retry?2:1)
  if(retry)assert.deepEqual(wire[0],wire[1])
  assert.equal(other.length,0)
  assert(!JSON.stringify(wire).includes('另外一則草稿'))
  if(mode==='loss'||retry||lab)assert.equal(drops,1)
  const [one,two]=await read()
  assert.deepEqual([one.body,two.body],[left,right])
  assert.deepEqual(one.meta.to_guest,{owner:a.me.id,key,name})
  if(mode!=='three')assert.deepEqual(two.meta.to_guest,{owner:b.me.id,key,name})
  assert.notEqual(one.meta.to_guest.owner,two.meta.to_guest.owner)
  await shot('posted')
  if(lab){
    await until(async()=>results.length>=2,144000)
    if(mode==='pairTimeout'||results.some(r=>r.status>=400)){
      const messages=await read()
      const postedAnswers=messages.filter(m=>m.kind==='bot')
      const meter=await fetch(base+'/rest/v1/warmth_charges?select=cost&cat=eq.chat&user_id=eq.'+writer.session.user.id,
        {redirect:'error',headers:{apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+process.env.LOCAL_SERVICE}})
      assert.equal(meter.status,200)
      const costs=(await meter.json()).map(x=>x.cost)
      console.log('Confirmed answer ledger',JSON.stringify({charges:costs.length,answers:postedAnswers.length,calls:calls.map(c=>c.after)}))
      assert.deepEqual(costs,postedAnswers.map(()=>1))
      assert.equal(mode,'pairTimeout','unexpected delivery failure')
      assert.equal(results.filter(r=>r.status===504).length,2)
      assert.equal(postedAnswers.length,0)
      assert.equal(calls.length,2)
      assert.equal(writer.errors,0)
      console.log('✓ Two upstream timeouts, no reply and no charge retained')
      return
    }
    await until(async()=>(await read()).filter(m=>m.kind==='bot').length>=2,12000)
    const done=Date.now()-posted
    await sleep(1300)
    const answers=(await read()).filter(m=>m.kind==='bot')
    console.log(JSON.stringify({calls:calls.map(c=>c.after),done,answers:answers.map(m=>m.body)}))
    assert.equal(answers.length,2)
    assert.equal(calls.length,2)
    assert.equal(lab.requests.length,2)
    assert.equal(measures.length,2)
    assert.ok(measures.every(x=>x.first!==undefined&&x.first<=x.elapsed))
    assert.ok(Math.max(...calls.map(c=>c.after))<Math.min(...results.map(r=>r.ms)),'both dispatch before either reply')
    for (const [person,m,yes,no] of [[a,one,/仙人掌/,/紙船|手作社/],[b,two,/[紙纸]船/,/仙人掌|園藝社/]]){
      const answer=answers.find(row=>row.meta.answered===m.id)
      assert.equal(answer.sender,person.me.id)
      assert.match(answer.body,yes)
      assert.doesNotMatch(answer.body,no)
      assert.ok(calls.some(c=>c.owner===person.me.id&&c.trigger===m.id))
    }
    for(const call of lab.requests) {
      const context=JSON.stringify(call)
      assert.notEqual(context.includes(left),context.includes(right))
      for (const secret of [key,epoch,room,a.me.id,b.me.id,writer.me.id,'另外一則草稿'])assert(!context.includes(secret))
    }
    for(const u of [writer,a,b]){
      const r=await fetch(base+'/rest/v1/warmth_charges?select=cost&cat=eq.chat&user_id=eq.'+u.session.user.id,
        {redirect:'error',headers:{apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+process.env.LOCAL_SERVICE}})
      assert.equal(r.status,200)
      assert.deepEqual((await r.json()).map(x=>x.cost),u===writer?[1,1]:[])
    }
    await shot('answers')
  }else assert.equal(calls.length,0)
  assert.equal(writer.errors,0)
  assert.ok(writer.joins>0)
  console.log('✓',width,mode,'two matching receipts, draft preserved, no general or duplicate message')
}
try{
  if(process.env.LOCAL_GENERATION==='1')await withLocalEdge(run)
  else await run()
}finally{await Promise.all(running.map(b=>b.close()))}
