// Exercise real offscreen canvases and album storage on a fresh loopback
// origin. Count actual draw calls (no screenshots or customer photos).
import assert from 'node:assert/strict'
import {localBrowser} from './browser-fixture.mjs'

const {browser,context,page,srv,base}=await localBrowser(undefined,[],{mobileTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const counts=()=>page.evaluate(()=>[draws.snow,draws.fx])
const active=async key=>{
  const start=await counts()
  await page.waitForFunction(([key,n])=>draws[key]>n+1,[key,start[key==='fx'?1:0]])
}
const idle=async(label,hero=true,effect=true)=>{
  await page.waitForTimeout(330)
  const a=await counts()
  await page.waitForTimeout(450)
  const b=await counts()
  const delta=b.map((n,i)=>n-a[i])
  console.log(label,delta)
  if(hero)assert.equal(delta[0],0,label+' hero')
  if(effect)assert.equal(delta[1],0,label+' viewer')
}
const tap=selector=>page.locator(selector).first().evaluate(b=>b.click())
const fire=name=>page.evaluate(name=>dispatchEvent(new CustomEvent(name))&&null,name)
try {
  await page.clock.setFixedTime(new Date('2026-12-14T08:00:00Z'))
  await page.addInitScript(()=>{
    localStorage.setItem('yowen_session',JSON.stringify({id:'album-test'}))
    window.draws={snow:0,fx:0}
    const P=CanvasRenderingContext2D.prototype,clear=P.clearRect
    P.clearRect=function(...args){
      if(this.canvas.classList.contains('snow'))draws.snow++
      if(this.canvas.classList.contains('fx'))draws.fx++
      return clear.call(this,...args)
    }
  })
  await page.goto(base+'/os/Album.html')
  await page.waitForFunction(()=>window.AL?.S.ready)
  await page.evaluate(async()=>{
    const tile=document.createElement('canvas')
    tile.width=32;tile.height=32
    const paint=tile.getContext('2d')
    paint.fillStyle='#65a289'
    paint.fillRect(0,0,32,32)
    const blob=await new Promise(r=>tile.toBlob(r))
    await AL.DB.add(blob,{id:'green',name:'fixture'})
    AL.refresh()
  })
  await active('snow')
  await page.evaluate(()=>{
    const tab=document.querySelector('[data-tab="photos"]')
    tab.appendChild(document.createElement('div')).style.height='2000px'
    tab.scrollTop=1200
  })
  await page.waitForFunction(()=>document.querySelector('.snow').getBoundingClientRect().bottom<0)
  await idle('scrolled')
  await page.evaluate(()=>{document.querySelector('[data-tab="photos"]').scrollTop=0})
  await active('snow')
  await tap('[data-tab="photos"] [data-a="open"]')
  await page.waitForSelector('.vw.on')
  await idle('covered by viewer')
  await tap('.vw.on [data-v="more"]')
  await tap('[data-a="m:fx"]')
  await tap('[data-fx="rain"]')
  await active('fx')
  await idle('foreground effect',true,false)
  await fire('wos:cover')
  await idle('covered by WOS')
  await fire('wos:uncover')
  await active('fx')
  await fire('wos:park')
  await idle('parked')
  await fire('wos:unpark')
  await active('fx')
  await page.emulateMedia({reducedMotion:'reduce'})
  await idle('reduce motion')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await active('fx')
  await page.setViewportSize({width:796,height:398})
  await active('fx')
  assert.ok(await page.locator('.vw.on .fx').evaluate(cv=>
    Math.abs(cv.width-cv.clientWidth*Math.min(2,devicePixelRatio))<=1))
  await tap('.vw.on [data-v="close"]')
  await active('snow')
  await idle('closed viewer',false,true)
  await page.emulateMedia({reducedMotion:'reduce'})
  await idle('reduce motion hero')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await active('snow')
  await tap('[data-a="tab"][data-t="manage"]')
  await idle('new tab')
  await tap('[data-a="tab"][data-t="photos"]')
  await active('snow')
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
  await idle('retired')
  assert.deepEqual(errors,[])
} finally {
  await context.close()
  await browser.close()
  srv.close()
}
