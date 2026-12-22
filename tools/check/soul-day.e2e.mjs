import {prepareDay,frame,panel,button,review,fit,walkthrough} from './soul-day-browser.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {withAngel} from './angel-fixture.mjs'
const needle='e.scheduler.start(5e3)'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
assert.equal(source.split(needle).length,2)
const body=source.replace(needle,'(window.dayLab={ywSoulStep,ywPauseSet,ywCoreTick,fc,EmA,jn})')
const width=Number(process.env.DAY_WIDTH)||390,height=Number(process.env.DAY_HEIGHT)||844
const touch=width<=430,which=process.env.DAY_CASE||'api'
await withAngel(async page=>{
  page.setDefaultTimeout(16400)
  if(which==='api')await apiScenario(page)
  else if(which==='normal')await walkthrough(page,await prepareDay(page),{touch,dir:process.env.DAY_SHOTS})
  else if(which==='clock')await clockScenario(page)
  else if(which==='locale')await localeScenario(page)
  else if(which==='race')await raceScenario(page)
  else if(which==='access')await accessScenario(page)
  else if(which==='dst')await dstScenario(page)
  else if(which==='legacy')await legacyScenario(page)
  else assert.fail('unknown DAY_CASE')
},{width,height},page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
{mobileTouch:touch,timezoneId:process.env.DAY_ZONE||'America/New_York'})

