// Use the local plan endpoint and the supported Workspace view.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
import {mkdir} from 'node:fs/promises'
const width=Number(process.env.PLAN_WIDTH||390)
const dir=process.env.PLAN_SHOTS
await withAngel(async(page,base)=>{
  const reload=async()=>{
    await page.evaluate(()=>__yuwenLocal.flush())
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady,null,{timeout:45000})
  }
  const shot=async name=>{
    if(!dir)return
    await mkdir(dir,{recursive:true})
    await page.screenshot({path:dir+'/plans-'+width+'-'+name+'.png',animations:'disabled',scale:'css'})
  }
  await page.evaluate(async()=>{
    angelAdd('小禾',{likes:['閱讀']},'閱讀')
    const saved=await api('life/plans',{title:'把手邊的小說讀完',time:'',repeat:'daily',kind:'call',characterId:'小禾'})
    if(saved.time!==''||!saved.id)throw Error('unexpected time')
  })
  await reload()
  const actual=await page.evaluate(()=>{
    const {db}=YWVecMemApp
    return [db.all("SELECT time,character_id FROM plans WHERE title='把手邊的小說讀完'"),
      db.get("SELECT COUNT(*) n FROM jobs WHERE type='plan' AND status='pending'").n]
  })
  assert.deepEqual(actual,[[{time:'',character_id:'小禾'}],0])
  await page.evaluate(()=>WarmthOS.nav('Workspace.html',{}))
  const row=page.frameLocator('iframe[src*="Workspace.html"]').last().locator('[data-block="remind"] .ws-ev').filter({hasText:'把手邊的小說讀完'})
  await row.waitFor()
  const text=await row.innerText()
  assert.match(text,/全天/)
  assert.match(text,/不提醒/)
  assert.doesNotMatch(text,/會打電話|會傳訊息/)
  await row.scrollIntoViewIfNeeded()
  await shot('workspace')
  assert(await row.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  console.log('✓',width,'px, day-only plan visible in Workspace, no automatic reminders')
},{width,height:844},undefined,{mobileTouch:width<620})
