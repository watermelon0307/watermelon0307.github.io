// A local, authenticated session. Exercise the real club writer, shared
// calendar, subscription refresh, SQLite storage and a cold reopen.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'

const H=3600000
export async function verifyAvailability(page,reopen,{mode='ordinary',dir,width=page.viewportSize().width}={}){
  const {club,now}=await page.evaluate(async H=>{
    sim.now+=24*H
    const {db}=YWVecMemApp
    for(const id of ['小禾','霧白','晴子'])angelAdd(id,{likes:['閱讀']},'閱讀')
    for(const id of ['小禾','霧白','晴子'])await api('characters/'+encodeURIComponent(id)+'/state')
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'")
    await api('an/tick',{syncOnly:true,sync:true})
    await api('an/cfg',{ai:false,freq:'normal',participate:true,quiet:{on:true,from:'22:00',to:'08:00'}})
    const {id}=await api('an/community',{name:'晴日讀書會',topic:'閱讀',members:['小禾','霧白','晴子']})
    window.checkTime=(personal,more={})=>api('an/community/'+id+'/slots',{durationMin:90,personal,...more})
    window.clubEvents=()=>db.all('SELECT id,starts_at,ver FROM an_events WHERE community=?',id)
    window.put=(id,time,done=null)=>db.run(
      'INSERT INTO todos(id,title,note,due_at,done_at,created_at,created_by) VALUES(?,?,?,?,?,?,?)',
      id,'PRIVATE_APPOINTMENT','PRIVATE_ADDRESS',time,done,sim.now-1,'user')
    put('td_note_meet_60_'+'a'.repeat(48),sim.now+H)
    put('td_note_done',sim.now+2.25*H,sim.now)
    db.run("INSERT INTO plans(id,character_id,title,repeat,time,active,created_at) VALUES('plan_day','小禾','PRIVATE_DAY','daily','',1,?)",sim.now-24*H)
    return {club:id,now:sim.now}
  },H)
  const probe=await page.evaluate(async()=>{
    const {db}=YWVecMemApp,read=db.all
    const data=[],plans=[]
    db.all=function(sql,...args){
      if(/FROM plans ORDER BY time/i.test(sql))plans.push(sql)
      if(/FROM todos WHERE due_at/i.test(sql))data.push(sql)
      return read.call(this,sql,...args)
    }
    try{
      const plain=await checkTime(false),absent=data.length+plans.length
      const chosen=await checkTime(true)
      return {plain,absent,chosen,data,plans,calls:sim.calls}
    }finally{db.all=read}
  })
  assert.equal(probe.absent,0)
  assert.equal(probe.data.length,1)
  assert.doesNotMatch(probe.data[0],/title|note|\*/i)
  assert.equal(probe.plans.length,1)
  assert.doesNotMatch(probe.plans[0],/title|character_id|note|\*/i)
  assert.equal(probe.plain.slots[0].startsAt,now+H/2)
  assert.equal(probe.chosen.slots[0].startsAt,now+2*H)
  assert.equal(probe.chosen.personal,true)
  assert.equal(probe.chosen.slots[0].allDay,true,JSON.stringify(probe.chosen))
  assert.equal(probe.calls,0)
  assert.doesNotMatch(JSON.stringify(probe.chosen),/PRIVATE|td_note|小禾|晴子|霧白|todo|plan_day/)
  console.log('✓ Calendar off by default. One constrained task query, meeting span, finished deadline and all-day note')

  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}))
  const f=page.frameLocator('iframe[src*="Angel.html"]').last()
  const find=f.locator('[data-find-slots]'),list=f.locator('.an-slot'),at=f.locator('#an-ev-at')
  const save=f.locator('#ansheet [data-save]'),name=f.locator('#an-ev-n'),length=f.locator('#an-ev-length')
  const check=f.locator('[data-slot-personal]'),info=f.locator('[data-slot-info]')
  const open=async()=>{
    await f.getByRole('button',{name:'ANGEL.NET 設定',exact:true}).first().waitFor()
    await f.locator('body').evaluate((_,id)=>{AN.closeSheet(true,true);AN.closeAside();AN.openComm(id)},club)
    await f.locator('.an-ptabs button[data-tab="events"]').click()
    await f.locator('[data-ev="new"]').click()
    await name.fill('交換一本書')
    await length.selectOption('90')
    assert(!await check.isChecked())
  }
  const lookup=async()=>{
    await find.click()
    await list.first().waitFor({timeout:6000}).catch(async e=>{console.error('result:',await info.textContent());throw e})
  }
  const snap=async (label,target)=>{
    const body=f.locator('#ansheet .an-sh-b')
    assert(await body.evaluate(b=>b.scrollWidth<=b.clientWidth+1),'overflow')
    assert.doesNotMatch(await body.innerText(),/PRIVATE|td_note|plan_day/)
    if(!dir)return
    await f.locator('#antoast.on').waitFor({state:'hidden',timeout:6500})
    await mkdir(dir,{recursive:true})
    await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await page.screenshot({path:join(dir,'clubday-'+width+'-'+label+'.png'),animations:'disabled',scale:'css'})
  }
  await open()
  // Keep native semantics and hit the input itself at both edges, not
  // just the larger label. Include WARMTH OS's scale on compact phones.
  await check.scrollIntoViewIfNeeded()
  const box=await check.boundingBox()
  assert(box && box.width>=43.9 && box.height>=43.9,JSON.stringify(box))
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0)
  const point=(x,y)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y)
  await point(box.x+3,box.y+3)
  assert(await check.isChecked(),'top-left of personal calendar control')
  await point(box.x+box.width-3,box.y+box.height-3)
  assert(!await check.isChecked(),'bottom-right of personal calendar control')
  await check.focus()
  await check.press('Space')
  assert(await check.isChecked())
  await check.press('Space')
  assert(!await check.isChecked())
  console.log('✓ Calendar control, pointer edges and keyboard',width,box.width,box.height)
  if(mode==='access'){
    // Observe one real lookup in the panel so we can exercise revocation
    // even if a delayed submit still has a reference to an older result.
    await f.locator('body').evaluate(()=>{
      const read=AN.api
      AN.api=async function(...args){
        const data=await read.apply(this,args)
        if(args[0].endsWith('/slots')&&args[1]?.personal){
          window.previousLookup={row:data.slots[0],signal:args[3]}
          AN.api=read
        }
        return data
      }
    })
  }
  await check.scrollIntoViewIfNeeded()
  const size=await check.evaluate(input=>[input.offsetWidth,input.offsetHeight])
  assert(Math.min(...size)>=44,'Calendar touch target: '+size.join(' × '))
  await check.check({position:{x:4,y:4}})
  await snap('option',check)
  await lookup()
  assert.match(await list.first().innerText(),/16:00.*17:30/)
  assert.match(await list.first().innerText(),/我有全天事項/)
  await snap('list',list.first())
  await list.first().click()
  assert((await at.inputValue()).endsWith('T16:00'))
  assert(await save.isEnabled())
  await snap('choice',save)
  await check.uncheck()
  if(mode==='access'){
    const previous=await f.locator('body').evaluate(()=>{
      const {row,signal}=window.previousLookup
      delete window.previousLookup
      return {row,withdrawn:signal.aborted}
    })
    assert(previous.withdrawn)
    const withdrawn=await page.evaluate(async({club,row})=>{
      const {db}=YWVecMemApp,read=db.all
      let reads=0
      db.all=function(sql,...args){
        if(/FROM todos WHERE due_at|FROM plans ORDER BY time/i.test(sql))reads++
        return read.call(this,sql,...args)
      }
      try{
        const res=await fetch('/api/an/post',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({event:true,title:'交換一本書',text:'交換一本書',vis:'public',community:club,
            startsAt:row.startsAt,durationMin:90,slot:row.ticket})})
        return {status:res.status,reads,events:clubEvents()}
      }finally{db.all=read}
    },{club,row:previous.row})
    assert.deepEqual(withdrawn,{status:409,reads:0,events:[]})
    console.log('✓ Unchecking revokes the ticket. Reusing it performed no calendar reads or writes.')
  }
  assert.equal(await list.count(),0)
  assert.equal(await at.inputValue(),'')
  await lookup()
  assert.match(await list.first().innerText(),/14:30/)
  assert.doesNotMatch(await list.first().innerText(),/全天事項/)
  await check.check()
  await lookup()
  await list.first().click()
  // No refresh: simulate a change between reading and the write transaction.
  await page.evaluate(H=>put('td_note_race',sim.now+2*H+1),H)
  await save.click()
  const error=f.locator('[data-err]').filter({hasText:'共同空檔已變更'})
  await error.waitFor()
  assert.equal(await name.inputValue(),'交換一本書')
  assert.equal(await at.inputValue(),'')
  assert.equal(await list.count(),0)
  assert.deepEqual(await page.evaluate(()=>clubEvents()),[])
  await snap('race',error)
  await lookup()
  await list.first().click()
  assert((await at.inputValue()).endsWith('T16:30'))
  const submit=async version=>{
    if(mode==='space'||mode==='durable')await page.evaluate(({version,mode})=>{
      const raw=YWVecMemApp.db.raw,write=raw.writeSnapshot
      window.commitStep='waiting'
      raw.writeSnapshot=async function(bytes,automatic,...rest){
        if(automatic||clubEvents()[0]?.ver!==version)return write.call(this,bytes,automatic,...rest)
        this.writeSnapshot=write
        window.commitStep='started'
        if(mode==='space')throw new DOMException('fixture','QuotaExceededError')
        await new Promise(ok=>{window.continueWrite=ok})
        const saved=await write.call(this,bytes,automatic,...rest)
        window.commitStep='complete'
        return saved
      }
    },{version,mode})
    await save.click()
    if(mode==='space'){
      const warning=f.locator('[data-err]').filter({hasText:'記憶體中'})
      await warning.waitFor()
      assert.equal(await page.evaluate(()=>window.commitStep),'started')
      assert.equal((await page.evaluate(()=>clubEvents())).length,1)
      assert((await at.inputValue()).includes('T'))
      assert(await save.isEnabled())
      if(version===1)assert.equal(await name.inputValue(),'交換一本書')
      await snap('retry-'+version,warning)
      await save.click()
    }
    if(mode==='durable'){
      await page.waitForFunction(()=>window.commitStep==='started')
      assert(await save.isDisabled())
      assert(await save.isVisible())
      if(version===1)assert.equal(await f.locator('[data-evid]').count(),0)
      await page.evaluate(()=>window.continueWrite())
    }
    // The database transaction precedes IndexedDB. Simulate leaving
    // as soon as the successful response closes the editor, without
    // relying on a delay, a later calendar read or a test-only flush.
    await save.waitFor({state:'hidden'})
    if(mode==='durable')assert.equal(await page.evaluate(()=>window.commitStep),'complete')
  }
  await submit(1)
  const card=f.locator('[data-evid]').first()
  await card.waitFor()
  const id=await card.getAttribute('data-evid')
  const posted=await page.evaluate(id=>api('an/event/'+id),id)
  assert.equal(posted.startsAt,now+2.5*H)
  assert.doesNotMatch(JSON.stringify(posted),/PRIVATE|td_note|slot_|personal|allDay|estimated|我有全天事項/)
  await snapEvent()
  async function snapEvent(label='posted'){
    if(!dir)return
    await f.locator('#antoast.on').waitFor({state:'hidden',timeout:6500})
    await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    await page.screenshot({path:join(dir,'clubday-'+width+'-'+label+'.png'),animations:'disabled',scale:'css'})
  }
  await card.locator('[data-ev="time"]').click()
  assert(!await check.isChecked(),'no persisted calendar permission')
  await check.check()
  await lookup()
  await list.first().click()
  const newTime=await at.evaluate(el=>+new Date(el.value))
  assert.notEqual(newTime,posted.startsAt)
  await submit(2)
  if(mode==='ordinary'){
    assert.equal(await page.evaluate(()=>sim.calls),0)
    await card.locator('.an-ev-v').waitFor()
    await snapEvent('updated')
    const event=await page.evaluate(async id=>{
      const posted=await api('an/event/'+id)
      const calendar=await api('life/calendar')
      await __yuwenLocal.flush()
      return [posted.startsAt,JSON.stringify(calendar).includes('交換一本書')]
    },id)
    assert.deepEqual(event,[newTime,true])
  }
  console.log('✓ two versions, no extra post or model call. Reload with',mode)
  const warnings=[]
  page.on('console',msg=>{if(!msg.text().startsWith('Failed to load resource') && ['error','warning'].includes(msg.type()))warnings.push(msg.text().slice(0,590))})
  await reopen()
  try{
    await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady||document.querySelector('#boot[data-startup-failed]'),null,{timeout:45000})
    assert.equal(await page.locator('#boot[data-startup-failed]').count(),0,'boot')
  }catch(e){
    console.error('reload:',warnings.slice(-5),await page.evaluate(id=>({
      local:!!window.__yuwenLocal,ready:window.WarmthOS?.homeReady,owner:window.ywLock?.writable?.(),
      frames:[...document.querySelectorAll('iframe')].map(f=>[f.src?.slice(-54),f.contentDocument?.readyState]),
      state:document.body.innerText.slice(-215),events:window.YWVecMemApp?.db?.all(
        'SELECT starts_at,ver FROM an_events WHERE community=?',id)
    }),club))
    throw e
  }
  assert.deepEqual(await page.evaluate(id=>YWVecMemApp.db.all(
    'SELECT id,starts_at,ver FROM an_events WHERE community=?',id),club),[{id,starts_at:newTime,ver:2}])
  console.log('✓',width,'px, conflict on submit, draft held, opt-out, checked post and reschedule after real reopen')
}
