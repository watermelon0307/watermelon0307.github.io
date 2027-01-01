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
      yowen_session:JSON.stringify({id:'u_social_activity',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await enter();
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWAngel&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}
let loads=0,release,started;
const cfg=(freq='normal')=>page.evaluate(freq=>{
  const db=YWVecMemApp.db;
  db.setSetting('an:cfg',{freq,ai:false,notify:false});
  db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
  window.updateFeed=async(body={},signal)=>{
    const r=await fetch('/api/an/tick',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify(body),signal});
    return {status:r.status,...await r.json()};
  };
  window.snapshot=()=>[db.getSetting('an:st',{}),db.all('SELECT id FROM an_posts ORDER BY id')];
},freq);
async function pending(){
  const hit=new Promise(ok=>{started=ok});
  await page.evaluate(()=>{
    window.ctrl=new AbortController();
    window.result=updateFeed({},ctrl.signal).catch(e=>({error:e.name}));
  });
  await hit;
  // The same db may finish its calendar reads but cannot start another batch.
  assert.equal((await page.evaluate(()=>updateFeed())).busy,true);
}
try{
  await page.route('**/yw-angel-activity.mjs*',async route=>{
    if(++loads===1)return route.fulfill({status:503,body:'unavailable'});
    await new Promise(ok=>{release=ok;started()});
    await route.continue();
  });
  await boot();
  await cfg('off');
  const fields=await page.evaluate(async()=>{
    const sync=await updateFeed({syncOnly:true});
    const off=await updateFeed();
    const db=YWVecMemApp.db, hour=new Date().getHours();
    db.setSetting('an:cfg',{freq:'low',ai:false,quiet:{on:true,from:hour+':00',to:(hour+2)%24+':00'}});
    const quiet=await updateFeed();
    return [sync.synced,off.paused,quiet.quiet,(await fetch('/api/an/home')).status,
      (await fetch('/api/an/feed')).status,typeof YWAngel.ctxFor,typeof YWAngel.roleAgenda,
      YWAngel.slotKinds().filter(k=>k.builtin).length,typeof YWAngel._.planSlots];
  });
  assert.deepEqual(fields,[true,true,true,200,200,'function','function',6,'undefined']);
  assert.equal(loads,0);
  await cfg();
  const baseline=await page.evaluate(()=>snapshot());
  const failed=await page.evaluate(()=>updateFeed());
  assert.equal(failed.status,503);
  assert.match(failed.error,/動態/);
  assert.deepEqual(await page.evaluate(()=>snapshot()),baseline);
  assert.equal(loads,1);
  console.log('✓ 一般讀取、同步、暫停與安靜時段不下載動態引擎，首次下載失敗不寫入');
  await pending();
  await cfg('off');
  release();
  assert.equal((await page.evaluate(()=>result)).paused,true);
  assert.deepEqual(await page.evaluate(()=>snapshot()),baseline);
  await cfg();
  const done=await page.evaluate(()=>updateFeed());
  assert.equal(done.status,200);
  assert.equal(done.ai,0);
  assert.equal(done.why,'ai-off');
  assert.equal(loads,2);
  assert.equal(await page.evaluate(()=>typeof YWAngel._.planSlots),'function');
  console.log('✓ 同一存檔不重複排程，載入期間關閉活動有效，恢復時重用已下載模組');

  for(const mode of ['cancel','owner','restore']){
    await enter();
    await cfg();
    await page.evaluate(async()=>{
      await updateFeed({syncOnly:true});
      await __yuwenLocal.flush();
    });
    const before=await page.evaluate(()=>snapshot());
    await pending();
    await page.evaluate(async mode=>{
      if(mode==='cancel')ctrl.abort();
      if(mode==='owner'){
        window.original=localStorage.yowen_session;
        localStorage.yowen_session=JSON.stringify({id:'u_next',login:'next'});
      }
      if(mode==='restore')await __yuwenLocal.restoreFiles(new Map(__yuwenLocal.files));
    },mode);
    release();
    const r=await page.evaluate(async()=>{
      const r=await result;
      if(window.original)localStorage.yowen_session=original;
      return r;
    });
    if(mode==='cancel')assert.ok(r.error==='AbortError'||r.status===499,JSON.stringify(r));
    else assert.equal(r.status,409,JSON.stringify(r));
    assert.deepEqual(await page.evaluate(()=>snapshot()),before);
  }
  assert.equal(loads,5);
  assert.deepEqual(errors,[]);
  console.log('✓ 動態載入中取消、切換帳號或還原存檔，不產生動態也不改用量');
}finally{release?.();await browser.close();srv.close()}
