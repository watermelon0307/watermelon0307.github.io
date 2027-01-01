// Exercise real entry controls on both documents. No credentials, login,
// media, model or write endpoint is used.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {localBrowser} from '../check/browser-fixture.mjs'

const pages=['intro/index.html','os/Abyss.html']
const shared='os/abyss-scene.js'
const src=path=>readFile(new URL('../../'+path,import.meta.url))
const scene=await src(shared)
const report={common:[scene.length,gzipSync(scene).length]}
for(const name of pages){
  const html=await src(name)
  report[name]=[html.length,gzipSync(html).length]
  assert.ok(html.length<325*1024)
  assert.equal(html.includes('function v9('),false)
}
console.log('decoded and gzip bytes',JSON.stringify(report))

let mode,release,requested
const requests=[],failed=[],writes=[]
const {browser,base,page,srv}=await localBrowser({width:320,height:568},[],{
  mobileTouch:true,
  async serve(req,res,path){
    if(req.method!=='GET'||/\.(mp3|m4a|aac|wav|ogg)$/i.test(path)){
      writes.push(path)
      res.writeHead(403).end()
      return true
    }
    if(path.endsWith('.woff2')&&['save','local','slow'].includes(mode))writes.push(path)
    if(path!==shared)return false
    requests.push(path)
    if(mode==='stalled')await new Promise(done=>{release=done;requested()})
    const headers={'Content-Type':'text/javascript','Cache-Control':'no-store'}
    if(mode==='lost')res.writeHead(503,headers).end()
    else if(mode==='altered')res.writeHead(200,headers).end('window.__altered=true;\n'+scene)
    else res.writeHead(200,headers).end(scene)
    return true
  }
})
page.setDefaultTimeout(30000)
page.on('pageerror',e=>failed.push([mode,e.name]))
await page.addInitScript(()=>{
  const m=new URL(location.href).searchParams.get('fixture')
  sessionStorage.removeItem('warmth.intro.session')
  localStorage.setItem('warmth.intro.v3','1')
  localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,intro:'full',theme:'abyss',
    quality:'auto',sound:false,reduce:m==='reduced'}))
  localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:m==='eco'?'eco':'balanced',
    saveData:m==='local',lowMemory:m==='low'}))
  if(m==='slow')Object.defineProperty(navigator,'connection',{value:{effectiveType:'2g'}})
  if(m==='save')Object.defineProperty(navigator,'connection',{value:{saveData:true}})
  if(m==='nogl')Object.defineProperty(window,'WebGL2RenderingContext',{value:undefined})
  else if(!window.WebGL2RenderingContext) Object.defineProperty(window,'WebGL2RenderingContext',{value:function TestGL(){}})
  if(m==='full')Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined})
  const request=window.requestAnimationFrame
  window.animatedFrames=0
  window.requestAnimationFrame=function(callback){
    if(callback.name==='Lc')animatedFrames++
    return request.call(window,callback)
  }
  const get=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(type,...args){
    if(/webgl/i.test(type))return null
    return get.call(this,type,...args)
  }
})
async function state(){
  return page.evaluate(()=>({
    runs:!!window.__ready,
    scene:document.documentElement.dataset.scene,
    pending:!!window.__ywGatePend,altered:!!window.__altered,
    blocked:document.querySelector('#gateSound').innerText.includes('重新載入'),
    theme:JSON.parse(localStorage.getItem('warmth.intro.settings')).theme,
    hidden:document.querySelector('#gate').classList.contains('out')
  }))
}
try{
  for(const doc of pages)for(const kind of ['save','local','slow','eco','low','reduced','nogl','lost','altered','stalled','full']){
    mode=kind
    requests.length=0
    const started=new Promise(done=>{requested=done})
    await page.goto(base+'/'+doc+'?fixture='+kind,{waitUntil:'domcontentloaded'})
    if(mode==='stalled'){
      await Promise.race([started,page.waitForTimeout(4000)])
      assert.equal(typeof release,'function')
      assert.equal((await state()).blocked,false)
      await page.locator('#gateQuiet').tap()
    }
    await page.waitForFunction(()=>window.__ready)
    const info=await state()
    assert.equal(requests.length,['save','local','slow','eco','low','reduced','nogl'].includes(mode)?0:1,mode)
    assert.equal(info.scene,mode==='full'?'ready':'static',mode)
    if(['save','local','slow'].includes(mode)) {
      const view=await page.evaluate(()=>['#gateQuiet','#gateSound'].every(sel=>{
        const el=document.querySelector(sel),r=el.getBoundingClientRect()
        return r.height>=42 && r.left>=-1 && r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1
      }))
      assert.ok(view,mode+' entry controls on system fonts')
    }
    if(!requests.length) assert.equal(await page.evaluate(()=>!!WarmthSceneFonts.ready),false)
    assert.deepEqual([info.runs,info.pending,info.altered,info.blocked,info.theme],[true,false,false,false,'abyss'],mode)
    if(info.scene==='static') assert.equal(await page.evaluate(()=>!!window.__ywCrystalFront),false)
    if(mode==='stalled'){
      assert.ok(info.hidden)
      await page.evaluate(()=>{window.initialEntry=WarmthIntro})
      release()
      release=null
      await page.waitForLoadState('load')
      assert.equal(await page.evaluate(()=>initialEntry===WarmthIntro&&document.documentElement.dataset.scene==='static'),true)
    }else if(mode!=='reduced'){
      await page.locator('#gateQuiet').tap()
      await page.waitForFunction(()=>document.querySelector('#gate').classList.contains('out'))
    }
    const shown=await page.evaluate(()=>[document.getElementById('app').dataset.state,animatedFrames])
    if(info.scene==='static'){
      assert.ok(['welcome','login','auth','desktop'].includes(shown[0]),mode+' needs an immediate destination: '+shown[0])
      assert.equal(shown[1],0,mode+' should not run a scene loop')
      if(doc.startsWith('intro/')){
        assert.equal(shown[0],'auth')
        assert.equal(await page.locator('[data-am="pass"]').count(),1)
      }
    }
    console.log(doc,kind,info.scene,requests.length,shown)
  }
  assert.deepEqual(failed,[])
  assert.deepEqual(writes,[])
}finally{release?.();await browser.close();srv.close()}
