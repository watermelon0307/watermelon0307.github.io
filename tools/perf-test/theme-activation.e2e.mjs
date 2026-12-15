// Test the real route, two independent pages and account-scoped IndexedDB.
// Network never leaves the loopback origin in this fixture.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser({width:1370,height:900});
const errors=[];
try {
  const url=base+'/__theme_flow.html';
  await context.route(url,route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <html style="--ink:#123456!important; --other:unrelated"><head><script src="/yw-idn.js"></script></head>
    <body><div id="theme-studio-route"></div><script type="module" src="/theme-studio/bootstrap.mjs"></script></body></html>`}));
  await context.addInitScript(()=>{
    if(location.pathname==='/__theme_flow.html')
      localStorage.setItem('yowen_session',JSON.stringify({id:'studio_test',login:'theme',nick:'測試'}));
  });
  const ready=p=>p.waitForFunction(()=>!!window.__warmthThemeStudio?.draft,null,{timeout:30000});
  const track=p=>p.on('pageerror',e=>errors.push(e.message));
  const choose=async(p,id)=>{
    await p.locator('[data-official="'+id+'"]').click();
    await p.waitForFunction(id=>window.__warmthThemeStudio?.draft.parent.id===id &&
      !window.__warmthThemeStudio.switching,id);
  };
  const selection=p=>p.evaluate(()=>{
    const el=document.documentElement;
    return [el.dataset.warmthMode||null,el.style.getPropertyValue('--ink'),el.style.getPropertyValue('--other')];
  });
  track(page);
  await page.goto(url+'#/studio');
  await ready(page);
  assert.equal(await page.locator('[data-official]').count(),17);
  await choose(page,'darkroom');
  const failure=await page.evaluate(async()=>{
    const s=window.__warmthThemeStudio,health=s.activation.healthCheck;
    s.activation.healthCheck=async()=>false;
    let code;
    try {await s.applyTheme();}catch(e){code=e.code;}
    finally {s.activation.healthCheck=health;}
    return {code,mode:s.context.mode,priority:document.documentElement.style.getPropertyPriority('--ink'),
      active:!!(await s.repository.getSetting('active')),pending:!!(await s.repository.getSetting('pending'))};
  });
  assert.deepEqual(failure,{code:'HEALTH_CHECK',mode:'dark',priority:'important',active:false,pending:false});
  assert.deepEqual(await selection(page),[null,'#123456','unrelated']);
  console.log('Initial failed check restores previous inline values and priority');
  await page.locator('[data-action="apply"]').first().click();
  await page.waitForFunction(()=>!!localStorage.getItem('warmth.theme.active.v1'));
  assert.deepEqual(await selection(page),['dark','#F9EFF2','unrelated']);
  const darkId=await page.evaluate(()=>window.__warmthThemeStudio.draft.id);
  const second=await context.newPage();
  track(second);
  const loads=[];
  second.on('request',r=>loads.push(new URL(r.url()).pathname));
  await second.goto(url);
  await second.waitForFunction(()=>document.documentElement.dataset.warmthMode==='dark');
  assert.deepEqual(await selection(second),['dark','#F9EFF2','unrelated']);
  assert.ok(!loads.some(p=>p.endsWith('/studio.mjs') || p.includes('/materials/')));
  console.log('Cold restore keeps the selected mode and loads no editor or renderer');
  await choose(page,'pixel');
  const quota=await page.evaluate(async()=>{
    const s=window.__warmthThemeStudio,put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(row,...args){
      if(this.name==='settings' && row.key==='lastKnownGood') throw new DOMException('quota','QuotaExceededError');
      return put.call(this,row,...args);
    };
    let code;
    try {await s.applyTheme();} catch(e){code=e.code;}
    finally {IDBObjectStore.prototype.put=put;}
    return [code,(await s.repository.getSetting('active')).document.id,(await s.repository.getSetting('lastKnownGood')).document.id,
      !!(await s.repository.getSetting('pending'))];
  });
  assert.deepEqual(quota,['QUOTA',darkId,darkId,false]);
  assert.deepEqual(await selection(page),['dark','#F9EFF2','unrelated']);
  console.log('Failed second write restores the skin and rolls back both IDB records');
  await second.evaluate(()=>{location.hash='#/studio';});
  await ready(second);
  await choose(second,'magazine');
  await page.evaluate(async()=>{
    const s=window.__warmthThemeStudio;
    s.activation.healthCheck=()=>new Promise(resolve=>{window.releaseCheck=()=>resolve(true);});
    window.older=s.applyTheme().then(()=>null,e=>e.code);
  });
  await page.waitForFunction(()=>!!window.releaseCheck);
  const winner=await second.evaluate(async()=>{
    const s=window.__warmthThemeStudio;
    await s.applyTheme();
    return s.draft.id;
  });
  await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--ink')==='#242121');
  const stale=await page.evaluate(async()=>{
    window.releaseCheck();
    const code=await window.older,s=window.__warmthThemeStudio;
    return [code,(await s.repository.getSetting('active')).document.id,(await s.repository.getSetting('lastKnownGood')).document.id];
  });
  assert.deepEqual(stale,['CONFLICT',winner,winner]);
  await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--ink')==='#242121');
  assert.deepEqual(await selection(page),['light','#242121','unrelated']);
  console.log('A delayed activation cannot overwrite another page’s committed theme');
  await page.reload();
  await ready(page);
  await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--ink')==='#242121');
  const drafts=await page.evaluate(async()=> (await window.__warmthThemeStudio.repository.listProjects()).map(d=>d.id));
  assert.ok(drafts.includes(winner) && drafts.includes(darkId));
  await page.locator('[data-action="system-skin"]').click();
  for(const tab of [page,second]) {
    await tab.waitForFunction(()=>!document.documentElement.hasAttribute('data-warmth-mode'));
    assert.deepEqual(await selection(tab),[null,'#123456','unrelated']);
  }
  await page.reload();
  await ready(page);
  assert.deepEqual(await selection(page),[null,'#123456','unrelated']);
  assert.deepEqual((await page.evaluate(async()=> (await window.__warmthThemeStudio.repository.listProjects()).map(d=>d.id))).sort(),drafts.sort());
  await choose(page,'deardiary');
  await page.evaluate(()=>window.__warmthThemeStudio.applyTheme());
  assert.deepEqual(await selection(page),['light','#50342D','unrelated']);
  await page.locator('[data-inspector-tab="settings"]').click();
  await page.locator('[data-context="mode"]').selectOption('dark');
  await page.waitForFunction(()=>window.__warmthThemeStudio.context.mode==='dark');
  await page.evaluate(()=>window.__warmthThemeStudio.applyTheme());
  const darkPreview=await selection(page);
  assert.equal(darkPreview[0],'dark');
  await page.reload();
  await ready(page);
  await page.waitForFunction(()=>document.documentElement.dataset.warmthMode==='dark');
  assert.deepEqual(await selection(page),darkPreview);
  assert.equal(await page.evaluate(()=>window.__warmthThemeStudio.context.mode),'dark');
  console.log('Explicit dark preview of a light template survives a reload');
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  assert.deepEqual(await selection(page),[null,'#123456','unrelated']);
  assert.equal(await page.evaluate(()=>!!window.__warmthThemeStudio),false);
  assert.deepEqual(errors,[]);
  console.log('Reset propagates, drafts survive, owner exit clears private theme and editor');
} finally {await context.close();await browser.close();srv.close();}
