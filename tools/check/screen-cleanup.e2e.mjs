// Check real WASM SQLite, not a query count estimate. No requests to remote services.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  const source=await readFile(new URL('../../yw-screen.js',import.meta.url),'utf8');
  const wait='setTimeout(flushPending, 4000);';
  assert.equal(source.split(wait).length,2);
  await page.route('**/yw-screen.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source.replace(wait,'window.resumeScreens=flushPending;')}));
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'screen_disposal',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.WarmthOS?.homeReady&&window.WarmthTasks?.run,null,{timeout:45000});
  const result=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    await YWNative.screen();
    const conversation='share_test', t=Date.now()-60000, key='yw.screen.pending';
    db.run("INSERT INTO conversations(id,type,members,created_at) VALUES (?,'direct',?,?)",conversation,JSON.stringify(['speaker']),t);
    const insert=(id,at,meta={},sender='user',kind='image',room=conversation)=>{
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)",
        id,room,sender,kind,'本機圖片文字',JSON.stringify(meta),at);
    };
    const queue=[];
    function pending(id,at,expired=true){
      queue.push({id,conv:conversation,createdAt:at,at:t,due:Date.now()+(expired?-1000:1000000)});
    }
    const shared={screen:true,noMem:t};
    insert('original',t,{});pending('original',t);
    insert('modified',t+1,{...shared,edited:1});pending('modified',t+1);
    insert('foreign',t+2,shared,'user','image','elsewhere');pending('foreign',t+2);
    insert('new_save',t+3,shared);pending('new_save',t-100);
    insert('other_author',t+4,shared,'speaker');pending('other_author',t+4);
    insert('expired',t+5,shared);pending('expired',t+5);
    insert('responded',t+6,shared,'user','text');pending('responded',t+6,false);
    insert('answer',t+7,{},'speaker','text');
    insert('awaiting',t+8,shared);pending('awaiting',t+8,false);
    insert('hidden',t+9,{hidden:true},'speaker','text');
    insert('visit',t+10,{visit:{who:'speaker'}},'speaker','text');
    insert('pending_old',t+11,shared);pending('pending_old',t+11);
    delete queue.at(-1).createdAt;
    localStorage.setItem(key,JSON.stringify(queue));
    const orig=window.fetch,events=[],calls=[];
    const off=YWVecMemApp.bus.subscribe(ev=>{
      if (ev.type==='messages_removed'&&ev.conversationId===conversation)events.push(...ev.ids);
    });
    window.fetch=(url,init)=>{
      if (String(url).includes('/messages')) calls.push([String(url),init?.method]);
      return orig(url,init);
    };
    try{
      await Promise.all([window.resumeScreens(),window.resumeScreens()]);
      const left=JSON.parse(localStorage.getItem(key)||'[]').map(x=>x.id);
      const count=calls.length;
      const params='?ifScreenFor='+conversation+'&ifScreenAt='+(t+8)+'&afterReply=1';
      const check=async()=>await (await fetch('/api/messages/awaiting'+params,{method:'DELETE'})).json();
      const initial=await check();
      insert('later',t+12,{},'speaker','voice');
      const handled=await check();
      const repeated=await check();
      const after=await (await fetch('/api/messages/original',{method:'DELETE'})).json();
      const removed=db.all("SELECT id FROM messages WHERE conversation_id IN (?,'elsewhere') AND deleted_at IS NOT NULL ORDER BY id",conversation);
      return {left,count,queued:queue.length,initial,handled,repeated,after,events,
        deleted:removed.map(x=>x.id),history:calls.some(([url])=>url.includes('/conversations/'))};
    }finally{off();window.fetch=orig;}
  });
  assert.deepEqual(result.left,['awaiting']);
  assert.equal(result.count,result.queued);
  assert.equal(result.history,false);
  assert.equal(result.initial.pending,true);
  assert.deepEqual(result.handled,{ok:true});
  assert.equal(result.repeated.skipped,true);
  assert.deepEqual(result.after,{ok:true});
  assert.deepEqual(result.deleted,['awaiting','expired','original','pending_old','responded']);
  assert.deepEqual(result.events,['expired','responded','pending_old','awaiting','original']);
  assert.deepEqual(errors,[]);
  console.log('✓ Cleanup rechecked the share, room, author and time, no history requests or duplicate removals.');
} finally {await browser.close();srv.close()}
