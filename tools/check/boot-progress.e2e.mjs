// A very slow, successful SQLite open. No fake clock or remote provider.
import assert from 'node:assert/strict'
import {localBrowser} from './browser-fixture.mjs'

let resume,reads=0
const blocked=new Promise(resolve=>{resume=resolve})
const {browser,page,base,srv}=await localBrowser({width:360,height:680},[],{
  mobileTouch:true,
  async serve(req,res,path){
    if(path==='yw-sqlite.wasm'){
      ++reads
      await blocked
    }
  }
})
try {
  page.setDefaultTimeout(30000)
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'u_boot',login:'local',nick:'測試'})}))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?fixture=boot',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupStage==='engine')
  // An old diagnostic or a private session field must never appear on the cover.
  await page.evaluate(()=>sessionStorage.setItem('warmth.diag.errors',JSON.stringify([{m:'PRIVATE_OLD_MESSAGE'}])))
  const box=page.locator('#wos-stuck')
  await box.waitFor({state:'visible'})
  assert.doesNotMatch(await box.innerText(),/PRIVATE_|RuntimeError/)
  assert.match(await box.innerText(),/正在啟動本機資料庫引擎/)
  const status=()=>page.evaluate(()=>WarmthOS.startupStatus)
  assert.deepEqual(await status(),{stage:'engine',delayed:'engine',failed:false})
  // Exercise changes after the original deadline without publishing an
  // unknown stage into the DOM or interpreting values as object keys.
  for(const [tag,stage,text] of [
    ['library','library','正在讀取角色庫'],['recall','recall','正在檢查記憶元件'],
    ['constructor','scripts','正在載入主程式'],['engine','engine','正在啟動本機資料庫引擎']
  ]){
    await page.evaluate(k=>{document.getElementById('boot').dataset.startupStage=k},tag)
    await page.waitForFunction(text=>document.querySelector('#wos-stuck .s')?.textContent.includes(text),text)
    assert.deepEqual(await status(),{stage,delayed:'engine',failed:false})
    assert.equal(await page.locator('#wos-stuck').count(),1)
    assert.equal(await box.locator('.r button').count(),2)
  }
  resume()
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok)
  await box.waitFor({state:'detached'})
  assert.equal(reads,1)
  assert.deepEqual(await status(),{stage:'ready',delayed:'engine',failed:false})
  assert.equal(await page.evaluate(()=>WarmthFluid.snapshot().startupDelay),'engine')
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#look'))
  const settings=page.frameLocator('iframe[src*="Settings.dc"]')
  await settings.locator('[data-wos=fluid]').click()
  await settings.locator('.wf-panel summary').click()
  const detail=settings.locator('.wf-start')
  await detail.waitFor()
  assert.match(await detail.innerText(),/首次延遲時的階段[\s\S]*資料庫引擎/)
  assert.doesNotMatch(await detail.innerText(),/PRIVATE_/)
  await page.reload({waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady)
  assert.deepEqual(await status(),{stage:'ready',delayed:null,failed:false})
  assert.equal(await page.evaluate(()=>WarmthFluid.snapshot().startupDelay),undefined)
  console.log('✓ Slow startup uses the current stage, resumes once, and keeps no prior-page trace')
} finally {
  resume()
  await browser.close()
  srv.close()
}
