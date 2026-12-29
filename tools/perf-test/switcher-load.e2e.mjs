// Use the actual shell and local documents. No external accounts or app actions.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try{
  const requests={css:0,js:0};
  let allow,started;
  const hold=new Promise(done=>allow=done),loading=new Promise(done=>started=done);
  await page.route(/\/os\/app-switcher\.(js|css)(\?|$)/,async route=>{
    const type=new URL(route.request().url()).pathname.split('.').pop();
    const n=++requests[type];
    if(type==='css' && n===1)return route.fulfill({status:503,contentType:'text/plain',body:'unavailable'});
    if(type==='css' && n===2){started();await hold;}
    return route.continue();
  });
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'fast',preload:true}));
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
  const menu=async()=>{
    await settle();
    await page.locator('.wos-win.top .wos-recents').tap();
    await dialog.waitFor();
  };
  const app=name=>dialog.locator('.wos-sw-card[data-page='+name+']');
  const count=n=>page.waitForFunction(n=>document.querySelectorAll('dialog.wos-sw .wos-sw-card').length===n,n);
  await page.waitForTimeout(4400); // past the previous idle warm-up timer
  const bundled=await page.evaluate(()=>[...document.styleSheets].some(s=>{
    if(!s.href?.endsWith('/warmth-os.css'))return false;
    return [...s.cssRules].some(r=>r.selectorText==='dialog.wos-sw');
  }));
  console.log('first desktop',JSON.stringify({requests,bundled}));
  assert.equal(bundled,false);
  assert.deepEqual(requests,{css:0,js:0});
  await launch('Notes.dc.html');
  assert.deepEqual(requests,{css:0,js:0});
  const open=()=>page.evaluate(()=>Promise.all([WarmthOS.switcher(),WarmthOS.switcher(),WarmthOS.switcher()]));
  assert.deepEqual(await open(),[false,false,false]);
  assert.equal(await dialog.count(),0,'never expose unstyled controls');
  assert.deepEqual(requests,{css:1,js:1});
  const pending=open();
  await Promise.race([loading,pending.then(()=>{throw Error('loaded before stylesheet')})]);
  assert.equal(await dialog.count(),0);
  await launch('Album.html');
  allow();
  assert.deepEqual(await pending,[false,false,false],'late answer ignored after navigation');
  assert.equal(await dialog.count(),0);
  assert.equal((await open()).filter(Boolean).length,1);
  await count(2);
  await dialog.waitFor();
  assert.equal(await dialog.evaluate(d=>getComputedStyle(d).zIndex),'9000');
  assert.equal(await page.locator('link[href*="app-switcher.css"]').count(),1);
  assert.equal(await page.locator('script[src*="app-switcher.js"]').count(),1);
  assert.deepEqual(requests,{css:2,js:1});
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.equal(await top(),'Album');
  assert.deepEqual(errors,[]);
  console.log('✓ no switcher on launch, one in-flight pair, CSS-only retry, late navigation and one mounted dialog');
}finally{
  await browser.close();
  srv.close();
}