async function apiScenario(page){
  const got=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,half=18e5
    const {ywSoulStep:tick,ywPauseSet:pause,fc,EmA}=dayLab
    const read=async actor=>(await api('characters/'+actor+'/life?view=soul')).soul
    const list=()=>api('core/events?source=life')
    const enable=async on=>api('core/permissions',{source:'life',on,revision:(await list()).policy.revision},'PUT')
    const test=[]
    const req=async (args,status=200,mark='read')=>{
      const res=await fetch('/api/core/soul-day',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(args)})
      const data=await res.json()
      if(status!==res.status)throw Error(mark+' '+res.status+' expected '+status+' '+Object.keys(data))
      if(status===200&&!/no-store/.test(res.headers.get('cache-control')))throw Error('cache')
      if(status!==200&&Object.keys(data).join(',')!=='error')throw Error('body on error')
      test.push(mark)
      return data
    }
    sim.now=Date.UTC(2026,11,16,15,30)
    await enable(true)
    const born=sim.now
    const add=(id,zone,extra={})=>{
      angelAdd(id,{timezone:zone,...extra})
      db.run('UPDATE characters SET name=? WHERE id=?','風音',id)
      const mood=EmA(sim.now,{},e.data.tuning.emotion)
      mood.valence=.72
      fc(e,id,mood)
    }
    add('east','Asia/Taipei')
    add('west','America/Los_Angeles')
    add('quiet','Asia/Taipei',{emotion:{showMood:false}})
    add('blocked','Asia/Taipei',{proactiveOff:true})
    sim.now+=half*4
    for(const actor of ['east','west','quiet','blocked'])tick(e,actor,sim.now)
    const before=await list()
    if(before.items.length!==5)throw Error('events '+JSON.stringify(before.items.map(i=>[i.actor,i.day])))
    const east=before.items.filter(v=>v.actor==='east')
    const yesterday=east.find(v=>v.day==='2026-12-16')
    const today=east.find(v=>v.day==='2026-12-17')
    const receipt=({id,revision})=>({event:id,revision})
    const character=(actor,day)=>({actor,born,day})
    const t=receipt(today),d=character('east',today.day)
    const snap=()=>db.get('SELECT data FROM inner_state WHERE character_id=?','east').data
    const initial=snap()
    const a=await req(receipt(yesterday)),b=await req(t),c=await req(d)
    const dark=await req(character('quiet',today.day))
    const west=await req(character('west',yesterday.day))
    const s=await read('east')
    const unchanged=snap()===initial
    const check=await req({...d,stamp:c.stamp})
    await req({...d,stamp:b.stamp},409,'wrong source')
    await req({...t,stamp:c.stamp},409,'wrong day context')
    await req({...t,actor:'east'},400,'actor injection')
    await req({...t,revision:t.revision+1},409,'wrong version')
    await req({...d,born:born-1},404,'wrong actor generation')
    await req(character('west',today.day),404,'no record')
    await req(character('blocked',today.day),404,'off')
    await req(character('east','2026-11-39'),404,'invalid day')
    tick(e,'east',sim.now)
    sim.now+=half;tick(e,'east',sim.now)
    const repeated=await list()
    await req({...t,stamp:b.stamp},409,'new steps')
    const old=db.get('SELECT data,created_at FROM characters WHERE id=?','east')
    const update=fields=>db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({...JSON.parse(old.data),...fields}),'east')
    const agreed=await req(t)
    update({emotion:{showMood:false}})
    await req({...t,stamp:agreed.stamp},409,'mood consent changed')
    const after=await req(t)
    await api('characters/east/block',{on:true,keepHistory:true})
    await req(d,404,'blocked')
    await req(t,404,'blocked event')
    await api('characters/east/block',{on:false,mode:'restore'})
    update({})
    db.run('UPDATE characters SET created_at=? WHERE id=?',sim.now,'east')
    await req(t,404,'changed identity')
    const recycled=(await list()).items.some(x=>x.actor==='east')
    db.run('UPDATE characters SET created_at=? WHERE id=?',old.created_at,'east')
    pause(e,true)
    await req(t,404,'paused')
    pause(e,false)
    await api('core/events/'+yesterday.id,{command:'cancel',revision:yesterday.revision})
    await req({event:yesterday.id,revision:yesterday.revision+1},404,'cancelled')
    await enable(false)
    await req(t,404,'policy off')
    const independent=await req(d)
    sim.now+=8*864e5
    await req(d,404,'expired')
    return {test:test.length,a,b,c,dark,west,after,recycled,unchanged,check,independent,
      s:s.born,born,events:before.items.length,replay:repeated.items.length,calls:sim.calls}
  })
  assert.deepEqual([got.s,got.events,got.replay,got.calls,got.unchanged,got.recycled],[got.born,5,5,0,true,false])
  assert.deepEqual([got.a.minutes,got.b.minutes,got.c.minutes,got.west.minutes],[30,90,90,120])
  assert.equal(got.a.blocks[0].clock,'23:30')
  assert.equal(got.b.blocks[0].clock,'00:00')
  assert.equal(got.west.blocks[0].clock,'07:30')
  assert.equal(got.a.average,72)
  assert.deepEqual(got.check,{current:true})
  assert.deepEqual(got.b.blocks,got.c.blocks)
  assert.doesNotMatch(JSON.stringify([got.after,got.dark]),/average|samples|mood|PRIVATE/)
  assert.doesNotMatch(JSON.stringify([got.a,got.b,got.c,got.independent]),/east|west|PRIVATE|timezone|lifeLog|born|instructionText|thought|eventId/)
  console.log('✓ One real catch-up across two calendars, day totals, no writes, revocation and version checks',got.test)
}

function click(item){return touch?item.tap():item.click()}
async function localeScenario(page){
  const {entry}=await prepareDay(page)
  const literal='澄<em>星</em>'+'ABC321'.repeat(10)
  await page.evaluate(({id,literal})=>YWVecMemApp.db.run('UPDATE characters SET name=? WHERE id=?',literal,id),{id:entry.actor,literal})
  const log=await frame(page,'Universe',true),start=review(log,entry),sheet=panel(log)
  await start.waitFor()
  const headings=new Set()
  for(const lang of ['zh-Hans','en','ko','ja','zh-Hant']){
    await log.evaluate(lang=>WarmthI18n.setLang(lang),lang)
    const msg=await log.evaluate(()=>['review','heading','summary','timeline','localDay','shortTrail','done','why.schedule'].map(k=>WarmthI18n.t('soul.'+k)))
    assert(msg.every(k=>k&&!k.startsWith('soul.')))
    await log.waitForFunction(s=>[...document.querySelectorAll('[data-cmd=dayReview]')].some(el=>el.textContent===s),msg[0])
    await click(start)
    await sheet.locator('.sd-intro').waitFor()
    assert.equal(await sheet.locator('h2').innerText(),msg[1])
    headings.add(msg[1])
    assert.equal(await sheet.locator('em').count(),0)
    assert.equal(await sheet.locator('.sd-intro p').first().textContent(),literal.slice(0,48))
    assert.equal(await button(log,'summary').innerText(),msg[2])
    await fit(log)
    await click(button(log,'timeline'))
    await sheet.locator('.sd-periods').waitFor()
    await fit(log)
    const text=await sheet.innerText()
    assert.doesNotMatch(text,/PRIVATE|soul\.|undefined|NaN/)
    for(const k of msg.slice(3))assert(text.includes(k),lang+' '+k)
    await click(button(log,'close'))
    await sheet.waitFor({state:'detached'})
  }
  assert(headings.size>=4)
  console.log('✓ Five languages, literal role names, labels, long timeline and close controls',page.viewportSize().width)
}

