// Exercise the real Home adapter and IndexedDB. Only local fixture artwork.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true})
const errors=[]
page.setDefaultTimeout(30000)
page.on('pageerror',e=>errors.push(e.name))
try{
  await page.addInitScript(()=>{
    if(window===top){
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
      for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(k,'1')
      sessionStorage.setItem('warmth.intro.session','1')
      localStorage.setItem('warmth.create.auto','off')
      localStorage.setItem('warmth.ui.tone','deep')
      localStorage.setItem('warmth.icons',JSON.stringify({style:'dream'}))
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_icons',login:'local',nick:'測試'}))
      return
    }
    const stats=window.iconStats={scan:0,reads:[],tone:0,tiles:0}
    const S=Storage.prototype,get=S.getItem
    S.getItem=function(key){
      if(key==='warmth.ui.tone')stats.tone++
      return get.apply(this,arguments)
    }
    const select=Element.prototype.querySelectorAll
    Element.prototype.querySelectorAll=function(query){
      if(query==='.tile')stats.tiles++
      return select.apply(this,arguments)
    }
    for(const method of ['get','openCursor','getAll']){
      const orig=IDBObjectStore.prototype[method]
      IDBObjectStore.prototype[method]=function(key){
        if(this.name==='icons'){
          if(method!=='get')stats.scan++
          else stats.reads.push(key)
        }
        return orig.apply(this,arguments)
      }
    }
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady)
  const home=page.frames().find(f=>f.url().includes('/os/Home.dc.html'))
  assert.ok(home)
  await home.waitForFunction(()=>document.querySelector('[data-app] .tile>img.wos-cu'))
  const start=await home.evaluate(async()=>{
    const pause=window.pause=()=>new Promise(r=>setTimeout(r,150))
    await pause()
    window.until=async check=>{
      const end=performance.now()+6000
      while(!check()&&performance.now()<end)await pause()
    }
    const I=WarmthIcons
    const id=window.testIcon=document.querySelector('[data-app] .tile>img.wos-cu').closest('[data-app]').dataset.app
    const input=window.art=fill=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="#'+fill+'" d="M0 0H8V8H0Z"/></svg>')
    const icon=window.icon=()=>document.querySelector('[data-app="'+id+'"] .tile>img.wos-cu')
    const now=window.now=()=>structuredClone(iconStats)
    const initial=now(),initialURL=icon().getAttribute('src')
    await I.images.set('not-on-my-desktop',input('123456'))
    await I.images.set(id,input('4400aa'))
    const cfg=I.load()
    cfg.apps[id]={mode:'image',v:1}
    cfg.apps['not-on-my-desktop']={mode:'image',v:1}
    if(!I.save(cfg))throw Error('config write')
    const expected=I.url(id,cfg,{[id]:input('4400aa')})
    window.firstURL=expected
    return {id,initial,original:initialURL===expected}
  })
  assert.ok(!start.original)
  await home.waitForFunction(()=>icon()?.getAttribute('src')===firstURL&&icon().naturalWidth>0)
  const result=await home.evaluate(async()=>{
    const id=testIcon,I=WarmthIcons,cfg=I.load()
    const expected=I.url(id,cfg,{[id]:art('dd3300')})
    if(expected.length!==firstURL.length||expected===firstURL)throw Error('expected same size artwork')
    await I.images.set(id,art('dd3300'))
    cfg.apps[id].v=2
    if(!I.save(cfg))throw Error('config write')
    await until(()=>icon()?.getAttribute('src')===expected)
    const replaced=icon()?.getAttribute('src')===expected
    const old=iconStats.tiles
    const parent=icon().closest('[data-app]').parentElement
    const badge=document.createElement('span')
    for(let i=0;i<15;i++){parent.appendChild(badge);badge.remove()}
    await pause()
    return {replaced,after:now(),unrelated:iconStats.tiles-old}
  })
  assert.ok(start.initial.tone<20,'read a whole palette for each icon')
  assert.equal(start.initial.scan,0)
  assert.equal(result.after.scan,0)
  assert.ok(result.replaced,'equal length replacement was ignored')
  assert.equal(result.unrelated,0,'unrelated DOM changes repainted the desktop')
  assert.ok(result.after.reads.length>=2&&result.after.reads.every(id=>id===start.id))
  // Hold a real read after its transaction completes. A later config
  // and picture must win even if the old promise resolves last.
  await home.evaluate(async()=>{
    const I=WarmthIcons,id=testIcon
    const read=I.images.selected
    window.pick=async (color,v)=>{
      const cfg=I.load()
      await I.images.set(id,art(color))
      cfg.apps[id].v=v
      window.wanted=I.url(id,cfg,{[id]:art(color)})
      if(!I.save(cfg))throw Error('config write')
    }
    I.images.selected=async ids=>{
      I.images.selected=read
      const data=await read.call(I.images,ids)
      await new Promise(resolve=>{window.releaseOld=resolve})
      return data
    }
    await pick('33aa11',3)
  })
  await home.waitForFunction(()=>!!window.releaseOld)
  await home.evaluate(()=>pick('ccbbee',4))
  await home.waitForFunction(()=>icon()?.getAttribute('src')===wanted)
  await home.evaluate(async()=>{releaseOld();await pause()})
  assert.ok(await home.evaluate(()=>icon().getAttribute('src')===wanted))
  // Cover the Home window via real navigation. Do not paint or fetch while
  // another application owns the screen.
  await page.evaluate(()=>WarmthOS.nav('Album.html'))
  await page.locator('.wos-win.top.ready[data-page=Album] iframe').waitFor()
  await home.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'))
  const hidden=await home.evaluate(async()=>{
    const initial=now()
    await pick('558811',5)
    await pause()
    return {reads:iconStats.reads.length-initial.reads.length,tiles:iconStats.tiles-initial.tiles}
  })
  assert.deepEqual(hidden,{reads:0,tiles:0})
  await page.evaluate(()=>WarmthOS.home())
  await home.waitForFunction(()=>icon()?.getAttribute('src')===wanted)
  // A temporary read failure must not erase the file. Restore it on return.
  await home.evaluate(async()=>{
    const I=WarmthIcons,read=I.images.selected
    I.images.selected=()=>{I.images.selected=read;window.missed=true;return Promise.reject(new Error('test unavailable'))}
    await pick('ff4499',6)
  })
  await home.waitForFunction(()=>window.missed)
  await home.evaluate(()=>pause())
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'))
  await page.evaluate(()=>WarmthOS.nav('Album.html'))
  await home.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'))
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'))
  await page.evaluate(()=>WarmthOS.home())
  await home.waitForFunction(()=>icon()?.getAttribute('src')===wanted)
  const end=await home.evaluate(async()=>{
    const I=WarmthIcons,id=testIcon,cfg=I.load()
    await I.images.del(id)
    delete cfg.apps[id]
    if(!I.save(cfg))throw Error('remove failed')
    const wanted=I.url(id,cfg,{})
    await until(()=>icon()?.getAttribute('src')===wanted)
    const isDefault=icon().getAttribute('src')===I.url(id,cfg,{})
    const counts=now()
    const all=await I.images.all()
    return {counts,isDefault,kept:all['not-on-my-desktop']===art('123456'),gone:!all[id]}
  })
  assert.ok(end.isDefault&&end.kept&&end.gone)
  assert.equal(end.counts.scan,0)
  assert.ok(end.counts.reads.every(id=>id===start.id))
  const colors=[]
  for(const k of ['sakura','mint','graphite','deep','auto']){
    await page.evaluate(k=>localStorage.setItem('warmth.ui.tone',k),k)
    await home.waitForFunction(k=>localStorage.getItem('warmth.ui.tone')===k&&
      icon()?.getAttribute('src')===WarmthIcons.url(testIcon),k)
    colors.push(await home.evaluate(()=>icon().getAttribute('src')))
  }
  assert.notEqual(colors[0],colors[1])
  assert.notEqual(colors[2],colors[3])
  console.log(JSON.stringify({start,result,hidden,end}))
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}
