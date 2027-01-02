// Real IndexedDB, SQL.js and save worker. Advance only an individual
// deadline to pick deterministic races. large-record.e2e.mjs also runs
// with the original 10 s deadline and a 130 MiB database.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[],path='/worker-receipts.sqlite';
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('yowen_session',JSON.stringify({id:'receipt-test',login:'receipt',nick:'測試'}));
  });
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok &&
      window.YWVecMemApp?.db,null,{timeout:90000});
  }
  await open();
  const report=await page.evaluate(async path=>{
    const db=new YWVecMemApp.db.constructor(path),raw=db.raw;
    const key=raw.key,token=['yw:pending-save',key];
    const check=(ok,why)=>{if(!ok)throw Error(why);};
    const timer=window.setTimeout,post=Worker.prototype.postMessage,write=IDBObjectStore.prototype.put;
    let storage,mode,expire,reveal,dispatched,signal,release,reply,front,failWrite=false;
    const withLimit=async p=>{
      let id;
      try {
        return await Promise.race([p,new Promise((_,no)=>{id=timer(()=>no(Error('save race stalled '+mode)),30000);})]);
      } finally {clearTimeout(id);}
    };
    const marker=(value)=>new Promise((resolve,reject)=>{
      const tx=storage.transaction('files',value?'readwrite':'readonly');
      const store=tx.objectStore('files');
      const req=value?store.put(value,token):store.get(token);
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
    const outcomes=[];
    await raw.flush();
    db.setSetting('large','測'.repeat(400000));
    try {
      window.setTimeout=function(fn,ms,...args){
        if(mode && ms===10000 && fn.name==='recover'){
          expire=fn;
          return timer(fn,60000,...args);
        }
        return timer(fn,ms,...args);
      };
      IDBObjectStore.prototype.put=function(value,k){
        if(k===key){
          front++;
          if(failWrite)throw new DOMException('local test','QuotaExceededError');
        }
        if(k?.[0]===token[0] && k[1]===key)storage=this.transaction.db;
        return write.apply(this,arguments);
      };
      Worker.prototype.postMessage=function(data,...args){
        if(data?.key!==key)return post.call(this,data,...args);
        const submit=()=>post.call(this,data,...args);
        const report=this.onmessage;
        this.onmessage=function(event){
          if(event.data?.nonce!==data.nonce)return report.call(this,event);
          this.onmessage=report;
          signal(event.data.ok);
          if(mode!=='legacy' && mode!=='removed')report.call(this,event);
        };
        reveal(data.nonce);
        if(mode==='legacy'){delete data.receipt;submit();}
        else if(mode==='normal'||mode==='removed')submit();
        else release=submit;
      };
      async function run(name){
        mode=name;front=0;expire=release=null;
        dispatched=new Promise(r=>{reveal=r;});
        reply=new Promise(r=>{signal=r;});
        db.setSetting('revision',name);
        const previous=raw.confirmedBytes;
        const outcome=raw.flush(true).then(()=>true,()=>false);
        const nonce=await withLimit(dispatched);
        check(typeof expire==='function' && nonce && storage,'deadline or reservation missing');
        if(name==='normal'){
          check(await withLimit(outcome) && await withLimit(reply),'background write failed');
          check((await marker())?.saved===nonce && !front,'missing atomic receipt');
        }else if(name==='removed'){
          check(await withLimit(reply),'missing commit');
          await new Promise((resolve,reject)=>{
            const tx=storage.transaction('files','readwrite');
            tx.objectStore('files').delete(key);
            tx.oncomplete=resolve;
            tx.onabort=()=>reject(tx.error);
          });
          expire();
          check(!await withLimit(outcome) && raw.saveFailed && raw.changed && !front,'receipt without a file');
          db.setSetting('revision','recovered');
          await withLimit(raw.flush());
          check(!raw.saveFailed && await marker()===undefined,'manual recovery failed');
        }else if(name==='legacy'){
          check(await withLimit(reply),'old worker did not write');
          check(await marker()===undefined,'old worker receipt');
          expire();
          check(await withLimit(outcome) && front===1,'unverified old reply was trusted');
        }else{
          if(name==='superseded')await marker({saved:'other'});
          const failed=name==='superseded'||name==='aborted';
          failWrite=name==='aborted';
          expire();
          if(name==='forced'){
            // Before the marker read resolves, pagehide/export may drain
            // the same snapshot. It must take over immediately and once.
            const forced=raw.flush();
            check(front===1,'foreground write waited for a marker');
            await withLimit(forced);
          }
          check(await withLimit(outcome)===!failed,'wrong save result '+name);
          failWrite=false;
          if(failed){
            check(raw.saveFailed && raw.changed && !raw.savedBytes &&
              raw.confirmedBytes===previous,'failed save marked clean '+name);
            const old=await new Promise((resolve,reject)=>{
              const req=storage.transaction('files','readonly').objectStore('files').get(key);
              req.onsuccess=()=>resolve(req.result);
              req.onerror=()=>reject(req.error);
            });
            const disk=old instanceof Blob?new Uint8Array(await old.arrayBuffer()):old;
            check(disk.length===previous.length && disk.every((v,i)=>v===previous[i]),'failed write changed disk');
            if(name==='superseded')check((await marker())?.saved==='other' && front===0,'unrelated claim changed');
            if(name==='aborted')check(await marker()===nonce,'failed takeover cleared reservation');
            db.setSetting('revision','recovered');
            await withLimit(raw.flush());
          }else check(front===1,'duplicate takeover '+name);
          check(!raw.saveFailed && await marker()===undefined,'reservation survived foreground recovery');
          release();
          check(await withLimit(reply)===false,'expired worker overwrote a newer snapshot');
        }
        check(raw.savedBytes?.length>1048576 && __yuwenLocal.files.get(key)===raw.savedBytes,'live copy detached');
        check(![...__yuwenLocal.files.keys()].some(Array.isArray),'metadata appeared in files');
        outcomes.push(name);
      }
      for(const name of ['fallback','aborted','superseded','forced','legacy','removed','normal'])await run(name);
      return outcomes;
    }finally{
      window.setTimeout=timer;
      IDBObjectStore.prototype.put=write;
      Worker.prototype.postMessage=post;
    }
  },path);
  assert.deepEqual(report,['fallback','aborted','superseded','forced','legacy','removed','normal']);
  await open();
  assert.deepEqual(await page.evaluate(path=>{
    const db=new YWVecMemApp.db.constructor(path);
    return [db.getSetting('revision'),db.getSetting('large').length,db.get('PRAGMA quick_check').quick_check,
      [...__yuwenLocal.files.keys()].some(Array.isArray)];
  },path),['normal',400000,'ok',false]);
  assert.deepEqual(errors,[]);
  console.log('Verified worker ownership, fallback, abort, immediate drain, compatibility and reopen',report);
}finally{await browser.close();srv.close();}
