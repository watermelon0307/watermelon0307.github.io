// Exercise the full app's writer handover in a single, disposable profile.
// The browser uses real Web Locks, BroadcastChannel, IndexedDB and SQLite.
// No external service or identity. Only the final text model is a stub.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page:a,base,srv}=await localBrowser();
const errors=[],calls=[];
const interrupted=process.argv.includes('--interrupted');
const path='/api/conversations/handover';
const ready=tab=>tab.waitForFunction(()=>window.__yuwenLocal?.ok&&window.ywLock?.ready()&&
  window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000});
const install=async tab=>{
  await ready(tab);
  await tab.evaluate(path=>{
    const app=YWVecMemApp;
    app.data.tuning.chat.voiceMessageChance=0;
    app.llm.get=()=>({name:'offline',model:'local',stream:async(input,write)=>{
      if(input.purpose!=='chat')return '';
      const body=JSON.stringify([input.context,input.system,input.messages]);
      await reportChat({held:body.includes('已撤回的交接測試內容'),active:body.includes('只保留這句新的筆記')});
      await new Promise(resolve=>{window.completeChat=resolve;});
      write('新的筆記已收到。');
      return '新的筆記已收到。';
    }});
    window.callChat=async(suffix,body)=>{
      const res=await fetch(path+suffix,{method:body?'POST':'GET',
        headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      if(!res.ok)throw Error('Fixture chat response '+res.status);
      return res.json();
    };
  },path);
};
const busy='#ywlock[data-busy="1"] button';
const take=async (to,from,retry=false)=>{
  await to.locator(busy).waitFor({state:'visible',timeout:30000});
  assert.equal(await to.evaluate(()=>ywLock.writable()),false);
  await to.waitForFunction(async()=>{
    const locks=await navigator.locks.query();
    const app=x=>x.name==='yuwen-html-app';
    return locks.held.filter(app).length===1 && locks.pending.filter(app).length===1;
  });
  if(retry)await from.evaluate(()=>{
    const db=YWVecMemApp.db,raw=db.raw;
    const copy=raw.exportSnapshot,submit=raw.writeSnapshot;
    raw.exportSnapshot=()=>{throw new DOMException('fixture full','QuotaExceededError')};
    db.setSetting('handoff-test','first');
    window.recoverLocal=()=>{
      raw.exportSnapshot=copy;
      raw.writeSnapshot=async function(...args){
        raw.writeSnapshot=submit;
        const ok=await submit.apply(this,args);
        // A previously queued write completes during the transfer.
        db.setSetting('handoff-test','during');
        return ok;
      };
    };
  });
  await to.locator(busy).click();
  if(retry){
    const button=from.locator('#ywlock[data-unsaved="1"] button');
    await button.waitFor({state:'visible'});
    await to.waitForFunction(()=>!!document.querySelector('#ywlock[data-busy="1"] .w:not([hidden])'));
    assert.equal(await to.locator(busy).isDisabled(),true);
    assert.deepEqual(await from.evaluate(()=>[ywLock.draining(),ywLock.writable(),YWVecMemApp.db.raw.saveFailed]),[true,false,true]);
    assert.equal(await to.evaluate(()=>!!window.__yuwenLocal),false);
    const locks=await from.evaluate(async()=>{
      const state=await navigator.locks.query();
      const db=l=>l.name==='yuwen-html-app';
      return [state.held.filter(db).length,state.pending.filter(db).length];
    });
    assert.deepEqual(locks,[1,1],'failed save must retain the lock');
    await from.evaluate(()=>recoverLocal());
    await button.click();
  }
  await install(to);
  if(retry)assert.equal(await to.evaluate(()=>YWVecMemApp.db.getSetting('handoff-test')),'during');
  await from.locator(busy).waitFor({state:'visible',timeout:30000});
  assert.equal(await from.evaluate(()=>ywLock.writable()),false);
  assert.deepEqual(await from.evaluate(()=>window.unrequestedTake),[],'previous owner tried to acquire again');
  assert.equal(await to.evaluate(()=>ywLock.writable()),true);
};
try{
  await context.route(u=>u.origin===base&&u.pathname==='/',r=>r.continue({url:base+'/index.html'}));
  await context.addInitScript(()=>{
    if(self!==top)return;
    // A page reloading after a transfer must not race its successor, even
    // when the latter is hidden or too busy to answer the first ping.
    window.unrequestedTake=[];
    if(sessionStorage.getItem('yw.lock.moved')==='1'){
      const send=BroadcastChannel.prototype.postMessage;
      BroadcastChannel.prototype.postMessage=function(msg){
        if(this.name==='yuwen-html-app' && ['ping','takeover'].includes(msg?.t))unrequestedTake.push(msg.t);
        return send.call(this,msg);
      };
    }
    const user={id:'00000000-0000-4000-8000-000000000484',login:'test',nick:'測試'};
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify(user),yowen_supabase_auth_v1:JSON.stringify({user,refresh_token:'fixture-only'})
    }))localStorage.setItem(k,v);
  });
  await context.exposeFunction('reportChat',entry=>{calls.push(entry);});
  const b=await context.newPage();
  for(const tab of [a,b])tab.on('pageerror',err=>errors.push(err.message));
  await a.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await install(a);
  await a.evaluate(()=>{
    const {db,now}=YWVecMemApp,t=now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('reader','測試讀者','custom',?,?,?)",
        JSON.stringify({proactiveOff:true}),t,t);
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES('handover','direct','',?,?,?,?,?)",
        JSON.stringify(['reader']),JSON.stringify({burst:'manual'}),t,t,t);
    });
  });
  await b.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await b.locator(busy).waitFor({state:'visible',timeout:30000});
  const original=await a.evaluate(async()=>{
    const first=await callChat('/messages',{text:'已撤回的交接測試內容',operationId:'handover-operation-one'});
    const next=await callChat('/messages',{text:'只保留這句新的筆記',operationId:'handover-operation-two'});
    return {first:first.id,next:next.id,n:(await callChat('/burst')).n};
  });
  assert.equal(original.n,2);
  assert.equal(calls.length,0);
  // Deliberately do not flush here. The product must flush before yielding.
  await take(b,a,interrupted);
  const moved=await b.evaluate(async({first,next})=>{
    const waiting=await callChat('/burst');
    const replay=await callChat('/messages',{text:'只保留這句新的筆記',operationId:'handover-operation-two'});
    const result=await fetch('/api/messages/'+first+'/recall',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
    return {n:waiting.n,mode:waiting.mode,until:waiting.until,same:replay.dup===true&&replay.id===next,
      recalled:result.ok,remaining:(await callChat('/burst')).n};
  },original);
  console.log('After handover',moved);
  assert.deepEqual(moved,{n:2,mode:'manual',until:0,same:true,recalled:true,remaining:1});
  assert.equal(calls.length,0);
  assert.equal(await b.evaluate(async()=>(await callChat('/burst',{})).went),true);
  await b.waitForFunction(()=>!!window.completeChat);
  assert.equal(await b.evaluate(async()=>(await callChat('/burst',{})).went),false);
  assert.deepEqual(calls,[{held:false,active:true}]);
  await b.evaluate(()=>completeChat());
  await b.waitForFunction(()=>!!YWVecMemApp.db.get(
    "select id from messages where conversation_id='handover' and sender='reader' and content='新的筆記已收到。'"));
  await take(a,b);
  const returned=await a.evaluate(async()=>{
    const rows=YWVecMemApp.db.get(
      "select count(*) n from messages where conversation_id='handover' and sender='reader' and content='新的筆記已收到。'").n;
    return {pending:(await callChat('/burst')).n,rows};
  });
  assert.deepEqual(returned,{pending:0,rows:1});
  assert.equal(calls.length,1);
  // Closing a writer must also wake the waiting tab without a button click.
  await a.evaluate(()=>__yuwenLocal.flush());
  await a.close();
  await install(b);
  const resumed=await b.evaluate(async()=>({
    n:(await callChat('/burst')).n,
    rows:YWVecMemApp.db.get("select count(*) n from messages where conversation_id='handover' and sender='reader' and content='新的筆記已收到。'").n
  }));
  assert.deepEqual(resumed,{n:0,rows:1});
  assert.equal(calls.length,1);
  assert.deepEqual(errors,[]);
  console.log('Two explicit handovers, one tab close, one reply',returned);
}finally{
  await browser.close();
  srv.close();
}
