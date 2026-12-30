// Real OS and settings frame. Local fixture data only. Block all remote traffic.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const wk=process.env.CHECK_WEBKIT==='1';
const {browser,page,context,base,srv}=await localBrowser({width:390,height:844});
const key='warmth.local.web-vitals.v1';
const resources=[],errors=[];
page.on('request',req=>{if(req.url().includes('vitals')) resources.push(req.url());});
page.on('pageerror',e=>errors.push(e.message));
try {
  page.setDefaultTimeout(22000);
  await context.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_diagnostics',login:'sensitive-test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  const open=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthFluid?.snapshot().home && window.WarmthOS?.visible);
  };
  const settings=page.frameLocator('iframe[src*="Settings.dc"]');
  const panel=settings.locator('.wf-panel');
  const toggle=panel.locator('[name=vitals]');
  async function showPanel() {
    await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#look'));
    await settings.locator('[data-wos=fluid]').click();
    await panel.locator('summary').click();
    await panel.locator('.wf-api').waitFor({state:'attached'});
  }
  const waitFor=status=>page.waitForFunction(s=>WarmthFluid.vitals().status===s,status);
  await open();
  await showPanel();
  assert.equal(await toggle.isChecked(),false);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  assert.deepEqual(await panel.evaluate(()=>WarmthI18n.missingTranslations(['fluid.start.cache','fluid.start.worker','fluid.start.sourcesHelp','fluid.start.bottleneck','fluid.monitor','fluid.vitalScope','fluid.models','fluid.home','fluid.messageWrite','fluid.stt','fluid.tts','fluid.callReply'])),[]);
  assert.deepEqual(resources,[]);
  assert.equal(await panel.locator('.wf-assets').count(),0);
  assert.deepEqual(await panel.evaluate(()=>WarmthI18n.missingTranslations(
    ['assets','scope','hits','extra'].map(k=>'fluid.start.'+k))),[]);
  const before=await page.evaluate(()=>WarmthFluid.config);
  await toggle.click();
  await waitFor('next');
  await panel.locator('.wf-vital-status').waitFor();
  assert.equal(resources.length,2);
  assert.deepEqual(await page.evaluate(()=>WarmthFluid.config),before);
  await open();
  await waitFor('active');
  // Exercise metered() on the real router. Local adapter supplies test data
  // without a key. Suppress the test fixture's usage from user history.
  await page.evaluate(async()=>{
    const {llm}=YWVecMemApp;
    const capture=llm.usageSink;
    try {
      llm.usageSink=null;
      const adapter=llm.metered({name:'sensitive-name',model:'sensitive-model',
        async stream(i,onData,opts){
          onData('測量');
          opts.onUsage({input:104,output:6});
          return '測量';
        }});
      await adapter.stream({purpose:'chat',messages:[],system:'sensitive-system'},()=>{});
      const failed=await fetch('/api/characters/sensitive-nonexistent');
      if (failed.ok) throw Error('fixture expected a missing record');
      // The local router rejects both before looking for a provider.
      const empty=new FormData();
      const stt=await fetch('/api/stt',{method:'POST',body:empty});
      const tts=await fetch('/api/tts',{method:'POST',body:JSON.stringify({characterId:'sensitive-nonexistent'})});
      if (stt.status!==400 || tts.status!==404) throw Error('voice validation expected');
    } finally {llm.usageSink=capture;}
  });
  await showPanel();
  assert.equal(await toggle.isChecked(),true);
  const data=await page.evaluate(()=>WarmthFluid.snapshot());
  assert.equal(data.vitals.versions[0].visits,1);
  assert.equal(data.vitals.versions[0].home.n,1);
  const boot=data.vitals.versions[0].boot;
  assert.equal(Object.values(boot.via).reduce((sum,v)=>sum+v.n,0),1);
  if (!wk) assert.equal(boot.via.network.n,1);
  for (const phase of ['scripts','lock','read','dependencies','initialize','desktop']) {
    assert.equal(boot.phases[phase].n,1,phase);
    assert.ok(Math.abs(boot.phases[phase].p75-data.startup[phase])<=.11);
  }
  assert.doesNotMatch(await panel.locator('.wf-versions').innerText(),/fluid\.start\./);
  const revision=data.vitals.versions[0].version;
  assert.match(revision,/^v1\d{3,}$/);
  const label='v1.'+Number(revision.slice(2,-2))+'.'+Number(revision.slice(-2));
  assert.ok((await panel.locator('.wf-versions h4').first().innerText()).startsWith(label+' · '));
  const assets=data.vitals.resources;
  assert.ok(assets.n>10,JSON.stringify(assets));
  assert.equal(assets.n,assets.network+assets.cache+assets.worker+assets.unknown);
  assert.ok(Object.values(assets).every(v=>Number.isSafeInteger(v) && v>=0));
  const breakdown=await panel.locator('.wf-assets').innerText();
  assert.doesNotMatch(breakdown,/fluid\.start|NaN|undefined|Infinity/);
  assert.ok(breakdown.includes('n='+assets.n));
  assert.ok(breakdown.includes(assets.cache+assets.network ?
    assets.cache+' / '+(assets.network+assets.cache) : '—'));
  assert.equal(await page.evaluate(()=>{
    const first=WarmthFluid.vitals().resources;
    first.n=0;
    return WarmthFluid.vitals().resources.n;
  }),assets.n);
  console.log('Startup code & styles',label,assets);
  console.log('Desktop P75',boot.via,boot.phases);
  assert.ok(data.requests.failed>=1);
  for (const group of ['stt','tts']) {
    assert.equal(data.requests.groups.find(m=>m.group===group)?.failed,1);
    const row=panel.locator('.wf-api [data-api-group="'+group+'"]');
    assert.equal(await row.count(),1);
    assert.match(await row.innerText(),/P75.*ms/);
  }
  assert.ok(data.models.first.n>=1);
  assert.equal(data.models.tokens.input,104);
  assert.ok(await panel.locator('.wf-versions').isVisible());
  assert.match(await panel.locator('.wf-models').innerText(),/104 \/ 6/);
  assert.doesNotMatch(JSON.stringify(data),/sensitive-|u_diagnostics|測量|http:|127\.0\.0\.1|[a-f\d]{32}/);
  for (const [width,height] of [[320,640],[820,1000],[390,844]]) {
    await page.setViewportSize({width,height});
    await panel.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await panel.locator('.wf-versions').evaluate(el=>el.scrollIntoView({block:'center'}));
    if (process.env.FIELD_CAPTURE)
      await page.screenshot({path:process.env.FIELD_CAPTURE+'-'+width+'.png'});
  }
  // A second document revoking consent also clears an open report.
  const peer=await context.newPage();
  await peer.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await peer.waitForFunction(()=>window.WarmthFluid?.vitals().status==='active');
  assert.equal(await peer.evaluate(()=>WarmthFluid.setVitals(false)),true);
  await waitFor('off');
  await peer.close();
  await panel.locator('.wf-versions').waitFor({state:'detached'});
  assert.equal(await panel.locator('.wf-assets').count(),0);
  assert.equal(await page.evaluate(()=>WarmthFluid.vitals().resources),undefined);
  assert.equal(await toggle.isChecked(),false);
  await toggle.click();
  await waitFor('next');
  await toggle.click();
  await waitFor('off');
  assert.equal(await toggle.isChecked(),false);
  assert.equal(await panel.locator('.wf-versions').count(),0);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k+'.visits'),key),null);
  assert.deepEqual(await page.evaluate(()=>WarmthFluid.config),before);
  assert.deepEqual(errors,[]);
  console.log('✓ Settings toggle, automatic recording from next load, real API errors, anonymous adapters, narrow screen, local erasure',wk?'WebKit':'Chromium');
} finally {
  await browser.close();
  srv.close();
}
