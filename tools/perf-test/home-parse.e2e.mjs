// Home can parse the rest of its document while an adapter is in flight.
// The raw template must never appear or accept a tap before the app is ready.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser();
const errors=[];
let release;
const held=new Promise(r=>release=r);
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_parse',login:'fixture',nick:'測試'}));
  });
  let requests=0;
  const script=process.env.HOME_HOLD_REACT==='1'?'lib/react-dom.production.min.js':'home-library.js';
  await page.route('**/os/'+script+'*',async route=>{
    // Main requests the same React library after the first effective tap.
    if(!route.request().frame().url().includes('/Home.dc.html'))return route.continue();
    requests++;
    await held;
    return route.continue().catch(()=>{});
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>{
    const doc=document.querySelector('.wos-win[data-page="Home"] iframe')?.contentDocument;
    return !!doc?.querySelector('script[data-dc-script]') && !!doc.querySelector('x-dc');
  },null,{timeout:14500});
  const before=await page.evaluate(()=>{
    const doc=document.querySelector('.wos-win[data-page="Home"] iframe').contentDocument;
    const root=doc.querySelector('x-dc');
    return {
      ready:!!WarmthOS.homeReady,
      visible:root.getClientRects().length,
      hidden:doc.defaultView.getComputedStyle(root).display==='none',
      controls:root.querySelectorAll('input,button,a,img').length,
      source:root.querySelector(':scope > script[type="text/x-dc-template"]')?.textContent.includes('data-wos-root="Home"'),
      runtime:!!doc.getElementById('dc-root')
    };
  });
  assert.deepEqual(before,{ready:false,visible:0,hidden:true,controls:0,source:true,runtime:false});
  release();
  await page.waitForFunction(()=>WarmthOS.homeReady&&!document.querySelector('.wos-moving'));
  const home=page.frameLocator('.wos-win[data-page="Home"] iframe');
  await home.locator('[data-app=chat] .app').first().click({timeout:9500});
  await page.waitForFunction(()=>WarmthOS.current==='Main');
  assert.equal(requests,1);
  assert.deepEqual(errors,[]);
  console.log('PASS delayed Home',script,'inert parsed template, single fetch and first chat tap');
}finally{
  release();
  await browser.close();
  srv.close();
}
