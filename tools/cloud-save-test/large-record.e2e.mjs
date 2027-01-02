// Exercise real SQLite, the worker, foreground writes and replace-in-place
// recovery in a fresh loopback browser. No cloud, roster or API key.
import {strict as assert} from 'node:assert';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const filename='/large-test.sqlite';
// Hold the real transfer until the 10 s deadline has written the same
// bytes in the foreground. Exercise the late worker, not a fake receipt.
const delay=process.env.LARGE_RECORD_DELAY==='1';
const beforeSend=process.env.LARGE_RECORD_DELAY==='queue';
// Let the worker commit and swallow its actual completion message. The
// timeout must prove that the same snapshot made it to disk, without
// structured-cloning or charging storage for another full-size record.
const dropAck=process.env.LARGE_RECORD_DELAY==='ack';
try {
  await page.addInitScript(({delay,beforeSend,dropAck})=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_large',login:'large',nick:'本機測試'})
    }))localStorage.setItem(k,v);
    const transaction=IDBDatabase.prototype.transaction;
    const probe=window.probe={sent:false,confirmed:false,timing:{}};
    probe.tick=label=>{
      if(probe.start!==undefined)probe.timing[label]=Math.round(performance.now()-probe.start);
    };
    const write=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){
      if(probe.key && key===probe.key && probe.start!==undefined)probe.tick('direct');
      if(probe.key && key?.[0]==='yw:pending-save' && key[1]===probe.key){
        probe.tick('reserve');
        const tx=this.transaction,notify=tx.oncomplete;
        tx.oncomplete=function(...args){
          probe.tick('reserved');
          if(beforeSend){
            // The transaction is real and has committed. Hold only the
            // notification that would start preparing the transferable copy.
            probe.proceed=()=>notify.apply(this,args);
            return;
          }
          return notify.apply(this,args);
        };
      }
      return write.call(this,value,key);
    };
    IDBDatabase.prototype.transaction=function(...args){
      const tx=transaction.apply(this,args);
      if(this.name.includes('yuwen-html')&&tx.objectStoreNames.contains('files'))probe.store=this;
      return tx;
    };
    const send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(data,...args){
      if(data?.key===probe.key && data?.bytes?.length>=128*1024*1024){
        probe.sent=true;
        probe.tick('dispatch');
        if(dropAck){
          const report=this.onmessage;
          this.onmessage=function(event){
            if(event.data?.nonce===data.nonce){
              this.onmessage=report;
              return;
            }
            return report?.call(this,event);
          };
        }
        const receipt=new Promise(resolve=>{
          const accept=e=>{
            if(e.data?.nonce!==data.nonce)return;
            this.removeEventListener('message',accept);
            probe.tick('ack');
            probe.confirmed=e.data.ok;
            probe.workerMs=e.data.ms;
            resolve(e.data.ok);
          };
          this.addEventListener('message',accept);
        });
        if(delay){
          if(probe.resume)throw Error('duplicate deferred save');
          probe.resume=async()=>{
            send.call(this,data,...args);
            let timer;
            try {
              return await Promise.race([receipt,new Promise((_,reject)=>{
                timer=setTimeout(()=>reject(Error('late worker did not reply')),30000);
              })]);
            } finally { clearTimeout(timer); }
          };
          return;
        }
      }
      return send.call(this,data,...args);
    };
  },{delay,beforeSend,dropAck});
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok &&
      window.YWVecMemApp?.db,null,{timeout:90000});
  }
  await open();
  const result=await page.evaluate(async ({path,webkit,delay,beforeSend,dropAck})=>{
    const main=YWVecMemApp.db;
    const db=new main.constructor(path), raw=db.raw;
    probe.key=raw.key;
    if (!raw.key || raw.key===main.raw.key)throw Error('expected independent key');
    const read=()=>new Promise((resolve,reject)=>{
      const tx=probe.store.transaction('files','readonly');
      const req=tx.objectStore('files').get(raw.key);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
    const check=async bytes=>{
      const disk=await read();
      if(!(bytes instanceof Uint8Array)|| (webkit ? !(disk instanceof Uint8Array) || disk.byteLength!==bytes.length :
          !(disk instanceof Blob) || disk.size!==bytes.length))
        throw Error('storage shape changed');
      // Compare every byte without a second full unpacked database.
      const block=4*1024*1024;
      for(let pos=0;pos<bytes.length;pos+=block){
        const chunk=webkit ? disk.subarray(pos,pos+block) : new Uint8Array(await disk.slice(pos,pos+block).arrayBuffer());
        if(chunk.length!==Math.min(block,bytes.length-pos))throw Error('short blob');
        for(let i=0;i<chunk.length;i++)if(chunk[i]!==bytes[pos+i])throw Error('mismatched bytes');
      }
    };
    await raw.flush();
    if(!((await read()) instanceof Uint8Array))throw Error('small snapshot changed format');
    db.run('CREATE TABLE IF NOT EXISTS probe(id INTEGER PRIMARY KEY,v BLOB)');
    db.run('WITH RECURSIVE seq(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<33000) '+
      'INSERT INTO probe(id,v) SELECT n,zeroblob(3600) FROM seq');
    db.setSetting('large-probe','worker');
    const started=probe.start=performance.now();
    probe.timing.hidden=document.hidden;
    await raw.flush(true);
    const elapsed=Math.round(performance.now()-started);
    const original=raw.savedBytes;
    if(dropAck && (elapsed<9900||!probe.confirmed||probe.timing.direct!==undefined))
      throw Error('expected one committed write with a lost reply '+JSON.stringify({elapsed,...probe.timing}));
    if(beforeSend || delay){
      const ready=beforeSend?probe.proceed:probe.resume;
      if(!ready||elapsed<9900||!(probe.timing.direct>=9900))
        throw Error('missed worker timeout '+JSON.stringify({elapsed,...probe.timing}));
    }
    if(beforeSend){
      await probe.proceed();
      if(probe.sent)throw Error('expired copy reached the worker');
    }
    if(delay){
      // The direct write must already have invalidated its reservation.
      // Check before any newer transaction can mask a stale overwrite.
      if(await probe.resume()!==false)throw Error('late worker still owned this save');
    }
    if(!(original?.byteLength>=128*1024*1024))throw Error('too small to exercise the limit');
    const timing={...probe.timing};
    probe.start=undefined;
    await check(original);
    db.setSetting('large-probe','foreground');
    await raw.flush();
    await check(raw.savedBytes);
    if(__yuwenLocal.files.get(raw.key)!==raw.savedBytes)throw Error('live bytes detached');
    await __yuwenLocal.flush();
    const files=new Map(__yuwenLocal.files);
    files.set(raw.key,original);
    const put=IDBObjectStore.prototype.put;
    let intercepted=false,rejected=false;
    // Aborting the replacement after clear() must leave all previous bytes.
    IDBObjectStore.prototype.put=function(value,k){
      if(k===raw.key && (value instanceof Blob || value instanceof Uint8Array)){
        intercepted=true;
        throw new DOMException('test','QuotaExceededError');
      }
      return put.call(this,value,k);
    };
    try { await __yuwenLocal.restoreFiles(files,true); }
    catch { rejected=true; }
    finally { IDBObjectStore.prototype.put=put; }
    if(!intercepted||!rejected)throw Error('missed restoration failure');
    await check(raw.savedBytes);
    await __yuwenLocal.restoreFiles(files,true);
    await check(original);
    return {length:original.length,sent:probe.sent,worker:probe.confirmed,workerMs:probe.workerMs,elapsed,timing};
  },{path:filename,webkit:process.env.CHECK_WEBKIT==='1',delay,beforeSend,dropAck});
  if(beforeSend)assert.equal(result.sent,false);
  else assert.ok(result.sent && result.worker===!delay && Number.isFinite(result.workerMs),
    'worker acknowledgement mismatch '+JSON.stringify(result));
  await open();
  assert.deepEqual(await page.evaluate(path=>{
    const db=new YWVecMemApp.db.constructor(path);
    return [db.getSetting('large-probe'),db.get('SELECT count(*) n FROM probe').n,
      db.get('PRAGMA quick_check').quick_check,__yuwenLocal.files.get(db.raw.key) instanceof Uint8Array];
  },filename),['worker',33000,'ok',true]);
  assert.deepEqual(errors,[]);
  console.log('Large database confirmed, aborted restore rolled back, replacement reopened',result);
} finally {
  await browser.close();
  srv.close();
}
