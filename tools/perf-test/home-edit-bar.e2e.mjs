// Hit testing across real edit actions and repeated changes of orientation.
// No production network, account, model or external storage.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const kit=process.env.CHECK_WEBKIT==='1';
const {page,browser,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.name));

try {
  const locale=process.env.BAR_LOCALE||'zh-Hant'
  await page.addInitScript(locale=>localStorage.setItem('warmth.lang',locale),locale)
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    if(sessionStorage.getItem('fixture-launcher'))return;
    sessionStorage.setItem('fixture-launcher','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      'warmth.home.duo':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'desk_fixture',login:'fixture',nick:'測試'}),
      'warmth.home.widgets':JSON.stringify({v:1,seq:7,list:[
        {id:'w5',k:'clock',sz:'s',p:0},{id:'w6',k:'note',sz:'s',p:0,c:{text:'初稿'}}]})
    }))localStorage.setItem(key,value);
  });
  page.setDefaultTimeout(20000);
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible);
    const frame=page.frames().find(f=>f.url().includes('/Home.dc.html'));
    assert.ok(frame);
    await frame.waitForFunction(()=>window.WOS?.instance()?.canHoldMenu && document.querySelector('#hmroot'));
    return frame;
  }
  const home=await open();
  await home.evaluate(scale=>{
    const i=WOS.instance();
    const turn=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if (scale) document.documentElement.style.setProperty('--wk-text-scale',scale);
    const desk=window.testDesk={i,turn,dockFrames:0,dockErrors:[]};
    // Catch a delayed second slide on the first frame, before the editor settles.
    const center=el=>{
      const r=el.getBoundingClientRect()
      return r.left+r.width/2
    }
    window.addEventListener('resize',()=>requestAnimationFrame(()=>{
      const tray=document.querySelector('[data-guide-dock]')
      const items=Array.from(document.querySelectorAll('#hmdock [data-app]'))
      desk.dockFrames++
      if (!tray || items.length!==4){
        desk.dockErrors.push({width:innerWidth,items:items.length,tray:!!tray})
        return
      }
      const offset=items.reduce((n,t)=>n+center(t),0)/items.length-center(tray)
      const drift=center(tray)-center(document.querySelector('#hmroot'))
      if (Math.abs(offset)>1.5 || Math.abs(drift)>1) desk.dockErrors.push({width:innerWidth,offset,drift})
    }))
  },process.env.BAR_SCALE)
  const btn=home.locator('#hm-pages')
  const sizes=[[390,844],[320,568],[568,320],[812,375],[1024,768],[375,667],[360,640]]
  const start=await home.evaluate(()=>testDesk.i.deskImage(testDesk.i.state))
  await home.evaluate(()=>testDesk.i.setState({edit:true}))
  const issues=[]
  for (const [w,h] of sizes) {
    await page.setViewportSize({width:w,height:h})
    await home.waitForFunction(([width,height])=>{
      if (innerWidth!==width || innerHeight!==height) return false
      const bar=document.querySelector('.hm-edit')
      if (!bar || getComputedStyle(bar).opacity!=='1' || getComputedStyle(bar).visibility!=='visible') return false
      if (bar.getAnimations().some(a=>a.playState==='running')) return false
      const de=document.documentElement.style
      const side=parseFloat(de.getPropertyValue('--wos-s'))<.64 && parseFloat(de.getPropertyValue('--wos-x'))>=85
      return !bar.showPopover || side===bar.hasAttribute('popover')
    },[w,h],{timeout:8000})
    await home.evaluate(()=>testDesk.turn())
    const shape=await home.evaluate(()=>{
      const bar=document.querySelector('.hm-edit'),s=getComputedStyle(bar)
      const boxes=Array.from(bar.querySelectorAll('button'),el=>{
        const r=el.getBoundingClientRect()
        const mid=el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
        const safe=[9,r.width-9].every(x=>[9,r.height-9].every(y=>el.contains(document.elementFromPoint(r.left+x,r.top+y))))
        return [r.left,r.top,r.width,r.height].map(n=>Math.round(n*10)/10).concat(mid,safe,el.scrollWidth-el.clientWidth)
      })
      return {size:[innerWidth,innerHeight],boxes,mode:s.flexDirection,scale:document.documentElement.style.getPropertyValue('--wos-s')}
    })
    if(process.env.BAR_SHOT) console.log('Edited',w,h,JSON.stringify(shape))
    if (process.env.BAR_SHOT && [568,320,1024].includes(w)) await page.screenshot({
      path:process.env.BAR_SHOT+'-'+locale+(kit?'wk':'cr')+w+'.png',scale:'css'})
    const [vw,vh]=shape.size
    if (shape.boxes.length!==3 || shape.boxes.some(([x,y,width,height,mid,hit,extra])=>width<44||height<44||
         x<0||y<0||x+width>vw+.2||y+height>vh+.2||!mid||!hit||extra>0)){
      issues.push(shape)
      continue
    }
    assert.equal(await home.locator('.hm-edit #hm-pages, .addt, .pgd').count(),0)
    assert.equal(await btn.locator('[data-current]').count(),1)
    assert.ok(await btn.evaluate(b=>{
      const r=b.getBoundingClientRect()
      const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return r.height>=44 && r.width>=44 && b.contains(hit) && b.closest('[data-nog]')
        && b.getAttribute('aria-label')===testDesk.i.homeText('桌面分頁')
    }),'page dots stay usable after rotation '+w+'×'+h)
    if (w===568 || w===320 || w===1024){
      await btn.tap({timeout:3900})
      const panel=home.locator('.dk-pages')
      await panel.waitFor({timeout:6000})
      assert.equal(await home.locator('.hm-edit[popover]:visible').count(),0)
      assert.equal(await panel.evaluate(el=>el.querySelector('.dk-page-list').clientHeight>=100),true)
      await panel.locator('.wk-round').tap()
      await panel.waitFor({state:'detached'})
      assert.ok(await btn.isVisible())
    }
  }
  // Draw one focus ring on the capsule. Its larger touch target extends
  // into the gap next to the Dock and must not get a second outline.
  await btn.focus()
  await page.keyboard.press('ArrowDown')
  assert.ok(await btn.evaluate(b=>b.matches(':focus-visible') &&
    getComputedStyle(b).outlineStyle==='none' &&
    parseFloat(getComputedStyle(b.firstElementChild).outlineWidth)>=2))
  await home.locator('.hm-edit .ebd').tap()
  await home.waitForFunction(()=>!testDesk.i.state.edit)
  assert.equal(await home.locator('.hm-edit[popover], #hm-pages').count(),0)
  await home.locator('.pgd[aria-current]').nth(1).tap()
  await home.waitForFunction(()=>testDesk.i.state.page===1)
  assert.equal(await home.locator('.dk-pages').count(),0)
  assert.equal(await home.evaluate(()=>testDesk.i.deskImage(testDesk.i.state)),start)
  assert.ok(await home.evaluate(()=>testDesk.dockFrames)>=sizes.length-1)
  assert.deepEqual(await home.evaluate(()=>testDesk.dockErrors),[],'Dock icons and tray stay aligned from the first frame of rotation')
  assert.deepEqual(issues,[])
  assert.deepEqual(errors,[])
  console.log('✓ Editor survives repeated rotation and tablet splits. Controls reach 44 CSS pixels without a layout write.')
}finally{ await browser.close();srv.close() }
