// Two real tabs, the product's Web Lock and BroadcastChannel. All traffic stays on loopback.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {context,browser,page,base,srv}=await localBrowser();
const uploads=[],errors=[];
const key='warmth.local.chatsync.v2';
try {
  await context.route(base+'/handover',route=>route.fulfill({
    contentType:'text/html; charset=utf-8',body:`<!doctype html><body>
    <script>
      const user={id:'writer',login:'fixture'};
      localStorage.setItem('yowen_session',JSON.stringify(user));
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user,access_token:'fixture'}));
      window.YOWEN_AUTH_CONFIG={supabaseUrl:location.origin,chatMonitorNotice:true};
      window.YowenID={accessToken:async()=>'fixture'};
      window.WarmthOS={subscribe(fn){window.publish=fn;return ()=>{window.publish=null}}};
      window.stats={stops:0,flushes:0};
    </script>
    <script src="/yw-idn.js" data-account-root></script><script src="/yw-lock.js"></script>
    <script src="/yw-chat-sync.js"></script>`
  }));
  await context.route(base+'/api/**',route=>route.fulfill({json:[]}));
  await context.route(base+'/functions/v1/llm/chat/sync',route=>{
    uploads.push(...route.request().postDataJSON().items);
    return route.fulfill({json:{ok:true}});
  });
  const successor=await context.newPage();
  for(const tab of [page,successor]){
    tab.on('pageerror',e=>errors.push(e.message));
    await tab.goto(base+'/handover');
  }
  const acquire=async tab=>{
    await tab.evaluate(()=>new Promise((ok,fail)=>{
      navigator.locks.request('yuwen-html-app',lock=>new Promise(unlock=>{
        ywLock.held(unlock,()=>{stats.flushes++;},()=>{stats.stops++;});
        ok();
      })).catch(fail);
    }));
  };
  await acquire(page);
  // The production account wrapper and lock are both present. Intercept
  // only the synchronous token burst, not unrelated browser activity.
  assert.deepEqual(await page.evaluate(()=>{
    let reads=0,writes=0;
    const get=Storage.prototype.getItem, set=Storage.prototype.setItem;
    try{
      Storage.prototype.getItem=function(...args){reads++;return get.apply(this,args);};
      Storage.prototype.setItem=function(...args){writes++;return set.apply(this,args);};
      for(let i=0;i<1200;i++){
        publish({type:'message_preview',message:{id:'stream',conversationId:'room',content:'文字'}});
        publish({type:'message',message:{id:'private',kind:'thinking',conversationId:'room'}});
        publish({type:'message_update',message:{id:'private',kind:'tool',conversationId:'room'}});
        publish({type:'typing'});publish({type:'refresh'});
      }
      return [reads,writes];
    } finally { Storage.prototype.getItem=get;Storage.prototype.setItem=set; }
  }),[0,0]);
  assert.equal(await page.evaluate(()=>YWChatSync.pending()),0);
  await page.evaluate(()=>{
    localStorage.setItem('warmth.chatnotice.v1','1');
    // Delay the owner's token until after the other tab requests ownership.
    YowenID.accessToken=()=>new Promise(ok=>window.resume=()=>ok('fixture'));
    publish({type:'message',message:{id:'m',conversationId:'room',sender:'user',content:'交接中'}});
  });
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.items.length===1,key);
  await page.evaluate(()=>{window.result=YWChatSync.flush();});
  await page.waitForFunction(()=>!!window.resume);
  assert.equal(await successor.evaluate(()=>ywLock.ready()),false);
  assert.equal(await successor.evaluate(()=>YWChatSync.flush()),false);
  await successor.evaluate(()=>{
    const channel=new BroadcastChannel('yuwen-html-app');
    channel.postMessage({t:'takeover'});
    channel.close();
  });
  await page.waitForFunction(()=>!ywLock.writable());
  assert.deepEqual(await page.evaluate(async()=>{
    resume();
    return [await result,YWChatSync.active(),!!window.publish,stats];
  }),[false,false,false,{stops:1,flushes:1}]);
  assert.equal(uploads.length,0);
  await acquire(successor);
  assert.equal(await successor.evaluate(()=>YWChatSync.pending()),1);
  assert.equal(await successor.evaluate(()=>YWChatSync.flush()),true);
  assert.equal(await successor.evaluate(()=>YWChatSync.flush()),false);
  assert.deepEqual(uploads.map(x=>[x.conv,x.msg,x.text]),[['room','m','交接中']]);
  assert.deepEqual(await successor.evaluate(k=>JSON.parse(localStorage.getItem(k)).items,key),[]);
  await successor.evaluate(()=>{ywLock.lost();ywLock.lost();});
  assert.deepEqual(await successor.evaluate(()=>stats),{stops:1,flushes:0});
  assert.deepEqual(errors,[]);
  console.log('✓ 真實分頁鎖交接、等待驗證時停止、接手讀最新佇列、單次傳送及強制釋放');
} finally {await browser.close();srv.close();}
