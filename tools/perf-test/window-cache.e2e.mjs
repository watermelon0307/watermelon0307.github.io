// Exercise the actual cache with just two slots. A recently revisited screen
// can survive a scan of unrelated apps once, but cannot pin itself forever.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const report={browser:browser.version(),visits:[],errors:[]};
try{
  page.setDefaultTimeout(24000);
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:2});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_cache',login:'fixture',nick:'快取測試'}));
    window.docs=new WeakSet();
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  async function visit(route,{keep=false,quick=false}={}){
    const name=route.split('.')[0];
    assert.ok(await page.evaluate(url=>WarmthOS.nav(url),route));
    await page.waitForFunction(name=>document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
      !document.querySelector('.wos-moving,.wos-slash'),name);
    const result=await page.evaluate(({name,keep})=>{
      const screen=document.querySelector('.wos-win.top.ready');
      const frame=screen.querySelector('iframe');
      const doc=frame.contentDocument;
      const hit=window.docs.has(doc);
      window.docs.add(doc);
      const usable=!screen.inert && !doc.documentElement.classList.contains('wos-parked') &&
        document.elementFromPoint(innerWidth/2,innerHeight/2)===frame;
      if(keep)frame.contentWindow.__wosKeep=()=>true;
      return {name,hit,usable};
    },{name,keep});
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
    if(!quick){
      await page.waitForFunction(()=>[...document.querySelectorAll('.wos-win')].every(el=>
        el.classList.contains('top')||el.classList.contains('warm')));
      result.cached=await page.evaluate(()=>[...document.querySelectorAll('.wos-win.warm')].map(el=>el.dataset.page).sort());
      assert.ok(result.cached.length<=2);
    }
    report.visits.push(result);
    assert.ok(result.usable,name);
    return result;
  }
  const notes='Notes.dc.html',world='WorldBook.html',album='Album.html',settings='Settings.dc.html';
  assert.equal((await visit(notes)).hit,false);
  assert.equal((await visit(notes)).hit,true);
  await visit(world);
  assert.deepEqual((await visit(album)).cached,['Album','Notes']);
  // The single second chance is spent, even if the protected app is idle.
  assert.deepEqual((await visit(settings)).cached,['Album','Settings']);
  assert.equal((await visit(album)).hit,true);
  assert.equal((await visit(settings)).hit,true);
  // With every older entry reused, let the oldest go, not the new app.
  assert.deepEqual((await visit(world)).cached,['Settings','WorldBook']);
  await visit(notes,{quick:true});
  assert.equal((await visit(notes)).hit,true);
  await visit(album);
  assert.deepEqual((await visit(world)).cached,['Notes','WorldBook']);
  assert.equal((await visit(notes,{keep:true})).hit,true);
  await visit(world);
  assert.deepEqual((await visit(settings)).cached,['Notes','Settings']);
  assert.deepEqual(await page.evaluate(()=>{
    WarmthFluid.save({...WarmthFluid.config,lowMemory:true});
    return [...document.querySelectorAll('.wos-win.warm')].map(el=>el.dataset.page);
  }),['Notes']);
  assert.equal((await visit(notes,{keep:true})).hit,true);
  // Release the media lock, then make sure the one-slot mode keeps the last
  // ordinary app regardless of its history. No extra slot is introduced.
  await page.evaluate(()=>{
    document.querySelector('.wos-win.warm[data-page="Notes"] iframe').contentWindow.__wosKeep=()=>false;
    WarmthFluid.save({...WarmthFluid.preset('eco'),lowMemory:false});
  });
  assert.deepEqual((await visit(world)).cached,['WorldBook']);
  assert.deepEqual((await visit(world)).cached,['WorldBook']);
  assert.deepEqual((await visit(album)).cached,['Album']);
  // Reusing a page name cannot resurrect a different URL.
  assert.equal((await visit(album+'?view=other')).hit,false);
  assert.equal((await visit(album+'?view=other')).hit,true);
  assert.equal((await visit(album)).hit,false);
  assert.deepEqual(report.errors,[]);
  console.log(report.visits.length,'visits, bounded reuse, quick reopen, media and eco mode passed');
}finally{
  if(process.env.WINDOW_OUT)await writeFile(process.env.WINDOW_OUT,JSON.stringify(report,null,2)+'\n');
  await browser.close();
  srv.close();
}
