// Two browser engines, real local SQLite + router. The only injected changes
// below delay one list read or fail it once. No provider or external account.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {browser,context,page,base,srv}=await localBrowser()
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
const home=async()=>{
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady &&
    WarmthOS.visible && !!document.querySelector('#root>.app'),null,{timeout:45000})
}
const opened=async()=>page.waitForFunction(()=>document.querySelector('#root')?.textContent.includes('連線診斷'))
const launch=async()=>assert.equal(await page.evaluate(()=>WarmthOS.openApp('#/me/diagnostics')),true)
const close=async()=>{
  await page.evaluate(()=>WarmthOS.leaveLegacy())
  await page.waitForFunction(()=>WarmthOS.visible && !location.hash && !document.querySelector('#root .tabbar'))
}
const reads=()=>page.evaluate(()=>[readsQA.characters,readsQA.conversations])
// Observe the end of the same local SSE burst as the app, instead of
// starting a runner-side sleep while WebKit is still receiving messages.
// The last callback runs before the next task (including timers).
const refresh=async({settle=true}={})=>{
  return page.evaluate(async settle=>{
    const batch=(readsQA.batch||0)+1
    readsQA.batch=batch
    const cancelled=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{off();reject(Error('missing refresh burst'))},10000)
      const off=__yuwenLocal.events(event=>{
        const data=JSON.parse(event.data)
        if(data.batch!==batch || data.last!==true)return
        clearTimeout(timeout)
        off()
        resolve(!!readsQA.signal?.aborted)
      })
      for(let i=0;i<7;i++)
        YWVecMemApp.bus.publish({type:'refresh',scope:'characters',batch,last:i===6})
    })
    // Cross the foreground coalescing window on the same event loop.
    if(settle)await new Promise(resolve=>setTimeout(resolve,500))
    return cancelled
  },settle)
}
try {
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,value] of Object.entries({
      'warmth.beta.welcome.v1':1, 'warmth.intro.v2':1,'warmth.intro.seen':1,
      'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.lang':'zh-Hant',
      yowen_session:JSON.stringify({id:'isolated',login:'local',nick:'桌面測試'})
    })) localStorage.setItem(key,value)
  })
  await home()
  await page.evaluate(async()=>{
    const update=await fetch('/api/user',{method:'PUT',headers:{'Content-Type':'application/json'},body:'{"onboarded":true}'})
    if(!update.ok) throw Error('user fixture')
    const result=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'晴日',data:{opening:'早安',persona:'不應傳給標籤清單'}})})
    const {character}=await result.json()
    sessionStorage.setItem('qa.role',character.id)
    await __yuwenLocal.flush()
  })
  await home()
  await page.evaluate(()=>{
    if(document.querySelector('#root .tabbar'))throw Error('hidden inbox navigation remained mounted')
    const raw=window.fetch
    const q=window.readsQA={characters:0,conversations:0,labels:0,catalogs:0}
    window.fetch=async(path,init)=>{
      const url=String(path)
      if(url==='/api/home/catalogs')q.catalogs++
      if(url==='/api/characters?view=labels')q.labels++
      if(url==='/api/conversations')q.conversations++
      if(url==='/api/characters'){
        q.characters++
        if(q.fail){ q.fail=false; return Response.json({error:'temporary'},{status:503}) }
        if(q.hold){
          q.hold=false
          q.signal=init?.signal
          const response=await raw(path,init)
          await new Promise(resolve=>{q.release=resolve})
          return response
        }
      }
      return raw(path,init)
    }
  })
  await refresh()
  assert.deepEqual(await reads(),[0,0])
  assert.deepEqual(await page.evaluate(async()=>{
    const before=readsQA.labels
    await Promise.all([WarmthTaMusic.names(),WarmthTaMusic.names()])
    return [WarmthTaMusic.nameOf(sessionStorage.getItem('qa.role')),readsQA.labels-before]
  }),['晴日',1])
  assert.deepEqual(await reads(),[0,0])
  console.log('✓ 角色名稱按需共用單次精簡查詢，桌面不重讀完整對話與角色')
  assert.equal(await page.evaluate(()=>readsQA.catalogs),0,'inactive views defer room and theme data')
  await page.evaluate(()=>{readsQA.fail=true})
  await launch()
  const retry=page.locator('#root [role=alert] button').first()
  await retry.waitFor()
  assert.deepEqual(await reads(),[1,1])
  await retry.click()
  await opened()
  assert.deepEqual(await reads(),[2,2])
  await refresh()
  assert.deepEqual(await reads(),[3,3])
  await close()
  await refresh()
  assert.deepEqual(await reads(),[3,3])
  assert.equal(await page.evaluate(()=>readsQA.catalogs),2,'one failed batch, one retry, no extra catalog on refresh')
  console.log('✓ 第一次查詢中斷可直接重試，前景合併一輪更新，收起後停止')
  await page.evaluate(()=>{readsQA.hold=true})
  await launch()
  await page.waitForFunction(()=>!!readsQA.release)
  await page.evaluate(()=>{
    WarmthOS.openApp('#/me/mcp')
    WarmthOS.openApp('#/me/diagnostics')
  })
  await page.waitForFunction(()=>!!document.querySelector('#root .yw-view-state[role=status]'))
  assert.deepEqual(await reads(),[4,4])
  await page.evaluate(()=>readsQA.release())
  await opened()
  assert.deepEqual(await reads(),[4,4])
  console.log('✓ 快速切頁共用進行中的清單讀取')
  // No old value may flash when we reopen before the 400ms timer.
  await close()
  await refresh({settle:false})
  await page.evaluate(()=>{readsQA.hold=true;delete readsQA.release})
  await launch()
  await page.waitForFunction(()=>!!readsQA.release)
  await page.evaluate(()=>{
    WarmthOS.leaveLegacy()
  })
  assert.equal(await refresh({settle:false}),true,'a parked refresh must abort the pending request immediately')
  await page.evaluate(()=>readsQA.release())
  await launch()
  await opened()
  await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,500)))
  assert.deepEqual(await reads(),[6,6])
  console.log('✓ 收起後資料變動會取消舊查詢，重新開啟讀取最新清單')
  await close()
  await refresh()
  await page.evaluate(()=>{readsQA.hold=true;delete readsQA.release})
  await launch()
  await page.waitForFunction(()=>!!readsQA.release)
  await page.evaluate(()=>{
    document.dispatchEvent(new Event('yw:owner-leaving'))
    readsQA.release()
  })
  await page.waitForTimeout(450)
  assert.equal(await page.evaluate(()=>document.querySelector('#root')?.textContent.includes('連線診斷')),false)
  assert.equal(await page.evaluate(()=>WarmthTaMusic.nameOf(sessionStorage.getItem('qa.role'))),'TA')
  assert.deepEqual(errors,[])
  console.log('✓ 切換帳號時清掉名稱，捨棄前一位使用者的遲到資料')
} finally {
  await context.close()
  await browser.close()
  srv.close()
}
