import {prepareDay,frame,panel,button,fit} from './soul-day-browser.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {withAngel} from './angel-fixture.mjs'

const needle='e.scheduler.start(5e3)'
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
assert.equal(source.split(needle).length,2)
const body=source.replace(needle,'(window.dayLab={ywSoulStep,ywPauseSet,fc,EmA})')
const width=Number(process.env.PAIR_WIDTH)||390,height=Number(process.env.PAIR_HEIGHT)||844
const touch=width<=430,which=process.env.PAIR_CASE||'normal'
const click=b=>touch?b.tap():b.click()
const directory=process.env.PAIR_SHOTS
if(directory)await mkdir(directory,{recursive:true})
const days=['2026-12-16','2026-12-17','2026-12-18']

await withAngel(async page=>{
  page.setDefaultTimeout(21000)
  const seed=await prepareDay(page)
  const actor=seed.entry.actor
  if(which!=='two'){
    await page.evaluate(actor=>{
      const e=YWVecMemApp,{db}=e,{ywSoulStep:step,fc,EmA}=dayLab
      const agenda=[['00:00','休息'],['07:30','起床'],['08:00','早餐'],['09:00','散步'],['10:30','看書'],
        ['12:00','午餐'],['13:00','創作'],['15:00','整理房間'],['16:00','工作'],['18:00','晚餐'],['19:00','休息']]
        .map(([time,activity])=>({time,activity,place:'PRIVATE'}))
      db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",'2026-12-18',actor,JSON.stringify(agenda))
      for(const valence of [.79,.68,.81,.76]){
        const mood=EmA(sim.now,{},e.data.tuning.emotion)
        mood.valence=valence
        fc(e,actor,mood)
        sim.now+=5.5*36e5
        step(e,actor,sim.now)
      }
    },actor)
  }
  if(which==='api')return apiScenario(page,seed)
  const snapshot=()=>page.evaluate(actor=>YWVecMemApp.db.get('SELECT data FROM inner_state WHERE character_id=?',actor).data,actor)
  const before=await snapshot()
  await page.evaluate(id=>sessionStorage.setItem('warmth.life.char',id),actor)
  const f=await frame(page,'LifeFile',true)
  const sheet=panel(f),open=f.locator('[data-a=soul-pair]'),week=f.locator('[data-part=week]'),table=sheet.locator('table')
  const shot=async name=>{
    if(directory)await page.screenshot({path:join(directory,name+'.png'),scale:'css',animations:'disabled'})
  }
  const ready=async()=>{
    await table.waitFor()
    await fit(f)
    assert.doesNotMatch(await sheet.innerText(),/PRIVATE|role_|soul\.|[a-f0-9]{32,}|undefined/)
    const problem=await sheet.evaluate(dialog=>Array.from(dialog.querySelectorAll('label,td,th,select,table,.sd-day,button')).filter(n=>{
      if(!n.getClientRects().length)return false
      return n.scrollWidth>n.clientWidth+1 || n.tagName==='SELECT'&&n.getBoundingClientRect().height<43.9
    }).map(n=>[n.tagName,n.innerText.slice(0,28),n.scrollWidth,n.clientWidth]))
    assert.deepEqual(problem,[])
  }
  await click(f.locator('[data-part=now] > summary'))
  await week.locator('summary').scrollIntoViewIfNeeded()
  await shot('start')
  await click(week.locator('summary'))
  await open.waitFor()
  await open.evaluate(el=>el.scrollIntoView({block:'center'}))
  await shot('week')
  if(which==='race')return raceScenario(page,f,open,seed)
  if(which==='locale'){
    const seen=new Set()
    for(const lang of ['zh-Hans','en','ko','ja','zh-Hant']){
      await f.evaluate(lang=>WarmthI18n.setLang(lang),lang)
      await click(open)
      await ready()
      seen.add(await sheet.locator('h2').innerText())
      await click(button(f,'close'))
      await sheet.waitFor({state:'detached'})
    }
    assert.equal(seen.size,5)
  }else{
    assert.ok(['two','normal'].includes(which))
    await click(open)
    await ready()
    const columns=async()=>sheet.locator('.sd-day strong').allInnerTexts()
    const changes=()=>table.locator('tbody tr').evaluateAll(rows=>rows.map(row=>
      [row.dataset.item,...Array.from(row.querySelectorAll('td'),cell=>Number(cell.innerText.replace('−','-')))]))
    const first=await columns(),rows=await changes()
    assert.equal(rows.length,new Set(rows.map(row=>row[0])).size)
    assert.ok(rows.length>1)
    for(const [i,[,a,b,d]] of rows.entries()){
      assert.equal(d,b-a)
      if(i>0)assert(Math.abs(rows[i-1][3])>=Math.abs(d))
    }
    const side=async (key,date)=>sheet.locator('[data-section="'+key+'"]').evaluate((el,v)=>el.value===v,date)
    const select=async (key,date)=>{
      await button(f,key).selectOption(date)
      await ready()
      assert(await side(key,date))
    }
    await shot('days')
    const diff=button(f,'changes')
    if(which==='two'){
      assert.equal(await sheet.locator('select').count(),0)
      assert.deepEqual(first,['150 分鐘','1170 分鐘'])
    }else{
      assert(await side('base',days[1])&&await side('other',days[2]))
      assert.equal(await button(f,'base').locator('option:disabled').getAttribute('value'),days[2])
    }
    await click(diff)
    assert.equal(await table.locator('tbody tr:visible').count(),rows.filter(x=>x[3]).length)
    await sheet.locator('.sd-body').evaluate(el=>el.scrollTop=el.scrollHeight)
    await shot('filter')
    await click(button(f,'swap'))
    await ready()
    assert.equal(await diff.isChecked(),true)
    assert.deepEqual(await columns(),[...first].reverse())
    await shot('swap')
    await click(diff)
    assert.deepEqual(await changes(),rows.map(([k,a,b])=>[k,b,a,a-b]))
    if(which==='normal'){
      await select('other',days[0])
      assert(await side('base',days[2]))
      await shot('earlier')
      await select('base',days[1])
      assert(await side('other',days[0]))
    }
    assert.equal(await f.evaluate(()=>WOS.handleBack()),true)
    await sheet.waitFor({state:'detached'})
    assert(await open.isVisible())
    const single=week.locator('[data-a=soul-review][data-day="'+days[1]+'"]')
    await click(single)
    await sheet.locator('.sd-intro').waitFor()
    await shot('single')
    assert.match(await sheet.locator('.sd-intro').innerText(),/1170|1440/)
    await click(button(f,'close'))
    await sheet.waitFor({state:'detached'})
    console.log('columns',first,'changes',rows)
  }
  assert.equal(await snapshot(),before)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ LifeFile day comparison',which,width,height,'no inner state writes or model calls')
},{width,height},page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
{mobileTouch:touch,timezoneId:process.env.PAIR_ZONE||'America/New_York'})

