// The user's file and private calendar are compared inside WARMTH.
// The real file picker, local API, profile database and disk reload are used.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {withAngel,prepareAngel} from './angel-fixture.mjs'
import {frame,fit,busyDone} from './calendar-browse.mjs'
import {start,choose,input,ics,event,calendar} from './calendar-import-browser.mjs'

const file=calendar(
  event('read','讀書會',':20280305T090000Z'),
  event('map','地圖工作坊',':20280305T093000Z'))
const width=Number(process.env.IMPORT_WIDTH)||390,height=Number(process.env.IMPORT_HEIGHT)||844
const touch=width<=440,shots=process.env.COMPARE_SHOTS
const click=el=>touch?el.tap():el.click()

await withAngel(async(page,base)=>{
  page.setDefaultTimeout(20000)
  const network=[]
  page.on('request',r=>{
    if(/PRIVATE-|保密|讀書會|地圖工作坊|calendar-import/.test(r.url()+' '+(r.postData()||'')))network.push(r.method())
  })
  const create=(title,time)=>page.evaluate(([title,due])=>api('todos',{title,due}),
    [title,Date.parse('2028-03-05T'+time+':00Z')])
  const tasks=()=>page.evaluate(async()=>(await api('todos')).todos)
  await create('保密甲','09:15')
  await create('保密乙','10:00')
  const win=await frame(page)
  const dlg=await start(win,touch)
  const run=async key=>{await click(ics(dlg,key));await busyDone(dlg)}
  const select=dlg.locator('select[name=minutes]')
  const setWindow=async minutes=>{
    await select.selectOption(String(minutes))
    await busyDone(dlg)
    assert.equal(await select.inputValue(),String(minutes))
  }
  const snap=async name=>{
    await fit(dlg)
    assert.doesNotMatch(await dlg.innerText(),/PRIVATE-|保密/)
    if(!shots)return
    await mkdir(shots,{recursive:true})
    await win.locator('.wos-toast.on').waitFor({state:'hidden'})
    await page.screenshot({path:join(shots,name+'.png'),scale:'css',animations:'disabled'})
  }
  const counts=()=>dlg.locator('[data-ics-overlap]').evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.icsOverlap)))
  await choose(page,dlg,input(file,'三月共讀.ics'),touch)
  for (const n of [0,1])await click(dlg.locator('[data-slot="'+n+'"] input'))
  await snap('pick')
  await run('review')
  assert.equal(await select.count(),0)
  assert.deepEqual(await counts(),[])
  await snap('review')
  await run('compare')
  await select.waitFor()
  assert.equal(await select.inputValue(),'1')
  assert.deepEqual(await counts(),[0,0])
  await snap('minute')
  await setWindow(30)
  assert.deepEqual(await counts(),[1,0],'half-open ranges exclude a reminder at the end')
  assert.doesNotMatch(await dlg.innerText(),/與這批其他/)
  await setWindow(60)
  assert.deepEqual(await counts(),[1,1])
  assert.equal((await dlg.innerText()).match(/與這批其他/g)?.length,2)
  await snap('hour')
  assert.equal((await tasks()).length,2)
  await create('保密丙','09:30')
  await run('add')
  await dlg.locator('.ag-status.ag-bad').waitFor()
  assert.equal(await select.inputValue(),'60')
  assert.deepEqual(await counts(),[2,2])
  assert.equal((await tasks()).length,3)
  await snap('changed')
  const skip = dlg.locator('[data-slot="0"] [data-ics="omit"]')
  assert.match(await skip.getAttribute('aria-label'),/讀書會.+09:00:00/)
  await click(skip)
  await busyDone(dlg)
  await dlg.locator('[data-slot="0"]').waitFor({state:'hidden'})
  assert.deepEqual(await counts(),[2])
  assert.equal(await select.inputValue(),'60')
  assert.equal(await ics(dlg,'omit').count(),0)
  assert.doesNotMatch(await dlg.innerText(),/讀書會|與這批其他/)
  assert.match(await ics(dlg,'add').innerText(),/1/)
  assert.equal((await tasks()).length,3)
  await snap('skip')
  await run('add')
  await ics(dlg,'show').waitFor()
  await snap('done')
  const final=await tasks()
  assert.equal(final.length,4)
  const kept=final.filter(it=>!it.title.startsWith('保密')).sort((a,b)=>a.dueAt-b.dueAt)
  assert.deepEqual(kept.map(it=>[it.title,it.dueAt,it.note]),[
    ['地圖工作坊',Date.UTC(2028,2,5,9,30),'']])
  assert.equal(await page.evaluate(()=>sim.calls),0)
  await click(ics(dlg,'close'))
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWAngel&&window.WarmthOS?.homeReady,null,{timeout:45000})
  await prepareAngel(page)
  assert.deepEqual((await tasks()).map(t=>t.id).sort(),final.map(t=>t.id).sort())
  assert.deepEqual(network,[])
  console.log('✓ Local overlap counts, same batch, changed reminder, second approval and cold reopen',width)
},{width,height},undefined,{mobileTouch:touch})
