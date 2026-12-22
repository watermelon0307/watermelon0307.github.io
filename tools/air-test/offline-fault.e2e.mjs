// Exercise corruption, interruption, quota, cancellation and the two-tab
// store using real streams and IndexedDB, with only two local test panels.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
import {path} from './story-fixture.mjs';
const bytes=await readFile(path),wrong=Buffer.from(bytes);
wrong[1726]^=1;
let mode='stall',count=0,redirects=0;
const headers={'content-type':'audio/mpeg','cache-control':'no-store'};
const hold=new Set();
const {browser,page,srv,base}=await localBrowser(undefined,[],{mobileTouch:true,serve(req,res,name){
  if(name==='follow.html'){redirects++;res.writeHead(200).end();return true;}
  if(name==='test.html'){
    res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/os/air/story.css"><article class="af-story"><main class="af-store"></main><aside class="af-store"></aside></article>');return true;
  }
  if(name!=='os/air/letters.mp3')return;
  count++;
  assert.equal(req.headers.cookie,undefined);
  assert.equal(req.headers.referer,undefined);
  if(mode==='stall'){
    res.writeHead(200,headers);res.write(bytes.subarray(0,256000));
    hold.add(res);res.on('close',()=>hold.delete(res));
  }else if(mode==='damaged')res.writeHead(200,headers).end(wrong);
  else if(mode==='short')res.writeHead(200,headers).end(bytes.subarray(0,200));
  else if(mode==='range')res.writeHead(206,{...headers,'Content-Range':'bytes 0-199/'+bytes.length}).end(bytes.subarray(0,200));
  else if(mode==='tooLong'){res.writeHead(200,headers);res.write(bytes);res.end(bytes.subarray(0,1));}
  else if(mode==='redirect')res.writeHead(302,{Location:'/follow.html'}).end();
  else if(mode==='down')res.writeHead(503,headers).end();
  else res.writeHead(200,headers).end(bytes);
  return true;
}});
const errors=[];
page.on('pageerror',e=>{
  // WebKit also emits a page-level diagnostic on a rejected redirect.
  if(process.env.CHECK_WEBKIT==='1'&&mode==='redirect'&&
      e.message==='/'+new URL(base).host+'/os/air/letters.mp3 due to access control checks.')return;
  errors.push([mode,e.message]);
});
const s=q=>page.locator('main '+q),control=k=>s('[data-offline="'+k+'"]');
const status=re=>s('[data-offline-status]').filter({hasText:re}).waitFor();
const state=()=>page.evaluate(async()=>(await lib.readEpisode('tide1')).state);
const signal=async()=>{
  for(const res of hold)res.destroy();
  hold.clear();
};
try{
  await page.goto(base+'/test.html');
  await page.evaluate(async()=>{
    // The client must not attach the current session to a download.
    document.cookie='test=private; SameSite=Strict';
    window.lib=await import('/os/air/offline-story.mjs');
    window.openPanel=(sel='main',prepare)=>lib.offlinePanel(document.querySelector(sel),{
      id:'tide1',prepare,current:()=>true,apply:url=>{document.querySelector(sel).dataset.ready=String(!!url);}
    });
    window.owner=openPanel();
    await owner.ready;
  });
  await status(/公開音檔/);
  assert.equal(count,0);
  assert.deepEqual(await page.evaluate(async()=>{
    const checks=[];
    for(const id of ['tide4','https://example.invalid/file.mp3','../weather.mp3',null]){
      for(const op of [lib.saveEpisode,lib.removeEpisode]){
        try{await op(id);checks.push('bad');}catch(e){checks.push(e.message);}
      }
    }
    return checks;
  }),Array(8).fill('episode'));
  assert.equal(count,0);
  for(const stop of ['cancel','suspend']){
    await control('save').tap();await status(/\d+%/);
    if(stop==='cancel')await control('cancel').tap();
    else await page.evaluate(()=>owner.suspend());
    await status(/已取消/);await signal();
    assert.equal(await state(),'missing');
  }
  for(mode of ['down','redirect','short','range','tooLong','damaged']){
    await control('save').tap();
    await status(['down','redirect'].includes(mode)?/中斷/:/不完整/);
    assert.equal(await state(),'missing',mode);
  }
  mode='ok';
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==='episodes')throw new DOMException('quota','QuotaExceededError');
      return put.apply(this,args);
    };
    window.restore=()=>{IDBObjectStore.prototype.put=put;};
  });
  await control('save').tap();await status(/裝置空間/);
  assert.equal(await state(),'missing');
  await page.evaluate(async()=>{
    restore();
    // Test the fallback in engines that also support native toBase64().
    if(typeof Uint8Array.prototype.toBase64==='function')
      Object.defineProperty(Uint8Array.prototype,'toBase64',{value:undefined,configurable:true});
    window.other=openPanel('aside');await other.ready;
  });
  await control('save').tap();await status(/已儲存本集/);
  await page.locator('aside [data-offline=remove]').waitFor();
  assert.equal(await page.evaluate(async()=>{
    const stored=await lib.readEpisode('tide1');
    const data=atob(stored.url.split(',')[1]);
    return data.length;
  }),bytes.length);
  await page.evaluate(async()=>{
    other.destroy();owner.destroy();
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('warmth-fm-public-1',1);
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('episodes','readwrite');
        const store=tx.objectStore('episodes'),r=store.get('letters.mp3');
        r.onsuccess=()=>{const value=r.result;value[270]^=1;store.put(value,'letters.mp3');};
        tx.oncomplete=()=>{db.close();resolve();};
        tx.onabort=()=>reject(tx.error);
      };
    });
    window.owner=openPanel();
    await owner.ready;
  });
  await status(/已停用/);
  assert.equal(await page.locator('main').getAttribute('data-ready'),'false');
  assert.equal(await state(),'damaged');
  await control('save').tap();await status(/已儲存本集/);
  await control('remove').tap();await status(/所有帳號/);
  await page.evaluate(()=>owner.suspend());
  await status(/已儲存本集/);
  // A rejected or slow OS player import must not hide, remove, or hold
  // the local MP3 hostage. Its completion cannot undo a later removal.
  await page.evaluate(async()=>{
    owner.destroy();
    window.owner=openPanel('main',()=>Promise.reject(Error('carry')));
    await owner.ready;
  });
  await status(/隨行收聽尚未備妥/);
  assert.equal(await state(),'saved');
  await page.evaluate(async()=>{
    owner.destroy();
    window.owner=openPanel('main',()=>new Promise(ok=>{window.resume=ok;}));
    await owner.ready;
  });
  await status(/正在準備隨行收聽/);
  await control('remove').tap();await control('keep').tap();
  await status(/正在準備隨行收聽/);
  await control('remove').tap();await control('confirm').tap();await status(/已移除/);
  await page.evaluate(()=>resume(true));
  assert.equal(await state(),'missing');
  assert.match(await s('[data-offline-status]').innerText(),/已移除/);
  await page.evaluate(()=>owner.destroy());
  assert.equal(redirects,0);
  assert.deepEqual(errors,[]);
  console.log('Offline recording faults: no session, cancel, hide, invalid recording, 206/503, short, oversized, same-size corruption, quota, notification, repair, interrupted OS load, remove');
}finally{await signal();await browser.close();srv.close();}
