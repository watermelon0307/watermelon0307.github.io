// The counter must live in the shell and keep no Settings document alive.
// This measures browser frame callbacks, not the physical screen refresh rate.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
let requests=0;
const {browser,page,srv,base}=await localBrowser({width:390,height:844},[],{serve(req,res,file){
  if (!file.endsWith('os/frame-run.mjs')) return;
  if (++requests===1) {
    res.writeHead(503,{'Cache-Control':'no-store'}).end();
    return true;
  }
}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_motion',login:'tester',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  page.setDefaultTimeout(20000);
  const open=()=>page.evaluate(()=>WarmthOS.nav('Settings.dc.html#look'));
  await open();
  const frame=page.frameLocator('iframe[src*="Settings.dc"]'), panel=frame.locator('.wf-panel');
  const show=async()=>{
    await frame.locator('[data-wos=fluid]').click();
    await panel.locator('summary').click();
    await panel.locator('.wf-run').waitFor();
  };
  const begin=panel.locator('.wf-run-start'), end=panel.locator('.wf-run-clear');
  await show();
  assert.equal(requests,0);
  await begin.click();
  await panel.locator('.wf-run-state').filter({hasText:'無法開始'}).waitFor();
  assert.ok(!await page.evaluate(()=>WarmthFluid.currentRun()));
  await begin.evaluate(b=>{b.click();b.click();});
  await panel.waitFor({state:'detached'});
  assert.equal(requests,2);
  assert.equal(await page.evaluate(()=>WarmthFluid.currentRun().state),'running');
  await show();
  assert.ok(await end.isVisible());
  await end.click();
  assert.ok(!await page.evaluate(()=>WarmthFluid.currentRun()));
  await begin.click();
  await panel.waitFor({state:'detached'});
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    try{ document.dispatchEvent(new Event('visibilitychange')); }
    finally{delete document.hidden; document.dispatchEvent(new Event('visibilitychange'));}
  });
  assert.deepEqual(await page.evaluate(()=>WarmthFluid.currentRun()),{state:'interrupted'});
  await show();
  await panel.locator('.wf-run-state').filter({hasText:'中斷'}).waitFor();
  await begin.click();
  await panel.waitFor({state:'detached'});
  await page.evaluate(()=>WarmthOS.home());
  assert.equal(await page.evaluate(()=>WarmthFluid.currentRun().state),'running');
  await page.waitForFunction(()=>WarmthFluid.currentRun().state!=='running',null,{timeout:45000});
  const info=await page.evaluate(()=>{
    const copy=WarmthFluid.currentRun();
    if(copy.budgets)copy.budgets[0].late=-1;
    return WarmthFluid.snapshot().frameRun;
  });
  assert.equal(info.state,'done');
  assert.ok(info.elapsed>=30000 && info.n>10 && info.fps>0 && info.p95>=info.p50);
  assert.deepEqual(info.budgets.map(b=>b.hz),[60,90,120]);
  assert.ok(info.budgets.every(b=>b.late>=0&&b.late<=info.n));
  assert.ok(!/u_motion|tester|測試|Settings|\.html|https?:|content/.test(JSON.stringify(info)));
  await open();
  await show();
  const result=panel.locator('.wf-run-result');
  await result.waitFor();
  assert.ok((await result.innerText()).includes('120 Hz'));
  assert.ok((await result.innerText()).includes(info.fps+''));
  await panel.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:async text=>{window.runReport=JSON.parse(text);}
    }});
  });
  await panel.locator('.wf-report').click();
  assert.deepEqual(await panel.evaluate(()=>window.runReport.frameRun),info);
  for(const width of [320,768]){
    await page.setViewportSize({width,height:width===320?640:1024});
    await panel.evaluate(d=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    assert.ok(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    if(process.env.FRAME_CAPTURE){
      await result.evaluate(el=>el.scrollIntoView({block:'center'}));
      await page.screenshot({path:process.env.FRAME_CAPTURE+'-'+width+'.png'});
    }
  }
  await end.click();
  await panel.locator('.wf-report').click();
  assert.equal(await panel.evaluate(()=>Object.hasOwn(window.runReport,'frameRun')),false);
  await begin.click();
  await panel.waitFor({state:'detached'});
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  assert.equal(await page.evaluate(()=>!!WarmthFluid.currentRun()||!!WarmthFluid.snapshot().frameRun),false);
  assert.equal(await page.evaluate(()=>WarmthFluid.startFrameRun()),false);
  assert.equal(requests,2);
  assert.deepEqual(errors,[]);
  console.log('✓ 30s frame test, interruption, report and identity isolation',JSON.stringify(info));
} finally {await browser.close();srv.close();}
