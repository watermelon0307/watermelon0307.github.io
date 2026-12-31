// Exercise sustained SQLite save failures by aborting transactions, or
// with WRITE_QUOTA=1 by reducing this fresh loopback origin's storage quota.
// Reopen the exported bytes with SQLite, then recover local writes.
import {strict as assert} from 'node:assert';
import {readFileSync,writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const baseline=process.env.WRITE_BASELINE==='1';
const quota=process.env.WRITE_QUOTA==='1';
const report={quota,engine:browser.version(),baseline,errors:[],downloads:0};
page.on('pageerror',error=>report.errors.push(error.message));
page.on('download',()=>report.downloads++);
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
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&document.querySelector('.wos-win.top.ready iframe'),null,{timeout:45000});
  }
  // Chromium can lower this origin's actual quota. WebKit does not
  // implement CDP. Fail a real pending SQL write in the test store and
  // surface the error that a full disk would report instead.
  const webkit=browser.browserType().name()==='webkit';
  const session=quota&&!webkit ? await page.context().newCDPSession(page):null;
  if(quota&&webkit)report.space={injected:'QuotaExceededError'};
  if(session){
    // Chromium may cache a space grant from an earlier transaction.
    // Install the quota before the first local write for this origin.
    const quotaSize=4*1024*1024;
    await session.send('Storage.overrideQuotaForOrigin',{origin:base,quotaSize});
    const {usage,quota:applied,overrideActive}=await session.send('Storage.getUsageAndQuota',{origin:base});
    assert.ok(overrideActive&&applied===quotaSize);
    report.space={usage,quota:applied};
  }
  async function release(){
    if(session)await session.send('Storage.overrideQuotaForOrigin',{origin:base});
    await page.evaluate(()=>releaseWrites());
  }
  await open();
  report.start=await page.evaluate(async ({quota,webkit})=>{
    const {db}=YWVecMemApp,{raw}=db,t=Date.now();
    db.run("INSERT INTO characters(id,name,avatar,kind,pinned,data,created_at,updated_at) VALUES(?,?,?,'custom',0,'{}',?,?)",
      'write_probe','原設定','',t,t);
    await __yuwenLocal.flush();
    const proto=IDBObjectStore.prototype,put=proto.put;
    window.blocked=0;
    window.failures=[];
    proto.put=function(value,key){
      // An automatic retry of a large image reserves the write for a
      // separate worker. Keep the simulated disk full for that path too.
      const reservation=webkit && quota && this.name==='files' && Array.isArray(key) &&
        key[0]==='yw:pending-save' && key[1]===raw.key;
      if(reservation) {
        const req=put.call(this,value,key);
        this.transaction.abort();
        window.reservations=(window.reservations||0)+1;
        return req;
      }
      const injected=webkit && quota && this.name==='files' && key===raw.key ?
        new DOMException('test quota','QuotaExceededError') : null;
      const req=injected ? null : put.call(this,value,key);
      if(this.name==='files'&&key===raw.key){
        const tx=this.transaction;
        tx.addEventListener('abort',()=>{blocked++;failures.push(injected?.name||tx.error?.name||'AbortError');},{capture:true,once:true});
        if(webkit && quota){
          // Abort before the explicit commit. Confirm the transaction
          // abort independently from the injected synchronous error.
          throw injected;
        }
        if(!quota)tx.abort();
      }
      return req;
    };
    window.releaseWrites=()=>{proto.put=put;};
    db.run('UPDATE characters SET name=? WHERE id=?','尚未寫入','write_probe');
    if(quota)db.run("INSERT INTO settings(key,value) VALUES('quota_probe',json_quote(hex(randomblob(3145728))))");
    let rejected=false;
    try{await __yuwenLocal.flush();}catch{rejected=true;}
    return {rejected,dirty:raw.changed&&raw.saveFailed};
  },{quota,webkit});
  // Await the abort event as well as the application's rejection. Chromium
  // can resolve the caller's promise between transaction listeners.
  if(report.start.rejected)await page.waitForFunction(()=>window.blocked>0,null,{timeout:5000});
  Object.assign(report.start,await page.evaluate(()=>({blocked,failures})));
  console.log('starting failure',report.start);
  if(quota)assert.ok(report.start.failures.includes('QuotaExceededError'));
  assert.ok(report.start.rejected&&report.start.dirty&&report.start.blocked>0);
  if(baseline){
    report.rejectedExport=await page.evaluate(async()=>{
      try{await __yuwenLocal.backup();return false;}catch{return true;}
    });
    assert.equal(report.rejectedExport,true);
    assert.equal(report.downloads,0);
    await release();
  }else{
    if(webkit && quota) {
      const background=await page.evaluate(async()=>{
        const {raw}=YWVecMemApp.db;
        try { await raw.flush(true); } catch {}
        const kept=await new Promise((resolve,reject)=>{
          const req=indexedDB.open('yuwen-html');
          req.onupgradeneeded=()=>req.transaction.abort();
          req.onerror=()=>reject(req.error);
          req.onsuccess=()=>{
            const saved=req.result;
            const tx=saved.transaction('files');
            const image=tx.objectStore('files').get(raw.key);
            tx.onabort=()=>reject(tx.error);
            tx.oncomplete=()=>resolve(image.result);
            saved.close();
          };
        });
        const db=new raw.db.constructor(new Uint8Array(kept));
        try {
          return {failed:raw.saveFailed,dirty:raw.changed,reservations:window.reservations||0,
            value:db.exec("SELECT name FROM characters WHERE id='write_probe'")[0].values[0][0]};
        } finally { db.close(); }
      });
      console.log('after background save',background);
      assert.ok(background.failed && background.dirty);
      assert.equal(background.value,'原設定');
    }
    const warning=page.locator('#yw-write-failure');
    await warning.waitFor();
    await warning.getByRole('button',{name:'重試儲存'}).click();
    await warning.getByText(/仍無法/).waitFor();
    assert.equal(await warning.count(),1);
    await page.evaluate(()=>{
      YWVecMemApp.db.run('UPDATE characters SET name=? WHERE id=?','最新變更','write_probe');
    });
    const [file]=await Promise.all([page.waitForEvent('download'),warning.getByRole('button',{name:'匯出備份'}).click()]);
    const bytes=readFileSync(await file.path());
    const bundle=JSON.parse(bytes.toString('utf8'));
    assert.equal(bundle.app,'yuwen-html');
    assert.equal(bundle.v,1);
    const dbKey=await page.evaluate(()=>YWVecMemApp.db.raw.key);
    report.export=await page.evaluate(async({payload,quota})=>{
      const {raw}=YWVecMemApp.db;
      // Background edits may start another write while the browser copies
      // the download. During that write changed refers only to newer edits.
      // Assert the failure survives, then check the dirty flag after rollback.
      const during={pending:!!raw.pendingSave,failed:raw.saveFailed,changed:raw.changed};
      if(raw.pendingSave)await raw.pendingSave.catch(()=>{});
      if(raw.pendingSave)throw new Error('Unexpected additional writes during recovery');
      const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
      const copy=new raw.db.constructor(bytes);
      try{
        return {valid:copy.exec('PRAGMA quick_check')[0].values[0][0]==='ok',
          current:copy.exec("SELECT name FROM characters WHERE id='write_probe'")[0].values[0][0]==='最新變更',
          payloadMatches:quota?JSON.parse(copy.exec("SELECT value FROM settings WHERE key='quota_probe'")[0].values[0][0])===YWVecMemApp.db.getSetting('quota_probe'):undefined,
          dirty:raw.changed&&raw.saveFailed,during,blocked,failures,
          search:raw.db.exec("SELECT yw_fold('ABC')")[0].values[0][0]==='abc'};
      }finally{copy.close();}
    },{payload:bundle.files[dbKey],quota});
    assert.ok(report.export.valid&&report.export.current&&report.export.dirty&&report.export.search,JSON.stringify(report.export));
    assert.ok(report.export.during.failed,'匯出不能清除本機寫入失敗狀態');
    // The failed commit can reject synchronously while IndexedDB queues
    // its abort event. Wait for the independent transaction evidence, as
    // for the first failure. A missing retry or export attempt still fails.
    await page.waitForFunction(()=>window.blocked>=3,null,{timeout:5000});
    Object.assign(report.export,await page.evaluate(()=>({blocked,failures})));
    assert.ok(report.export.blocked>=3);
    if(quota)assert.ok(report.export.payloadMatches&&report.export.failures.every(x=>x==='QuotaExceededError'));
    assert.equal(report.downloads,1);
    assert.equal(await warning.count(),1);
    await release();
    await warning.getByRole('button',{name:'重試儲存'}).click();
    await warning.waitFor({state:'detached'});
    assert.ok(await page.evaluate(()=>!YWVecMemApp.db.raw.saveFailed));
    await open();
    report.recovered=await page.evaluate(()=>YWVecMemApp.db.get('SELECT name FROM characters WHERE id=?','write_probe')?.name==='最新變更');
    assert.equal(report.recovered,true);
    if(quota)assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('quota_probe').length),6291456);
  }
  assert.deepEqual(report.errors,[]);
  console.log(JSON.stringify(report));
  if(process.env.WRITE_OUT)writeFileSync(process.env.WRITE_OUT,JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();srv.close();}
