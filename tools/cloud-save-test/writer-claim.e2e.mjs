// Real scheduler, Web Lock, IndexedDB and browser. Delay or refuse the first
// claim only. A timeout must not grant permission or leave a phantom owner.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
try {
  let scripts=0,failures=0;
  const errors=[];
  page.on('pageerror',e=>errors.push(e.name));
  await page.route('**/yw-lock.js*',route=>{
    scripts++;
    return scripts<=failures ? route.fulfill({status:503,body:''}) : route.continue();
  });
  await page.addInitScript(()=>{
    if(self!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    const user={id:'writer-claim',login:'local',nick:'測試'};
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.create.auto':'off','warmth.guide.offer.v1':'1',yowen_session:JSON.stringify(user)}))localStorage.setItem(k,v);
    sessionStorage.setItem('warmth.intro.session','1');
    const locks=navigator.locks,request=locks.request.bind(locks);
    const mode=new URL(location.href).searchParams.get('claim');
    let count=0;
    window.claimCount=()=>count;
    locks.request=(...args)=>{
      if(args[0]!=='yuwen-html-app' || !args[1]?.ifAvailable || ++count!==1)return request(...args);
      if(mode==='denied')return Promise.reject(new DOMException('unavailable','AbortError'));
      if(mode==='late')return new Promise(ok=>{window.grantLate=ok}).then(()=>request(...args)).then(v=>{
        window.returned=true;
        return v;
      });
      return request(...args);
    };
    window.addEventListener('warmth:startup-ready',()=>{window.didStart=true});
  });
  for(const [mode,fail] of [['once',1],['missing',2],['denied',0],['late',0],['normal',0]]){
    scripts=0;
    failures=fail;
    await page.goto(base+'/index.html?from=intro&claim='+mode,{waitUntil:'domcontentloaded'});
    const end=await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes'?'blocked':
      window.WarmthOS?.homeReady && window.__yuwenLocal?.ok ? 'ready':null,null,{timeout:40000});
    const status=await end.jsonValue();
    if(mode==='once'||mode==='normal'){
      assert.equal(status,'ready');
      assert.equal(await page.evaluate(()=>ywLock.real && ywLock.ready()),true);
      if(mode==='once')await page.evaluate(async()=>{
        YWVecMemApp.db.setSetting('preserve','原始存檔');
        await __yuwenLocal.flush();
      });
      else assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('preserve')),'原始存檔');
    }else{
      assert.equal(status,'blocked',mode);
      if(mode==='late'){
        await page.evaluate(()=>grantLate());
        await page.waitForFunction(()=>window.returned===true);
      }
      assert.deepEqual(await page.evaluate(async()=>({
        storage:!!window.__yuwenLocal,db:!!window.YWVecMemApp,started:!!window.didStart,
        locks:(await navigator.locks.query()).held.filter(x=>x.name==='yuwen-html-app').length,
        lock:document.querySelector('#boot')?.dataset.startupStage
      })),{storage:false,db:false,started:false,locks:0,lock:'lock'});
      assert.match(await page.locator('#boot .boot-msg').textContent(),/寫入權限/);
    }
    assert.equal(scripts,fail?2:1,'one bounded retry only');
    console.log(mode,status,scripts);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close()}
