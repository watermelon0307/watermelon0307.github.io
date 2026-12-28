// Local guest. The fixture blocks external network calls, including model requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {srv,browser,page,base}=await localBrowser();
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.ost','{"on":false}');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  await page.waitForFunction(()=>window.YWQuickHub&&window.YWVecMemApp);
  const path='/api/core/mutes/expire';
  const post=(id,body)=>page.evaluate(async ({id,body})=>{
    const res=await fetch('/api/characters/'+id+'/rel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    return {status:res.status,...await res.json()};
  },{id,body});
  const state=id=>page.evaluate(id=>{
    const {rel}=JSON.parse(YWVecMemApp.db.get('SELECT data FROM characters WHERE id=?',id).data);
    const {mu,rk}=YWQuick.char(id);
    return [!!rel?.mute,mu||0,!!rel?.unfollow,rk];
  },id);
  const cleared=id=>page.waitForFunction(id=>!YWQuick.char(id).mu,id,{timeout:8000});
  const stale=id=>page.evaluate(id=>YWQuick.setChar(id,{mu:Date.now()-100}),id);
  const pause=()=>page.evaluate(()=>{
    const prev=window.fetch;
    window.fetch=(...args)=>{
      if(!String(args[0]).includes('/api/core/mutes/expire'))return prev(...args);
      window.fetch=prev;
      window.pendingSignal=args[1].signal;
      return new Promise(resolve=>{
        window.releaseExpiry=()=>{
          delete window.releaseExpiry;
          if(window.pendingSignal.aborted)return resolve(new Response(null,{status:409}));
          resolve(prev(...args));
        };
      });
    };
  });
  const held=()=>page.waitForFunction(()=>!!window.releaseExpiry);
  const resume=()=>page.evaluate(()=>window.releaseExpiry());

  await page.evaluate(async path=>{
    const {db,now}=YWVecMemApp, t=now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for(let i=0;i<42;i++){
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          'due'+i,'本機測試 '+i,JSON.stringify({proactiveOff:true,rel:{mute:i<35,unfollow:true}}),t+i,t+i);
      }
    });
    await __yuwenLocal.flush();
    const prev=window.fetch;
    window.expiryLog=[];
    window.fetch=async (...args)=>{
      if(!String(args[0]).includes(path))return prev(...args);
      const res=await prev(...args);
      const {due}=JSON.parse(args[1].body);
      expiryLog.push([due.length,res.status]);
      return res;
    };
  },path);
  const validation=await page.evaluate(async path=>{
    const k=['due0',Date.now()-1];
    const states=[];
    for(const due of [[],[k,k],Array.from({length:17},(_,i)=>['due'+i,k[1]]),[['due0',0]],[['due0','bad']],[k]]){
      const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({due})});
      states.push([res.status,(await res.json()).cleared??null]);
    }
    window.expiryLog=[];
    return states;
  },path);
  assert.deepEqual(validation,[[400,null],[400,null],[400,null],[400,null],[400,null],[200,0]]);
  assert.equal((await state('due0'))[0],true);
  const countMessages=()=>page.evaluate(()=>YWVecMemApp.db.get('SELECT COUNT(*) AS n FROM messages').n);
  const messages=await countMessages();
  await page.evaluate(()=>{
    window.writes=0;
    YWQuick.on((k,why)=>{if(k===YWQuick.KEYS.chars&&why==='mute-expired')++window.writes;});
    for(let i=0;i<35;i++)YWQuick.setChar('due'+i,{mu:Date.now()-1,rk:'備註'+i});
  });
  await cleared('due34');
  assert.deepEqual(await page.evaluate(()=>[expiryLog,writes]),[[[16,200],[16,200],[3,200]],3]);
  for(let i=0;i<35;i++)assert.deepEqual(await state('due'+i),[false,0,true,'備註'+i]);
  assert.equal(await countMessages(),messages);
  console.log('✓ 35 deadlines in three saves, validation, existing notes and relationship flags, no new messages');

  const key='due35';
  for(const bad of [{mute:true,muteForMs:0},{mute:true,muteForMs:2.3},{mute:true,muteForMs:2592000001},{mute:false,muteForMs:1}])
    assert.equal((await post(key,bad)).status,400);
  const applied=await post(key,{mute:true,muteForMs:650});
  assert.equal(applied.status,200);
  assert(applied.muteUntil>0);
  assert.deepEqual((await state(key)).slice(0,2),[true,applied.muteUntil]);
  await cleared(key);
  assert.deepEqual((await state(key)).slice(0,2),[false,0]);

  for(const change of [{mute:true,muteForMs:3600000},{mute:true},{mute:false}]){
    await post(key,{mute:true});
    await pause();
    await stale(key);
    await held();
    const later=await post(key,change);
    const n=await page.evaluate(()=>expiryLog.length);
    await resume();
    await page.waitForFunction(n=>expiryLog.length>n,n);
    assert.deepEqual((await state(key)).slice(0,3),[change.mute,later.muteUntil||0,true]);
  }
  console.log('✓ re-snooze, indefinite mute and explicit unmute win over delayed work');

  // Hold just the manual save, after the SQLite transaction. A new decision
  // here must survive even if this older write completes successfully.
  await post(key,{mute:true});
  await page.evaluate(()=>{
    const raw=YWVecMemApp.db.raw, orig=raw.flush;
    raw.flush=async function(auto){
      if(!auto){
        raw.flush=orig;
        await new Promise(resolve=>{window.resumeSave=resolve;});
      }
      return orig.call(this,auto);
    };
  });
  await stale(key);
  await page.waitForFunction(()=>!!window.resumeSave);
  const later=await post(key,{mute:true,muteForMs:1200000});
  assert.equal(later.status,200);
  const n=await page.evaluate(()=>{const n=expiryLog.length;window.resumeSave();return n;});
  await page.waitForFunction(n=>expiryLog.length>n,n);
  assert.deepEqual((await state(key)).slice(0,3),[true,later.muteUntil,true]);
  assert.equal((await post(key,{mute:true})).status,200);
  assert.deepEqual((await state(key)).slice(0,2),[true,0]);
  await stale(key);
  await cleared(key);
  console.log('✓ changes during a durable save are revalidated');

  const previous=await post(key,{mute:true,muteForMs:3000000});
  const rejected=await page.evaluate(async ({key,path,until})=>{
    const old=window.YWIdn.isCurrent;
    const send=(endpoint,body)=>fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const res=await send(path,{due:[[key,until]]});
    const cleared=(await res.json()).cleared;
    try{
      window.YWIdn.isCurrent=()=>false;
      const revoke=await send('/api/characters/'+key+'/rel',{mute:false});
      const due=await send(path,{due:[[key,Date.now()-1]]});
      return [cleared,revoke.status,due.status];
    }finally{window.YWIdn.isCurrent=old;}
  },{key,path,until:previous.muteUntil});
  assert.deepEqual(rejected,[0,409,409]);
  assert.deepEqual((await state(key)).slice(0,2),[true,previous.muteUntil]);
  console.log('✓ future and revoked profile checks');

  const old=await post(key,{mute:true,muteForMs:3000000});
  const denied=await page.evaluate(async key=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(String(k).endsWith(YWQuick.KEYS.chars))throw new DOMException('full','QuotaExceededError');
      return original.call(this,k,v);
    };
    try{
      const response=await fetch('/api/characters/'+key+'/rel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mute:false})});
      return response.status;
    }finally{Storage.prototype.setItem=original;}
  },key);
  assert.equal(denied,503);
  assert.deepEqual((await state(key)).slice(0,3),[true,old.muteUntil,true]);
  await post(key,{mute:true});
  console.log('✓ local storage refusal rolls the role update back');

  for(const reconnect of [false,true]){
    await post(key,{mute:true});
    await page.evaluate(()=>{
      const raw=YWVecMemApp.db.raw, orig=raw.flush;
      window.expiryLog=[];
      raw.flush=async function(auto){
        if(!auto){raw.flush=orig;throw Error('test save interruption');}
        return orig.call(this,auto);
      };
    });
    await stale(key);
    await page.waitForFunction(()=>expiryLog.length>0);
    assert.deepEqual(await page.evaluate(()=>expiryLog[0]),[1,503]);
    assert((await state(key))[1]>0,'keep the deadline until saved');
    if(reconnect)await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await cleared(key);
    await page.waitForFunction(()=>expiryLog.length===2);
    assert.deepEqual(await page.evaluate(()=>expiryLog),[[1,503],[1,200]]);
  }
  console.log('✓ automatic retry and immediate wake on reconnection');

  const flowEnd=await page.evaluate(()=>{
    const at=Date.now(), end=at+500;
    YWQuick.setLocal({flow:{id:YWQuick.flows()[0].id,at,end,was:{}}});
    return YWQuick.local().flow?.end;
  });
  assert(flowEnd>0);
  await page.waitForFunction(()=>!YWQuick.local().flow,null,{timeout:3500});
  assert(await page.evaluate(end=>Date.now()>=end,flowEnd));

  await post(key,{mute:true});
  await pause();
  await stale(key);
  await held();
  assert.equal(await page.evaluate(()=>{
    document.dispatchEvent(new Event('yw:writer-paused'));
    return window.pendingSignal.aborted;
  }),true);
  await resume();
  assert.equal((await state(key))[0],true);
  assert((await state(key))[1]>0);
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  await cleared(key);
  assert.deepEqual((await state(key)).slice(0,3),[false,0,true]);
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  assert.deepEqual((await state(key)).slice(0,3),[false,0,true]);
  assert.deepEqual(await state('due0'),[false,0,true,'備註0']);
  console.log('✓ focus timer, cancelled writer, expired deadlines on reopen, durable reload');

  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
