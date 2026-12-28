// The guide opens outside the app without handing over tutorial or account data.
// Check a real Help window, including a delayed chapter load, on a narrow screen.
import assert from 'node:assert/strict';
import { localBrowser } from '../check/browser-fixture.mjs';

const offline=process.env.GUIDE_WORKER==='1';
const {browser,context,page,base,srv}=await localBrowser({width:320,height:670},[],{
  mobileTouch:true,serviceWorkers:offline?'allow':'block'
});
const path='/docs/warmth-recore.html', url=base+path;
const errors=[];
let release;
const waiting=new Promise(resolve=>release=resolve);
page.setDefaultTimeout(30000);
context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.addInitScript(()=>{
    if(window!==top || !location.pathname.endsWith('/index.html'))return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_local_help',login:'local',nick:'本機'}));
  });
  if(!offline)await page.route('**/tutorial.json*',async r=>{await waiting;await r.continue().catch(()=>{});});
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.YWTutorial);
  if(offline){
    await page.evaluate(async()=>{
      await navigator.serviceWorker.register('./sw.js');
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  }
  await page.evaluate(()=>WarmthOS.nav('Help.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Help"]') &&
    !document.querySelector('.wos-moving,.wos-slash'));
  const frame=page.frames().find(f=>f.url().includes('/Help.html'));
  await frame.evaluate(()=>document.documentElement.style.fontSize='125%');
  const link=frame.locator('.hp-manual');
  await link.waitFor();
  // Opening Help can finish updating its chapter version and timestamp.
  // Compare the progress itself and the separately stored first-chat cursor.
  const progress=()=>page.evaluate(()=>{
    const {v,at,...steps}=YWTutorial.state();
    return [WarmthOS.current,steps,localStorage.getItem('warmth.local.first-chat')];
  });
  const start=await progress();
  assert.equal(start[0],'Help');
  const fit=()=>link.evaluate(el=>{
    const p=el.getBoundingClientRect();
    return [p.left,p.right,p.height,innerWidth,el.closest('#hpview').scrollWidth];
  });
  const verify=async()=>{
    const [l,r,h,w,scroll]=await fit();
    assert.ok(l>=0 && r<=w && h>=44 && scroll<=w,'guide link bounds '+[l,r,h,w,scroll]);
  };
  await verify();
  await link.focus();
  assert.equal(await link.evaluate(el=>el===document.activeElement),true);
  assert.equal(await link.evaluate(a=>a.href),url);
  const [guide]=await Promise.all([context.waitForEvent('page',{timeout:20000}),link.tap()]);
  release();
  const boxes=guide.locator('#list ~ .grid .taskbox input');
  await guide.locator('#list').waitFor();
  assert.equal(guide.url(),url);
  assert.deepEqual(await guide.evaluate(()=>[!!window.opener,document.referrer]),[false,'']);
  assert.equal(await boxes.count(),24);
  await boxes.first().check();
  assert.match(await guide.locator('#total').innerText(),/^1 \/ 24/);
  if(offline){
    await guide.waitForFunction(async url=>!!(await caches.match(url)),url);
    await context.setOffline(true);
    const res=await guide.reload();
    assert.equal(res.fromServiceWorker(),true);
    assert.equal(await boxes.first().isChecked(),true);
    await context.setOffline(false);
  }
  await guide.close();
  await page.bringToFront();
  assert.equal(await link.count(),1);
  assert.ok(await frame.locator('[data-h="first-chat"]').isVisible());
  await frame.waitForFunction(()=>!document.querySelector('#hpview .hp-wait'));
  for(const [width,height] of [[320,670],[670,320],[820,1024],[1280,750]]){
    await page.setViewportSize({width,height});
    await frame.waitForFunction(()=>document.querySelector('#hproot').clientWidth===innerWidth);
    await verify();
    const items=frame.locator('.hp-check li');
    if(width===320) {
      assert.equal(await items.count(),8);
      assert.ok(await items.evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().height>=44 &&
        n.getBoundingClientRect().left===nodes[0].getBoundingClientRect().left)));
    }
    const over=await frame.evaluate(()=>{
      const v=document.getElementById('hpview'),b=v.getBoundingClientRect();
      return [v.scrollWidth-v.clientWidth,b.left,innerWidth-b.right];
    });
    assert.ok(over[0]<=1 && Math.abs(over[1]-over[2])<2,'Help layout '+over);
  }
  assert.deepEqual(await progress(),start);
  assert.deepEqual(errors,[]);
  console.log('✓ Help → guide, 320px, no opener or referrer, isolated progress, return to Help'+(offline?', cached offline reopen':''));
}finally{
  release();
  await browser.close();srv.close();
}
