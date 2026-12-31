// Use the actual shell and local documents. No external accounts or app actions.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_multitask',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const dialog=page.locator('dialog.wos-sw');
  const top=()=>page.evaluate(()=>WarmthOS.current);
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  const launch=async (url,name=url.split('.')[0])=>{
    await settle();
    await page.evaluate(u=>WarmthOS.nav(u),url);
    await page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
    await settle();
  };
  const park=async name=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.locator('.wos-win.warm[data-page='+name+']').waitFor({state:'attached'});
    await settle();
  };
  const bar=page.locator('.wos-win.top .wos-homebar');
  // Synthetic pointer paths let us exercise interruption states on both engines.
  const trace=(steps,type='touch')=>bar.evaluate((bar,{steps,type})=>{
    // PointerEvent client coordinates stay in viewport space even when the bar scales.
    if(steps[0][0]==='down')bar._fingerOrigin=bar.getBoundingClientRect();
    const r=bar._fingerOrigin, x=r.x+r.width/2, y=r.y+r.height/2;
    for(const [name,dx=0,dy=0,extra] of steps){
      if(name==='blur'||name==='resize'){window.dispatchEvent(new Event(name));continue;}
      bar.dispatchEvent(new PointerEvent('pointer'+name,{bubbles:true,cancelable:true,
        pointerType:type,pointerId:47,isPrimary:true,clientX:x+dx,clientY:y+dy,...extra}));
    }
  },{steps,type});
  await launch('Notes.dc.html');
  await park('Notes');
  await launch('Album.html');
  const missing=async()=>{
    await settle();
    await page.waitForTimeout(377);
    assert.equal(await dialog.count(),0,'cancelled gesture left no deferred switcher');
    assert.equal(await top(),'Album');
  };
  const lift=()=>trace([['down'],['move',2,-102]]);
  // Simulate a delayed paint. A hold timeout may run ahead of the final
  // input sample when the shell is busy. Release or retract before the
  // next paint, then allow queued callbacks to resume in their usual order.
  for (const raised of [true,false]) {
    const result=await bar.evaluate(async(bar,raised)=>{
      const {requestAnimationFrame:raf,cancelAnimationFrame:caf}=window;
      const pending=new Map();
      let next=-1;
      const box=bar.getBoundingClientRect();
      const send=(name,dy=0)=>bar.dispatchEvent(new PointerEvent('pointer'+name,
        {bubbles:true,pointerType:'touch',pointerId:78,isPrimary:true,
          clientX:box.x+box.width/2,clientY:box.y+box.height/2+dy}));
      try {
        window.requestAnimationFrame=fn=>{pending.set(next,fn);return next--;};
        window.cancelAnimationFrame=id=>{if(!pending.delete(id))caf.call(window,id);};
        send('down');
        if(raised)send('move',-100);
        await new Promise(done=>setTimeout(done,raised?384:494));
        const live=!!document.querySelector('.wos-moving');
        if(raised)send('move',-8);
        send('cancel');
        return {live,opened:!!document.querySelector('dialog.wos-sw')};
      } finally {
        window.requestAnimationFrame=raf;
        window.cancelAnimationFrame=caf;
        for(const fn of pending.values())raf.call(window,fn);
      }
    },raised);
    assert.deepEqual(result,{live:raised,opened:false},'a blocked frame is not a pause');
    await missing();
  }
  // The release must belong to the cancelled interaction even when a
  // preference is restored before the finger comes up.
  await lift();
  await page.evaluate(()=>{if(!top.WarmthMotion.save({gestures:false}) || !top.WarmthMotion.save({gestures:true}))throw Error('motion setting');});
  await trace([['up',2,-126]]);
  await missing();
  const chip=page.locator('.wos-win.top .wos-recents');
  for (const interruption of ['motion','blur','resize','other']) {
    await chip.evaluate((chip,interruption)=>{
      const box=chip.getBoundingClientRect();
      const send=(type,dy,id=64)=>chip.dispatchEvent(new PointerEvent('pointer'+type,
        {bubbles:true, pointerType:'touch', isPrimary:id===64, pointerId:id, clientX:box.x+5, clientY:box.y+4+dy}));
      send('down',0);
      send('move',-116);
      if(interruption==='motion'){if(!top.WarmthMotion.save({gestures:false}) || !top.WarmthMotion.save({gestures:true}))throw Error('motion setting');}
      else if(interruption==='other')send('down',0,65);
      else dispatchEvent(new Event(interruption));
      send('up',-131);
      chip.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
    },interruption);
    await missing();
  }
  for(const name of ['blur','resize','cancel','down']){
    await lift();
    if(name==='down')await trace([['move',1,-9],['up',1,-7]]);
    else await trace([[name],['up',2,-102]]);
    await missing();
  }
  await trace([['down'],['move',4,-119],['up',3,-6]]);
  await missing();
  const close=async()=>{
    await dialog.waitFor({timeout:5000});
    await settle();
    assert.equal(await top(),'Album','holding a swipe must not pop the app');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'detached'});
    await missing();
    assert.equal(await page.locator('.wos-win.top').evaluate(el=>el.style.transform||el.style.clipPath||el.style.willChange),'');
    assert.equal(await page.locator('.wos-win.top').evaluate(el=>el.inert),false);
  };
  await lift();
  await trace([['move',-2,-106]]);
  await close();
  await trace([['up',-2,-106]]);
  // Real pointer capture: lift outside the bar, pause, release over the picker.
  const r=await bar.boundingBox(), x=r.x+r.width/2, y=r.y+r.height/2;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x-3,y-131,{steps:5});
  await dialog.waitFor({timeout:5000});
  await page.mouse.up();
  await close();
  if(browser.browserType().name()==='chromium'){
    const client=await page.context().newCDPSession(page);
    try {
      const touch=(type,dy)=>client.send('Input.dispatchTouchEvent',{type,
        touchPoints:dy===null?[]:[{x,y:y+dy}]});
      await touch('touchStart',0);
      await touch('touchMove',-87);
      await touch('touchMove',-145);
      await dialog.waitFor({timeout:5000});
      await touch('touchEnd',null);
      await close();
    }finally{await client.detach();}
  }
  await trace([['down'],['move',5,-125],['up',5,-131]]);
  await settle();
  await page.waitForTimeout(429);
  assert.equal(await top(),'Home','releasing without a pause goes home');
  assert.equal(await dialog.count(),0);
  assert.deepEqual(errors,[]);
  console.log('✓ upward pause, immediate release, pointer capture, cancellation and recovery');
}finally{
  await browser.close();
  srv.close();
}
