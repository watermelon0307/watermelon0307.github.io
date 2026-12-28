// Use Home, the real app manager and a saved Component Studio board. No
// system notifications, mic, model, timers or settings outside this profile.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[],requests=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try{
  await page.route('**/yw-timelab.js*',async route=>{
    requests.push(route.request().frame().url().includes('Home.dc'));
    if(requests.length===1)return route.fulfill({status:503,body:'unavailable'});
    await route.continue();
  });
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.market.builtin','["timelab"]');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_pulse',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  await home.waitForFunction(()=>!!window.WOS?.instance()?.tick);
  assert.deepEqual(requests,[]);
  await home.evaluate(()=>{
    const i=WOS.instance();
    window.counts={pulses:0,external:0};
    for(const [key,k] of [['homePulse','pulses'],['extRead','external']]){
      const orig=i[key].bind(i);
      i[key]=(...args)=>{counts[k]++;return orig(...args);};
    }
  });
  const cover=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
    await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Notes"]') &&
      !document.querySelector('.wos-moving,.wos-slash'));
    await home.waitForFunction(()=>WOS.instance()._homeCovered,null,{polling:70});
  };
  const uncover=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
    await home.waitForFunction(()=>WOS.instance().homeVisible() && WOS.instance().tick);
  };
  const counters=()=>home.evaluate(()=>({...counts,on:!!WOS.instance().tick}));
  await cover();
  const old=await counters();
  assert.equal(old.on,false);
  await page.waitForTimeout(4350);
  assert.deepEqual(await counters(),old);
  assert.deepEqual(requests,[]);
  // Only simulate the local call view state. Never open the microphone.
  await home.evaluate(()=>WOS.instance().setState({call:{phase:'live',dir:'out',num:'測試'},secs:2}));
  await home.waitForFunction(()=>WOS.instance().state.secs>2,null,{polling:90});
  await home.evaluate(()=>WOS.instance().setState({call:null,secs:0}));
  await home.waitForFunction(()=>!WOS.instance().tick,null,{polling:80});
  await uncover();
  await home.evaluate(()=>{
    // Duplicate announcements must not create a second interval.
    const before=WOS.instance().tick;
    for(let n=0;n<10;n++)document.dispatchEvent(new Event('wos:shown'));
    if(WOS.instance().tick!==before)throw Error('duplicate timer');
  });
  const a=await counters();
  await home.waitForFunction(n=>counts.pulses>n,a.pulses);
  assert.ok((await counters()).pulses>a.pulses);
  assert.deepEqual(requests,[]);
  const board=await home.evaluate(()=>{
    const i=WOS.instance(), id='pulse_board';
    localStorage.setItem('warmth.cs',JSON.stringify({v:1,home:[id],boards:[{
      id,name:'專注',items:[{id:'clock01',type:'timelab',layout:{x:24,y:126,width:324,height:214}}]}]}));
    i.csCheckBoards();
    return i.state.L.pages.length;
  });
  await home.evaluate(page=>WOS.instance().setState({page}),board);
  const retry=home.locator('.gne .gneb',{hasText:'重試'});
  await retry.waitFor();
  await page.waitForTimeout(1350);
  assert.deepEqual(requests,[true]);
  await retry.click();
  await home.waitForFunction(()=>!!window.YWTimeLab && !!WOS.instance()._tlOn);
  const start=home.locator('.gnbt button[aria-label="開始"]').first();
  await start.waitFor();
  assert.deepEqual(requests,[true,true]);
  await start.click();
  await home.waitForFunction(()=>YWTimeLab.running(YWTimeLab.load().t));
  await cover();
  const active=await counters();
  assert.ok(active.on);
  await home.waitForFunction(n=>counts.pulses>n,active.pulses,{polling:90});
  assert.equal((await counters()).external,active.external);
  await uncover();
  await home.locator('.gnbt button[aria-label="暫停"]').first().click();
  await home.waitForFunction(()=>!YWTimeLab.running(YWTimeLab.load().t));
  assert.deepEqual(requests,[true,true]);
  // A paused widget has no background work. Storage events from the
  // same store in another frame can wake it and put it back to sleep without showing Home.
  await cover();
  assert.equal((await counters()).on,false);
  const other=page.frames().find(f=>f.url().includes('/Notes.dc.html'));
  await other.addScriptTag({url:base+'/yw-timelab.js'});
  await other.evaluate(()=>YWTimeLab.act('toggle'));
  await home.waitForFunction(()=>!!WOS.instance().tick,null,{polling:80});
  await other.evaluate(()=>YWTimeLab.act('toggle'));
  await home.waitForFunction(()=>!WOS.instance().tick,null,{polling:80});
  await uncover();
  await home.evaluate(()=>WOS.instance().setState({page:0}));
  await cover();
  assert.equal((await counters()).on,false);
  await uncover();
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'other'}})));
  await home.waitForFunction(()=>WOS.instance()._homeRetired && !WOS.instance().tick && !WOS.instance()._tlOn,null,{polling:80});
  assert.deepEqual(errors,[]);
  console.log('✓ Home pauses when covered, keeps active focus, loads only on demand, retries once and retires on account change');
}finally{
  await browser.close();
  srv.close();
}
