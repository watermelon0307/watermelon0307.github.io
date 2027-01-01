// Exercise the page's SQLite-backed room handlers. No external host or model.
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
const path='/api/an/rooms';
let loads=0,release;
const next=()=>page.waitForRequest(r=>new URL(r.url()).pathname==='/yw-angel-room.js');
try {
  // Respond on demand so cancellation, a failed load and an account switch
  // can be tested without guessing a download duration.
  await page.route('**/yw-angel-room.js*',async route=>{
    loads++;
    if(loads===1)return route.fulfill({status:503,body:'temporarily unavailable'});
    if(loads<=3)await new Promise(ready=>{release=ready;});
    await route.continue();
  });
  await boot();
  const schema=await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    YWAngel.migrate(db);
    return {loaded:!!window.YWAngelRoom,tables:db.all("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('an_rooms','an_room_msgs','an_shows') ORDER BY name").map(x=>x.name)};
  });
  assert.deepEqual(schema,{loaded:false,tables:['an_room_msgs','an_rooms','an_shows']});
  assert.equal(loads,0);
  const failed=await page.evaluate(async path=>{
    const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'chat',title:'載入失敗'})});
    return [r.status,(await r.json()).error];
  },path);
  assert.equal(failed[0],503);
  assert.match(failed[1],/載入/);
  const batch=async stale=>{
    release=null;
    const started=next();
    await page.evaluate(({path,stale})=>{
      const post=(title,signal)=>fetch(path,{method:'POST',signal,headers:{'content-type':'application/json'},body:JSON.stringify({kind:'chat',title})})
        .then(async r=>({status:r.status,data:await r.json()}),e=>({status:e.name}));
      const cancel=window.pendingRoom=new AbortController();
      window.roomsLoaded=Promise.all([
        post(stale?'切換帳號':'週日讀書會'),
        post('已取消',cancel.signal),
        fetch(path+'?kind=chat&limit=1').then(r=>r.status)
      ]);
    },{path,stale});
    await started;
    await page.evaluate(stale=>{
      pendingRoom.abort();
      if(stale){
        window.beforeRoom=localStorage.yowen_session;
        localStorage.yowen_session=JSON.stringify({id:'u_switched',login:'local'});
      }
    },stale);
    assert.equal(typeof release,'function');
    release();
    return page.evaluate(async()=>{
      const [result,cancelled,get]=await roomsLoaded;
      if(window.beforeRoom)localStorage.yowen_session=beforeRoom;
      const rows=YWVecMemApp.db.all('SELECT title FROM an_rooms');
      return {result,cancelled:cancelled.status,get,rows};
    });
  };
  const changed=await batch(true);
  assert.equal(loads,2);
  assert.equal(changed.result.status,409);
  assert.equal(changed.get,409);
  assert.deepEqual(changed.rows,[]);
  await enter();
  const live=await batch(false);
  assert.equal(loads,3);
  assert.ok([499,'AbortError'].includes(live.cancelled),JSON.stringify(live));
  assert.equal(live.get,200);
  assert.equal(live.result.status,200);
  assert.deepEqual(live.rows,[{title:'週日讀書會'}]);
  const id=live.result.data.id;
  assert.ok(id);
  await page.evaluate(()=>__yuwenLocal.flush());
  await enter();
  assert.equal(await page.evaluate(()=>!!window.YWAngelRoom),false);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT title FROM an_rooms").title),'週日讀書會');
  assert.equal(loads,3);
  const planner=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const tick=async()=> (await fetch('/api/an/tick',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({sync:true,syncOnly:true})
    })).status;
    db.setSetting('an:live.cfg',{auto:{on:false}});
    const off=await tick(),before=!!window.YWAngelRoom;
    db.setSetting('an:live.cfg',{auto:{on:true}});
    const original=db.getSetting('an:cfg',{});
    db.setSetting('an:cfg',{...original,freq:'off'});
    const paused=await tick(),loadedWhenPaused=!!window.YWAngelRoom;
    db.setSetting('an:cfg',original);
    const on=await tick(),registered=!!YWAngel.slotKind('live_open');
    return {off,before,paused,loadedWhenPaused,on,registered,count:db.get('SELECT count(*) n FROM an_rooms').n};
  });
  assert.deepEqual(planner,{off:200,before:false,paused:200,loadedWhenPaused:false,on:200,registered:true,count:1});
  assert.equal(loads,4);
  assert.deepEqual(errors,[]);
  console.log('Room schema, deferred import, retry, account change, cancellation and persisted room verified.');
}finally{release?.();await browser.close();srv.close()}
