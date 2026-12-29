// Local guest. The fixture blocks external network calls, including model requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {srv,browser,page,base}=await localBrowser();
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.ost','{"on":false}');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  await page.waitForFunction(()=>window.YWQuickHub&&window.YWVecMemApp);

  await page.evaluate(()=>{
    YWQuick.setLocal({pad:'可以選取',padAt:{x:48,y:100}})
    YWQuickHub.open('pad')
  })
  await page.evaluate(()=>document.addEventListener('pointerdown',e=>window.lastPointer=e.pointerId,true))
  const pad=page.locator('.yq-pad')
  const head=pad.locator('header')
  const point=async()=>{
    const r=await pad.boundingBox()
    return [Math.round(r.x),Math.round(r.y)]
  }
  const begin=async()=>{
    const [x,y]=await point()
    await page.mouse.move(x+28,y+22)
    await page.mouse.down()
  }
  assert.deepEqual(await point(),[48,100])
  await begin()
  await page.mouse.move(41,370)
  const measures=await head.evaluate(el=>{
    const p=el.parentElement
    const before=p.getBoundingClientRect()
    let reads=0
    for(const key of ['offsetWidth','offsetHeight','getBoundingClientRect']){
      if(key==='getBoundingClientRect'){
        const rect=p.getBoundingClientRect
        p.getBoundingClientRect=function(){reads++;return rect.call(p)}
      }else{
        const original=Object.getOwnPropertyDescriptor(HTMLElement.prototype,key).get
        Object.defineProperty(p,key,{configurable:true,get(){reads++;return original.call(this)}})
      }
    }
    const id=window.lastPointer
    if(!el.hasPointerCapture(id))throw Error('pointer not captured')
    for(let i=0;i<96;i++)el.dispatchEvent(new PointerEvent('pointermove',{
      pointerId:id,isPrimary:true,clientX:46,clientY:390+i,bubbles:true,buttons:1
    }))
    for(const key of ['offsetWidth','offsetHeight','getBoundingClientRect'])delete p[key]
    return reads
  })
  console.log('layout reads in 96 move events',measures)
  assert.equal(measures,0)
  await page.waitForFunction(()=>document.querySelector('.yq-pad').style.transform.startsWith('translate'))
  await page.mouse.up()
  assert.deepEqual(await point(),[13,348])
  const pinned=await page.evaluate(()=>YWQuick.local().padAt)
  assert.deepEqual(pinned,{x:13,y:348})
  for(const end of ['pointercancel','lostpointercapture','blur']){
    await begin()
    await page.mouse.move(84,151)
    await page.waitForFunction(()=>document.querySelector('.yq-pad').style.transform.startsWith('translate'))
    await head.evaluate((el,end)=>{
      if(end==='blur')return window.dispatchEvent(new Event('blur'))
      el.dispatchEvent(new PointerEvent(end,{pointerId:window.lastPointer,bubbles:true}))
    },end)
    await page.mouse.up()
    assert.deepEqual(await point(),[13,348])
    assert.deepEqual(await page.evaluate(()=>YWQuick.local().padAt),pinned)
  }
  await page.setViewportSize({width:720,height:320})
  await page.waitForFunction(()=>document.querySelector('.yq-pad').getBoundingClientRect().bottom<=innerHeight)
  assert.deepEqual(await page.evaluate(()=>YWQuick.local().padAt),pinned)
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(()=>Math.round(document.querySelector('.yq-pad').getBoundingClientRect().top)===348)
  assert.equal(await pad.locator('textarea').evaluate(t=>{
    t.focus();t.setSelectionRange(0,2);return t.value.slice(t.selectionStart,t.selectionEnd)
  }),'可以')
  await pad.locator('[data-p=x]').click()
  await page.evaluate(()=>YWQuickHub.open('pad'))
  assert.deepEqual(await point(),[13,348])
  assert.deepEqual(errors,[])
  console.log('PASS drag, cancellation, lost capture, resize, selection, persisted position')
}finally{await browser.close();srv.close()}
