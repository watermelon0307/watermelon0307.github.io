// Real local app, model adapter and official billing interceptor. Loopback only.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {browser,srv,base,page}=await localBrowser({width:390,height:844})
const calls=[],errors=[]
page.on('pageerror',err=>errors.push(err.message))
try {
  await page.addInitScript(()=>{
    if (window!==top) return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({supabaseUrl:location.origin}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(key,'1')
    localStorage.setItem('warmth.ost','{"on":false}')
    localStorage.setItem('warmth.create.auto','off')
    localStorage.setItem('yowen_session',JSON.stringify({id:'fixture',login:'guest',nick:'旅行'}))
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token:'test',user:{id:'fixture'}}))
  })
  await page.route('**/functions/v1/llm/**',async route=>{
    const req=route.request()
    if (!req.url().endsWith('/chat/completions'))return route.fulfill({json:{}})
    const data=req.postDataJSON()
    calls.push([req.headers(),data])
    const packet={choices:[{index:0,delta:{content:'海浪很輕。'},finish_reason:'stop'}]}
    return route.fulfill({headers:{
      'cache-control':'no-store','x-warmth-cat':'chat','x-warmth-used':'2','x-warmth-limit':'5',
      'x-warmth-cost':'1','x-warmth-rc':'100','content-type':'text/event-stream; charset=utf-8'
    },body:'data: '+JSON.stringify(packet)+'\n\ndata: [DONE]\n\n: warmth-rc 31 969\n\n'})
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.YWVecMemApp?.llm&&window.YWLen&&window.WarmthOS?.homeReady,null,{timeout:45000})
  const result=await page.evaluate(async()=>{
    const config={kind:'openai',name:'收據測試',baseUrl:location.origin+'/functions/v1/llm/v1',
      apiKey:'local-fixture',model:'warmth-binary',makeDefault:true}
    const saved=await fetch('/api/providers',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(config)})
    if(!saved.ok)throw Error('configuration '+saved.status+' '+(await saved.text()).slice(0,70))
    const model=YWVecMemApp.llm.ywGet0()
    const text=await model.stream({system:'試讀',context:'',messages:[{role:'user',content:'海浪'}],
      maxTokens:48,purpose:'chat',fast:true,mock:{kind:'chat'},ywWid:'t_fixture~2',
      ywLen:'daily',ywConversation:'room-local-only'},()=>{},{})
    return {text,amount:YWLen.chargeFor('room-local-only','t_fixture',2)}
  })
  assert.equal(calls.length,1)
  assert.equal(JSON.stringify(calls).includes('room-local-only'),false)
  assert.equal(calls[0][1].warmth.id,'t_fixture~2')
  assert.equal(result.text,'海浪很輕。')
  assert.equal(result.amount,31)
  assert.deepEqual(errors,[])
  console.log('PASS local model adapter through official receipt, no private room id sent')
} finally {
  await browser.close()
  srv.close()
}
