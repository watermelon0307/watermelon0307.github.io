// The daily backup check runs 1.5 s after every start. When today's backup
// already exists it only needs three row counts, so it must not load a second
// copy of the whole save next to the open database. The notice for an empty
// device and the contents of a new backup stay exactly as they were.
// Real app and SQLite with a synthetic large database.
// Usage: node tools/cloud-save-test/backup-boot.e2e.mjs
//   BACKUP_DB_MB=64   size of the synthetic database (default 8)
//   BACKUP_OUT=file   write the measurements as JSON
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

// Loopback bypasses the proxy. Anything that slipped past the fixture's
// routing would stop at this closed local port instead of leaving the machine.
const {page,browser,base,srv}=await localBrowser(undefined,['--proxy-server=http://127.0.0.1:9']);
const megabytes=Number(process.env.BACKUP_DB_MB)||8;
const errors=[],results={},report={engine:browser.version(),megabytes};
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
    // Observation only. sql.js loads an image by copying it with slice(), so
    // every copy of 4 MB or more made by the backup code is one full copy of
    // the database. Temporary databases are timed from that copy to close().
    const probe=window.backupProbe={copies:[],opened:0,closed:0,temporaryMs:0,held:0,saving:null};
    // ?hold=1 keeps this start's first save unfinished for four seconds, the
    // way a large save on a slow phone still is when the check runs.
    const holdUntil=location.search.includes('hold=1')?performance.now()+4000:0;
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(){
      const request=put.apply(this,arguments);
      if(this.name==='files'&&performance.now()<holdUntil){
        probe.held++;
        const wait=()=>{if(performance.now()<holdUntil)this.get('backup-probe-hold').onsuccess=wait;};
        wait();
      }
      return request;
    };
    const backupCode=/\b(ywBackupBoot|ywBackupNow|ywSnapCount|ywPortableFiles)\b/g;
    const typed=Object.getPrototypeOf(Uint8Array.prototype),slice=typed.slice;
    let loading=0;
    typed.slice=function(){
      const start=performance.now(),out=slice.apply(this,arguments);
      if(out.byteLength<4*1024*1024)return out;
      const by=[...new Set(new Error().stack.match(backupCode)||[])];
      if(by.length){
        probe.copies.push({bytes:out.byteLength,by:by.join('<')});
        loading=loading||start;
      }
      return out;
    };
    const open=IDBFactory.prototype.open,close=IDBDatabase.prototype.close;
    IDBFactory.prototype.open=function(name){
      if(String(name).startsWith('yuwen-html-backup')&&!probe.quiet){
        const raw=app?.db?.raw;
        if(!probe.opened++)probe.saving=!!raw?.pendingSave&&raw.savedBytes===null;
      }
      return open.apply(this,arguments);
    };
    IDBDatabase.prototype.close=function(){
      if(this.name.startsWith('yuwen-html-backup')&&!probe.quiet)probe.closed++;
      return close.apply(this,arguments);
    };
    let app;
    Object.defineProperty(globalThis,'YWVecMemApp',{configurable:true,get:()=>app,set(value){
      app=value;
      if(holdUntil)setTimeout(()=>value.db.setSetting('backup_probe_touch',Date.now()),0);
      const proto=value?.db?.raw?.db?.constructor?.prototype;
      if(!proto||proto.backupProbe)return;
      const end=proto.close;
      proto.backupProbe=true;
      proto.close=function(){
        const result=end.apply(this,arguments);
        if(loading&&this!==app.db.raw.db){probe.temporaryMs+=performance.now()-loading;loading=0;}
        return result;
      };
    }});
    // The backup database as a separate connection sees it.
    window.backupStore=async(mode,work)=>{
      probe.quiet=true;
      try{
        return await new Promise((resolve,reject)=>{
          const opening=indexedDB.open('yuwen-html-backup');
          opening.onupgradeneeded=()=>opening.transaction.abort();
          opening.onerror=event=>{event.preventDefault();resolve(null);};
          opening.onsuccess=()=>{
            const db=opening.result,tx=db.transaction(['meta','data'],mode);
            const out=work(tx.objectStore('meta'),tx.objectStore('data'));
            tx.oncomplete=()=>{db.close();resolve(out.map(request=>request.result));};
            tx.onabort=()=>{db.close();reject(tx.error);};
          };
        });
      }finally{probe.quiet=false;}
    };
  });
  // The check has finished once its backup database connections are closed
  // and no new one follows.
  async function start(query=''){
    await page.goto(base+'/index.html?from=intro'+query,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.WarmthOS?.homeReady,null,{timeout:45000});
    await page.waitForFunction(()=>backupProbe.opened>0,null,{timeout:15000});
    let steady=0,last='';
    for(const end=Date.now()+15000;steady<6;){
      if(Date.now()>end)throw Error('the backup check did not finish');
      const now=await page.evaluate(()=>backupProbe.opened===backupProbe.closed?String(backupProbe.opened):'');
      steady=now&&now===last?steady+1:0;
      last=now;
      await page.waitForTimeout(100);
    }
    return page.evaluate(()=>({copies:backupProbe.copies,temporaryMs:Math.round(backupProbe.temporaryMs*10)/10,
      size:__yuwenLocal.files.get(YWVecMemApp.db.raw.key).byteLength,saving:backupProbe.saving,held:backupProbe.held}));
  }
  const emptyNotice=()=>page.locator('.yw-banner',{hasText:'這台現在沒有角色'});
  const today=()=>page.evaluate(()=>{
    const d=new Date();
    return 'daily|'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  });
  async function check(label,fn){
    console.log('checking',label);
    try{await fn();results[label]='pass';}
    catch(error){results[label]='fail';console.log(' ',String(error.message).split('\n').slice(0,8).join(' ').slice(0,400));}
  }

  await start();
  const id=await today();
  assert.equal((await page.evaluate(id=>backupStore('readonly',meta=>[meta.count(id)]),id))[0],1,'the first start of the day makes a backup');
  await page.evaluate(async megabytes=>{
    const {db}=YWVecMemApp,t=Date.now();
    db.run("INSERT INTO characters(id,name,avatar,kind,pinned,data,created_at,updated_at) VALUES(?,?,?,'custom',0,'{}',?,?)",
      'backup_probe','備份測試','',t,t);
    // Each row holds 2 MB of text.
    for(let i=0;i<megabytes/2;i++)db.run("INSERT INTO settings(key,value) VALUES(?,json_quote(hex(randomblob(1048576))))",'backup_probe_'+i);
    await __yuwenLocal.flush();
  },megabytes);

  await check('a start with today\'s backup makes no second copy of the database',async()=>{
    const boot=await start();
    report.existing={databaseBytes:boot.size,copies:boot.copies.length,
      copiedBytes:boot.copies.reduce((n,c)=>n+c.bytes,0),temporaryDatabaseMs:boot.temporaryMs,by:boot.copies.map(c=>c.by)};
    console.log('  measured',JSON.stringify(report.existing));
    assert.ok(boot.size>=megabytes*1024*1024,'the synthetic database is large');
    assert.deepEqual(boot.copies,[],'full copies made by the backup check');
    assert.equal(await emptyNotice().count(),0);
  });
  await check('nor while this start\'s save is still being written',async()=>{
    const boot=await start('&hold=1');
    report.saving={databaseBytes:boot.size,copies:boot.copies.length,
      copiedBytes:boot.copies.reduce((n,c)=>n+c.bytes,0),temporaryDatabaseMs:boot.temporaryMs,by:boot.copies.map(c=>c.by)};
    console.log('  measured',JSON.stringify(report.saving));
    assert.ok(boot.held>0&&boot.saving,'a save was in flight when the check ran');
    assert.deepEqual(boot.copies,[],'full copies made by the backup check');
    // The held save finishes afterwards.
    await page.waitForFunction(()=>{const {raw}=YWVecMemApp.db;return !raw.pendingSave&&!raw.saveFailed&&raw.savedBytes;},null,{timeout:15000});
  });
  await check('an empty device with a fuller backup still gets the notice',async()=>{
    await page.evaluate(async()=>{
      const {db}=YWVecMemApp;
      await __yuwenLocal.backupNow();
      db.run("DELETE FROM messages");
      db.run("DELETE FROM conversations");
      db.run("DELETE FROM characters WHERE kind != 'npc'");
      await __yuwenLocal.flush();
    });
    await start();
    await emptyNotice().waitFor({timeout:5000});
    assert.match(await emptyNotice().innerText(),/自動備份裡有 \d+ 位角色/);
    assert.ok(await emptyNotice().getByRole('button',{name:'看看備份'}).isVisible());
  });
  await check('a new daily backup holds the current save byte for byte',async()=>{
    await page.evaluate(async()=>{
      const {db}=YWVecMemApp,t=Date.now();
      db.run("INSERT INTO characters(id,name,avatar,kind,pinned,data,created_at,updated_at) VALUES(?,?,?,'custom',0,'{}',?,?)",
        'backup_probe_2','第二位','',t,t);
      await __yuwenLocal.flush();
    });
    let outcome;
    // The app may save again between the backup and this comparison.
    for(let attempt=0;attempt<3&&!outcome?.same;attempt++){
      await page.evaluate(id=>backupStore('readwrite',(meta,data)=>[meta.delete(id),data.delete(id)]),id);
      const boot=await start();
      outcome=await page.evaluate(async id=>{
        const [meta,data]=await backupStore('readonly',(meta,data)=>[meta.get(id),data.get(id)]);
        if(!meta||!data)return {missing:true};
        const {raw}=YWVecMemApp.db;
        const expected=[...__yuwenLocal.portableFiles()].filter(([path])=>!/^\/(uploads|tts)\//.test(path));
        const equal=(a,b)=>a.byteLength===b.byteLength&&a.every((v,i)=>v===b[i]);
        const copy=new raw.db.constructor(data.files.find(([path])=>path===raw.key)[1]);
        const count=sql=>Number(copy.exec(sql)[0].values[0][0]);
        try{
          return {
            same:data.files.length===expected.length&&data.files.every(([path,bytes],i)=>path===expected[i][0]&&equal(bytes,expected[i][1])),
            paths:data.files.map(([path])=>path),
            secret:data.files.some(([path])=>/secret\.key$/i.test(path)),
            meta:{reason:meta.reason,n:meta.n,chars:meta.chars,convs:meta.convs,msgs:meta.msgs,names:meta.names},
            counted:{reason:'daily',n:data.files.reduce((n,[,bytes])=>n+bytes.byteLength,0),
              chars:count("SELECT COUNT(*) FROM characters WHERE kind != 'npc'"),convs:count("SELECT COUNT(*) FROM conversations"),
              msgs:count("SELECT COUNT(*) FROM messages"),
              names:copy.exec("SELECT name FROM characters WHERE kind != 'npc' ORDER BY rowid LIMIT 6")[0].values.map(r=>String(r[0]).slice(0,20))}
          };
        }finally{copy.close();}
      },id);
      report.created={databaseBytes:boot.size,copies:boot.copies.length,temporaryDatabaseMs:boot.temporaryMs,by:boot.copies.map(c=>c.by)};
    }
    console.log('  measured',JSON.stringify(report.created));
    assert.equal(outcome.missing,undefined,'the daily backup was made');
    assert.equal(outcome.same,true,'backup files equal the current portable files');
    assert.equal(outcome.secret,false);
    assert.deepEqual(outcome.meta,outcome.counted);
    assert.ok(outcome.meta.chars>=1&&outcome.meta.names.includes('第二位'));
  });
  console.log(JSON.stringify(results));
  if(process.env.BACKUP_OUT)writeFileSync(process.env.BACKUP_OUT,JSON.stringify({...report,results,errors},null,2)+'\n');
  assert.deepEqual(errors,[]);
  assert.ok(Object.values(results).every(v=>v==='pass'));
}finally{await page.goto('about:blank').catch(()=>{});await browser.close();srv.close();}
