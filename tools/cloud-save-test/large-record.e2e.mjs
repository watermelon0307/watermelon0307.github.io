// Exercise real SQLite, the worker, foreground writes and replace-in-place
// recovery in a fresh loopback browser. No cloud, roster or API key.
import {strict as assert} from 'node:assert';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const filename='/large-test.sqlite';
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_large',login:'large',nick:'本機測試'})
    }))localStorage.setItem(k,v);
    const transaction=IDBDatabase.prototype.transaction;
    const probe=window.probe={sent:false,confirmed:false};
    IDBDatabase.prototype.transaction=function(...args){
      const tx=transaction.apply(this,args);
      if(this.name.includes('yuwen-html')&&tx.objectStoreNames.contains('files'))probe.store=this;
      return tx;
    };
    const send=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(data,...args){
      if(data?.key===probe.key && data?.bytes?.length>=128*1024*1024){
        probe.sent=true;
        this.addEventListener('message',e=>{
          if(e.data?.nonce===data.nonce && e.data.ok)probe.confirmed=true;
        });
      }
      return send.call(this,data,...args);
    };
  });
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok &&
      window.YWVecMemApp?.db,null,{timeout:90000});
  }
  await open();
  const result=await page.evaluate(async ({path,webkit})=>{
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
    await raw.flush(true);
    const original=raw.savedBytes;
    if(!(original?.byteLength>=128*1024*1024))throw Error('too small to exercise the limit');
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
    return {length:original.length,worker:probe.sent&&probe.confirmed};
  },{path:filename,webkit:process.env.CHECK_WEBKIT==='1'});
  assert.ok(result.worker,'automatic worker transaction not confirmed');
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
