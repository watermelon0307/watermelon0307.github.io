// The shell must start even when the standalone preferences asset is unavailable.
// Exercise the real chat, social, settings and app-store frames on loopback.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser({width:390,height:820},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_preferences',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await enter();
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}
try {
  const misses=[];
  await page.route('**/preferences.js',route=>{
    misses.push(new URL(route.request().frame().url()).pathname);
    return route.fulfill({status:503,contentType:'application/javascript',body:''});
  });
  await boot();
  assert.deepEqual(misses,[]);
  assert.ok(await page.evaluate(()=>{
    const p=YWPreferences;
    return p.chat.setModifier(true) && p.chat.setTheme('fixture','film') &&
      p.save({notify:false,preview:'name',custom:{keep:'一'}});
  }));
  for(const name of ['Main.dc.html','Moments.dc.html','Settings.dc.html','Market.html','Messages.dc.html','Proactive.html','Group.html','Link.html']){
    await page.evaluate(n=>WarmthOS.nav(n),name);
    await page.waitForFunction(n=>document.querySelector('.wos-win.top.ready iframe')?.getAttribute('src')?.includes(n),name);
    const frame=page.frames().find(f=>new URL(f.url()).pathname==='/os/'+name);
    const state=await frame.evaluate(()=>{
      const p=window.YWPreferences;
      if (!p) return null;
      return [p!==parent.YWPreferences,p.chat.modifier(),p.chat.theme('fixture'),p.read().custom?.keep,
        p.notifications().notify,p.notifications().preview];
    });
    assert.deepEqual(state,[true,true,'film','一',false,'name'],name);
    if(name==='Main.dc.html') {
      assert.ok(await frame.evaluate(()=>window.WCS && YWCharacterTheme.className('fixture').includes('ct-film')));
      assert.deepEqual(await frame.evaluate(()=>{
        let count=0;
        window.addEventListener('yw:notify-privacy',()=>count++,{once:true});
        const changed=YWPreferences.save({vibe:false,preview:'name'});
        return [changed,count,parent.YWPreferences.read().vibe];
      }),[true,1,false]);
    }
    if(name==='Market.html')assert.ok(await frame.evaluate(()=>!!window.YWMarket));
    if(name==='Settings.dc.html'){
      assert.ok(await frame.evaluate(async()=>!!(await YWPreferences.proactive()).data));
    }
    console.log('✓',name);
    if (name==='Link.html'){
      // A cached frame must not handle requests or writes for a subsequent user.
      assert.deepEqual(await frame.evaluate(async()=>{
        const before=localStorage.yowen_session;
        localStorage.yowen_session=JSON.stringify({id:'u_preferences_switched'});
        try {
          return [parent.YWPreferences.recover(window),YWPreferences.chat.setModifier(false),
            YWPreferences.save({notify:true}),(await YWPreferences.proactive()).stale];
        } finally {localStorage.yowen_session=before;}
      }),[false,false,false,true]);
    } else {
      await page.evaluate(()=>WarmthOS.home());
      await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
    }
  }
  assert.ok(misses.includes('/os/Main.dc.html'));
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  srv.close();
}