async function raceScenario(page){
  const {entry}=await prepareDay(page)
  const log=await frame(page,'Universe',true),start=review(log,entry),sheet=panel(log)
  const detail=sheet.locator('.sd-intro'),close=button(log,'close')
  await start.waitFor()
  const hold=async()=>{
    await log.evaluate(()=>{
      const call=WOS.api
      WOS.api=async function(path,opts){
        const data=await call.call(this,path,opts)
        if(path==='/api/core/soul-day'&&!opts?.body?.stamp){
          WOS.api=call
          await new Promise(r=>{top.release=r})
        }
        return data
      }
    })
    await click(start)
    await page.waitForFunction(()=>!!window.release)
    assert.equal(await detail.count(),0)
    assert.equal(await sheet.locator('.sd-body').getAttribute('aria-busy'),'true')
  }
  const release=()=>page.evaluate(()=>{window.release();window.release=null})
  await hold()
  await click(close)
  await sheet.waitFor({state:'detached'})
  await release()
  await hold()
  const rename=label=>page.evaluate(({label,id})=>YWVecMemApp.db.run('UPDATE characters SET name=? WHERE id=?',label,id),{id:entry.actor,label})
  await rename('另一位澄')
  await release()
  await sheet.locator('[role=alert]').waitFor()
  assert.equal(await detail.count(),0)
  await click(close)
  await rename('小澄')
  await click(start)
  await detail.waitFor()
  await rename('更新名字')
  await detail.waitFor({state:'detached',timeout:14700})
  await sheet.locator('[role=alert]').waitFor()
  await click(close)
  await hold()
  await page.evaluate(async()=>api('core/permissions',{source:'life',on:false,revision:(await api('core/events')).policy.revision},'PUT'))
  await sheet.waitFor({state:'detached'})
  await release()
  await start.waitFor({state:'detached'})
  assert.equal(await log.locator('dialog.soul-review .sd-intro').count(),0)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Close while loading, delayed stale identity, silent changes while open, and retracted consent')
}

