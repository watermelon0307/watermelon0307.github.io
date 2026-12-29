// Load the actual home, including the bootstrap route that registers the
// service worker. Exercise a transient failure on a server without HEAD.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
let down=true;
const visits=[],errors=[];
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',persistentWebKit:true,
  serve(req,res,path){
    if(path!=='sw.js')return false;
    visits.push([req.method,down]);
    if(req.method==='HEAD'||down){
      res.writeHead(req.method==='HEAD'?405:503,{'cache-control':'no-store'}).end();
      return true;
    }
    return false;
  }
});
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_sw',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok);
  // A failed installation must never block a usable local database.
  await page.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>!!r));
  await page.waitForFunction(()=>document.readyState==='complete');
  assert.ok(visits.length,'initial registration not attempted');
  down=false;
  await context.setOffline(true);
  await page.waitForFunction(()=>navigator.onLine===false);
  await context.setOffline(false);
  await page.waitForFunction(()=>navigator.onLine);
  const controlled=await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:12000}).then(()=>true,()=>false);
  console.log('Request lifecycle',JSON.stringify({controlled,visits}));
  assert.equal(controlled,true);
  assert.equal(await page.evaluate(async()=>{
    const tasks=Array.from({length:25},()=>__yuwenLocal.ensureWorker());
    const ready=await Promise.all(tasks);
    return ready.every(r=>r?.active?.state==='activated' && r===ready[0]);
  }),true);
  assert.deepEqual(visits,[['GET',true],['GET',false]]);
  assert.deepEqual(errors,[]);
  console.log('✓ Boot survives 503. A real offline/online transition recovers the worker once, without reloading.');
}finally{
  await context.close();await browser.close();srv.close();
}
