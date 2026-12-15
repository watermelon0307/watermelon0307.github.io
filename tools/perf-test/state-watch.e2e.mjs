// Use the shared foreground hold and real debounce. No account credentials,
// remote service, synthesized timing or external message is involved.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  await page.evaluate(()=>{
    const {db,llm}=YWVecMemApp;
    llm.forceMock=true;
    for(const id of ['queue_actor','queue_cancel']){
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom','{}',1,1)",id,'日光');
    }
    window.calls=0;
    window.WOS={
      listenHost(type,fn){window.top.addEventListener(type,fn)},
      async api(path){
        calls++;
        const response=await fetch(path);
        if(!response.ok)throw Error('signal '+response.status);
        return response.json();
      }
    };
  });
  await page.addScriptTag({url:base+'/os/state-engine.js'});
  // The gallery and chat run in different same-origin frames. Use an
  // independent state engine to clear one role while both jobs are waiting.
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const f=document.createElement('iframe');
    f.srcdoc='<!doctype html><script src="/yw-idn.js"></script><script src="/os/state-engine.js"></script>';
    f.onload=()=>{
      window.other=f.contentWindow.WarmthState;
      if(!other||other===WarmthState)reject(Error('second engine'));
      else resolve();
    };
    document.body.appendChild(f);
  }));
  await page.evaluate(()=>{
    WarmthState.watch({on:fn=>{window.receive=fn}});
    window.hold=WarmthTasks.foreground();
    window.watchStart=performance.now();
    for(let i=0;i<4;i++)receive({type:'message',message:{sender:'queue_actor'}});
    receive({type:'message',message:{sender:'queue_cancel'}});
    receive({type:'message',message:{sender:'user'}});
    receive({type:'message',message:{sender:'system'}});
  });
  await page.waitForFunction(()=>WarmthState.events('queue_actor').length===1&&WarmthState.events('queue_cancel').length===1&&WarmthTasks.snapshot().waiting[4]>=2,null,{timeout:32000});
  const queued=await page.evaluate(async()=>{
    const state={afterMs:Math.round(performance.now()-window.watchStart),eventCount:WarmthState.events('queue_actor').length,
      userEvents:WarmthState.events('user').length,systemEvents:WarmthState.events('system').length,reads:window.calls,waiting:WarmthTasks.snapshot().waiting[4]};
    const deleted=await other.clearHistory('queue_cancel',()=>true);
    state.cancelRemoved=deleted.eventsRemoved;
    state.cancelEvents=WarmthState.events('queue_cancel').length;
    state.remaining=WarmthTasks.snapshot().waiting[4];
    hold();
    return state;
  });
  assert.equal(queued.reads,0);
  assert.equal(queued.userEvents+queued.systemEvents,0);
  await page.waitForFunction(async()=>!!await WarmthState.latest('queue_actor'),null,{timeout:30000,polling:160});
  const confirmed=await page.evaluate(async()=>({
    afterMs:Math.round(performance.now()-window.watchStart),reads:window.calls,
    history:(await WarmthState.history('queue_actor')).length,events:WarmthState.events('queue_actor').length,
    reason:(await WarmthState.latest('queue_actor')).why,
    cancelledHistory:(await WarmthState.history('queue_cancel')).length
  }));
  assert.equal(confirmed.history,1);
  assert.equal(confirmed.events,1);
  assert.equal(confirmed.reason,'聊天');
  console.log({queued,confirmed});
  assert.equal(queued.waiting-queued.remaining,1);
  assert.equal(queued.cancelRemoved,true);
  assert.equal(queued.cancelEvents,0);
  assert.equal(confirmed.cancelledHistory,0);
  assert.equal(confirmed.reads,5);
  assert.deepEqual(errors,[]);
  if(process.env.STATE_OUT)writeFileSync(process.env.STATE_OUT,JSON.stringify({engine:browser.version(),queued,confirmed,errors},null,2)+'\n');
}finally{await browser.close();srv.close();}
