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
    const db=YWVecMemApp.db,stamp=Date.now()
    db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES('fixture','custom','圖書館員',?,?,?)",
      JSON.stringify({proactiveOff:true}),stamp,stamp)
    window.checks=[]
    const original=window.fetch
    window.fetch=function(path,options){
      if(path==='/api/providers'){
        const response={providers:[{id:'personal260',name:'讀取測試',preset:'warmth'}],defaultId:'personal260'}
        return Promise.resolve(new Response(JSON.stringify(response),{headers:{'Content-Type':'application/json'}}))
      }
      return original.call(this,path,options)
    }
    window.YWOfficial=Object.assign({},window.YWOfficial,{signedIn:true})
    window.YWOfficial.wallet=()=>new Promise(resolve=>window.checks.push(resolve))
    sessionStorage.setItem('warmth.dream.char','fixture')
    WarmthOS.nav('Dream.html')
  })
  const frame=page.frameLocator('iframe[src*="Dream.html"]').last()
  const custom=frame.locator('[data-t="tpl"][data-id="custom"]')
  await custom.waitFor({timeout:18000})
  assert.equal(await page.evaluate(()=>window.checks.length),0)
  await custom.click()
  const input=frame.locator('#drname')
  const cost=frame.locator('.dr-info').filter({hasText:'用餘溫官方'}).first()
  await cost.waitFor()
  await input.fill('森林圖書館')
  await input.evaluate(el=>{
    window.originalInput=el
    el.focus()
    el.setSelectionRange(2,3)
  })
  const count=await page.evaluate(()=>window.checks.length)
  assert.equal(count,1)
  const pay=coins=>page.evaluate(n=>dispatchEvent(new CustomEvent('yw-len-paid',{detail:{coins:n}})),coins)
  await pay(750)
  await page.evaluate(n=>{for(const finish of window.checks.slice(0,n))finish({coins:900,tx:[]})},count)
  const state=await input.evaluate(el=>({
    kept:el===window.originalInput,
    focused:document.activeElement===el,
    name:el.value,range:[el.selectionStart,el.selectionEnd]
  }))
  const line=await cost.innerText()
  console.log('Current balance',line.match(/你現在有 [\d,]+/g),state)
  assert.match(line,/你現在有 750/)
  assert.doesNotMatch(line,/你現在有 900/)
  assert.deepEqual(state,{kept:true,focused:true,name:'森林圖書館',range:[2,3]})
  await pay('incorrect')
  assert.match(await cost.innerText(),/你現在有 750/)
  await pay(0)
  assert.match(await cost.innerText(),/你現在有 0/)
  await page.evaluate(()=>dispatchEvent(new CustomEvent('yw-official-wallet-updated',{detail:{coins:810}})))
  assert.match(await cost.innerText(),/你現在有 810/)
  await page.evaluate(()=>dispatchEvent(new CustomEvent('yw-official-settlement-pending')))
  assert.doesNotMatch(await cost.innerText(),/你現在有/)
  assert.equal(await input.inputValue(),'森林圖書館')
  assert.equal(await page.evaluate(()=>window.checks.length),1)
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}
