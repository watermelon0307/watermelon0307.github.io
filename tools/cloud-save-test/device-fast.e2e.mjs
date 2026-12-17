// Count actual exports and writes in an independent SQLite file. No time
// thresholds. Ordinary background work uses another key on the same origin.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const dbPath='/data/device-cost-fixture.sqlite',errors=[];
page.on('pageerror',e=>errors.push(e.name));
try {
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
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000});
  }
  await open();
  const report=await page.evaluate(async path=>{
    const {db:main,box}=YWVecMemApp,db=new main.constructor(path),raw=db.raw;
    if (!raw.key || raw.key===main.raw.key) throw Error('independent test file required');
    raw.exec("CREATE TABLE io_load (id INTEGER PRIMARY KEY, note TEXT); WITH RECURSIVE seq(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<10000) INSERT INTO io_load SELECT n,printf('%05d-',n)||hex(randomblob(280)) FROM seq;");
    const field=i=>db.setSetting('image_gen',{apiKey:box.encrypt('fixture-'+i),model:'fixture'});
    field(0);
    await raw.flush();
    const files=__yuwenLocal.files, snapshot=files.get(raw.key);
    const p=IDBObjectStore.prototype,put=p.put,dump=raw.exportSnapshot,dirty=window.__yuwenDirty;
    let block=false, stats;
    const reset=()=>stats={exports:0,sqlite:0,bytes:0,changes:0,device:0};
    const result={size:snapshot.length};
    raw.exportSnapshot=function(){stats.exports++;return dump.call(this);};
    p.put=function(data,key){
      const req=put.apply(this,arguments);
      if (this.name!=='files') return req;
      if (key===raw.key) {
        stats.sqlite++;
        stats.bytes+=data.byteLength;
      }
      if (Array.isArray(key)&&key[0]==='yw:device-settings'&&key[1]===raw.key) {
        stats.device++;
        if(block)this.transaction.abort();
      }
      return req;
    };
    window.__yuwenDirty=k=>{if(k===raw.key)stats.changes++;dirty?.(k);};
    try {
      result.device=reset();
      for(let i=1;i<=12;i++) {field(i);await raw.flush();}
      result.reused=files.get(raw.key)===snapshot;
      result.mixed=reset();
      db.setSetting('ordinary-note','第 1 份');
      field(13);
      await raw.flush();
      result.late=reset();
      field(14);
      const first=raw.flush();
      db.setSetting('ordinary-note','第 2 份');
      const next=raw.flush();
      await Promise.all([first,next]);
      result.fault=reset();
      field(15);
      block=true;
      try {await raw.flush();} catch {result.rejected=raw.changed&&raw.saveFailed;}
      block=false;
      await raw.flush();
      result.recovered=!raw.changed&&!raw.saveFailed;
      result.replaced=reset();
      files.set(raw.key,files.get(raw.key).slice());
      field(16);
      await raw.flush();
      // Simulate eviction of only this synthetic file. The next record must
      // reinsert the last confirmed bytes in the same transaction.
      await new Promise((resolve,reject)=>{
        const req=indexedDB.open('yuwen-html');
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{
          const storage=req.result,tx=storage.transaction('files','readwrite');
          tx.onabort=()=>{storage.close();reject(tx.error);};
          tx.oncomplete=()=>{storage.close();resolve();};
          tx.objectStore('files').delete(raw.key);
        };
      });
      result.missing=reset();
      field(17);
      await raw.flush();
      return result;
    } finally {
      p.put=put;
      raw.exportSnapshot=dump;
      window.__yuwenDirty=dirty;
      raw.close();
    }
  },dbPath);
  console.log(JSON.stringify(report));
  assert.ok(report.size>6*1024*1024 && report.reused);
  assert.deepEqual(report.device,{exports:0,sqlite:0,bytes:0,changes:0,device:12});
  console.log('✓ 一萬筆合成資料，十二次設定變更只寫裝置紀錄，SQLite 匯出、重寫、雲端變更通知均為零');
  for (const state of ['mixed','late','fault','replaced']) {
    assert.equal(report[state].sqlite,1,state);
    assert.equal(report[state].exports,1,state);
    assert.ok(report[state].bytes>6*1024*1024);
    assert.equal(report[state].changes,1,state);
  }
  assert.equal(report.rejected,true);
  assert.ok(report.recovered);
  assert.equal(report.fault.device,2);
  assert.equal(report.missing.sqlite,1);
  assert.equal(report.missing.exports,0);
  console.log('✓ 同批一般寫入、後到的修改、儲存失敗重試、快照遭替換均會完整匯出，遺失的資料庫也會重新寫入');
  await open();
  const read=await page.evaluate(async path=>{
    const {db:main,box}=YWVecMemApp,db=new main.constructor(path);
    try {
      return [db.get('SELECT COUNT(*) n FROM io_load').n,
        db.getSetting('ordinary-note',null)==='第 2 份',
        box.decrypt(db.getSetting('image_gen',{}).apiKey)==='fixture-17'];
    } finally {await db.raw.flush();db.raw.close();}
  },dbPath);
  assert.deepEqual(read,[10000,true,true]);
  assert.deepEqual(errors,[]);
  console.log('✓ 重新開啟後一萬筆資料、最後一筆普通修改和最後一組憑證可讀');
} finally {await browser.close();srv.close();}
