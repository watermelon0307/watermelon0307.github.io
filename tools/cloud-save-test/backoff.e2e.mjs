// A refused upload (account quota reached, object too large) cannot succeed by
// being sent again after each local write. The production cloud controller
// runs against an in-memory service; page time is virtual so that minutes of
// waiting take milliseconds. No external accounts or hosts are involved.
// Usage: node tools/cloud-save-test/backoff.e2e.mjs
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
import {cloud,mockCloud} from './local-cloud.mjs';

const {browser,context,base,srv}=await localBrowser();
const owner='00000000-0000-4000-8000-000000000001';
const results={},errors=[];
const slot='sqlite:main';
const REFUSALS={
  'full account':{status:403,message:'new row violates row-level security policy'},
  'oversized object':{status:413,message:'The object exceeded the maximum allowed size'}
};

const sync=p=>p.evaluate(()=>YWCloud.syncNow().then(()=>YWCloud.status()));
const status=p=>p.evaluate(()=>YWCloud.status());
const setData=(p,value)=>p.evaluate(([key,text])=>{
  __yuwenLocal.files.set(key,new TextEncoder().encode(text));
  __yuwenDirty(key);
},[slot,value]);
const pageNow=p=>p.evaluate(()=>Date.now());
// Timers fire in virtual time. Requests they start still need real time.
async function advanceTo(p,time){
  const ms=time-await pageNow(p);
  if(ms>0)await p.clock.runFor(ms);
  await p.waitForTimeout(300);
}
async function until(check,label,ms=5000){
  const end=Date.now()+ms;
  while(!check()){
    if(Date.now()>end)throw Error('Timed out waiting for '+label);
    await new Promise(done=>setTimeout(done,25));
  }
}
const fixture=async db=>{
  const c=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  const p=await c.newPage();
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));
  await mockCloud(c,base,db);
  // Page routes run before the shared service: count every object upload and
  // answer the way the storage service does when it refuses one.
  const net={refuse:null,uploads:0};
  await p.route(u=>u.pathname.startsWith('/storage/v1/object/') && !u.pathname.startsWith('/storage/v1/object/list/'),r=>{
    if(r.request().method()!=='POST')return r.fallback();
    net.uploads++;
    if(!net.refuse)return r.fallback();
    return r.fulfill({status:net.refuse.status,contentType:'application/json',
      body:JSON.stringify({message:net.refuse.message})});
  });
  await p.clock.install();
  await p.goto(base+'/sync-test');
  await p.evaluate(([base,account,key])=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:base};
    window.YWIdn={scope:'origin',account,isCurrent:()=>true};
    window.YowenID={accessToken:async()=>'.'+btoa(JSON.stringify({sub:YWIdn.account}))+'.'};
    window.__yuwenLocal={
      files:new Map([[key,new TextEncoder().encode('base')]]),flush:async()=>{},
      put:async(k,v)=>__yuwenLocal.files.set(k,v),restoreFiles:async()=>{}
    };
    localStorage.setItem('warmth.cloud.on',account);
  },[base,owner,slot]);
  await p.addScriptTag({url:base+'/yw-cloud-save.js'});
  const calls=()=>[db.lists||0,net.uploads];
  // First revision is saved, then the service starts refusing the next upload.
  const refuse=async kind=>{
    assert.equal((await sync(p)).state,'idle');
    net.refuse=REFUSALS[kind];
    await setData(p,'second');
    const failed=await sync(p);
    assert.equal(failed.state,'error');
    if(kind==='full account')assert.match(failed.label,/700 MB/);
    return {at:await pageNow(p),calls:calls()};
  };
  return {p,net,calls,refuse};
};
async function run(label,fn){
  const before=new Set(browser.contexts());
  let timeout;
  console.log('checking',label);
  try {
    await Promise.race([fn(),new Promise((_,fail)=>{
      timeout=setTimeout(()=>fail(Error('Operation exceeded per-case deadline')),30000);
    })]);
    results[label]='pass';
  }
  catch(e){results[label]='fail';console.log(label,e.message.slice(0,300));}
  finally{
    clearTimeout(timeout);
    for(const c of browser.contexts())if(!before.has(c)){
      await c.unrouteAll({behavior:'ignoreErrors'});
      await c.close();
    }
  }
}
try {
  for(const kind of Object.keys(REFUSALS)){
    await run(kind+': local writes do not resend a refused upload',async()=>{
      const db=cloud(),a=await fixture(db);
      const first=await a.refuse(kind);
      // The user keeps chatting. Each local save notifies the controller.
      for(let i=1;i<=6;i++){
        await setData(a.p,'write '+i);
        await advanceTo(a.p,first.at+i*20000);
        assert.deepEqual(a.calls(),first.calls,'sync attempts [lists, uploads] after '+i*20+' s of local writes');
      }
      await a.p.evaluate(()=>window.dispatchEvent(new Event('online')));
      await advanceTo(a.p,first.at+295000);
      assert.deepEqual(a.calls(),first.calls,'sync attempts [lists, uploads] in the first five minutes');
      // The wait ends by itself: the account may have room again.
      await advanceTo(a.p,first.at+305000);
      await until(()=>a.net.uploads===first.calls[1]+1,'the retry after five minutes');
      await a.p.waitForFunction(()=>YWCloud.status().state==='error');
      const second={at:await pageNow(a.p),calls:a.calls()};
      assert.deepEqual(second.calls,[first.calls[0]+1,first.calls[1]+1]);
      // Refused again: the next wait is twice as long.
      await setData(a.p,'later write');
      await advanceTo(a.p,second.at+590000);
      assert.deepEqual(a.calls(),second.calls,'sync attempts [lists, uploads] in the following ten minutes');
      await advanceTo(a.p,second.at+610000);
      await until(()=>a.net.uploads===second.calls[1]+1,'the retry after ten more minutes');
    });
  }
  await run('manual sync is immediate while automatic retries wait',async()=>{
    const db=cloud(),a=await fixture(db);
    const first=await a.refuse('full account');
    assert.equal((await sync(a.p)).state,'error');
    assert.equal(a.net.uploads,first.calls[1]+1,'a manual retry reaches the service');
    a.net.refuse=null;
    const next=await sync(a.p);
    assert.deepEqual([next.state,next.cloud.rev,db.meta.rev],['idle',2,2]);
    // Automatic saving is back to its normal delay after a success.
    await setData(a.p,'third');
    await advanceTo(a.p,await pageNow(a.p)+10000);
    await until(()=>db.meta.rev===3,'the automatic save after a success');
  });
  await run('signing in syncs immediately while automatic retries wait',async()=>{
    const db=cloud(),a=await fixture(db);
    await a.refuse('full account');
    a.net.refuse=null;
    // The controller looks for the local store every 500 ms after a sign-in.
    await a.p.evaluate(()=>document.dispatchEvent(new Event('yowen:authenticated')));
    await advanceTo(a.p,await pageNow(a.p)+1500);
    await until(()=>db.meta?.rev===2,'the sync after signing in');
    await a.p.waitForFunction(()=>YWCloud.status().state==='idle');
    // Signing out and in again also starts from a clean slate.
    a.net.refuse=REFUSALS['full account'];
    await setData(a.p,'third');
    assert.equal((await sync(a.p)).state,'error');
    a.net.refuse=null;
    await a.p.mouse.click(10,10);
    await a.p.evaluate(()=>{
      document.dispatchEvent(new Event('yowen:logout'));
      document.dispatchEvent(new Event('yowen:authenticated'));
    });
    await advanceTo(a.p,await pageNow(a.p)+1500);
    await until(()=>db.meta.rev===3,'the sync after signing out and in');
  });
  console.log(JSON.stringify(results));
  assert.deepEqual(errors,[]);
  assert.ok(Object.values(results).every(v=>v==='pass'));
} finally {await context.close();await browser.close();srv.close();}
