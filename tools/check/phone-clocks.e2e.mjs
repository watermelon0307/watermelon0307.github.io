// Real app, synthetic schedule in a clean database, device timezone
// controlled at the browser boundary. No clock or calendar providers.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { withAngel } from './angel-fixture.mjs'

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const marker='e.scheduler.start(5e3)'
assert.equal(source.split(marker).length,2)
const body=source.replace(marker,'window.roleTimeTest={Cc,uNA,ywNowSched,zA}')
const mode=process.env.CLOCK_CASE||'across'
const viewport={width:Number(process.env.CLOCK_WIDTH||390),height:Number(process.env.CLOCK_HEIGHT||844)}
const dir=process.env.CLOCK_SHOTS
const dates={
  across:['America/Los_Angeles','Asia/Taipei','2027-02-01T01:00Z','2027-02-01'],
  lease:['Asia/Taipei','Asia/Taipei'],
  diary:['America/Los_Angeles','Asia/Taipei','2027-02-01T01:00Z','2027-02-01'],
  resume:['America/Los_Angeles','Asia/Taipei','2027-02-01T01:00Z','2027-02-01'],
  guard:['America/Los_Angeles','Asia/Taipei','2027-02-01T01:00Z','2027-02-01'],
  spring:['America/New_York','Asia/Taipei','2027-03-13T18:00Z','2027-03-14'],
  gap:['Asia/Taipei','America/New_York','2027-03-14T06:00Z','2027-03-14'],
  fold:['Asia/Taipei','America/New_York','2027-11-07T04:45Z','2027-11-07'],
  edge:['Etc/GMT+12','Pacific/Kiritimati','2027-02-28T10:00Z','2027-03-01'],
}
const [timezoneId,zone,now,day]=dates[mode]
const month=day?.slice(0,7)

