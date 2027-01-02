// Retry through the real service worker, then open the recorder in a
// fresh JavaScript realm with the network unavailable. No production data.
import assert from 'node:assert/strict';
import {localBrowser,goOffline,waitForPageState} from '../check/browser-fixture.mjs';
const requests=[];
let fail=false;
const {browser,page,context,base,srv}=await localBrowser(undefined,[],{
  serviceWorkers:'allow',persistentWebKit:true,
  serve(req,res,path){
    if(path==='frame-check.html'){
      res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Frames</title>');
      return true;
    }
    if(path!=='os/frame-run.mjs')return;
    requests.push(req.url);
    if(fail){
      res.writeHead(503,{'Cache-Control':'no-store'}).end();
      return true;
    }
    // Keep the HTTP cache from hiding a missing offline copy.
    res.setHeader('Cache-Control','no-cache');
  }
});
try {
  page.setDefaultTimeout(40000);
  await page.goto(base+'/frame-check.html');
  await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});
  const open=async suffix=>{
    await page.goto(base+'/frame-check.html?'+suffix);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.addScriptTag({url:base+'/os/fluid.js'});
    await page.waitForFunction(()=>!!window.WarmthFluid);
  };
  await open('active');
  assert.equal(requests.length,0);
  fail=true;
  assert.equal(await page.evaluate(()=>WarmthFluid.startFrameRun()),false);
  const misses=requests.length;
  assert.ok(misses>=1);
  fail=false;
  const run=()=>page.evaluate(async()=>{
    const started=await WarmthFluid.startFrameRun();
    const value=WarmthFluid.currentRun()?.state;
    WarmthFluid.clearFrameRun();
    return started&&value==='running';
  });
  assert.equal(await run(),true);
  assert.equal(requests.length,misses+1);
  await waitForPageState(page,async()=>!!(await caches.match('/os/frame-run.mjs')),{},{timeout:8000});
  await open('other');
  const before=requests.length;
  fail=true;
  await goOffline({context,page,srv});
  assert.equal(await run(),true);
  assert.equal(requests.length,before);
  console.log('✓ No cold download, retry after 503, offline start in a new document');
} finally {
  if(process.env.CHECK_WEBKIT==='1')await context.close();
  else await browser.close();
  if(srv.listening)srv.close();
}
