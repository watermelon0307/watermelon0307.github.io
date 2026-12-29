// Reuse the actual life decisions, private local database and UI.
// An isolated profile owns two characters with the same display name.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {frame,prepareDay} from './soul-day-browser.mjs'

export async function prepareReadings(page){
  const {entry}=await prepareDay(page)
  return page.evaluate(async({actor})=>{
    const app=YWVecMemApp,{db}=app
    // One footprint can cover multiple half-hour steps. Use the engine's
    // actual footprint time, not the timestamp of its final step.
    const row=db.get("SELECT id,created_at FROM footprints WHERE character_id=? AND kind='life' ORDER BY created_at DESC,id LIMIT 1",actor)
    if(!row)throw Error('missing engine-generated activity')
    const {id:marker,created_at:at}=row
    sessionStorage.setItem('warmth.life.char',actor)
    await __yuwenLocal.flush()
    return {actor,marker,at}
  },entry)
}

export async function inspectReadings(page,seed,{dir,touch=false,offline=false}={}){
  const {actor,marker,at}=seed
  const read=id=>page.evaluate(async id=>(await api('characters/'+id+'/life?view=soul')).soul,id)
  const original=await read(actor),peer=await read('role_rose')
  const past=()=>page.evaluate(id=>YWVecMemApp.db.get('SELECT data FROM inner_state WHERE character_id=?',id).data,actor)
  const stored=await past()
  assert.ok(original.history.some(r=>r.at===at))
  assert.equal(original.state.trend.days,2)
  assert.ok(original.curve.length>=2 && original.curve.some(s=>s.role))
  assert.equal(original.curve.at(-1).role,undefined)
  if(dir)await mkdir(dir,{recursive:true})
  const f=await frame(page,'LifeFile',true),loc=s=>f.locator(s)
  const show=async (key,open=true)=>{
    const box=loc('[data-part='+key+']')
    await box.waitFor({state:'attached'})
    if((await box.evaluate(el=>el.open))!==open)await click(box.locator(':scope > summary'))
    assert.equal(await box.evaluate(el=>el.open),open,key)
  }
  const click=b=>touch?b.tap():b.click()
  const shot=async label=>{
    const bad=await f.evaluate(()=>[...document.querySelectorAll('#lf-soul,.lf-readings, .lf-readings dl, .lf-readings dl div, .lf-readings dt, [data-hide-day], [data-history-filter]')]
      .filter(x=>x.clientWidth && x.scrollWidth>x.clientWidth+2).map(x=>[x.tagName,x.className,x.clientWidth,x.scrollWidth]))
    assert.deepEqual(bad,[],label)
    if(dir){
      await f.waitForFunction(()=>{
        const toast=document.querySelector('.wos-toast')
        return !toast||!toast.textContent||(!toast.classList.contains('on')&&(!toast.getClientRects().length||+getComputedStyle(toast).opacity===0))
      })
      await page.screenshot({path:join(dir,label+'.png'),animations:'disabled',scale:'css'})
    }
  }
  const align=async(el,offset=12)=>el.evaluate((el,offset)=>{
    const sc=el.closest('#lf-scroll')||el.closest('#lf-sheet-b')
    sc.scrollTop+=el.getBoundingClientRect().top-sc.getBoundingClientRect().top-offset
  },offset)
  const soul=loc('#lf-soul')
  await show('now')
  await align(soul)
  await shot('life')
  await show('readings')
  const list=loc('.lf-readings dl')
  await align(loc('.lf-spark'))
  await shot('samples')
  assert.equal(await list.locator('dd').count(),original.curve.length)
  assert.deepEqual(await list.locator('dd').allTextContents(),original.curve.map(s=>s.mood+'%').reverse())
  assert.equal(await list.locator('small').count(),original.curve.filter(s=>s.role).length)
  assert.equal(await list.locator('small').first().evaluate(el=>el.innerText.includes('UTC+8')),true)
  assert.doesNotMatch(await soul.innerText(),/PRIVATE_|example|role_glass/)
  if(!offline){
    await list.focus()
    await list.evaluate(el=>{el.scrollTop=75})
    // Unchanged refreshes keep the very same list. Change one input to
    // the social metric and restore it to exercise both real replacements.
    const saved=await page.evaluate(id=>YWVecMemApp.db.get('SELECT data FROM characters WHERE id=?',id).data,actor)
    const other=JSON.parse(saved)
    other.dims={...other.dims,soc:other.dims?.soc>=50 ? 0 : 100}
    for (const data of [JSON.stringify(other),saved]){
      const old=await list.elementHandle()
      await page.evaluate(({id,data})=>{
        YWVecMemApp.db.run('UPDATE characters SET data=? WHERE id=?',data,id)
        YWVecMemApp.bus.publish({type:'refresh',scope:'soul:'+id})
      },{id:actor,data})
      await f.waitForFunction(el=>!el.isConnected,old)
      assert.ok(await list.evaluate(el=>document.activeElement===el&&el.scrollTop>65))
    }
  }
  await show('readings',false)
  await show('week')
  assert.match(await soul.innerText(),/2 日平均/)
  await align(loc('[data-part=week]'))
  await shot('days')
  await show('now',false)
  await click(loc('[data-tab=exp]'))
  await click(loc('[data-a=src][data-id="'+marker+'"]'))
  await click(loc('[data-a=src-wrong]'))
  const msg=loc('[data-hide-day]')
  await msg.waitFor()
  await align(msg,115)
  await shot('confirm')
  await click(loc('[data-a=src-hide]'))
  await loc('[data-a=src-unhide]').waitFor()
  await click(loc('#lf-sheet-x'))
  await loc('[data-history-filter]').waitFor({state:'attached'})
  await show('now')
  await show('week')
  const after=await read(actor)
  assert.deepEqual(after.days.map(d=>d.day),['2026-12-16'])
  assert.equal(after.state.trend,undefined)
  assert.equal(after.activity,null)
  assert.equal(after.intention,null)
  assert.equal(after.state.recent,null)
  assert.deepEqual(after.curve,[])
  assert.ok(after.history.length>0 && after.history.every(s=>s.at<Date.UTC(2026,11,16,16)))
  assert.deepEqual(after.metrics,original.metrics)
  assert.deepEqual(await read('role_rose'),peer)
  assert.equal(await past(),stored)
  assert.equal(await loc('.lf-readings').count(),0)
  assert.equal(await loc('[data-a=src][data-id="'+marker+'"]').count(),0)
  assert.equal(await loc('[data-part=trail] li').count(),after.history.length)
  assert.doesNotMatch(await soul.innerText(),/2 日平均|近 6 小時平均|吃飯|PRIVATE_|取樣紀錄/)
  await align(loc('[data-history-filter]'),14)
  await shot('hidden')
  await click(loc('[data-a=hidden]'))
  const restore=loc('[data-a=hid-restore][data-id="'+marker+'"]')
  await restore.waitFor()
  await shot('restore')
  await click(restore)
  await loc('.lf-readings dl').waitFor({state:'attached'})
  assert.deepEqual(await read(actor),original)
  assert.equal(await past(),stored)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ retained timeline, reading focus, 2 to 1 day, no derived leak, independent namesake, reversible without altering simulation or calling a model')
}

