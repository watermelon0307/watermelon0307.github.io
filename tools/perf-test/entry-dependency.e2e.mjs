// A slow sign-in SDK must not block rendering or swallow the quiet
// entrance. Zero credentials, no remote host and no issued sign-in request.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser(undefined,[],{mobileTouch:true});
const errors=[],unexpected=[],sdk=[],speculation=[];
page.setDefaultTimeout(35000);
page.on('pageerror',error=>errors.push(error.message));
const path='/vendor/supabase-js.2.119.2.js';
let mode='hold',unblock;
const delay=new Promise(done=>{unblock=done;});
await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()!=='GET'||(url.protocol.startsWith('http')&&url.origin!==base)||
      req.resourceType()==='media'){
    unexpected.push(req.resourceType());
    return route.abort();
  }
  if(url.pathname.startsWith('/docs/') || ['/', '/warmth-os.js', '/warmth-os.css',
    '/os/island.js','/os/island.css','/os/pet.js','/os/Abyss.html','/os/abyss-bridge.js'].includes(url.pathname)){
    speculation.push(url.pathname);
    return route.abort();
  }
  if(url.pathname===path){
    sdk.push(mode);
    if(mode==='hold')await delay;
    if(mode==='broken')return route.abort('failed');
  }
  return route.fallback();
});
await context.addInitScript(()=>{
  sessionStorage.removeItem('warmth.intro.session');
  localStorage.setItem('warmth.fluid.v1',JSON.stringify({saveData:true}));
  localStorage.setItem('warmth.lang','zh-Hant');
  localStorage.setItem('warmth.intro.v3','1');
  localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,intro:'full',theme:'abyss',
    sound:false,quality:'auto',reduce:false}));
});
const start=()=>page.goto(base+'/intro/index.html?next=%2Fdocs%2Fwarmth-recore.html',{waitUntil:'commit'});
try{
  await start();
  await page.locator('#gateQuiet').waitFor();
  if(process.env.ENTRY_VENDOR_BEFORE) {
    await page.locator('#gateQuiet').tap();
    await page.waitForTimeout(2200);
    console.log('Held login dependency',await page.evaluate(()=>[document.readyState,
      !!window.__ready,!!window.__ywGatePend,!!document.querySelector('#pane-pass')]));
  } else {
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(()=>window.__ready);
    await page.locator('#gateQuiet').tap();
    await page.waitForFunction(()=>document.querySelector('#app')?.dataset.state==='auth');
    assert.deepEqual(await page.evaluate(()=>[!!window.supabase,!!window.WARMTH_INTRO?.provider,
      window.WARMTH_INTRO.next,!!document.querySelector('#pane-pass'),!!window.__ywGatePend]),
      [false,true,'/docs/warmth-recore.html',true,false]);
    assert.deepEqual(sdk,['hold']);
    // Cover the old state observer's staggered prefetch timers too.
    await page.waitForTimeout(650);
    assert.deepEqual(speculation,[]);
    const factory=page.evaluate(async()=>{
      const provider=window.WARMTH_INTRO.need();
      const [a,b]=await Promise.all([provider.accessToken(),provider.accessToken()]);
      return [!a,!b,typeof window.supabase?.createClient,provider===window.WARMTH_INTRO.need()];
    });
    unblock();
    assert.deepEqual(await factory,[true,true,'function',true]);
    assert.deepEqual(sdk,['hold']);
    assert.equal(await page.locator('#pane-pass').count(),1);
    console.log('The quiet gate and real sign-in form opened with the SDK response still held.');
    mode='broken';
    await start();
    await page.waitForLoadState('load');
    await page.waitForFunction(()=>window.__ready);
    assert.equal(await page.evaluate(async()=>{
      try{await WARMTH_INTRO.need().accessToken();return 'unexpected';}
      catch(e){return e.kind;}
    }),'library');
    mode='recover';
    const retry=await page.evaluate(async()=>{
      const provider=WARMTH_INTRO.need();
      const result=await Promise.all([provider.accessToken(),provider.accessToken()]);
      return [result.every(v=>!v),typeof window.supabase?.createClient];
    });
    assert.deepEqual(retry,[true,'function']);
    assert.equal(sdk.filter(mode=>mode==='recover').length,1);
    mode='demo';
    await page.goto(base+'/intro/index.html?demo',{waitUntil:'load'});
    assert.deepEqual(sdk.filter(mode=>mode==='demo'),[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    assert.deepEqual(speculation,[]);
    console.log('A failed dependency is recoverable without reload. Concurrent callers shared the retry, demo loaded none.');
  }
} finally {
  unblock();
  await browser.close();
  srv.close();
}
