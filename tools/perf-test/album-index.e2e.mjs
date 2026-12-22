// Measure real IndexedDB metadata work separately from decoding or painting.
// No real photos, network service, account or device authentication is used.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const n=Number(process.env.ALBUM_COUNT||2500), probe=process.env.ALBUM_PROBE==='1';
assert.ok(Number.isInteger(n)&&n>=100&&n<=25000);
const errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  // The bare local document loads only the real store, without the gallery.
  await page.goto(base+'/offline.html');
  const start=()=>page.addScriptTag({url:base+'/os/album-store.js'});
  await start();
  await page.evaluate(async n=>{
    const db=WarmthAlbum;
    await db.all();
    const at=Date.now();
    await db.put(Array.from({length:n},(_,i)=>({
      id:'id'+String(i).padStart(5,'0'),at:at-i,name:'色票 '+i,note:'試測'+i,stars:i%6,
      kind:[],chars:[],tags:[],albums:[],priv:i%8===0
    })));
  },n);
  await page.reload();
  await start();
  const data=await page.evaluate(async n=>{
    const db=WarmthAlbum, t=performance.now();
    const rows=await db.all();
    const cold=performance.now()-t;
    if(!await db.setLock('721405'))throw Error('PIN');
    const keys=Array.from({length:10000},(_,i)=>'id'+String(i*7919%n).padStart(5,'0'));
    const times=[];
    let hits=0;
    for(let r=0;r<6;r++){
      const start=performance.now();
      for(let i=0;i<keys.length;i++){
        const p=db.byId(keys[i]);
        if(p?.id===keys[i])hits++;
      }
      times.push(performance.now()-start);
    }
    const before=performance.now();
    await db.patch(keys.slice(0,100),p=>p.note+='…');
    const update=performance.now()-before;
    return {n:rows.length,hits,cold,times,update,count:keys.length};
  },n);
  assert.equal(data.n,n);
  assert.equal(data.hits,data.count*data.times.length);
  data.engine=browser.version();
  if (!probe) {
    const verified=await page.evaluate(async()=>{
      const db=WarmthAlbum;
      const a=db.byId('id00000'), b=db.byId('id00001');
      await db.put([{...a,stars:2},{...b,stars:4},{...b,stars:1}]);
      if(db.byId(a.id).stars!==2 || db.byId(b.id).stars!==1)return 'replace';
      await db.trash([a.id,'id00043','id00098']);
      await db.destroy([a.id,'id00043','id00098']);
      if(db.byId(a.id)!==null||db.byId('id00098')!==null)return 'delete';
      const rows=await db.all();
      if(!rows.every(row=>db.byId(row.id)===row))return 'reindex';
      rows.reverse();
      if(!rows.every(row=>db.byId(row.id)===row))return 'order';
      let conflict=false;
      try{await db.put(a);}catch(e){conflict=e.code==='ALBUM_CHANGED';}
      if(!conflict||db.byId(a.id))return 'resurrected';
      const [next]=await db.put({...a,id:'new_photo',del:null,mt:undefined});
      if(!next.mt||db.byId(next.id)!==next)return 'insert';
      await db.trash(b.id);
      if(!db.byId(b.id).del)return 'trash';
      await db.restore(b.id);
      if(db.byId(b.id).del)return 'restore';
      return 'ok';
    });
    assert.equal(verified,'ok');
    const viewed=await page.evaluate(async()=>{
      const db=WarmthAlbum;
      const before=localStorage.getItem('warmth.album.changed');
      const id='id00002', old=db.byId(id), mt=old.mt;
      const ok=await db.markViewed(id);
      const publicRecord=ok && !!old.viewed && old.mt===mt;
      // Commit a privacy change in a separate transaction while the viewer
      // still has the old public metadata. The timestamp must not undo it.
      const raw=await new Promise((resolve,reject)=>{
        const request=indexedDB.open('warmth-album');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
      });
      await new Promise((resolve,reject)=>{
        const tx=raw.transaction('photos','readwrite');
        tx.objectStore('photos').put({...old,priv:true,note:'改為私人'});
        tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
      });
      const changed=await db.markViewed(id);
      const fresh=await new Promise((resolve,reject)=>{
        const req=raw.transaction('photos','readonly').objectStore('photos').get(id);
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
      });
      raw.close();
      return {publicRecord,changed,private:fresh.priv,title:fresh.note,
        notified:localStorage.getItem('warmth.album.changed')!==before};
    });
    assert.deepEqual(viewed,{publicRecord:true,changed:false,private:true,title:'改為私人',notified:false});
    await page.reload(); await start();
    const result=await page.evaluate(async()=>{
      const db=WarmthAlbum, answers=await Promise.all([db.all(),db.all(),db.all()]);
      const rows=answers[0];
      return {same:answers.every(a=>a===rows),n:rows.length,ok:rows.every(row=>db.byId(row.id)===row)};
    });
    assert.deepEqual(result,{same:true,n:n-2,ok:true});
    const status=await page.evaluate(async()=>{
      const db=WarmthAlbum, pin='620835';
      if(!await db.unlock('721405'))return 'initial unlock';
      await db.setLock(pin);
      db.lock();
      const pending=db.unlock(pin);
      db.lock();
      if(await pending || db.isUnlocked())return 'stale';
      if(!await db.unlock(pin))return 'first';
      const put=IDBObjectStore.prototype.put;
      let failed=false;
      try {
        IDBObjectStore.prototype.put=function(v,k){
          if(k==='lock')throw new DOMException('full','QuotaExceededError');
          return put.call(this,v,k);
        };
        await db.setLock('871244');
      } catch { failed=true; }
      finally {IDBObjectStore.prototype.put=put;}
      if(!failed)return 'quota';
      db.lock();
      if(await db.unlock('871244') || !await db.unlock(pin))return 'prior';
      db.lock();
      return 'ok';
    });
    assert.equal(status,'ok');
  }
  console.log(JSON.stringify(data));
  assert.deepEqual(errors,[]);
  if(process.env.ALBUM_OUT)await writeFile(process.env.ALBUM_OUT,JSON.stringify(data,null,2)+'\n');
} finally {await browser.close();srv.close();}
