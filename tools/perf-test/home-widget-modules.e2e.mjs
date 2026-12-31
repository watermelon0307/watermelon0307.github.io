// Only placed, visible desktop widgets may start a renderer or subscribe.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[];
page.setDefaultTimeout(40000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
const files=[];
let failures=2;
await page.route(/\/(nocturne|agenda)-widget\.js(?:\?.*)?$/,route=>{
  const name=new URL(route.request().url()).pathname.split('/').at(-1);
  files.push(name);
  if(failures && name==='agenda-widget.js'){
    failures--;
    return route.abort();
  }
  return route.continue();
});
try {
  // Count placement reads independently of the minute-boundary refresh.
  // Keep timers running so renderer loads/retries still exercise real delays.
  const now=new Date();
  now.setSeconds(3, 0);
  await page.clock.setFixedTime(now);
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.home.widgets',JSON.stringify({v:1,seq:1,list:[]}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_widget',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  await home.waitForFunction(()=>!!window.WOS?.instance()?.tick);
  await home.waitForFunction(()=>WOS.instance().homeVisible());
  console.log('Unused downloads', files);
  assert.deepEqual(files,[]);
  await home.evaluate(()=>{
    const api=WOS.api;
    window.previewCount=0;
    WOS.api=function(path,...args){
      if(path==='/api/core/widgets?preview=1')window.previewCount++;
      return api.call(this,path,...args);
    };
  });
  const cover=on=>home.evaluate(on=>{
    document.documentElement.classList.toggle('wos-covered',on);
    document.dispatchEvent(new Event(on?'wos:covered':'wos:uncovered'));
  },on);
  const add=k=>home.evaluate(k=>WOS.instance().wAdd(k,'s'),k);
  const rm=k=>home.evaluate(k=>{
    const inst=WOS.instance();
    inst.wRm(inst.state.wl.find(w=>w.k===k).id);
  },k);
  const count=()=>home.evaluate(()=>window.previewCount);
  await cover(true);
  await add('agenda');
  await home.waitForFunction(()=>!!document.querySelector('.wag[data-ag]:not(x-dc *)'));
  assert.deepEqual(files,[]);
  await cover(false);
  await home.waitForFunction(()=>WOS.instance()._widgetModules?.some(m=>m.retry));
  assert.equal(await count(),0);
  assert.deepEqual(files,['agenda-widget.js','agenda-widget.js']);
  await home.evaluate(()=>window.dispatchEvent(new Event('online')));
  await home.waitForFunction(()=>document.querySelector('.wag-in [data-ag-ask]'));
  assert.deepEqual(files,['agenda-widget.js','agenda-widget.js','agenda-widget.js']);
  assert.equal(await count(),1);
  await cover(true);
  await add('nocturne');
  await home.waitForFunction(()=>document.querySelector('.wnc[data-nc]:not(x-dc *)'));
  assert.equal(files.length,3);
  await cover(false);
  await home.waitForFunction(()=>document.querySelector('.wnc-in') && window.previewCount>=2);
  assert.equal(await count(),2);
  for(const k of ['agenda','nocturne']){
    await rm(k);
    await home.waitForFunction(k=>!WOS.instance().state.wl.some(w=>w.k===k),k);
  }
  await cover(true);
  await cover(false);
  await home.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{key:'warmth.local.widget-view.test'})));
  await page.waitForTimeout(260);
  assert.equal(await count(),2);
  await add('agenda');
  await home.waitForFunction(()=>WOS.instance().state.wl.some(w=>w.k==='agenda'));
  await add('nocturne');
  await home.waitForFunction(()=>document.querySelector('.wnc-in') && document.querySelector('.wag-in [data-ag-ask]'));
  assert.equal(await count(),3);
  assert.deepEqual(files,['agenda-widget.js','agenda-widget.js','agenda-widget.js','nocturne-widget.js']);
  console.log('PASS placed widgets, failed request retry, consent, cover, removal and reuse');
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
