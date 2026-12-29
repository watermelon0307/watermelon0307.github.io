// Local page + real web-vitals. No account, network service or model.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const config='warmth.local.web-vitals.v1', history=config+'.visits';
const wk=process.env.CHECK_WEBKIT==='1';
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},[],{
  serve(_req,res,file) {
    if (file!=='local.html') return false;
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(`<!doctype html>
      <meta name="yw-build" content="2026-12-29-v1874-test">
      <script defer src="./os/fluid.js"></script>
      <button onclick="const end=performance.now()+70;while(performance.now()<end){}">Interact</button>
      <script>document.addEventListener('DOMContentLoaded',()=>document.dispatchEvent(new Event('wos:home-ready')))</script>`);
    return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const open=()=>page.goto(base+'/local.html',{waitUntil:'domcontentloaded'});
const state=s=>page.waitForFunction(expected=>window.WarmthFluid?.vitals().status===expected,s);
const pending=async action=>{
  let release;
  const wait=new Promise(r=>{release=r;});
  const glob='**/os/page-vitals.mjs';
  await page.route(glob,async route=>{await wait;await route.continue();});
  try {
    const request=page.waitForRequest(glob);
    await open();
    await page.evaluate(()=>{window.turnOn=WarmthFluid.setVitals(true);});
    await request;
    await action();
  } finally {
    release();
  }
  const result=await page.evaluate(()=>turnOn);
  await page.unroute(glob);
  return result;
};
try {
  page.setDefaultTimeout(18000);
  const enabledAfterRevoke=await pending(()=>page.evaluate(()=>WarmthFluid.setVitals(false)));
  const outcome=await page.evaluate(()=>WarmthFluid.vitals().status);
  await page.evaluate(()=>WarmthFluid.setVitals(false));
  const enabledAfterSwitch=await pending(()=>page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving'))));
  const leftover=await page.evaluate(k=>!!localStorage.getItem(k),config);
  console.log('delayed opt-in', {enabledAfterRevoke,outcome,enabledAfterSwitch,leftover});
  await page.evaluate(()=>WarmthFluid.setVitals(false));
  await open();
  assert.equal(await page.evaluate(()=>WarmthFluid.setVitals(true)),true);
  // Revoke from another real tab during the first opt-in on a fresh page.
  await page.evaluate(()=>WarmthFluid.setVitals(false));
  const peer=await context.newPage();
  await peer.goto(base+'/local.html');
  const late=await pending(async()=>{
    await page.evaluate(key=>{
      window.revoked=false;
      window.addEventListener('storage',e=>{if(e.key===key && e.newValue==null) window.revoked=true;});
    },config);
    assert.equal(await peer.evaluate(()=>WarmthFluid.setVitals(true)),true);
    await state('next');
    assert.equal(await peer.evaluate(()=>WarmthFluid.setVitals(false)),true);
    await page.waitForFunction(()=>revoked);
  });
  await peer.close();
  assert.equal(late,false);
  await state('off');
  assert.equal(await page.evaluate(()=>WarmthFluid.setVitals(true)),true);
  let retained=0;
  if (!wk) {
    // Each slow interaction registers a temporary visibility listener for
    // INP. These handlers should be collectable before the session ends.
    await page.addInitScript(()=>{
      const add=window.addEventListener;
      window.refs=[];
      window.addEventListener=function(type,callback,options) {
        if (type==='visibilitychange' && options?.once) refs.push(new WeakRef(callback));
        return add.call(this,type,callback,options);
      };
    });
    const cdp=await context.newCDPSession(page);
    await open();
    await state('active');
    for(let i=0;i<18;i++) await page.locator('button').click();
    await page.waitForFunction(()=>refs.length>=6 && WarmthFluid.vitals().versions[0].INP.n===1);
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,1250)));
    await cdp.send('HeapProfiler.collectGarbage');
    retained=await page.evaluate(()=>refs.filter(r=>r.deref()).length);
    console.log('INP registrations',await page.evaluate(()=>refs.length),'retained after idle + GC',retained);
    await cdp.detach();
  }
  await open();
  await state('active');
  const prior=await page.evaluate(k=>localStorage.getItem(k),history);
  await page.evaluate(()=>{
    document.dispatchEvent(new Event('yw:owner-leaving'));
    window.dispatchEvent(new Event('pagehide'));
  });
  assert.equal(enabledAfterRevoke,false);
  assert.equal(outcome,'off');
  assert.equal(enabledAfterSwitch,false);
  assert.equal(leftover,false);
  assert.ok(retained<=2);
  assert.equal(await page.evaluate(()=>WarmthFluid.vitals().status),'off');
  assert.equal(await page.evaluate(()=>WarmthFluid.setVitals(true)),false);
  // A closed owner's recording must not be flushed, cleared or restarted.
  const raw=await page.evaluate(k=>localStorage.getItem(k),history);
  assert.equal(raw,prior);
  assert.equal(await page.evaluate(()=>WarmthFluid.setVitals(false)),false);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),history),raw);
  await open();
  await state('active');
  await page.evaluate(()=>WarmthFluid.setVitals(false));
  assert.deepEqual(errors,[]);
  console.log('✓ Late imports cannot re-enable a revoked recording or write after owner departure');
} finally {
  await browser.close();
  srv.close();
}
