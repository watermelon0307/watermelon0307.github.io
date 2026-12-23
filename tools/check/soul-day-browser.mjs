import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'

export async function prepareDay(page){
  return page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,{ywSoulStep:step,fc,EmA}=dayLab
    const scope=await api('core/events')
    if(!scope.policy.allowed.life)await api('core/permissions',{source:'life',on:true,revision:scope.policy.revision},'PUT')
    const born=sim.now=Date.UTC(2026,11,16,13,30)
    for(const [id,timezone] of [['role_glass','Asia/Taipei'],['role_rose','America/Los_Angeles']]){
      angelAdd(id,{timezone})
      db.run('UPDATE characters SET name=? WHERE id=?','小澄',id)
      for(const d of ['2026-12-16','2026-12-17']){
        const agenda=[['00:00','休息'],['07:30','起床'],['08:00','吃早餐'],['09:00','工作'],['12:00','午餐'],
          ['13:00','讀書 PRIVATE_NOTE'],['14:30','工作'],['15:30','散步'],['17:00','整理房間'],['18:00','晚餐'],
          ['19:30','聽音樂'],['20:30','看書'],['22:30','休息']].map(([time,activity])=>({time,activity,place:'PRIVATE_PLACE'}))
        db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",d,id,JSON.stringify(agenda))
      }
    }
    for(let i=0;i<3;i++){
      for(const id of ['role_glass','role_rose']){
        const mood=EmA(sim.now,{},e.data.tuning.emotion)
        mood.valence=[.75,.68,.81][i]
        fc(e,id,mood)
      }
      sim.now+=i===0?4*36e5:9*36e5
      for(const id of ['role_glass','role_rose'])step(e,id,sim.now)
    }
    const log=await api('core/events?source=life')
    const entry=log.items.find(r=>r.actor==='role_glass'&&r.day==='2026-12-17')
    if(!entry)throw Error('missing step')
    return {entry,now:sim.now,born}
  })
}
export async function frame(page,name,navigate=false){
  if(navigate)await page.evaluate(name=>WarmthOS.nav(name+'.html'),name)
  const s='.wos-win.top.ready iframe[src*="'+name+'.html"]'
  await page.waitForFunction(s=>document.querySelector(s)&&!document.querySelector('.wos-moving,.wos-slash'),s)
  return (await page.locator(s).last().elementHandle()).contentFrame()
}
export const panel=f=>f.locator('dialog.soul-review')
export const button=(f,cmd)=>panel(f).locator('[data-section="'+cmd+'"]')
export const review=(f,r)=>f.locator('article[data-id="'+r.id+'"] [data-cmd=dayReview]')
export async function fit(f){
  const bad=await panel(f).evaluate(el=>{
    const items=[el,...el.querySelectorAll(':is(.sd-body,.sd-intro,.sd-periods,button,li,header)')]
    return items.map(x=>{
      const r=x.getBoundingClientRect()
      if(r.left< -1||r.right>innerWidth+1||x.scrollWidth>x.clientWidth+1||
         x.tagName==='BUTTON'&&(r.height<43.9||r.width<43.9)||x===el&&(r.top< -1||r.bottom>innerHeight+1)){
        return [x.className,x.tagName,r.left,r.right,r.top,r.bottom,x.scrollWidth,x.clientWidth]
      }
    }).filter(Boolean)
  })
  assert.deepEqual(bad,[])
}
export async function walkthrough(page,seed,{touch=false,dir,offline=false}={}){
  if(dir)await mkdir(dir,{recursive:true})
  const shot=async name=>{if(dir)await page.screenshot({path:join(dir,name+'.png'),scale:'css',animations:'disabled'})}
  const click=b=>touch?b.tap():b.click()
  const inside=await frame(page,'Universe',true),day=seed.entry.day
  const item=review(inside,seed.entry)
  const begin=await page.evaluate(()=>YWVecMemApp.db.get("SELECT data FROM inner_state WHERE character_id='role_glass'").data)
  try{
    await item.waitFor()
    await inside.locator('#sources').selectOption('life')
    await item.waitFor()
    await item.scrollIntoViewIfNeeded()
    assert.match(await inside.locator('article[data-id="'+seed.entry.id+'"]').innerText(),/2026-12-17/)
    await shot('entry')
    await click(item)
    await panel(inside).locator('.sd-intro').waitFor()
    await fit(inside)
    const metrics=await panel(inside).locator('.sd-intro').innerText()
    assert.match(metrics,/2026-12-17/)
    assert.match(metrics,/1170/)
    await shot('totals')
    await click(button(inside,'timeline'))
    const periods=await panel(inside).locator('.sd-periods').innerText()
    assert.match(periods,/00:00/)
    assert.doesNotMatch(metrics+periods,/PRIVATE|role_|[a-f0-9]{32,}/)
    await fit(inside)
    await shot('timeline')
    await click(button(inside,'summary'))
    await click(button(inside,'close'))
    await panel(inside).waitFor({state:'detached'})
    const older=(await page.evaluate(async()=>(await api('core/events?source=life')).items))
      .find(r=>r.day!==day&&r.actor===seed.entry.actor)
    await click(review(inside,older))
    await panel(inside).locator('.sd-intro').waitFor()
    assert.match(await panel(inside).locator('.sd-intro').innerText(),/150/)
    await shot('other')
    await click(button(inside,'close'))
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.life.char')),null)
    await page.evaluate(id=>sessionStorage.setItem('warmth.life.char',id),seed.entry.actor)
    const profile=await frame(page,'LifeFile',true)
    await click(profile.locator('[data-part=now] > summary'))
    await click(profile.locator('[data-part=week] > summary'))
    const own=profile.locator('[data-a=soul-review][data-day="'+day+'"]')
    await own.waitFor()
    await own.scrollIntoViewIfNeeded()
    await shot('profile')
    await click(own)
    await panel(profile).locator('.sd-intro').waitFor()
    await fit(profile)
    assert.equal(await panel(profile).locator('.sd-intro').innerText(),metrics)
    await click(button(profile,'timeline'))
    assert.equal(await panel(profile).locator('.sd-periods').innerText(),periods)
    await panel(profile).locator('.sd-body').evaluate(el=>el.scrollTop=el.scrollHeight)
    await shot('end')
    assert.equal(await profile.evaluate(()=>WOS.handleBack()),true)
    await panel(profile).waitFor({state:'detached'})
    assert.equal(await profile.locator('[data-part=week]').evaluate(el=>el.open),true)
    const after=await page.evaluate(()=>({
      state:YWVecMemApp.db.get("SELECT data FROM inner_state WHERE character_id='role_glass'").data,
      calls:sim.calls,online:navigator.onLine
    }))
    assert.equal(after.state,begin)
    assert.equal(after.calls,0)
    if(offline)assert.equal(after.online,false)
    console.log('✓ Same day, two calendars, activity summary and timed periods from receipts and profiles',page.viewportSize().width)
  }catch(e){
    await shot('error')
    console.log(await page.evaluate(()=>document.querySelector('.wos-win.top iframe')?.contentDocument?.body?.innerText?.slice(-264)))
    throw e
  }
}

