// A first local life tick may arrive while its profile is already being read.
// Drive the real scheduler step on demand. No model, chat or remote service.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {withAngel} from './angel-fixture.mjs'
import {frame} from './soul-day-browser.mjs'

const app=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const marker='e.scheduler.start(5e3)'
assert.equal(app.split(marker).length,2)
const prepared=app.replace(marker,'(window.living={ywSoulStep,LY,ywCatchups})')
await withAngel(async page=>{
  page.setDefaultTimeout(16000)
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    await living.ywCatchups.get(db)?.result
    for(let n=0;n<12;n++) angelAdd('side_'+n,{proactiveOff:true})
    const data={growth:{enabled:false},persona:'生活角色',likes:['閱讀'],background:'在山城的圖書館整理書，傍晚記下在散步時看到的鳥。\n'.repeat(110)}
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      'new_reader','小澄',JSON.stringify(data),sim.now,sim.now)
    sessionStorage.setItem('warmth.life.char','new_reader')
  })
  const f=await frame(page,'LifeFile',true)
  const sub=f.locator('.lf-cv-s'),date=f.locator('.lf-cv-date')
  await f.locator('#lf-soul .lf-note').waitFor()
  assert.equal(await sub.innerText(),'TA 還沒有生活紀錄。你們還沒在私聊說過話。')
  assert.equal(await date.count(),0)
  await f.locator('[data-k="bg"]').click()
  const before=await f.evaluate(async()=>{
    window.article=document.querySelector('#lf-p-bg')
    const sc=document.querySelector('#lf-scroll')
    sc.scrollTop=document.querySelector('#lf-pin').offsetTop+414
    await new Promise(requestAnimationFrame)
    return article.getBoundingClientRect().top
  })
  assert.ok(before<0)
  const step=async ms=>page.evaluate(ms=>living.ywSoulStep(YWVecMemApp,'new_reader',sim.now+=ms),ms)
  // Exercise the independent boot catch-up and scheduled tick paths.
  if (process.env.SOUL_FIRST==='step') assert.equal(await step(0),true)
  else await page.evaluate(()=>living.LY(YWVecMemApp,'new_reader'))
  assert.equal(await step(0),false,'same tick is not duplicated')
  await f.locator('#lf-soul [data-part="now"]').waitFor({state:'attached'})
  assert.equal(await sub.innerText(),'TA 已有生活紀錄。你們還沒在私聊說過話。')
  assert.equal(await date.count(),1)
  const delta=await f.evaluate(async before=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    if (article!==document.querySelector('#lf-p-bg') || article.classList.contains('clamp')) throw Error('Replaced the article')
    return Math.abs(article.getBoundingClientRect().top-before)
  },before)
  assert.ok(delta<2,'Reader moved '+delta+' px')
  const minimal=await page.evaluate(async()=>{
    const read=path=>api('characters/'+path+'/life?view=soul&cover=1')
    const off=await read('side_0'),active=await read('new_reader')
    const normal=await api('characters/new_reader/life?view=soul')
    const full=await api('characters/new_reader/life')
    return [off.cover,active.cover,Object.keys(normal).sort(),full.engine.since,full.engine.chatted]
  })
  assert.equal(Number.isSafeInteger(minimal[3]),true)
  assert.deepEqual(minimal,[{},{since:minimal[3]},['id','soul'],minimal[3],false])
  await f.locator('#lf-who').click()
  const search=f.locator('#lf-find')
  await search.fill('小澄')
  await f.evaluate(()=>{window.firstView=document.querySelector('#lf-soul [data-part="now"]')})
  assert.equal(await step(36e5),true)
  await f.waitForFunction(()=>!firstView.isConnected)
  assert.equal(await search.inputValue(),'小澄')
  assert.equal(await date.count(),1)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ First simulated entry, no private messages, inactive role, live date, kept open text and picker, reader delta '+delta+' px')
},{width:390,height:844},async page=>{
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body:prepared}))
},{mobileTouch:true,timezoneId:'Asia/Taipei'})