async function apiScenario(page,{entry,born}){
  const checked=await page.evaluate(async ({entry,born,days})=>{
    const e=YWVecMemApp,{db}=e,actor=entry.actor
    const source={actor,born,day:days[1],compare:days[2]}
    const outcomes=[]
    const req=async(body,expected=200)=>{
      const r=await fetch('/api/core/soul-day',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
      const data=await r.json()
      if(r.status!==expected)throw Error(JSON.stringify([outcomes.length,r.status,expected,Object.keys(data)]))
      if(expected===200&&!/no-store/.test(r.headers.get('cache-control')))throw Error('cache')
      if(expected!==200&&Object.keys(data).join()!=='error')throw Error('error details')
      if(/PRIVATE|role_|through|energy|reason|blocks|place|schedule|memory|experience|born|actor/.test(JSON.stringify(data)))throw Error('non-summary data returned')
      outcomes.push(r.status)
      return data
    }
    const initial=await req(source)
    const checked=await req({...source,stamp:initial.stamp})
    await req({...source,day:source.compare,compare:source.day,stamp:initial.stamp},409)
    await req({...source,day:days[0],stamp:initial.stamp},409)
    await req({...source,day:source.compare},400)
    await req({...source,compare:days[0].slice(0,-1)},400)
    await req({...source,compare:[]},400)
    await req({...source,compare:'2026-12-15'},404)
    await req({...source,born:born+1},404)
    await req({...source,third:days[0]},400)
    await req({event:entry.id,revision:entry.revision,compare:days[0]},400)
    await req({...source,actor:'role_rose'},404)
    await req({...source,stamp:'not valid'},400)
    const old=db.get('SELECT data FROM characters WHERE id=?',actor).data
    db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({...JSON.parse(old),emotion:{showMood:false}}),actor)
    await req({...source,stamp:initial.stamp},409)
    const masked=await req(source)
    db.run('UPDATE characters SET data=? WHERE id=?',old,actor)
    const hide=async(fp,at)=>{
      db.run("INSERT INTO footprints(id,character_id,kind,title,detail,created_at) VALUES(?,?,'life',?,?,?)",fp,actor,'PRIVATE_EXPERIENCE','PRIVATE_DETAIL',at)
      await api('characters/'+actor+'/life/hide',{fp})
    }
    await hide('old',born+18e5)
    await req({...source,stamp:initial.stamp},409)
    const reduced=await req(source)
    await req({...source,compare:days[0]},404)
    await hide('new',sim.now-18e5)
    await req(source,404)
    await req({...source,day:source.compare,compare:source.day},404)
    await api('characters/'+actor+'/life/unhide',{fp:'new'})
    const restored=await req(source)
    await api('characters/'+actor+'/block',{on:true,keepHistory:true})
    await req(source,404)
    await api('characters/'+actor+'/block',{on:false,mode:'restore'})
    dayLab.ywPauseSet(e,true)
    await req(source,404)
    dayLab.ywPauseSet(e,false)
    db.run('UPDATE characters SET created_at=? WHERE id=?',sim.now,actor)
    await req(source,404)
    db.run('UPDATE characters SET created_at=? WHERE id=?',born,actor)
    sim.now+=8*864e5
    await req(source,404)
    return {n:outcomes.length,initial,checked,masked,reduced,restored,calls:sim.calls}
  },{entry,born,days})
  const {initial,masked,reduced,restored}=checked
  assert.deepEqual(checked.checked,{current:true})
  assert.deepEqual(initial.dates,days)
  assert.deepEqual(Object.keys(initial).sort(),['base','changes','dates','label','other','stamp'])
  assert.deepEqual(reduced.dates,days.slice(1))
  assert.deepEqual(restored.changes,initial.changes)
  assert.equal(initial.base.minutes,1440)
  assert.equal(initial.other.minutes,1050)
  assert.ok(initial.base.samples>0)
  assert.doesNotMatch(JSON.stringify(masked),/average|samples/)
  assert.equal(checked.calls,0)
  console.log('✓ Pair scope, consent, hidden dates, stale identity and clock expiry',checked.n)
}

