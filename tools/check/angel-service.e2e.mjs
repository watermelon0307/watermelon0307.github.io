// Exercise the page's SQLite-backed social services. No external host or model.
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
      yowen_session:JSON.stringify({id:'u_room_import',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await enter();
}
async function enter(){
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWAngel&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000})
}
const paths=['yw-social-routes.mjs','yw-room-routes.mjs'];
const loaded=[];
const releases=new Map();
const waitFor=async file=>new Promise(resolve=>releases.set(file,{resolve}));
try {
  for(const file of paths) await page.route('**/'+file+'*',async route=>{
    loaded.push(file);
    const hold=releases.get(file);
    if (hold) {
      await new Promise(resolve=>{hold.release=resolve;hold.resolve()});
      releases.delete(file);
    }
    if (loaded.filter(name=>name===file).length===1)
      return route.fulfill({status:503,body:'temporarily unavailable'});
    await route.continue();
  });
  await boot();
  async function reset() {
    await page.evaluate(()=>{
      const db=YWVecMemApp.db;
      YWAngel.migrate(db);
      db.setSetting('an:cfg',{freq:'off',notify:false,ai:false});
      db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
      window.read=(room)=>fetch(room?'/api/an/rooms':'/api/an/feed').then(r=>r.status);
      window.write=(room,signal)=>fetch(room?'/api/an/rooms':'/api/an/post',{
        method:'POST',headers:{'content-type':'application/json'},signal,
        body:JSON.stringify(room?{kind:'chat',title:'分享筆記'}:{text:'私人筆記',vis:'private'})
      }).then(r=>r.status,e=>e.name);
      window.count=()=>[db.get("SELECT count(*) n FROM an_posts WHERE text='私人筆記'").n,
        db.get("SELECT count(*) n FROM an_rooms WHERE title='分享筆記'").n];
    });
  }
  await reset();
  assert.deepEqual(loaded,[],'the desktop should not initialize routes for the feed or rooms');
  for(const [i,file] of paths.entries()){
    assert.equal(await page.evaluate(i=>write(i),i),503);
    assert.deepEqual(await page.evaluate(()=>count()),[0,0]);
    assert.deepEqual(loaded,paths.slice(0,i+1));
  }
  assert.equal(await page.evaluate(()=>!!window.YWAngelRoom),false);
  async function batch(i,stale){
    const file=paths[i],gate=waitFor(file),before=loaded.length;
    await page.evaluate(i=>{
      const ctrl=window.cancelling=new AbortController();
      window.results=Promise.all([write(i),write(i,ctrl.signal),read(i)]);
    },i);
    let deadline;
    try { await Promise.race([gate,new Promise((_,reject)=>{ deadline=setTimeout(()=>reject(Error("no load for "+file)),20000) })]); }
    finally { clearTimeout(deadline); }
    await page.evaluate(stale=>{
      cancelling.abort();
      if (stale==='owner'){
        window.priorOwner=localStorage.yowen_session;
        localStorage.yowen_session=JSON.stringify({id:'next_profile',login:'local'});
      }
    },stale);
    if (stale==='restore')await page.evaluate(()=>__yuwenLocal.restoreFiles(new Map(__yuwenLocal.files)));
    releases.get(file).release();
    const [sent,cancelled,read]=await page.evaluate(async()=>{
      const out=await results;
      if(window.priorOwner)localStorage.yowen_session=priorOwner;
      return out;
    });
    assert.ok([499,'AbortError'].includes(cancelled),String(cancelled));
    assert.equal(sent,stale?409:200);
    assert.equal(read,stale?409:200);
    assert.deepEqual(loaded.slice(before),[file],'concurrent requests should share the import');
  }
  await batch(0,'owner');
  assert.deepEqual(await page.evaluate(()=>count()),[0,0]);
  await page.evaluate(()=>__yuwenLocal.flush());
  await batch(1,'restore');
  assert.deepEqual(await page.evaluate(()=>count()),[0,0]);
  await enter();
  await reset();
  await batch(0);
  assert.deepEqual(await page.evaluate(()=>count()),[1,0]);
  assert.equal(await page.evaluate(()=>!!window.YWAngelRoom),false);
  await batch(1);
  assert.deepEqual(await page.evaluate(()=>count()),[1,1]);
  await page.evaluate(()=>__yuwenLocal.flush());
  await enter();
  await reset();
  assert.deepEqual(await page.evaluate(()=>count()),[1,1]);
  assert.deepEqual(errors,[]);
  console.log('✓ 首頁不讀社群服務，載入中斷可重試，切換帳號或還原後不寫入舊資料，取消單一請求不影響並行讀寫');
}finally{
  for(const hold of releases.values())hold.release?.();
  await browser.close();srv.close();
}
