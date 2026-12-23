// Uses the browser file chooser and the real SQLite calendar adapter in
// disposable web profiles. Never contacts a calendar provider or model.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {withAngel} from './angel-fixture.mjs'
import {frame,fit,busyDone} from './calendar-browse.mjs'
import {start,choose,input,ics,event,calendar} from './calendar-import-browser.mjs'

const width=Number(process.env.IMPORT_WIDTH)||390, height=Number(process.env.IMPORT_HEIGHT)||736
const touch=width<=430
const click=el=>touch?el.tap():el.click()
const source=calendar(
  event('weekly','共讀日',';TZID=America/New_York:20270301T090000',
    'RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=5\r\nEXDATE;TZID=America/New_York:20270315T090000'),
  event('single','領書',':20270503T120000Z'),
  event('dates','書展',';VALUE=DATE:20270330','RRULE:FREQ=DAILY;COUNT=2'),
  event('skip','未開放',';VALUE=DATE:20270312','RRULE:FREQ=MONTHLY;BYSETPOS=1'))
const before='2027-03-01', last='2027-03-31'

await withAngel(async page=>{
  page.setDefaultTimeout(14000)
  const w=await frame(page)
  const panel=w.locator('dialog.yw-import')
  const shots=process.env.SERIES_SHOTS
  async function capture(step) {
    if(!shots)return
    assert.deepEqual(page.viewportSize(),{width:390,height:844})
    await mkdir(shots,{recursive:true})
    await fit(panel)
    await w.locator('.wos-toast.on').waitFor({state:'hidden'})
    await page.locator('.wos-win.top.ready .wos-crumb').first().waitFor({state:'hidden'})
    await page.screenshot({path:join(shots,step+'.png'),scale:'css',animations:'disabled'})
  }
  const run=async k=>{await click(ics(panel,k));await busyDone(panel)}
  const select=(slot)=>click(panel.locator('[data-slot="'+slot+'"] input'))
  const state=(slot,name)=>panel.locator('[data-slot="'+slot+'"][data-state="'+name+'"]').waitFor()
  async function dates(from=before,to=last) {
    await run('range')
    await panel.locator('[name=fromDay]').fill(from)
    await panel.locator('[name=throughDay]').fill(to)
  }
  const network=[]
  page.on('request',r=>{
    if(/PRIVATE-|calendar-import/.test(r.url()+' '+(r.postData()||'')))network.push(r.method())
  })
  const inspect=()=>page.evaluate(async()=>({tasks:(await api('todos')).todos,model:sim.calls,
    private:/PRIVATE-|RRULE|共讀日/.test(JSON.stringify(localStorage))}))
  const load=async (file=source)=>{
    await start(w,touch)
    await choose(page,panel,input(file),touch)
    await ics(panel,'range').waitFor()
  }
  try{
    if(process.env.IMPORT_CASE==='locale'){
      for(const lang of ['ja','ko','en','zh-Hans','zh-Hant']){
        await w.evaluate(lang=>WarmthI18n.setLang(lang),lang)
        await load()
        await fit(panel)
        await dates()
        await fit(panel)
        await run('expand')
        await state(0,'ready')
        await fit(panel)
        assert.doesNotMatch(await panel.innerText(),/ics\.|PRIVATE-|RRULE/)
        await select(2)
        await run('review')
        await fit(panel)
        await click(ics(panel,'close'))
      }
      assert.deepEqual(await inspect(),{tasks:[],model:0,private:false})
      assert.deepEqual(network,[])
      console.log('✓ Series date editor, disabled events and private review in all five languages at',width)
      return
    }
    await load()
    await state(0,'series')
    await state(1,'ready')
    // A shell link above a modal can throw away the selected file on a stray tap.
    const home=page.locator('.wos-win.top.ready .wos-crumb').first()
    await home.waitFor({state:'hidden'})
    assert.equal(await panel.locator('[type=checkbox]').count(),1)
    await capture('range')
    await select(1)
    await dates(before,'2027-02-28')
    assert(await ics(panel,'expand').isDisabled())
    await panel.locator('.ag-status.ag-bad').waitFor()
    await panel.locator('[name=throughDay]').fill('2027-05-03')
    assert(await ics(panel,'expand').isDisabled())
    await run('cancelRange')
    assert.equal(await panel.locator('input:checked').count(),1)
    await dates()
    await capture('bounds')
    await run('expand')
    await state(0,'ready')
    await state(5,'time')
    assert.equal(await panel.locator('input:checked').count(),0)
    assert.equal(await panel.locator('[data-state=ready]').count(),5)
    assert.doesNotMatch(await panel.innerText(),/2027-03-15|PRIVATE-/)
    await select(0)
    await panel.locator('[name=time]').fill('12:15')
    assert(await ics(panel,'range').isDisabled())
    assert(await ics(panel,'review').isDisabled())
    await run('time')
    await state(5,'ready')
    assert.equal(await panel.locator('input:checked').count(),0)
    await dates()
    await run('single')
    await state(1,'ready')
    assert.equal(await panel.locator('input[type=checkbox]').count(),1)
    await dates()
    await run('expand')
    await state(5,'ready')
    // A day before DST, one after it, and the first day of an all-day event.
    for(const slot of [1,2,5])await select(slot)
    await capture('pick')
    await run('review')
    assert.equal(await panel.locator('time').count(),3)
    await capture('review')
    await fit(panel)
    assert.deepEqual(await inspect(),{tasks:[],model:0,private:false})
    await run('add')
    await ics(panel,'show').waitFor()
    await capture('done')
    const check=await inspect()
    assert.equal(check.model,0)
    assert(!check.private)
    assert.deepEqual(check.tasks.map(r=>r.title).sort(),['共讀日','共讀日','書展'].sort())
    assert.deepEqual(check.tasks.filter(r=>r.title==='共讀日').map(r=>r.dueAt).sort(),
      [Date.UTC(2027,2,8,14),Date.UTC(2027,2,22,13)])
    assert.equal(check.tasks.find(r=>r.title==='書展').dueAt,
      await page.evaluate(()=>+new Date(2027,2,30,12,15)))
    assert(check.tasks.every(r=>r.note===''&&r.createdBy==='user'))
    await click(ics(panel,'close'))
    await load()
    await dates('2027-03-08','2027-03-29')
    await run('expand')
    await state(0,'linked')
    await state(1,'linked')
    await state(2,'ready')
    await state(4,'outside')
    await capture('again')
    assert(!await panel.locator('[data-state=linked] input').count())
    await click(ics(panel,'close'))
    await panel.waitFor({state:'detached'})
    const dense=calendar(...Array.from({length:5},(_,i)=>event('daily'+i,'講座 '+i,':20270301T094000Z','RRULE:FREQ=DAILY')))
    await load(dense)
    await dates(before,'2027-04-30')
    await run('expand')
    await panel.locator('.ag-status.ag-bad').waitFor()
    await state(0,'series')
    assert.equal(await panel.locator('input[type=checkbox]').count(),0)
    await dates(before,'2027-03-01')
    await run('expand')
    await state(4,'ready')
    await run('range')
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
    await panel.waitFor({state:'detached'})
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.all('SELECT id FROM todos').length),3)
    assert.deepEqual(network,[])
    console.log('✓ Series file, bounds, EXDATE, DST, all-day, private inserts, reimport, dense file and logout',width)
  }catch(e){
    console.log('Series diagnostics',await panel.allTextContents().then(s=>s.map(x=>x.slice(0,340))))
    throw e
  }
},{width,height},undefined,{mobileTouch:touch,timezoneId:process.env.IMPORT_TZ||'Asia/Taipei'})
