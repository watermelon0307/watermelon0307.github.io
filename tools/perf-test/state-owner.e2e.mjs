// Keep an old view alive across a login transition. Uses real IndexedDB,
// localStorage and yw-idn partitioning, never real credentials or cloud data.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser();
const issues=[],checks=[];
const people=['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'];
try{
  await context.route(base+'/engine-account*',route=>route.fulfill({contentType:'text/html; charset=utf-8',
    body:'<!doctype html><title>Storage</title>'+(route.request().url().endsWith('plain')?'':
      '<script src="/yw-idn.js"></script><script src="/os/state-engine.js"></script>')}));
  const auth=await context.newPage();
  for(const tab of [page,auth])tab.on('pageerror',e=>issues.push(e.message));
  await auth.goto(base+'/engine-account?plain');
  const switchAccount=async i=>auth.evaluate(id=>{
    if(!id){
      localStorage.removeItem('yowen_supabase_auth_v1');
      localStorage.removeItem('yowen_session');
      return;
    }
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id},access_token:'fixture-only'}));
    localStorage.setItem('yowen_session',JSON.stringify({id}));
  },people[i]||'');
  const open=async i=>{
    await switchAccount(i);
    await page.goto(base+'/engine-account?view');
    await page.waitForFunction(id=>window.WarmthState&&YWIdn.isCurrent()&&YWIdn.account===id,people[i]||'');
  };
  const seed=async label=>page.evaluate(async tag=>{
    const cid='shared_role';
    const result=await WarmthState.event(cid,{kind:'chat',text:tag,capture:false});
    if(!result.ok)throw Error('event');
    await WarmthState.readHistory(cid);
    const db=await new Promise((resolve,reject)=>{
      const q=indexedDB.open('warmth-state',1);
      q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
    });
    try{
      await new Promise((resolve,reject)=>{
        const t=db.transaction('snaps','readwrite'),at=Date.now();
        t.oncomplete=resolve;t.onabort=()=>reject(t.error);
        t.objectStore('snaps').put({cid,k:cid+'|'+String(at).padStart(14,'0'),at,v:Array(24).fill(12),why:tag});
      });
    }finally{db.close()}
  },label);
  const read=()=>page.evaluate(async()=>{
    const ws=WarmthState,cid='shared_role';
    return {events:ws.events(cid).map(e=>e.text),history:(await ws.readHistory(cid)).map(e=>e.why),
      latest:(await ws.latest(cid))?.why||null};
  });
  const values=label=>({events:label?[label]:[],history:label?[label]:[],latest:label||null});
  await open(0);
  await seed('一');
  assert.deepEqual(await read(),values('一'));checks.push('first account data');
  await switchAccount(1);
  await page.waitForFunction(()=>!YWIdn.isCurrent());
  const stale=await page.evaluate(async()=>{
    const ws=WarmthState,id='shared_role';
    return {events:ws.events(id).length,history:(await ws.history(id)).length,
      latest:await ws.latest(id),exportBlocked:await ws.readHistory(id).then(()=>false,()=>true),
      clearBlocked:await ws.clearHistory(id,()=>true).then(()=>false,()=>true),
      writeBlocked:!(await ws.event(id,{kind:'create',capture:false})).ok};
  });
  console.log({stale});
  assert.deepEqual(stale,{events:0,history:0,latest:null,exportBlocked:true,clearBlocked:true,writeBlocked:true});
  checks.push('old view blocked while login changes');
  await open(1);
  assert.deepEqual(await read(),values());checks.push('empty second account');
  await seed('二');
  assert.deepEqual(await read(),values('二'));checks.push('same role ID, second account');
  await open(0);
  assert.deepEqual(await read(),values('一'));checks.push('first account restored');
  await page.evaluate(()=>WarmthState.clearHistory('shared_role',()=>true));
  assert.deepEqual(await read(),values());checks.push('clear first only');
  await open(-1);
  assert.deepEqual(await read(),values());checks.push('signed out');
  await open(1);
  assert.deepEqual(await read(),values('二'));checks.push('second account unaffected');
  assert.deepEqual(issues,[]);
  if(process.env.STATE_OUT)writeFileSync(process.env.STATE_OUT,JSON.stringify({engine:browser.version(),stale,checks,issues},null,2)+'\n');
  console.log(checks);
}finally{await browser.close();srv.close()}
