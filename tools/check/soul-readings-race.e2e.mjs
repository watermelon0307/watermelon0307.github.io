// Delay completed *real* local reads in the profile iframe. All changes
// are submitted independently through the same host APIs an editor uses.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {withAngel} from './angel-fixture.mjs'
import {frame} from './soul-day-browser.mjs'
import {prepareReadings} from './soul-readings.mjs'

const app=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const marker='e.scheduler.start(5e3)'
assert.equal(app.split(marker).length,2)
const prepare=app.replace(marker,'(window.dayLab={ywSoulStep,ywPauseSet,ywCoreTick,fc,EmA,jn})')
const ui=readFileSync(new URL('../../os/lifefile.js',import.meta.url),'utf8')
const instrument='('+function(){
  const load=WOS.api
  window.hold='limit='
  window.WOS.api=async (path,...args)=>{
    const result=await load(path,...args)
    if(path.includes('/life?') && path.includes(window.hold)){
      window.hold='inactive'
      await new Promise(resolve=>window.release=resolve)
      window.release=null
    }
    return result
  }
}.toString()+')();\n'

await withAngel(async page=>{
  page.setDefaultTimeout(18000)
  const {actor,marker,at}=await prepareReadings(page)
  const f=await frame(page,'LifeFile',true)
  const soul=f.locator('#lf-soul')
  const change=async (op,fp=marker)=>page.evaluate(async({actor,op,fp})=>api('characters/'+actor+'/life/'+op,{fp}),{actor,op,fp})
  const current=()=>page.evaluate(async actor=>(await api('characters/'+actor+'/life?view=soul')).soul,actor)
  const filtered=soul.locator('[data-history-filter]')
  const list=soul.locator('.lf-readings dl')
  const back=async()=>{
    await f.evaluate(async()=>{
      window.release()
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    })
  }
  const blocked=async()=>{
    await filtered.waitFor({state:'attached'})
    assert.equal(await list.count(),0)
    assert.doesNotMatch(await soul.textContent(),/2 日平均|PRIVATE_|查看取樣紀錄/)
  }
  await f.waitForFunction(()=>!!window.release)
  const before=await current()
  await change('hide')
  await back()
  await blocked()
  await f.locator('[data-tab=exp]').click()
  assert.equal(await f.locator('[data-a=src][data-id="'+marker+'"]').count(),0)
  await change('unhide')
  await list.waitFor({state:'attached'})
  assert.deepEqual(await current(),before)
  console.log('✓ a delayed profile cannot restore an activity removed during first load')

  await f.evaluate(()=>{window.hold='view=soul'})
  await page.evaluate(actor=>YWVecMemApp.bus.publish({type:'refresh',scope:'soul:'+actor}),actor)
  await f.waitForFunction(()=>!!window.release)
  await change('hide')
  await blocked()
  await back()
  await blocked()
  assert.equal(await f.locator('[data-a=src][data-id="'+marker+'"]').count(),0)
  const second=await page.evaluate(({actor,at})=>YWVecMemApp.db.get(
    "SELECT id FROM footprints WHERE character_id=? AND kind='life' AND created_at<? ORDER BY created_at DESC LIMIT 1",actor,at).id,{actor,at})
  await change('hide',second)
  await change('unhide')
  await blocked()
  assert.equal((await current()).state.trend,undefined)
  await change('unhide',second)
  await list.waitFor({state:'attached'})
  assert.deepEqual(await current(),before)
  console.log('✓ late refresh, same-day removals, restoring one and restoring both')

  await change('hide')
  const shifted=await page.evaluate(async actor=>{
    const db=YWVecMemApp.db
    db.run("UPDATE characters SET data=json_set(data,'$.timezone','Pacific/Kiritimati') WHERE id=?",actor)
    const other=(await api('characters/'+actor+'/life?view=soul')).soul
    db.run("UPDATE characters SET data=json_set(data,'$.timezone','Bad/Clock') WHERE id=?",actor)
    const invalid=(await api('characters/'+actor+'/life?view=soul')).soul
    db.run("UPDATE characters SET data=json_set(data,'$.timezone','Asia/Taipei') WHERE id=?",actor)
    return {other,invalid}
  },actor)
  assert.deepEqual(shifted.other.days.map(x=>x.day),['2026-12-16'])
  assert.ok(shifted.other.history.every(x=>x.at!==at))
  assert.equal(shifted.other.state.trend,undefined)
  assert.deepEqual(shifted.invalid.curve,[])
  assert.deepEqual(shifted.invalid.history,[])
  assert.deepEqual(shifted.invalid.days,[])
  await change('unhide')
  await list.waitFor({state:'attached'})
  assert.deepEqual(await current(),before)
  await f.evaluate(()=>{window.hold='view=soul'})
  await page.evaluate(actor=>YWVecMemApp.bus.publish({type:'refresh',scope:'soul:'+actor}),actor)
  await f.waitForFunction(()=>!!window.release)
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'another_profile'}})))
  await f.waitForFunction(()=>document.body.innerText.includes('帳號已切換'))
  await back()
  assert.equal(await list.count(),0)
  assert.equal(await f.locator('[data-part=now]').count(),0)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ old and current day filters, invalid zone, account change during refresh')
},{width:390,height:844},async page=>{
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body:prepare}))
  await page.route('**/os/lifefile.js*',r=>r.fulfill({contentType:'text/javascript',body:instrument+ui}))
},{mobileTouch:true,timezoneId:'America/New_York'})
