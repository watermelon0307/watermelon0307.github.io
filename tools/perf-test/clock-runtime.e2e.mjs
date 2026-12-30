// The same clock stays mounted while a different app covers it and in the
// recent-app cache. Exercise its real countdown, shell controls and stopwatch.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const width=Number(process.env.ALARM_WIDTH||390),height=Number(process.env.ALARM_HEIGHT||844);
const {browser,page,base,srv}=await localBrowser({width,height},[],{mobileTouch:true,timezoneId:'Asia/Taipei'});
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(20000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible && window.YWPhoneAgent?.clock,null,{timeout:45000});
  await page.evaluate(()=>{
    const timer=WarmthIsland.timer, sync=timer.sync, ended=timer.ended;
    window.timerSyncs=0;window.timerEnds=0;
    timer.sync=function(...args){ ++timerSyncs; return sync.apply(this,args); };
    timer.ended=function(...args){ ++timerEnds; return ended.apply(this,args); };
    WarmthOS.nav('Clock.dc.html');
  });
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Clock"] iframe')?.contentWindow.WOS?.instance()?.clockIsland);
  const frame=page.frames().find(f=>f.url().includes('Clock.dc.html'));
  const tab=name=>frame.locator('[data-wk-capsule="clock-tabs"] button',{hasText:name}).tap();
  const until=condition=>frame.waitForFunction(condition,null,{polling:40});
  const park=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>document.querySelector('.wos-win.warm[data-page="Clock"]'));
    await until(()=>!WOS.instance().clockVisible);
  };
  const back=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Clock.dc.html'));
    await until(()=>WOS.instance().clockVisible);
  };
  const now=()=>frame.evaluate(()=>{
    const c=WOS.instance(),s=c.state;
    return {now:s.now,tick:!!c.tick,fast:!!c.fast,left:s.tm.left,timer:!!c.tmI,
      sw:s.sw.acc+(s.sw.run?s.now-s.sw.start:0),count:window.clockRenders};
  });
  await frame.evaluate(()=>{
    const c=WOS.instance(),render=c.renderVals;
    window.clockRenders=0;
    c.renderVals=function(...args){++window.clockRenders;return render.apply(this,args)};
  });
  await tab('碼錶');
  await frame.evaluate(()=>WOS.instance().renderVals().swMain());
  await until(()=>WOS.instance().fast);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await page.waitForFunction(()=>WarmthOS.current==='Settings');
  await until(()=>!WOS.instance().clockVisible);
  const paused=await now();
  assert(!paused.fast&&!paused.tick);
  await page.waitForTimeout(1350);
  assert.deepEqual(await now(),paused,'A covered stopwatch must not redraw');
  await page.evaluate(()=>WarmthOS.back());
  await until(()=>WOS.instance().fast);
  assert((await now()).sw>paused.sw+1000,'elapsed time includes the hidden interval');
  await tab('計時器');
  await until(()=>!WOS.instance().fast);
  await frame.evaluate(()=>WOS.instance().startTimer(45));
  await page.waitForFunction(()=>WarmthIsland.timer.get()?.total===45000);
  const initial=await now();
  await until(()=>WOS.instance().state.tm.left<44300);
  assert((await now()).left<initial.left);
  await park();
  const hidden=await now();
  assert(hidden.timer&&!hidden.tick&&!hidden.fast);
  await page.waitForTimeout(1350);
  assert.deepEqual(await now(),hidden,'only the deadline may remain scheduled while parked');
  assert.equal(await page.evaluate(()=>timerSyncs),1,'display ticks do not change the shell deadline');
  const island=page.locator('#wos-island .isl');
  await island.press('ArrowDown');
  const toggle=page.locator('#wos-island [data-a="t-toggle"]');
  await toggle.evaluate(el=>{
    window.timerButton=el;
    document.documentElement.classList.add('test-press');
  });
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    document.documentElement.classList.remove('test-press');
    done();
  }))));
  await toggle.tap();
  await page.waitForFunction(()=>WarmthIsland.timer.get()?.paused);
  await page.waitForFunction(()=>window.timerButton?.textContent==='繼續');
  assert.equal(await toggle.evaluate(el=>el===window.timerButton),true);
  const left=await page.evaluate(()=>WarmthIsland.timer.get().left);
  assert(left<hidden.left);
  assert.equal((await now()).timer,false);
  await page.waitForTimeout(460);
  assert.equal(await page.evaluate(()=>WarmthIsland.timer.get().left),left);
  await toggle.tap();
  await page.waitForFunction(()=>WarmthIsland.timer.get()?.paused===false);
  assert.equal((await now()).timer,true);
  await page.waitForFunction(()=>window.timerButton?.textContent==='暫停');
  assert.equal(await toggle.evaluate(el=>el===window.timerButton),true);
  await page.locator('#wos-island [data-a="t-cancel"]').tap();
  await until(()=>!WOS.instance().state.tm.run);
  assert.equal(await page.evaluate(()=>WarmthIsland.timer.get()),null);
  await back();
  assert.equal((await now()).timer,false);
  console.log('PASS background rendering stops, elapsed time, pause, resume and cancellation');

  await frame.evaluate(()=>WOS.instance().startTimer(2));
  await page.waitForFunction(()=>WarmthIsland.timer.get()?.total===2000);
  await park();
  await page.waitForFunction(()=>!WarmthIsland.timer.get());
  await until(()=>!WOS.instance().state.tm.run && !WOS.instance().state.ring);
  assert.equal((await now()).timer,false);
  const stop=page.locator('#wos-island [data-a="timerstop"]');
  await stop.waitFor();
  assert.equal(await stop.count(),1);
  await stop.tap();
  const rings=await page.evaluate(()=>timerEnds);
  await back();
  await frame.evaluate(()=>WOS.instance().startTimer(1));
  await until(()=>WOS.instance().state.ring?.kind==='timer');
  assert.equal(await page.evaluate(()=>WarmthIsland.timer.get()),null);
  assert.equal(await page.evaluate(()=>timerEnds),rings+1);
  await frame.evaluate(()=>WOS.instance().stopRing());
  await until(()=>!WOS.instance().state.ring);
  console.log('PASS foreground and background timer expiry without a stale ring');

  await page.evaluate(()=>WarmthFluid.save({mode:'eco'}));
  await frame.evaluate(()=>WOS.instance().startTimer(60));
  await page.waitForFunction(()=>WarmthIsland.timer.get()?.total===60000);
  const end=await page.evaluate(()=>WarmthIsland.timer.get().endAt);
  await park();
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Notes"]'));
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>!document.querySelector('.wos-win[data-page="Clock"]'));
  assert.equal(await page.evaluate(()=>WarmthIsland.timer.get().endAt),end);
  await island.press('ArrowDown');
  await toggle.tap();
  await page.waitForFunction(()=>WarmthIsland.timer.get()?.paused);
  const remaining=await page.evaluate(()=>WarmthIsland.timer.get().left);
  assert(remaining>0&&remaining<60000);
  await page.locator('#wos-island [data-a="t-open"]').tap();
  await page.waitForFunction(()=>{
    const f=document.querySelector('.wos-win.top.ready[data-page="Clock"] iframe');
    return f?.contentWindow.WOS?.instance()?.state.tm.paused;
  });
  const restored=page.frames().find(f=>f.url().includes('Clock.dc.html'));
  assert.notEqual(frame,restored);
  assert.equal(await restored.evaluate(()=>WOS.instance().state.tm.left),remaining);
  await restored.evaluate(()=>WOS.instance().renderVals().tmCancel());
  await page.waitForFunction(()=>!WarmthIsland.timer.get());
  // The clock can reconnect before React commits its restored state.
  // Cancel in the same turn, so both updates share one render.
  for(const paused of [true,false]){
    const state=await restored.evaluate(paused=>{
      const clock=WOS.instance(),timer=top.WarmthIsland.timer;
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      timer.sync({paused,run:!paused,total:60000,left:41000,endAt:Date.now()+41000});
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
      const {run,paused:held}=clock.state.tm;
      clock.renderVals().tmCancel();
      return {run,held};
    },paused);
    assert.deepEqual(state,{run:!paused,held:paused});
    await page.waitForFunction(()=>!WarmthIsland.timer.get());
  }
  console.log('PASS immediate cancellation during paused and running restore');
  assert.deepEqual(errors,[]);
  console.log('PASS real eviction, pause with no Clock document and restore in a new document');
}finally{
  await browser.close();
  srv.close();
}
