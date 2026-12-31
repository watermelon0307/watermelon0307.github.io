// The desktop can recover its motion budget on a static frame. It must
// not immediately allocate the scene that caused the preceding slowdown.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

for(const [width,height] of [[390,844],[1024,768]]){
  let requests=0;
  const {page,browser,base,srv}=await localBrowser({width,height},[],{
    mobileTouch:true,serve(req,res,path){
      if(!/^os\/(Abyss|Amethyst)\.html$/.test(path))return;
      // Deliberately fail the optional asset; the test observes its mount,
      // request count and cleanup, without assuming WebGL on the test runner.
      ++requests;
      res.writeHead(503,{'content-type':'text/plain'}).end();
      return true;
    }
  });
  const errors=[];
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
  try {
    await page.addInitScript(()=>{
      if(top!==window)return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(key,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      localStorage.setItem('warmth.create.auto','off');
      sessionStorage.setItem('warmth.3d.gpu',JSON.stringify({ok:true,soft:false}));
      // Hold just the budget sampler. Let ordinary rAFs, timers and the
      // wallpaper's real idle callback run in both browser engines.
      const original=window.requestAnimationFrame, cancel=window.cancelAnimationFrame, queue=[];
      let id=-1;
      window.requestAnimationFrame=fn=>{
        if(fn.name!=='frame')return original.call(window,fn);
        const ticket=id--;
        queue.push({ticket,fn});
        return ticket;
      };
      window.cancelAnimationFrame=handle=>{
        const i=queue.findIndex(x=>x.ticket===handle);
        if(i<0)return cancel.call(window,handle);
        queue.splice(i,1);
      };
      window.feedSample=slow=>{
        if(!queue.length)throw Error('missing frame sample');
        let time=performance.now(),limit=150;
        while(queue.length && --limit)queue.shift().fn(time+=slow?1200:16);
        if(queue.length)throw Error('unbounded frame sampling');
      };
      window.releaseFrames=()=>{window.requestAnimationFrame=original;window.cancelAnimationFrame=cancel;};
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_wall',login:'wall',nick:'測試'}));
      for(const k of ['deviceMemory','hardwareConcurrency'])Object.defineProperty(navigator,k,{value:8});
      try{Object.defineProperty(navigator,'connection',{value:{effectiveType:'4g',saveData:false}});}catch{}
    });
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady);
    // Set the user's own theme only after account-scoped storage is active.
    await page.evaluate(()=>{
      localStorage.setItem('warmth.wallpaper',JSON.stringify({v:2,id:'dream:'+WarmthOS.dreamTheme}));
      window.dispatchEvent(new StorageEvent('storage',{key:'warmth.wallpaper'}));
    });
    const scene=page.locator('.wos-opening-frame');
    assert.equal(await page.evaluate(()=>WarmthOS.liveWall),true);
    if(width===390){
      // A visit to another tab can interrupt the first few frames. Let
      // the shell process both events, then stall the *new* probe.
      await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{value:true,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      assert.ok(await page.evaluate(()=>WarmthFluid.checkingHome),'resume opening sample');
    }
    await page.waitForTimeout(6000);
    assert.equal(await scene.count(),0,'the home probe is still in progress');
    assert.equal(requests,0);
    if(width===1024) {
      assert.equal(await page.evaluate(()=>{
        const home=document.querySelector('.wos-win iframe');
        WarmthOS.navStart(home.contentWindow);
        window.feedSample(false);
        return WarmthOS.homeReady;
      }),false);
      // Even if the idle callback runs and the first sample is complete,
      // do not construct the 3D host during a new unready home load.
      await page.waitForTimeout(6100);
      assert.equal(await page.evaluate(()=>WarmthOS.homeReady),false);
      assert.equal(requests,0,'background started before the active home was ready');
      await page.evaluate(()=>{
        WarmthOS.screenReady(null,null,document.querySelector('.wos-win iframe').contentWindow);
        WarmthFluid.sample(true);
      });
    }
    const run=await page.evaluate(()=>{
      window.feedSample(true);
      const limited=WarmthFluid.policy.adaptive;
      WarmthFluid.sample(true);
      window.feedSample(false);
      window.releaseFrames();
      const {adaptive,preload}=WarmthFluid.policy;
      return {limited,adaptive,preload,live:WarmthOS.liveWall,
        setting:localStorage.getItem('warmth.livewall'),auto:localStorage.getItem('warmth.livewall.auto')};
    });
    assert.deepEqual(run,{limited:true,adaptive:false,preload:true,live:false,setting:null,auto:null});
    await page.waitForTimeout(2000);
    assert.equal(await scene.count(),0);
    assert.equal(requests,0);
    const requestScene=()=>page.waitForResponse(r=>/^\/os\/(Abyss|Amethyst)\.html$/.test(new URL(r.url()).pathname));
    await Promise.all([requestScene(),page.evaluate(()=>WarmthOS.setLiveWall(true))]);
    await scene.waitFor({state:'attached'});
    assert.equal(await page.evaluate(()=>WarmthOS.liveWall),true);
    assert.equal(requests,1);
    // A lost GL context can be reported twice by one scene. Only the
    // current frame is allowed to trigger a recovery.
    const loss=()=>page.evaluate(()=>{
      const f=document.querySelector('.wos-opening-frame');
      window.firstLost ||= f.contentWindow;
      WarmthOS.dream('lost',null,f.contentWindow);
      return !f.isConnected;
    });
    assert.equal(await loss(),true,'release before retry');
    await requestScene();
    await page.evaluate(()=>WarmthOS.dream('lost',null,firstLost));
    assert.equal(await scene.count(),1);
    assert.equal(await loss(),true);
    await page.waitForTimeout(5400);
    assert.equal(requests,2,'no unbounded GL reloads');
    assert.equal(await page.evaluate(()=>WarmthOS.liveWall),false);
    assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.livewall')),'on');
    await Promise.all([requestScene(),page.evaluate(()=>WarmthOS.setLiveWall(true))]);
    assert.equal(requests,3,'manual retry');
    await page.evaluate(()=>WarmthOS.setLiveWall(false));
    await scene.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>WarmthOS.liveWall),false);
    assert.deepEqual(errors,[]);
    console.log('✓',width,'automatic wallpaper paused, UI restored, explicit override and cleanup');
  } finally {
    await browser.close();srv.close();
  }
}
