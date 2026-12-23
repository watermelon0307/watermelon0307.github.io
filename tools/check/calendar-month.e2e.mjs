// A local file, the actual selector and real SQLite writes through the browser.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {withAngel,prepareAngel} from './angel-fixture.mjs'
import {frame,fit,busyDone} from './calendar-browse.mjs'
import {start,choose,input,ics,event,calendar} from './calendar-import-browser.mjs'

const file=calendar(
  event('last','整理相簿',':20280131T084500Z','RRULE:FREQ=MONTHLY;COUNT=3'),
  event('book','每月讀書會',';TZID=America/New_York:20280128T090000','RRULE:FREQ=MONTHLY;BYDAY=-1FR'),
  event('leap','相遇紀念日',';VALUE=DATE:20240229','RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29'),
  event('skip','取消場次',':20270201T080000Z','RRULE:FREQ=MONTHLY;BYMONTHDAY=1\r\nEXDATE:20280201T080000Z,20280301T080000Z'),
  event('conflict','不推測不符的規則',':20280101T074000Z','RRULE:FREQ=MONTHLY;BYDAY=-1FR'))
const width=Number(process.env.IMPORT_WIDTH)||390,height=Number(process.env.IMPORT_HEIGHT)||844
const touch=width<=440,shots=process.env.MONTH_SHOTS
const click=el=>touch?el.tap():el.click()

await withAngel(async(page,base)=>{
  page.setDefaultTimeout(18000)
  const network=[]
  page.on('request',r=>{if(/PRIVATE-|RRULE|calendar-import/.test(r.url()+' '+(r.postData()||'')))network.push(r.method())})
  const inspect=()=>page.evaluate(async()=>({tasks:(await api('todos')).todos,model:sim.calls,
    raw:/PRIVATE-|RRULE|每月讀書會/.test(JSON.stringify(localStorage))}))
  const open=async()=>{
    const win=await frame(page)
    const dlg=await start(win,touch)
    const run=async key=>{await click(ics(dlg,key));await busyDone(dlg)}
    const pick=async slot=>click(dlg.locator('[data-slot="'+slot+'"] input'))
    const state=(slot,s)=>dlg.locator('[data-slot="'+slot+'"][data-state="'+s+'"]').waitFor()
    const snap=async name=>{
      await fit(dlg)
      if(!shots)return
      await mkdir(shots,{recursive:true})
      await win.locator('.wos-toast.on').waitFor({state:'hidden'})
      await page.screenshot({path:join(shots,name+'.png'),scale:'css',animations:'disabled'})
    }
    await choose(page,dlg,input(file,'四季手帳.ics'),touch)
    await ics(dlg,'range').waitFor()
    assert.equal(await dlg.locator('input:checked').count(),0)
    const range=async()=>{
      await run('range')
      await dlg.locator('[name=fromDay]').fill('2028-01-31')
      await dlg.locator('[name=throughDay]').fill('2028-03-31')
    }
    return {dlg,run,pick,state,snap,range}
  }
  const first=await open()
  const {dlg,run,pick,state,snap,range}=first
  try{
    await snap('start')
    await range()
    await snap('range')
    await run('expand')
    await state(0,'ready')
    await state(1,'ready')
    await state(2,'ready')
    await state(3,'ready')
    await state(4,'time')
    await state(5,'outside')
    await run('next')
    await state(6,'series')
    assert.equal(await dlg.locator('input[type=checkbox]').count(),0)
    await run('prev')
    await state(0,'ready')
    assert.equal(await dlg.locator('[type=checkbox]').count(),4)
    assert.doesNotMatch(await dlg.innerText(),/PRIVATE-|2028-02-31/)
    await snap('dates')
    await pick(0)
    await dlg.locator('[name=time]').fill('08:10')
    assert(await ics(dlg,'review').isDisabled())
    await run('time')
    await state(4,'ready')
    assert.equal(await dlg.locator('input:checked').count(),0)
    for(const i of [1,2,4])await pick(i)
    await snap('pick')
    await run('review')
    await snap('review')
    assert.equal(await dlg.locator('time').count(),3)
    assert.deepEqual(await inspect(),{tasks:[],model:0,raw:false})
    await run('add')
    await ics(dlg,'show').waitFor()
    await snap('done')
    const after=await inspect()
    assert.equal(after.model,0)
    assert.equal(after.raw,false)
    assert.equal(after.tasks.length,3)
    const due=Object.fromEntries(after.tasks.map(t=>[t.title,t.dueAt]))
    assert.deepEqual(due,{'整理相簿':Date.UTC(2028,2,31,8,45),'每月讀書會':Date.UTC(2028,1,25,14),
      '相遇紀念日':await page.evaluate(()=>+new Date(2028,1,29,8,10))})
    assert(after.tasks.every(t=>t.note===''&&t.createdBy==='user'))
    assert.doesNotMatch(JSON.stringify(after),/PRIVATE-|RRULE|取消場次|不推測/)
    await click(ics(dlg,'close'))
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWAngel&&window.WarmthOS?.homeReady,null,{timeout:45000})
    await prepareAngel(page)
    const again=await open()
    await again.range()
    await again.run('expand')
    await again.dlg.locator('[name=time]').fill('08:10')
    await again.run('time')
    for(const i of [1,2,4])await again.state(i,'linked')
    await again.state(0,'ready')
    await again.state(3,'ready')
    await again.state(5,'outside')
    await again.run('next')
    await again.state(6,'series')
    await again.run('prev')
    await again.state(1,'linked')
    assert.equal(await again.dlg.locator('[type=checkbox]').count(),2)
    assert.deepEqual((await inspect()).tasks.map(t=>t.id).sort(),after.tasks.map(t=>t.id).sort())
    assert.deepEqual(network,[])
    console.log('✓ Month-end, last Friday, leap day, exceptions, cold reopen and private deduplication',width)
  }catch(e){
    console.log('Calendar states',await page.locator('iframe[src*="Workspace"]').last().contentFrame().locator('dialog.yw-import [data-state]')
      .evaluateAll(els=>els.map(el=>[el.dataset.slot,el.dataset.state])).catch(()=>[]))
    throw e
  }
},{width,height},undefined,{mobileTouch:touch})
