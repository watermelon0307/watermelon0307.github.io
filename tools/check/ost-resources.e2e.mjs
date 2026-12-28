// Only loopback files, a fresh profile and the player's own silent test
// data. Record requests and source assignments separately from UI state.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localBrowser } from './browser-fixture.mjs';
const silent=readFileSync(new URL('../../os/ost.js',import.meta.url),'utf8')
  .match(/const SILENT = 'data:audio\/wav;base64,([^']+)'/)[1];
const {browser,page,srv,base}=await localBrowser({width:412,height:844},['--mute-audio'],{
  mobileTouch:true,persistentWebKit:process.env.STORAGE_PERSIST==='1',
  serve(req,res,path) {
    if (path!=='ost-host.html') return false;
    res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(
      '<!doctype html><html class="wos-on"><meta name="viewport" content="width=device-width, initial-scale=1"><button>start</button><iframe width="360" height="600"></iframe></html>');
    return true;
  }
});
const errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{ if(r.url().startsWith(base+'/os/ost/'))requests.push(new URL(r.url()).pathname); });
await page.addInitScript(()=>{
  const timers=new Set(), start=window.setInterval, stop=window.clearInterval;
  window.progressTimers=()=>timers.size;
  window.setInterval=function(fn,delay,...args){
    const id=start.call(this,fn,delay,...args);
    if (delay===500) timers.add(id);
    return id;
  };
  window.clearInterval=function(id){timers.delete(id);return stop.call(this,id);};
  if (top!==window) return;
  const count=window.counter={library:0,reads:0,created:0,revoked:0,assigned:0};
  const open=IDBFactory.prototype.open, get=IDBObjectStore.prototype.getAll;
  IDBFactory.prototype.open=function(...args) {
    if (args[0]==='warmth-ost-local') count.library++;
    return open.apply(this,args);
  };
  IDBObjectStore.prototype.getAll=function(...args) {
    if (this.name==='tracks') count.reads++;
    return get.apply(this,args);
  };
  const allocate=URL.createObjectURL, drop=URL.revokeObjectURL;
  URL.createObjectURL=function(...args){count.created++;return allocate.apply(this,args)};
  URL.revokeObjectURL=function(...args){count.revoked++;return drop.apply(this,args)};
  const src=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'src');
  Object.defineProperty(HTMLMediaElement.prototype,'src',{...src,set(value){
    if (!String(value).startsWith('data:')) count.assigned++;
    return src.set.call(this,value);
  }});
});
async function start(first=true){
  await page.goto(base+'/ost-host.html');
  await page.evaluate(first=>{
    if(first) localStorage.setItem('warmth.ost',JSON.stringify({v:1,on:true,vol:0}));
    window.WarmthOS={current:'Home',screenReady(){},rev:2};
    window.nav=route=>{WarmthOS.current=route;WarmthOST.sync();};
  },first);
  await page.addScriptTag({url:'/os/ost.js'});
  await page.evaluate(()=>nav('Home'));
}
const counts=()=>page.evaluate(()=>counter);
async function current(route){
  await page.waitForFunction(p=>WarmthOST.state.playing && WarmthOST.state.id===WarmthOST.trackFor(p),route);
}
try {
  await start();
  await page.evaluate(()=>{
    for(let i=0;i<35;i++) {
      nav(['Main','Notes','Settings','Photos','Clock'][i%5]);
      if (WarmthOST.state.id!==WarmthOST.trackFor(WarmthOS.current)) throw Error('selection');
      nav('Home');
    }
  });
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))));
  assert.deepEqual(await counts(),{library:0,reads:0,created:0,revoked:0,assigned:0});
  assert.equal(requests.length,0);
  console.log('✓ 35 switches before activation, zero sources, requests, library reads or object URLs');
  await page.locator('button').tap();
  await current('Home');
  const initial=await counts();
  assert.equal(initial.assigned,1);
  await page.evaluate(()=>{
    nav('Settings');
    WarmthOST.duck('mic',true);
    for(let i=0;i<30;i++)nav(['Notes','Main','Photos'][i%3]);
    nav('Main');
  });
  assert.equal(await page.evaluate(()=>WarmthOST.state.block),'mic');
  assert.equal((await counts()).assigned,initial.assigned);
  await page.evaluate(()=>WarmthOST.duck('mic',false));
  await current('Main');
  await page.evaluate(()=>{
    for(let i=0;i<30;i++)nav(i%2?'Main':'Home');
  });
  await current('Main');
  assert.equal((await counts()).assigned,2);
  assert.equal((await counts()).library,0);
  console.log('✓ microphone deferral, final selection, two sources for repeated Home and Main');
  await page.evaluate(()=>{
    nav('OST');
    document.querySelector('iframe').src='/os/OST.html';
  });
  const frame=page.frameLocator('iframe');
  await frame.locator('#cOn').waitFor({state:'attached'});
  const doc=page.frames().find(f=>f.url().includes('/os/OST.html'));
  await doc.waitForFunction(()=>progressTimers()===1);
  await doc.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  assert.equal(await doc.evaluate(()=>progressTimers()),0);
  for(let i=0;i<4;i++) {
    await doc.evaluate(()=>{
      window.dispatchEvent(new Event('wos:uncover'));
      window.dispatchEvent(new Event('wos:cover'));
      window.dispatchEvent(new Event('wos:uncover'));
    });
    assert.equal(await doc.evaluate(()=>progressTimers()),1);
  }
  await frame.locator('label:has(#cOn)').click();
  await doc.waitForFunction(()=>progressTimers()===0);
  assert.equal(await page.evaluate(()=>WarmthOST.config.on),false);
  console.log('✓ four hide and restore cycles leave one progress timer when playing and none while paused');
  // Cross-realm File from the real picker path. Never read a user's files.
  const saved=await doc.evaluate(async b64=>{
    const input=Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0));
    const api=parent.WarmthOST;
    const result=await api.addLocal([new File([input],'local-check.wav',{type:'audio/wav'})]);
    if (result.skipped.length)throw Error(result.skipped[0].why);
    const [t]=result.added;
    return {id:t.id,size:t.size};
  },silent);
  assert.equal(saved.size,Buffer.from(silent,'base64').length);
  const imported=await counts();
  assert.deepEqual([imported.created,imported.revoked,imported.reads],[1,1,1]);
  await start(false);
  assert.deepEqual(await counts(),{library:0,reads:0,created:0,revoked:0,assigned:0});
  await page.evaluate(()=>{nav('OST'); document.querySelector('iframe').src='/os/OST.html';});
  await frame.locator('#lib [data-id="'+saved.id+'"]').first().waitFor({state:'attached'});
  assert.equal((await counts()).created,0);
  const checked=await page.evaluate(async ({id,b64})=>{
    const O=WarmthOST;
    await Promise.all([O.localReady,O.localReady]);
    const t=O.track(id);
    const url=t.url, bytes=new Uint8Array(await (await fetch(url)).arrayBuffer());
    const same=bytes.length===atob(b64).length && bytes.every((v,i)=>v===atob(b64).charCodeAt(i));
    return {same,stable:url===t.url,local:O.isLocal(id),removed:await O.removeLocal(id),released:t.url===''};
  },{id:saved.id,b64:silent});
  assert.deepEqual(checked,{same:true,stable:true,local:true,removed:true,released:true});
  assert.deepEqual(await counts(),{library:1,reads:1,created:1,revoked:1,assigned:0});
  const quota=await page.evaluate(async b64=>{
    const input=Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0));
    const add=IDBObjectStore.prototype.add;
    let calls=0;
    IDBObjectStore.prototype.add=function(...args) {
      if (this.name!=='tracks') return add.apply(this,args);
      calls++;
      throw new DOMException('fixture','QuotaExceededError');
    };
    try {
      const result=await WarmthOST.addLocal([new File([input],'quota-test.wav',{type:'audio/wav'})]);
      return [calls,result.added.length,result.skipped[0].why];
    } finally { IDBObjectStore.prototype.add=add; }
  },silent);
  assert.deepEqual(quota,[1,0,'儲存空間不足，原有音檔已保留']);
  const retired=await page.evaluate(async b64=>{
    const data=Uint8Array.from(atob(b64),ch=>ch.charCodeAt(0));
    const O=WarmthOST;
    const added=await O.addLocal([new File([data],'profile-check.wav',{type:'audio/wav'})]);
    const t=added.added[0];
    const ok=!!t.url;
    document.dispatchEvent(new Event('yw:owner-leaving'));
    return {ok,id:t.id,dropped:!O.track(t.id)&&!t.url,balanced:counter.created===counter.revoked};
  },silent);
  assert.ok(retired.ok && retired.dropped && retired.balanced);
  await start(false);
  assert.ok(await page.evaluate(async id=>{
    await WarmthOST.localReady;
    return WarmthOST.isLocal(id);
  },retired.id));
  console.log('✓ no quota retry, profile switch releases handles and leaves original data intact');
  assert.deepEqual(errors,[]);
  console.log('✓ one lazy library scan, identical imported bytes after reload and one matched URL release');
} finally {
  await browser.close();
  srv.close();
}
