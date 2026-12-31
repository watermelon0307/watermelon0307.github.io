// Actual Home frame and renderer. No browser profile, geolocation or external weather service.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const reduced=process.env.HOME_REST_REDUCED==='1';
const behind=process.env.HOME_REST_LATE==='covered';
const fault=process.env.HOME_REST_RESOURCE||'';
assert.ok(['','scans','removed','wb','wb-core','wb-shapes','overlap'].includes(fault));
const blocked=fault==='overlap'?'wb-core':fault==='removed'?'wb':fault;
let attempts=0;
const delayed=behind||process.env.HOME_REST_LATE==='1';
const width=Number(process.env.HOME_REST_WIDTH||390);
let release,pending=false,started;
const loading=new Promise(resolve=>{started=resolve});
const gate=new Promise(r=>{release=r});
const {browser,page,base,srv}=await localBrowser({width,height:844},[],{
  mobileTouch:true,
  async serve(req,res,path){
    if(fault && path==='os/weather-bottle/'+blocked+'.js'){
      attempts++;
      if(fault==='removed' || fault==='overlap'){ started(); await gate; }
      else if(attempts===1){
        res.writeHead(503,{'cache-control':'no-store'}).end();
        return true;
      }
    }
    if(delayed && path==='os/weather-bottle/wb.js'){
      pending=true;
      started();
      await gate;
    }
    return false;
  }
});
const errors=[],downloads=[];
const layout=process.env.HOME_REST_LAYOUT||'chosen';
assert.ok(['fresh','legacy','chosen'].includes(layout));
page.on('request',req=>{
  const path=new URL(req.url()).pathname;
  if(/\/(?:wb(?:-3d|-shapes|-tile-worker)?|three\.min)\.js$/.test(path))downloads.push(path);
});
page.on('pageerror',e=>errors.push(e.message.slice(0,130)));
let home;
async function exercise(){
  if(reduced)await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(({profile,fault})=>{
    if(window===top){
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      sessionStorage.setItem('warmth.intro.session','1');
      for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
        'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'u_desk_rest',login:'local',nick:'測試'}),
        'warmth.bottle.v1':JSON.stringify({v:1,city:{name:'雲岸',lat:25.03,lon:121.57},quality:'2d',src:'real'})}))localStorage.setItem(k,v);
      window.reportWeather=(temp,code)=>{
        const t=Date.now(),start=new Date();
        start.setHours(0,0,0,0);
        localStorage.setItem('warmth.bottle.wx',JSON.stringify({'25.03,121.57':{at:t,seen:t,tried:t,fails:0,err:'',dust:null,dustAt:0,
          data:{off:-start.getTimezoneOffset()*60,tz:'',cur:{t,temp,feels:temp,hum:70,code,precip:0,wind:8,gust:12,cloud:20,isDay:1},
            hourly:[],daily:[{t:start.getTime(),hi:28,lo:15,code}]}}}));
      };
      reportWeather(22,3);
      // A new profile hides legacy w3. A tile placed by the user has its
      // own id. Keep a saved widget fixture distinct from either default.
      if (profile!=='fresh') {
        localStorage.setItem('warmth.home.duo','1');
        localStorage.setItem('warmth.home.widgets',JSON.stringify({v:1,seq:6,list:[
          ...(fault==='wb-core'?[]:[{id:'w1',k:'wx',sz:'s',p:0}]),{id:profile==='legacy'?'w3':'w5',k:'bottle',sz:'s',p:0}
        ]}));
      }
      return;
    }
    // Chromium can run this init script before exposing the final frame URL.
    if(fault==='scans'){
      const find=Document.prototype.querySelectorAll;
      window.widgetScans=0;
      Document.prototype.querySelectorAll=function(sel){
        if(sel==='.wbt[data-wb]') window.widgetScans++;
        return find.call(this,sel);
      };
    }
    window.tiles=[];
    window.tileRefreshes=0;
    Object.defineProperty(window,'WBCore',{configurable:true,set(core){
      Object.defineProperty(window,'WBCore',{value:core,writable:true,configurable:true});
      const makeWeather=core.makeWeather;
      core.makeWeather=function(...args){
        const wx=makeWeather.apply(this,args);
        const refresh=wx.refresh;
        wx.refresh=function(...args){ window.tileRefreshes++; return refresh.apply(this,args); };
        return wx;
      };
    }});
    // Observe real handles without introducing a new diagnostic API in Home.
    Object.defineProperty(window,'WeatherBottle',{configurable:true,set(api){
      Object.defineProperty(window,'WeatherBottle',{value:api,writable:true,configurable:true});
      const mount=api.mount;
      api.mount=function(host,options){
        const ready=mount.apply(this,arguments);
        if(host.classList.contains('wbt-b'))ready.then(h=>tiles.push(h),()=>{});
        return ready;
      };
    }});
    window.tile=()=>tiles.find(h=>h.canvas.isConnected && h.stats().running);
    window.resting=()=>document.documentElement.hasAttribute('data-wos-home-rest');
    window.snow=()=>document.getAnimations().filter(a=>a.animationName==='hsnFall'&&a.playState==='running').length;
  },{profile:layout,fault});
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  assert.ok(home);
  const wait=(fn,arg=null)=>home.waitForFunction(fn,arg,{timeout:29500});
  const read=()=>home.evaluate(()=>({rest:resting(),snow:snow(),frames:tile()?.stats().frames,temp:tile()?.info().temp,tiles:tiles.length}));
  const wake=type=>home.evaluate(type=>document.dispatchEvent(new Event(type,{bubbles:true})),type);
  if(fault==='scans'){
    assert.equal(layout,'fresh');
    const scans=await home.evaluate(async()=>{
      window.widgetScans=0;
      for(let i=0;i<6;i++){
        const a=document.createElement('span');
        document.body.append(a);
        a.remove();
        await new Promise(ok=>setTimeout(ok,140));
      }
      return window.widgetScans;
    });
    assert.equal(scans,0,'Unrelated Home updates must not rescan the document for weather tiles');
  }
  if(layout!=='chosen'){
    await wait(()=>resting() && WarmthDesk && document.querySelector('#hmroot'));
    assert.deepEqual(downloads,[]);
    assert.equal(await home.evaluate(()=>tiles.length),0);
    if (layout==='legacy')assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.home.widgets')).list[1].id),'w3');
    assert.deepEqual(errors,[]);
    console.log('✓',layout,'no hidden tile mount or 3D downloads, original storage unchanged');
    return;
  }
  if(fault){
    const tileHost=home.locator('.wbt[data-wb]').first();
    await tileHost.waitFor({state:'attached'});
    if(fault==='removed' || fault==='overlap'){
      assert.ok(await Promise.race([loading.then(()=>true),page.waitForTimeout(6000).then(()=>false)]));
      if(fault==='removed'){
        await home.evaluate(()=>{
          const app=WOS.instance();
          app.setState({wl:app.state.wl.filter(w=>w.k!=='bottle')});
        });
        await tileHost.waitFor({state:'detached'});
      }else{
        await wait(()=>!!window.WeatherBottle);
        await page.waitForTimeout(260);
      }
      release();
    }else{
      // Observe a genuine failed download. No timer should retry while
      // the desktop is covered, even if the device comes back online.
      await wait(()=>document.querySelector('.wbt-s')?.textContent===WOS.instance().homeText('載入失敗'));
      assert.equal(attempts,1);
      await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
      await wait(()=>document.documentElement.classList.contains('wos-covered'));
      await home.evaluate(()=>window.dispatchEvent(new Event('online')));
      await page.waitForTimeout(250);
      assert.equal(attempts,1);
      await page.evaluate(()=>WarmthOS.home());
    }
    if(fault==='removed'){
      await wait(()=>!!window.WeatherBottle);
      await page.waitForTimeout(480);
      assert.deepEqual(await home.evaluate(()=>[tiles.length,WeatherBottle.count()]),[0,0],'Never start a removed widget');
    }else{
      await wait(()=>tile()?.info().temp===22);
      assert.equal(await tileHost.locator('.wbt-t').count(),1);
      assert.equal(await tileHost.locator('canvas').count(),1);
      await home.evaluate(()=>{for(let i=0;i<4;i++)window.dispatchEvent(new Event('online'));});
      assert.equal(attempts,fault==='overlap'?1:2);
      assert.equal(await home.evaluate(()=>WeatherBottle.count()),1);
    }
    assert.deepEqual(errors,[]);
    console.log('✓ Weather resource lifecycle',fault,attempts);
    return;
  }
  if(process.env.HOME_REST_LIBRARY==='1'){
    await wait(()=>tile()?.stats().mode==='3d' && tile()?.info().temp===22 &&
      !document.documentElement.hasAttribute('data-wos-home-start'));
    const search=home.locator('.hl-btn[aria-label*="App"]');
    const close=home.locator('.hl-close').first();
    const covered=()=>home.evaluate(()=>{
      const h=tiles.find(h=>h.canvas.isConnected);
      return [resting(),h.stats().running,h.stats().frames,h.info().temp,h.canvas.toDataURL()===window.coverImage];
    });
    const open=async()=>{
      await search.click({timeout:25000});
      await home.locator('.hl-pane.on .hl-choice[data-find=tasks]').waitFor({timeout:20000});
      await wait(()=>!tile() && resting());
    };
    await open();
    const decorations=await home.evaluate(()=>document.getAnimations()
      .filter(a=>['bob','tw','hsnFall'].includes(a.animationName)&&a.playState==='running')
      .map(a=>a.animationName));
    assert.deepEqual(decorations,[],'Covered Home has no running ambient decorations');
    await home.evaluate(()=>{window.coverImage=tiles.find(h=>h.canvas.isConnected).canvas.toDataURL();});
    const [idle,running,frames,temp,unchanged]=await covered();
    assert.deepEqual([idle,running,temp,unchanged],[true,false,22,true]);
    await home.locator('.hl-pane.on input').first().fill('行事曆');
    await page.evaluate(()=>reportWeather(17,61));
    await wait(()=>tiles.find(h=>h.canvas.isConnected)?.info().temp===17);
    await page.waitForTimeout(450);
    assert.deepEqual(await covered(),[true,false,frames,17,true]);
    await close.click({timeout:18000});
    await wait(()=>!resting()&&tile()?.info().temp===17 && tile().canvas.toDataURL()!==coverImage);
    if(reduced)assert.equal((await read()).frames,0);
    else await wait(n=>tile()?.stats().frames>n,frames);
    await open();
    await home.locator('.hl-pane.on input').first().press('Escape');
    await wait(()=>!document.documentElement.hasAttribute('data-wos-home-library') && !!tile());
    assert.equal((await read()).temp,17);
    assert.deepEqual(errors,[]);
    console.log('✓',browser.browserType().name(),width,{reduced,frames},'App search stopped Home drawing, preserved the current bitmap and resumed with the latest weather');
    return;
  }
  if(reduced){
    await wait(()=>tile()?.info().temp===22);
    await wake('pointerdown');
    const frozen=await read();
    await page.waitForTimeout(500);
    assert.equal(frozen.frames,0);
    assert.equal((await read()).frames,0,'Reduced motion keeps a still Home tile from the first frame');
    await page.evaluate(()=>reportWeather(17,61));
    await wait(()=>tile()?.info().temp===17);
    assert.equal((await read()).frames,0);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await wake('keydown');
    await wait(()=>tile()?.stats().frames>=2);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForTimeout(250);
    const frames=(await read()).frames;
    await wake('pointerdown');
    await page.waitForTimeout(550);
    assert.equal((await read()).frames,frames);
    assert.deepEqual(errors,[]);
    console.log('✓',browser.browserType().name(),width,'reduce on → off → on',frozen,await read());
    return;
  }
  if(delayed){
    let limit;
    try{
      await Promise.race([loading,new Promise((_,reject)=>{
        limit=setTimeout(()=>reject(Error('Weather renderer did not start loading')),18000);
      })]);
    }finally{ clearTimeout(limit); }
  }
  if(behind){
    assert.ok(delayed && pending,'Load started on a visible desktop');
    await page.evaluate(()=>WarmthOS.openApp('#/life/todos'));
    const covered=()=>document.documentElement.classList.contains('wos-covered')||document.documentElement.classList.contains('wos-parked');
    await home.waitForFunction(covered,null,{polling:100,timeout:25000});
    release();
    // Bridge pauses animation frames while covered, so poll with a clock.
    await home.waitForFunction(()=>tiles.some(h=>h.canvas.isConnected),null,{polling:100,timeout:24000});
    await page.waitForTimeout(300);
    const hidden=await home.evaluate(()=>tiles.filter(h=>h.canvas.isConnected).map(h=>[h.stats().running,h.stats().frames]));
    assert.ok(hidden.length && hidden.every(([run,f])=>!run && !f),'Covered widget must not start its weather clock or animation: '+JSON.stringify(hidden));
    assert.equal(await home.evaluate(()=>tileRefreshes),0,'No weather refresh while covered at mount');
    if(process.env.HOME_REST_RACE==='1'){
      await page.waitForFunction(()=>WarmthOS.depth===1&&!document.querySelector('.wos-moving'));
      const state=await home.evaluate(()=>{
        const cls=document.documentElement.classList;
        const before=cls.contains('wos-covered');
        top.WarmthOS.home();
        // Deliver the iframe notification in the narrow interval between the
        // return decision and the deferred uncover (even at high frame rates).
        const during=cls.contains('wos-covered')&&!cls.contains('wos-home-obscured');
        frameElement.dispatchEvent(new top.Event('load'));
        return [before,during];
      });
      assert.deepEqual(state,[true,true],'The test hit the deferred uncover window');
      await page.waitForTimeout(650);
      assert.equal(await home.evaluate(covered),false,'Finishing the iframe load must not drop a pending uncover');
    }else await page.evaluate(()=>WarmthOS.home());
    await wait(()=>tile()?.info().temp===22 && tile().stats().frames>=2 && !resting());
    assert.deepEqual(errors,[]);
    assert.ok(await home.evaluate(()=>tileRefreshes>0),'The clock starts on return');
    console.log('✓',browser.browserType().name(),width,'late mount under another app',hidden,'resumed',await read());
    return;
  }
  if(delayed){
    await wait(()=>resting());
    assert.ok(pending,'The renderer really loaded after the desktop became idle');
    release();
  }else{
    await wait(()=>tile()?.info().temp===22);
    await wake('pointerdown');
    await wait(()=>!resting()&&tile()?.stats().frames>=2);
  }
  const before=await read();
  // Weather data can arrive before the 3D renderer. Require a real first frame even at rest.
  await wait(()=>resting()&&tile()?.info().temp===22&&tile().stats().mode==='3d');
  const held=await read();
  assert.equal(held.snow,0);
  if(delayed)assert.equal(held.frames,0);
  else assert.ok(held.frames>before.frames);
  await home.evaluate(()=>{
    const c=tile().canvas;
    window.heldImage=c.toDataURL();
    window.heldPainted=c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((x,i)=>i%4===3&&x>0);
  });
  assert.ok(await home.evaluate(()=>heldPainted),'An idle tile must have an initial drawing');
  // A changed report from a separate app must still update the real tile
  // and its accessible label while the continuous animation is at rest.
  await page.evaluate(()=>reportWeather(17,61));
  await wait(()=>tile()?.info().temp===17 && document.querySelector('.wbt-n')?.textContent==='17°');
  // The worker and the visible temperature are independent. Observe a
  // committed bitmap instead of assuming its result arrives before a timer.
  const requested=Date.now();
  await home.waitForFunction(()=>tile()?.canvas.toDataURL()!==heldImage,null,{polling:100,timeout:5000});
  console.log('Updated still after label',Date.now()-requested,'ms');
  await page.waitForTimeout(900);
  const updated=await read();
  assert.equal(updated.frames,held.frames);
  assert.equal(updated.rest,true);
  assert.ok(await home.evaluate(()=>tile().canvas.toDataURL()!==heldImage),'Render a new still frame for new conditions');
  assert.equal(updated.snow,0);
  assert.match(await home.evaluate(()=>tile().canvas.getAttribute('aria-label')),/17/);
  // Explicit interactive bottles and other pages retain their own lifecycle.
  await home.evaluate(async()=>{
    const box=document.createElement('div');
    box.style.cssText='position:fixed;top:100px;left:80px;width:130px;height:170px';
    document.body.append(box);
    window.other=await WeatherBottle.mount(box,{interactive:true,quality:'2d'});
  });
  await wait(()=>other.stats().frames>=3);
  assert.equal((await read()).frames,held.frames);
  await home.evaluate(()=>{const host=other.canvas.parentElement;other.destroy();host.remove();});
  await wake('keydown');
  await wait(n=>!resting()&&tile()?.stats().frames>n,held.frames);
  // Balanced mode can turn down effects during a busy frame, particularly
  // on a tablet with software rendering. Check that policy before verifying
  // resumption in a mode that keeps motion enabled.
  const adaptive=await home.evaluate(()=>document.documentElement.hasAttribute('data-fluid-lite'));
  if(adaptive){
    assert.equal(await home.evaluate(()=>getComputedStyle(document.querySelector('.hatmo i')).display),'none');
    assert.equal(await home.evaluate(()=>snow()),0);
    assert.equal(await page.evaluate(()=>WarmthFluid.save(WarmthFluid.preset('fast'))),true);
    console.log('✓ Adaptive mode hid decorations. Checking the return with motion enabled');
  }
  await wait(()=>!resting()&&snow()===document.querySelectorAll('.hatmo i').length&&snow()>0);
  // The search buttons, desktop shortcut and sticky note are independent
  // adapters. Check at React commit, without waiting for a polling interval.
  const controls=await home.evaluate(async()=>{
    const app=WOS.instance();
    const state=()=>[...document.querySelectorAll('.hl-btn:not(.hl-widgets),.hl-atlas')].map(el=>el.hidden);
    const change=phone=>new Promise(resolve=>app.setState({phone},()=>resolve(state())));
    const first=state();
    const inPhone=await change(true);
    const returned=await change(false);
    return {first,inPhone,returned,sticky:document.querySelector('.hs-note')?.hidden};
  });
  assert.ok(controls.first.length>=2);
  assert.ok(controls.first.every(v=>!v));
  assert.ok(controls.inPhone.every(Boolean));
  assert.deepEqual(controls.returned,controls.first);
  assert.equal(controls.sticky,true,'No note appears for an empty account');
  await page.evaluate(()=>WarmthOS.openApp('#/life/todos'));
  await wait(()=>resting()&&!tile());
  const stopped=await home.evaluate(()=>tiles.map(h=>h.stats().frames));
  await page.waitForTimeout(500);
  assert.deepEqual(await home.evaluate(()=>tiles.map(h=>h.stats().frames)),stopped);
  await page.evaluate(()=>WarmthOS.home());
  await wait(()=>!resting()&&!!tile());
  const resumed=await read();
  await wait(n=>tile()?.stats().frames>n,resumed.frames);
  assert.equal((await read()).temp,17);
  assert.deepEqual(errors,[]);
  console.log('✓',browser.browserType().name(),width,{delayed,before,held,updated,resumed});
}
try { await exercise(); } catch(e) {
  console.error('Home lifecycle',await home?.evaluate(()=>({visibility:document.visibilityState,resting:window.resting?.(),
    cls:document.documentElement.className,stats:window.tiles?.map(h=>[h.stats(),h.info().temp,h.canvas.isConnected])})).catch(()=>null),errors);
  throw e;
} finally {
  release();
  await browser.close();
  srv.close();
}
