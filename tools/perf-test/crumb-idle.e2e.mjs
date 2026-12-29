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
    const set=window.setTimeout, clear=window.clearTimeout, interval=window.setInterval;
    const pending=window.pendingCrumb=new Set();
    window.periodicBack=0;
    window.setInterval=function(fn,ms,...args){
      if (/lookCrumb|crumbClash/.test(String(fn))) window.periodicBack++;
      return interval(fn,ms,...args);
    };
    window.setTimeout=function(fn,ms,...args){
      if (fn?.name!=='probeCrumb') return set(fn,ms,...args);
      const id=set(()=>{pending.delete(id);fn(...args);},ms);
      pending.add(id);
      return id;
    };
    window.clearTimeout=function(id){pending.delete(id);clear(id);};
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
  assert.deepEqual(await page.evaluate(()=>[periodicBack,pendingCrumb.size]),[0,0]);
  await launch('Settings.dc.html');
  const settings=page.frameLocator('.wos-win.top iframe');
  await settings.locator('.me-exit').first().waitFor({state:'attached'});
  await page.waitForFunction(()=>!pendingCrumb.size);
  assert.equal(await page.locator('.wos-win.top .wos-crumb').isHidden(),true);
  assert.equal(await top(),'Settings');
  // Same-frame navigation. Simulate a page that initially lacks its own
  // return control, then exposes it when its opening animation finishes.
  await page.evaluate(()=>{
    const w=document.querySelector('.wos-win.top iframe').contentWindow;
    w.fakeBack=false;
    w.backChecks=0;
    w.WOS.hasBack=()=>{w.backChecks++;return w.fakeBack;};
    const surface=w.document.createElement('div');
    surface.id='empty-surface';
    surface.style.cssText='position:fixed;inset:0;z-index:2147483646';
    w.document.body.append(surface);
    WarmthOS.navStart(w);
    WarmthOS.screenReady('Settings','',w);
  });
  await page.waitForFunction(()=>document.querySelector('.wos-win.top iframe')?.contentWindow.backChecks>=2);
  const active=()=>page.evaluate(()=>pendingCrumb.size);
  assert.equal(await active(),1);
  await page.evaluate(()=>{
    const w=document.querySelector('.wos-win.top iframe').contentWindow;
    const cover=w.document.createElement('button');
    cover.id='cover-test';
    cover.style.cssText='position:fixed;inset:0;z-index:2147483647';
    w.document.body.append(cover);
  });
  const key=page.locator('.wos-win.top .wos-crumb');
  await key.waitFor({state:'hidden'});
  await page.evaluate(()=>document.querySelector('.wos-win.top iframe').contentDocument.getElementById('cover-test').remove());
  await key.waitFor({state:'visible'});
  const child=on=>page.evaluate(v=>WarmthOS.subCrumb(document.querySelector('.wos-win.top iframe').contentWindow,false,v),on);
  await child(true);
  assert.equal(await active(),0);
  await key.waitFor({state:'hidden'});
  await child(false);
  assert.equal(await active(),1);
  await key.waitFor({state:'visible'});
  const hide=on=>page.evaluate(v=>{
    if (v) Object.defineProperty(document,'hidden',{value:true,configurable:true});
    else delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  },on);
  await hide(true);
  assert.equal(await active(),0);
  await hide(false);
  assert.equal(await active(),1);
  await launch('Link.dc.html');
  await page.waitForFunction(()=>!pendingCrumb.size);
  await page.evaluate(()=>WarmthOS.back());
  await page.waitForFunction(()=>WarmthOS.current==='Settings' && pendingCrumb.size===1);
  await page.evaluate(()=>{document.querySelector('.wos-win.top iframe').contentWindow.fakeBack=true;});
  await key.waitFor({state:'hidden'});
  await page.waitForFunction(()=>!pendingCrumb.size);
  assert.deepEqual(errors,[]);
  console.log('✓ Home and native back do not poll. One fallback yields to overlapping controls, stops on cover and resumes when needed.');
}finally{
  await browser.close();
  srv.close();
}
