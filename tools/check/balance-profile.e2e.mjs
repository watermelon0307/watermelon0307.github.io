// Disposable local profile. No external model request or real balance.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const {page,base,browser,srv}=await localBrowser()
const errors=[]
page.on('pageerror',error=>errors.push(error.name))
await page.addInitScript(()=>{
  if(top!==window)return
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
  sessionStorage.setItem('warmth.intro.session','1')
  if(!localStorage.getItem('yowen_session')){
    const data={'warmth.beta.welcome.v1':1,'warmth.intro.v2':1,'warmth.intro.seen':1,
      'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.localDraft.42':'草稿保存',
      yowen_supabase_auth_v1:JSON.stringify({refresh_token:'fixture',user:{id:'u_test'}}),
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})}
    for(const [k,v] of Object.entries(data))localStorage.setItem(k,v)
  }
})

try {
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:35000})
  await page.evaluate(()=>{
    window.checks=[]
    window.operations=0
    const unexpected=()=>{++window.operations;throw Error('unexpected write')}
    // No live account, no order, no charges. Only let the read-only
    // wallet calls complete in a controlled order.
    const q={items:[],tier:'free',limits:{},used:{}}
    window.YWOfficial={...window.YWOfficial,base:location.origin,signedIn:true,plans:async()=>null,
      quota:async()=>q,status:async()=>({ready:true}),tasks:async()=>({tasks:[]}),
      order:unexpected,buyQpack:unexpected,spend:unexpected,
      wallet:limit=>new Promise((ok,fail)=>window.checks.push({limit,ok,fail}))}
    localStorage.setItem('warmth.coins','41072')
    WarmthOS.nav('Settings.dc.html')
  })
  const frame=page.frameLocator('iframe[src*="Settings.dc.html"]').last()
  const tile=frame.locator('#sthub [data-a="wallet"]')
  const label=tile.locator('small')
  const amount=frame.locator('.me-bal > b')
  const retry=frame.locator('[data-balance-check]')
  const reads=()=>page.evaluate(()=>checks.length)
  const wait=n=>page.waitForFunction(n=>window.checks.length>=n,n,{timeout:8000})
  const finish=(i,coins)=>page.evaluate(([idx,n])=>checks[idx].ok({coins:n,paid:n-20,bonus:20,tx:[]}),[i,coins])
  const emit=(name,detail={})=>page.evaluate(([key,value])=>dispatchEvent(new CustomEvent(key,{detail:value})),[name,detail])
  const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
  await tile.waitFor({timeout:18000})
  await wait(1)
  assert.doesNotMatch(await label.textContent(),/41,072/,'legacy local points do not represent the official wallet')
  await tile.click()
  await amount.waitFor({timeout:8000})
  assert.equal(await reads(),1)
  await finish(0,900)
  await amount.filter({hasText:'900'}).waitFor()
  assert.equal(await label.textContent(),'900')
  await retry.click()
  await wait(2)
  await emit('yw-len-paid',{coins:750,rc:150})
  await finish(1,900)
  await settle()
  assert.equal(await amount.textContent(),'750')
  assert.equal(await label.textContent(),'750')
  assert.doesNotMatch(await frame.locator('.me-bal .s').innerText(),/880/)
  await emit('yw-official-wallet-updated',{coins:785})
  assert.equal(await amount.textContent(),'785')
  await emit('yw-official-settlement-pending')
  assert.equal(await amount.textContent(),'—')
  assert.doesNotMatch(await label.textContent(),/785/)
  const before=await reads()
  await retry.click()
  await wait(before+1)
  await page.evaluate(i=>checks[i].fail(new Error('offline')),before)
  await settle()
  assert.equal(await amount.textContent(),'—')
  assert.equal(await retry.isEnabled(),true)
  await retry.click()
  await wait(before+2)
  await finish(before+1,620)
  await amount.filter({hasText:'620'}).waitFor()
  assert.equal(await label.textContent(),'620')
  await retry.click()
  await wait(before+3)
  await page.evaluate(()=>{YWOfficial.signedIn=false})
  await emit('yw-official-account')
  await finish(before+2,620)
  await settle()
  assert.equal(await amount.textContent(),'—')
  assert.doesNotMatch(await label.textContent(),/620|41,072/)
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.coins')),'41072')
  assert.equal(await page.evaluate(()=>window.operations),0)
  assert.deepEqual(errors,[])
  console.log('PASS shared profile balance, receipt priority, pending, retry, session isolation')
}finally{await browser.close();srv.close()}
