// Use a disposable profile. A lost desktop script must not reload the page,
// open another database, or cause an unrelated request to be reissued.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from './browser-fixture.mjs'

const shell='warmth-os.js', hud='os/chat-hud.js', tools='os/chat-tools.js', link='os/link-api.js'
let fault='',counts
const tracked=new Set([shell,hud,tools,link,'yw-tutorial.js','yw-lock.js','index.app.js'])
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{
  async serve(req,res,path,type){
    if (!tracked.has(path)) return
    const n=(counts.get(path)||0)+1
    counts.set(path,n)
    const headers={'content-type':type,'cache-control':'no-store'}
    if (n===1 && (path===shell && ['lost','corrupt','batch','repeat'].includes(fault) ||
        path===link && ['batch','isolated'].includes(fault) || path===tools && fault==='batch')) {
      res.writeHead(503,headers).end('Unavailable')
      return true
    }
    const bytes=await readFile(new URL('../../'+path,import.meta.url))
    if(n===2 && path===shell){
      assert.match(req.url,/\?v=[a-f0-9]{20}$/)
      if(fault==='corrupt'){
        const bad=Buffer.alloc(bytes.length,32)
        bad.write('window.badDesktop=true;')
        res.writeHead(200,headers).end(bad)
        return true
      }
      if(fault==='repeat'){
        res.writeHead(503,headers).end('Unavailable')
        return true
      }
    }
    res.writeHead(200,headers).end(bytes)
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push([fault,e.name,e.message.slice(0,90)]))
try {
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,value] of Object.entries({
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'u_reopen',login:'local',nick:'測試'})
    }))localStorage.setItem(key,value)
    window.bootCount=window.entryLoads=0
    document.addEventListener('load',event=>{
      const t=event.target
      if(t?.localName==='script' && t.src && new URL(t.src).pathname==='/index.app.js')window.entryLoads++
    },true)
    window.addEventListener('warmth:startup-ready',()=>window.bootCount++)
  })
  for(const name of ['normal','lost','isolated','batch','corrupt','repeat','restored']){
    fault=name
    counts=new Map()
    const stuck=name==='corrupt'||name==='repeat'
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(stuck=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db &&
      (stuck ? document.querySelector('#wos-reload') : window.WarmthOS?.homeReady &&
        WarmthOS.visible && window.WarmthChatHUD && window.WarmthExtras && window.WarmthLink),stuck,{timeout:30000})
    await page.waitForLoadState('load')
    const state=await page.evaluate(()=>({
      count:window.bootCount,entry:window.entryLoads, shell:!!window.WarmthOS, bad:!!window.badDesktop,
      reload:document.querySelectorAll('#wos-reload').length, owner:window.YWIdn?.isCurrent?.(),
      value:YWVecMemApp.db.getSetting('desktop_repair',null)
    }))
    assert.deepEqual(state,{count:1,entry:1,shell:!stuck,bad:false,reload:Number(stuck),owner:true,
      value:name==='normal'?null:'離線保留'})
    for(const f of tracked){
      // WebKit can retain a modulepreload between navigations. Verify the
      // actual script load and startup above, plus no duplicate transfer.
      if(f==='index.app.js' && name!=='normal' && !counts.has(f))continue
      const retry=[shell,hud,tools].includes(f) && ['lost','batch','corrupt','repeat'].includes(name) ||
        f===link && ['batch','isolated'].includes(name)
      assert.equal(counts.get(f),retry?2:1,name+' '+f)
    }
    if(name==='normal')await page.evaluate(async()=>{
      YWVecMemApp.db.setSetting('desktop_repair','離線保留')
      await __yuwenLocal.flush()
    })
    console.log('✓',name,JSON.stringify(Object.fromEntries(counts)))
  }
  assert.deepEqual(errors,[])
} catch(error){
  console.error(fault,Object.fromEntries(counts||[]),errors)
  throw error
} finally {await browser.close();srv.close()}