await withAngel(async page=>{
  page.setDefaultTimeout(22000)
  if(mode==='lease'){
    await page.evaluate(async()=>{
      const app=YWVecMemApp,{db}=app
      sim.now=Date.now()
      app.now=()=>new Date()
      angelAdd('reader',{privacyLock:{phone:false,diary:true}})
      for(const i of [-1,0,1]){
        const date=new Date(sim.now+28800000+i*86400000).toISOString().slice(0,10)
        db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'diary','reader',?)",date,
          JSON.stringify({date,text:'PRIVATE_CONTENT',src:'ai'}))
      }
      sessionStorage.setItem('warmth.taphone.char','reader')
      WarmthOS.nav('TaPhone.html?c=reader')
    })
    const frame=page.frameLocator('iframe[src*="TaPhone.html"]').last()
    const enter=frame.locator('[data-a=app][data-id=calendar]').first()
    const marker=frame.locator('[data-a=cdiary]').first()
    const toggle=frame.locator('[data-a=czone]')
    await enter.waitFor()
    const until=await page.evaluate(()=>{
      const until=Date.now()+5200
      YWVecMemApp.db.setSetting('privacy:reader:diary',{askedAt:Date.now(),until})
      return until
    })
    await enter.click()
    await marker.waitFor()
    await toggle.click()
    await marker.waitFor()
    assert.equal(await toggle.getAttribute('aria-checked'),'true')
    assert.doesNotMatch(await frame.locator('#tpbody').innerText(),/PRIVATE_CONTENT/)
    const before=await page.evaluate(()=>api('characters/reader/phone/calendar?clock=role'))
    assert.equal(before.diary.until,until)
    assert.ok(before.items.some(x=>x.kind==='diary'))
    await marker.waitFor({state:'detached'})
    await enter.waitFor()
    assert.ok(await page.evaluate(()=>Date.now())>=until)
    await enter.click()
    await toggle.click()
    await frame.getByText('TA 沒有公開日記',{exact:true}).first().waitFor()
    assert.equal(await marker.count(),0)
    const after=await page.evaluate(()=>api('characters/reader/phone/calendar?clock=role'))
    assert.equal(after.diary.until,undefined)
    assert.equal(after.diary.shown,false)
    assert.ok(!after.items.some(x=>x.kind==='diary'))
    assert.equal(await page.evaluate(()=>sim.calls),0)
    console.log('✓ diary day markers removed on grant expiry without any user action')
    return
  }
  const result=await page.evaluate(async({zone,now,day,month,mode})=>{
    const {db}=YWVecMemApp
    sim.now=Date.parse(now)
    db.setSetting('social:roster',{off:[],npc:[]})
    db.setSetting('yw:lifeShare',{todos:false})
    // Taipei 02:30 is a valid slot even when the device skips 02:00.
    // Two awake roles have opposite commitments. The third is asleep and
    // must not reply just because the organiser is awake in New York.
    const spring=mode==='spring'
    const members=spring?['reader','guest','writer']:['reader','guest']
    const early={wake:'01:00',work:'03:30',lunch:'08:00',off:'12:00',sleep:'17:00'}
    for(const id of members){
      const routine=spring&&id!=='guest'?{routine:early}:{}
      angelAdd(id,{timezone:zone,...routine,...(mode==='guard'?{birthday:'2001-02-01'}:{}),likes:['閱讀'],privacyLock:{phone:false,diary:mode!=='diary'}})
      db.run('UPDATE characters SET name=? WHERE id=?',id==='reader'?'黎安':id==='writer'?'青樹':'以晴',id)
      await api('characters/'+id+'/state')
    }
    db.run("DELETE FROM daily WHERE kind='schedule' AND ref=?", 'reader')
    const times=['spring','gap'].includes(mode)?['01:15','02:30','03:30']:['08:15','09:15','12:30']
    const entries=times.map((time,i)=>({time,source:'weekly',activity:['早餐','看書','走到公園'][i],place:['廚房','書房','河堤'][i],inner:'PRIVATE_THOUGHT'}))
    if(spring){
      entries[2].activity='上班'
      entries[2].place='公司'
      const reverse=entries.map((item,i)=>({...item,activity:['早餐','上班','看書'][i]}))
      db.run("DELETE FROM daily WHERE kind='schedule' AND ref='writer'")
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule','writer',?)",day,JSON.stringify(reverse))
    }
    db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule','reader',?)",day,JSON.stringify(entries))
    if(mode==='edge')entries[0].time='00:15'
    if(mode==='edge')db.run("UPDATE daily SET data=? WHERE kind='schedule' AND ref='reader' AND date=?",JSON.stringify(entries),day)
    if(mode==='diary')db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'diary','reader',?)",day,
      JSON.stringify({date:day,text:'PRIVATE_DIARY',src:'ai'}))
    if(mode==='guard')db.run("INSERT INTO plans(id,character_id,title,repeat,time,date,active,created_at) VALUES('plan_day','reader','寫讀書心得','once','',?,1,?)",day,sim.now)
    let event
    if(!['gap','fold','edge'].includes(mode)){
      await api('an/tick',{syncOnly:true,sync:true})
      await api('an/cfg',{ai:false,freq:'normal',participate:true})
      const club=await api('an/community',{name:'讀書會',topic:'閱讀',members})
      event=(await api('an/post',{event:true,community:club.id,vis:'public',title:'海邊的小書店',text:'PRIVATE_POST',startsAt:sim.now+1800000,durationMin:60})).event
    }
    const reminders=mode==='fold'?[['第一班車',60],['第二班車',90]]:[['帶手作書',mode==='edge'?30:60]]
    for(const [i,[label,minutes]] of reminders.entries())
      db.run("INSERT INTO jobs(id,type,character_id,run_at,payload,created_at) VALUES(?,'reminder','reader',?,?,?)",
        'alarm_'+i,sim.now+minutes*60000,JSON.stringify({label}),sim.now)
    await api('todos',{title:'PRIVATE_TODO',due:sim.now+3600000})
    const entry='characters/reader/phone/calendar?month='
    window.readBoth=()=>api(entry+month+'&clock=role')
    await __yuwenLocal.flush()
    const changes=()=>db.get('SELECT total_changes() n').n, n=changes()
    const one=await api(entry+month), two=await readBoth()
    if(mode==='guard')for(const edge of ['1900-01','2999-12']){
      const result=await api(entry+edge+'&clock=role')
      if(result.month!==edge || result.clock!=='role')throw Error(edge)
    }
    const edge=mode==='edge'?await api('life/calendar?char=reader&from=2027-02-27&to=2027-02-27'):null
    const earlier=await api(entry+new Date(Date.parse(day+'T00:00Z')-3600000).toISOString().slice(0,7)+'&clock=role')
    const answers=spring?db.all("SELECT account,state FROM an_rsvp WHERE event=? AND gen='sys' ORDER BY account",event):null
    return {one,two,earlier,event,edge,answers,calls:sim.calls,delta:changes()-n,entries,
      original:JSON.parse(db.get("SELECT data FROM daily WHERE kind='schedule' AND ref='reader' AND date=?",day).data)}
  },{zone,now,day,month,mode})
  const {one,two,earlier,event,calls,delta}=result
  const reminders=two.items.filter(x=>x.kind==='remind')
  const social=two.items.filter(x=>x.kind==='social')
  const schedule=two.days[day]
  assert.equal(calls,0)
  assert.equal(delta,0)
  assert.deepEqual(result.original,result.entries)
  assert.equal(two.clock,'role')
  assert.equal(one.clock,undefined)
  assert.ok(one.items.every(it=>!it.clock))
  assert.equal(two.today,day)
  assert.doesNotMatch(JSON.stringify(two),/PRIVATE_|Asia\/|America\/|Pacific\//)
  assert.ok(social.every(row=>row.ref===null))
  if(event)assert(!JSON.stringify(two).includes(event))
  if(['across','guard','edge'].includes(mode)){
    assert.equal(earlier.items.filter(x=>x.kind==='remind').length,0)
    assert.equal(one.items.filter(x=>x.kind==='remind').length,0)
    assert.equal(reminders.length,1)
  }
  if(mode==='spring'){
    assert.deepEqual(result.answers,[{account:'reader',state:'yes'},{account:'writer',state:'no'}])
    assert.equal(one.items.find(x=>x.kind==='social')?.time,'02:30')
    assert.equal(social[0].time,'02:30')
    assert.deepEqual(social[0].clock,{date:'2027-03-13',time:'13:30',here:-300,there:480})
    assert.equal(schedule.rows[1].time,'02:30')
    assert.deepEqual(schedule.rows[1].clock,social[0].clock)
    const ready=await page.evaluate(async()=>{
      const app=YWVecMemApp, {Cc,uNA,ywNowSched,zA}=roleTimeTest
      const start=sim.now, count=()=>app.db.get('SELECT total_changes() n').n, before=count()
      const rows=[]
      try{
        for(const minute of [30,90]){
          sim.now=start+minute*60000
          const v=await api('characters/reader/schedule?peek=1')
          const widget=await api('widget/reader?view=activity')
          rows.push([v.date,v.clock,v.now,widget.activity?.activity,
            ywNowSched(app,zA(app.db,'reader'))?.activity,
            await Cc(app,'reader'),uNA(app,'reader')])
        }
      }finally{sim.now=start}
      return {rows,delta:count()-before,calls:sim.calls}
    })
    assert.deepEqual(ready,{delta:0,calls:0,rows:[
      [day,'02:30','02:30','看書','看書','看書（書房）','3/14 02:30'],
      [day,'03:30','03:30','上班','上班','上班（公司）','3/14 03:30']
    ]})
  }else if(mode==='gap'){
    assert.equal(schedule.clockGap,true)
    assert.deepEqual(schedule.rows.map(x=>x.time),['01:15','03:30'])
  }else if(mode==='fold'){
    assert.deepEqual(reminders.map(x=>[x.time,x.clock.time,x.clock.there]),[['01:45','13:45',-240],['01:15','14:15',-300]])
  }else if(mode==='edge'){
    assert.deepEqual(reminders[0].clock,{date:'2027-02-27',time:'22:30',here:-720,there:840})
    assert.equal(reminders[0].date,'2027-03-01')
    assert.equal(schedule.rows[0].clock.date,'2027-02-27')
    assert.equal(schedule.rows[0].clock.time,'22:15')
    const rows=result.edge.items.filter(x=>x.src==='schedule')
    assert.deepEqual(rows.map(x=>[x.date,x.time,x.title]),[['2027-02-27','22:15','早餐']])
  }else{
    assert.deepEqual(reminders[0].clock,{date:'2027-01-31',time:'18:00',here:-480,there:480})
    assert.equal(reminders[0].time,'10:00')
    assert.equal(social[0].time,'09:30')
    assert.equal(schedule.rows[0].clock.time,'16:15')
  }
  if(mode==='guard'){
    for(const type of ['bday','plan']){
      const dayRows=two.items.filter(x=>x.kind===type)
      assert.deepEqual(dayRows.map(row=>[row.date,row.time,row.clock]),[[day,'',undefined]])
      assert.ok(!earlier.items.some(x=>x.kind===type))
    }
  }
  console.log('✓',mode,'same source records, local read only, access filters, exact dates and offsets')
  await page.evaluate(()=>{sessionStorage.setItem('warmth.taphone.char','reader');WarmthOS.nav('TaPhone.html?c=reader')})
  const frame=page.frameLocator('iframe[src*="TaPhone.html"]').last()
  const enter=frame.locator('[data-a="app"][data-id=calendar]').first()
  const q=s=>frame.locator(s)
  const content=q('#tpbody'),toggle=q('[data-a=czone]')
  const show=async()=>{await toggle.waitFor();await q('.tp-cday.on').waitFor()}
  await enter.click()
  await show()
  const take=async label=>{
    await q('.tp-cweek,.tp-cmon').first().waitFor({timeout:2000}).catch(()=>{})
    const bad=await content.evaluate(el=>[el,...el.querySelectorAll('.tp-clocks,.tp-twin,.tp-cag li,.tp-cdh,.tp-csch li')]
      .filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.clientWidth,x.scrollWidth]))
    assert.deepEqual(bad,[],label)
    if(dir){
      await mkdir(dir,{recursive:true})
      await page.screenshot({path:join(dir,mode+'-'+viewport.width+'-'+label+'.png'),animations:'disabled',scale:'css'})
    }
  }
  await q('.tp-csch').first().waitFor()
  assert.equal(await toggle.getAttribute('aria-checked'),'false')
  assert.equal(await q('.tp-twin').count(),0)
  await take('first')
  await toggle.click()
  await q('.tp-twin').first().waitFor()
  assert.equal(await toggle.getAttribute('aria-checked'),'true')
  assert.equal(await q('.tp-cday.on').getAttribute('data-d'),day)
  const visible=await content.innerText()
  assert.doesNotMatch(visible,/PRIVATE_/)
  assert.match(visible,/你的裝置/)
  await take('both')
  if(mode==='diary'){
    assert.match(visible,/海邊的小書店/)
    await q('[data-a=cdiary]').first().click()
    const back=q('[data-a=up]').first()
    await back.waitFor()
    await page.evaluate(()=>api('an/cfg',{participate:false}))
    assert.ok(!(await page.evaluate(()=>readBoth())).items.some(x=>x.kind==='social'))
    await back.click()
    await q('.tp-twin').first().waitFor()
    assert.doesNotMatch(await content.innerText(),/海邊的小書店|PRIVATE_/)
    assert.equal(await toggle.getAttribute('aria-checked'),'true')
    assert.equal(await q('.tp-cday.on').getAttribute('data-d'),day)
    assert.equal(await page.evaluate(()=>sim.calls),0)
    console.log('✓ closing diary preserves selection but rechecks event sharing')
    return
  }
  if(mode==='resume'){
    await page.evaluate(()=>WarmthOS.home())
    await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'))
    await page.evaluate(async()=>{
      await api('an/cfg',{participate:false})
      WarmthOS.nav('TaPhone.html?c=reader')
    })
    await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready iframe[src*="TaPhone.html"]'))
    await q('.tp-twin').first().waitFor()
    assert.equal(await toggle.getAttribute('aria-checked'),'true')
    assert.doesNotMatch(await content.innerText(),/海邊的小書店|PRIVATE_/)
    await q('.tp-homebar').click()
    await enter.click()
    await q('.tp-csch').first().waitFor()
    assert.equal(await toggle.getAttribute('aria-checked'),'false')
    assert.equal(await q('.tp-twin').count(),0)
    const invalid=await page.evaluate(async()=>{
      const {db}=YWVecMemApp
      db.run("UPDATE characters SET data=json_set(data,'$.timezone','Invalid/Clock') WHERE id='guest'")
      const path='characters/guest/phone/calendar?month=2027-02'
      const normal=await api(path)
      try {return await api(path+'&clock=role')}
      catch(e){return [normal.today,String(e.message)]}
    })
    assert.equal(invalid[0],'2027-01-31')
    assert.match(invalid[1],/409.*時區/)
    console.log('✓ resume refreshes permissions, close resets comparison and unreadable timezones fail closed')
    return
  }
  if(mode==='gap')assert.match(visible,/無法換算/)
  if(mode==='fold'){
    assert.match(visible,/UTC−4/)
    assert.match(visible,/UTC−5/)
    assert.ok(visible.indexOf('第一班車')<visible.indexOf('第二班車'))
  }
  if(mode==='spring')assert.match(visible,/2027\/03\/13 13:30/)
  if(mode==='edge')assert.match(visible,/2027\/02\/27 22:30/)
  if(mode==='across'){
    assert.match(visible,/2027\/01\/31 18:00/)
    await q('.tp-csch').evaluate(el=>{
      const body=document.getElementById('tpbody')
      const target=el.closest('#tpbody').querySelector('.tp-cdh ~ h3.tp-sech')||el
      body.scrollTop+=target.getBoundingClientRect().top-body.getBoundingClientRect().top-100
    })
    await take('schedule')
    await q('[data-a=cview][data-v=month]').click()
    await q('.tp-twin').first().waitFor()
    await take('month')
    await q('[data-a=cmove][data-n="-1"]').click()
    await q('.tp-cday.on[data-d^="2027-01"]').waitFor()
    await q('[data-a=ctoday]').click()
    await q('.tp-twin').first().waitFor()
    assert.equal(await q('.tp-cday.on').getAttribute('data-d'),day)
  }
  await toggle.click()
  await q('.tp-csch').first().waitFor()
  assert.equal(await toggle.getAttribute('aria-checked'),'false')
  assert.equal(await q('.tp-twin').count(),0)
  if(mode==='guard'){
    const f=page.frames().find(f=>f.url().includes('/TaPhone.html'))
    const hold=async()=>{
      await f.evaluate(()=>{
        const orig=window.WOS.api
        delete window.finishCalendar
        window.WOS.api=async (path,...args)=>{
          const r=await orig(path,...args)
          if(path.includes('month=2027-02') && path.includes('clock=role') && !window.finishCalendar){
            window.WOS.api=orig
            await new Promise(resolve=>{window.finishCalendar=resolve})
          }
          return r
        }
      })
      await toggle.focus()
      await toggle.press('Space')
      await f.waitForFunction(()=>!!window.finishCalendar)
      assert.ok(await toggle.evaluate(el=>el===document.activeElement))
    }
    const release=()=>f.evaluate(async()=>{
      window.finishCalendar()
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    })
    await hold()
    await toggle.press('Space')
    await q('.tp-csch').first().waitFor()
    await release()
    assert.equal(await q('.tp-twin').count(),0)
    assert.equal(await toggle.getAttribute('aria-checked'),'false')
    await hold()
    await page.evaluate(()=>api('an/cfg',{participate:false}))
    await q('.tp-twin').first().waitFor()
    await release()
    assert.doesNotMatch(await content.innerText(),/海邊的小書店|PRIVATE_/)
    assert.match(await content.innerText(),/寫讀書心得/)
    assert.ok(!(await page.evaluate(()=>readBoth())).items.some(x=>x.kind==='social'))
    await take('revoked')
    await toggle.click()
    await q('.tp-csch').first().waitFor()
    await hold()
    const locked=await page.evaluate(async()=>{
      await api('characters/reader',{data:{privacyLock:{phone:true}}},'PUT')
      return readBoth()
    })
    assert.equal(locked.locked,true)
    assert.equal(locked.items,undefined)
    assert.equal(locked.clock,undefined)
    await toggle.waitFor({state:'detached'})
    await release()
    assert.equal(await q('.tp-twin').count(),0)
    assert.doesNotMatch(await content.innerText(),/寫讀書心得|帶手作書|海邊的小書店|PRIVATE_/)
    await take('locked')
    console.log('✓ birthday and day plan, keyboard, toggle race, live revocation and phone lock discard held data')
  }
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓',viewport.width,mode,'weekly and phone display, device dates, no mutation or model call')
},viewport,page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
{timezoneId,mobileTouch:viewport.width<=820})
