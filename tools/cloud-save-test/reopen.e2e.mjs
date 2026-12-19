// The browser can close an IndexedDB connection by itself: an installed app
// resumed from the background, or site storage being cleared. The app's only
// handle then throws on every transaction. Saving must reopen the database
// instead of failing until the page is reloaded.
// Real app and SQLite. Chromium closes the connection through DevTools, which
// also empties the store, so each round checks what a new connection reads.
// The first round closes the handle in the page instead and keeps the data.
// Usage: node tools/cloud-save-test/reopen.e2e.mjs
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

// Loopback bypasses the proxy. Anything that slipped past the fixture's
// routing would stop at this closed local port instead of leaving the machine.
const {page,browser,base,srv}=await localBrowser(undefined,['--proxy-server=http://127.0.0.1:9']);
const errors=[],results={};
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    Object.defineProperty(navigator,'connection',{value:null});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
    // Count the app's connections to its file store and the large saves it
    // hands to the worker. Nothing is changed or delayed.
    const open=IDBFactory.prototype.open,post=Worker.prototype.postMessage;
    window.fileDb={opened:0,closed:0,posted:0};
    IDBFactory.prototype.open=function(...args){
      const request=open.apply(this,args);
      request.addEventListener('success',()=>{
        const db=request.result;
        if(!db.name.startsWith('yuwen-html') || !db.objectStoreNames.contains('files'))return;
        fileDb.opened++;
        fileDb.live=db;
        db.addEventListener('close',()=>fileDb.closed++);
      });
      return request;
    };
    // What a separate connection reads back. It never creates the database.
    // It opens through the browser's own open(), not the counting one above: a
    // flag that paused the counting also hid the app's reconnection whenever
    // the two overlapped, and the next step then did not wait for the close.
    window.readStored=key=>new Promise(resolve=>{
      const opening=open.call(indexedDB,'yuwen-html');
      opening.onupgradeneeded=()=>opening.transaction.abort();
      opening.onerror=event=>{event.preventDefault();resolve(null);};
      opening.onsuccess=()=>{
        const db=opening.result;
        const request=db.transaction('files').objectStore('files').get(key);
        request.onsuccess=()=>{db.close();resolve(request.result||null);};
        request.onerror=()=>{db.close();resolve(null);};
      };
    });
    Worker.prototype.postMessage=function(data){
      if(data?.nonce && String(data.key).startsWith('sqlite:'))fileDb.posted++;
      return post.apply(this,arguments);
    };
  });
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000});
  }
  const cdp=await page.context().newCDPSession(page);
  const counts=()=>page.evaluate(()=>({opened:fileDb.opened,closed:fileDb.closed,posted:fileDb.posted}));
  async function closeConnection(){
    const before=await counts();
    await cdp.send('Storage.clearDataForOrigin',{origin:base,storageTypes:'indexeddb'});
    // Without a live connection there is nothing left for Chromium to close.
    if(before.opened>before.closed)await page.waitForFunction(n=>fileDb.closed>n,before.closed,{timeout:5000});
    return before;
  }
  const saved=()=>page.evaluate(async()=>{
    const {raw}=YWVecMemApp.db,bytes=await readStored(raw.key);
    if(!bytes)return null;
    const copy=new raw.db.constructor(bytes);
    try{return JSON.parse(copy.exec("SELECT value FROM settings WHERE key='reopen_probe'")[0]?.values[0][0]??'null');}
    finally{copy.close();}
  });
  // Generous: on a busy machine the automatic save can take several seconds.
  async function untilSaved(value,ms=15000){
    const end=Date.now()+ms;
    let last;
    while((last=await saved())!==value){
      if(Date.now()>end)throw Error('the store holds '+JSON.stringify(last)+', expected '+JSON.stringify(value));
      await page.waitForTimeout(50);
    }
  }
  const health=()=>page.evaluate(()=>({failed:YWVecMemApp.db.raw.saveFailed,banner:!!document.getElementById('yw-write-failure')}));
  async function check(label,fn){
    console.log('checking',label);
    try{await fn();results[label]='pass';}
    catch(error){results[label]='fail';console.log(' ',String(error.message).split('\n').slice(0,6).join(' ').slice(0,300));}
  }

  await open();
  await check('a closed connection is reopened and other stored files stay',async()=>{
    const before=await counts();
    const outcome=await page.evaluate(async()=>{
      await __yuwenLocal.put('/reopen/keep.bin',new Uint8Array([7,8,9]));
      fileDb.live.close();
      fileDb.closed++;
      YWVecMemApp.db.setSetting('reopen_probe','kept');
      try{await __yuwenLocal.flush();return 'saved';}catch(error){return error.name+': '+error.message;}
    });
    assert.equal(outcome,'saved');
    assert.equal(await saved(),'kept');
    assert.deepEqual(await page.evaluate(async()=>[...await readStored('/reopen/keep.bin')||[]]),[7,8,9]);
    assert.equal((await counts()).opened-before.opened,1,'one new connection');
    assert.deepEqual(await health(),{failed:false,banner:false});
  });
  await check('explicit save after the browser closed the connection',async()=>{
    const before=await closeConnection();
    const outcome=await page.evaluate(async()=>{
      YWVecMemApp.db.setSetting('reopen_probe','explicit');
      try{await __yuwenLocal.flush();return 'saved';}catch(error){return error.name+': '+error.message;}
    });
    assert.equal(outcome,'saved');
    assert.deepEqual(await health(),{failed:false,banner:false});
    assert.equal(await saved(),'explicit');
    assert.equal((await counts()).opened-before.opened,1,'one new connection');
  });
  await check('automatic save after the browser closed the connection',async()=>{
    await closeConnection();
    await page.evaluate(()=>YWVecMemApp.db.setSetting('reopen_probe','automatic'));
    await untilSaved('automatic');
    assert.deepEqual(await health(),{failed:false,banner:false});
  });
  await check('large automatic save, then the worker uses the new connection',async()=>{
    await page.evaluate(async()=>{
      YWVecMemApp.db.setSetting('reopen_large','測'.repeat(500000));
      await __yuwenLocal.flush().catch(()=>{});
    });
    await closeConnection();
    await page.evaluate(()=>YWVecMemApp.db.setSetting('reopen_probe','large'));
    await untilSaved('large');
    const before=await counts();
    await page.evaluate(()=>YWVecMemApp.db.setSetting('reopen_probe','worker'));
    await untilSaved('worker');
    assert.ok((await counts()).posted>before.posted,'the next large save went through the worker');
    assert.deepEqual(await health(),{failed:false,banner:false});
  });
  await check('two saves waiting for the same reopening keep their order',async()=>{
    const before=await closeConnection();
    const settled=await page.evaluate(async()=>{
      const {db}=YWVecMemApp;
      db.setSetting('reopen_probe','older');
      const first=db.raw.flush();
      db.setSetting('reopen_probe','newer');
      const second=db.raw.flush();
      return (await Promise.allSettled([first,second])).map(x=>x.status==='fulfilled'?'fulfilled':'rejected: '+(x.reason?.name||'')+' '+(x.reason?.message||x.reason)+' opened='+fileDb.opened+' closed='+fileDb.closed);
    });
    assert.deepEqual(settled,['fulfilled','fulfilled']);
    assert.equal(await saved(),'newer');
    assert.equal((await counts()).opened-before.opened,1,'one new connection for both');
    assert.deepEqual(await health(),{failed:false,banner:false});
  });
  await check('the retry button works once the connection is gone',async()=>{
    // A save fails for another reason first, so the warning is on screen.
    await page.evaluate(async()=>{
      const {db}=YWVecMemApp,{raw}=db,proto=IDBObjectStore.prototype,put=proto.put;
      proto.put=function(value,key){
        const request=put.call(this,value,key);
        if(this.name==='files'&&key===raw.key)this.transaction.abort();
        return request;
      };
      window.releaseWrites=()=>{proto.put=put;};
      db.setSetting('reopen_probe','retried');
      await __yuwenLocal.flush().catch(()=>{});
    });
    const warning=page.locator('#yw-write-failure');
    await warning.waitFor({timeout:5000});
    await closeConnection();
    // A background write may already have saved and removed the warning.
    await page.evaluate(()=>{
      releaseWrites();
      [...document.querySelectorAll('#yw-write-failure button')].find(b=>b.textContent==='重試儲存')?.click();
    });
    await warning.waitFor({state:'detached',timeout:5000});
    await untilSaved('retried');
    assert.deepEqual(await health(),{failed:false,banner:false});
  });
  await check('the next start reads what was saved',async()=>{
    await open();
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('reopen_probe')),'retried');
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('reopen_large').length),500000);
  });
  console.log(JSON.stringify(results));
  assert.deepEqual(errors,[]);
  assert.ok(Object.values(results).every(v=>v==='pass'));
}finally{await browser.close();srv.close();}
