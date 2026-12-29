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
  const bar=page.locator('.wos-win.top .wos-homebar');
  // Synthetic pointer paths let us exercise interruption states on both engines.
  const trace=(steps,type='touch')=>bar.evaluate((bar,{steps,type})=>{
    const r=bar.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
    for(const [name,dx=0,dy=0,extra] of steps){
      if(name==='blur'||name==='resize'){window.dispatchEvent(new Event(name));continue;}
      bar.dispatchEvent(new PointerEvent('pointer'+name,{bubbles:true,cancelable:true,
        pointerType:type,pointerId:47,isPrimary:true,clientX:x+dx,clientY:y+dy,...extra}));
    }
  },{steps,type});
  await launch('Album.html');
  const count=()=>page.evaluate(()=>document.querySelector('.wos-win[data-page=Album] iframe').contentWindow.__barClicks);
  await page.evaluate(()=>{
    const f=document.querySelector('.wos-win.top iframe').contentWindow;
    const btn=f.document.createElement('button');
    btn.textContent='驗證點擊';
    f.__barClicks=0;
    btn.addEventListener('click',()=>f.__barClicks++);
    btn.style.cssText='position:fixed;z-index:2147483647;inset:0;width:100%;height:100%';
    f.document.body.append(btn);
  });
  // A tap still reaches the app control under the bar. A drag is NEVER a tap.
  await bar.tap();
  assert.equal(await count(),1,'tap reaches the underlying control once');
  const observed={};
  const paths={
    horizontal:[['move',55],['up',55]],
    reverse:[['move',-28,3],['move',-1,0],['up',-1]],
    fast:[['up',27]],
    downward:[['move',0,14],['up',0,14]],
    cancelled:[['cancel'],['up']],
    resize:[['resize'],['up']],
    blur:[['blur'],['up']],
    second:[['down',5,0,{pointerId:48,isPrimary:false}],['up']],
  };
  for(const [name,path] of Object.entries(paths)){
    const before=await count();
    await trace([['down'],...path]);
    await settle();
    observed[name]=await count()-before;
  }
  assert.deepEqual(observed,Object.fromEntries(Object.keys(paths).map(k=>[k,0])));
  await trace([['down',0,0,{button:2}],['up',0,0,{button:2}]],'mouse');
  await settle();
  assert.equal(await top(),'Album','right click must not close an app');
  await trace([['down'],['move',5,-80],['blur'],['up',5,-110]]);
  await settle();
  assert.equal(await top(),'Album','a cancelled lift returns to the app');
  await trace([['down'],['move',3,-4],['up',3,-4]]);
  assert.equal(await count(),2,'a small amount of jitter stays a tap');
  // Exercise real touch pointer capture in Chromium too, including leaving the strip.
  if(browser.browserType().name()==='chromium'){
    const client=await page.context().newCDPSession(page);
    try {
      const r=await bar.boundingBox();
      const move=(type,dx)=>client.send('Input.dispatchTouchEvent',{type,
        touchPoints:dx===null?[]:[{x:r.x+r.width/2+dx,y:r.y+r.height/2}]});
      await move('touchStart',0);
      await move('touchMove',66);
      await move('touchMove',119);
      await move('touchEnd',null);
      await settle();
      assert.equal(await count(),2,'real finger released off the bar cannot trigger a button');
      assert.equal(await top(),'Album');
    }finally{await client.detach();}
  }
  await trace([['down'],['move',5,-82],['up',5,-112]]);
  await settle();
  assert.equal(await top(),'Home','vertical swipe still returns to the desktop');
  assert.deepEqual(errors,[]);
  console.log('✓ home bar gestures cannot click through on drag, cancel, multi-touch or blur');
}finally{
  await browser.close();
  srv.close();
}
