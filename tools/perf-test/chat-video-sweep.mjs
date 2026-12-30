import assert from 'node:assert/strict';

// Exercise the real Main adapter, scoped IndexedDB and local SQLite. Only
// accelerate the daily maintenance timer. Never open a provider or user DB.
export async function installSweep(page) {
  await page.addInitScript(()=>{
    if (window===top) return;
    const start=window.setTimeout, clear=window.clearTimeout;
    window.setTimeout=function(task,delay,...args){
      if (task?.name!=='sweepVideos' || delay!==20000) return start.call(this,task,delay,...args);
      window.nextSweep=task;
      return -71;
    };
    window.clearTimeout=function(id){
      if (id===-71) window.nextSweep=null;
      else clear.call(this,id);
    };
  });
}

export async function verifySweep(page,frame,openMain) {
  for (const mode of ['empty','fresh','edit','cleanup','owner']) {
    await frame.waitForFunction(()=>!!window.nextSweep);
    if (mode==='empty') {
      await page.evaluate(()=>WarmthOS.home());
      await frame.waitForFunction(()=>!window.nextSweep);
      frame=await openMain();
      await frame.waitForFunction(()=>!!window.nextSweep);
    }
    const result=await frame.evaluate(async mode=>{
      const {db}=top.YWVecMemApp;
      const now=Date.now(), old=now-31*86400000;
      const marker='warmth.chat.vidsweep';
      const request=q=>new Promise((ok,no)=>{
        q.onerror=()=>no(q.error);
        q.onsuccess=()=>ok(q.result);
      });
      let videos;
      async function setup(){
        const req=indexedDB.open('warmth-chat-video',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('v');
        videos=await request(req);
      }
      function put(key,at) {
        return request(videos.transaction('v','readwrite').objectStore('v')
          .put({at,blob:new Blob(['local fixture'])},key));
      }
      if (mode!=='empty') {
        await setup();
        await put('fresh',now);
        if (mode!=='fresh') {
          for (const k of ['linked','recoverable','old','resent']) await put(k,old);
          await put('bad',null);
          for (const k of ['linked','recoverable']) db.run(
            'INSERT OR REPLACE INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at) VALUES(?,?,?,?,?,?,?,?)',
            k,'room_1','user',k==='linked'?'image':'action','',JSON.stringify({video:{key:k}}),old,k==='linked'?null:now);
        }
      }
      const call=WOS.api;
      let queries=0;
      WOS.api=async function(url,...args){
        const r=await call.call(this,url,...args);
        if (url==='/api/chat-videos') {
          queries++;
          if (mode==='cleanup') await put('resent',Date.now());
          if (mode==='edit') db.run('UPDATE messages SET content=? WHERE id=?','change','linked');
          if (mode==='owner') localStorage.setItem('yowen_session',JSON.stringify({id:'other'}));
        }
        return r;
      };
      await window.nextSweep();
      if (window.WarmthChatPics || document.querySelector('[data-wos-src="chat-pics.js"]')) {
        throw Error('Opening the inbox or maintaining video storage loaded the entire picker');
      }
      WOS.api=call;
      const marked=!!localStorage.getItem(marker);
      localStorage.removeItem(marker);
      const keys=videos?await request(videos.transaction('v').objectStore('v').getAllKeys()):[];
      videos?.close();
      return {queries,marked,keys};
    },mode);
    const empty=mode==='empty'||mode==='fresh';
    assert.equal(result.queries,empty?0:1,mode);
    assert.equal(result.marked,empty||mode==='cleanup',mode);
    const saved=['bad','fresh','linked','recoverable','resent'];
    assert.deepEqual(result.keys,empty?(mode==='fresh'?['fresh']:[]):mode==='cleanup'?saved:[...saved,'old'].sort(),mode);
    console.log(mode,result.queries,'reference checks,',result.keys.length,'records');
    if (mode==='owner') break;
    await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
    frame=await openMain();
  }
}
