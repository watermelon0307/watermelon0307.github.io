// Actual bridge in a quiet parser-loaded frame. Instrument only the platform
// enumeration, never stub the result or the CSS animations being managed.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/animation-test.html*',route=>{
    const late=route.request().url().endsWith('?late');
    const bridge='<script src="bridge.js" data-page="Home"></script>';
    return route.fulfill({contentType:'text/html',body:`<!doctype html>
      <html lang="en"><head><meta charset="utf-8">
      <script>
        const get=document.getAnimations.bind(document);
        window.reads=0;
        document.getAnimations=(...args)=>{window.reads++;return get(...args)};
        window.stateOf=()=>get().find(a=>a.animationName==='quietPulse')?.playState;
      </script>
      <style>@keyframes quietPulse{to{transform:scale(.85)}}
      .pulse{display:block;width:24px;height:24px;animation:quietPulse 4s linear infinite}</style>
      ${late?'':bridge}
      </head><body><section style="opacity:0"><i class="${late?'pulse':''}"></i></section></body></html>`});
  });
  const url=base+'/os/animation-test.html';
  await page.goto(url);
  assert.ok(await page.evaluate(()=>!!window.__wosRest));
  const state=want=>page.waitForFunction(v=>window.stateOf()===v,want,{timeout:6000,polling:50});
  await page.evaluate(()=>{
    for(let i=0;i<8;i++)window.dispatchEvent(new Event('resize'));
    document.querySelector('section').click();
  });
  await page.waitForTimeout(750);
  assert.equal(await page.evaluate(()=>window.reads),0,'A quiet early document has no effects to enumerate');
  await page.evaluate(()=>document.querySelector('i').className='pulse');
  await state('paused');
  assert.equal(await page.evaluate(()=>window.__wosRest.held()),1);
  await page.evaluate(()=>document.querySelector('section').style.opacity='1');
  await state('running');
  await page.evaluate(()=>{
    document.querySelector('section').style.opacity='0';
    window.dispatchEvent(new Event('wos:cover'));
    window.reads=0;
  });
  await page.waitForTimeout(650);
  assert.equal(await page.evaluate(()=>window.reads),0,'No enumeration behind another app');
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await state('paused');
  await page.evaluate(()=>document.querySelector('section').remove());
  await page.waitForFunction(()=>!window.__wosRest.held());
  await page.goto(url+'?late');
  await state('running');
  // The listener missed animationstart. A script installed after the
  // document is already running must still discover existing effects.
  await page.waitForFunction(()=>document.timeline.currentTime!=null);
  await page.evaluate(()=>new Promise((ok,fail)=>{
    const script=document.createElement('script');
    script.dataset.page='Home';
    script.src='bridge.js';
    script.onload=()=>ok();
    script.onerror=()=>fail(Error('late script'));
    document.head.append(script);
  }));
  await state('paused');
  assert.equal(await page.evaluate(()=>window.__wosRest.held()),1);
  assert.deepEqual(errors,[]);
  console.log('✓ Quiet desktop, first CSS effect, occlusion, removal and late discovery');
} finally {await context.close();await browser.close();srv.close();}
