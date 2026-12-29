// Measure actual WebGL draws, including overlapping shell states. No
// test-specific animation clock, fake renderer, model or account service.
import {strict as assert} from 'node:assert';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser({width:390,height:844},['--use-angle=swiftshader','--enable-unsafe-swiftshader']);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  await page.evaluate(()=>{
    const {db,llm}=YWVecMemApp;
    llm.forceMock=true;
    localStorage.setItem('warmth.gallery.intro','1');
    for(const [i,name] of ['拾月'].entries()){
      const id='room_'+i;
      const data=JSON.stringify({personality:{humor:20+i*30},persona:'這是測試專用的私有設定'});
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,1,1)",id,name,data);
    }
    sessionStorage.setItem('warmth.gallery.char','room_0');
    localStorage.setItem('warmth.gallery',JSON.stringify({hall:'sculpture'}));
    localStorage.setItem('warmth.gallery.perf','eco');
    WarmthOS.nav('Gallery.html',{});
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>
    f.src.includes('Gallery.html')&&f.contentWindow?.IGX?.S?.snap?.characterId==='room_0'),null,{timeout:60000});
  const frame=page.frames().find(f=>f.url().includes('Gallery.html'));
  await frame.waitForFunction(()=>!!window.IG3D?.ctx()?.r,null,{timeout:45000});
  await frame.evaluate(()=>{
    window.stats={frames:0,duplicates:0};
    let prev;
    window.unwatch=IG3D.onFrame(()=>{
      const n=document.timeline?.currentTime;
      if(n!=null && n===prev)stats.duplicates++;
      prev=n;stats.frames++;
    });
    window.shellEvent=what=>window.dispatchEvent(new CustomEvent('wos:'+what));
  });
  await frame.waitForFunction(()=>stats.frames>=2,null,{timeout:45000});
  const samples=await frame.evaluate(async()=>{
    const pause=ms=>new Promise(ok=>setTimeout(ok,ms));
    const rows=[];
    async function probe(key,change) {
      change();
      const before=stats.frames;
      await pause(450);
      const p=IG3D.perf();
      rows.push([key,stats.frames-before,p.paused]);
    }
    await probe('full',()=>IGX.settings.open());
    await probe('covered',()=>{
      shellEvent('cover');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await probe('unpark under cover',()=>{
      shellEvent('park');
      shellEvent('unpark');
    });
    await probe('still full',()=>shellEvent('uncover'));
    IGX.closeSheet();
    return rows;
  });
  console.log('draws while blocked',samples);
  await frame.waitForFunction(()=>document.getElementById('igsheet').hidden&&!IG3D.perf().paused,null,{timeout:20000});
  const before=await frame.evaluate(()=>stats.frames);
  await frame.waitForFunction(start=>stats.frames>start,before,{timeout:20000});
  const overlap=await frame.evaluate(()=>{
    IG3D.pause();
    shellEvent('cover');shellEvent('uncover');
    const manual=IG3D.perf().paused;
    IG3D.resume();
    for(let i=0;i<12;i++){
      shellEvent('cover');shellEvent('park');shellEvent('uncover');shellEvent('unpark');
    }
    return manual;
  });
  await frame.waitForFunction(n=>stats.frames>n+2,before,{timeout:20000});
  // Partial drawers and a full-screen image preview still need WebGL.
  const continuing=await frame.evaluate(()=>{
    IGX.openSheet('<p>檢視</p>','檢視',true);
    return stats.frames;
  });
  await frame.waitForFunction(n=>stats.frames>n,continuing,{timeout:25000});
  const partial=await frame.evaluate(()=>{
    IGX.openSheet('<p>作品</p>','作品',false);
    return stats.frames;
  });
  await frame.waitForFunction(n=>stats.frames>n,partial,{timeout:25000});
  const initial=await frame.evaluate(()=>{
    IGX.settings.open();
    IG3D.setPerf('static');
    IGX.mount();
    return stats.frames;
  });
  // Compilation may finish while the settings panel is still open.
  await frame.waitForTimeout(1700);
  const deferred=await frame.evaluate(()=>[stats.frames,IG3D.perf().paused,IG3D.perf().frozen,
    document.getElementById('igs-live').textContent.includes('暫停繪製')]);
  assert.deepEqual(deferred,[initial,true,false,true]);
  await frame.evaluate(()=>IGX.closeSheet());
  await frame.waitForFunction(()=>IG3D.perf().frozen,null,{timeout:25000});
  const still=await frame.evaluate(async()=>{
    const n=stats.frames;
    shellEvent('park');shellEvent('unpark');
    await new Promise(ok=>setTimeout(ok,360));
    return [stats.frames-n,IG3D.perf().paused,!!document.querySelector('#igstage .ig-staticimg')];
  });
  assert.deepEqual(still,[0,true,true]);
  const stop=await frame.evaluate(async()=>{
    IG3D.unmount();
    const n=stats.frames;
    shellEvent('cover');shellEvent('uncover');
    await new Promise(ok=>setTimeout(ok,360));
    unwatch();
    return {frames:stats.frames,afterStop:stats.frames-n,duplicates:stats.duplicates};
  });
  console.log({overlap,stop});
  for(const [k,n,paused] of samples){
    assert.equal(n,0,k);
    assert.equal(paused,true,k);
  }
  assert.equal(overlap,true);
  assert.equal(stop.afterStop,0);
  assert.equal(stop.duplicates,0);
  assert.deepEqual(errors,[]);
  console.log('✓ Active renderer paused by full settings, overlapping cover/park, explicit pause and unmount');
} finally {await browser.close();srv.close();}