// This path runs on the actual offline bundle. The scheduler must make
// the events itself, and the second boot must reproduce the same data.
export async function verifyOffline(page,reboot,profile=true){
  const {prepareAngel}=await import('./angel-fixture.mjs')
  await prepareAngel(page)
  const actor='001_day_offline'
  const rewind=process.env.OFFLINE_DAY_CLOCK==='1'
  const info=await page.evaluate(async ({actor,rewind})=>{
    if(navigator.onLine)throw Error('online')
    // The rewind variant syncs from a clock 80 minutes ahead. Both
    // variants pick a real timezone so the last two hours span midnight.
    const now=Date.now()+(rewind?80:-6)*60e3
    let hours=(25-new Date(now).getUTCHours())%24
    if(hours>12)hours-=24
    const timezone=hours?'Etc/GMT'+(hours<0?'+':'-')+Math.abs(hours):'UTC'
    sim.now=now-2*36e5
    const p=(await api('core/events')).policy
    if(!p.allowed.life)await api('core/permissions',{source:'life',on:true,revision:p.revision},'PUT')
    angelAdd(actor,{timezone})
    YWVecMemApp.db.run('UPDATE characters SET name=? WHERE id=?','千澄',actor)
    sim.now=now
    const local=new Date(now+hours*36e5),minute=local.getUTCMinutes()
    return {now,day:local.toISOString().slice(0,10),prior:new Date(local-864e5).toISOString().slice(0,10),
      minutes:minute>=30?90:60,start:'00:'+String(minute%30).padStart(2,'0')}
  },{actor,rewind})
  const rows=async()=>page.evaluate(async actor=>(await api('core/events?source=life')).items.filter(x=>x.actor===actor),actor)
  try{
    await page.waitForFunction(actor=>YWVecMemApp.db.get("SELECT count(*) AS n FROM core_events WHERE topic='life.day' AND actor=?",actor).n===2,actor,{timeout:48000,polling:400})
  }catch(e){
    console.log('Offline scheduler',await rows(),await page.evaluate(actor=>{
      const {db}=YWVecMemApp
      const state=JSON.parse(db.get('SELECT data FROM inner_state WHERE character_id=?',actor)?.data||'{}')
      return {calls:sim.calls,now:sim.now,step:state.life?.steppedAt,day:state.life?.day,hidden:document.hidden}
    },actor))
    throw e
  }
  // Keep the read stable even across a normal queue drain.
  for(const {id,revision,status} of await rows())if(status==='pending'){
    await page.evaluate(({id,revision})=>api('core/events/'+id,{command:'defer',revision}),{id,revision})
  }
  const before=await rows(),entry=before.find(x=>x.day===info.day)
  if(before.length!==2)console.log('Offline receipts missing',await page.evaluate(actor=>{
    const e=YWVecMemApp
    return {db:e.db.all('SELECT id,topic,created_at,status FROM core_events WHERE actor=?',actor),clock:e.now().getTime(),calls:sim.calls}
  },actor))
  assert.deepEqual(before.map(x=>x.day).sort(),[info.prior,info.day])
  const log=await frame(page,'Universe',true)
  const inspect=async(f,b)=>{
    await b.click()
    const sheet=panel(f)
    await sheet.locator('.sd-intro').waitFor()
    await button(f,'timeline').click()
    const text=await sheet.locator('.sd-periods').innerText()
    assert(text.includes(info.start))
    assert((await sheet.locator('.sd-intro strong').innerText()).includes(String(info.minutes)))
    assert.doesNotMatch(text,/PRIVATE/)
    await button(f,'close').click()
    await sheet.waitFor({state:'detached'})
    return text
  }
  const actual=await inspect(log,review(log,entry))
  const savedLife=async()=>page.evaluate(actor=>JSON.parse(YWVecMemApp.db.get('SELECT data FROM inner_state WHERE character_id=?',actor).data).life,actor)
  const saved=await savedLife()
  await page.evaluate(()=>__yuwenLocal.flush())
  assert.equal(await page.evaluate(()=>sim.calls),0)
  await reboot()
  await prepareAngel(page)
  if(rewind){
    const hold=await page.evaluate(async ({actor,now})=>{
      sim.now=now-75*60e3
      await api('characters/'+actor+'/inner')
      return (await api('characters/'+actor+'/life?view=soul')).soul
    },{actor,now:info.now})
    assert.deepEqual(await savedLife(),saved)
    assert.equal(hold.status,'clock')
    assert.equal(hold.until,info.now)
    assert.deepEqual(hold.history,[])
    console.log('✓ Device clock behind the save. Original weeks, day offsets and steps retained offline')
  }
  await page.evaluate(({now,actor})=>{
    sim.now=now
    if(navigator.onLine)throw Error('online after reboot')
    if(actor)sessionStorage.setItem('warmth.life.char',actor)
  },{now:info.now,actor:profile?actor:null})
  const again=await rows()
  assert.deepEqual(again.map(x=>[x.id,x.day]),before.map(x=>[x.id,x.day]))
  if(profile){
    const file=await frame(page,'LifeFile',true)
    await file.locator('[data-part=now] > summary').click()
    await file.locator('[data-part=week] > summary').click()
    assert.equal(await inspect(file,file.locator('[data-a=soul-review][data-day="'+info.day+'"]')),actual)
    if(process.env.OFFLINE_DAY_PAIR==='1'){
      await file.locator('[data-a=soul-pair]').click()
      const sheet=panel(file)
      const columns=sheet.locator('.sd-day strong')
      await sheet.locator('.sd-compare').waitFor()
      const values=[120-info.minutes,info.minutes].map(n=>n+' 分鐘')
      assert.deepEqual(await columns.allInnerTexts(),values)
      await button(file,'swap').click()
      await sheet.locator('.sd-compare').waitFor()
      assert.deepEqual(await columns.allInnerTexts(),values.reverse())
      assert.equal(await page.evaluate(()=>navigator.onLine),false)
      await button(file,'close').click()
      await sheet.waitFor({state:'detached'})
      assert.deepEqual(await savedLife(),saved)
      console.log('✓ Offline recovery of both day totals, reversed dates and unchanged saved activity')
    }
    if(process.env.OFFLINE_READINGS==='1'){
      const {readingsOffline}=await import('./soul-readings.mjs')
      await readingsOffline(page,file,actor,reboot,info.now)
    }
  }else{
    const log=await frame(page,'Universe',true)
    assert.equal(await inspect(log,review(log,entry)),actual)
  }
  assert.equal(await page.evaluate(()=>sim.calls),0)
  return {days:before.length,profile,minutes:info.minutes}
}
