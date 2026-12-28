// Verify the Home signal against actual controls and a real touch, not a
// synthetic call to WarmthOS.open. The interactive desktop cannot be exposed
// before the layout adapter (including one asynchronous hold) has run.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser({width:390,height:820},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function firstTouch(gate,restored){
  const url=base+'/index.html?from=intro';
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.firstHome,null,{timeout:45000});
  const ready=await page.evaluate(()=>firstHome);
  assert.deepEqual(ready,{instance:true,adapter:true,released:true,fit:true,icon:true,gated:gate,restored});
  const home=page.frameLocator('.wos-win.top.ready[data-page="Home"] iframe').first();
  if(!restored){
    // Save the reversed dock through Home itself. On the next visit even
    // the first ready event must see Chat to the right of Music.
    await home.locator('.wos-fit').first().evaluate(root=>{
      const app=root.ownerDocument.defaultView.WOS.instance();
      app.saveLay({...app.state.L,dock:app.state.L.dock.slice().reverse()});
    });
  }
  await home.locator('[data-app=chat] .app:visible').first().tap();
  await page.locator('.wos-win.top.ready[data-page="Main"]').waitFor();
  assert.equal(await page.locator('.wos-win[data-page="Main"]').count(),1);
  assert.deepEqual(errors,[]);
  console.log('✓ Home fit, adapters, first tap → Main',{gate,restored});
}
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    document.addEventListener('wos:home-ready',()=>{
      const frame=document.querySelector('.wos-win.ready[data-page="Home"] iframe');
      const home=frame?.contentWindow;
      const doc=frame?.contentDocument;
      const left=id=>doc?.querySelector('[data-app='+id+'] .app')?.getBoundingClientRect().left;
      window.firstHome={
        restored:left('chat')>left('music'),
        instance:!!home?.WOS?.instance(),adapter:!!home?.WOS?.instance()?.WT?.flow,
        released:!home?.probePending,gated:!!home?.probeAdapter,
        fit:!!doc?.querySelector('.wos-fit'),icon:!!doc?.querySelector('[data-app=chat] .app')
      };
    },{once:true});
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_first_touch',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await firstTouch(false,false);
  await firstTouch(false,true);
  // Chromium can reuse the initial about:blank window. Add the dependency
  // to the real adapter script only on the second visit.
  await page.route(base+'/os/adapters.js',async route=>{
    const response=await route.fetch();
    const body=await response.text();
    await route.fulfill({response,body:body+'\n;('+delayedLayout.toString()+')();'});
  });
  await firstTouch(true,true);
} finally {
  await browser.close();
  srv.close();
}

function delayedLayout(){
  WOS.adapt('Home',()=>{
    window.probeAdapter=true;
    window.probePending=true;
    // A failed optional dependency must not release a separate pending one.
    WOS.hold(Promise.resolve().then(()=>{throw Error('optional')}));
    Promise.resolve().then(()=>WOS.hold(new Promise(resolve=>{
      setTimeout(()=>{ window.probePending=false; resolve(); },80);
    })));
  });
}
