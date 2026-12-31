// Real file ranges and SQL under an isolated loopback origin. Fault only
// the storage process boundary, both before and after the SQL range.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.name));
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_probe',login:'probe',nick:'測試'})
    })) localStorage.setItem(k,v);
    const mode=new URL(location.href).searchParams.get('interrupt');
    const seen=new Set();
    const stat=window.probe={mode,attempts:0,faults:0,writes:0};
    const proto=IDBObjectStore.prototype;
    for(const method of ['getAllRecords','getAll','openCursor','put','delete','clear']){
      const original=proto[method];
      if(!original)continue;
      proto[method]=function(...args){
        const tx=this.transaction,db=tx.db;
        const request=original.apply(this,args);
        if(!db.name.includes('yuwen-html')||this.name!=='files')return request;
        if(tx.mode==='readwrite'){
          if((stat.faults||mode==='normal')&&!stat.fixture)stat.writes++;
          return request;
        }
        const range=method==='getAllRecords'?args[0]?.query:args[0];
        if(window.__yuwenLocal||!(range instanceof IDBKeyRange))return request;
        seen.add(db);
        stat.attempts=seen.size;
        if(mode==='normal'||(stat.faults&&mode!=='permanent'))return request;
        if(mode.startsWith('early-') && range.lower==='sqlite:'){
          // Suppress delivery of the very first result to the reader while
          // the transaction is active, even on WebKit.
          request.addEventListener('success',event=>{
            event.stopImmediatePropagation();
            // The open request succeeded, but the first SQL result never
            // arrived. Replace only this isolated test profile's backing data.
            stat.faults++;
            if(mode!=='early-intact'){
              stat.fixture=true;
              const adjust=db.transaction('files','readwrite');
              const files=adjust.objectStore('files');
              if(mode==='early-empty')files.clear();
              if(mode==='early-key')files.delete('/data/secret.key');
              if(mode==='early-sql')files.put(new Uint8Array(0),'sqlite:/data/yuwen.db');
              adjust.oncomplete=()=>{stat.adjusted=true;};
              stat.fixture=false;
            }
            Object.defineProperty(tx,'error',{value:new DOMException('Storage stopped before reading','UnknownError')});
            tx.abort();
            db.close();
          },{once:true});
        }else if(mode==='closed'){
          if(range.lower==='sqlite:')tx.addEventListener('complete',()=>{
            stat.faults++;
            db.close();
          },{once:true});
        }else if(range.lower==='sqlite:\uffff'&&range.lowerOpen){
          request.addEventListener('success',()=>{
            stat.faults++;
            if(mode==='owner')localStorage.setItem('yowen_session',JSON.stringify({id:'another'}));
            if(mode==='changed'||mode==='empty'||mode==='missing'){
              // Change the real backing store, not the in-memory results.
              // The interrupted attempt must leave no phantom files.
              stat.fixture=true;
              const adjust=db.transaction('files','readwrite');
              const files=adjust.objectStore('files');
              if(mode==='empty')files.clear();
              else files.delete(mode==='missing'?'/data/test/secret.key':'/data/probe-first');
              adjust.oncomplete=()=>{stat.adjusted=true;};
              stat.fixture=false;
            }
            Object.defineProperty(tx,'error',{value:new DOMException('Storage process stopped',
              mode==='quota'?'QuotaExceededError':'UnknownError')});
            tx.abort();
            db.close();
            if(mode==='gone'){
              const del=indexedDB.deleteDatabase('yuwen-html');
              del.onsuccess=()=>{stat.removed=true;};
            }
          },{once:true});
        }
        return request;
      };
    }
  });
  async function open(mode,allowed=true){
    await page.goto(base+'/index.html?from=intro&interrupt='+mode,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes'||
      (window.__yuwenLocal&&window.YWVecMemApp?.db&&window.WarmthOS),null,{timeout:45000});
    const result=await page.evaluate(async()=>{
      const local=window.__yuwenLocal;
      if(local&&!local.ok){
        await local.put('/data/no-write',new Uint8Array([9]));
        await local.flush();
      }
      return {...probe,ok:!!local?.ok,failed:document.getElementById('boot')?.dataset.startupFailed==='yes',
        stale:local?.files.has('/data/probe-first'),
        value:window.YWVecMemApp?.db?.getSetting('recovery-check')};
    });
    console.log(result);
    assert.equal(result.ok,allowed,mode);
    assert.equal(result.attempts,['normal','quota','owner','gone'].includes(mode)?1:2,mode);
    assert.equal(result.faults,mode==='normal'?0:mode==='permanent'?2:1,mode);
    if(!allowed)assert.equal(result.writes,0,mode);
    if(mode==='owner')assert.ok(result.failed);
    return result;
  }
  async function seed(){
    await open('normal');
    await page.evaluate(async()=>{
      YWVecMemApp.db.setSetting('recovery-check','保存完整');
      await __yuwenLocal.flush();
      await __yuwenLocal.put('/data/probe-first',new Uint8Array([1]));
    });
  }
  await seed();
  assert.equal((await open('early-intact')).value,'保存完整');
  for(const mode of ['early-empty','early-sql','early-key']){
    const result=await open(mode,false);
    assert.equal(result.adjusted,true,mode);
    if(mode==='early-key')assert.equal(result.value,'保存完整');
    if(mode==='early-sql'){
      // The fixture left an empty SQL record on disk. Reopening it
      // normally must still refuse writes. Reuse the early-empty fixture
      // to start the next case from a genuinely empty temporary store.
      const blocked=await open('normal',false);
      assert.equal(blocked.stale,true);
      assert.equal(blocked.value,undefined);
      assert.equal((await open('early-empty',false)).adjusted,true);
    }
    await seed();
  }
  const changed=await open('changed');
  assert.ok(changed.adjusted&&!changed.stale);
  assert.equal(changed.value,'保存完整');
  await page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('recovery-check','已復原');
    await __yuwenLocal.flush();
  });
  assert.equal((await open('closed')).value,'已復原');
  for(const mode of ['permanent','quota','owner']){
    await open(mode,false);
    assert.equal((await open('normal')).value,'已復原');
  }
  await page.evaluate(()=>__yuwenLocal.put('/data/test/secret.key',new Uint8Array(32)));
  assert.ok((await open('missing',false)).adjusted);
  assert.equal((await open('normal')).value,'已復原');
  assert.ok((await open('empty',false)).adjusted);
  await seed();
  // An automatic snapshot can finish while testing a slow boot. Exercise
  // that case on every run, including a fast browser. This database has
  // its own lifetime and must survive loss of the primary one.
  const snapshot=await page.evaluate(()=>__yuwenLocal.backupNow());
  assert.ok(snapshot.n>0);
  assert.ok((await open('gone',false)).removed);
  const after=await page.evaluate(()=>__yuwenLocal.backups());
  assert.deepEqual(after.find(item=>item.id===snapshot.id),snapshot);
  if(await page.evaluate(()=>typeof indexedDB.databases==='function')){
    assert.equal(await page.evaluate(async()=>(await indexedDB.databases()).some(d=>d.name==='yuwen-html')),false);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
