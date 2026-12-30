import {localBrowser} from './browser-fixture.mjs'
import {verifyClassicSocial,seedClassicSocial} from './classic-social.mjs'
import assert from 'node:assert/strict'
// Only use this temporary loopback profile. Normal WOS comes first. For
// the fallback routes, detach the shell which otherwise redirects them.
let standalone=false, denied=true, offlineSocial=true, inject=false, unblock
const hold=new Promise(resolve=>{unblock=resolve})
const requests=[],errors=[]
async function serve(req,res,path){
  if(standalone&&path==='warmth-os.js'){
    res.writeHead(200,{'Content-Type':'text/javascript'}).end(
      'document.documentElement.classList.add("wos-legacy");document.documentElement.classList.remove("wos-boot")')
    return true
  }
  if(path.startsWith('os/classic/')){
    requests.push(path.split('/').at(-1))
    if(path.endsWith('personal.mjs'))await hold
    if(inject && path.endsWith('daily.mjs')){
      const {readFile}=await import('node:fs/promises')
      const source=await readFile(new URL('../../'+path,import.meta.url),'utf8')
      res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'}).end(
        source.replace('function uHA() {','function uHA() { if (window.interruptJournal) throw new Error("fixture");'))
      return true
    }
    if(denied && path.endsWith('characters.mjs') || offlineSocial && path.endsWith('social.mjs')){
      res.writeHead(503,{'Content-Type':'text/plain'}).end('interrupted')
      return true
    }
  }
  return false
}
const {page,context,browser,srv,base}=await localBrowser(undefined,[],{serve})
const groups={
  "characters": [
    "/character/new",
    "/character/{}/edit",
    "/character/{}/memories",
    "/group/new",
    "/import",
    "/character/{}/diary",
    "/character/{}/persona",
    "/character/{}/lore"
  ],
  "daily": [
    "/life",
    "/life/journal",
    "/life/plans",
    "/life/period",
    "/quotes",
    "/life/plant",
    "/life/workout",
    "/life/vocab",
    "/life/wardrobe",
    "/life/todos"
  ],
  "personal": [
    "/me",
    "/me/dressup",
    "/me/glass",
    "/me/ai",
    "/me/ai/new",
    "/me/about",
    "/c/{}/phone",
    "/widget",
    "/widget/{}"
  ]
}
const titles=[
  '建立角色','編輯角色','青杉 的事件簿','建立群聊','從聊天記錄匯入','青杉 的日記','青杉 的性格','世界書',
  '日常','手帳','監督計畫','經期照顧','摘句本','一起養花','健身','背單詞','衣櫥','待辦',
  '我的我','裝扮空間','玻璃實驗室','AI 與語音','選一家 AI','關於與安全',null,'桌面小組件','桌面小組件'
]
page.on('pageerror',e=>errors.push(e.name))
const go=route=>page.evaluate(route=>{location.hash='#'+route},route)
const retry=()=>page.locator('#root .yw-view-state button').first().click()
const matches=async (url,label)=>{
  await page.waitForFunction(([route,word])=>{
    const root=document.querySelector('#root>.app')
    if (location.hash!==route || !root || root.querySelector('.yw-view-state')) return false
    // The previous mall includes the word 寵物, and navigation updates the
    // hash before replacing the page. Require the new view as well.
    if (route==='#/pet' && !root.querySelector('.pet-page')) return false
    if (route.startsWith('#/chat/') && !root.querySelector('.chat-scroll')) return false
    if (route==='#/me' && !root.querySelector('.ywd-list')) return false
    if (route==='#/life/mall' && !root.querySelector('.lv-page')) return false
    if (word!==null) return root.textContent.includes(word)
    // The battery follows the role's day. Compare the actual response for
    // this render, including at a minute boundary or during overnight charging.
    const value=window.phoneReading
    const battery=root.querySelector('.ph-batt')
    return Number.isInteger(value) && value>=0 && value<=100 &&
      battery?.textContent===value+'%' && battery.getAttribute('aria-label')==='電量 '+value+'%'
  },['#'+url,label])
}
await page.addInitScript(()=>{
  if(window!==top)return
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
  sessionStorage.setItem('warmth.intro.session','1')
  const data={'warmth.beta.welcome.v1':1,'warmth.intro.v2':1,'warmth.intro.seen':1,
    'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.lang':'zh-Hant',
    yowen_supabase_auth_v1:JSON.stringify({refresh_token:'fixture',user:{id:'classic_fixture'}}),
    yowen_session:JSON.stringify({id:'classic_fixture',login:'fixture',nick:'測試'})}
  for(const [k,v] of Object.entries(data))localStorage.setItem(k,v)
})
try {
  const url=base+'/index.html?from=intro&skipOnboarding'
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok,null,{timeout:30000})
  assert.deepEqual(requests,[])
  await page.evaluate(async()=>{
    const response=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      name:'青杉',kind:'custom',data:{age:'28',relation:'同事'}
    })})
    if(!response.ok)throw new Error('create character '+response.status)
  })
  await page.waitForTimeout(850)
  standalone=true
  const requested=page.waitForRequest('**/os/classic/personal.mjs')
  await page.goto(url+'#/me/about',{waitUntil:'domcontentloaded'})
  await requested
  assert.deepEqual(requests.splice(0,2).sort(),['renderer.mjs','shell.mjs'],'standalone shell and renderer load before the requested route')
  await page.waitForSelector('#root .yw-view-state[aria-busy=true]')
  await go('/character/new')
  await page.waitForSelector('#root .yw-view-state[role=alert]')
  assert.deepEqual(requests,['personal.mjs','characters.mjs'])
  unblock()
  denied=false
  await retry()
  await matches('/character/new','建立角色')
  const id=await page.evaluate(async()=>{
    const data=await (await fetch('/api/bootstrap')).json()
    return data.characters.find(c=>c.name==='青杉')?.id
  })
  assert.ok(id)
  await page.evaluate(id=>{
    const fetchLocal=window.fetch
    window.fetch=async function(input,init){
      const r=await fetchLocal.call(this,input,init)
      if(new URL(input.url||input,location.href).pathname==='/api/characters/'+encodeURIComponent(id)+'/phone' && r.ok)
        window.phoneReading=(await r.clone().json()).battery
      return r
    }
  },id)
  let i=0
  for(const paths of Object.values(groups)){
    for(const p of paths){
      const route=p.replace('{}',encodeURIComponent(id)), label=titles[i++]
      await go(route)
      try {await matches(route,label)} catch(e){console.log('failed',p,label);throw e}
      if(!process.env.VIEW_STRESS)await page.evaluate(()=>new Promise(resolve=>
        requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      if(p==='/widget/{}')await page.waitForTimeout(120)
      if(p==='/me') {
        const card=page.locator('#root .ywd-list')
        assert.equal(await card.count(),1)
        assert.deepEqual(await card.locator('[data-ywd]').evaluateAll(nodes=>nodes.map(n=>n.dataset.ywd)),['closet','audio','iso'])
        assert.equal(await page.locator('#root .ywd-build').count(),1)
        assert.equal(await page.locator('#root .ywd-build').textContent(),await page.evaluate(()=>'版本 '+document.querySelector('meta[name="yw-build"]').content))
      }else assert.equal(await page.locator('#root .ywd-list').count(),0)
    }
  }
  assert.equal(i,titles.length)
  if(process.env.VIEW_STRESS){
    for(let j=0;j<140;j++){
      const n=j%3
      const path=Object.values(groups)[n][0]
      await go(path)
      await matches(path,titles[[0,8,18][n]])
    }
    console.log('PASS 140 consecutive route changes')
  }
  assert.deepEqual(requests,['personal.mjs','characters.mjs','characters.mjs','daily.mjs'])
  assert.deepEqual(errors,[])
  console.log('PASS',i,'classic routes, cold WOS, lazy loading, late resolution and explicit retry')

  await seedClassicSocial(page)
  await go('/feed/me')
  await page.waitForSelector('#root .yw-view-state[role=alert]')
  offlineSocial=false
  await retry()
  await verifyClassicSocial(page,go,matches)
  assert.deepEqual(requests.slice(4),['social.mjs','social.mjs'])
  assert.deepEqual(errors,[])
  // Exercise the deferred routes using the real local role and conversation.
  const cid=await page.evaluate(async id=>{
    const data=await (await fetch('/api/conversations')).json()
    return (Array.isArray(data)?data:data.conversations).find(c=>c.type==='direct'&&c.members.includes(id))?.id
  },id)
  assert.ok(cid)
  const who=encodeURIComponent(id), conversation=encodeURIComponent(cid)
  const stack=[
    ['profile', [['/character/'+who,'青杉'],['/story','主線劇情']]],
    ['market', [['/life/wallet','虛擬錢包'],['/life/mall','商城']]],
    ['pet', [['/pet','寵物']]],
    ['services', [['/me/mcp','外部服務'],['/me/diagnostics','連線診斷']]],
    ['residence', [['/home/'+who,'青杉 的小家'],['/footprints','生活足跡'],['/footprints/'+who,'生活足跡']]],
    ['chat', [['/chat/'+conversation,'青杉']]]
  ]
  const later=requests.length, downloaded=[]
  for(const [name,routes] of stack){
    downloaded.push(name+'.mjs')
    for(const [path,title] of routes) {
      await go(path)
      await matches(path,title)
      assert.equal(await page.locator('#root .ywd-list').count(),0)
      assert.deepEqual(requests.slice(later),downloaded)
    }
  }
  // Warm reentry must keep the instance and account. View switches must
  // neither re-import these groups nor activate diagnosis or paid services.
  for(const [,routes] of stack.slice().reverse()){
    const [path,title]=routes[0]
    await go(path)
    await matches(path,title)
  }
  assert.deepEqual(requests.slice(later),downloaded)
  assert.deepEqual(errors,[])
  console.log('PASS deferred chat, profile, stories, wallet, mall, services, pet, home and footprints on cold and warm entry')
  // Inject a view-only rendering fault in a separate page. Recovery must
  // not reload the session or reconstruct the app around it.
  inject=true
  await page.addInitScript(()=>{window.interruptJournal=true})
  await page.goto(url+'#/life/journal',{waitUntil:'domcontentloaded'})
  await page.waitForSelector('#root .yw-view-state[role=alert]')
  assert.match(await page.locator('#root .yw-view-state').textContent(),/顯示中斷/)
  await page.evaluate(()=>{window.localMarker=37;window.interruptJournal=false})
  await retry()
  await matches('/life/journal','手帳')
  assert.equal(await page.evaluate(()=>window.localMarker),37)
  assert.deepEqual(errors,[])
  console.log('PASS a failed page is isolated and can recover in place')
} finally {
  unblock()
  await context.close()
  await browser.close()
  srv.close()
}
