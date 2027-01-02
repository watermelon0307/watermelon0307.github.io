// Exercise the real local /api/proactive store. Hold only response delivery,
// so closing and reopening a sheet can reorder reads and writes deterministically.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser({width:390,height:820},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_presence_sheet',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await enter();
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}

try {
  await boot();
  await page.evaluate(()=>{
    const fetch=window.fetch;
    YWVecMemApp.db.setSetting('yw:initMode','chatted');
    localStorage.setItem('warmth.settings',JSON.stringify({onlinePrev:'chatted',other:7}));
    window.writes=[];
    window.arm=method=>{
      window.hold={method};
      hold.gate=new Promise(resolve=>{ hold.resolve=resolve; });
    };
    window.fetch=async function(input,init){
      const method=init?.method||'GET', isMode=input==='/api/proactive?view=presence';
      if(isMode&&window.offlineRead&&method==='GET'){
        window.offlineRead=false;
        throw Error('interrupted read');
      }
      if(isMode&&method==='PUT')writes.push(JSON.parse(init.body).mode);
      const blocked=isMode&&window.hold?.method===method && !hold.claimed ? hold : null;
      if(blocked)blocked.claimed=true;
      const response=await fetch.apply(this,arguments);
      if(blocked) {
        blocked.loaded=true;
        await blocked.gate;
      }
      return response;
    };
    window.setMode=async mode=>{
      const response=await fetch.call(window,'/api/proactive',{
        method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode})
      });
      if((await response.json()).mode!==mode)throw Error('failed to prepare local mode');
    };
    arm('GET');
    WarmthOS.identitySheet();
  });
  const sheet='.wos-idn:not(.off)';
  const sw=page.locator(sheet+' [data-x=online]');
  // WebKit may report a sheet as visible while its controls are below
  // the viewport. Verify the physical hit target, then use a touch tap.
  const target=(action,online)=>page.waitForFunction(({action,online})=>{
    const panel=document.querySelector('.wos-idn.on:not(.off) .wos-inst-sheet');
    if(!panel || getComputedStyle(panel).transform!=='none')return false;
    const b=panel.querySelector('[data-x="'+action+'"]');
    if(!b || b.disabled || (action==='online' && b.getAttribute('aria-checked')!==String(online)))return false;
    const r=b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  },{action,online});
  const ready=online=>target('online',online);
  const local=()=>page.evaluate(()=>YWVecMemApp.db.getSetting('yw:initMode','all'));
  const release=()=>page.evaluate(async()=>{
    hold.resolve();
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));
  });
  const wait=()=>page.waitForFunction(()=>hold.loaded);
  await wait();
  await page.evaluate(async()=>{
    await setMode('none');
    WarmthOS.identitySheet();
  });
  await ready(false);
  await release();
  await sw.tap();
  await page.waitForFunction(()=>writes.length>0);
  assert.deepEqual(await page.evaluate(()=>writes),['chatted']);
  await ready(true);
  assert.equal(await local(),'chatted');
  console.log('✓ A late read from the dismissed sheet cannot change what the new switch saves');

  await page.evaluate(()=>arm('PUT'));
  await sw.tap();
  await wait();
  assert.equal(await sw.isDisabled(),true);
  await page.evaluate(()=>WarmthOS.identitySheet());
  await page.waitForFunction(()=>document.querySelector('.wos-idn.on'));
  assert.equal(await sw.evaluateAll(buttons=>buttons.some(b=>!b.disabled)),false);
  await release();
  await ready(false);
  assert.equal(await local(),'none');
  assert.deepEqual(await page.evaluate(()=>writes),['chatted','none']);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.settings')).other),7);
  console.log('✓ Reopening during a pending write cannot act on a stale preference');
  await page.evaluate(()=>{
    window.offlineRead=true;
    WarmthOS.identitySheet();
  });
  await target('retry-online');
  await page.locator(sheet+' [data-x=retry-online]').tap();
  await ready(false);
  assert.equal(await local(),'none');
  assert.deepEqual(await page.evaluate(()=>writes),['chatted','none']);
  console.log('✓ Retrying a failed read does not change contact permission');

  await page.evaluate(()=>{
    localStorage.setItem('warmth.settings','{');
  });
  await sw.tap();
  await page.waitForFunction(()=>document.querySelector('.wos-idn-err')?.textContent);
  assert.equal(await local(),'none');
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.settings')),'{');
  assert.deepEqual(await page.evaluate(()=>writes),['chatted','none']);
  console.log('✓ Unreadable preferences cannot silently restore a wider audience');
  // A previous account preference may be unreadable. Revoking permission
  // must still work and must not replace the damaged user file.
  await page.evaluate(async()=>{ await setMode('chatted'); WarmthOS.identitySheet(); });
  await ready(true);
  await sw.tap();
  await ready(false);
  assert.equal(await local(),'none');
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.settings')),'{');
  console.log('✓ Contact can be disabled even with damaged preferences');

  await page.evaluate(async()=>{
    localStorage.setItem('warmth.settings',JSON.stringify({onlinePrev:'chatted',other:9}));
    // A newer settings page changed the restore scope and returned to
    // invisible. Comparing only the boolean switch would miss the conflict.
    await setMode('all');
    await setMode('none');
  });
  await sw.tap();
  await page.waitForFunction(()=>/已變更/.test(document.querySelector('.wos-idn.on .wos-idn-err')?.textContent));
  await ready(false);
  assert.equal(await local(),'none');
  assert.match(await sw.getAttribute('aria-description'),/所有已允許/);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.settings')).onlinePrev),'chatted');
  await sw.tap();
  await ready(true);
  assert.equal(await local(),'all');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.settings')).other),9);
  console.log('✓ A stale hidden switch cannot restore the old scope, and a second confirmed tap restores the stored selection');

  await page.evaluate(async()=>{
    const r=await fetch('/api/autonomy/pause',{method:'PUT',headers:{'Content-Type':'application/json'},body:'{"paused":true}'});
    if(!r.ok)throw Error('pause');
    WarmthOS.identitySheet();
  });
  await page.waitForFunction(()=>document.querySelector('.wos-idn.on [data-x=online]')?.disabled);
  assert.equal(await sw.getAttribute('aria-checked'),'false');
  assert.match(await sw.getAttribute('aria-description'),/已暫停/);
  assert.equal(await local(),'none');
  console.log('✓ The switch stays off during a global pause');
  await page.evaluate(async()=>{
    const r=await fetch('/api/autonomy/pause',{method:'PUT',headers:{'Content-Type':'application/json'},body:'{"paused":false}'});
    if(!r.ok)throw Error('resume');
    await setMode('none');
    localStorage.setItem('warmth.settings',JSON.stringify({onlinePrev:'chatted',other:11}));
    await __yuwenLocal.flush();
  });
  await enter();
  await page.evaluate(()=>WarmthOS.identitySheet());
  await ready(false);
  assert.match(await sw.getAttribute('aria-description'),/所有已允許/);
  await sw.tap();
  await ready(true);
  assert.equal(await local(),'all');
  console.log('✓ Reopening the saved database restores its scope before considering an older local cache');
  // Inspect scope without granting any more permissions.
  await page.locator(sheet+' [data-x=contact-scope]').tap();
  const policy=page.frameLocator('iframe[src*="Proactive.html"]');
  await policy.locator('[data-b="mode"][data-v="all"][aria-checked="true"]').waitFor();
  assert.equal(await local(),'all');
  await policy.locator('[data-b="mode"][data-v="chatted"]').tap();
  await policy.locator('[data-b="mode"][data-v="chatted"][aria-checked="true"]').waitFor();
  assert.equal(await local(),'chatted');
  console.log('✓ The scope link opens the live contact policy and saves a narrower choice');
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  srv.close();
}
