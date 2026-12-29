// Local Chromium / WebKit. No remote site, real account, analytics or model.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const profile='warmth.local.web-vitals.v1', visits=profile+'.visits';
const wk=process.env.CHECK_WEBKIT==='1';
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},[],{
  serve:(_req,res,file)=>{
    if (file!=='field-fixture.html') return false;
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(`<!doctype html>
    <meta name="viewport" content="width=device-width"><meta name="yw-build" content="2026-12-27-v1749-test">
    <style>body {font:24px system-ui} button {padding:16px}</style>
    <script defer src="./os/fluid.js"></script>
    <div id="space"></div><h1>Local visit</h1><p>This is an isolated page for timing tests.</p>
    <button onclick="const end=performance.now()+82;while(performance.now()<end){}">Measure</button>
    <script>document.addEventListener('DOMContentLoaded',()=>document.dispatchEvent(new Event('wos:home-ready')))</script>`);
    return true;
  }
});
const errors=[],resources=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('request',req=>{if(req.url().includes('vitals')) resources.push(req.url());});
const snapshot=()=>page.evaluate(()=>WarmthFluid.vitals());
const state=status=>page.waitForFunction(s=>window.WarmthFluid?.vitals().status===s,status);
const read=key=>page.evaluate(k=>localStorage.getItem(k),key);
const flip=enabled=>page.evaluate(on=>WarmthFluid.setVitals(on),enabled);
const tick=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))));
try {
  page.setDefaultTimeout(20000);
  await page.addInitScript(()=>{
    if (window!==top) return;
    // Count connection lifetime without replacing native timing entries.
    const observed=window.observed=new Set();
    const Native=window.PerformanceObserver;
    if (Native) {
      window.PerformanceObserver=class extends Native {
        observe(o){super.observe(o);observed.add(this);}
        disconnect(){super.disconnect();observed.delete(this);}
      };
    }
  });
  await page.goto(base+'/field-fixture.html?test=secret-profile');
  await state('off');
  assert.equal(await read(profile),null);
  assert.deepEqual(resources,[]);
  assert.equal(await flip(true),true);
  await state('next');
  assert.equal(await read(visits),null);
  assert.equal(resources.length,2);
  await page.reload();
  await state('active');
  await tick();
  const types=await page.evaluate(()=>PerformanceObserver.supportedEntryTypes||[]);
  if (types.includes('largest-contentful-paint'))
    await page.waitForFunction(()=>WarmthFluid.vitals().versions[0].LCP.n>0);
  await page.evaluate(()=>document.querySelector('#space').style.height='106px');
  if (types.includes('layout-shift'))
    await page.waitForFunction(()=>WarmthFluid.vitals().versions[0].CLS.p75>0);
  await page.locator('button').click();
  if (types.includes('event') && await page.evaluate(()=>!!window.PerformanceEventTiming))
    await page.waitForFunction(()=>WarmthFluid.vitals().versions[0].INP.n>0);
  const before=(await snapshot()).versions[0];
  assert.equal(before.home.n,1);
  if (!wk) {
    assert.ok(before.LCP.p75>0);
    assert.ok(before.INP.p75>=64);
    assert.ok(before.CLS.p75>0);
  }
  console.log('✓ Real top-level browser measurements',before);
  await page.evaluate(()=>{
    for(let i=0;i<4;i++) dispatchEvent(new Event('pagehide'));
  });
  const row=JSON.parse(await read(visits));
  assert.doesNotMatch(JSON.stringify(row),/secret-profile|field-fixture|localhost|http|Measure/);
  assert.equal(row.visits.length,1);
  await page.reload();
  await state('active');
  await page.waitForFunction(()=>WarmthFluid.vitals().versions[0].home.n===2);
  const current=await read(profile);
  assert.match(current,/^[a-f0-9]{32}$/);
  await page.evaluate(([key,epoch])=>{
    // Corrupt, oversized history, earlier version and actual CLS=0.
    const visits=Array.from({length:35},(_,i)=>({id:(i+1).toString(16).padStart(32,'0'),
      version:'v1748',home:300,via:'sensitive-content',parts:[1,2,3,4,5,'sensitive-content'],LCP:i+1,INP:null,CLS:0,url:'sensitive-content'}));
    visits.push({id:'a'.repeat(32),version:'sensitive-content',CLS:2});
    visits.push({id:'b'.repeat(32),version:'v1748',LCP:-1,INP:'sensitive-content'});
    localStorage.setItem(key,JSON.stringify({epoch,visits}));
    dispatchEvent(new Event('pagehide'));
  },[visits,current]);
  const paired=await snapshot(),older=paired.versions[1];
  assert.equal(older.version,'v1748');
  assert.equal(older.INP.n,0);
  assert.equal(older.INP.p75,null);
  assert.equal(older.CLS.p75,0);
  assert.equal(older.LCP.p75,28);
  assert.equal(older.boot.via.unknown.n,older.home.n);
  assert.equal(older.boot.phases.scripts.n,0);
  assert.ok(JSON.parse(await read(visits)).visits.length<=30);
  assert.doesNotMatch(JSON.stringify(paired),/sensitive-content|epoch|[a-f\d]{32}/);
  assert.doesNotMatch(await read(visits),/sensitive-content/);
  await page.evaluate(key=>{
    localStorage.setItem(key,'broken');
    dispatchEvent(new Event('pagehide'));
  },visits);
  assert.equal(JSON.parse(await read(visits)).visits.length,1);
  const original=await read(visits);
  await page.evaluate(()=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=()=>{throw Error('quota');};
    dispatchEvent(new Event('pagehide'));
    Storage.prototype.setItem=set;
  });
  assert.equal((await snapshot()).status,'failed');
  assert.equal(await read(visits),original);
  await page.evaluate(()=>dispatchEvent(new Event('pagehide')));
  await state('active');
  console.log('✓ Deduplication, rolling P75, bad data, quota failure and recovery');
  const peer=await context.newPage();
  await peer.goto(base+'/field-fixture.html');
  await peer.waitForFunction(()=>window.WarmthFluid?.vitals().status==='active');
  await peer.evaluate(()=>WarmthFluid.setVitals(false));
  await state('off');
  await page.evaluate(()=>dispatchEvent(new Event('pagehide')));
  await tick();
  assert.equal(await read(profile),null);
  assert.equal(await read(visits),null);
  assert.equal(await page.evaluate(()=>observed.size),0);
  await peer.close();
  assert.equal(await flip(true),true);
  await page.reload();
  await state('active');
  await page.evaluate(()=>{
    window.YWIdn={isCurrent:()=>false};
    document.dispatchEvent(new Event('yw:owner-leaving'));
    dispatchEvent(new Event('pagehide'));
  });
  assert.equal(await read(visits),null);
  assert.equal(await flip(true),false);
  assert.equal((await snapshot()).enabled,false);
  assert.ok(resources.every(url=>url.startsWith(base+'/')));
  assert.deepEqual(errors,[]);
  console.log('✓ Opt-in only, per-identity stop, opt-out in another tab, observer disposal');
} finally {
  await browser.close();
  srv.close();
}
