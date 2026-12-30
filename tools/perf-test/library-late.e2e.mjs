// Exercise scroll anchoring during the first optional Finder import.
// A real tap must still launch the tile under the finger. No private search.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

async function verify(width,height,lang,offline=false) {
  const {browser,page,context,base,srv}=await localBrowser({width,height},[],{mobileTouch:true});
  let unblock;
  const held=new Promise(resolve=>{unblock=resolve;});
  const errors=[];
  try {
    let requested=false;
    await context.route('**/os/finder/panel.mjs',async route=>{
      requested=true;
      await held;
      await (offline?route.abort():route.fallback());
    });
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(lang=>{
      if(window!==top)return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(key,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('warmth.lang',lang);
      localStorage.setItem('yowen_session',JSON.stringify({id:'library_hold',login:'local',nick:'本機'}));
    },lang);
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady&&!document.documentElement.classList.contains('wos-boot'));
    await page.evaluate(()=>{
      window.reads=0;
      const api=window.fetch;
      window.fetch=function(path,init){
        if(String(path)==='/api/core/find') ++window.reads;
        return api.call(this,path,init);
      };
    });
    const home=await (await page.locator('.wos-win[data-page="Home"] iframe').elementHandle()).contentFrame();
    const open=home.locator('.hl-btn:not(.hl-manor)');
    const scroll=home.locator('.hl-scroll'),close=home.locator('.hl-close');
    await open.tap();
    await scroll.waitFor();
    const tile=home.locator('.hl-app[data-id="sc_tasks"]');
    await tile.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    const box=await tile.boundingBox();
    assert.ok(box?.height>0);
    const old=await scroll.evaluate(e=>[e.scrollTop,e.getBoundingClientRect().top]);
    assert.ok(old[0]>80,'test must actually move the list');
    assert.ok(requested);
    unblock();
    if(!offline) await home.locator('.hl-choice[data-find="apps"]').waitFor();
    else await home.locator('.hl-finder-error').waitFor();
    const next=await scroll.evaluate(e=>[e.scrollTop,e.getBoundingClientRect().top]);
    assert.ok(Math.abs(next[0]-old[0])<1 && Math.abs(next[1]-old[1])<1,
      JSON.stringify({width,lang,old,next}));
    assert.equal(await page.evaluate(()=>reads),0);
    if(offline){
      const input=home.locator('.hl-q input');
      await input.fill('設定');
      await home.locator('.hl-app[data-id="me"]:visible').waitFor();
      assert.equal(await tile.count(),1);
      assert.ok(!await tile.isVisible());
      await close.tap();
    }else{
      await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
      await page.waitForFunction(()=>WarmthOS.current==='Chizu'&&!document.querySelector('.wos-moving'));
      await page.evaluate(()=>WarmthOS.home());
      await page.waitForFunction(()=>WarmthOS.depth===0&&!document.querySelector('.wos-moving'));
      await open.tap();
      assert.equal(await scroll.evaluate(e=>e.scrollTop),0,'a deliberate reopen starts at the top');
      await close.tap();
    }
    assert.deepEqual(errors,[]);
    console.log(width,lang,offline?'offline':'online',old,next);
  }finally{
    unblock();
    await browser.close();
    srv.close();
  }
}
for(const args of [
  [390,844,'zh-Hant'],[320,667,'zh-Hans'],[390,844,'en'],
  [820,1180,'ja'],[390,844,'ko'],[390,844,'zh-Hant',true]
]) await verify(...args);
