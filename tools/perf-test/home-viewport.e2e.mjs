// Real first desktop, in a disposable, offline-only test browser.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {localBrowser} from '../check/browser-fixture.mjs'
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8')
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{
  async serve(req,res,path,type) {
    if(path!=='os/lib/dc-runtime.js' && path!=='os/bridge.js')return
    const code=path.endsWith('bridge.js')?
      read(path).replace('bg = getComputedStyle(root).backgroundColor',
        'bg = (++window.__sampleMargins, getComputedStyle(root).backgroundColor)'):
      read(path).replace('function pn(e,n){','function pn(e,n){window.__compiled++;')
    res.writeHead(200,{'content-type':type})
    res.end(code)
    return true
  }
})
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try {
  await page.addInitScript(()=>{
    window.__sampleMargins=window.__compiled=0
    if(top!==self)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.livewall':'off',
      'warmth.ost':'{"on":false}', yowen_session:JSON.stringify({id:'u_first',login:'tester',nick:'測試'})
    })) localStorage.setItem(key,value)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&WarmthOS.homeReady&&WarmthOS.visible,null,{timeout:40000})
  const home=page.frames().find(frame=>frame.url().includes('Home.dc.html'))
  const state=()=>home.evaluate(()=>{
    const root=document.querySelector('.wos-fit[data-wos-root=Home]')
    const r=root.getBoundingClientRect()
    return {width:innerWidth,height:innerHeight,compiled:window.__compiled,margins:window.__sampleMargins,
      phone:getComputedStyle(root).backgroundColor,
      side:document.documentElement.style.getPropertyValue('--wos-bg'),
      xs:r.left,xe:r.right,end:r.bottom,buttons:root.querySelectorAll('button').length}
  })
  const first=await state()
  console.log('Phone desktop',first)
  assert.equal(first.margins,0)
  assert.ok(first.compiled>0&&first.compiled<840)
  assert.ok(first.buttons>0)
  assert.ok(Math.abs(first.xs)<1&&Math.abs(first.xe-first.width)<1)
  assert.ok(Math.abs(first.end-first.height)<1)
  // Expose side margins by rotating to a wide, two-page desktop. Switching
  // back must restore the original layout without remounting Home.
  await page.setViewportSize({width:1180,height:820})
  await home.waitForFunction(()=>innerWidth>1000&&window.__sampleMargins>0)
  const side=async(wash,count)=>{
    await home.waitForFunction(({wash,count})=>{
      const h=document.documentElement
      const sides=document.querySelectorAll('#hmside > div > i')
      return h.hasAttribute('data-home-wash')===wash && sides.length===count &&
        (!count || sides[0].parentElement.classList.contains('wash')===wash)
    },{wash,count})
    if(!count)return
    const state=await home.evaluate(()=>{
      const el=document.querySelector('#hmside>div')
      const r=document.querySelector('.wos-fit[data-wos-root=Home]').getBoundingClientRect()
      const bounds=[...el.children].map(n=>n.getBoundingClientRect())
      return {fx:getComputedStyle(el).filter,overdraw:[document.body,document.documentElement].some(
        n=>getComputedStyle(n).backgroundImage!=='none'),edges:[bounds[0].right-r.left,bounds.at(-1).left-r.right],
        pics:el.querySelectorAll('[style*="wallpaper-check"]').length}
    })
    assert.ok(state.edges.every(d=>Math.abs(d)<1.5))
    if(wash){
      assert.equal(state.fx,'none')
      assert.equal(state.overdraw,false)
      assert.equal(state.pics,0)
    }else{
      assert.ok(state.fx.includes('blur('))
      assert.equal(state.pics,3)
    }
  }
  await side(true,2)
  await home.evaluate(()=>{
    const inst=WOS.instance()
    inst.setState({wall:{id:'photo',bg:'url("data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 id=%22wallpaper-check%22/%3E") center / cover no-repeat',blur:6,dim:18,orb:false}})
  })
  await side(false,3)
  await home.evaluate(()=>{const h=WOS.instance();h.setState({wall:h.wallPreset('wp0')})})
  await side(true,2)
  await home.evaluate(()=>{const h=WOS.instance();h.setState({wall:h.wallPreset('mist')})})
  await side(true,2)
  const wide=await state()
  console.log('Wide desktop',wide)
  assert.ok(wide.xs>1)
  // React rewrites this class when the wallpaper or edit state changes.
  // There must never be a 390px frame or a stale scale on a two-page desktop.
  const edited=await home.evaluate(async()=>{
    const root=document.querySelector('[data-wos-root=Home]')
    const home=WOS.instance(),r=root.getBoundingClientRect()
    root.classList.remove('wos-fit')
    await Promise.resolve()
    const point=home.loc({clientX:r.left+r.width*.75,clientY:r.top+r.width*.25})
    const after=root.getBoundingClientRect()
    return {fit:root.matches('.wos-fit'),x:point.x,y:point.y,width:after.width}
  })
  assert.equal(edited.fit,true)
  assert.ok(Math.abs(edited.width-(wide.xe-wide.xs))<1)
  assert.ok(Math.abs(edited.x-585)<1&&Math.abs(edited.y-195)<1)
  assert.ok(Math.abs(wide.width-wide.xe-wide.xs)<1.5)
  if(wide.phone!=='rgba(0, 0, 0, 0)')assert.ok(wide.side)
  await page.setViewportSize({width:390,height:844})
  await home.waitForFunction(()=>innerWidth===390&&document.querySelector('.wos-fit').getBoundingClientRect().left<1)
  await side(false,0)
  const final=await state()
  assert.equal(final.width,first.width)
  assert.equal(final.height,first.height)
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}
