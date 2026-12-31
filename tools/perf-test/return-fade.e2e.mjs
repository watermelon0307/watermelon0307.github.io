// Delayed Web Animations notifications must not leave an invisible card
// in front of Home. Real local browser, real frame and real pointer input.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const done=(app,depth)=>page.waitForFunction(([app,depth])=>
    WarmthOS.current===app && WarmthOS.depth===depth && (history.state?.wos??0)===depth &&
    document.querySelector('.wos-win.top.ready')?.dataset.page===app &&
    !document.querySelector('.wos-moving,.wos-slash'),[app,depth]);
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
    await done('Settings',1);
  };
  const totals=()=>page.evaluate(()=>{
    const data=WarmthFluid.snapshot();
    return [data['app-ready']?.n||0,data['home-return']?.n||0];
  });
  await page.waitForFunction(()=>WarmthOS.visible && !document.querySelector('#wos-splash'));
  await page.evaluate(()=>{
    localStorage.removeItem('warmth.fx.trans');
    window.fades=[];
    const real=Element.prototype.animate;
    Element.prototype.animate=function(steps,options) {
      const animation=real.apply(this,arguments);
      if(this.matches('.wos-win[data-page="Settings"]') && steps[0]?.opacity===1 && steps.at(-1)?.opacity===0) {
        const mode=window.delayFade;
        fades.push({mode,animation});
        if(mode==='signal') {
          const held=Promise.withResolvers();
          window.releaseSignal=held.resolve;
          // Let the real compositor finish, holding only the callback.
          const finished=animation.finished;
          finished.catch(()=>{});
          Object.defineProperty(animation,'finished',{value:held.promise});
        }
        if(mode==='pause'||mode==='rate')queueMicrotask(()=>{
          if(mode==='pause')animation.pause();
          else animation.playbackRate=.01;
        });
      }
      return animation;
    };
    window.returnWith=mode=>{window.delayFade=mode;WarmthOS.home();};
  });
  assert.deepEqual(await totals(),[0,0]);
  await open();
  assert.deepEqual(await totals(),[1,0]);
  await page.evaluate(()=>returnWith('signal'));
  await page.waitForFunction(()=>window.releaseSignal && WarmthOS.depth===0,null,{timeout:3500});
  await done('Home',0);
  await page.waitForFunction(()=>WarmthFluid.snapshot()['home-frame']?.n===1);
  assert.equal(await page.evaluate(()=>{
    const report=WarmthFluid.snapshot();
    return report['home-frame'].max>=report['home-return'].max;
  }),true);
  const home=page.frameLocator('.wos-win.top.ready[data-page="Home"] iframe');
  await home.locator('.hl-btn:not(.hl-manor)').tap();
  await home.locator('.hl-pane.on .hl-app[data-id="me"]').waitFor({state:'visible'});
  await page.evaluate(()=>releaseSignal());
  assert.deepEqual(await totals(),[1,1]);
  await home.locator('.hl-pane.on .hl-app[data-id="me"]').tap();
  await done('Settings',1);
  for(const mode of ['pause','rate']){
    await page.evaluate(mode=>returnWith(mode),mode);
    const state=await page.evaluate(async()=>{
      await new Promise(r=>setTimeout(r,280));
      const a=fades.at(-1).animation;
      const busy=!!document.querySelector('.wos-moving');
      const info=[busy,WarmthOS.depth,a.playState,a.playbackRate];
      a.playbackRate=1;
      a.play();
      return info;
    });
    assert.deepEqual(state,mode==='pause'?[true,1,'paused',1]:[true,1,'running',.01]);
    await done('Home',0);
    if(mode==='pause')await open();
  }
  assert.deepEqual(await totals(),[1,3]);
  // A real frame with no bridge is revealed by the safety timeout.
  // It must not contribute a spurious app-ready measurement.
  await page.route('**/os/Album.html*',route=>route.fulfill({
    contentType:'text/html',body:'<!doctype html><title>Silent fixture</title><main>Local timeout test</main>'
  }));
  await page.evaluate(()=>WarmthOS.nav('Album.html'));
  await done('Album',1);
  assert.deepEqual(await totals(),[1,3]);
  await page.evaluate(()=>WarmthOS.home());
  await done('Home',0);
  assert.deepEqual(await totals(),[1,4]);
  await page.waitForFunction(()=>WarmthFluid.snapshot()['home-frame']?.n===4);
  await open();
  // Delay just the measurement, not the animator or the app. RAF can
  // return zero. A subsequent navigation must retire that request.
  await page.evaluate(()=>{
    const request=window.requestAnimationFrame, cancel=window.cancelAnimationFrame;
    window.requestAnimationFrame=function(fn) {
      if(fn.name==='afterHomeReturn') { window.lateHomeFrame=fn;return 0; }
      return request.call(this,fn);
    };
    window.cancelAnimationFrame=function(id){
      if(id===0 && window.lateHomeFrame) {window.cancelledFrame=true;return;}
      return cancel.call(this,id);
    };
    returnWith('normal');
  });
  await done('Home',0);
  assert.equal(await page.evaluate(()=>typeof window.lateHomeFrame),'function');
  await open();
  assert.deepEqual(await page.evaluate(()=>{
    lateHomeFrame(performance.now());
    const report=WarmthFluid.snapshot();
    return [!!window.cancelledFrame,report['home-return'].n,report['home-frame'].n];
  }),[true,5,4]);
  console.log('✓ First frame after Home measured separately, stale callback discarded');
  console.log('✓ Delayed compositor signal, live Home tap, paused and slowed transitions, cold vs reused visit, fallback excluded');
},{width:390,height:844},page=>page.setDefaultTimeout(22000),{mobileTouch:true});
