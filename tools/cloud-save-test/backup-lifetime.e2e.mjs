// Public backup API, real sql.js and IndexedDB in an isolated origin.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from '../check/angel-fixture.mjs';

const app=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
function instrument(){
  const portable=ywPortableFiles, count=ywSnapCount;
  const calls=window.backupTest={images:0,scans:0,
    boot:()=>{ywBootChecked=false;return ywBackupBoot();},
    day:()=>ywBackupNow("daily"),db:()=>ywSnapDb(),inspect:bytes=>count(bytes)
  };
  ywPortableFiles=(...args)=>{++calls.scans;return portable(...args);};
  ywSnapCount=(...args)=>{++calls.images;return count(...args);};
}

await withAngel(async page=>{
  const result=await page.evaluate(async()=>{
    const b=backupTest,L=__yuwenLocal,db=YWVecMemApp.db;
    const check=(ok,label)=>{if(!ok)throw Error(label);};
    const local=async(mode,fn)=>{
      const target=await b.db();
      try {
        return await new Promise((resolve,reject)=>{
          const tx=target.transaction(['data','meta'],mode);
          const r=fn(tx);
          tx.onabort=()=>reject(tx.error);
          tx.oncomplete=()=>resolve(r?.result);
        });
      }finally{target.close();}
    };
    const get=id=>local('readonly',tx=>tx.objectStore('data').get(id));
    const clearDay=id=>local('readwrite',tx=>{
      for(const name of ['data','meta'])tx.objectStore(name).delete(id);
    });
    const reject=async promise=>{
      try {await promise;} catch(e) {return e.name;}
      throw Error('write unexpectedly succeeded');
    };
    angelAdd('daily_primary');
    const view=new Uint8Array([71,27,44]).subarray(1,2);
    L.files.set('/safe/one.bin',view);
    L.files.set('/data/uploads/note.txt',Uint8Array.of(32,34));
    L.files.set('/uploads/test.png',new Uint8Array(7000));
    L.files.set('/tts/test.opus',new Uint8Array(1700));
    await L.flush();
    // Imported files need not arrive in primary-first order.
    const key=db.raw.key, bytes=L.files.get(key);
    const alternate=new db.raw.db.constructor(bytes);
    try {
      alternate.exec("DELETE FROM characters WHERE kind!='npc'");
      L.files.delete(key);
      L.files.set("sqlite:/other.db",alternate.export());
      L.files.set(key,bytes);
    }finally{alternate.close();}
    const day=(await b.day())||(await L.backups()).find(row=>row.reason==='daily');
    check(day,'no daily snapshot');
    await clearDay(day.id);
    const saved=await b.day(),body=await get(day.id);
    check(saved.chars>0 && saved.names.includes('daily_primary'),'wrong primary');
    const part=body.files.find(([k])=>k==='/safe/one.bin')[1];
    check(part.length===1 && part[0]===27 && part.buffer.byteLength===1,'leaked backing store');
    check(body.files.every(([k])=>!/(secret\.key$|^\/uploads\/|\/tts\/)/.test(k)),'unwanted files');
    check(body.files.find(([k])=>k==='/data/uploads/note.txt')?.[1][1]===34,'missing attachment');
    const primary=body.files.find(([k])=>k===key)[1];
    check(b.inspect(primary).chars===saved.chars,'count mismatch');

    b.scans=b.images=0;
    await b.boot();
    await b.day();
    const counts=[b.scans,b.images];
    check(counts.join(',')==='0,0','same-day boot scanned the full save: '+counts);
    await local('readwrite',tx=>tx.objectStore('data').delete(day.id));
    await b.day();
    check((await get(day.id))?.files.length>0,'incomplete day was not repaired');

    // Throw after metadata.put() or retire the writer with both puts queued.
    const put=IDBObjectStore.prototype.put;
    let failure='',handed=false;
    const before=await L.backups();
    try {
      IDBObjectStore.prototype.put=function(...args){
        if(this.name==='data' && args[0]?.id?.startsWith('manual|')){
          if(!failure)throw new DOMException('No space','QuotaExceededError');
          const req=put.apply(this,args);
          handed=true;
          document.dispatchEvent(new Event('yw:writer-paused'));
          return req;
        }
        return put.apply(this,args);
      };
      failure=await reject(L.backupNow());
      check(failure==='QuotaExceededError','lost quota cause '+failure);
      check((await L.backups()).length===before.length,'phantom metadata');
      await reject(L.backupNow());
      check(handed && (await L.backups()).length===before.length,'handoff committed');
    }finally{IDBObjectStore.prototype.put=put;}
    const ok=await L.backupNow();
    check((await get(ok.id)).files.length>0,'failure blocked next save');
    let intervened=false;
    try {
      IDBObjectStore.prototype.put=function(...args){
        const req=put.apply(this,args);
        if(!intervened && this.name==='data' && args[0]?.id?.startsWith('pre|')){
          intervened=true;
          db.setSetting('new-during-restore','keep');
        }
        return req;
      };
      await reject(L.restoreBackup(ok.id));
    }finally{IDBObjectStore.prototype.put=put;}
    check(intervened && L.ok && db.getSetting('new-during-restore')==='keep','restore lost an edit');
    await L.flush();
    const list=L.backups();
    L.halt();
    check(!L.ok,'retired cloud writer');
    await reject(list);
    await reject(L.backupNow());
    return {counts,chars:ok.chars,handed,failure};
  });
  assert.deepEqual(result.counts,[0,0]);
  assert.ok(result.chars>0 && result.handed);
  console.log('✓ same-day boot, primary selection, partial views, missing body, atomic quota and interrupted backups',result);
},undefined,page=>page.route('**/index.app.js*',route=>route.fulfill({
  contentType:'text/javascript',body:app+'\n;('+instrument.toString()+')();'
})));