async function accessScenario(page){
  const {entry,born}=await prepareDay(page)
  const log=await frame(page,'Universe',true),start=review(log,entry),sheet=panel(log)
  await click(start)
  await sheet.locator('.sd-intro').waitFor()
  const state=await page.evaluate(async({entry,born})=>{
    const {db}=YWVecMemApp,actor=entry.actor
    const hidden=JSON.parse(db.get('SELECT data FROM inner_state WHERE character_id=?',actor).data).life.trail.at(-1)
    db.run("INSERT INTO footprints(id,character_id,kind,title,detail,created_at) VALUES(?,?,'life',?,?,?)",'private',actor,'PRIVATE_EXPERIENCE','PRIVATE_DETAIL',hidden.at)
    const check=async body=>{
      const res=await fetch('/api/core/soul-day',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      const data=await res.json()
      if(JSON.stringify(data).includes('PRIVATE'))throw Error('prose escaped')
      return res.status
    }
    const day=day=>({actor,born,day})
    const receipt={event:entry.id,revision:entry.revision}
    const direct=day(entry.day)
    const initial=await check(receipt)
    await api('characters/'+actor+'/life/hide',{fp:'private'})
    return [initial,await check(receipt),await check(direct),await check(day('2026-12-16'))]
  },{entry,born})
  assert.deepEqual(state,[200,404,404,200])
  await sheet.waitFor({state:'detached'})
  await start.waitFor({state:'detached'})
  assert.deepEqual(await page.evaluate(async actor=>(await api('characters/'+actor+'/life?view=soul')).soul.days.map(d=>d.day),entry.actor),['2026-12-16'])
  await page.evaluate(id=>api('characters/'+id+'/life/unhide',{fp:'private'}),entry.actor)
  await click(start)
  await sheet.locator('.sd-intro').waitFor()
  await frame(page,'LifeFile',true)
  await sheet.waitFor({state:'detached'})
  const again=await frame(page,'Universe',true)
  await click(review(again,entry))
  await panel(again).locator('.sd-intro').waitFor()
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
  await page.waitForFunction(()=>![...document.querySelectorAll('iframe')].some(w=>w.contentDocument?.querySelector('dialog.soul-review')))
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Hidden experience, restore, covered OS window and sign-out, no model calls')
}

async function dstScenario(page){
  const result=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e
    const p=(await api('core/events')).policy
    if(!p.allowed.life)await api('core/permissions',{source:'life',on:true,revision:p.revision},'PUT')
    async function make(id,born,tz){
      sim.now=born
      angelAdd(id,{timezone:tz})
      sim.now+=4*36e5
      dayLab.ywSoulStep(e,id,sim.now)
      const raw=JSON.parse(db.get('SELECT data FROM inner_state WHERE character_id=?',id).data).life
      const entry=(await api('core/events?source=life')).items.find(x=>x.actor===id)
      const day=await api('core/soul-day',{event:entry.id,revision:entry.revision})
      return {entry,offsets:raw.trail.map(r=>r.offset),minutes:day.minutes,blocks:day.blocks}
    }
    const forward=await make('spring',Date.UTC(2026,2,8,5),'America/New_York')
    const gap=await make('separate',Date.UTC(2026,2,8,0),'UTC')
    const backward=await make('fall',Date.UTC(2026,10,1,4),'America/New_York')
    const visible=(await api('core/events?source=life')).items.some(x=>x.actor==='spring'&&x.day)
    return {forward,gap,backward,visible,calls:sim.calls}
  })
  assert.deepEqual([result.visible,result.calls],[false,0])
  for(const [key,before,after] of [['forward',-300,-240],['gap',0,0],['backward',-240,-300]]){
    const data=result[key]
    assert.deepEqual(data.offsets,[before,before,before,before,after,after,after,after])
    assert.equal(data.minutes,240)
    assert.equal(data.blocks.reduce((n,b)=>n+b.minutes,0),240)
  }
  assert(!result.forward.blocks.some(b=>b.clock.startsWith('02:')))
  assert(result.backward.blocks.some(b=>b.offset===-300&&b.clock==='01:00'))
  const log=await frame(page,'Universe',true),sheet=panel(log)
  await click(review(log,result.backward.entry))
  await click(button(log,'timeline'))
  await fit(log)
  assert.match(await sheet.innerText(),/UTC−04:00/)
  assert.match(await sheet.innerText(),/UTC−05:00/)
  await click(button(log,'close'))
  assert.equal(await review(log,result.forward.entry).count(),0)
  console.log('✓ Spring gap, repeated autumn hour with two offsets, and a UTC role on another device')
}

