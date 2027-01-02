// Home is the only document underneath the boot cover. The outer frame
// can emit "load" even for a network error or a 200 with an empty body.
// An optional phone switcher must not mark such a document ready.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,base,srv}=await localBrowser();
const results=[];
try {
for(const mode of ['empty','abort','hung','parser','react-dom','permanent','untouched','normal']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'zh-TW',serviceWorkers:'block'});
  try{
    const page=await ctx.newPage();
    page.setDefaultTimeout(30000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
    let homes=0,roots=0,switchers=0,release,blocked=0,external=0;
    const held=new Promise(ok=>release=ok);
    await page.addInitScript(()=>{
      if(window!==top)return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(k,'1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('yowen_session',JSON.stringify({id:'home_test',login:'tester',nick:'測試'}));
      sessionStorage.setItem('warmth.intro.session','1');
      window.signals=[];
      document.addEventListener('wos:home-ready',()=>{
        const f=document.querySelector('.wos-win[data-page="Home"] iframe');
        signals.push(!!(f?.contentDocument?.querySelector('.wos-fit')&&f.contentWindow.WOS?.instance()));
      });
    });
    await ctx.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.hostname==='cdn.jsdelivr.net' && /\/react(?:-dom)?@/.test(u.pathname))external++;
      if(u.origin!==base)return route.abort();
      // No visible controls exist yet. Both an empty 200 and a hard
      // dependency failure should retry just the untouched home frame.
      if(homes===1 && (
        (mode==='parser' && u.pathname==='/os/lib/dc-runtime.js') ||
        (mode==='react-dom' && u.pathname==='/os/lib/react-dom.production.min.js')
      )) {
        blocked++;
        return route.fulfill({status:mode==='parser'?200:503,contentType:'text/javascript',
          headers:{'cache-control':'no-store'},body:''});
      }
      if(u.pathname==='/index.html')roots++;
      if(u.pathname==='/os/app-switcher.js')switchers++;
      if(u.pathname==='/os/Home.dc.html'&&req.isNavigationRequest()){
        homes++;
        if(mode==='untouched')
          return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><textarea>未儲存</textarea></body></html>'});
        if(mode==='permanent'||homes===1&&mode==='empty')
          return route.fulfill({status:mode==='permanent'?503:200,contentType:'text/html',body:'<!doctype html><html><body></body></html>'});
        if(homes===1&&mode==='abort')return route.abort('failed');
        if(homes===1&&mode==='hung'){await held;return route.abort().catch(()=>{});}
      }
      return route.continue();
    });
    try{
      await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.WarmthOS?.homeReady||document.getElementById('wos-stuck'),null,{timeout:25000});
      const state=await page.evaluate(()=>({
        editing:document.querySelector('.wos-win[data-page="Home"] iframe')?.contentDocument?.querySelector('textarea')?.value,
        elapsed:Math.round(performance.now()),
        homeState:document.querySelector('.wos-win[data-page="Home"] iframe')?.contentDocument?.readyState,
        ready:WarmthOS.homeReady,signals,actions:document.querySelectorAll('#wos-stuck button').length,
        usable:!!document.querySelector('.wos-win[data-page="Home"] iframe')?.contentDocument?.querySelector('[data-app=chat] .app')
      }));
      const sample={mode,roots,homes,switchers,blocked,external,errors,...state};
      results.push(sample);
      console.log('Home',JSON.stringify(sample));
      if(state.usable&&state.ready){
        const home=page.frameLocator('.wos-win.top.ready[data-page="Home"] iframe').first();
        await home.locator('[data-app=chat] .app:visible').first().tap();
        await page.locator('.wos-win.top.ready[data-page="Main"]').waitFor();
      }
    } finally {release();}
  }finally{await ctx.close();}
}
} finally {await browser.close();srv.close();}
for(const row of results) {
  const editing=row.mode==='untouched',failure=row.mode==='permanent'||editing;
  if(editing)assert.equal(row.editing,'未儲存');
  assert.equal(row.roots,1);
  assert.equal(row.external,0);
  if(row.mode==='parser'||row.mode==='react-dom')assert.ok(row.blocked>0,row.mode);
  assert.deepEqual(row.errors,[]);
  assert.equal(row.homes,editing||row.mode==='normal'?1:2,row.mode);
  assert.equal(row.ready,!failure,JSON.stringify(row));
  assert.equal(row.usable,!failure);
  assert.equal(row.actions,failure?2:0);
  assert.deepEqual(row.signals,failure?[]:[true]);
  if(failure)assert.equal(row.switchers,0);
}
