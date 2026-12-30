// A slow background lake must not hold the full-screen opening hostage.
// Use both real renderers and delay only the initial offscreen handoff.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser(undefined,
  ['--use-gl=swiftshader','--enable-unsafe-swiftshader'],{mobileTouch:true});
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
await context.route('**/*',route=>{
  const r=route.request();
  if(r.resourceType()==='media'||r.method()!=='GET'||/\.(mp3|wav|m4a|aac|ogg)$/i.test(new URL(r.url()).pathname))
    return route.abort();
  return route.fallback();
});
page.setDefaultTimeout(42000);
await page.addInitScript(()=>{
  sessionStorage.removeItem('warmth.intro.session');
  localStorage.setItem('warmth.intro.v3','1');
  const auto=location.pathname.endsWith('Abyss.html');
  Object.defineProperty(navigator,'deviceMemory',{value:8});
  localStorage.setItem('warmth.intro.settings',JSON.stringify({
    v:3,theme:'abyss',intro:'full',quality:auto?'auto':'low',sound:false,reduce:false
  }));
  const stats=window.probe={limits:[],started:false,lake:false,crystal:false,draws:0,frames:0};
  let sent;
  window.releaseLake=()=>{sent?.();sent=null};
  const Native=window.Worker;
  window.Worker=class extends Native{
    constructor(url,params){
      super(url,params);
      const lake=params?.name==='WarmthLake',crystal=params?.name==='WarmthCrystal';
      if(!lake&&!crystal)return;
      this.addEventListener('message',({data})=>{
        if(lake&&data.ready)stats.lake=true;
        if(crystal&&data.ready)stats.crystal=true;
        if(crystal&&data.drawn)stats.draws++;
        if(lake&&data.emblem)stats.frames++;
      });
      const original=this.postMessage.bind(this);
      this.postMessage=(...args)=>{
        if(args[0]?.canvas&&lake){
          stats.started=true;
          sent=()=>original(...args);
        }else if(crystal&&args[0]?.time!=null){
          stats.limits.push(args[0].dpr);
          if(stats.stall) return;
          // Simulate a congested graphics worker while UI callbacks stay fast.
          if(auto)setTimeout(()=>original(...args),65);
          else original(...args);
        }else original(...args);
      };
    }
  };
});
try{
  for(const path of ['intro/index.html','os/Abyss.html']){
    await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>probe.started&&probe.crystal&&document.querySelector('#gateSound:not(.wait)'));
    assert.ok(!await page.evaluate(()=>probe.lake));
    await page.locator('#gateSound').tap();
    await page.waitForFunction(()=>probe.draws>1&&document.querySelector('#cb.live'));
    assert.ok(!await page.evaluate(()=>probe.lake));
    if(path==='os/Abyss.html'){
      await page.waitForFunction(()=>probe.limits.length>=5);
      const limits=await page.evaluate(()=>probe.limits);
      assert.ok(limits.at(-1)<limits[0],JSON.stringify(limits));
    }else{
      assert.ok(await page.evaluate(()=>probe.limits.every(x=>x===1)),'respect the low setting in workers');
    }
    await page.evaluate(()=>window.releaseLake());
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>probe.lake&&probe.frames>0&&!window.__ywGLHold&&
      ['login','auth','welcome'].includes(document.querySelector('#app').dataset.state));
    const before=await page.evaluate(()=>probe.frames);
    await page.setViewportSize({width:414,height:842});
    await page.waitForFunction(previous=>probe.frames>previous,before);
    console.log(path,'opening draws before the lake, then resumes after skip and resize',await page.evaluate(()=>probe));
    await page.setViewportSize({width:390,height:844});
  }
  // A renderer can acknowledge preparation and then stop answering. The
  // login page must still take over without a tap on an invisible animation.
  await page.goto(base+'/intro/index.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>probe.started&&probe.crystal&&document.querySelector('#gateSound:not(.wait)'));
  await page.evaluate(()=>{probe.stall=true;});
  await page.locator('#gateQuiet').tap();
  await page.waitForFunction(()=>probe.limits.length===1 && window.__ywGLHold);
  await page.waitForFunction(()=>!window.__ywGLHold&&!document.querySelector('#cb.on')&&
    ['login','auth','welcome'].includes(document.querySelector('#app').dataset.state),null,{timeout:8500});
  assert.deepEqual(await page.evaluate(()=>[probe.limits.length,probe.draws]),[1,0]);
  await page.evaluate(()=>window.releaseLake());
  await page.waitForFunction(()=>probe.lake&&probe.frames>0);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
