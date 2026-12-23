// Local product APIs and actual SQLite, no network identities or model.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {withAngel} from './angel-fixture.mjs'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const marker='e.scheduler.start(5e3)'
assert.equal(source.split(marker).length,2)
const body=source.replace(marker,'void 0')
const mode=process.env.HOLD_CASE||'api'
const width=Number(process.env.HOLD_WIDTH||390)
const folder=process.env.HOLD_SHOTS
const height=width===320?680:width>700?1120:844
const timezoneId=mode==='fold'?'America/New_York':mode==='offset'?'Asia/Kathmandu':'Asia/Taipei'
if(folder)await mkdir(folder,{recursive:true})

await withAngel(async (page,base)=>{
  page.setDefaultTimeout(30000)
  await page.evaluate(async mode=>{
    sim.now=Date.parse(mode==='fold'?'2027-11-07T04:45:00Z':'2027-01-31T06:00:00Z')
    const db=YWVecMemApp.db
    db.setSetting('social:roster',{off:[],npc:[]})
    db.setSetting('yw:lifeShare',{todos:true})
    for(const id of ['reader','other']){
      angelAdd(id,{timezone:'Asia/Taipei',privacyLock:{phone:false}})
      db.run("UPDATE characters SET name=? WHERE id=?",id==='reader'?'黎安':'以晴',id)
      const day=new Date(sim.now+8*36e5).toISOString().slice(0,10)
      db.run("UPDATE daily SET date=? WHERE kind='schedule' AND ref=?",day,id)
      await api('characters/'+id+'/state')
    }
    if(mode!=='fold')await api('todos',{title:'讀完第三章',due:sim.now+2*36e5})
    const base='characters/reader/phone/'
    window.req=async(path,b)=>{
      const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})
      return {code:r.status,body:await r.json()}
    }
    window.calendar=()=>api(base+'calendar?month=2027-01&hours=1')
    window.free=async(extra={})=>req(base+'hours',{minutes:60,personal:true,hold:true,key:(await calendar()).hoursKey,...extra})
    window.hold=(b,id='reader')=>req('characters/'+id+'/phone/hold',b)
    window.review=(offer,index=0)=>hold({action:'review',offer,index})
    window.approve=async(index=0)=>(await review((await free()).body.offer,index)).body
    window.save=(ticket,extra={})=>hold({action:'save',ticket,confirm:true,...extra})
    window.records=()=>db.all("SELECT * FROM todos WHERE id LIKE 'td_note_meet_%' ORDER BY due_at")
    sessionStorage.setItem('warmth.taphone.char','reader')
  },mode)

  if(mode==='api'||mode==='fold'||mode==='offset'){
    const proof=await page.evaluate(async()=>{
      const db=YWVecMemApp.db
      const count=()=>db.get('SELECT total_changes() n').n
      // Drain setup first. sql.js exports may reopen the connection
      // and reset total_changes() even without any new writes.
      await __yuwenLocal.flush()
      const stamp=count()
      const initialRecords=JSON.stringify(records())
      const illegal=await free({personal:false})
      const view=await free()
      const offer=view.body.offer
      const noKey=await review('made-up')
      const other=await hold({action:'review',offer,index:0},'other')
      const ready=await review(offer)
      const replay=await review(offer)
      const {ticket}=ready.body
      const forged=await save(ticket,{dueAt:sim.now+18e5})
      const consent=await save(ticket,{confirm:false})
      const token=await approve()
      const cancel=await hold({action:'cancel',ticket:token.ticket})
      const cancelled=await save(token.ticket)
      const pending=await approve()
      const delta=count()-stamp, unchanged=initialRecords===JSON.stringify(records())
      const values=await Promise.all([save(ticket),save(ticket),save(pending.ticket)])
      const row=records()[0]
      const again=await free()
      const fail=await save(ticket)
      const month=await calendar()
      const plans=await api('life/calendar?from=2027-01-30&to=2027-02-02&src=todo')
      const visits=db.get("SELECT count(*) n FROM messages WHERE sender IN ('reader','other','user')").n
      await __yuwenLocal.flush()
      return {illegal,view,unchanged,other,noKey,ready,replay,forged,consent,cancel,cancelled,delta,values,row,again,fail,
        privateCount:records().length,phoneLeak:/預留時間|td_note_meet_/.test(JSON.stringify(month)),
        inPlans:plans.items?.find(p=>p.id==='todo:'+row?.id),visits,calls:sim.calls}
    })
    assert.equal(proof.view.code,200,JSON.stringify(proof.view.body.error))
    assert.equal(typeof proof.view.body.offer,'string')
    assert.equal(proof.ready.code,200,JSON.stringify(proof.ready))
    assert.equal(proof.ready.body.state,'ready')
    assert.equal(proof.ready.body.title,'預留時間')
    assert.deepEqual(proof.ready.body.slot,proof.view.body.slots[0])
    assert.ok(proof.ready.body.validFor>0&&proof.ready.body.validFor<=60000)
    assert.doesNotMatch(JSON.stringify(proof.ready),/PRIVATE_|黎安|讀完第三章|reader|td_note_meet/)
    for(const r of [proof.illegal,proof.forged,proof.consent])assert.equal(r.code,400)
    for(const r of [proof.noKey,proof.other,proof.replay,proof.cancelled,proof.fail]){
      assert.equal(r.code,409)
      assert.deepEqual(Object.keys(r.body),['error'])
    }
    assert.deepEqual(proof.cancel.body,{cancelled:true})
    assert.equal(proof.delta,0)
    assert.equal(proof.unchanged,true)
    assert.deepEqual(proof.values.map(r=>r.code).sort(),[200,409,409])
    assert.equal(proof.privateCount,1)
    assert.equal(proof.visits,0)
    assert.equal(proof.calls,0)
    assert.equal(proof.phoneLeak,false)
    assert.match(proof.row.id,/^td_note_meet_60_[0-9a-f]{48}$/)
    assert.equal(proof.row.title,'預留時間')
    assert.equal(proof.row.note,'')
    assert.equal(proof.row.created_by,'user')
    const at=mode==='fold'?'2027-11-07T05:00:00Z':mode==='offset'?'2027-01-31T06:15:00Z':'2027-01-31T06:30:00Z'
    assert.equal(proof.row.due_at,Date.parse(at))
    if(mode!=='fold'){
      assert.ok(proof.inPlans)
      assert.equal(proof.inPlans.end-proof.inPlans.at,36e5)
    }else{
      const [a,b]=proof.ready.body.slot.device
      assert.equal(a.time,b.time)
      assert.equal(a.offset-b.offset,60)
    }
    assert.equal(proof.again.code,200)
    assert(!proof.again.body.slots.some(s=>JSON.stringify(s)===JSON.stringify(proof.ready.body.slot)))
    // Open the same local profile through its entry URL. The shell strips
    // the entry parameter after boot, so a raw refresh hits the auth gate.
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db && window.WarmthOS?.homeReady,null,{timeout:45000})
    const after=await page.evaluate(()=>YWVecMemApp.db.all("SELECT * FROM todos WHERE id LIKE 'td_note_meet_%'"))
    assert.deepEqual(after,[proof.row])
    return console.log('✓ One explicit private record survived reload. No role, invite or duplicate.',mode,at)
  }

  if(mode==='guard'){
    const result=await page.evaluate(async()=>{
      const db=YWVecMemApp.db, failures=[]
      const review=await approve()
      const at=sim.now+18e5
      const existing=await api('todos',{title:'我的臨時工作',due:at})
      failures.push(await save(review.ticket))
      const preserved=db.get('SELECT title,due_at FROM todos WHERE id=?',existing.id)
      const initial=db.get("SELECT data FROM characters WHERE id='reader'").data
      for(const patch of [{privacyLock:{phone:true}},{rel:{hidden:true}},{proactiveOff:true},{timezone:'Asia/Tokyo'}]){
        const token=await approve()
        db.run("UPDATE characters SET data=? WHERE id='reader'",JSON.stringify({...JSON.parse(initial),...patch}))
        failures.push(await save(token.ticket))
        db.run("UPDATE characters SET data=? WHERE id='reader'",initial)
      }
      const stale=await approve()
      sim.now+=18e5
      failures.push(await save(stale.ticket))
      const r=await approve()
      const session=localStorage.getItem('yowen_session')
      localStorage.setItem('yowen_session',JSON.stringify({id:'different_profile'}))
      failures.push(await save(r.ticket))
      localStorage.setItem('yowen_session',session)
      return {failures,preserved,count:records().length,calls:sim.calls}
    })
    assert.deepEqual(result.preserved,{title:'我的臨時工作',due_at:Date.parse('2027-01-31T06:30:00Z')})
    assert.deepEqual(result.failures.map(f=>f.code),Array(7).fill(409),JSON.stringify(result.failures))
    assert.equal(result.count,0)
    assert.equal(result.calls,0)
    return console.log('✓ A new conflict, privacy, pause, timezone, time-window and owner changes invalidate approval')
  }

  if(mode==='edits'){
    const result=await page.evaluate(async()=>{
      const first=await save((await approve()).ticket)
      const row=records()[0]
      const patch=async obj=>{
        const v=(await api('todos/query',{view:'record',id:row.id})).todos[0]
        return api('todos/'+row.id,{revision:v.revision,...obj},obj?'PUT':'DELETE')
      }
      await patch({due:null,title:'我改過的內容'})
      const moved=await review((await free()).body.offer)
      const retained=records()[0]
      await patch({done:true})
      const done=await review((await free()).body.offer)
      await patch()
      const deleted=records().length
      const prior=await approve()
      const restored=await save(prior.ticket)
      return {first,moved,done,retained,deleted,state:prior.state,restored,count:records().length,calls:sim.calls}
    })
    assert.equal(result.first.code,200)
    assert.deepEqual([result.moved.code,result.done.code],[409,409])
    assert.equal(result.retained.title,'我改過的內容')
    assert.equal(result.retained.due_at,null)
    assert.equal(result.deleted,0)
    assert.equal(result.state,'removed')
    assert.equal(result.restored.code,200)
    assert.equal(result.calls,0)
    assert.equal(result.count,1)
    return console.log('✓ Edited and completed copies protected. Only a new review can restore a removed item.')
  }

  assert.ok(['panel','delay','withdraw','lost','retry','lock','expire','restore','long','short','full','uncertain'].includes(mode))
  await page.evaluate(()=>WarmthOS.nav('TaPhone.html?c=reader'))
  const frame=page.frameLocator('iframe[src*="TaPhone.html"]').last()
  const q=s=>frame.locator(s), btn=k=>q('[data-a="'+k+'"]').first()
  const click=el=>width<=820?el.tap():el.click()
  const result=q('.tp-hours-result'),inside=q('.tp-hold'),warn=q('.tp-hours [role=alert]')
  const shot=async tag=>{
    const area=q('#tpbody')
    await area.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    const [w,full,fits]=await area.evaluate(el=>[el.clientWidth,el.scrollWidth,
      [...el.querySelectorAll('.tp-hold-pick,.tp-hold button')].every(b=>b.offsetHeight>=44)])
    assert.ok(full<=w+1&&fits,tag+' overflow or undersized control '+[w,full,fits])
    if(folder)await page.screenshot({path:join(folder,tag+'.png'),animations:'disabled',scale:'css'})
  }
  const count=()=>page.evaluate(()=>records().length)
  const open=q('[data-a=app][data-id=calendar]').first()
  await open.waitFor()
  const f=page.frames().find(fr=>fr.url().includes('/TaPhone.html'))
  await f.evaluate(mode=>{
    const call=window.WOS.api
    window.calls=[]
    window.WOS.api=async(path,options)=>{
      if(!path.endsWith('/phone/hold'))return call(path,options)
      const b=options.body
      window.calls.push(b)
      if(b.action==='review'&&mode==='retry'&&window.calls.length===1)throw Error('interrupted')
      const r=await call(path,options)
      if(b.action==='review'&&mode==='delay'){
        window.issued=r.ticket
        await new Promise(resolve=>{window.continueHold=resolve})
      }
      if(b.action==='save'&&mode==='lost')throw Error('reply lost')
      if(b.action==='save'&&mode==='uncertain')return {}
      return r
    }
  },mode)
  await click(open)
  await btn('chours').waitFor()
  await click(btn('chours'))
  await click(btn('chcheck'))
  await result.waitFor()
  assert.equal(await btn('chhold').count(),0)
  assert.equal(await count(),0)
  await shot('role')
  await click(btn('chpersonal'))
  assert.equal(await btn('chpersonal').getAttribute('aria-checked'),'true')
  await shot('optin')
  const lookup=async()=>{
    await click(btn('chcheck'))
    await btn('chhold').waitFor()
    assert.match(await result.innerText(),/我的行事曆/)
  }
  const mins=({short:30,long:90,full:120})[mode]||60
  if(mode==='expire')await page.evaluate(()=>{sim.now+=18e5-9000})
  if(mode==='restore')await page.evaluate(async()=>{
    const saved=await save((await approve()).ticket)
    if(saved.code!==200)throw Error('setup')
    const row=(await api('todos/query',{view:'record',id:records()[0].id})).todos[0]
    await api('todos/'+row.id,{revision:row.revision},'DELETE')
  })
  if(mode==='restore'){
    await btn('chours').waitFor()
    if(await btn('chours').getAttribute('aria-expanded')==='false')await click(btn('chours'))
    if(await btn('chpersonal').getAttribute('aria-checked')==='false')await click(btn('chpersonal'))
  }
  if(mins!==60)await click(q('[data-a=chlength][data-n="'+mins+'"]'))
  await lookup()
  assert.equal(await count(),0)
  await shot('find')
  if(mode==='delay'){
    await click(btn('chhold'))
    await f.waitForFunction(()=>!!window.continueHold)
    await click(btn('chcancel'))
    const ticket=await f.evaluate(()=>{window.continueHold();return window.issued})
    await f.waitForFunction(()=>window.calls.some(r=>r.action==='cancel'))
    assert.equal(await inside.count(),0)
    assert.equal(await count(),0)
    assert.equal(await page.evaluate(async t=>(await save(t)).code,ticket),409)
    return console.log('✓ An abandoned review cannot appear or commit after a delayed reply')
  }
  if(mode==='retry'){
    await click(btn('chhold'))
    await warn.waitFor()
    assert.equal(await count(),0)
    await lookup()
  }
  await click(btn('chhold'));await inside.waitFor()
  assert.equal(await count(),0)
  assert.match(await inside.innerText(),/預留時間/)
  assert.doesNotMatch(await inside.innerText(),/PRIVATE|黎安|讀完第三章|reader/)
  await shot('review')
  if(mode==='expire'){
    await warn.waitFor()
    assert.match(await warn.innerText(),/確認已到期/)
    const [cancel]=await f.evaluate(()=>window.calls.filter(b=>b.action==='cancel'))
    assert.equal(await page.evaluate(async t=>(await save(t)).code,cancel.ticket),409)
    assert.equal(await count(),0)
    assert.equal(await btn('chsave').count(),0)
    return console.log('✓ Review expired before the next half hour and revoked its approval')
  }
  if(mode==='restore'){
    assert.match(await inside.innerText(),/曾經刪除/)
    assert.match(await btn('chsave').innerText(),/確認重新加入/)
  }
  assert.ok((await inside.innerText()).includes('共 '+mins+' 分鐘'))
  if(mode==='withdraw'){
    await page.evaluate(()=>api('characters/reader',{data:{privacyLock:{phone:true}}},'PUT'))
    await inside.waitFor({state:'detached'})
    assert.equal(await q('.tp-hours').count(),0)
    assert.equal(await count(),0)
    return console.log('✓ Locking the phone closes a private task review without saving')
  }
  if(mode==='lock'){
    await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET data=json_set(data,'$.privacyLock.phone',json('true')) WHERE id='reader'"))
    await click(btn('chsave'))
    await warn.waitFor()
    assert.equal(await count(),0)
    assert.equal(await inside.count(),0)
    return console.log('✓ A stale confirmation cannot commit after an unannounced lock')
  }
  if(mode==='panel'){
    await click(btn('chcancel'))
    await f.waitForFunction(()=>window.calls.some(b=>b.action==='cancel'))
    assert.equal(await count(),0)
    await lookup()
    await click(btn('chnext'))
    const idx=Number(await btn('chhold').getAttribute('data-i'))
    assert.equal(idx,2)
    await shot('more')
    await click(btn('chhold'));await inside.waitFor()
    const chosen=await f.evaluate(()=>window.calls.filter(b=>b.action==='review').at(-1).index)
    assert.equal(chosen,2)
    assert.match(await inside.innerText(),/16:30/)
    await shot('chosen')
  }
  await click(btn('chsave'))
  await page.waitForFunction(()=>records().length===1)
  await inside.waitFor({state:'detached'})
  await f.waitForFunction(()=>window.calls.some(b=>b.action==='save'))
  const writes=await f.evaluate(()=>window.calls.filter(b=>b.action==='save'))
  assert.equal(writes.length,1)
  assert.deepEqual(Object.keys(writes[0]).sort(),['action','confirm','ticket'])
  assert.equal(writes[0].confirm,true)
  const [task]=await page.evaluate(()=>records())
  assert.equal(task.title,'預留時間')
  const laterStart=mode==='panel'||mode==='full'
  const start=laterStart?'16:30':'14:30'
  assert.equal(task.due_at,Date.parse(laterStart?'2027-01-31T08:30Z':'2027-01-31T06:30Z'))
  assert.ok(task.id.startsWith('td_note_meet_'+mins+'_'))
  if(mode==='lost'||mode==='uncertain'){
    const msg=q('#tptoast,.tp-hours [role=alert]').filter({hasText:'請先檢查'})
    await msg.first().waitFor()
    assert.match(await msg.first().innerText(),/確認是否已經加入/)
  }else{
    assert.match(await q('#tptoast').innerText(),/已加入私人待辦/)
    await shot('saved')
  }
  await btn('chours').waitFor()
  if(await btn('chours').getAttribute('aria-expanded')==='true')await click(btn('chours'))
  await click(btn('chours'))
  assert.equal(await btn('chpersonal').getAttribute('aria-checked'),'false')
  await click(btn('chpersonal'));await lookup()
  const later=await page.evaluate(async()=>(await free()).body.slots.map(slot=>slot.device[0].time))
  assert(!later.includes(start))
  assert.equal(await count(),1)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  if(mode==='panel'||mins!==60){
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'))
    await page.evaluate(()=>WarmthOS.home())
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'))
    await page.evaluate(()=>WarmthOS.openApp('#/life/todos'))
    const frame=page.frameLocator('.wos-win.top.ready iframe[src*="Settings.dc.html"]').last()
    const taskRow=frame.locator('[data-todo="'+task.id+'"] .tdn')
    await click(taskRow)
    const editor=frame.locator('.yw-td-editor')
    await editor.waitFor()
    assert.equal(await editor.getByLabel('標題').inputValue(),'預留時間')
    assert.equal(await editor.getByLabel('備註').inputValue(),'')
    assert.equal(await editor.locator('input[type=datetime-local]').inputValue(),'2027-01-31T'+start)
    assert.ok((await editor.innerText()).includes('私人行程，長度 '+mins+' 分鐘'))
    assert.doesNotMatch(await editor.innerText(),/揪團|黎安|讀完第三章|reader/)
    if(folder)await page.screenshot({path:join(folder,'editor.png'),animations:'disabled',scale:'css'})
    await click(editor.getByText('取消',{exact:true}))
    await editor.waitFor({state:'detached'})
    assert.deepEqual(await page.evaluate(()=>records()),[task])
  }
  console.log('✓ A private task required an explicit save. Fresh personal check excludes that interval.',mode,width)
},{width,height},page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
  {timezoneId,mobileTouch:width<=820})
