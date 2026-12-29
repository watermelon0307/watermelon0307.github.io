// Exercise the page's SQLite-backed social handlers. No external host or model.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {browser,page,srv,base}=await localBrowser({width:390,height:820},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,130)));
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_social_actions',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await enter();
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWAngel&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}
const path='/yw-angel-social.mjs';
let loads=0,release;
const posted=()=>page.evaluate(()=>YWVecMemApp.db.all(
  "SELECT text,vis FROM an_posts WHERE author='me' ORDER BY id"
));
try{
  await page.route('**/yw-angel-social.mjs*',async route=>{
    loads++;
    if(loads===1)return route.fulfill({status:503,body:'temporarily unavailable'});
    if(loads<=3)await new Promise(ok=>{release=ok});
    return route.continue();
  });
  const core=async()=>{
    const before=await page.evaluate(async()=>{
      const db=YWVecMemApp.db;
      db.setSetting('an:cfg',{freq:'off',ai:false});
      db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
      const home=await fetch('/api/an/home');
      const feed=await fetch('/api/an/feed');
      return [home.status,feed.status,typeof YWAngel.ctxFor,typeof YWAngel.seenBy,
        typeof YWAngel.roleCommitments,typeof YWAngel.write,!!window.YWAngelRoom];
    });
    assert.deepEqual(before,[200,200,'function','function','function','undefined',false]);
  };
  await boot();
  await core();
  assert.equal(loads,0);
  const failed=await page.evaluate(async()=>{
    const r=await fetch('/api/an/post',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({text:'未送出',vis:'private'})});
    return [r.status,(await r.json()).error];
  });
  assert.equal(failed[0],503);
  assert.match(failed[1],/載入/);
  assert.deepEqual(await posted(),[]);
  await core();
  assert.equal(loads,1);
  console.log('✓ 首頁、動態、關係和權限不依賴發文模組，載入失敗沒有寫入');

  async function send(stale){
    release=null;
    const requested=page.waitForRequest(r=>new URL(r.url()).pathname===path);
    await page.evaluate(()=>{
      window.cancelSocial=new AbortController();
      const post=(text,signal)=>fetch('/api/an/post',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({text,vis:'private'}),signal}).then(r=>r.status,e=>e.name);
      window.testSocial=Promise.all([post('週日閱讀筆記'),post('取消發文',cancelSocial.signal),
        fetch('/api/an/events').then(r=>r.status)]);
    });
    await requested;
    await page.evaluate(stale=>{
      cancelSocial.abort();
      if(stale){
        window.initialSession=localStorage.yowen_session;
        localStorage.yowen_session=JSON.stringify({id:'u_next',login:'other'});
      }
    },stale);
    assert.equal(typeof release,'function');
    release();
    const [post,cancelled,list]=await page.evaluate(async()=>{
      const results=await testSocial;
      if(window.initialSession)localStorage.yowen_session=initialSession;
      return results;
    });
    assert.equal(post,stale?409:200);
    assert.ok([499,'AbortError'].includes(cancelled),String(cancelled));
    assert.equal(list,stale?409:200);
    assert.equal(loads,stale?2:3,'concurrent requests share the download');
  }
  await send(true);
  assert.deepEqual(await posted(),[]);
  console.log('✓ 載入時切換帳號，沒有回傳舊帳號的活動或寫入貼文');
  await enter();
  await core();
  await send(false);
  const one=[{text:'週日閱讀筆記',vis:'private'}];
  assert.deepEqual(await posted(),one);
  await page.evaluate(()=>__yuwenLocal.flush());
  await enter();
  await core();
  assert.deepEqual(await posted(),one);
  assert.equal(loads,3);
  assert.deepEqual(errors,[]);
  console.log('✓ 重試共用下載、單獨取消，重開仍只有一篇私人貼文');
}finally{release?.();await browser.close();srv.close()}