async function raceScenario(page,f,open,{entry}){
  const sheet=panel(f),close=button(f,'close'),table=sheet.locator('table')
  const hold=async trigger=>{
    await f.evaluate(()=>{
      const call=WOS.api
      WOS.api=async function(path,opts){
        const data=await call.call(this,path,opts)
        if(path==='/api/core/soul-day'&&opts?.body?.compare&&!opts.body.stamp){
          WOS.api=call
          await new Promise(r=>{top.release=r})
        }
        return data
      }
    })
    await click(trigger)
    await page.waitForFunction(()=>!!window.release)
    assert.equal(await table.count(),0)
    assert.equal(await sheet.locator('.sd-body').getAttribute('aria-busy'),'true')
  }
  const release=()=>page.evaluate(()=>{window.release();window.release=null})
  await hold(open)
  await click(close)
  await release()
  await sheet.waitFor({state:'detached'})
  await click(open)
  await table.waitFor()
  await hold(button(f,'swap'))
  const rename=label=>page.evaluate(({actor,label})=>YWVecMemApp.db.run('UPDATE characters SET name=? WHERE id=?',label,actor),{actor:entry.actor,label})
  await rename('改過名字')
  await release()
  await sheet.locator('[role=alert]').waitFor()
  assert.equal(await sheet.locator('select,table,.sd-day').count(),0)
  await click(close)
  await rename('小澄')
  await click(open)
  await table.waitFor()
  const hide=async fp=>page.evaluate(async ({actor,fp})=>{
    const {db}=YWVecMemApp
    const at=sim.now-(fp==='one'?18e5:24*36e5)
    db.run("INSERT INTO footprints(id,character_id,kind,title,detail,created_at) VALUES(?,?,'life',?,?,?)",fp,actor,'PRIVATE','PRIVATE',at)
    await api('characters/'+actor+'/life/hide',{fp})
  },{actor:entry.actor,fp})
  // A history edit closes private details and redraws the profile.
  // Reopen them only once the new set of visible days is present.
  const reopen=async expected=>{
    await f.waitForFunction(n=>document.querySelectorAll('[data-a=soul-review]').length===n,expected)
    for(const part of ['now','week']){
      const item=f.locator('[data-part='+part+']')
      if(!await item.evaluate(el=>el.open))await click(item.locator(':scope > summary'))
    }
  }
  await hide('one')
  await sheet.waitFor({state:'detached'})
  await reopen(2)
  assert.equal(await f.locator('[data-a=soul-review][data-day="2026-12-18"]').count(),0)
  await click(open)
  await table.waitFor()
  assert.equal(await sheet.locator('select').count(),0)
  assert.doesNotMatch(await sheet.innerText(),/12-18/)
  await hide('two')
  await sheet.waitFor({state:'detached'})
  await reopen(1)
  await open.waitFor({state:'detached'})
  await f.locator('[data-part=week]').getByText(/至少要有兩天/).waitFor()
  await page.evaluate(id=>api('characters/'+id+'/life/unhide',{fp:'one'}),entry.actor)
  await reopen(2)
  await open.waitFor()
  await hold(open)
  await frame(page,'Universe',true)
  await release()
  await sheet.waitFor({state:'detached'})
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Dismissed in-flight read, delayed swap, sensitive changes, filtered days and covered window')
}
