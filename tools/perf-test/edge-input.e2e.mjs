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
  const top=()=>page.evaluate(()=>WarmthOS.current);
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  const launch=async (url,name=url.split('.')[0])=>{
    await settle();
    await page.evaluate(u=>WarmthOS.nav(u),url);
    await page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
    await settle();
  };
  const child=page.frameLocator('.wos-win.top[data-page=Main] iframe');
  const edge=page.locator('.wos-win.top .wos-edge');
  const nest=child.locator('.wos-nest');
  const inner=child.locator('.wos-nest-edge');
  const open=async()=>{
    await page.evaluate(()=>document.querySelector('.wos-win.top iframe').contentWindow.WOS.openNested('Moments'));
    await child.locator('.wos-nest.ready.on').waitFor();
  };
  const swipe=(strip,steps)=>strip.evaluate((handle,steps)=>{
    const r=handle.getBoundingClientRect(), x=r.left+4, y=r.top+r.height/2;
    for(const [kind,dx=0,dy=0,extra] of steps){
      if(kind==='resize'||kind==='blur'){window.dispatchEvent(new Event(kind));continue;}
      if(kind==='toggle'){if(!top.WarmthMotion.save({gestures:false}) || !top.WarmthMotion.save({gestures:true}))throw Error('motion setting');continue;}
      handle.dispatchEvent(new PointerEvent(kind==='lost'?'lostpointercapture':'pointer'+kind,
        {bubbles:true,cancelable:true,pointerType:'touch',pointerId:31,isPrimary:true,clientX:x+dx,clientY:y+dy,...extra}));
    }
  },steps);
  const cancel=[
    [['down'],['move',175],['cancel',175]],
    [['down'],['move',175],['lost',175]],
    [['down'],['move',175],['blur'],['up',200]],
    [['down'],['move',175],['resize'],['up',200]],
    [['down'],['move',175],['toggle'],['up',201]],
    [['down'],['move',175],['down',55,11,{isPrimary:false,pointerId:32}],['up',200]],
    [['down',0,0,{button:2,pointerType:'mouse'}],['move',160],['up',160]],
    [['down',0,0,{isPrimary:false}],['move',160],['up',160]],
    [['down'],['move',-12],['move',160],['up',160]],
    [['down'],['move',4,31],['move',166,84],['up',166,84]],
    [['down'],['move',8,6],['move',28,51],['up',176,181]],
    [['down'],['move',14],['up',14]],
    [['down'],['move',231],['move',4],['up',3]],
    [['down'],['move',212],['up',1]]
  ];
  const commit=[['down'],['move',31,5],['move',160,20],['up',171,23]];
  await launch('Main.dc.html');
  await open();
  // Posting an immediate re-open must not let the first close timer hide
  // the new session, or skip cover/uncover for the cached document.
  await page.waitForFunction(()=>document.querySelector('.wos-win.top iframe').contentDocument
    .querySelector('.wos-nest.on.ready')?.getBoundingClientRect().left<1);
  const midway=await nest.evaluate(n=>{
    const fr=n.querySelector('iframe'),child=fr.contentWindow,actions=[];
    for(const name of ['wos:cover','wos:uncover'])child.addEventListener(name,()=>actions.push(name),{once:true});
    WOS.closeNested();
    const inert=fr.inert;
    const slide=n.getAnimations().find(a=>a.transitionProperty==='transform');
    if(slide){
      slide.pause();
      slide.currentTime=slide.effect.getTiming().duration*.23;
    }
    const bounds=n.getBoundingClientRect();
    const x=bounds.left;
    const hit=document.elementFromPoint((x+innerWidth)/2,innerHeight*.5);
    const covered=slide?hit===n:n.style.visibility==='hidden';
    WOS.openNested('Moments');
    const after=n.getBoundingClientRect().left;
    return {actions,inert,covered,restored:!fr.inert && child===fr.contentWindow,sliding:!!slide,x,after};
  });
  assert.deepEqual(midway.actions,['wos:cover','wos:uncover']);
  assert(midway.inert && midway.covered && midway.restored,JSON.stringify(midway));
  if(midway.sliding)assert(midway.x>0 && Math.abs(midway.x-midway.after)<2,JSON.stringify(midway));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top iframe').contentDocument
    .querySelector('.wos-nest.on.ready')?.getBoundingClientRect().left<1);
  assert.equal(await nest.isVisible(),true);
  console.log('Interrupted nested close',midway);
  for(const strip of [inner,edge]){
    for(const path of cancel) {
      await swipe(strip,path);
      await settle();
      assert.equal(await top(),'Main');
      assert.deepEqual(await nest.evaluate(n=>[n.classList.contains('on'),n.classList.contains('drag'),n.style.transform]),
        [true,false,''],'nested '+(strip===inner?'inner':'outer')+' '+JSON.stringify(path));
    }
    await swipe(strip,commit);
    assert.equal(await nest.evaluate(n=>n.classList.contains('on')),false,'one nested layer closed');
    assert.equal(await top(),'Main');
    if(strip===inner)await open();
  }
  // The nested layer may close independently while an edge is moving.
  await open();
  await swipe(edge,[['down'],['move',190]]);
  await page.evaluate(()=>document.querySelector('.wos-win.top iframe').contentWindow.WOS.closeNested());
  await open();
  await swipe(edge,[['up',230]]);
  assert.equal(await nest.evaluate(n=>n.classList.contains('on') && !n.classList.contains('drag')),true,'old swipe cannot close a reopened layer');
  await swipe(inner,commit);
  for(const path of cancel){
    await swipe(edge,path);
    await settle();
    assert.equal(await top(),'Main','shell '+JSON.stringify(path));
    assert.equal(await page.locator('.wos-win.top').evaluate(w=>w.style.transform),'','no residual transform');
  }
  // Drag past the strip, pause, then return before releasing.
  const r=await edge.boundingBox(), x=r.x+4, y=r.y+r.height/2;
  const at=async(dx)=>page.mouse.move(x+dx,y);
  await at(0);await page.mouse.down();await at(111);
  await page.waitForFunction(()=>document.querySelector('.wos-win.top')?.style.transform.includes('111'));
  await at(3);await page.mouse.up();await settle();
  assert.equal(await top(),'Main');
  // A second frame cannot keep drawing the same in-flight drag after cancellation.
  await swipe(edge,[['down'],['move',195],['blur']]);
  await settle();
  assert.equal(await top(),'Main');
  // Switching apps during the drag must release the animation queue without a pointerup.
  await swipe(edge,[['down'],['move',195]]);
  await page.evaluate(()=>WarmthOS.nav('Album.html'));
  await page.locator('.wos-win.top.ready[data-page=Album] iframe').waitFor();
  await settle();
  assert.equal(await top(),'Album');
  // A short fast swipe should still be able to navigate.
  await swipe(edge,[['down'],['move',41,2],['move',58,4],['up',58,5]]);
  await settle();
  assert.equal(await top(),'Main');
  // With no pointer capture the pointer might leave before pointerup.
  await edge.evaluate(h=>{
    h.setPointerCapture=()=>{throw new Error('capture unavailable');};
  });
  await swipe(edge,[['down'],['move',20],['leave',24]]);
  await edge.evaluate(h=>delete h.setPointerCapture);
  await settle();
  assert.equal(await top(),'Main');
  if(browser.browserType().name()==='chromium'){
    const client=await page.context().newCDPSession(page);
    try{
      const touch=(type,dx)=>client.send('Input.dispatchTouchEvent',{type,
        touchPoints:dx===null?[]:[{x:x+dx,y}]});
      await touch('touchStart',0);await touch('touchMove',105);await touch('touchMove',193);
      await touch('touchEnd',null);
    }finally{await client.detach();}
  }else await swipe(edge,commit);
  await settle();
  assert.equal(await top(),'Home');
  // The live-room background gate runs at a committed exit. A cancelled
  // gesture must not suspend a visible room or generate a second join.
  await launch('Angel.html');
  const angel=()=>page.locator('.wos-win.top[data-page=Angel] iframe').evaluate(frame=>{
    const w=frame.contentWindow;
    return {covered:w.document.documentElement.classList.contains('wos-covered'),
      commits:w.__commits};
  });
  await page.locator('.wos-win.top[data-page=Angel] iframe').evaluate(frame=>{
    const w=frame.contentWindow;
    w.__commits=[];
    w.addEventListener('wos:closing',()=>{
      w.__commits.push(w.document.documentElement.classList.contains('wos-covered'));
    });
  });
  await swipe(edge,cancel[0]);
  await settle();
  assert.equal(await top(),'Angel');
  assert.deepEqual(await angel(),{covered:false,commits:[]});
  await swipe(edge,commit);
  await settle();
  assert.equal(await top(),'Home');
  await launch('Angel.html');
  await page.waitForFunction(()=>{
    const el=document.querySelector('.wos-win.top[data-page=Angel] iframe');
    return el && !el.contentDocument.documentElement.classList.contains('wos-covered');
  });
  assert.deepEqual(await angel(),{covered:false,commits:[true]});
  assert.deepEqual(errors,[]);
  console.log('✓ Edge tracking follows a real pointer, cancels interruptions, and returns exactly one layer');
}finally{
  await browser.close();
  srv.close();
}