export async function readingsOffline(page,file,actor,reboot,now){
  const read=()=>page.evaluate(async id=>(await api('characters/'+id+'/life?view=soul')).soul,actor)
  const before=await read()
  assert.equal(before.status,'running')
  assert.ok(before.curve.length>0)
  await file.locator('[data-part=readings] > summary').click()
  assert.equal(await file.locator('.lf-readings dd').count(),before.curve.length)
  // Some local scheduler steps have no prose footprint. Pin a test
  // correction to an actual recorded step in this disposable profile.
  const marker=await page.evaluate(async({id,at})=>{
    const db=YWVecMemApp.db
    const fp=db.get("SELECT id FROM footprints WHERE character_id=? AND kind='life' AND created_at=?",id,at)?.id||'offline_mark'
    if(fp==='offline_mark')db.run("INSERT INTO footprints(id,character_id,kind,title,detail,created_at) VALUES(?,?,'life','生活紀錄','',?)",fp,id,at)
    await api('characters/'+id+'/life/hide',{fp})
    await __yuwenLocal.flush()
    return fp
  },{id:actor,at:before.history.at(-1).at})
  await file.locator('[data-history-filter]').waitFor({state:'attached'})
  const after=await read()
  assert.ok(after.history.length<before.history.length)
  assert.ok(after.days.length<before.days.length)
  assert.equal(after.activity,null)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  await reboot()
  const {prepareAngel}=await import('./angel-fixture.mjs')
  await prepareAngel(page)
  await page.evaluate(({actor,now})=>{
    if(navigator.onLine)throw Error('online')
    sim.now=now
    sessionStorage.setItem('warmth.life.char',actor)
  },{actor,now})
  assert.deepEqual(await read(),after)
  const again=await frame(page,'LifeFile',true)
  await again.locator('[data-history-filter]').waitFor({state:'attached'})
  await page.evaluate(({id,fp})=>api('characters/'+id+'/life/unhide',{fp}),{id:actor,fp:marker})
  await again.locator('.lf-readings dl').waitFor({state:'attached'})
  assert.deepEqual(await read(),before)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Offline profile readings, hidden day survives hard reload, restore returns original readings without network or model')
}