async function legacyScenario(page){
  const {entry}=await prepareDay(page)
  const initial=await page.evaluate(async entry=>{
    const {db}=YWVecMemApp
    const id=entry.actor
    const data=JSON.parse(db.get('SELECT data FROM inner_state WHERE character_id=?',id).data)
    for(const r of data.life.trail){delete r.span;delete r.offset}
    db.run('UPDATE inner_state SET data=? WHERE character_id=?',JSON.stringify(data),id)
    const before=await api('core/soul-day',{event:entry.id,revision:entry.revision})
    return {blocks:before.blocks,minutes:before.minutes}
  },entry)
  assert.deepEqual(initial,{blocks:[],minutes:1170})
  const log=await frame(page,'Universe',true),sheet=panel(log)
  await click(review(log,entry))
  await sheet.locator('.sd-intro').waitFor()
  await fit(log)
  assert.equal(await button(log,'timeline').count(),0)
  assert.equal(await sheet.locator('.sd-help').textContent(),await log.evaluate(()=>WarmthI18n.t('soul.totalsOnly')))
  await click(button(log,'close'))
  const info=await page.evaluate(async entry=>{
    const e=YWVecMemApp
    sim.now+=36e5
    dayLab.ywSoulStep(e,entry.actor,sim.now)
    const newer=await api('core/soul-day',{event:entry.id,revision:entry.revision})
    sim.now+=8*864e5
    const events=await api('core/events?source=life')
    return [newer.minutes,newer.blocks.reduce((n,b)=>n+b.minutes,0),events.items.filter(x=>x.day).length,sim.calls]
  },entry)
  assert.deepEqual(info,[1230,60,0,0])
  console.log('✓ Old saves retain totals and never acquire guessed times. Only new steps add detail')
}

async function clockScenario(page){
  const {entry,now}=await prepareDay(page)
  const actor=entry.actor
  const guarded=await page.evaluate(async ({actor,now,entry})=>{
    const e=YWVecMemApp,{db}=e,read=()=>db.get('SELECT data,updated_at FROM inner_state WHERE character_id=?',actor)
    const raw=read()
    sim.now=now-45*60e3
    let attempted=false
    const called=dayLab.jn(e,actor,()=>{attempted=true})
    const inner=await api('characters/'+actor+'/inner')
    const soul=(await api('characters/'+actor+'/life?view=soul')).soul
    const result=await fetch('/api/core/soul-day',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event:entry.id,revision:entry.revision})})
    const untouched=JSON.stringify(raw)===JSON.stringify(read())
    sessionStorage.setItem('warmth.life.char',actor)
    return {attempted,held:called===null,active:inner.enabled,soul,untouched,status:result.status}
  },{actor,now,entry})
  assert.equal(guarded.untouched,true)
  assert.equal(guarded.held,true)
  assert.equal(guarded.attempted,false)
  assert.equal(guarded.active,false)
  assert.equal(guarded.status,404)
  assert.equal(guarded.soul.status,'clock')
  assert.equal(guarded.soul.until,now)
  assert.deepEqual(guarded.soul.history,[])
  const file=await frame(page,'LifeFile',true)
  const notice=file.locator('#lf-soul [data-soul-clock]')
  await notice.waitFor()
  assert.match(await notice.innerText(),/裝置時間/)
  assert.doesNotMatch(await notice.innerText(),/undefined|PRIVATE|NaN/)
  assert.equal(await file.locator('#lf-soul details').count(),0)
  await page.evaluate(({actor,now})=>{
    sim.now=now
    YWVecMemApp.bus.publish({type:'refresh',scope:'soul:'+actor})
  },{actor,now})
  await notice.waitFor({state:'detached'})
  await click(file.locator('[data-part=now] > summary'))
  await click(file.locator('[data-part=week] > summary'))
  await click(file.locator('[data-a=soul-review][data-day="'+entry.day+'"]'))
  assert.match(await panel(file).locator('.sd-intro').innerText(),/1170/)
  await click(button(file,'close'))
  const result=await page.evaluate(async ({actor,now,entry})=>{
    const e=YWVecMemApp,invoke=()=>dayLab.ywSoulStep(e,actor,sim.now)
    const first=invoke()
    sim.now=now+18e5
    const next=invoke(),replay=invoke()
    const rows=(await api('core/events?source=life')).items.filter(x=>x.actor===actor)
    const {minutes}=await api('core/soul-day',{event:entry.id,revision:entry.revision})
    return [first,next,replay,minutes,rows.length,sim.calls]
  },{actor,now,entry})
  assert.deepEqual(result,[false,true,false,1200,2,0])
  console.log('✓ Clock moved back. Hold an inner update, keep previous bytes and resume once at the next half hour')
}
