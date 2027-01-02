// Real Weather and Home, isolated local account. No location or external weather requests.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {page,browser,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true})
const errors=[]
page.on('pageerror',error=>errors.push(error.name))
try {
  page.setDefaultTimeout(45000)
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    if(sessionStorage.getItem('pin-fixture'))return
    sessionStorage.setItem('pin-fixture','1')
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.home.duo':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_testpin',login:'local',nick:'桌面測試'}),
      'warmth.bottle.v1':JSON.stringify({v:1,src:'neon',quality:'2d'}),
      'warmth.home.widgets':JSON.stringify({v:1,seq:4,list:[
        {id:'w1',k:'wx',sz:'s',p:0},{id:'w3',k:'bottle',sz:'s',p:0}
      ]})
    }))localStorage.setItem(key,value)
  })
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible)
    const frame=page.frames().find(f=>f.url().includes('/Home.dc.html'))
    await frame.waitForFunction(()=>window.WOS?.instance()?.__wbt && document.querySelector('#hmroot'))
    await frame.evaluate(()=>{
      const i=WOS.instance(), key='warmth.home.widgets', add='warmth.bottle.addhome'
      const ids=()=>i.state.wl.filter(w=>w.k==='bottle').map(w=>w.id)
      const raw=()=>JSON.parse(localStorage.getItem(key))
      const request=value=>{localStorage.setItem(add,value);window.dispatchEvent(new StorageEvent('storage',{key:add,newValue:value}))}
      const reset=(list,seq=3)=>{
        localStorage.setItem(key,JSON.stringify({v:1,seq,list}))
        if(!i.reloadDesktop())throw Error('unable to reload test layout')
      }
      window.pin={i,key,add,ids,raw,request,reset}
    })
    return frame
  }
  let home=await open()
  const result={}
  result.hidden=await home.evaluate(()=>pin.ids())
  await home.evaluate(()=>WOS.go('Weather.html'))
  const weather=await (await page.waitForSelector('.wos-win.top[data-page="Weather"] iframe')).contentFrame()
  const add=weather.locator('#wx-home')
  await add.waitFor()
  // An expired or replaced profile cannot ask the current desktop to install a tile.
  result.revoked=await weather.evaluate(()=>{
    const active=WOS.isCurrentProfile
    try{
      WOS.isCurrentProfile=()=>false
      document.getElementById('wx-home').click()
      return localStorage.getItem('warmth.bottle.addhome')
    }finally{WOS.isCurrentProfile=active}
  })
  await add.tap()
  // Give a wrongly active covered launcher time to process the request.
  await home.evaluate(()=>new Promise(ok=>setTimeout(ok,400)))
  result.underCover=await home.evaluate(()=>pin.ids())
  result.asked=await weather.evaluate(()=>!!localStorage.getItem('warmth.bottle.addhome'))
  await weather.locator('#wx-back').tap()
  await home.waitForFunction(()=>!document.documentElement.matches('.wos-covered,.wos-parked'))
  await home.waitForFunction(()=>!localStorage.getItem(pin.add) && pin.ids().length===1)
  result.on=await home.evaluate(()=>pin.ids())
  home=await open()
  result.reopened=await home.evaluate(()=>pin.ids())
  result.low=await home.evaluate(()=>{
    const {i,ids,reset}=pin
    reset([{id:'w1',k:'wx',p:0,sz:'s'}])
    i.wAdd('bottle','s')
    const before=ids()
    i.reloadDesktop()
    return [before,ids()]
  })
  result.quota=await home.evaluate(async()=>{
    const {i,add,ids,key,raw,request,reset}=pin
    reset([{id:'w1',k:'wx',p:0,sz:'s'}],5)
    const write=Storage.prototype.setItem
    try{
      Storage.prototype.setItem=function(k,value){
        if(k===key || k.endsWith(':'+key))throw new DOMException('Full','QuotaExceededError')
        return write.apply(this,arguments)
      }
      request('12345')
      await new Promise(ok=>setTimeout(ok,500))
      return [i._deskProblem,localStorage.getItem(add),ids(),raw().list.map(w=>w.id)]
    }finally{Storage.prototype.setItem=write}
  })
  // Reopening with the same owner should consume the retained work once.
  home=await open()
  await home.waitForFunction(()=>!localStorage.getItem(pin.add) && pin.ids().length===1)
  result.afterRetry=await home.evaluate(()=>pin.ids())
  await home.evaluate(()=>pin.request('12346'))
  await home.waitForFunction(()=>!localStorage.getItem(pin.add))
  result.once=await home.evaluate(()=>pin.raw().list.map(w=>w.id))
  // Test the small-id case without the weather tile to try the standard
  // insertion path. Leave both legacy IDs reserved after a sparse restore.
  result.mail=await home.evaluate(()=>{
    const {i,reset}=pin
    localStorage.setItem('warmth.market.builtin','["talkpack"]')
    reset([],2)
    i.wAdd('mail','s')
    i.reloadDesktop()
    return i.state.wl.map(w=>[w.k,w.id])
  })
  assert.deepEqual(result,{hidden:[],revoked:null,underCover:[],asked:true,on:['w4'],reopened:['w4'],low:[['w4'],['w4']],quota:['storage','12345',['w5'],['w1']],
    afterRetry:['w5'],once:['w1','w5'],mail:[['mail','w4']]})
  assert.deepEqual(errors,[])
  console.log('✓ Visible owner only, hidden defaults, sparse restores and one durable pin after a failed write.')
}finally{await browser.close();srv.close()}
