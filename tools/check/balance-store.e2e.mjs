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
    localStorage.setItem('warmth.store.chan','coins')
    WarmthOS.nav('Store.html#member')
  })
  const frame=page.frameLocator('iframe[src*="Store.html"]').last()
  const get=query=>frame.locator(query).first()
  const sheet=get('.st-sheet[role="dialog"]')
  const balance=get('#stbal [data-n="coins"]')
  const tx=get('#sttxl')
  const retry=get('[data-s="txretry"]')
  const reads=()=>page.evaluate(()=>checks.map(c=>c.limit))
  const wait=n=>page.waitForFunction(n=>window.checks.length>=n,n,{timeout:8000})
  const finish=(index,coins)=>page.evaluate(([i,n])=>{
    checks[i].ok({coins:n,paid:n,bonus:0,tx:[{kind:'chat',balance:n,amount:-1,ref:'chat:read'+i,created_at:new Date().toISOString()}]})
  },[index,coins])
  const emit=(name,detail={})=>page.evaluate(([key,value])=>dispatchEvent(new CustomEvent(key,{detail:value})),[name,detail])
  await get('[data-s="qpack"]').waitFor()
  assert.deepEqual(await reads(),[],'browsing membership does not load transaction history')
  await get('[data-s="qpack"]').click()
  await sheet.waitFor()
  await wait(1)
  await get('.st-sheet [data-s="close"]').click()
  await get('.st-tabs [data-t="topup"]').click()
  await get('[data-s="txlist"]').click()
  await tx.waitFor()
  const queries=await reads()
  console.log('Simultaneous amount and activity reads',queries)
  const first=await reads()
  for(let n=0;n<first.length;n++)await finish(n,900)
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
  assert.equal(await tx.count(),1,'closed dialog replaced the transaction list')
  assert.deepEqual(queries,[200])
  await retry.click()
  await wait(2)
  await emit('yw-len-paid',{coins:750,rc:150})
  await wait(3)
  await finish(2,750)
  await finish(1,900)
  await get('#stbal [data-n="coins"]').filter({hasText:'750'}).waitFor()
  assert.equal(await balance.textContent(),'750')
  assert.equal(await tx.getAttribute('aria-busy'),null)
  await retry.click()
  await wait(4)
  await emit('yw-official-settlement-pending')
  await finish(3,750)
  await get('#sttxl [role="alert"]').waitFor()
  assert.equal(await balance.textContent(),'—')
  assert.equal(await retry.isEnabled(),true)
  assert.equal(await tx.getAttribute('aria-busy'),null)
  await retry.click()
  await wait(5)
  await finish(4,620)
  await balance.filter({hasText:'620'}).waitFor()
  assert.equal(await get('#sttxl [role="alert"]').count(),0)
  assert.deepEqual(await reads(),[200,200,200,200,200])
  // Never use an unchecked amount or a delayed reply to authorize a charge.
  await retry.click()
  await wait(6)
  await emit('yw-official-wallet-updated',{coins:790})
  await wait(7)
  await finish(6,790)
  await page.evaluate(()=>checks[5].fail(new Error('delayed')))
  await balance.filter({hasText:'790'}).waitFor()
  assert.equal(await get('#sttxl [role="alert"]').count(),0)
  await get('.st-sheet [data-s="close"]').click()
  await get('.st-tabs [data-t="member"]').click()
  const choice=get('.st-sheet [data-c="coins"]')
  const confirm=get('#stpaybtn')
  const check=get('[data-s="checkcoins"]')
  await get('[data-s="buy"][data-kind="member"]').click({timeout:8000})
  await choice.waitFor({timeout:6000})
  assert.equal(await choice.getAttribute('aria-checked'),'true')
  await emit('yw-official-settlement-pending')
  await check.waitFor({timeout:5000})
  assert.equal(await choice.isEnabled(),false)
  assert.equal(await confirm.isEnabled(),false)
  assert.doesNotMatch(await choice.innerText(),/餘額 790/)
  await check.click()
  await wait(8)
  await finish(7,0)
  await choice.filter({hasText:'餘額 0'}).waitFor({timeout:5000})
  assert.equal(await confirm.isEnabled(),false)
  assert.equal(await check.isVisible(),false)
  assert.equal(await choice.getAttribute('aria-checked'),'true')
  await get('.st-sheet [data-s="close"]').click()
  await get('[data-s="qpack"]').click()
  await emit('yw-official-settlement-pending')
  const verify=get('[data-s="qcheck"]')
  await verify.click()
  await wait(9)
  await page.evaluate(()=>checks[8].ok({coins:987654,tx:[]}))
  await get('.st-sheet [role="alert"]').filter({hasText:'明細不完整'}).waitFor({timeout:5000})
  assert.equal(await get('[data-s="qpackbuy"]').count(),0)
  await verify.click()
  await wait(10)
  await finish(9,0)
  await get('.st-sheet .st-kv').filter({hasText:'餘額'}).waitFor()
  assert.equal(await get('[data-s="qpackbuy"]').count(),0)
  await emit('yw-official-settlement-pending')
  await verify.click()
  await wait(11)
  // Cover the store before a delayed result and a session transition.
  const doc=await sheet.evaluateHandle(el=>el.ownerDocument)
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'))
  await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.src.includes('Notes.dc.html')))
  await page.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'yowen_session'})))
  await doc.evaluate(d=>{
    d.defaultView.localStorage.setItem('yowen_session',JSON.stringify({id:'other-test'}))
    d.defaultView.dispatchEvent(new Event('pageshow'))
  })
  await finish(10,90127)
  const retired=await doc.evaluate(d=>[d.body.classList.contains('st-reconnect'),!!d.querySelector('#stroot'),
    d.body.innerText.includes('90,127'),d.defaultView.__st.S.coins])
  assert.deepEqual(retired,[true,false,false,null])
  assert.deepEqual(await doc.evaluate(d=>[
    d.defaultView.WOS.openTabLink('#wallet'),d.documentElement.dataset.wosRetry,
    d.defaultView.__st.S.tab,d.defaultView.__st.S.coins
  ]),[false,'adapter','',null])
  await doc.dispose()
  assert.equal(await page.evaluate(()=>window.operations),0)
  assert.deepEqual(errors,[])
  console.log('PASS receipt order, pending balance, successful retry, no writes')
}finally{await browser.close();srv.close()}
