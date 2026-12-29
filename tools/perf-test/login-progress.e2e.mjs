// Hold the real entry module below and auth restoration separately. Count
// actual identity MutationObserver deliveries after the desktop opens.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
let release
const blocked=new Promise(ok=>{release=ok})
const {page,srv,base,browser}=await localBrowser({width:320,height:630},[],{
  async serve(req,res,path){
    if(path.endsWith('index.app.js'))await blocked
    if(path.endsWith('gate-only.html')){
      res.writeHead(200,{'content-type':'text/html; charset=utf-8'})
      res.end('<!doctype html><body><div id="root"></div></body>')
      return true
    }
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try {
  await page.addInitScript(()=>{
    if(window!==top||location.pathname.includes('gate-only'))return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.lang':'zh-Hant',
      'warmth.beta.welcome.v1':'1','warmth.create.auto':'off','warmth.guide.offer.v1':'1',
      yowen_session:JSON.stringify({id:'u_local',login:'fixture',nick:'測試'})
    }))localStorage.setItem(k,v)
    window.counts={bindings:0,deliveries:0}
    const Native=window.MutationObserver
    window.MutationObserver=class extends Native {
      constructor(cb) {
        const id=document.currentScript?.src?.includes('/yowen-id.js')
        if(id)counts.bindings++
        super(id?function(...a){counts.deliveries++;return cb.apply(this,a)}:cb)
      }
    }
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'commit'})
  await page.waitForSelector('#wos-start-wait',{state:'visible',timeout:5000})
  for(const [width,height] of [[320,630],[670,320]]) {
    await page.setViewportSize({width,height})
    // On rotation WebKit updates innerHeight before it lays out fixed content.
    await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h&&
      matchMedia('(max-height: 460px)').matches===(h<=460)&&
      document.documentElement.clientWidth===w&&document.documentElement.clientHeight===h,
      [width,height],{timeout:4000,polling:50})
    await page.waitForFunction(([w,h])=>{
      const n=document.getElementById('wos-start-wait')
      const [body,box,top,size,vw,vh]=[document.body.clientWidth,n.offsetWidth,n.offsetTop,
        getComputedStyle(n).fontSize,visualViewport.width,visualViewport.height]
      return vw===w&&vh===h&&body===w&&box===Math.min(w,380)&&top<h&&size===(w===320?'14px':'13px')
    },[width,height],{timeout:4000,polling:60})
    const data=await page.evaluate(()=>{
      const note=document.querySelector('#wos-start-wait')
      const box=note.getBoundingClientRect()
      return [box.top>=0&&box.bottom<=innerHeight&&note.scrollWidth<=note.clientWidth,
        note.textContent,note.getAttribute('role'),!!window.YowenID,getComputedStyle(note).opacity,box.toJSON()]
    })
    assert.equal(data[0],true,JSON.stringify(data[5]))
    assert.equal(data[4],'1')
    assert.match(data[1],/載入/)
    assert.doesNotMatch(data[1],/fixture|u_local|測試/)
    assert.equal(data[2],'status')
    assert.equal(data[3],false)
  }
  release()
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible&&
    !document.querySelector('#wos-start-wait,.yid-gate,#wos-splash')&&YowenID.session().id==='u_local',null,{timeout:45000})
  const result=await page.evaluate(async()=>{
    const start=counts.deliveries
    const probe=document.createElement('div')
    document.body.appendChild(probe)
    for(let i=0;i<240;i++){
      probe.textContent=String(i)
      await Promise.resolve()
    }
    probe.remove()
    await Promise.resolve()
    return {created:counts.bindings,deliveries:counts.deliveries-start}
  })
  console.log('Identity watchers after sign-in',result)
  assert.ok(result.created>=1)
  assert.equal(result.deliveries,0)

  await page.goto(base+'/gate-only.html')
  await page.evaluate(()=>{
    window.YOWEN_AUTH_CONFIG={provider:'supabase'}
    window.YOWEN_GATE_URL='/intro/'
    window.YowenSupabaseAuth={create:()=>({
      restore:()=>new Promise(ok=>{window.finish=()=>ok({id:'test',login:'local@example.test'})}),
      subscribe:async()=>{}
    })}
  })
  await page.addScriptTag({url:base+'/yowen-id.js'})
  await page.waitForSelector('.yid-gate .yid-wait',{timeout:3000})
  assert.equal(await page.evaluate(()=>!!YowenID.session().id),false)
  await page.evaluate(()=>finish())
  await page.waitForFunction(()=>YowenID.session()?.id==='test'&&!document.querySelector('.yid-gate'))
  assert.deepEqual(errors,[])
  console.log('✓ delayed script and restore, portrait and landscape, no observer during 240 post-login mutations')
} finally {
  release()
  await browser.close()
  srv.close()
}
