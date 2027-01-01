// Inspect the real login screen on loopback without entering credentials.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser(undefined,[],{mobileTouch:true});
const errors=[],unexpected=[];
page.setDefaultTimeout(30000);
page.on('pageerror',err=>errors.push(err.message));
page.on('console',msg=>{
  if(/Unavailable opening theme|Opening failed/.test(msg.text()))errors.push(msg.text().slice(0,160));
});
await context.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(request.resourceType()==='media'||request.method()!=='GET'||/\.(?:mp3|m4a|wav|aac|ogg)$/i.test(url.pathname)){
    unexpected.push(request.resourceType());
    return route.abort();
  }
  return route.fallback();
});
await page.addInitScript(()=>{
  sessionStorage.removeItem('warmth.intro.session');
  localStorage.setItem('warmth.lang','zh-Hant');
  localStorage.setItem('warmth.intro.v3','1');
  localStorage.setItem('warmth.intro.settings',JSON.stringify({
    v:3,theme:'abyss',quality:'low',intro:'full',reduce:false,sound:false
  }));
  Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined});
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args){
    return /webgl/i.test(kind)?null:get.call(this,kind,...args);
  };
});
const gear=page.locator('#gear'), sheet=page.locator('#settings'),close=page.locator('#setClose');
async function opened(){
  await page.waitForFunction(()=>document.querySelector('#settings.open')&&document.activeElement.id==='setClose',null,{timeout:4200});
}
async function closed(){
  await sheet.waitFor({state:'hidden',timeout:3000});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'gear');
}
// The transition timeline can advance more slowly than a Node timer on
// a busy runner. Measure the resting box, then require the same position
// after cancellation. A stuck transform or hidden sheet still fails.
async function atRest(){
  await page.waitForFunction(()=>{
    const sheet=document.querySelector('#settings.open:not([hidden])');
    const card=sheet?.querySelector('.sheet-card');
    return card?.getClientRects().length && getComputedStyle(card).transform==='none' &&
      !card.getAnimations?.().some(a=>a.playState==='running'||a.pending);
  },null,{timeout:3200});
}
// Pause an actual CSS return transition with the panel partway down.
// The next pointer must take the visible box as its origin. Do this
// deterministically, even on a very fast machine.
async function catchReturn(){
  const card=page.locator('.sheet-card'), bar=page.locator('.sheet-head');
  const y0=(await card.boundingBox()).y;
  await card.evaluate(async el=>{
    el.style.transition='none';
    el.style.transform='translate3d(0,78px,0)';
    el.getBoundingClientRect();
    el.style.transition='transform 10s linear';
    el.style.transform='none';
    el.getBoundingClientRect();
    const transition=el.getAnimations().find(a=>a.transitionProperty==='transform');
    if (!transition) throw Error('missing return transition');
    transition.pause();
    transition.currentTime=1000;
  });
  const rect=await bar.boundingBox(), x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  const grabbed=(await card.boundingBox()).y;
  assert.ok(grabbed-y0>50,'fixture must start mid-transition');
  await page.mouse.move(x,y);
  await page.mouse.down();
  try{
    await page.mouse.move(x,y+24,{steps:4});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const dy=(await card.boundingBox()).y-grabbed;
    assert.ok(Math.abs(dy-24)<2,'continued from interrupted position, moved '+dy+'px');
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await atRest();
    assert.ok(Math.abs((await card.boundingBox()).y-y0)<2);
    await page.mouse.move(x,y+170,{steps:3});
  }finally{
    await page.mouse.up();
  }
  await atRest();
  assert.equal(await card.evaluate(el=>el.style.transform+el.style.transition),'');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'setClose');
}
async function gestures(){
  await gear.tap();
  await opened();
  await atRest();
  await catchReturn();
  const bar=page.locator('.sheet-head'), card=page.locator('.sheet-card'), body=page.locator('.sheet-body');
  const rect=await bar.boundingBox(), x=rect.x+rect.width/2, y=rect.y+rect.height/2;
  const initial=(await card.boundingBox()).y;
  const c=browser.browserType().name()==='chromium'?await context.newCDPSession(page):null;
  if(c){
    const gesture=async (dx,dy,end='touchEnd')=>{
      const fire=(type,k)=>c.send('Input.dispatchTouchEvent',{type,
        touchPoints:k==null?[]:[{id:1,x:x+dx*k,y:y+dy*k,radiusX:2,radiusY:2}]});
      await fire('touchStart',0);
      for(let i=1;i<=6;i++){
        await fire('touchMove',i/6);
        await page.waitForTimeout(25);
      }
      const moved=(await card.boundingBox()).y-initial;
      await fire(end);
      return moved;
    };
    assert.ok(Math.abs(await gesture(76,30))<2,'horizontal movement cannot dismiss the panel');
    assert.ok(await gesture(0,120,'touchCancel')>50);
    await atRest();
    assert.ok(Math.abs((await card.boundingBox()).y-initial)<2,'touchcancel springs back');
    assert.ok(await gesture(0,144)>60);
    await c.detach();
  }else{
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x,y+144,{steps:7});
    await page.mouse.up();
  }
  await sheet.waitFor({state:'hidden',timeout:3200});
  assert.ok(!await gear.evaluate(el=>el.inert));
  await gear.tap();
  await opened();
  await atRest();
  await body.evaluate(el=>el.scrollTo(0,180));
  await page.waitForFunction(()=>document.querySelector('.sheet-body').scrollTop>50);
  assert.ok(await sheet.isVisible());
  await close.tap();
  await sheet.waitFor({state:'hidden'});
}
async function exercise(){
  await gear.focus();
  await page.keyboard.press('Enter');
  await opened();
  await page.evaluate(()=>{
    document.querySelector('#setClose').click();
    document.querySelector('#gear').click();
  });
  await page.waitForTimeout(850);
  assert.ok(await sheet.isVisible(),'closing timer must not hide the reopened panel');
  await opened();
  await page.keyboard.press('Shift+Tab');
  assert.ok(await sheet.evaluate(el=>el.contains(document.activeElement)&&document.activeElement.id!=='setClose'));
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'setClose');
  await page.keyboard.press('Escape');
  await closed();
  await gear.tap();
  await opened();
  await close.tap();
  await sheet.waitFor({state:'hidden'});
}
try{
  await page.goto(base+'/intro/index.html?next=%2Fdocs%2Fwarmth-recore.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__ready&&document.querySelector('#app').dataset.state==='gate');
  await exercise();
  assert.ok(await page.locator('#editProfile').isHidden());
  await page.locator('#gateQuiet').tap();
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='intro');
  await page.evaluate(()=>window.WarmthIntro.skip());
  await page.waitForFunction(()=>document.querySelector('#app').dataset.state==='auth');
  await page.setViewportSize({width:568,height:320});
  await page.waitForTimeout(1400);
  await exercise();
  await gestures();
  await page.locator('[data-am="pass"]').tap();
  await page.locator('#pwEmail').waitFor({state:'visible'});
  await page.waitForTimeout(1100);
  await exercise();
  await page.waitForFunction(()=>document.querySelector('#pane-pass.on')&&!document.querySelector('#auth').inert);
  // The embedded OS opening uses the same panel with a different bridge.
  await page.goto(base+'/os/Abyss.html?t=22&view=login',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__ready&&document.querySelector('#app').dataset.state==='login');
  await page.waitForTimeout(1400);
  await exercise();
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
  console.log('opening and login settings',browser.browserType().name(),'focus, quick reopen, Escape, touch and landscape ok');
}finally{
  await browser.close();
  srv.close();
}
