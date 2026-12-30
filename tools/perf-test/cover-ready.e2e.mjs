// Exercise the real window manager, bridge and animation frame queue.
// The iframe load signal is delivered synchronously so the race reproduces
// on both fast and slow CI machines, without waiting for a network race.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,130)));
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    const settings={
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_cover_ready',login:'local',nick:'測試'})
    };
    for(const [k,v] of Object.entries(settings))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  assert.ok(home);
  await home.waitForFunction(()=>document.readyState==='complete');
  await home.evaluate(()=>{
    window.reveals=0;
    window.framesRun=0;
    window.addEventListener('wos:uncover',()=>reveals++);
  });
  const stable=d=>page.waitForFunction(n=>WarmthOS.depth===n&&!document.querySelector('.wos-moving'),d,{polling:70,timeout:30000});
  for(const when of ['during','before','after']){
    await page.evaluate(()=>WarmthOS.openApp('#/life/todos'));
    await stable(1);
    await home.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'),null,{polling:90});
    const step=await home.evaluate(when=>{
      const signals=()=>frameElement.dispatchEvent(new top.Event('load'));
      const cls=document.documentElement.classList;
      if(when==='before')signals();
      requestAnimationFrame(()=>framesRun++);
      const counts=[reveals,framesRun];
      top.WarmthOS.home();
      const gap=cls.contains('wos-covered')&&!cls.contains('wos-home-obscured');
      if(when==='during')signals();
      return {gap,counts};
    },when);
    assert.ok(step.gap,'Reached deferred uncover while Home was being shown');
    await stable(0);
    // Wait for the actual reveal and two paint opportunities in Home. A
    // software compositor can deliver even a native frame after 350 ms.
    // Don't wait for framesRun itself: loss or duplication must fail below.
    await home.waitForFunction(n=>reveals>n,step.counts[0],{polling:50,timeout:5000});
    await home.evaluate(()=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Home frame queue did not resume')),5000);
      requestAnimationFrame(()=>requestAnimationFrame(()=>{ clearTimeout(timer); resolve(); }));
    }));
    const result=await home.evaluate(when=>{
      if(when==='after')frameElement.dispatchEvent(new top.Event('load'));
      const cls=document.documentElement.classList;
      return {covered:cls.contains('wos-covered'),obscured:cls.contains('wos-home-obscured'),reveals,framesRun};
    },when);
    assert.deepEqual(result,{covered:false,obscured:false,reveals:step.counts[0]+1,framesRun:step.counts[1]+1},
      'Queued frames must resume exactly once when load arrives '+when+' reveal');
    console.log('✓',browser.browserType().name(),when,result);
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
