// Test both paths with the real shell, persisted local progress, and the
// shipped guide. Delay or fail the optional file, never replace the steps.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv,base}=await localBrowser();
const requests=[],errors=[];
let release;
const held=new Promise(done=>{ release=done; });
const until=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000});
const idle=()=>until(()=>window.WarmthOS?.homeReady && WarmthOS.current==='Home' &&
  WarmthOS.visible && !document.querySelector('#wos-splash') && !!window.YWTutorial);
const initial={v:1,steps:{'ch01.account':{s:'done',rev:1,at:321}},chapters:{},seen:{},log:[],rewards:{},at:321};
try {
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(/\/os\/tutorial\.json(\?|$)/,async route=>{
    const u=new URL(route.request().url());
    requests.push(u.pathname+u.search);
    if(requests.length===1)return route.fulfill({status:503,body:'retry later'});
    if(requests.length===2)await held;
    return route.fallback();
  });
  await page.addInitScript(({base,initial})=>{
    if(location.origin!==base||window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}});
    if(!sessionStorage.getItem('tut-test')){
      for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(key,'1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('yowen_session',JSON.stringify({id:'local_guide',login:'tester',nick:'測試'}));
      localStorage.setItem('warmth.tutorial',JSON.stringify(initial));
      sessionStorage.setItem('tut-test','1');
    }
    sessionStorage.setItem('warmth.intro.session','1');
    const start=window.setInterval,stop=window.clearInterval;
    window.guideLoops=new Map();
    window.setInterval=function(fn,interval,...args){
      const id=start.call(window,fn,interval,...args);
      if(new Error().stack?.includes('/yw-tutorial.js'))guideLoops.set(id,interval);
      return id;
    };
    window.clearInterval=function(id){guideLoops.delete(id);return stop.call(window,id);};
  },{base,initial});
  const loops=()=>page.evaluate(()=>[...guideLoops.values()]);
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.tutorial')));
  const home=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await idle();
  };
  const nav=async(name)=>{
    await page.evaluate(n=>WarmthOS.nav(n+'.html'),name);
    await until(n=>WarmthOS.current===n&&document.querySelector('.wos-win.top.ready')?.dataset.page===n,name);
  };
  await page.goto(base+'/index.html?from=intro');
  await idle();
  assert.deepEqual(await loops(),[]);
  assert.deepEqual(requests,[]);
  assert.ok(await page.evaluate(()=>YWTutorial.startChat()));
  await until(()=>WarmthOS.current==='FirstChat'&&document.querySelector('.wos-win.top.ready iframe')?.contentDocument?.querySelector('#draft'));
  await home();
  assert.deepEqual(requests,[],'no advanced guide request at Home or in the nine-turn local room');
  assert.deepEqual(await read(),initial);
  console.log('Home and the local guide are independent of the advanced guide and its timers.');

  await nav('Help');
  const help=page.frameLocator('.wos-win.top iframe');
  await help.locator('[data-h=retry]').waitFor({state:'visible'}).catch(async err=>{
    console.error('Guide requests',requests,'errors',errors,'wait state',await help.locator('.hp-wait').allTextContents());
    throw err;
  });
  assert.deepEqual(requests,['/os/tutorial.json']);
  assert.deepEqual(await read(),initial,'failed guide fetch must not reset steps or version');
  assert.ok(await help.locator('[data-h=first-chat]').isEnabled());
  await help.locator('[data-h=retry]').click();
  await page.evaluate(()=>{
    // Closing an exercise while the content is pending must not take us
    // into that exercise once the shared request eventually completes.
    const pending=YWTutorial.start('ch03');
    YWTutorial.pause();
    window.waiting=Promise.all([YWTutorial.ready,YWTutorial.ready,pending]);
    YWTutorial.emit('message_sent',{content:'do not keep this'});
    YWTutorial.emit('message_sent');
  });
  await until(()=>!document.querySelector('.wos-win.top iframe').contentDocument.querySelector('[data-h=retry]'));
  release();
  assert.deepEqual(await page.evaluate(()=>window.waiting),[true,true,false]);
  assert.equal(await page.evaluate(()=>YWTutorial.running),null);
  await help.locator('.hp-hero').waitFor({state:'visible'});
  assert.deepEqual(requests,['/os/tutorial.json','/os/tutorial.json']);
  const saved=await read();
  assert.deepEqual(saved.steps['ch01.account'],initial.steps['ch01.account']);
  assert.equal(saved.steps['ch04.send'].s,'done');
  assert.equal(saved.log.filter(r=>r[2]==='ch04.send').length,1);
  assert.ok(!JSON.stringify(saved).includes('do not keep this'));
  assert.equal(await page.evaluate(()=>YWTutorial.chapters().length),16);
  console.log('One explicit retry, concurrent readers share the file, no lost progress or event payloads.');

  await home();
  await nav('Create');
  await home();
  await page.waitForTimeout(1100);
  assert.equal(await page.locator('.ywt-hint').count(),0);
  assert.equal(await page.evaluate(()=>!!YWTutorial.state().seen.Create),false);
  await nav('Create');
  await page.locator('.ywt-hint.on').waitFor();
  await home();
  await page.locator('.ywt-hint').waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>!!YWTutorial.state().seen.Create),true);
  assert.deepEqual(await loops(),[]);
  console.log('A cancelled first hint is still available on a later visit.');

  assert.ok(await page.evaluate(()=>YWTutorial.start('ch02',{restart:true})));
  await until(()=>WarmthOS.current==='Library' && !!YWTutorial.running);
  assert.deepEqual(await loops(),[140]);
  const visible=async state=>page.evaluate(show=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:!show});
    document.dispatchEvent(new Event('visibilitychange'));
  },state);
  await visible(false);
  assert.deepEqual(await loops(),[]);
  await visible(true);
  await visible(true);
  assert.deepEqual(await loops(),[140]);
  await page.evaluate(()=>{YWTutorial.next();YWTutorial.pause();YWTutorial.start('ch03',{restart:true});});
  await until(()=>YWTutorial.running?.ch==='ch03');
  await page.waitForTimeout(1150);
  assert.equal(await page.evaluate(()=>YWTutorial.running?.ch),'ch03','previous completion timer must not skip the new chapter');
  await page.evaluate(()=>YWTutorial.pause());
  assert.deepEqual(await loops(),[]);
  // Re-enter through the same local test path. Reloading a bare root is
  // a real sign-in flow that is not available to this isolated account.
  await page.goto(base+'/index.html?from=intro');
  await idle();
  await page.locator('.ywt-pill.on').waitFor({state:'visible'});
  await page.locator('.ywt-pill [data-p=go]').click();
  await until(()=>YWTutorial.running?.ch==='ch03');
  assert.deepEqual(await loops(),[140]);
  await page.evaluate(()=>YWTutorial.stop());
  assert.deepEqual(await loops(),[]);
  assert.deepEqual(errors,[]);
  console.log('No idle timer, one visual tracker in active practice, resume on returning, no stale advance.');
}finally{
  release();
  await browser.close();
  srv.close();
}
