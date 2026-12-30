// Run the real Home, onboarding room and install hint. Hold a simulated
// document visibility state (Playwright cannot background a WebKit page).
import assert from 'node:assert/strict';
import { localBrowser } from '../check/browser-fixture.mjs';
const lang=process.env.OFFER_LANG || (process.env.CHECK_WEBKIT==='1'?'ko':'en');
const tourTitle=({en:'Start tutorial',ko:'시작하기',ja:'ガイド開始','zh-Hans':'开始新手引导','zh-Hant':'開始新手引導'})[lang];
const {page,browser,base,srv}=await localBrowser({width:Number(process.env.OFFER_VIEW)||390,height:740},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.addInitScript(lang=>{
    window.YOWEN_AUTH_CONFIG={};
    if(self!==top)return;
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.lang',lang);
    localStorage.setItem('yowen_session',JSON.stringify({id:'offer_local',nick:'測試',login:'tester'}));
    sessionStorage.setItem('warmth.intro.session','1');
    sessionStorage.setItem('warmth.notice.shown','1');
    Object.defineProperty(navigator,'platform',{configurable:true,value:'iPhone'});
    Object.defineProperty(navigator,'userAgent',{configurable:true,value:navigator.userAgent+' iPhone'});
    const timer=window.setTimeout;
    window.probes=[];
    window.setTimeout=(fn,ms,...args)=>{
      if(!['tryOpen','tryHint','tryBeta'].includes(fn?.name))return timer(fn,ms,...args);
      const name=fn.name;
      return timer((...values)=>{probes.push(name);fn(...values);},ms,...args);
    };
    window.visibility=hidden=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
      Object.defineProperty(document,'visibilityState',{configurable:true,value:hidden?'hidden':'visible'});
      document.dispatchEvent(new Event('visibilitychange'));
    };
  },lang);
  page.setDefaultTimeout(33000);
  const at=app=>page.waitForFunction(name=>
    window.WarmthOS?.current===name && document.querySelector('.wos-win.top.ready')?.dataset.page===name,app);
  const state=()=>page.evaluate(()=>({
    calls:[...probes],offer:document.querySelectorAll('.wos-beta:not(.off)').length,
    card:document.querySelectorAll('.wos-inst-card:not(.off)').length,shown:localStorage.getItem('warmth.install.hint')
  }));
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await at('Home');
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#help'));
  await at('Settings');
  assert.equal(await page.evaluate(()=>localStorage.getItem('yw-home-hint')),null,'no second iOS banner');
  await page.evaluate(()=>{probes=[];});
  await page.waitForTimeout(5400);
  const settings=await state();
  await page.evaluate(()=>{visibility(true);probes=[];});
  await page.evaluate(()=>WarmthOS.home());
  await at('Home');
  await page.waitForTimeout(5400);
  const background=await state();
  await page.evaluate(()=>{
    const el=document.createElement('div');el.id='ywgift';document.body.appendChild(el);
    probes=[];visibility(false);
    dispatchEvent(new Event('wos:front'));dispatchEvent(new Event('wos:front'));
  });
  await page.waitForTimeout(5100);
  const blocked=await state();
  console.log(JSON.stringify({settings,background,blocked}));
  assert.deepEqual(errors,[]);
  for(const [phase,value] of Object.entries({settings,background,blocked}))
    assert.deepEqual(value,{calls:[],offer:0,card:0,shown:null},phase);
  await page.evaluate(()=>document.getElementById('ywgift').remove());
  await page.locator('.wos-beta [data-b=tour]').waitFor();
  await page.waitForTimeout(1250);
  const active=await state();
  assert.equal(active.offer,1);
  assert.equal(active.card,0);
  assert.equal(await page.locator('.wos-beta').getAttribute('lang'),lang);
  assert.equal(await page.locator('.wos-beta [data-b=tour]').innerText(),tourTitle);
  assert.ok(await page.locator('.wos-beta .wos-inst-sheet').evaluate(el=>
    el.scrollWidth<=el.clientWidth+1 && [...el.querySelectorAll('button')].every(btn=>{
      // The 36px close glyph intentionally has an additional 4px hit
      // target on every side. Measure that target, not its scroll width.
      const rect=btn.getBoundingClientRect();
      if (btn.classList.contains('wos-inst-x')) {
        const after=getComputedStyle(btn,'::after');
        return rect.width-parseFloat(after.left)-parseFloat(after.right)>=43.9 &&
          rect.height-parseFloat(after.top)-parseFloat(after.bottom)>=43.9 &&
          btn.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
      }
      return btn.scrollWidth<=btn.clientWidth+1 && rect.height>=43.9;
    })
  ),'the language fits the sheet');
  assert.equal(active.shown,null);
  await page.locator('.wos-beta [data-b=tour]').click();
  await at('FirstChat');
  await page.evaluate(()=>{probes=[];});
  await page.waitForTimeout(4900);
  assert.deepEqual(await state(),{calls:[],offer:0,card:0,shown:null},'no installation checks while reading');
  await page.frameLocator('.wos-win.top iframe').locator('.fc-skip').click();
  await at('Home');
  await page.locator('.wos-inst-card:not(.off)').waitFor();
  assert.equal((await state()).offer,0);
  assert.equal((await state()).shown,'shown');
  await page.locator('.wos-inst-card [data-i=close]').click();
  await page.locator('.wos-inst-card').waitFor({state:'detached'});
  await page.evaluate(()=>{probes=[];visibility(true);visibility(false);dispatchEvent(new Event('wos:front'));});
  await page.waitForTimeout(4900);
  assert.deepEqual(await state(),{calls:[],offer:0,card:0,shown:'shown'});
  assert.deepEqual(errors,[]);
  console.log('✓ one guide, then one install prompt, no overlapping sheets or idle retries');
} finally {await browser.close();srv.close();}
