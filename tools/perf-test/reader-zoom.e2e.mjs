// Check the actual onboarding frame. Browser magnification must not act
// like an onscreen keyboard or swallow the photo viewer's own gestures.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser({width:390,height:820},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_reader_zoom',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await enter();
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}

const gesturePolicy=selector=>{
  const el=document.querySelector(selector);
  if(!el)throw Error('missing '+selector);
  const blocked=[];
  for(let p=el;p;p=p.parentElement){
    const action=getComputedStyle(p).touchAction||'auto';
    if(!/pinch-zoom|manipulation|auto/.test(action))blocked.push([p.tagName,p.id,action]);
  }
  for(const name of ['gesturestart','gesturechange']){
    if(!el.dispatchEvent(new Event(name,{bubbles:true,cancelable:true})))blocked.push(name);
  }
  return blocked;
};
try {
  await boot();
  assert.doesNotMatch(await page.locator('meta[name=viewport]').getAttribute('content'),/maximum-scale|user-scalable=no/i);
  assert.ok(await page.evaluate(()=>YWTutorial.startChat({restart:true})));
  await page.locator('.wos-win.top.ready[data-page=FirstChat]').waitFor();
  const frame=page.frames().find(f=>f.url().includes('FirstChat.dc'));
  await frame.locator('#msglist').waitFor();
  assert.deepEqual(await page.evaluate(gesturePolicy,'#wos-layer'),[]);
  assert.deepEqual(await frame.evaluate(gesturePolicy,'#msglist'),[]);
  const inspect=()=>page.evaluate(()=>{
    const css=getComputedStyle(document.documentElement);
    const host=document.querySelector('.wos-win.top iframe');
    return {top:parseFloat(css.getPropertyValue('--wos-app-top')),
      height:host.getBoundingClientRect().height,scale:visualViewport.scale,
      width:host.getBoundingClientRect().width,topOffset:visualViewport.offsetTop};
  });
  const start=await inspect();
  if(browser.browserType().name()==='chromium'){
    const c=await page.context().newCDPSession(page);
    // Drive two physical contact points apart. A programmatic page-scale
    // change would bypass touch-action on the message list and its ancestors.
    const points=d=>[1,2].map(id=>({id,x:187+(id===1?-d:d),y:380,radiusX:3,radiusY:3}));
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(45)});
    for(let d=51;d<=111;d+=6){
      await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(d)});
      await page.waitForTimeout(16);
    }
    await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(()=>visualViewport.scale>1.25&&document.documentElement.classList.contains('wos-magnified'));
    const zoomed=await inspect();
    console.log('Touch pinch over first chat',start,zoomed);
    assert.ok(Math.abs(zoomed.height-start.height)<=2&&Math.abs(zoomed.width-start.width)<=2);
    assert.equal(zoomed.top,0);
    await c.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
    await page.waitForFunction(()=>visualViewport.scale===1&&!document.documentElement.classList.contains('wos-magnified'));
    await c.detach();
  }
  // WebKit in CI does not expose OS gestures. Exercise the visual-viewport
  // notifications separately from the real Chromium pinch above.
  const samples=await page.evaluate(()=>{
    const vv=window.visualViewport,css=document.documentElement.style,height=innerHeight;
    const signal=(scale,h,offset)=>{
      for(const [name,value] of Object.entries({scale,height:h,offsetTop:offset}))
        Object.defineProperty(vv,name,{configurable:true,value});
      vv.dispatchEvent(new Event('resize'));
      vv.dispatchEvent(new Event('scroll'));
      return [parseFloat(css.getPropertyValue('--wos-app-h')),parseFloat(css.getPropertyValue('--wos-app-top'))];
    };
    const out=[signal(2,height/2,145),signal(1,height-265,27),signal(1,height,0)];
    for(const name of ['scale','height','offsetTop'])delete vv[name];
    vv.dispatchEvent(new Event('resize'));
    return {height,out};
  });
  const {height,out}=samples;
  assert.deepEqual(out,[[height,0],[height-265,27],[height,0]]);
  await page.addScriptTag({url:base+'/os/pinch-view.js'});
  assert.deepEqual(await page.evaluate(()=>{
    const stage=document.createElement('div'),img=document.createElement('div');
    stage.style.cssText='position:fixed;inset:0;touch-action:none';
    stage.append(img);document.body.append(stage);
    const viewer=YWPinch.attach(stage,img,{zoom:true});
    const blocked=()=>['gesturestart','gesturechange'].map(type=>!img.dispatchEvent(new Event(type,{cancelable:true,bubbles:true})));
    const during=blocked();
    img.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:-165,clientX:100,clientY:120}));
    const magnified=viewer.scale>1;
    viewer.destroy();
    const after=blocked();
    stage.remove();
    return {during,after,magnified};
  }),{during:[true,true],after:[false,false],magnified:true});
  await frame.locator('.cr-send').first().tap();
  await frame.locator('.cr-list').getByText('你好！',{exact:true}).first().waitFor();
  assert.deepEqual(errors,[]);
  console.log('✓ Native reader gestures, keyboard resize, photo zoom isolation and cleanup');
} finally {
  await browser.close();
  srv.close();
}
