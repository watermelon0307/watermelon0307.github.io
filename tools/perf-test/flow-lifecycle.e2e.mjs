// Measure actual editor reads and the local scheduler in a clean profile.
// No models, tools, jobs, recurring rules or external connections are configured.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[];
page.setDefaultTimeout(40000);
page.on('pageerror',err=>errors.push(err.message.slice(0,100)));
async function go(name){
  const route=name+'.html';
  assert.equal(await page.evaluate(url=>WarmthOS.nav(url),route),true);
  await page.waitForFunction(name=>document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
    !document.querySelector('.wos-moving,.wos-slash'),name);
}
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');

    localStorage.setItem('yowen_session',JSON.stringify({id:'u_flow_ui',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  await go('Flow');
  const editor=page.frames().find(f=>f.url().includes('os/Flow.html'));
  await editor.waitForFunction(()=>document.querySelector('#name')?.value && !document.querySelector('#studio').inert && window.WOS?.onVisibility);
  await page.waitForFunction(()=>!!window.warmthFlowTimer);
  await editor.evaluate(async()=>{
    const {local,runtime}=await import('./flow/browser.mjs');
    const recent=local.recent, tick=runtime.tick;
    const p=window.probe={reads:0,ticks:0};
    local.recent=function(...args){p.reads++;return recent.apply(this,args)};
    runtime.tick=function(...args){p.ticks++;return tick.apply(this,args)};
  });
  await page.evaluate(async()=>{
    const {runtime}=await import('./os/flow/browser.mjs');
    const tick=runtime.tick;
    window.tickCount=0;
    runtime.tick=function(...args){tickCount++;return tick.apply(this,args)};
  });
  const metrics=async()=>({...await editor.evaluate(()=>({...probe})),host:await page.evaluate(()=>tickCount)});
  const delta=(start,end)=>Object.fromEntries(Object.entries(end).map(([k,v])=>[k,v-start[k]]));
  await editor.waitForFunction(()=>probe.reads>0);
  const active=await metrics();
  await go('Album');
  await editor.waitForFunction(()=>document.documentElement.matches('.wos-covered'));
  const start=await metrics();
  await page.waitForTimeout(3920);
  const covered=delta(start,await metrics());
  await go('Flow');
  const prior=await metrics();
  await editor.waitForFunction(n=>probe.reads>n,prior.reads);
  await page.evaluate(()=>WarmthOS.home());
  await editor.waitForFunction(()=>document.documentElement.matches('.wos-parked'));
  const parkedStart=await metrics();
  await page.waitForTimeout(2160);
  const parked=delta(parkedStart,await metrics());
  console.log('Workflow editor reads and scheduler ticks',{active,covered,parked});
  await go('Flow');
  const saved=editor.locator('#saved');
  await editor.evaluate(async()=>{
    const {local}=await import('./flow/browser.mjs');
    const patch=local.patch;
    window.retryWrite=()=>{local.patch=patch};
    local.patch=async()=>{throw new DOMException('No capacity','QuotaExceededError')};
  });
  await editor.locator('#name').fill('工作流未存草稿');
  await editor.waitForFunction(()=>document.querySelector('#saved').textContent==='未儲存');
  await go('Album');
  await go('WorldBook');
  console.log('Pending workflow survived',!editor.isDetached());
  assert.equal(editor.isDetached(),false);
  await go('Flow');
  assert.equal(await editor.locator('#name').inputValue(),'工作流未存草稿');
  await editor.evaluate(()=>window.retryWrite());
  await editor.locator('#name').fill('工作流已儲存');
  await editor.waitForFunction(()=>document.querySelector('#saved').textContent==='已儲存');
  assert.equal(await saved.textContent(),'已儲存');
  await go('Album');
  await go('WorldBook');
  await page.waitForFunction(()=>!document.querySelector('.wos-win[data-page="Flow"] iframe'));
  assert.equal(editor.isDetached(),true);
  await go('Flow');
  const reloaded=page.frames().find(f=>f.url().includes('os/Flow.html'));
  await reloaded.waitForFunction(()=>document.querySelector('#name')?.value==='工作流已儲存');
  assert.ok(covered.host>0 && parked.host>0);
  assert.equal(covered.ticks,0);
  assert.equal(parked.ticks,0);
  assert.equal(covered.reads,0);
  assert.equal(parked.reads,0);
  // A standalone editor has no shell to provide the periodic runner.
  await page.goto(base+'/os/Flow.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.warmthFlowTimer && !document.querySelector('#studio').inert);
  await page.evaluate(async()=>{
    const {runtime,local}=await import('./flow/browser.mjs');
    const tick=runtime.tick,recent=local.recent;
    window.independent={ticks:0,reads:0};
    runtime.tick=function(...args){independent.ticks++;return tick.apply(this,args)};
    local.recent=function(...args){independent.reads++;return recent.apply(this,args)};
  });
  await page.waitForFunction(()=>independent.ticks>=2 && independent.reads>=2);
  console.log('Standalone scheduler',await page.evaluate(()=>independent));
  assert.deepEqual(errors,[]);
  console.log('✓ Background readers paused, task engine stayed active and editor recovered after failed storage.');
}finally{
  await browser.close();
  srv.close();
}
