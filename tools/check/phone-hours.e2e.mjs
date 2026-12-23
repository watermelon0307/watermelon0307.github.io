// Real SQLite schedule, calendar, ANGEL membership and opt-in on an
// isolated device. A phone read must never create a schedule or a task.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {withAngel} from './angel-fixture.mjs'

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const marker='e.scheduler.start(5e3)'
assert.equal(src.split(marker).length,2)
const body=src.replace(marker,'void 0')
const mode=process.env.FREE_CASE||'api'
const width=Number(process.env.FREE_WIDTH||390)
const viewport={width,height:844}
const transition=mode==='fold'||mode==='spring'
const timezoneId=transition?'America/New_York':mode==='across'?'America/Los_Angeles':
  mode==='quarter'?'Asia/Kathmandu':'Asia/Taipei'

await withAngel(async page=>{
  page.setDefaultTimeout(25000)
  const setup=await page.evaluate(async mode=>{
    sim.now=Date.parse('2027-01-31T06:00:00Z')
    const app=YWVecMemApp,db=app.db,t=sim.now
    db.setSetting('social:roster',{off:[],npc:[]})
    db.setSetting('yw:lifeShare',{todos:false})
    for(const id of ['reader','guest']){
      const timezone=id==='reader'&&mode==='sleep'?'America/New_York':
        mode==='quiet'?'Asia/Tokyo':'Asia/Taipei'
      angelAdd(id,{timezone,privacyLock:{phone:false}})
      db.run("UPDATE characters SET name=? WHERE id=?",id==='reader'?'黎安':'以晴',id)
      db.run("UPDATE daily SET date='2027-01-31' WHERE kind='schedule' AND ref=?",id)
      await api('characters/'+id+'/state')
    }
    await api('an/tick',{syncOnly:true,sync:true})
    await api('an/cfg',{ai:false,freq:'normal',participate:true,
      ...(mode==='quiet'?{quiet:{on:true,from:'13:45',to:'14:15'}}:{})})
    const club=await api('an/community',{name:'讀書會',topic:'閱讀',members:['reader','guest']})
    await api('an/post',{event:true,community:club.id,vis:'public',title:'午後讀書會',
      text:'PRIVATE_CHAT',startsAt:t+(mode==='sleep'?12*36e5:18e5),durationMin:60})
    if(mode==='sleep'||mode==='quiet'){
      // Device 14:00. A New York reader is asleep at 01:00, even though the
      // event itself would be in their afternoon. Tokyo 15:00 must still
      // respect the device user's quiet window.
      return {decisions:db.all("SELECT actor FROM an_log WHERE act='event_decision' ORDER BY actor").map(x=>x.actor),
        responses:db.all("SELECT account FROM an_rsvp WHERE account IN ('reader','guest') AND gen='sys' ORDER BY account").map(x=>x.account),
        calls:sim.calls}
    }
    await api('todos',{title:'MY_PRIVATE_TODO',due:t+2*36e5})
    const january=await api('characters/reader/phone/calendar?month=2027-01')
    if(mode==='fold'||mode==='spring'){
      const day=mode==='fold'?'2027-11-07':'2027-03-14'
      sim.now=Date.parse(day+(mode==='fold'?'T04:45Z':'T06:00Z'))
      db.run("UPDATE daily SET date=? WHERE kind='schedule' AND ref='reader'",day)
    }
    const base='characters/reader/phone/'
    window.calendar=()=>api(base+'calendar?month=2027-01&hours=1')
    const month=await calendar()
    window.lookup=async(personal=false,{key=month.hoursKey,...options}={})=>{
      const r=await fetch('/api/'+base+'hours',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({minutes:60,personal,key,...options})})
      return {status:r.status,data:await r.json()}
    }
    sessionStorage.setItem('warmth.taphone.char','reader')
    return {key:typeof month.hoursKey,items:january.items.filter(i=>i.kind==='social').length}
  },mode)
  console.log('setup',setup)
  if(mode==='sleep'||mode==='quiet'){
    const expected=mode==='sleep'?['guest']:[]
    assert.deepEqual(setup,{decisions:expected,responses:expected,calls:0})
    return console.log('✓ Both role-local sleep and device quiet hours hold',mode)
  }
  assert.equal(setup.key,'string')
  assert.equal(setup.items,1)
  if(mode==='privacy'){
    const proof=await page.evaluate(async()=>{
      const db=YWVecMemApp.db
      const old=db.get("SELECT data FROM characters WHERE id='reader'").data
      const mutate=patch=>db.run("UPDATE characters SET data=? WHERE id='reader'",JSON.stringify({...JSON.parse(old),...patch}))
      const unrequested=await api('characters/reader/phone/calendar?month=2027-01')
      const out=[]
      try {
        for(const patch of [{rel:{hidden:true}},{rel:{mute:true}},{rel:{restrict:{group:false}}},
            {proactiveOff:true},{activeness:0},{proactiveDailyCap:0},{privacyLock:{phone:true}}]){
          mutate(patch)
          const r=await lookup(true)
          out.push([r.status,Object.keys(r.data),!!(await calendar()).hoursKey])
        }
        mutate({timezone:'America/New_York'})
        const moved=await lookup(true)
        return {out,hasToken:'hoursKey' in unrequested,moved:moved.status,calls:sim.calls}
      } finally {db.run("UPDATE characters SET data=? WHERE id='reader'",old)}
    })
    assert.deepEqual(proof,{out:Array.from({length:7},()=>[409,['error'],false]),hasToken:false,moved:409,calls:0})
    return console.log('✓ Hidden/muted, restricted, paused, no budget, locked and stale timezone blocked')
  }
  if(mode==='api'){
    const proof=await page.evaluate(async()=>{
      const db=YWVecMemApp.db
      await window.__yuwenLocal.flush()
      const count=()=>db.get('SELECT total_changes() n').n
      const before=count()
      const role=await lookup()
      const joint=await lookup(true)
      const malformed=await lookup('yes')
      const forged=await lookup(true,{key:'f'.repeat(64)})
      const unexpected=await lookup(true,{minutes:30,from:sim.now-30000})
      const tooLong=await lookup(false,{minutes:240})
      const delta=count()-before
      sim.now+=41*60000
      const ongoing=await lookup()
      await api('characters/reader',{data:{privacyLock:{phone:true}}},'PUT')
      const revoked=await lookup()
      const locked=await calendar()
      return {role,joint,delta,ongoing,malformed,forged,unexpected,tooLong,revoked,locked:locked.locked,
        leaked:'hoursKey' in locked,calls:sim.calls}
    })
    const times=r=>r.data.slots.map(s=>s.role[0].date+' '+s.role[0].time)
    for(const r of [proof.role,proof.joint,proof.ongoing]){
      assert.equal(r.status,200,JSON.stringify(r.data))
      assert(r.data.club)
      assert(r.data.slots.length>0&&r.data.slots.length<=47)
      assert(!/PRIVATE|午後讀書會|reader|guest|title|note|location|activity|key|reason|\bstart\b/i.test(JSON.stringify(r.data)))
      assert(!times(r).includes('2027-01-31 14:30'))
      assert(!times(r).includes('2027-01-31 15:00'))
    }
    assert(times(proof.role).includes('2027-01-31 15:30'))
    assert(times(proof.role).includes('2027-01-31 16:00'))
    assert(!times(proof.joint).includes('2027-01-31 15:30'))
    assert(!times(proof.joint).includes('2027-01-31 16:00'))
    assert(times(proof.joint).includes('2027-01-31 16:30'))
    for(const r of [proof.malformed,proof.tooLong,proof.unexpected])assert.equal(r.status,400)
    for(const r of [proof.revoked,proof.forged]){
      assert.equal(r.status,409)
      assert.deepEqual(Object.keys(r.data),['error'])
    }
    assert(proof.locked&&!proof.leaked)
    assert.equal(proof.delta,0)
    assert.equal(proof.calls,0)
    return console.log('✓ Real ongoing club event and optional private conflict check. No write, model or disclosure',
      times(proof.role).length,times(proof.joint).length)
  }
  const folder=process.env.FREE_SHOTS
  if(folder)await mkdir(folder,{recursive:true})
  await page.evaluate(()=>WarmthOS.nav('TaPhone.html?c=reader'))
  const frame=page.frameLocator('iframe[src*="TaPhone.html"]').last(),q=s=>frame.locator(s)
  const button=a=>q('[data-a="'+a+'"]').first()
  const enter=q('[data-a=app][data-id=calendar]').first()
  const result=q('.tp-hours-result')
  const times=result.locator('li')
  const click=b=>width<=820?b.tap():b.click()
  const shot=async(tag,local)=>{
    if(local){
      const delta=await local.evaluate(el=>el.getBoundingClientRect().top-el.ownerDocument.querySelector('.tp-ah').getBoundingClientRect().bottom)
      assert(delta>=-1,tag+' section hidden by sticky header: '+delta)
    }
    await q('#tpbody').evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    const dims=await q('#tpbody').evaluate(el=>[el.clientWidth,el.scrollWidth])
    assert(dims[1]<=dims[0]+1,tag+' overflow '+dims)
    if(folder)await page.screenshot({path:join(folder,tag+'.png'),animations:'disabled',scale:'css'})
  }
  await enter.waitFor()
  const f=page.frames().find(fr=>fr.url().includes('/TaPhone.html'))
  await f.evaluate(()=>{
    window.reads=[]
    const api=window.WOS.api
    window.WOS.api=async(path,...args)=>{
      if(!path.endsWith('/phone/hours'))return api(path,...args)
      const result=await api(path,...args)
      window.reads.push(args[0].body.personal)
      if(window.hold){
        window.hold=false
        await new Promise(done=>{window.releaseHours=done})
      }
      return result
    }
  })
  await click(enter)
  await button('chours').waitFor()
  await shot('entry')
  await click(button('chours'))
  await button('chcheck').waitFor()
  assert.equal(await button('chpersonal').getAttribute('aria-checked'),'false')
  assert.equal(await f.evaluate(()=>window.reads.length),0)
  await shot('options',button('chours'))
  if(mode==='expire'){
    await click(button('chpersonal'))
    await page.evaluate(()=>{sim.now+=18e5-7000})
    await click(button('chcheck'));await result.waitFor()
    assert.match(await result.innerText(),/我的行事曆/)
    await result.waitFor({state:'detached'})
    await q('.tp-hours [role=alert]').waitFor()
    assert.match(await q('.tp-hours [role=alert]').innerText(),/到期/)
    assert.equal(await f.evaluate(()=>window.reads.length),2)
    await click(button('chours'));await click(button('chours'))
    assert.equal(await button('chpersonal').getAttribute('aria-checked'),'false')
    return console.log('✓ Expired suggestions clear at the half-hour boundary without another read')
  }
  if(mode==='late'||mode==='switch'){
    await f.evaluate(()=>{window.hold=true})
    await click(button('chcheck'))
    await f.waitForFunction(()=>!!window.releaseHours)
    assert.equal(await result.count(),0)
    if(mode==='late'){
      // Change the stored permissions while the calling frame has a
      // completed result held in memory. Do not notify the frontend.
      await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET data=json_set(data,'$.privacyLock.phone',json('true')) WHERE id='reader'"))
    }else await click(button('czone'))
    await f.evaluate(()=>window.releaseHours())
    if(mode==='late'){
      await q('.tp-hours [role=alert]').waitFor()
      assert.match(await q('.tp-hours [role=alert]').innerText(),/變更/)
      await shot('expired',button('chours'))
    }else{
      await button('chours').waitFor()
      assert.equal(await button('chours').getAttribute('aria-expanded'),'false')
    }
    await page.waitForTimeout(250)
    assert.equal(await result.count(),0)
    return console.log('✓ Late hours kept out of the phone',mode,width)
  }
  if(mode==='quarter'){
    await page.evaluate(()=>{sim.now=Date.parse('2027-01-31T07:35:00Z')})
    await click(button('chcheck'));await result.waitFor()
    assert.match(await times.first().innerText(),/TA 1\/31 15:45 – 16:45 UTC\+08:00/)
    assert.match(await times.first().innerText(),/你 1\/31 13:30 – 14:30 UTC\+05:45/)
    assert.equal(await page.evaluate(()=>sim.calls),0)
    return console.log('✓ Quarter-hour offset uses device :00 and :30, preserving the role clock')
  }
  if(transition||mode==='across'){
    await click(button('chcheck'))
    await result.waitFor()
    const visible=await result.innerText()
    await shot('times',result)
    if(mode==='fold'){
      assert.match(visible,/01:00 UTC−04:00 – 01:00 UTC−05:00/)
      assert.match(visible,/01:00 – 02:00 UTC−05:00/)
    }else if(mode==='spring'){
      assert.match(visible,/01:30 UTC−05:00 – 03:30 UTC−04:00/)
    }else{
      assert.match(visible,/TA 1\/31 15:30 – 16:30 UTC\+08:00/)
      assert.match(visible,/你 1\/30 23:30 – 1\/31 00:30 UTC−08:00/)
    }
    assert.equal(await page.evaluate(()=>sim.calls),0)
    return console.log('✓ Real-time duration on two clocks',mode,width)
  }
  assert.equal(mode,'panel')
  await click(button('chcheck'))
  await result.waitFor()
  assert.deepEqual(await f.evaluate(()=>window.reads),[false,false])
  assert.match(await times.first().innerText(),/15:30/)
  assert.match(await result.innerText(),/未查你的個人行程/)
  assert.doesNotMatch(await result.innerText(),/PRIVATE|reader|guest|title|note|activity/i)
  await shot('role',result)
  await click(button('chpersonal'))
  assert.equal(await result.count(),0)
  assert.equal(await f.evaluate(()=>window.reads.length),2)
  assert.equal(await button('chpersonal').getAttribute('aria-checked'),'true')
  await shot('optin',button('chours'))
  await click(button('chcheck'))
  await result.waitFor()
  assert.deepEqual(await f.evaluate(()=>window.reads),[false,false,true,true])
  assert.match(await times.first().innerText(),/16:30/)
  assert.match(await result.innerText(),/我的行事曆/)
  assert.doesNotMatch(await result.innerText(),/PRIVATE|reader|guest|title|note|activity/i)
  await shot('shared',result)
  const first=await times.first().innerText()
  await click(button('chnext'))
  assert.notEqual(await times.first().innerText(),first)
  await click(button('chprev'))
  assert.equal(await times.first().innerText(),first)
  while(await button('chnext').isEnabled())await click(button('chnext'))
  assert.match(await result.innerText(),/2\/1/)
  assert.match(await result.innerText(),/依平常作息推估/)
  await shot('next',result)
  await click(q('[data-a=chlength][data-n="30"]'))
  assert.equal(await result.count(),0)
  assert.equal(await button('chpersonal').getAttribute('aria-checked'),'true')
  await click(button('chcheck'));await result.waitFor()
  assert.match(await times.first().innerText(),/15:30/)
  await click(button('chours'))
  await click(button('chours'))
  assert.equal(await button('chpersonal').getAttribute('aria-checked'),'false')
  await click(button('chcheck'))
  await result.waitFor()
  await page.evaluate(()=>api('characters/reader',{data:{privacyLock:{phone:true}}},'PUT'))
  await result.waitFor({state:'detached'})
  assert.equal(await q('.tp-hours').count(),0)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Personal comparison is opt-in, pagination and duration work, revocation clears the view',width)
},viewport,page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
{timezoneId,mobileTouch:width<=820})
